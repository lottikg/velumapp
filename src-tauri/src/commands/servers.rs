use serde::{Deserialize, Serialize};
use tauri::State;

use crate::{
    config::{Config, ConfigStore, Server},
    credentials,
    error::{Error, ErrorKind, Result},
    jellyfin::{self, ServerInfo},
};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UserView {
    id: String,
    name: String,
    has_session: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerView {
    id: String,
    name: String,
    url: String,
    allow_invalid_certs: bool,
    users: Vec<UserView>,
    active_user_id: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServersView {
    servers: Vec<ServerView>,
    active_server_id: Option<String>,
}

/// Adds to the stored config whether each user still has a token.
async fn view(config: Config) -> Result<ServersView> {
    let mut servers = Vec::new();
    for server in config.servers {
        let mut users = Vec::new();
        for user in server.users {
            // An unavailable credential store must not hide the server list: the
            // user is asked to sign in, and signing in reports the actual error.
            let has_session = matches!(credentials::read(&server.id, &user.id).await, Ok(Some(_)));
            users.push(UserView {
                id: user.id,
                name: user.name,
                has_session,
            });
        }
        servers.push(ServerView {
            id: server.id,
            name: server.name,
            url: server.url,
            allow_invalid_certs: server.allow_invalid_certs,
            users,
            active_user_id: server.active_user_id,
        });
    }
    Ok(ServersView {
        servers,
        active_server_id: config.active_server_id,
    })
}

#[tauri::command]
pub async fn get_servers(store: State<'_, ConfigStore>) -> Result<ServersView> {
    view(store.snapshot()).await
}

#[tauri::command]
pub async fn probe_server(url: String, allow_invalid_certs: bool) -> Result<ServerInfo> {
    jellyfin::probe(&url, allow_invalid_certs).await
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerInput {
    /// Absent when adding a server.
    id: Option<String>,
    name: String,
    url: String,
    allow_invalid_certs: bool,
}

/// Adds or edits a server after a successful health check.
#[tauri::command]
pub async fn save_server(store: State<'_, ConfigStore>, server: ServerInput) -> Result<String> {
    let info = jellyfin::probe(&server.url, server.allow_invalid_certs).await?;
    let name = match server.name.trim() {
        "" => info.server_name,
        name => name.to_string(),
    };

    // A token belongs to the address it was issued by: changing the URL forgets
    // the sessions, so a token is never sent to a different host.
    let mut stale_users = Vec::new();
    let id = store.update(|config| {
        let duplicate = config
            .servers
            .iter()
            .any(|s| s.url == info.url && Some(&s.id) != server.id.as_ref());
        if duplicate {
            return Err(Error::new(ErrorKind::DuplicateServer, info.url.clone()));
        }
        match &server.id {
            Some(id) => {
                let current = config.server_mut(id)?;
                if current.url != info.url {
                    stale_users = current.users.drain(..).map(|u| u.id).collect();
                    current.active_user_id = None;
                }
                current.name = name;
                current.url = info.url;
                current.allow_invalid_certs = server.allow_invalid_certs;
                Ok(id.clone())
            }
            None => {
                let id = uuid::Uuid::new_v4().to_string();
                config.servers.push(Server {
                    id: id.clone(),
                    name,
                    url: info.url,
                    allow_invalid_certs: server.allow_invalid_certs,
                    users: Vec::new(),
                    active_user_id: None,
                });
                config.active_server_id = Some(id.clone());
                Ok(id)
            }
        }
    })?;
    for user_id in stale_users {
        credentials::delete(&id, &user_id).await?;
    }
    Ok(id)
}

#[tauri::command]
pub async fn delete_server(store: State<'_, ConfigStore>, id: String) -> Result<()> {
    // Delete tokens first: if that fails the server stays listed and the user
    // can retry, instead of leaving orphan secrets behind.
    for user in &store.snapshot().server(&id)?.users {
        credentials::delete(&id, &user.id).await?;
    }
    store.update(|config| {
        config.servers.retain(|s| s.id != id);
        if config.active_server_id.as_deref() == Some(id.as_str()) {
            config.active_server_id = config.servers.first().map(|s| s.id.clone());
        }
        Ok(())
    })
}

#[tauri::command]
pub async fn set_active_server(store: State<'_, ConfigStore>, id: String) -> Result<()> {
    store.update(|config| {
        config.server(&id)?;
        config.active_server_id = Some(id.clone());
        Ok(())
    })
}
