use std::sync::{
    Arc,
    atomic::{AtomicUsize, Ordering},
};

use futures_util::{SinkExt, StreamExt};
use tokio::net::TcpListener;
use tokio_tungstenite::{accept_async, tungstenite::Message};

use super::*;

fn upstream(base_url: &str) -> Upstream {
    Upstream {
        base_url: base_url.into(),
        allow_invalid_certs: false,
        device_id: "dev 1".into(),
        token: "sekret".into(),
    }
}

#[test]
fn the_address_uses_the_matching_secure_scheme_and_keeps_the_path() {
    let url = socket_url(&upstream("https://host/jf")).unwrap();
    assert_eq!(url.scheme(), "wss");
    assert_eq!(url.path(), "/jf/socket");
    let query: Vec<_> = url.query_pairs().collect();
    assert!(query.iter().any(|(k, v)| k == "api_key" && v == "sekret"));
    assert!(query.iter().any(|(k, v)| k == "deviceId" && v == "dev 1"));
    assert_eq!(
        socket_url(&upstream("http://192.168.0.2:8096"))
            .unwrap()
            .scheme(),
        "ws"
    );
    assert!(socket_url(&upstream("ftp://host")).is_err());
}

#[test]
fn only_library_changes_and_keep_alive_requests_matter() {
    assert_eq!(
        event(r#"{"MessageType":"LibraryChanged","Data":{"ItemsAdded":["x"]}}"#),
        Event::LibraryChanged
    );
    assert_eq!(
        event(r#"{"MessageType":"ForceKeepAlive","Data":60}"#),
        Event::KeepAlive
    );
    assert_eq!(
        event(r#"{"MessageType":"Sessions","Data":[]}"#),
        Event::Other
    );
    assert_eq!(event("not json"), Event::Other);
}

#[tokio::test]
async fn a_burst_of_changes_is_one_notification_and_the_server_is_answered() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let base = format!("http://{}", listener.local_addr().unwrap());
    let answered = Arc::new(AtomicUsize::new(0));
    let seen = answered.clone();
    tokio::spawn(async move {
        let (tcp, _) = listener.accept().await.unwrap();
        let mut socket = accept_async(tcp).await.unwrap();
        for _ in 0..3 {
            socket
                .send(Message::text(
                    r#"{"MessageType":"LibraryChanged","Data":{}}"#,
                ))
                .await
                .unwrap();
        }
        socket
            .send(Message::text(
                r#"{"MessageType":"ForceKeepAlive","Data":60}"#,
            ))
            .await
            .unwrap();
        while let Some(Ok(Message::Text(text))) = socket.next().await {
            if text.contains("KeepAlive") {
                seen.fetch_add(1, Ordering::SeqCst);
            }
        }
    });

    let notified = Arc::new(AtomicUsize::new(0));
    let count = notified.clone();
    let upstream = upstream(&base);
    let task = tokio::spawn(async move {
        let _ = session(&upstream, &move || {
            count.fetch_add(1, Ordering::SeqCst);
        })
        .await;
    });
    tokio::time::sleep(Duration::from_millis(2500)).await;
    task.abort();
    assert_eq!(notified.load(Ordering::SeqCst), 1);
    assert!(answered.load(Ordering::SeqCst) >= 1);
}
