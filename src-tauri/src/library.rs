//! Keeps a WebSocket open to the server, which says when the library changes.
//! The token stays here: the webview only hears that something changed.

use std::{sync::Mutex, time::Duration};

use futures_util::{SinkExt, StreamExt};
use serde_json::Value;
use tauri::async_runtime::JoinHandle;
use tokio::time::Instant;
use tokio_tungstenite::{Connector, connect_async_tls_with_config, tungstenite::Message};
use url::Url;

use crate::{
    error::{Error, ErrorKind, Result},
    stream::Upstream,
};

/// The server sends several messages while it scans: they are one change.
const SETTLE: Duration = Duration::from_millis(1500);
const KEEP_ALIVE: Duration = Duration::from_secs(30);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
const FIRST_RETRY: Duration = Duration::from_secs(2);
const LAST_RETRY: Duration = Duration::from_secs(30);

/// `https://host/jf` becomes `wss://host/jf/socket?...`.
pub fn socket_url(upstream: &Upstream) -> Result<Url> {
    let invalid = || Error::new(ErrorKind::InvalidUrl, "invalid server address");
    let mut url = Url::parse(&format!("{}/socket", upstream.base_url)).map_err(|_| invalid())?;
    let scheme = match url.scheme() {
        "https" => "wss",
        "http" => "ws",
        _ => return Err(invalid()),
    };
    url.set_scheme(scheme).map_err(|_| invalid())?;
    url.query_pairs_mut()
        .append_pair("api_key", &upstream.token)
        .append_pair("deviceId", &upstream.device_id);
    Ok(url)
}

/// What the server said, reduced to what matters here.
#[derive(Debug, PartialEq)]
enum Event {
    LibraryChanged,
    /// The server wants to hear from us.
    KeepAlive,
    Other,
}

fn event(text: &str) -> Event {
    let kind = serde_json::from_str::<Value>(text)
        .ok()
        .and_then(|v| v["MessageType"].as_str().map(str::to_owned));
    match kind.as_deref() {
        Some("LibraryChanged") => Event::LibraryChanged,
        Some("ForceKeepAlive") => Event::KeepAlive,
        _ => Event::Other,
    }
}

const KEEP_ALIVE_MESSAGE: &str = r#"{"MessageType":"KeepAlive"}"#;

/// One connection, until it drops. `notify` runs once per change.
async fn session(upstream: &Upstream, notify: &(dyn Fn() + Send + Sync)) -> Result<()> {
    let url = socket_url(upstream)?;
    let connector = if upstream.allow_invalid_certs {
        Some(Connector::Rustls(std::sync::Arc::new(
            crate::cast::lenient_tls()?,
        )))
    } else {
        None
    };
    let connecting = connect_async_tls_with_config(url.as_str(), None, false, connector);
    let (socket, _) = tokio::time::timeout(CONNECT_TIMEOUT, connecting)
        .await
        .map_err(|_| Error::new(ErrorKind::Timeout, "no answer"))?
        // The error may carry the address, which carries the token.
        .map_err(|_| Error::new(ErrorKind::Network, "could not connect"))?;
    let (mut sink, mut stream) = socket.split();

    let mut ticker = tokio::time::interval(KEEP_ALIVE);
    let mut due: Option<Instant> = None;
    loop {
        let settled = async {
            match due {
                Some(at) => tokio::time::sleep_until(at).await,
                None => std::future::pending().await,
            }
        };
        tokio::select! {
            message = stream.next() => {
                let Some(Ok(message)) = message else { return Ok(()) };
                match message {
                    Message::Text(text) => match event(&text) {
                        Event::LibraryChanged => {
                            due.get_or_insert_with(|| Instant::now() + SETTLE);
                        }
                        Event::KeepAlive => {
                            let _ = sink.send(Message::text(KEEP_ALIVE_MESSAGE)).await;
                        }
                        Event::Other => {}
                    },
                    Message::Close(_) => return Ok(()),
                    _ => {}
                }
            }
            _ = settled => {
                due = None;
                notify();
            }
            _ = ticker.tick() => {
                // Also notices a connection that died silently.
                if sink.send(Message::text(KEEP_ALIVE_MESSAGE)).await.is_err() {
                    return Ok(());
                }
            }
        }
    }
}

async fn run(upstream: Upstream, notify: impl Fn() + Send + Sync + 'static) {
    let mut wait = FIRST_RETRY;
    loop {
        let started = Instant::now();
        let _ = session(&upstream, &notify).await;
        // A connection that held for a while starts the waits over.
        if started.elapsed() > LAST_RETRY {
            wait = FIRST_RETRY;
        }
        tokio::time::sleep(wait).await;
        wait = (wait * 2).min(LAST_RETRY);
    }
}

/// At most one connection, to the account in use.
#[derive(Default)]
pub struct Watcher(Mutex<Option<JoinHandle<()>>>);

impl Watcher {
    pub fn start(&self, upstream: Upstream, notify: impl Fn() + Send + Sync + 'static) {
        let task = tauri::async_runtime::spawn(run(upstream, notify));
        if let Some(previous) = self.0.lock().expect("watcher lock").replace(task) {
            previous.abort();
        }
    }

    pub fn stop(&self) {
        if let Some(task) = self.0.lock().expect("watcher lock").take() {
            task.abort();
        }
    }
}

#[cfg(test)]
mod tests;
