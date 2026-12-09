use std::path::PathBuf;

use serde_json::Value;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

use crate::{
    config::ConfigStore,
    downloads::{Download, NewDownload, Shared},
    error::{Error, ErrorKind, Result},
    jellyfin::{self, ApiRequest},
    stream::StreamProxy,
};

use super::playback::{StreamSession, upstream_for};

/// Jellyfin lets the administrator forbid downloads per user. Streaming
/// endpoints do not enforce it, so the app does.
async fn ensure_allowed(store: &ConfigStore, server_id: &str, user_id: &str) -> Result<()> {
    let upstream = upstream_for(store, server_id, user_id).await?;
    let response = jellyfin::send(
        &upstream.base_url,
        upstream.allow_invalid_certs,
        &upstream.device_id,
        &upstream.token,
        ApiRequest {
            method: "GET".into(),
            path: "/Users/Me".into(),
            headers: Default::default(),
            body: None,
        },
    )
    .await?;
    if response.status == 401 {
        return Err(Error::new(ErrorKind::Unauthorized, "session expired"));
    }
    let user: Value = serde_json::from_str(&response.body)
        .map_err(|e| Error::new(ErrorKind::Http, e.to_string()))?;
    if user["Policy"]["EnableContentDownloading"] == Value::Bool(false) {
        return Err(Error::new(ErrorKind::Forbidden, "downloads are disabled"));
    }
    Ok(())
}

#[tauri::command]
pub fn list_downloads(
    downloads: State<'_, Shared>,
    server_id: String,
    user_id: String,
) -> Vec<Download> {
    downloads.list(&server_id, &user_id)
}

#[tauri::command]
pub async fn start_download(
    store: State<'_, ConfigStore>,
    downloads: State<'_, Shared>,
    server_id: String,
    user_id: String,
    request: NewDownload,
) -> Result<Download> {
    ensure_allowed(&store, &server_id, &user_id).await?;
    downloads.add(&server_id, &user_id, request)
}

#[tauri::command]
pub fn pause_download(downloads: State<'_, Shared>, id: String) -> Result<()> {
    downloads.pause(&id)
}

#[tauri::command]
pub fn resume_download(downloads: State<'_, Shared>, id: String) -> Result<()> {
    downloads.resume(&id)
}

/// Also cancels it if still in progress.
#[tauri::command]
pub async fn delete_download(downloads: State<'_, Shared>, id: String) -> Result<()> {
    downloads.delete(&id)
}

/// Serves a finished download to the player, without the network.
#[tauri::command]
pub fn open_download(
    downloads: State<'_, Shared>,
    proxy: State<'_, StreamProxy>,
    id: String,
) -> Result<StreamSession> {
    let (session_id, base_url) = proxy.open_folder(downloads.playable_folder(&id)?);
    Ok(StreamSession::new(session_id, base_url))
}

#[tauri::command]
pub fn save_download_progress(
    downloads: State<'_, Shared>,
    id: String,
    position_ticks: i64,
    played: bool,
) -> Result<()> {
    downloads.set_progress(&id, position_ticks, played)
}

#[tauri::command]
pub fn record_download_play(downloads: State<'_, Shared>, id: String, at: u64) -> Result<()> {
    downloads.add_play(&id, at)
}

#[tauri::command]
pub fn mark_plays_synced(downloads: State<'_, Shared>, id: String, count: u32) -> Result<()> {
    downloads.plays_synced(&id, count)
}

#[tauri::command]
pub fn mark_download_synced(
    downloads: State<'_, Shared>,
    id: String,
    seen: u64,
    position_ticks: i64,
    played: bool,
) -> Result<()> {
    downloads.set_synced(&id, seen, position_ticks, played)
}

/// Without a user, counts every download of the server.
#[tauri::command]
pub fn count_downloads(
    downloads: State<'_, Shared>,
    server_id: String,
    user_id: Option<String>,
) -> usize {
    downloads.count(&server_id, user_id.as_deref())
}

#[tauri::command]
pub async fn release_downloads(
    downloads: State<'_, Shared>,
    server_id: String,
    user_id: Option<String>,
    delete_files: bool,
) -> Result<()> {
    downloads.release(&server_id, user_id.as_deref(), delete_files)
}

#[tauri::command]
pub fn get_download_dir(downloads: State<'_, Shared>) -> PathBuf {
    downloads.dir()
}

/// The folder is picked in a native dialog, so the webview cannot choose an
/// arbitrary location. Returns the folder in use afterwards.
#[tauri::command]
pub async fn choose_download_dir(app: AppHandle, downloads: State<'_, Shared>) -> Result<PathBuf> {
    let (sender, receiver) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_directory(downloads.dir())
        .pick_folder(move |folder| {
            let _ = sender.send(folder);
        });
    if let Ok(Some(folder)) = receiver.await {
        let folder = folder
            .into_path()
            .map_err(|e| Error::new(ErrorKind::Storage, e.to_string()))?;
        downloads.set_dir(folder)?;
    }
    Ok(downloads.dir())
}
