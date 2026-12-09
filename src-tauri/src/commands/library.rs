use tauri::{AppHandle, Emitter, State};

use crate::{config::ConfigStore, error::Result, library::Watcher};

use super::playback::upstream_for;

/// Tells the interface, through the `library-changed` event, when the server's
/// library changes. Replaces any earlier watch.
#[tauri::command]
pub async fn watch_library(
    app: AppHandle,
    store: State<'_, ConfigStore>,
    watcher: State<'_, Watcher>,
    server_id: String,
    user_id: String,
) -> Result<()> {
    let upstream = upstream_for(&store, &server_id, &user_id).await?;
    watcher.start(upstream, move || {
        let _ = app.emit("library-changed", ());
    });
    Ok(())
}

#[tauri::command]
pub fn unwatch_library(watcher: State<'_, Watcher>) {
    watcher.stop();
}
