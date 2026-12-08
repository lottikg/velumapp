use crate::{credentials, error::Result};

/// Drops a local token without contacting the server, e.g. after the server
/// reported it as expired.
#[tauri::command]
pub async fn clear_token(server_id: String, user_id: String) -> Result<()> {
    credentials::delete(&server_id, &user_id).await
}
