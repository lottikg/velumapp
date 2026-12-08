//! Access tokens in the OS credential store (Windows Credential Manager or
//! Secret Service). There is deliberately no command that returns a token.

use crate::error::{Error, ErrorKind, Result};

const SERVICE: &str = "net.lottikg.velum";

fn account(server_id: &str, user_id: &str) -> String {
    format!("{server_id}:{user_id}")
}

/// Credential store calls block (D-Bus on Linux), so keep them off the async
/// runtime threads.
async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> keyring::Result<T> + Send + 'static,
) -> Result<T> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| Error::new(ErrorKind::Keyring, e.to_string()))?
        .map_err(Error::from)
}

pub async fn store(server_id: &str, user_id: &str, token: String) -> Result<()> {
    let account = account(server_id, user_id);
    blocking(move || keyring::Entry::new(SERVICE, &account)?.set_password(&token)).await
}

pub async fn read(server_id: &str, user_id: &str) -> Result<Option<String>> {
    let account = account(server_id, user_id);
    blocking(
        move || match keyring::Entry::new(SERVICE, &account)?.get_password() {
            Ok(token) => Ok(Some(token)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(e),
        },
    )
    .await
}

pub async fn delete(server_id: &str, user_id: &str) -> Result<()> {
    let account = account(server_id, user_id);
    blocking(
        move || match keyring::Entry::new(SERVICE, &account)?.delete_credential() {
            Err(keyring::Error::NoEntry) => Ok(()),
            other => other,
        },
    )
    .await
}
