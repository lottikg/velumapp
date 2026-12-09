//! Updates published as GitHub releases. The plugin refuses any package not
//! signed with the key whose public half is in `tauri.conf.json`.

use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::error::{Error, ErrorKind, Result};

/// Event with the downloaded percentage.
const PROGRESS: &str = "update-progress";

/// The update found by the last check: the webview cannot choose what to install.
#[derive(Default)]
pub struct Pending(Mutex<Option<Update>>);

#[derive(Serialize)]
pub struct Available {
    version: String,
}

fn failed(e: impl std::fmt::Display) -> Error {
    Error::new(ErrorKind::Update, e.to_string())
}

#[tauri::command]
pub async fn check_update(
    app: AppHandle,
    pending: State<'_, Pending>,
) -> Result<Option<Available>> {
    // A development build must not replace itself with a release.
    if cfg!(debug_assertions) {
        return Ok(None);
    }
    let update = app
        .updater()
        .map_err(failed)?
        .check()
        .await
        .map_err(failed)?;
    let available = update.as_ref().map(|u| Available {
        version: u.version.clone(),
    });
    *pending.0.lock().expect("update lock") = update;
    Ok(available)
}

/// Downloads, verifies, installs and restarts. On Windows the installer closes
/// the app by itself.
#[tauri::command]
pub async fn install_update(app: AppHandle, pending: State<'_, Pending>) -> Result<()> {
    let update = pending
        .0
        .lock()
        .expect("update lock")
        .clone()
        .ok_or_else(|| Error::new(ErrorKind::Update, "no update to install"))?;
    let progress = app.clone();
    let (mut received, mut shown) = (0_u64, 0);
    update
        .download_and_install(
            move |chunk, total| {
                received += chunk as u64;
                if let Some(total) = total.filter(|t| *t > 0) {
                    let percent = (received * 100 / total).min(100);
                    if percent != shown {
                        shown = percent;
                        let _ = progress.emit(PROGRESS, percent);
                    }
                }
            },
            || {},
        )
        .await
        .map_err(failed)?;
    app.restart()
}
