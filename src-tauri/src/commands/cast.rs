use serde::Deserialize;
use serde_json::Value;
use tauri::State;

use crate::{
    cast::{Cast, Command, Device, Media, Subtitle},
    config::ConfigStore,
    error::{Error, ErrorKind, Result},
};

use super::playback::{stop_encoding, upstream_for};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CastSubtitle {
    id: u32,
    path: String,
    name: String,
    language: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CastRequest {
    load_id: String,
    item_id: String,
    media_source_id: String,
    play_session_id: Option<String>,
    path: String,
    hls: bool,
    container: Option<String>,
    title: String,
    start_seconds: f64,
    subtitles: Vec<CastSubtitle>,
    active_subtitle: Option<u32>,
    text_style: Value,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum CastCommand {
    Play,
    Pause,
    Stop,
    Seek { position: f64 },
    Volume { level: f64 },
    Muted { muted: bool },
    Subtitle { id: Option<u32> },
    TextStyle { style: Value },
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
    let paths = request.subtitles.iter().map(|s| &s.path);
    if !paths.chain([&request.path]).all(|p| p.starts_with('/')) {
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
        load_id: request.load_id,
        item_id: request.item_id,
        media_source_id: request.media_source_id,
        path: request.path,
        content_type,
        title: request.title,
        start_seconds: request.start_seconds,
        subtitles: request
            .subtitles
            .into_iter()
            .map(|s| Subtitle {
                id: s.id,
                path: s.path,
                name: s.name,
                language: s.language,
            })
            .collect(),
        active_subtitle: request.active_subtitle,
        text_style: request.text_style,
    };
    let server = upstream.clone();
    let transcoding = request.play_session_id.filter(|_| request.hls);
    let release = Box::pin(async move {
        if let Some(session) = transcoding {
            let _ = stop_encoding(&server, &session).await;
        }
    });
    cast.play(&device_id, upstream, media, release).await
}

#[tauri::command]
pub async fn cast_command(cast: State<'_, Cast>, command: CastCommand) -> Result<()> {
    cast.command(match command {
        CastCommand::Play => Command::Play,
        CastCommand::Pause => Command::Pause,
        CastCommand::Stop => Command::Stop,
        CastCommand::Seek { position } => Command::Seek(position),
        CastCommand::Volume { level } => Command::Volume(level),
        CastCommand::Muted { muted } => Command::Muted(muted),
        CastCommand::Subtitle { id } => Command::Subtitle(id),
        CastCommand::TextStyle { style } => Command::TextStyle(style),
    })
    .await;
    Ok(())
}
