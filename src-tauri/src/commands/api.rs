use tauri::State;

use crate::{
    config::ConfigStore,
    credentials,
    error::{Error, ErrorKind, Result},
    jellyfin::{self, ApiRequest, ApiResponse},
};

/// Authenticated request on behalf of a signed-in user. Used by the Axios
/// adapter that backs `@jellyfin/sdk`.
#[tauri::command]
pub async fn jellyfin_request(
    store: State<'_, ConfigStore>,
    server_id: String,
    user_id: String,
    request: ApiRequest,
) -> Result<ApiResponse> {
    let config = store.snapshot();
    let server = config.server(&server_id)?;
    let user = server.user(&user_id)?;
    let token = credentials::read(&server_id, &user_id)
        .await?
        .ok_or_else(|| Error::new(ErrorKind::Unauthorized, "no session"))?;
    jellyfin::send(
        &server.url,
        server.allow_invalid_certs,
        &user.device_id,
        &token,
        request,
    )
    .await
}
