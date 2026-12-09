mod cast;
mod commands;
mod config;
mod credentials;
mod downloads;
mod error;
mod jellyfin;
mod library;
mod media;
mod stream;

use std::sync::Arc;

use tauri::{AppHandle, Emitter, Manager};

/// Event telling the interface to reload the download list.
const DOWNLOADS_CHANGED: &str = "downloads-changed";

/// Event carrying the state of the cast session.
const CAST_STATUS: &str = "cast-status";

/// Processes the download queue for as long as the app runs.
async fn download_worker(app: AppHandle) {
    let queue = app.state::<downloads::Shared>().inner().clone();
    loop {
        let Some(job) = queue.start_next() else {
            queue.idle().await;
            continue;
        };
        let store = app.state::<config::ConfigStore>();
        let upstream = commands::playback::upstream_for(
            &store,
            &job.download.server_id,
            &job.download.user_id,
        )
        .await;
        queue.perform(&job, upstream.clone()).await;
        // Frees the server's encoder, whether it finished or was interrupted.
        if let (Ok(upstream), Some(session)) = (&upstream, &job.download.play_session_id)
            && job.download.kind == downloads::Kind::Converted
        {
            let _ = commands::playback::stop_encoding(upstream, session).await;
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
/// Two TLS providers are linked (the HTTP client's and the updater's), so
/// Rustls cannot pick one by itself and panics when a connection does not
/// name its own, as the library's WebSocket does for `wss`. Chosen once here.
fn install_crypto_provider() {
    // Already installed is fine: the first choice stands.
    let _ = tokio_rustls::rustls::crypto::aws_lc_rs::default_provider().install_default();
}

pub fn run() {
    install_crypto_provider();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(commands::update::Pending::default())
        .register_asynchronous_uri_scheme_protocol(media::SCHEME, |context, request, responder| {
            let app = context.app_handle().clone();
            tauri::async_runtime::spawn(async move {
                responder.respond(media::respond(&app, request.uri().path()).await);
            });
        })
        .setup(|app| {
            let dir = app.path().app_config_dir()?;
            app.manage(config::ConfigStore::load(dir.join("config.json"))?);
            app.manage(stream::StreamProxy::start()?);
            app.manage(library::Watcher::default());

            let default_dir = app
                .path()
                .video_dir()
                .or_else(|_| app.path().app_data_dir())?
                .join("Velum");
            let handle = app.handle().clone();
            app.manage::<downloads::Shared>(Arc::new(downloads::Downloads::load(
                app.path().app_data_dir()?.join("downloads.json"),
                default_dir,
                move || {
                    let _ = handle.emit(DOWNLOADS_CHANGED, ());
                },
            )?));
            tauri::async_runtime::spawn(download_worker(app.handle().clone()));

            let handle = app.handle().clone();
            app.manage(cast::Cast::new(move |status| {
                let _ = handle.emit(CAST_STATUS, status);
            }));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::servers::get_servers,
            commands::servers::probe_server,
            commands::servers::save_server,
            commands::servers::delete_server,
            commands::servers::set_active_server,
            commands::auth::login,
            commands::auth::logout,
            commands::auth::set_active_user,
            commands::credentials::clear_token,
            commands::api::jellyfin_request,
            commands::playback::open_stream,
            commands::playback::close_stream,
            commands::downloads::list_downloads,
            commands::downloads::start_download,
            commands::downloads::pause_download,
            commands::downloads::resume_download,
            commands::downloads::delete_download,
            commands::downloads::open_download,
            commands::library::watch_library,
            commands::library::unwatch_library,
            commands::downloads::save_download_progress,
            commands::downloads::mark_download_synced,
            commands::downloads::record_download_play,
            commands::downloads::mark_plays_synced,
            commands::downloads::count_downloads,
            commands::downloads::release_downloads,
            commands::downloads::get_download_dir,
            commands::downloads::choose_download_dir,
            commands::cast::discover_cast_devices,
            commands::cast::cast_connect,
            commands::cast::cast_play,
            commands::cast::cast_command,
            commands::update::check_update,
            commands::update::install_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use tokio_rustls::rustls::{ClientConfig, RootCertStore};

    #[test]
    fn a_connection_that_names_no_provider_does_not_panic() {
        super::install_crypto_provider();
        super::install_crypto_provider();
        // What the WebSocket library does for `wss` without its own settings.
        let _ = ClientConfig::builder()
            .with_root_certificates(RootCertStore::empty())
            .with_no_client_auth();
    }
}
