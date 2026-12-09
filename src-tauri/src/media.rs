//! `velum-img://` protocol: lets `<img>` show server images while the download
//! happens in Rust, honoring the per-server certificate option.
//!
//! The only accepted shapes are `serverId/itemId/imageType/tag/maxWidth` and
//! `download/downloadId` (the saved poster of a download), so the webview cannot
//! use it to fetch arbitrary URLs or files.

use percent_encoding::percent_decode_str;
use tauri::{
    AppHandle, Manager,
    http::{Response, StatusCode},
};

use crate::{config::ConfigStore, downloads, jellyfin};

pub const SCHEME: &str = "velum-img";

const IMAGE_TYPES: [&str; 4] = ["Primary", "Backdrop", "Thumb", "Logo"];
const MAX_WIDTH: u32 = 3840;

struct ImageRequest {
    server_id: String,
    api_path: String,
}

fn parse(uri_path: &str) -> Option<ImageRequest> {
    let decoded = percent_decode_str(uri_path.strip_prefix('/')?)
        .decode_utf8()
        .ok()?;
    let [server_id, item_id, kind, tag, width] =
        <[&str; 5]>::try_from(decoded.split('/').collect::<Vec<_>>()).ok()?;
    let is_id = |s: &str| !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
    let width: u32 = width.parse().ok()?;
    if !(is_id(item_id) && is_id(tag) && IMAGE_TYPES.contains(&kind) && width <= MAX_WIDTH) {
        return None;
    }
    Some(ImageRequest {
        server_id: server_id.to_string(),
        api_path: format!("/Items/{item_id}/Images/{kind}?tag={tag}&maxWidth={width}&quality=90"),
    })
}

fn empty(status: StatusCode) -> Response<Vec<u8>> {
    let mut response = Response::new(Vec::new());
    *response.status_mut() = status;
    response
}

/// The poster saved with a download, available offline.
fn poster(app: &AppHandle, uri_path: &str) -> Option<Response<Vec<u8>>> {
    let decoded = percent_decode_str(uri_path.strip_prefix('/')?)
        .decode_utf8()
        .ok()?;
    let id = decoded.strip_prefix("download/")?;
    let queue = app.try_state::<downloads::Shared>()?;
    Some(
        queue
            .get(id)
            .ok()
            .and_then(|d| std::fs::read(d.folder.join(downloads::POSTER_FILE)).ok())
            .and_then(|bytes| {
                Response::builder()
                    .header("Content-Type", "image/jpeg")
                    .body(bytes)
                    .ok()
            })
            .unwrap_or_else(|| empty(StatusCode::NOT_FOUND)),
    )
}

pub async fn respond(app: &AppHandle, uri_path: &str) -> Response<Vec<u8>> {
    if let Some(response) = poster(app, uri_path) {
        return response;
    }
    let Some(request) = parse(uri_path) else {
        return empty(StatusCode::BAD_REQUEST);
    };
    let config = app.state::<ConfigStore>().snapshot();
    let Ok(server) = config.server(&request.server_id) else {
        return empty(StatusCode::NOT_FOUND);
    };
    match jellyfin::image(&server.url, server.allow_invalid_certs, &request.api_path).await {
        Ok(image) => Response::builder()
            .header("Content-Type", image.content_type)
            // The page also fetches covers, for the system's media controls.
            // Only this app's webview can reach the protocol.
            .header("Access-Control-Allow-Origin", "*")
            // The tag changes whenever the image does.
            .header("Cache-Control", "private, max-age=31536000, immutable")
            .body(image.bytes)
            .unwrap_or_else(|_| empty(StatusCode::BAD_GATEWAY)),
        Err(_) => empty(StatusCode::BAD_GATEWAY),
    }
}

#[cfg(test)]
mod tests {
    use super::parse;

    #[test]
    fn builds_the_image_path() {
        let request = parse("/server-1%2Fabc123%2FPrimary%2Fdeadbeef%2F300").unwrap();
        assert_eq!(request.server_id, "server-1");
        assert_eq!(
            request.api_path,
            "/Items/abc123/Images/Primary?tag=deadbeef&maxWidth=300&quality=90"
        );
    }

    #[test]
    fn rejects_anything_else() {
        for bad in [
            "",
            "/s",
            "/s/item/Primary/tag",
            "/s/item/Primary/tag/300/extra",
            "/s/..%2F..%2FUsers/Primary/tag/300",
            "/s/item/Secret/tag/300",
            "/s/item/Primary/tag%3Fapi_key%3Dx/300",
            "/s/item/Primary/tag/99999",
        ] {
            assert!(parse(bad).is_none(), "{bad}");
        }
    }
}
