//! Serves one video to one device on the local network, adding the credentials,
//! so the access token never leaves this computer.
//!
//! Restrictions: only the device's address is answered, the URL carries a random
//! secret, only the files of the item being cast are reachable, and the listener
//! lives only as long as the session.

use std::{
    collections::HashMap,
    net::{IpAddr, SocketAddr, TcpListener},
    path::PathBuf,
    sync::{
        Arc, Mutex, RwLock,
        atomic::{AtomicBool, Ordering},
    },
};

use axum::{
    Router,
    body::{Body, Bytes},
    extract::{ConnectInfo, State},
    http::{HeaderMap, HeaderValue, Method, StatusCode, Uri, header},
    response::Response,
};
use tokio::sync::OnceCell;
use url::Url;

use super::vtt;
use crate::{
    error::{Error, ErrorKind, Result},
    stream::{self, Upstream},
};

/// The only video that can be requested.
#[derive(Clone)]
pub struct Target {
    pub upstream: Upstream,
    pub item_id: String,
    pub media_source_id: String,
    /// Server path of a cover image the device may also fetch.
    pub cover: Option<String>,
    /// Folder of a download: its files are served from the disk, and the server is not asked.
    pub folder: Option<PathBuf>,
}

struct Shared {
    target: RwLock<Target>,
    secret: String,
    device: IpAddr,
    closed: AtomicBool,
    /// Subtitle files as the server gave them, by address. The device asks for the same one
    /// once per time shift it was told about (see `Subtitles`); the server is asked only once.
    subtitles: Mutex<HashMap<String, Arc<OnceCell<Bytes>>>>,
}

pub struct Relay {
    pub base_url: String,
    shared: Arc<Shared>,
    task: tauri::async_runtime::JoinHandle<()>,
}

impl Drop for Relay {
    fn drop(&mut self) {
        self.close();
    }
}

/// Jellyfin writes the same id with and without dashes.
fn same_id(a: &str, b: &str) -> bool {
    let plain = |s: &str| s.replace('-', "").to_ascii_lowercase();
    plain(a) == plain(b)
}

/// The server URL for a request, if it belongs to the item being cast.
fn allowed(
    base: &str,
    item_id: &str,
    media_source_id: &str,
    path: &str,
    query: Option<&str>,
) -> Option<Url> {
    // A device waiting for something to play has nothing to be given.
    if item_id.is_empty() {
        return None;
    }
    let url = stream::target(base, path, query).ok()?;
    let prefix = Url::parse(base).ok()?;
    // Checked on the resolved path, after any `..`.
    let relative = url
        .path()
        .strip_prefix(prefix.path().trim_end_matches('/'))?;
    let mut segments = relative.trim_start_matches('/').split('/');
    let (_videos, item) = (segments.next()?, segments.next()?);
    let other_source = url.query_pairs().any(|(name, value)| {
        name.eq_ignore_ascii_case("mediasourceid") && !same_id(&value, media_source_id)
    });
    (same_id(item, item_id) && !other_source).then_some(url)
}

/// Asks for subtitles moved in time. Meant for the relay, not for the server.
const SHIFT: &str = "velumShiftMs=";
/// Far more than any subtitle file.
const MAX_SUBTITLES: usize = 8 * 1024 * 1024;

/// Separates the requested time shift from the query meant for the server.
fn split_shift(query: Option<&str>) -> (Option<String>, Option<i64>) {
    let mut shift = None;
    let rest: Vec<&str> = query
        .unwrap_or_default()
        .split('&')
        .filter(|pair| match pair.strip_prefix(SHIFT) {
            Some(value) => {
                shift = value.parse().ok();
                false
            }
            None => !pair.is_empty(),
        })
        .collect();
    ((!rest.is_empty()).then(|| rest.join("&")), shift)
}

/// The subtitle file as the server gave it, fetched once for each address.
async fn subtitle_file(
    shared: &Shared,
    target: &Target,
    url: Url,
    method: Method,
) -> Option<Bytes> {
    let cell = shared
        .subtitles
        .lock()
        .expect("subtitles lock")
        .entry(url.to_string())
        .or_default()
        .clone();
    // A failure is not kept: the next request tries again.
    cell.get_or_try_init(|| async {
        // The whole file is needed, so no partial requests.
        let response = stream::fetch(&target.upstream, url, method, &HeaderMap::new()).await;
        if response.status() != StatusCode::OK {
            return Err(());
        }
        axum::body::to_bytes(response.into_body(), MAX_SUBTITLES)
            .await
            .map_err(|_| ())
    })
    .await
    .ok()
    .cloned()
}

fn shifted(bytes: &Bytes, offset: i64) -> Response {
    let text = vtt::shift(&String::from_utf8_lossy(bytes), offset);
    let mut response = Response::new(Body::from(text));
    response.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("text/vtt; charset=utf-8"),
    );
    response
}

/// One file of a download, with its subtitle times moved if asked.
async fn from_disk(
    folder: &std::path::Path,
    name: &str,
    shift: Option<i64>,
    method: &Method,
    headers: &HeaderMap,
) -> Response {
    let subtitle = name.ends_with(".vtt");
    match shift {
        Some(offset) if subtitle && *method == Method::GET => {
            // Only a bare name, as `stream::file` requires.
            if !stream::is_plain_name(name) {
                return reply(StatusCode::FORBIDDEN);
            }
            match tokio::fs::read(folder.join(name)).await {
                Ok(bytes) if bytes.len() <= MAX_SUBTITLES => shifted(&Bytes::from(bytes), offset),
                Ok(_) => reply(StatusCode::PAYLOAD_TOO_LARGE),
                Err(_) => reply(StatusCode::NOT_FOUND),
            }
        }
        _ => stream::file(folder, name, method, headers).await,
    }
}

/// The cover of the song being cast: one exact path, nothing around it.
fn cover_url(base: &str, cover: Option<&str>, path: &str, query: Option<&str>) -> Option<Url> {
    let cover_path = cover?.split('?').next()?;
    let refused = query.is_some_and(|q| q.to_ascii_lowercase().contains("api_key"));
    if refused || !path.eq_ignore_ascii_case(cover_path) {
        return None;
    }
    let mut url = crate::jellyfin::api_url(base, path).ok()?;
    url.set_query(query.filter(|q| !q.is_empty()));
    Some(url)
}

fn reply(status: StatusCode) -> Response {
    let mut response = Response::new(Body::empty());
    *response.status_mut() = status;
    response
}

/// The receiver is a web page of another origin, so it needs CORS.
fn cors(mut response: Response) -> Response {
    let headers = response.headers_mut();
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_ORIGIN,
        HeaderValue::from_static("*"),
    );
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_HEADERS,
        HeaderValue::from_static("Content-Type, Accept-Encoding, Range"),
    );
    headers.insert(
        header::ACCESS_CONTROL_EXPOSE_HEADERS,
        HeaderValue::from_static("Content-Length, Content-Range"),
    );
    response
}

async fn handle(
    State(shared): State<Arc<Shared>>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    method: Method,
    uri: Uri,
    headers: HeaderMap,
) -> Response {
    if shared.closed.load(Ordering::Relaxed) || peer.ip() != shared.device {
        return reply(StatusCode::FORBIDDEN);
    }
    let Some((secret, rest)) = uri.path().trim_start_matches('/').split_once('/') else {
        return reply(StatusCode::NOT_FOUND);
    };
    if secret != shared.secret {
        return reply(StatusCode::NOT_FOUND);
    }
    cors(match method {
        Method::OPTIONS => reply(StatusCode::NO_CONTENT),
        Method::GET | Method::HEAD => {
            let target = shared.target.read().expect("target lock").clone();
            let (query, shift) = split_shift(uri.query());
            if let Some(folder) = &target.folder {
                return cors(from_disk(folder, rest, shift, &method, &headers).await);
            }
            let path = format!("/{rest}");
            let cover = cover_url(
                &target.upstream.base_url,
                target.cover.as_deref(),
                &path,
                query.as_deref(),
            );
            let media = allowed(
                &target.upstream.base_url,
                &target.item_id,
                &target.media_source_id,
                &path,
                query.as_deref(),
            );
            match cover.or(media) {
                Some(url) => match shift {
                    // The whole file is needed, so no partial requests.
                    Some(offset) if method == Method::GET && url.path().ends_with(".vtt") => {
                        match subtitle_file(&shared, &target, url, method).await {
                            Some(bytes) => shifted(&bytes, offset),
                            None => reply(StatusCode::BAD_GATEWAY),
                        }
                    }
                    _ => stream::fetch(&target.upstream, url, method, &headers).await,
                },
                None => reply(StatusCode::FORBIDDEN),
            }
        }
        _ => reply(StatusCode::METHOD_NOT_ALLOWED),
    })
}

impl Relay {
    /// Listens on `address`, the interface that reaches the device.
    pub fn start(address: IpAddr, device: IpAddr, target: Target) -> Result<Self> {
        let network = |e: std::io::Error| Error::new(ErrorKind::CastDevice, e.to_string());
        let listener = TcpListener::bind((address, 0)).map_err(network)?;
        listener.set_nonblocking(true).map_err(network)?;
        let local = listener.local_addr().map_err(network)?;
        let shared = Arc::new(Shared {
            target: RwLock::new(target),
            secret: uuid::Uuid::new_v4().simple().to_string(),
            device,
            closed: AtomicBool::new(false),
            subtitles: Mutex::new(HashMap::new()),
        });
        let app = Router::new().fallback(handle).with_state(shared.clone());
        let task = tauri::async_runtime::spawn(async move {
            if let Ok(listener) = tokio::net::TcpListener::from_std(listener) {
                let service = app.into_make_service_with_connect_info::<SocketAddr>();
                let _ = axum::serve(listener, service).await;
            }
        });
        Ok(Self {
            base_url: format!("http://{local}/{}", shared.secret),
            shared,
            task,
        })
    }

    /// Stops listening. Open connections outlive the listener, so their
    /// requests are refused too.
    pub fn close(&self) {
        self.shared.closed.store(true, Ordering::Relaxed);
        self.task.abort();
    }

    /// Switches to another video, closing access to the previous one.
    pub fn retarget(&self, target: Target) {
        *self.shared.target.write().expect("target lock") = target;
        self.shared
            .subtitles
            .lock()
            .expect("subtitles lock")
            .clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ITEM: &str = "0123456789abcdef0123456789abcdef";
    const DASHED: &str = "01234567-89ab-cdef-0123-456789abcdef";

    #[test]
    fn only_the_item_being_cast_is_reachable() {
        let check = |path: &str, query: &str| {
            allowed("https://host/jf", ITEM, "src1", path, Some(query)).map(|u| u.to_string())
        };
        assert_eq!(
            check(
                &format!("/videos/{DASHED}/main.m3u8"),
                "MediaSourceId=src1&api_key=x"
            ),
            Some(format!(
                "https://host/jf/videos/{DASHED}/main.m3u8?MediaSourceId=src1"
            ))
        );
        assert!(check(&format!("/Videos/{ITEM}/src1/Subtitles/2/0/Stream.vtt"), "").is_some());
        for (path, query) in [
            (
                "/videos/ffffffffffffffffffffffffffffffff/stream".to_string(),
                "",
            ),
            (format!("/videos/{ITEM}/../ffff/stream"), ""),
            (format!("/videos/{ITEM}/stream"), "mediaSourceId=other"),
            (format!("/Items/{ITEM}/Download"), ""),
            ("/Users/Me".to_string(), ""),
        ] {
            assert!(check(&path, query).is_none(), "{path}?{query}");
        }
    }

    #[test]
    fn only_the_cover_of_the_song_is_added() {
        let base = "https://host/jf";
        let cover = Some("/Items/al/Images/Primary?tag=t&maxWidth=512");
        let get = |path: &str, query: Option<&str>| {
            cover_url(base, cover, path, query).map(|u| u.to_string())
        };
        assert_eq!(
            get("/items/al/images/primary", Some("tag=t&maxWidth=512")),
            Some("https://host/jf/items/al/images/primary?tag=t&maxWidth=512".into())
        );
        for (path, query) in [
            ("/Items/other/Images/Primary", None),
            ("/Items/al/Images/Backdrop", None),
            ("/Items/al/Images/Primary", Some("api_key=x")),
            ("/Users/Me", None),
        ] {
            assert!(get(path, query).is_none(), "{path}");
        }
        assert!(cover_url(base, None, "/Items/al/Images/Primary", None).is_none());
    }

    #[test]
    fn the_time_shift_is_not_forwarded() {
        assert_eq!(
            split_shift(Some("a=1&velumShiftMs=-1500&b=2")),
            (Some("a=1&b=2".into()), Some(-1500))
        );
        assert_eq!(split_shift(Some("velumShiftMs=500")), (None, Some(500)));
        assert_eq!(split_shift(None), (None, None));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn answers_only_the_device_with_the_secret() {
        let upstream = Upstream {
            base_url: "http://127.0.0.1:9".into(),
            allow_invalid_certs: false,
            device_id: "dev".into(),
            token: "sekret".into(),
        };
        let here: IpAddr = "127.0.0.1".parse().unwrap();
        let start = |device: &str| {
            let target = Target {
                upstream: upstream.clone(),
                item_id: ITEM.into(),
                media_source_id: "src1".into(),
                cover: None,
                folder: None,
            };
            Relay::start(here, device.parse().unwrap(), target).unwrap()
        };
        let client = reqwest::Client::new();
        let status = async |url: String| client.get(url).send().await.unwrap().status().as_u16();

        let relay = start("127.0.0.1");
        assert!(!relay.base_url.contains("sekret"));
        // Reaches the (absent) server only when everything checks out.
        assert_eq!(
            status(format!("{}/videos/{ITEM}/stream", relay.base_url)).await,
            502
        );
        let origin = relay.base_url.rsplit_once('/').unwrap().0.to_string();
        assert_eq!(
            status(format!("{origin}/guess/videos/{ITEM}/stream")).await,
            404
        );

        relay.retarget(Target {
            upstream: upstream.clone(),
            item_id: "ffff".into(),
            media_source_id: "src2".into(),
            cover: None,
            folder: None,
        });
        assert_eq!(
            status(format!("{}/videos/{ITEM}/stream", relay.base_url)).await,
            403
        );

        let other = start("192.0.2.1");
        assert_eq!(
            status(format!("{}/videos/{ITEM}/stream", other.base_url)).await,
            403
        );
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_download_is_served_from_its_folder_and_nothing_else() {
        let folder = std::env::temp_dir().join(format!("velum-relay-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("video.mp4"), b"0123456789").unwrap();
        std::fs::write(
            folder.join("sub-2.vtt"),
            "WEBVTT\n\n00:00:10.000 --> 00:00:12.000\nHello\n",
        )
        .unwrap();
        std::fs::write(folder.join(".secret"), b"x").unwrap();
        let relay = Relay::start(
            "127.0.0.1".parse().unwrap(),
            "127.0.0.1".parse().unwrap(),
            Target {
                // Nothing is asked of the server: its address leads nowhere.
                upstream: Upstream {
                    base_url: "http://127.0.0.1:9".into(),
                    allow_invalid_certs: false,
                    device_id: "dev".into(),
                    token: "sekret".into(),
                },
                item_id: ITEM.into(),
                media_source_id: "src1".into(),
                cover: None,
                folder: Some(folder.clone()),
            },
        )
        .unwrap();
        let client = reqwest::Client::new();

        let part = client
            .get(format!("{}/video.mp4", relay.base_url))
            .header("Range", "bytes=2-5")
            .send()
            .await
            .unwrap();
        assert_eq!(part.status(), 206);
        assert_eq!(part.text().await.unwrap(), "2345");

        let moved = client
            .get(format!("{}/sub-2.vtt?velumShiftMs=1000", relay.base_url))
            .send()
            .await
            .unwrap()
            .text()
            .await
            .unwrap();
        assert!(moved.contains("00:00:11.000 --> 00:00:13.000"), "{moved}");

        for (path, expected) in [
            ("/missing.mp4", 404),
            ("/.secret", 403),
            ("/a/video.mp4", 403),
            ("/Videos/other/stream", 403),
        ] {
            let status = client
                .get(format!("{}{path}", relay.base_url))
                .send()
                .await
                .unwrap()
                .status();
            assert_eq!(status, expected, "{path}");
        }
        std::fs::remove_dir_all(folder).unwrap();
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn every_time_shift_of_a_subtitle_costs_the_server_one_request() {
        use std::sync::atomic::AtomicUsize;

        let hits = Arc::new(AtomicUsize::new(0));
        let counted = hits.clone();
        let app = Router::new().fallback(move || {
            let counted = counted.clone();
            async move {
                counted.fetch_add(1, Ordering::Relaxed);
                "WEBVTT\n\n00:00:10.000 --> 00:00:12.000\nHello\n"
            }
        });
        let server = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let upstream = Upstream {
            base_url: format!("http://{}", server.local_addr().unwrap()),
            allow_invalid_certs: false,
            device_id: "dev".into(),
            token: "sekret".into(),
        };
        tokio::spawn(async move { axum::serve(server, app).await.unwrap() });

        let target = Target {
            upstream,
            item_id: ITEM.into(),
            media_source_id: "src1".into(),
            cover: None,
            folder: None,
        };
        let relay = Relay::start(
            "127.0.0.1".parse().unwrap(),
            "127.0.0.1".parse().unwrap(),
            target,
        )
        .unwrap();
        let get = |shift: i64| {
            let url = format!(
                "{}/Videos/{ITEM}/src1/Subtitles/2/0/Stream.vtt?velumShiftMs={shift}",
                relay.base_url
            );
            async move { reqwest::get(url).await.unwrap().text().await.unwrap() }
        };
        // The device asks for every variant at once when it loads.
        let (a, b, c, d) = tokio::join!(get(0), get(1000), get(-1000), get(1000));
        assert!(a.contains("00:00:10.000 --> 00:00:12.000"));
        assert!(b.contains("00:00:11.000 --> 00:00:13.000"));
        assert!(c.contains("00:00:09.000 --> 00:00:11.000"));
        assert_eq!(b, d);
        assert_eq!(hits.load(Ordering::Relaxed), 1);

        // Another video must not be answered from the previous one's files.
        relay.retarget(Target {
            upstream: Upstream {
                base_url: "http://127.0.0.1:9".into(),
                allow_invalid_certs: false,
                device_id: "dev".into(),
                token: "sekret".into(),
            },
            item_id: ITEM.into(),
            media_source_id: "src1".into(),
            cover: None,
            folder: None,
        });
        let url = format!(
            "{}/Videos/{ITEM}/src1/Subtitles/2/0/Stream.vtt?velumShiftMs=0",
            relay.base_url
        );
        assert_eq!(reqwest::get(url).await.unwrap().status().as_u16(), 502);
    }
}
