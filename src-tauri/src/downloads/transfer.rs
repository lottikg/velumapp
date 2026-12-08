//! Moves the bytes of one download to disk. Both kinds can be interrupted at
//! any point (by dropping the future) and continued later.

use std::{
    fs::{self, File, OpenOptions},
    io::Write,
    path::Path,
};

use reqwest::{Response, StatusCode, header};
use url::Url;

use crate::{
    error::{Error, ErrorKind, Result},
    jellyfin,
    stream::{self, Upstream},
};

use super::{Download, Kind};

pub const PLAYLIST_FILE: &str = "index.m3u8";
pub const POSTER_FILE: &str = "poster.jpg";

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Progress {
    pub bytes_done: u64,
    /// Unknown for converted video, which is produced while downloading.
    pub bytes_total: Option<u64>,
    pub parts_done: u32,
    pub parts_total: u32,
}

pub type Report<'a> = &'a (dyn Fn(Progress) + Send + Sync);

pub async fn run(upstream: &Upstream, download: &Download, report: Report<'_>) -> Result<()> {
    fs::create_dir_all(&download.folder)?;
    // Small files first: they are what a long download should not lose.
    for subtitle in &download.subtitles {
        let file = download.folder.join(&subtitle.file);
        if !file.exists() {
            let url = server_url(upstream, &subtitle.path)?;
            let bytes = get(upstream, url, None).await?.bytes().await?;
            write_whole(&file, &bytes)?;
        }
    }
    save_poster(upstream, download).await;
    match download.kind {
        Kind::Original => original(upstream, download, report).await,
        Kind::Converted => segments(upstream, download, report).await,
    }
}

/// Best effort: a download without artwork is still useful.
async fn save_poster(upstream: &Upstream, download: &Download) {
    let file = download.folder.join(POSTER_FILE);
    if file.exists() {
        return;
    }
    let path = format!(
        "/Items/{}/Images/Primary?maxWidth=400&format=Jpg",
        download.item_id
    );
    if let Ok(image) =
        jellyfin::image(&upstream.base_url, upstream.allow_invalid_certs, &path).await
    {
        let _ = write_whole(&file, &image.bytes);
    }
}

/// A server path (with query) as a URL, limited to the video endpoints.
fn server_url(upstream: &Upstream, path_and_query: &str) -> Result<Url> {
    let (path, query) = match path_and_query.split_once('?') {
        Some((path, query)) => (path, Some(query)),
        None => (path_and_query, None),
    };
    stream::target(&upstream.base_url, path, query)
}

/// Resolves a playlist entry, which must stay inside the same server.
fn entry_url(upstream: &Upstream, playlist: &Url, entry: &str) -> Result<Url> {
    let refused = || Error::new(ErrorKind::InvalidUrl, "playlist entry not allowed");
    let url = playlist.join(entry).map_err(|_| refused())?;
    if url.origin() != playlist.origin() {
        return Err(refused());
    }
    let base = Url::parse(&upstream.base_url).map_err(|_| refused())?;
    let relative = url
        .path()
        .strip_prefix(base.path().trim_end_matches('/'))
        .ok_or_else(refused)?;
    stream::target(&upstream.base_url, relative, url.query())
}

async fn send(upstream: &Upstream, url: Url, from: Option<u64>) -> Result<Response> {
    let mut request = stream::client(upstream.allow_invalid_certs)?
        .get(url)
        .header(
            header::AUTHORIZATION,
            jellyfin::authorization(&upstream.device_id, Some(&upstream.token)),
        );
    if let Some(from) = from {
        request = request.header(header::RANGE, format!("bytes={from}-"));
    }
    Ok(request.send().await?)
}

fn check(response: Response) -> Result<Response> {
    let status = response.status();
    if status.is_success() {
        return Ok(response);
    }
    let kind = match status {
        StatusCode::UNAUTHORIZED => ErrorKind::Unauthorized,
        StatusCode::FORBIDDEN => ErrorKind::Forbidden,
        StatusCode::NOT_FOUND => ErrorKind::NotFound,
        _ => ErrorKind::Http,
    };
    Err(Error::new(kind, format!("HTTP {status}")))
}

async fn get(upstream: &Upstream, url: Url, from: Option<u64>) -> Result<Response> {
    check(send(upstream, url, from).await?)
}

/// Writes through a temporary file, so a file that exists is always complete.
fn write_whole(path: &Path, bytes: &[u8]) -> Result<()> {
    let part = part_of(path);
    fs::write(&part, bytes)?;
    fs::rename(part, path)?;
    Ok(())
}

pub fn part_of(path: &Path) -> std::path::PathBuf {
    let mut name = path.as_os_str().to_owned();
    name.push(".part");
    name.into()
}

/// The original file, continued from where a previous attempt stopped.
async fn original(upstream: &Upstream, download: &Download, report: Report<'_>) -> Result<()> {
    let file = download.folder.join(&download.video_file);
    if file.exists() {
        return Ok(());
    }
    let part = part_of(&file);
    let have = fs::metadata(&part).map(|m| m.len()).unwrap_or(0);
    let url = server_url(upstream, &download.path)?;
    let response = send(upstream, url, (have > 0).then_some(have)).await?;

    // The total after the `/` of `Content-Range`.
    let range_total = response
        .headers()
        .get(header::CONTENT_RANGE)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.rsplit_once('/'))
        .and_then(|(_, total)| total.parse::<u64>().ok());
    if response.status() == StatusCode::RANGE_NOT_SATISFIABLE {
        if range_total == Some(have) {
            fs::rename(part, file)?;
            return Ok(());
        }
        // The file on the server changed: start over on the next attempt.
        fs::remove_file(&part)?;
    }
    let mut response = check(response)?;

    let resumed = response.status() == StatusCode::PARTIAL_CONTENT;
    if resumed {
        let expected = format!("bytes {have}-");
        let starts_where_asked = response
            .headers()
            .get(header::CONTENT_RANGE)
            .and_then(|v| v.to_str().ok())
            .is_some_and(|v| v.starts_with(&expected));
        if !starts_where_asked {
            return Err(Error::new(ErrorKind::Http, "unexpected content range"));
        }
    }
    let mut done = if resumed { have } else { 0 };
    let total = if resumed {
        range_total
    } else {
        response.content_length()
    };
    let mut out = if resumed {
        OpenOptions::new().append(true).open(&part)?
    } else {
        File::create(&part)?
    };

    let progress = |done| Progress {
        bytes_done: done,
        bytes_total: total,
        ..Default::default()
    };
    report(progress(done));
    while let Some(chunk) = response.chunk().await? {
        out.write_all(&chunk)?;
        done += chunk.len() as u64;
        report(progress(done));
    }
    out.sync_all()?;
    drop(out);
    if total.is_some_and(|total| total != done) {
        return Err(Error::new(ErrorKind::Network, "the download was cut short"));
    }
    fs::rename(part, file)?;
    Ok(())
}

/// Lines of a playlist that name a resource.
fn entries(playlist: &str) -> impl Iterator<Item = &str> {
    playlist
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.starts_with('#'))
}

pub fn segment_file(index: usize) -> String {
    format!("seg-{index:05}.ts")
}

/// Converted video: the same HLS segments the player streams, saved one by one,
/// plus a playlist pointing at the local copies.
async fn segments(upstream: &Upstream, download: &Download, report: Report<'_>) -> Result<()> {
    let index = download.folder.join(PLAYLIST_FILE);
    if index.exists() {
        return Ok(());
    }
    let unsupported = |what: &str| Error::new(ErrorKind::Unsupported, what);

    let mut url = server_url(upstream, &download.path)?;
    let mut playlist = get(upstream, url.clone(), None).await?.text().await?;
    if !playlist.contains("#EXTINF") {
        let variant = entries(&playlist)
            .next()
            .ok_or_else(|| unsupported("empty playlist"))?;
        url = entry_url(upstream, &url, variant)?;
        playlist = get(upstream, url.clone(), None).await?.text().await?;
    }
    // Only a complete, plain MPEG-TS list can be replayed offline.
    if !playlist.contains("#EXT-X-ENDLIST")
        || playlist.contains("#EXT-X-MAP")
        || playlist.contains("#EXT-X-KEY")
    {
        return Err(unsupported("unexpected playlist"));
    }

    let list: Vec<&str> = entries(&playlist).collect();
    let mut progress = Progress {
        parts_total: list.len() as u32,
        ..Default::default()
    };
    for (i, entry) in list.iter().enumerate() {
        let file = download.folder.join(segment_file(i));
        progress.bytes_done += match fs::metadata(&file) {
            Ok(existing) => existing.len(),
            Err(_) => {
                let segment = entry_url(upstream, &url, entry)?;
                let bytes = get(upstream, segment, None).await?.bytes().await?;
                if bytes.is_empty() {
                    return Err(Error::new(ErrorKind::Network, "empty segment"));
                }
                write_whole(&file, &bytes)?;
                bytes.len() as u64
            }
        };
        progress.parts_done = i as u32 + 1;
        report(progress);
    }

    let mut next = 0;
    let local: Vec<String> = playlist
        .lines()
        .map(|line| {
            if line.trim().is_empty() || line.starts_with('#') {
                line.to_string()
            } else {
                next += 1;
                segment_file(next - 1)
            }
        })
        .collect();
    write_whole(&index, local.join("\n").as_bytes())
}
