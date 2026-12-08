mod commands;
mod config;
mod credentials;
mod error;
mod jellyfin;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_config_dir()?;
            app.manage(config::ConfigStore::load(dir.join("config.json"))?);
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
