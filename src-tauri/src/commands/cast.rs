use serde::Deserialize;
use serde_json::Value;
use tauri::State;

use crate::{
    cast::{Cast, Command, Device, Media, Music, Subtitle},
    config::ConfigStore,
    downloads::Shared as Downloads,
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
pub struct CastMusic {
    artist: String,
    album: String,
    /// Server path of the cover.
    cover: Option<String>,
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
    #[serde(default)]
    subtitles: Vec<CastSubtitle>,
    #[serde(default)]
    active_subtitle: Option<u32>,
    #[serde(default)]
    text_style: Value,
    /// Present when casting a song.
    music: Option<CastMusic>,
    /// Present when casting a download: the paths are then names of its files.
    #[serde(default)]
    download_id: Option<String>,
}

/// What the device is told it is receiving.
fn content_type(hls: bool, container: Option<&str>, music: bool) -> &'static str {
    let has = |name: &str| container.is_some_and(|c| c.to_ascii_lowercase().contains(name));
    match (hls, music) {
        (true, _) => "application/x-mpegURL",
        (false, true) if has("mp3") => "audio/mpeg",
        (false, true) if has("flac") => "audio/flac",
        (false, true) if has("wav") => "audio/wav",
        (false, true) if has("ogg") || has("oga") || has("opus") => "audio/ogg",
        (false, true) if has("webm") => "audio/webm",
        (false, true) => "audio/mp4",
        (false, false) if has("webm") => "video/webm",
        (false, false) => "video/mp4",
    }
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
/// Opens the receiver on the device and leaves it on its waiting screen.
#[tauri::command]
pub async fn cast_connect(
    store: State<'_, ConfigStore>,
    cast: State<'_, Cast>,
    server_id: String,
    user_id: String,
    device_id: String,
) -> Result<()> {
    let upstream = upstream_for(&store, &server_id, &user_id).await?;
    cast.connect_idle(&device_id, upstream).await
}

#[tauri::command]
pub async fn cast_play(
    store: State<'_, ConfigStore>,
    cast: State<'_, Cast>,
    downloads: State<'_, Downloads>,
    server_id: String,
    user_id: String,
    device_id: String,
    request: CastRequest,
) -> Result<()> {
    let paths = request.subtitles.iter().map(|s| &s.path);
    let cover = request.music.iter().filter_map(|m| m.cover.as_ref());
    if !paths
        .chain(cover)
        .chain([&request.path])
        .all(|p| p.starts_with('/'))
    {
        return Err(Error::new(ErrorKind::InvalidUrl, "invalid path"));
    }
    // A download is read from the disk: the webview names it, never a folder.
    let folder = match &request.download_id {
        Some(id) => Some(downloads.playable_folder(id)?),
        None => None,
    };
    let upstream = upstream_for(&store, &server_id, &user_id).await?;
    let content_type = content_type(
        request.hls,
        request.container.as_deref(),
        request.music.is_some(),
    );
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
        music: request.music.map(|m| Music {
            artist: m.artist,
            album: m.album,
            cover: m.cover,
        }),
        folder: folder.clone(),
    };
    let server = upstream.clone();
    let transcoding = request
        .play_session_id
        .filter(|_| request.hls && folder.is_none());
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

#[cfg(test)]
mod tests {
    use super::content_type;

    #[test]
    fn names_what_the_device_receives() {
        assert_eq!(content_type(true, None, true), "application/x-mpegURL");
        assert_eq!(content_type(false, Some("mp3"), true), "audio/mpeg");
        assert_eq!(content_type(false, Some("FLAC"), true), "audio/flac");
        assert_eq!(
            content_type(false, Some("mov,mp4,m4a,3gp,3g2,mj2"), true),
            "audio/mp4"
        );
        assert_eq!(content_type(false, Some("webm"), false), "video/webm");
        assert_eq!(
            content_type(false, Some("matroska,webm"), false),
            "video/webm"
        );
        assert_eq!(content_type(false, None, false), "video/mp4");
    }
}
