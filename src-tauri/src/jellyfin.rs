//! HTTP access to Jellyfin servers. All traffic goes through here, which
//! avoids CORS and keeps tokens out of the webview.

use std::{collections::HashMap, sync::OnceLock, time::Duration};

use reqwest::{Method, StatusCode, redirect::Policy};
use serde::{Deserialize, Serialize};
use url::Url;

use crate::error::{Error, ErrorKind, Result};

pub const CLIENT_NAME: &str = "Velum";
/// Same floor as `@jellyfin/sdk` 1.x.
const MINIMUM_SERVER_VERSION: (u32, u32) = (10, 10);

/// Normalizes user input into a base URL without trailing slash. A missing
/// scheme means HTTPS: plain HTTP must be asked for explicitly.
pub fn normalize_url(input: &str) -> Result<String> {
    let invalid = |m: &str| Error::new(ErrorKind::InvalidUrl, m);
    let input = input.trim();
    if input.is_empty() {
        return Err(invalid("empty URL"));
    }
    let with_scheme = if input.contains("://") {
        input.to_string()
    } else {
        format!("https://{input}")
    };
    let url = Url::parse(&with_scheme).map_err(|e| invalid(&e.to_string()))?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err(invalid("only http and https are supported"));
    }
    if url.host_str().is_none() {
        return Err(invalid("missing host"));
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err(invalid("credentials are not allowed in the URL"));
    }
    if url.query().is_some() || url.fragment().is_some() {
        return Err(invalid("query and fragment are not allowed"));
    }
    Ok(url.as_str().trim_end_matches('/').to_string())
}

/// Joins an API path to the server base URL, refusing anything that would send
/// the token outside of it.
pub fn api_url(base: &str, path: &str) -> Result<Url> {
    let invalid = || Error::new(ErrorKind::InvalidUrl, format!("invalid API path: {path}"));
    if !path.starts_with('/') || path.starts_with("//") {
        return Err(invalid());
    }
    let base = Url::parse(base).map_err(|_| invalid())?;
    let prefix = base.path().trim_end_matches('/').to_string();
    let url = Url::parse(&format!("{}{path}", base.as_str().trim_end_matches('/')))
        .map_err(|_| invalid())?;
    // `..` segments are resolved by the parser, so check the result.
    if url.origin() != base.origin() || !url.path().starts_with(&format!("{prefix}/")) {
        return Err(invalid());
    }
    Ok(url)
}

fn client(allow_invalid_certs: bool, redirect: Policy) -> Result<reqwest::Client> {
    Ok(reqwest::Client::builder()
        .user_agent(concat!("Velum/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(30))
        .danger_accept_invalid_certs(allow_invalid_certs)
        .redirect(redirect)
        .build()?)
}

/// For requests that carry a password or token: never follow a redirect to
/// another origin. Clients are cached so connections are reused.
fn same_origin_client(allow_invalid_certs: bool) -> Result<reqwest::Client> {
    static CLIENTS: [OnceLock<reqwest::Client>; 2] = [OnceLock::new(), OnceLock::new()];
    let slot = &CLIENTS[usize::from(allow_invalid_certs)];
    if let Some(cached) = slot.get() {
        return Ok(cached.clone());
    }
    let new = client(
        allow_invalid_certs,
        Policy::custom(|attempt| {
            let from = attempt.previous().last().map(|u| u.origin());
            if attempt.previous().len() > 5 || from != Some(attempt.url().origin()) {
                attempt.stop()
            } else {
                attempt.follow()
            }
        }),
    )?;
    Ok(slot.get_or_init(|| new).clone())
}

pub fn authorization(device_id: &str, token: Option<&str>) -> String {
    let device = match std::env::consts::OS {
        "windows" => "Velum (Windows)",
        "linux" => "Velum (Linux)",
        _ => "Velum",
    };
    let mut header = format!(
        "MediaBrowser Client=\"{CLIENT_NAME}\", Device=\"{device}\", DeviceId=\"{device_id}\", Version=\"{}\"",
        env!("CARGO_PKG_VERSION")
    );
    if let Some(token) = token {
        header.push_str(&format!(", Token=\"{token}\""));
    }
    header
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerInfo {
    /// Base URL after normalization and redirects.
    pub url: String,
    pub server_name: String,
    pub version: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct PublicSystemInfo {
    server_name: Option<String>,
    version: Option<String>,
    product_name: Option<String>,
}

fn is_supported(version: &str) -> bool {
    let mut parts = version.split('.').map(|p| p.parse::<u32>().unwrap_or(0));
    let major = parts.next().unwrap_or(0);
    let minor = parts.next().unwrap_or(0);
    (major, minor) >= MINIMUM_SERVER_VERSION
}

/// Unauthenticated health check (`GET /System/Info/Public`).
pub async fn probe(input: &str, allow_invalid_certs: bool) -> Result<ServerInfo> {
    const ENDPOINT: &str = "/System/Info/Public";
    let base = normalize_url(input)?;
    let response = client(allow_invalid_certs, Policy::limited(5))?
        .get(api_url(&base, ENDPOINT)?)
        .send()
        .await?;
    if !response.status().is_success() {
        return Err(Error::new(
            ErrorKind::NotJellyfin,
            format!("HTTP {}", response.status()),
        ));
    }
    let final_url = response.url().as_str().to_string();
    let not_jellyfin = || Error::new(ErrorKind::NotJellyfin, "unexpected response");
    let info: PublicSystemInfo = response.json().await.map_err(|_| not_jellyfin())?;
    let version = info.version.ok_or_else(not_jellyfin)?;
    if !info.product_name.is_some_and(|p| p.contains("Jellyfin")) {
        return Err(not_jellyfin());
    }
    if !is_supported(&version) {
        return Err(Error::new(ErrorKind::UnsupportedVersion, version));
    }
    // If we were redirected, remember where we ended up.
    let url = match final_url.strip_suffix(ENDPOINT) {
        Some(redirected) => normalize_url(redirected)?,
        None => base,
    };
    Ok(ServerInfo {
        server_name: info.server_name.unwrap_or_else(|| "Jellyfin".into()),
        url,
        version,
    })
}

#[derive(Debug)]
pub struct Session {
    pub user_id: String,
    pub user_name: String,
    pub token: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct AuthResult {
    access_token: String,
    user: AuthUser,
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct AuthUser {
    id: String,
    name: String,
}

pub async fn authenticate(
    base: &str,
    allow_invalid_certs: bool,
    device_id: &str,
    username: &str,
    password: &str,
) -> Result<Session> {
    let response = same_origin_client(allow_invalid_certs)?
        .post(api_url(base, "/Users/AuthenticateByName")?)
        .header("Authorization", authorization(device_id, None))
        .json(&serde_json::json!({ "Username": username, "Pw": password }))
        .send()
        .await?;
    match response.status() {
        s if s.is_success() => {}
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => {
            return Err(Error::new(ErrorKind::InvalidCredentials, ""));
        }
        s => return Err(Error::new(ErrorKind::Http, format!("HTTP {s}"))),
    }
    let result: AuthResult = response
        .json()
        .await
        .map_err(|e| Error::new(ErrorKind::NotJellyfin, e.to_string()))?;
    Ok(Session {
        user_id: result.user.id,
        user_name: result.user.name,
        token: result.access_token,
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiRequest {
    pub method: String,
    /// Path and query relative to the server base URL.
    pub path: String,
    #[serde(default)]
    pub headers: HashMap<String, String>,
    #[serde(default)]
    pub body: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ApiResponse {
    pub status: u16,
    pub headers: HashMap<String, String>,
    pub body: String,
}

/// Headers the webview is allowed to set. `Authorization` is always ours.
const FORWARDED_HEADERS: [&str; 3] = ["accept", "accept-language", "content-type"];

pub const REDACTED: &str = "REDACTED";

pub fn redact(text: String, token: &str) -> String {
    if token.is_empty() || !text.contains(token) {
        text
    } else {
        text.replace(token, REDACTED)
    }
}

pub async fn send(
    base: &str,
    allow_invalid_certs: bool,
    device_id: &str,
    token: &str,
    request: ApiRequest,
) -> Result<ApiResponse> {
    let method = Method::from_bytes(request.method.to_uppercase().as_bytes())
        .map_err(|e| Error::new(ErrorKind::Http, e.to_string()))?;
    let mut builder = same_origin_client(allow_invalid_certs)?
        .request(method, api_url(base, &request.path)?)
        .header("Authorization", authorization(device_id, Some(token)));
    for (name, value) in &request.headers {
        if FORWARDED_HEADERS.contains(&name.to_lowercase().as_str()) {
            builder = builder.header(name, value);
        }
    }
    if let Some(body) = request.body {
        builder = builder.body(body);
    }
    let response = builder.send().await?;
    let status = response.status().as_u16();
    let headers = response
        .headers()
        .iter()
        .filter_map(|(k, v)| Some((k.to_string(), v.to_str().ok()?.to_string())))
        .collect();
    Ok(ApiResponse {
        status,
        headers,
        // Some responses embed the token, e.g. the transcoding URL returned by
        // PlaybackInfo. It must not reach the webview.
        body: redact(response.text().await?, token),
    })
}

pub struct Image {
    pub content_type: String,
    pub bytes: Vec<u8>,
}

/// Downloads an image. Jellyfin serves images anonymously, so no token is sent.
pub async fn image(base: &str, allow_invalid_certs: bool, path: &str) -> Result<Image> {
    let response = same_origin_client(allow_invalid_certs)?
        .get(api_url(base, path)?)
        .send()
        .await?;
    if !response.status().is_success() {
        return Err(Error::new(
            ErrorKind::Http,
            format!("HTTP {}", response.status()),
        ));
    }
    let content_type = response
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .filter(|v| v.starts_with("image/"))
        .ok_or_else(|| Error::new(ErrorKind::Http, "not an image"))?
        .to_string();
    Ok(Image {
        content_type,
        bytes: response.bytes().await?.to_vec(),
    })
}

#[cfg(test)]
mod tests;
