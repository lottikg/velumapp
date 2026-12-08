use tauri::State;

use crate::{
    config::{ConfigStore, User},
    credentials,
    error::Result,
    jellyfin,
};

/// One device id per username, so signing in a second user on the same server
/// does not replace the first user's session.
fn device_id(install_id: &str, username: &str) -> String {
    // FNV-1a: only needs to be stable, not secure.
    let hash = username
        .trim()
        .to_lowercase()
        .bytes()
        .fold(0xcbf29ce484222325u64, |h, b| {
            (h ^ u64::from(b)).wrapping_mul(0x100000001b3)
        });
    format!("{install_id}-{hash:016x}")
}

/// Signs in and stores the token. The password is used once and never saved.
#[tauri::command]
pub async fn login(
    store: State<'_, ConfigStore>,
    server_id: String,
    username: String,
    password: String,
) -> Result<String> {
    let config = store.snapshot();
    let server = config.server(&server_id)?;
    let device_id = device_id(&config.install_id, &username);
    let session = jellyfin::authenticate(
        &server.url,
        server.allow_invalid_certs,
        &device_id,
        username.trim(),
        &password,
    )
    .await?;

    credentials::store(&server_id, &session.user_id, session.token).await?;
    store.update(|config| {
        let server = config.server_mut(&server_id)?;
        let user = User {
            id: session.user_id.clone(),
            name: session.user_name,
            device_id,
        };
        match server.users.iter_mut().find(|u| u.id == user.id) {
            Some(existing) => *existing = user,
            None => server.users.push(user),
        }
        server.active_user_id = Some(session.user_id.clone());
        config.active_server_id = Some(server_id.clone());
        Ok(())
    })?;
    Ok(session.user_id)
}

/// Ends the session on the server (best effort) and forgets the token locally.
/// With `forget`, the user is also removed from the saved list.
#[tauri::command]
pub async fn logout(
    store: State<'_, ConfigStore>,
    server_id: String,
    user_id: String,
    forget: bool,
) -> Result<()> {
    let config = store.snapshot();
    let server = config.server(&server_id)?;
    let user = server.user(&user_id)?;
    if let Some(token) = credentials::read(&server_id, &user_id).await? {
        let request = jellyfin::ApiRequest {
            method: "POST".into(),
            path: "/Sessions/Logout".into(),
            headers: Default::default(),
            body: None,
        };
        // The server may be offline; signing out locally must still work.
        let _ = jellyfin::send(
            &server.url,
            server.allow_invalid_certs,
            &user.device_id,
            &token,
            request,
        )
        .await;
        credentials::delete(&server_id, &user_id).await?;
    }
    store.update(|config| {
        let server = config.server_mut(&server_id)?;
        if forget {
            server.users.retain(|u| u.id != user_id);
        }
        if server.active_user_id.as_deref() == Some(user_id.as_str()) {
            server.active_user_id = None;
        }
        Ok(())
    })
}

/// Switches to a user that already signed in on this server.
#[tauri::command]
pub async fn set_active_user(
    store: State<'_, ConfigStore>,
    server_id: String,
    user_id: String,
) -> Result<()> {
    store.update(|config| {
        let server = config.server_mut(&server_id)?;
        server.user(&user_id)?;
        server.active_user_id = Some(user_id.clone());
        config.active_server_id = Some(server_id.clone());
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::device_id;

    #[test]
    fn device_id_is_stable_per_user() {
        assert_eq!(device_id("i", "Ana "), device_id("i", "ana"));
        assert_ne!(device_id("i", "ana"), device_id("i", "bia"));
    }
}
