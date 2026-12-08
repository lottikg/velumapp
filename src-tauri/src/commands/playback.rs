use serde::Serialize;
use tauri::State;

use crate::{
    config::ConfigStore,
    credentials,
    error::{Error, ErrorKind, Result},
    jellyfin::{self, ApiRequest},
    stream::{StreamProxy, Upstream},
};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StreamSession {
    session_id: String,
    base_url: String,
}

impl StreamSession {
    pub fn new(session_id: String, base_url: String) -> Self {
        Self {
            session_id,
            base_url,
        }
    }
}

/// Everything needed to reach a server on behalf of a signed-in user.
pub async fn upstream_for(store: &ConfigStore, server_id: &str, user_id: &str) -> Result<Upstream> {
    let config = store.snapshot();
    let server = config.server(server_id)?;
    let user = server.user(user_id)?;
    let token = credentials::read(server_id, user_id)
        .await?
        .ok_or_else(|| Error::new(ErrorKind::Unauthorized, "no session"))?;
    Ok(Upstream {
        base_url: server.url.clone(),
        allow_invalid_certs: server.allow_invalid_certs,
        device_id: user.device_id.clone(),
        token,
    })
}

#[tauri::command]
pub async fn open_stream(
    store: State<'_, ConfigStore>,
    proxy: State<'_, StreamProxy>,
    server_id: String,
    user_id: String,
) -> Result<StreamSession> {
    let (session_id, base_url) = proxy.open(upstream_for(&store, &server_id, &user_id).await?);
    Ok(StreamSession::new(session_id, base_url))
}

/// Ends the proxy session and asks the server to stop transcoding. This does
/// not touch the watched state or the resume position.
#[tauri::command]
pub async fn close_stream(
    proxy: State<'_, StreamProxy>,
    session_id: String,
    play_session_id: Option<String>,
) -> Result<()> {
    let Some(upstream) = proxy.close(&session_id) else {
        return Ok(());
    };
    let Some(play_session_id) = play_session_id else {
        return Ok(());
    };
    stop_encoding(&upstream, &play_session_id).await
}

pub async fn stop_encoding(upstream: &Upstream, play_session_id: &str) -> Result<()> {
    // Goes into a URL: refuse anything but an id.
    if !play_session_id.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Ok(());
    }
    let request = ApiRequest {
        method: "DELETE".into(),
        path: format!(
            "/Videos/ActiveEncodings?deviceId={}&playSessionId={play_session_id}",
            upstream.device_id
        ),
        headers: Default::default(),
        body: None,
    };
    jellyfin::send(
        &upstream.base_url,
        upstream.allow_invalid_certs,
        &upstream.device_id,
        &upstream.token,
        request,
    )
    .await?;
    Ok(())
}
