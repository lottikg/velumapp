use serde::Deserialize;
use tauri::State;

use crate::{
    cast::{Cast, Command, Device, Media, Status},
    config::ConfigStore,
    error::{Error, ErrorKind, Result},
};

use super::playback::{stop_encoding, upstream_for};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CastRequest {
    item_id: String,
    media_source_id: String,
    play_session_id: Option<String>,
    path: String,
    hls: bool,
    container: Option<String>,
    title: String,
    start_seconds: f64,
}

#[tauri::command]
pub async fn discover_cast_devices(cast: State<'_, Cast>) -> Result<Vec<Device>> {
    cast.discover().await
}

/// The webview names a device found by the search and server video paths; it
/// cannot choose network addresses.
#[tauri::command]
pub async fn cast_play(
    store: State<'_, ConfigStore>,
    cast: State<'_, Cast>,
    server_id: String,
    user_id: String,
    device_id: String,
    request: CastRequest,
) -> Result<()> {
    if !request.path.starts_with('/') {
        return Err(Error::new(ErrorKind::InvalidUrl, "invalid path"));
    }
    let upstream = upstream_for(&store, &server_id, &user_id).await?;
    let content_type = if request.hls {
        "application/x-mpegURL"
    } else if request
        .container
        .as_deref()
        .is_some_and(|c| c.contains("webm"))
    {
        "video/webm"
    } else {
        "video/mp4"
    };
    let media = Media {
        item_id: request.item_id,
        media_source_id: request.media_source_id,
        path: request.path,
        content_type,
        title: request.title,
        start_seconds: request.start_seconds,
    };
    let server = upstream.clone();
    let transcoding = request.play_session_id.filter(|_| request.hls);
    cast.play(&device_id, upstream, media, async move {
        if let Some(session) = transcoding {
            let _ = stop_encoding(&server, &session).await;
        }
    })
    .await
}

#[tauri::command]
pub async fn cast_command(cast: State<'_, Cast>, command: String) -> Result<()> {
    let command = match command.as_str() {
        "play" => Command::Play,
        "pause" => Command::Pause,
        "stop" => Command::Stop,
        _ => return Err(Error::new(ErrorKind::Unsupported, "unknown command")),
    };
    cast.command(command).await;
    Ok(())
}

#[tauri::command]
pub fn get_cast_status(cast: State<'_, Cast>) -> Option<Status> {
    cast.status()
}
