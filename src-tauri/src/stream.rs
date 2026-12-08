//! Loopback proxy for video playback. `<video>` and hls.js need a real HTTP URL
//! with range support, but must never see the access token, so they talk to
//! `127.0.0.1` and this proxy adds the credentials.
//!
//! Access requires an unguessable per-playback secret in the path, and only
//! `GET` requests under `/videos/` are forwarded.

use std::{
    collections::HashMap,
    net::TcpListener,
    sync::{Arc, Mutex, OnceLock},
    time::Duration,
};

use axum::{
    Router,
    body::Body,
    extract::State,
    http::{HeaderMap, HeaderValue, Method, StatusCode, Uri, header},
    response::Response,
};
use url::Url;

use crate::{
    error::{Error, ErrorKind, Result},
    jellyfin,
};

/// Origins of the application's webview (production and `tauri dev`).
const APP_ORIGINS: [&str; 3] = [
    "tauri://localhost",
    "http://tauri.localhost",
    "http://localhost:1420",
];

#[derive(Clone)]
pub struct Upstream {
    pub base_url: String,
    pub allow_invalid_certs: bool,
    pub device_id: String,
    pub token: String,
}

type Sessions = Arc<Mutex<HashMap<String, Upstream>>>;

pub struct StreamProxy {
    port: u16,
    sessions: Sessions,
}

impl StreamProxy {
    pub fn start() -> std::io::Result<Self> {
        let listener = TcpListener::bind("127.0.0.1:0")?;
        listener.set_nonblocking(true)?;
        let port = listener.local_addr()?.port();
        let sessions = Sessions::default();
        let app = Router::new().fallback(handle).with_state(sessions.clone());
        tauri::async_runtime::spawn(async move {
            if let Ok(listener) = tokio::net::TcpListener::from_std(listener) {
                let _ = axum::serve(listener, app).await;
            }
        });
        Ok(Self { port, sessions })
    }

    /// Starts a playback session. Returns its id and the base URL the player
    /// must use in place of the server address.
    pub fn open(&self, upstream: Upstream) -> (String, String) {
        let id = uuid::Uuid::new_v4().simple().to_string();
        self.sessions
            .lock()
            .expect("sessions lock")
            .insert(id.clone(), upstream);
        let url = format!("http://127.0.0.1:{}/{id}", self.port);
        (id, url)
    }

    pub fn close(&self, id: &str) -> Option<Upstream> {
        self.sessions.lock().expect("sessions lock").remove(id)
    }
}

/// Server URL for a proxied path. Drops any credential in the query string and
/// refuses everything outside the video endpoints.
fn target(base: &str, path: &str, query: Option<&str>) -> Result<Url> {
    let refused = || Error::new(ErrorKind::InvalidUrl, "path not allowed");
    let mut url = jellyfin::api_url(base, path)?;
    let prefix = Url::parse(base)
        .map_err(|_| refused())?
        .path()
        .trim_end_matches('/')
        .to_string();
    // Checked after `..` segments were resolved.
    let relative = url.path().strip_prefix(&prefix).ok_or_else(refused)?;
    if !relative.to_ascii_lowercase().starts_with("/videos/") {
        return Err(refused());
    }
    let kept: Vec<&str> = query
        .unwrap_or_default()
        .split('&')
        .filter(|pair| {
            let name = pair.split('=').next().unwrap_or_default();
            !pair.is_empty()
                && !name.eq_ignore_ascii_case("api_key")
                && !name.eq_ignore_ascii_case("apikey")
        })
        .collect();
    url.set_query((!kept.is_empty()).then(|| kept.join("&")).as_deref());
    Ok(url)
}

/// Like the API clients, but without a total timeout: a film takes hours.
fn client(allow_invalid_certs: bool) -> Result<reqwest::Client> {
    static CLIENTS: [OnceLock<reqwest::Client>; 2] = [OnceLock::new(), OnceLock::new()];
    let slot = &CLIENTS[usize::from(allow_invalid_certs)];
    if let Some(cached) = slot.get() {
        return Ok(cached.clone());
    }
    let new = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(10))
        .read_timeout(Duration::from_secs(60))
        .danger_accept_invalid_certs(allow_invalid_certs)
        .redirect(reqwest::redirect::Policy::none())
        .build()?;
    Ok(slot.get_or_init(|| new).clone())
}

fn reply(status: StatusCode) -> Response {
    let mut response = Response::new(Body::empty());
    *response.status_mut() = status;
    response
}

fn allow_origin(response: &mut Response, origin: Option<&HeaderValue>) {
    let Some(origin) = origin else { return };
    if APP_ORIGINS.iter().any(|allowed| origin == allowed) {
        let headers = response.headers_mut();
        headers.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin.clone());
        headers.insert(header::VARY, HeaderValue::from_static("Origin"));
        headers.insert(
            header::ACCESS_CONTROL_ALLOW_HEADERS,
            HeaderValue::from_static("Range"),
        );
    }
}

async fn handle(
    State(sessions): State<Sessions>,
    method: Method,
    uri: Uri,
    headers: HeaderMap,
) -> Response {
    let mut response = match method {
        Method::OPTIONS => reply(StatusCode::NO_CONTENT),
        Method::GET | Method::HEAD => forward(&sessions, method, &uri, &headers).await,
        _ => reply(StatusCode::METHOD_NOT_ALLOWED),
    };
    allow_origin(&mut response, headers.get(header::ORIGIN));
    response
}

async fn forward(sessions: &Sessions, method: Method, uri: &Uri, headers: &HeaderMap) -> Response {
    let Some((id, rest)) = uri.path().trim_start_matches('/').split_once('/') else {
        return reply(StatusCode::NOT_FOUND);
    };
    let Some(upstream) = sessions.lock().expect("sessions lock").get(id).cloned() else {
        return reply(StatusCode::NOT_FOUND);
    };
    let Ok(url) = target(&upstream.base_url, &format!("/{rest}"), uri.query()) else {
        return reply(StatusCode::FORBIDDEN);
    };
    let Ok(client) = client(upstream.allow_invalid_certs) else {
        return reply(StatusCode::BAD_GATEWAY);
    };
    let mut request = client.request(method, url).header(
        header::AUTHORIZATION,
        jellyfin::authorization(&upstream.device_id, Some(&upstream.token)),
    );
    if let Some(range) = headers.get(header::RANGE) {
        request = request.header(header::RANGE, range);
    }
    let Ok(source) = request.send().await else {
        return reply(StatusCode::BAD_GATEWAY);
    };

    let status = source.status();
    let source_headers = source.headers().clone();
    let is_playlist = rest.to_ascii_lowercase().ends_with(".m3u8");
    let body = if is_playlist {
        // Playlists may repeat the token in their segment URLs.
        match source.text().await {
            Ok(text) => Body::from(jellyfin::redact(text, &upstream.token)),
            Err(_) => return reply(StatusCode::BAD_GATEWAY),
        }
    } else {
        Body::from_stream(source.bytes_stream())
    };

    let mut response = Response::new(body);
    *response.status_mut() = status;
    for name in [
        header::CONTENT_TYPE,
        header::CONTENT_LENGTH,
        header::CONTENT_RANGE,
        header::ACCEPT_RANGES,
    ] {
        // Redaction changes the length of a playlist.
        if is_playlist && name == header::CONTENT_LENGTH {
            continue;
        }
        if let Some(value) = source_headers.get(&name) {
            response.headers_mut().insert(name, value.clone());
        }
    }
    response
}

#[cfg(test)]
mod tests;
