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

#[tauri::command]
pub async fn open_stream(
    store: State<'_, ConfigStore>,
    proxy: State<'_, StreamProxy>,
    server_id: String,
    user_id: String,
) -> Result<StreamSession> {
    let config = store.snapshot();
    let server = config.server(&server_id)?;
    let user = server.user(&user_id)?;
    let token = credentials::read(&server_id, &user_id)
        .await?
        .ok_or_else(|| Error::new(ErrorKind::Unauthorized, "no session"))?;
    let (session_id, base_url) = proxy.open(Upstream {
        base_url: server.url.clone(),
        allow_invalid_certs: server.allow_invalid_certs,
        device_id: user.device_id.clone(),
        token,
    });
    Ok(StreamSession {
        session_id,
        base_url,
    })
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
    let Some(play_session_id) =
        play_session_id.filter(|id| id.chars().all(|c| c.is_ascii_alphanumeric()))
    else {
        return Ok(());
    };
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
