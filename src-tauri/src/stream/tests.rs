use std::{
    io::{Read, Write},
    net::TcpListener,
    sync::mpsc,
    thread,
};

use super::*;

/// One-shot fake Jellyfin server.
fn server(response: &'static str) -> (String, mpsc::Receiver<String>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut buffer = [0u8; 4096];
        let n = stream.read(&mut buffer).unwrap();
        stream.write_all(response.as_bytes()).unwrap();
        tx.send(String::from_utf8_lossy(&buffer[..n]).to_lowercase())
            .unwrap();
    });
    (url, rx)
}

fn upstream(base_url: String) -> Upstream {
    Upstream {
        base_url,
        allow_invalid_certs: false,
        device_id: "dev".into(),
        token: "sekret".into(),
    }
}

#[test]
fn only_media_paths_are_reachable() {
    let base = "https://host/jellyfin";
    assert_eq!(
        target(
            base,
            "/videos/a/main.m3u8",
            Some("x=1&ApiKey=REDACTED&api_key=z")
        )
        .unwrap()
        .as_str(),
        "https://host/jellyfin/videos/a/main.m3u8?x=1"
    );
    assert!(target(base, "/Audio/a/stream", Some("static=true")).is_ok());
    for bad in [
        "/audio/../Users/Me",
        "/Users/Me",
        "/videos/../Users/Me",
        "/videos/%2e%2e/Users/Me",
        "/Auth/Keys",
    ] {
        assert!(target(base, bad, None).is_err(), "{bad}");
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn forwards_ranges_with_credentials() {
    let (url, request) = server(
        "HTTP/1.1 206 Partial Content\r\nContent-Type: video/mp4\r\nContent-Range: bytes 2-4/10\r\nContent-Length: 3\r\nConnection: close\r\n\r\nabc",
    );
    let proxy = StreamProxy::start().unwrap();
    let (_, base) = proxy.open(upstream(url));

    let response = reqwest::Client::new()
        .get(format!("{base}/Videos/a/stream?static=true"))
        .header("Range", "bytes=2-4")
        .header("Origin", "http://tauri.localhost")
        .send()
        .await
        .unwrap();

    assert_eq!(response.status(), 206);
    assert_eq!(response.headers()["content-range"], "bytes 2-4/10");
    assert_eq!(
        response.headers()["access-control-allow-origin"],
        "http://tauri.localhost"
    );
    assert_eq!(response.text().await.unwrap(), "abc");
    let request = request.recv().unwrap();
    assert!(request.starts_with("get /videos/a/stream?static=true "));
    assert!(request.contains("range: bytes=2-4"));
    assert!(request.contains(r#"token="sekret""#));
}

#[tokio::test(flavor = "multi_thread")]
async fn redacts_playlists_and_rejects_unknown_sessions() {
    let (url, _) = server(
        "HTTP/1.1 200 OK\r\nContent-Type: application/x-mpegURL\r\nContent-Length: 21\r\nConnection: close\r\n\r\nseg0.ts?ApiKey=sekret",
    );
    let proxy = StreamProxy::start().unwrap();
    let (id, base) = proxy.open(upstream(url));

    let playlist = reqwest::get(format!("{base}/videos/a/main.m3u8"))
        .await
        .unwrap()
        .text()
        .await
        .unwrap();
    assert!(!playlist.contains("sekret"), "{playlist}");

    proxy.close(&id);
    let after = reqwest::get(format!("{base}/videos/a/main.m3u8"))
        .await
        .unwrap();
    assert_eq!(after.status(), 404);
}

#[test]
fn reads_byte_ranges() {
    assert_eq!(byte_range(None, 10), Ok(None));
    assert_eq!(byte_range(Some("bytes=2-4"), 10), Ok(Some((2, 4))));
    assert_eq!(byte_range(Some("bytes=8-"), 10), Ok(Some((8, 9))));
    assert_eq!(byte_range(Some("bytes=0-99"), 10), Ok(Some((0, 9))));
    assert_eq!(byte_range(Some("bytes=-3"), 10), Ok(Some((7, 9))));
    assert_eq!(byte_range(Some("bytes=10-"), 10), Err(()));
}

#[tokio::test(flavor = "multi_thread")]
async fn serves_only_the_files_of_the_download_folder() {
    let root = std::env::temp_dir().join(format!("velum-test-{}", uuid::Uuid::new_v4()));
    let folder = root.join("film");
    std::fs::create_dir_all(&folder).unwrap();
    std::fs::write(folder.join("video.mp4"), b"0123456789").unwrap();
    std::fs::write(root.join("secret.mp4"), b"nope").unwrap();
    let proxy = StreamProxy::start().unwrap();
    let (id, base) = proxy.open_folder(folder);
    let client = reqwest::Client::new();

    let part = client
        .get(format!("{base}/video.mp4"))
        .header("Range", "bytes=2-4")
        .send()
        .await
        .unwrap();
    assert_eq!(part.status(), 206);
    assert_eq!(part.headers()["content-range"], "bytes 2-4/10");
    assert_eq!(part.text().await.unwrap(), "234");

    for name in [
        "..%2Fsecret.mp4",
        "sub/video.mp4",
        ".hidden.mp4",
        "video.exe",
    ] {
        let response = client.get(format!("{base}/{name}")).send().await.unwrap();
        assert_eq!(response.status(), 403, "{name}");
    }

    assert!(proxy.close(&id).is_none());
    let after = client
        .get(format!("{base}/video.mp4"))
        .send()
        .await
        .unwrap();
    assert_eq!(after.status(), 404);
    std::fs::remove_dir_all(root).unwrap();
}
