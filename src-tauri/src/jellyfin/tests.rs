use std::{
    io::{Read, Write},
    net::TcpListener,
    sync::mpsc,
    thread,
};

use super::*;

/// Minimal one-shot HTTP server. Returns its base URL and the raw request.
fn serve(status: &str, extra_headers: &str, body: &str) -> (String, mpsc::Receiver<String>) {
    respond_once(status, "application/json", extra_headers, body)
}

fn serve_typed(status: &str, content_type: &str, body: &str) -> (String, mpsc::Receiver<String>) {
    respond_once(status, content_type, "", body)
}

fn respond_once(
    status: &str,
    content_type: &str,
    extra_headers: &str,
    body: &str,
) -> (String, mpsc::Receiver<String>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    let response = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nConnection: close\r\n{extra_headers}\r\n{body}",
        body.len()
    );
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut received = Vec::new();
        let mut buf = [0u8; 4096];
        loop {
            let n = stream.read(&mut buf).unwrap();
            received.extend_from_slice(&buf[..n]);
            let text = String::from_utf8_lossy(&received);
            if let Some(end) = text.find("\r\n\r\n") {
                let length = text[..end]
                    .lines()
                    .find_map(|l| {
                        l.to_lowercase()
                            .strip_prefix("content-length:")
                            .map(|v| v.trim().parse::<usize>().unwrap())
                    })
                    .unwrap_or(0);
                if received.len() >= end + 4 + length {
                    break;
                }
            }
            if n == 0 {
                break;
            }
        }
        stream.write_all(response.as_bytes()).unwrap();
        tx.send(String::from_utf8_lossy(&received).into_owned())
            .unwrap();
    });
    (url, rx)
}

#[test]
fn normalizes_urls() {
    assert_eq!(
        normalize_url(" jellyfin.example.com/ ").unwrap(),
        "https://jellyfin.example.com"
    );
    assert_eq!(
        normalize_url("http://192.168.0.2:8096").unwrap(),
        "http://192.168.0.2:8096"
    );
    assert_eq!(
        normalize_url("https://example.com/jellyfin/").unwrap(),
        "https://example.com/jellyfin"
    );
    for bad in [
        "",
        "ftp://x",
        "https://u:p@host",
        "https://host?a=1",
        "https://",
    ] {
        assert_eq!(
            normalize_url(bad).unwrap_err().kind,
            ErrorKind::InvalidUrl,
            "{bad}"
        );
    }
}

#[test]
fn api_paths_cannot_escape_the_server() {
    let base = "https://example.com/jellyfin";
    assert_eq!(
        api_url(base, "/Users/Me?a=1").unwrap().as_str(),
        "https://example.com/jellyfin/Users/Me?a=1"
    );
    for bad in [
        "Users",
        "//evil.com/x",
        "https://evil.com",
        "/../admin",
        "/%2e%2e/admin",
    ] {
        assert!(api_url(base, bad).is_err(), "{bad}");
    }
    // A path that merely looks like a host stays on the configured server.
    let url = api_url("https://example.com", "/@evil.com").unwrap();
    assert_eq!(url.host_str(), Some("example.com"));
}

#[test]
fn checks_minimum_version() {
    assert!(is_supported("10.10.0"));
    assert!(is_supported("12.4.0"));
    assert!(!is_supported("10.9.11"));
}

#[tokio::test]
async fn probe_reads_public_info() {
    let (url, _) = serve(
        "200 OK",
        "",
        r#"{"ServerName":"home","Version":"10.10.3","ProductName":"Jellyfin Server"}"#,
    );
    let info = probe(&url, false).await.unwrap();
    assert_eq!((info.server_name.as_str(), info.url), ("home", url));
}

#[tokio::test]
async fn probe_rejects_other_services() {
    let (url, _) = serve("200 OK", "", r#"{"hello":"world"}"#);
    assert_eq!(
        probe(&url, false).await.unwrap_err().kind,
        ErrorKind::NotJellyfin
    );
}

#[tokio::test]
async fn authenticates_and_reports_bad_credentials() {
    let (url, request) = serve(
        "200 OK",
        "",
        r#"{"AccessToken":"tok","User":{"Id":"u1","Name":"ana"}}"#,
    );
    let session = authenticate(&url, false, "dev1", "ana", "secret")
        .await
        .unwrap();
    assert_eq!(
        (session.user_id.as_str(), session.token.as_str()),
        ("u1", "tok")
    );
    let request = request.recv().unwrap();
    assert!(request.starts_with("POST /Users/AuthenticateByName "));
    assert!(request.contains(r#"DeviceId="dev1""#));
    assert!(request.contains(r#""Pw":"secret""#));

    let (url, _) = serve("401 Unauthorized", "", "");
    let error = authenticate(&url, false, "dev1", "ana", "no")
        .await
        .unwrap_err();
    assert_eq!(error.kind, ErrorKind::InvalidCredentials);
}

fn get(headers: &[(&str, &str)]) -> ApiRequest {
    ApiRequest {
        method: "get".into(),
        path: "/Users/Me".into(),
        headers: headers
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect(),
        body: None,
    }
}

#[tokio::test]
async fn injects_the_token_and_ignores_webview_authorization() {
    let (url, request) = serve("200 OK", "", "{}");
    send(
        &url,
        false,
        "dev1",
        "real",
        get(&[("Authorization", "forged"), ("Accept", "application/json")]),
    )
    .await
    .unwrap();
    let request = request.recv().unwrap().to_lowercase();
    assert!(request.contains(r#"token="real""#));
    assert!(request.contains("accept: application/json"));
    assert!(!request.contains("forged"));
}

#[tokio::test]
async fn does_not_follow_cross_origin_redirects() {
    let (url, _) = serve("302 Found", "Location: http://127.0.0.1:1/steal\r\n", "");
    let response = send(&url, false, "dev1", "real", get(&[])).await.unwrap();
    assert_eq!(response.status, 302);
}

/// Manual check against a real server:
/// `VELUM_TEST_SERVER=https://host cargo test real_server -- --ignored`
#[tokio::test]
#[ignore = "needs VELUM_TEST_SERVER"]
async fn probes_a_real_server() {
    let url = std::env::var("VELUM_TEST_SERVER").expect("VELUM_TEST_SERVER");
    let info = probe(&url, false).await.unwrap();
    println!("{info:?}");
}

#[tokio::test]
async fn images_are_fetched_without_credentials() {
    let (url, request) = serve_typed("200 OK", "image/png", "png");
    let image = image(&url, false, "/Items/a/Images/Primary").await.unwrap();
    assert_eq!(image.bytes, b"png");
    assert!(
        !request
            .recv()
            .unwrap()
            .to_lowercase()
            .contains("authorization")
    );
}

#[tokio::test]
async fn non_image_responses_are_refused() {
    let (url, _) = serve("200 OK", "", "<html>");
    assert!(image(&url, false, "/Items/a/Images/Primary").await.is_err());
}

#[tokio::test]
async fn tokens_echoed_by_the_server_are_redacted() {
    let (url, _) = serve(
        "200 OK",
        "",
        r#"{"TranscodingUrl":"/videos/a/master.m3u8?ApiKey=sekret123"}"#,
    );
    let response = send(&url, false, "dev1", "sekret123", get(&[]))
        .await
        .unwrap();
    assert!(!response.body.contains("sekret123"));
    assert!(response.body.contains("ApiKey=REDACTED"));
}
