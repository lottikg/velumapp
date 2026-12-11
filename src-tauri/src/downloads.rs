//! Offline downloads: a persisted queue processed one item at a time.
//!
//! The webview only chooses *what* to download (video paths of the configured
//! server). URLs, credentials, file names and folders are decided here.

mod transfer;

use std::{
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use tokio::sync::Notify;
use tokio_util::sync::CancellationToken;

use crate::{
    error::{Error, ErrorKind, Result},
    stream::Upstream,
};

pub use transfer::{PLAYLIST_FILE, POSTER_FILE, Progress};

const FILE_VERSION: u32 = 1;
/// How often progress is announced and written while downloading.
const ANNOUNCE_EVERY: Duration = Duration::from_millis(500);
const PERSIST_EVERY: Duration = Duration::from_secs(3);

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Kind {
    /// The file as stored on the server.
    Original,
    /// HLS segments produced by the server.
    Converted,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Status {
    Queued,
    Downloading,
    Paused,
    Failed,
    Completed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Subtitle {
    pub index: u32,
    pub label: String,
    pub language: String,
    /// Server path of the file.
    pub path: String,
    /// Name inside the download folder, set when queued.
    #[serde(default)]
    pub file: String,
}

/// What a song needs besides its file.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Music {
    pub artist: String,
    pub album: String,
    /// Item whose picture is the cover: the album, usually.
    pub cover_item_id: Option<String>,
}

/// What the webview asks to download.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewDownload {
    pub item_id: String,
    pub media_source_id: String,
    pub play_session_id: Option<String>,
    pub kind: Kind,
    /// Server path of the file or of the HLS playlist.
    pub path: String,
    pub container: Option<String>,
    /// Used for the folder name.
    pub title: String,
    pub subtitles: Vec<Subtitle>,
    /// Display data, opaque to this side.
    pub meta: serde_json::Value,
    pub position_ticks: i64,
    pub played: bool,
    /// Present for a song: it is kept under its artist and album.
    #[serde(default)]
    pub music: Option<Music>,
    /// Converted by the server for the Chromecast, not for this app's player.
    #[serde(default)]
    pub for_tv: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Download {
    pub id: String,
    pub server_id: String,
    pub user_id: String,
    pub item_id: String,
    pub media_source_id: String,
    pub play_session_id: Option<String>,
    pub kind: Kind,
    pub path: String,
    pub folder: PathBuf,
    /// File the player opens, relative to `folder`.
    pub video_file: String,
    pub subtitles: Vec<Subtitle>,
    pub meta: serde_json::Value,
    pub status: Status,
    pub error: Option<Error>,
    pub bytes_done: u64,
    pub bytes_total: Option<u64>,
    pub parts_done: u32,
    pub parts_total: u32,
    /// Resume point, kept locally for offline playback.
    pub position_ticks: i64,
    pub played: bool,
    /// When position or watched state last changed, in Unix milliseconds.
    pub updated_at: u64,
    /// Changed offline and not yet sent to the server.
    pub dirty: bool,
    pub created_at: u64,
    #[serde(default)]
    pub music: Option<Music>,
    /// Times a song was heard from the disk and not yet told to the server.
    #[serde(default)]
    pub pending_plays: u32,
    /// When it was last heard, in Unix milliseconds.
    #[serde(default)]
    pub last_played_at: u64,
    /// A converted version made for the Chromecast (see `NewDownload::for_tv`).
    #[serde(default)]
    pub for_tv: bool,
}

#[derive(Default, Serialize, Deserialize)]
struct Library {
    version: u32,
    /// Chosen by the user; `None` uses the default folder.
    dir: Option<PathBuf>,
    items: Vec<Download>,
}

struct Active {
    id: String,
    cancel: CancellationToken,
    /// Delete the files once the transfer has let go of them.
    remove: Option<Download>,
}

struct State {
    library: Library,
    active: Option<Active>,
}

/// A transfer handed to the worker.
pub struct Job {
    pub download: Download,
    pub cancel: CancellationToken,
}

pub struct Downloads {
    file: PathBuf,
    default_dir: PathBuf,
    state: Mutex<State>,
    /// Wakes the worker when there may be something to do.
    wake: Notify,
    /// Tells the interface that the list changed.
    changed: Box<dyn Fn() + Send + Sync>,
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_millis() as u64)
}

/// Text as a single file or folder name valid on Windows and Linux. May be empty.
fn sanitize(text: &str) -> String {
    let clean: String = text
        .chars()
        .map(|c| {
            if c.is_control() || "<>:\"/\\|?*".contains(c) {
                ' '
            } else {
                c
            }
        })
        .take(80)
        .collect();
    let clean = clean.split_whitespace().collect::<Vec<_>>().join(" ");
    clean.trim_matches(['.', ' ']).to_string()
}

/// A folder name valid on Windows and Linux.
fn folder_name(title: &str, id: &str) -> String {
    let clean = sanitize(title);
    let short = &id[..8.min(id.len())];
    if clean.is_empty() {
        format!("download [{short}]")
    } else {
        format!("{clean} [{short}]")
    }
}

/// The file of a song, named after its format.
fn audio_file(container: Option<&str>) -> String {
    let known = container
        .unwrap_or_default()
        .split(',')
        .map(str::trim)
        .find(|c| ["mp3", "flac", "m4a", "aac", "ogg", "opus", "wav"].contains(c))
        .unwrap_or("mp3");
    format!("audio.{known}")
}

/// Songs are kept as `artist/album/song`.
fn music_folder(dir: &Path, music: &Music, title: &str, id: &str) -> PathBuf {
    let part = |text: &str, fallback: &str| {
        let clean = sanitize(text);
        if clean.is_empty() {
            fallback.into()
        } else {
            clean
        }
    };
    dir.join(part(&music.artist, "Unknown artist"))
        .join(part(&music.album, "Unknown album"))
        .join(folder_name(title, id))
}

fn video_file(kind: Kind, container: Option<&str>) -> String {
    if kind == Kind::Converted {
        return PLAYLIST_FILE.into();
    }
    // The server may list aliases, e.g. "mov,mp4,m4a".
    let known = container
        .unwrap_or_default()
        .split(',')
        .find(|c| ["mp4", "m4v", "mkv", "webm"].contains(c))
        .unwrap_or("mp4");
    format!("video.{known}")
}

/// Deletes only the files this app creates, then the folder if nothing else is
/// in it.
fn remove_files(download: &Download) -> Result<()> {
    let entries = match fs::read_dir(&download.folder) {
        Ok(entries) => entries,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(e.into()),
    };
    for entry in entries {
        let entry = entry?;
        let name = entry.file_name();
        let Some(name) = name.to_str() else { continue };
        let name = name.strip_suffix(".part").unwrap_or(name);
        let ours = name == download.video_file
            || name == POSTER_FILE
            || name == transfer::SOURCE_FILE
            || (name.starts_with("seg-") && name.ends_with(".ts"))
            || download.subtitles.iter().any(|s| s.file == name);
        if ours {
            fs::remove_file(entry.path())?;
        }
    }
    let _ = fs::remove_dir(&download.folder);
    if download.music.is_some() {
        // Only if nothing else is in them.
        for parent in download.folder.ancestors().skip(1).take(2) {
            let _ = fs::remove_dir(parent);
        }
    }
    Ok(())
}

impl Downloads {
    pub fn load(
        file: PathBuf,
        default_dir: PathBuf,
        changed: impl Fn() + Send + Sync + 'static,
    ) -> std::io::Result<Self> {
        let mut library: Library = match fs::read(&file) {
            Ok(bytes) => match serde_json::from_slice(&bytes) {
                Ok(library) => library,
                Err(_) => {
                    fs::rename(&file, file.with_extension("json.corrupt"))?;
                    Library::default()
                }
            },
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Library::default(),
            Err(e) => return Err(e),
        };
        library.version = FILE_VERSION;
        // Interrupted by closing the app: continue.
        for item in &mut library.items {
            if item.status == Status::Downloading {
                item.status = Status::Queued;
            }
        }
        Ok(Self {
            file,
            default_dir,
            state: Mutex::new(State {
                library,
                active: None,
            }),
            wake: Notify::new(),
            changed: Box::new(changed),
        })
    }

    fn save(&self, library: &Library) -> Result<()> {
        if let Some(dir) = self.file.parent() {
            fs::create_dir_all(dir)?;
        }
        let tmp = self.file.with_extension("json.tmp");
        let bytes = serde_json::to_vec_pretty(library)
            .map_err(|e| Error::new(ErrorKind::Storage, e.to_string()))?;
        fs::write(&tmp, bytes)?;
        fs::rename(&tmp, &self.file)?;
        Ok(())
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, State> {
        self.state.lock().expect("downloads lock")
    }

    /// Changes one record, saves and announces it.
    fn edit(&self, id: &str, change: impl FnOnce(&mut Download)) -> Result<()> {
        {
            let mut state = self.lock();
            let item = state
                .library
                .items
                .iter_mut()
                .find(|d| d.id == id)
                .ok_or_else(|| Error::new(ErrorKind::NotFound, "unknown download"))?;
            change(item);
            self.save(&state.library)?;
        }
        (self.changed)();
        Ok(())
    }

    pub fn dir(&self) -> PathBuf {
        let state = self.lock();
        state
            .library
            .dir
            .clone()
            .unwrap_or(self.default_dir.clone())
    }

    /// Applies to downloads queued from now on.
    pub fn set_dir(&self, dir: PathBuf) -> Result<()> {
        let mut state = self.lock();
        state.library.dir = Some(dir);
        self.save(&state.library)
    }

    pub fn list(&self, server_id: &str, user_id: &str) -> Vec<Download> {
        self.lock()
            .library
            .items
            .iter()
            .filter(|d| d.server_id == server_id && d.user_id == user_id)
            .cloned()
            .collect()
    }

    pub fn get(&self, id: &str) -> Result<Download> {
        self.lock()
            .library
            .items
            .iter()
            .find(|d| d.id == id)
            .cloned()
            .ok_or_else(|| Error::new(ErrorKind::NotFound, "unknown download"))
    }

    /// Queues an item, or returns the existing download of it.
    pub fn add(&self, server_id: &str, user_id: &str, new: NewDownload) -> Result<Download> {
        let download = {
            let mut state = self.lock();
            if let Some(existing) = state.library.items.iter().find(|d| {
                d.server_id == server_id && d.user_id == user_id && d.item_id == new.item_id
            }) {
                return Ok(existing.clone());
            }
            if !new
                .item_id
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-')
            {
                return Err(Error::new(ErrorKind::InvalidUrl, "invalid item id"));
            }
            let id = uuid::Uuid::new_v4().simple().to_string();
            let dir = state
                .library
                .dir
                .clone()
                .unwrap_or(self.default_dir.clone());
            let subtitles = new
                .subtitles
                .into_iter()
                .map(|s| Subtitle {
                    file: format!("sub-{}.vtt", s.index),
                    ..s
                })
                .collect();
            if new.music.is_some() && new.kind != Kind::Original {
                return Err(Error::new(
                    ErrorKind::InvalidUrl,
                    "songs are downloaded as they are",
                ));
            }
            let (folder, video_file) = match &new.music {
                Some(music) => (
                    music_folder(&dir, music, &new.title, &id),
                    audio_file(new.container.as_deref()),
                ),
                None => (
                    dir.join(folder_name(&new.title, &id)),
                    video_file(new.kind, new.container.as_deref()),
                ),
            };
            let download = Download {
                folder,
                video_file,
                music: new.music,
                id,
                server_id: server_id.into(),
                user_id: user_id.into(),
                item_id: new.item_id,
                media_source_id: new.media_source_id,
                play_session_id: new.play_session_id,
                kind: new.kind,
                path: new.path,
                subtitles,
                meta: new.meta,
                status: Status::Queued,
                error: None,
                bytes_done: 0,
                bytes_total: None,
                parts_done: 0,
                parts_total: 0,
                position_ticks: new.position_ticks,
                played: new.played,
                updated_at: now(),
                dirty: false,
                created_at: now(),
                pending_plays: 0,
                last_played_at: 0,
                for_tv: new.for_tv && new.kind == Kind::Converted,
            };
            state.library.items.push(download.clone());
            self.save(&state.library)?;
            download
        };
        (self.changed)();
        self.wake.notify_one();
        Ok(download)
    }

    pub fn pause(&self, id: &str) -> Result<()> {
        self.edit(id, |d| {
            if matches!(d.status, Status::Queued | Status::Downloading) {
                d.status = Status::Paused;
            }
        })?;
        if let Some(active) = &self.lock().active
            && active.id == id
        {
            active.cancel.cancel();
        }
        Ok(())
    }

    /// Continues a paused download, or retries a failed one.
    pub fn resume(&self, id: &str) -> Result<()> {
        self.edit(id, |d| {
            if matches!(d.status, Status::Paused | Status::Failed) {
                d.status = Status::Queued;
                d.error = None;
            }
        })?;
        self.wake.notify_one();
        Ok(())
    }

    /// Removes the record and its files, cancelling a transfer in progress.
    pub fn delete(&self, id: &str) -> Result<()> {
        {
            let mut state = self.lock();
            let Some(position) = state.library.items.iter().position(|d| d.id == id) else {
                return Ok(());
            };
            let download = state.library.items[position].clone();
            match &mut state.active {
                // The worker deletes once the files are closed.
                Some(active) if active.id == id => {
                    active.remove = Some(download);
                    active.cancel.cancel();
                }
                _ => remove_files(&download)?,
            }
            state.library.items.remove(position);
            self.save(&state.library)?;
        }
        (self.changed)();
        Ok(())
    }

    /// Downloads of a server, or of one of its users.
    fn ids_of(&self, server_id: &str, user_id: Option<&str>) -> Vec<String> {
        self.lock()
            .library
            .items
            .iter()
            .filter(|d| d.server_id == server_id && user_id.is_none_or(|u| d.user_id == u))
            .map(|d| d.id.clone())
            .collect()
    }

    pub fn count(&self, server_id: &str, user_id: Option<&str>) -> usize {
        self.ids_of(server_id, user_id).len()
    }

    /// Called before an account is removed: deletes its downloads, or keeps
    /// them and stops whatever was still being transferred.
    pub fn release(&self, server_id: &str, user_id: Option<&str>, delete: bool) -> Result<()> {
        let mut ids = self.ids_of(server_id, user_id);
        // Newest first, so pausing never lets the worker start the next one.
        ids.reverse();
        for id in ids {
            if delete {
                self.delete(&id)?;
            } else {
                self.pause(&id)?;
            }
        }
        Ok(())
    }

    /// Stores what was watched offline.
    pub fn set_progress(&self, id: &str, position_ticks: i64, played: bool) -> Result<()> {
        self.edit(id, |d| {
            d.position_ticks = position_ticks;
            d.played = played;
            d.updated_at = now();
            d.dirty = true;
        })
    }

    /// A song was heard from the disk.
    pub fn add_play(&self, id: &str, at: u64) -> Result<()> {
        self.edit(id, |d| {
            d.pending_plays = d.pending_plays.saturating_add(1);
            d.last_played_at = d.last_played_at.max(at);
        })
    }

    /// `count` plays reached the server. Plays heard meanwhile stay pending.
    pub fn plays_synced(&self, id: &str, count: u32) -> Result<()> {
        self.edit(id, |d| {
            d.pending_plays = d.pending_plays.saturating_sub(count)
        })
    }

    /// Records that server and local state agree. Ignored if the item was
    /// watched again after `seen`.
    pub fn set_synced(&self, id: &str, seen: u64, position_ticks: i64, played: bool) -> Result<()> {
        self.edit(id, |d| {
            if d.updated_at == seen {
                d.position_ticks = position_ticks;
                d.played = played;
                d.dirty = false;
            }
        })
    }

    /// Takes the oldest queued download, if the worker is free.
    pub fn start_next(&self) -> Option<Job> {
        let job = {
            let mut state = self.lock();
            if state.active.is_some() {
                return None;
            }
            let item = state
                .library
                .items
                .iter_mut()
                .find(|d| d.status == Status::Queued)?;
            item.status = Status::Downloading;
            let download = item.clone();
            let cancel = CancellationToken::new();
            state.active = Some(Active {
                id: download.id.clone(),
                cancel: cancel.clone(),
                remove: None,
            });
            let _ = self.save(&state.library);
            Job { download, cancel }
        };
        (self.changed)();
        Some(job)
    }

    /// Runs a job to completion, interruption or failure.
    pub async fn perform(&self, job: &Job, upstream: Result<Upstream>) {
        let id = job.download.id.as_str();
        let clock = Mutex::new((Instant::now(), Instant::now()));
        let report = |progress: Progress| {
            let mut clock = clock.lock().expect("clock lock");
            if clock.0.elapsed() < ANNOUNCE_EVERY && progress.bytes_done != 0 {
                return;
            }
            clock.0 = Instant::now();
            let persist = clock.1.elapsed() >= PERSIST_EVERY;
            if persist {
                clock.1 = Instant::now();
            }
            self.record(id, progress, persist);
        };
        let latest = Mutex::new(Progress::default());
        let track = |progress: Progress| {
            *latest.lock().expect("progress lock") = progress;
            report(progress);
        };
        let outcome = match upstream {
            Ok(upstream) => tokio::select! {
                _ = job.cancel.cancelled() => None,
                result = transfer::run(&upstream, &job.download, &track) => Some(result),
            },
            Err(e) => Some(Err(e)),
        };
        // Reports are throttled, so the last one may not have been recorded.
        let progress = *latest.lock().expect("progress lock");
        if progress != Progress::default() {
            self.record(id, progress, false);
        }
        self.finish(job, outcome);
    }

    fn record(&self, id: &str, progress: Progress, persist: bool) {
        {
            let mut state = self.lock();
            let Some(item) = state.library.items.iter_mut().find(|d| d.id == id) else {
                return;
            };
            item.bytes_done = progress.bytes_done;
            item.bytes_total = progress.bytes_total;
            item.parts_done = progress.parts_done;
            item.parts_total = progress.parts_total;
            if persist {
                let _ = self.save(&state.library);
            }
        }
        (self.changed)();
    }

    fn finish(&self, job: &Job, outcome: Option<Result<()>>) {
        {
            let mut state = self.lock();
            if let Some(removed) = state.active.take().and_then(|a| a.remove) {
                let _ = remove_files(&removed);
            }
            // `None` means interrupted: whoever did it already set the status.
            if let Some(result) = outcome
                && let Some(item) = state
                    .library
                    .items
                    .iter_mut()
                    .find(|d| d.id == job.download.id && d.status == Status::Downloading)
            {
                match result {
                    Ok(()) => {
                        item.status = Status::Completed;
                        item.error = None;
                    }
                    Err(e) => {
                        item.status = Status::Failed;
                        item.error = Some(e);
                    }
                }
            }
            let _ = self.save(&state.library);
        }
        (self.changed)();
    }

    pub async fn idle(&self) {
        self.wake.notified().await;
    }

    /// Where the files of a finished download are.
    pub fn playable_folder(&self, id: &str) -> Result<PathBuf> {
        let download = self.get(id)?;
        let video: &Path = &download.folder.join(&download.video_file);
        if download.status != Status::Completed || !video.is_file() {
            return Err(Error::new(ErrorKind::NotFound, "file not found on disk"));
        }
        Ok(download.folder)
    }
}

/// Convenience for the worker, which shares the queue with the commands.
pub type Shared = Arc<Downloads>;

#[cfg(test)]
mod tests;
