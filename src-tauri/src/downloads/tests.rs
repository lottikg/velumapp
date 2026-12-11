use std::{path::PathBuf, sync::Arc};

use axum::{
    Router,
    extract::State,
    http::{HeaderMap, StatusCode, Uri, header},
    response::Response,
};

use super::*;

const VIDEO: &[u8] = b"0123456789abcdefghij";
/// Modification date the fake server reports for the video.
const MODIFIED: &str = "Wed, 01 Jan 2025 00:00:00 GMT";

type Seen = Arc<Mutex<Vec<String>>>;

async fn jellyfin(State(seen): State<Seen>, uri: Uri, headers: HeaderMap) -> Response {
    let range = headers
        .get(header::RANGE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default()
        .to_string();
    let authorized = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| v.contains("Token=\"sekret\""));
    seen.lock()
        .unwrap()
        .push(format!("{uri} {range}").trim().to_string());
    let reply = |status: StatusCode, body: Vec<u8>| {
        let mut response = Response::new(body.into());
        *response.status_mut() = status;
        response
    };
    // Images are public in Jellyfin.
    if uri.path().starts_with("/Items/") {
        return reply(StatusCode::NOT_FOUND, vec![]);
    }
    if !authorized {
        return reply(StatusCode::UNAUTHORIZED, vec![]);
    }
    match uri.path() {
        "/Videos/abc/stream" => {
            let asked = range
                .strip_prefix("bytes=")
                .and_then(|r| r.split('-').next())
                .and_then(|from| from.parse::<usize>().ok());
            let mut response = match asked {
                Some(from) => {
                    let mut response = reply(StatusCode::PARTIAL_CONTENT, VIDEO[from..].to_vec());
                    let value = format!("bytes {from}-{}/{}", VIDEO.len() - 1, VIDEO.len());
                    response
                        .headers_mut()
                        .insert(header::CONTENT_RANGE, value.parse().unwrap());
                    response
                }
                None => reply(StatusCode::OK, VIDEO.to_vec()),
            };
            response
                .headers_mut()
                .insert(header::LAST_MODIFIED, MODIFIED.parse().unwrap());
            response
        }
        "/videos/abc/master.m3u8" => reply(
            StatusCode::OK,
            b"#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nmain.m3u8?api_key=sekret\n".to_vec(),
        ),
        "/videos/abc/main.m3u8" => reply(
            StatusCode::OK,
            b"#EXTM3U\n#EXTINF:6,\nhls1/main/0.ts?api_key=sekret\n#EXTINF:4,\nhls1/main/1.ts?api_key=sekret\n#EXT-X-ENDLIST\n".to_vec(),
        ),
        "/videos/abc/hls1/main/0.ts" => reply(StatusCode::OK, b"first".to_vec()),
        "/videos/abc/hls1/main/1.ts" => reply(StatusCode::OK, b"second".to_vec()),
        "/Videos/abc/s/Subtitles/2/0/Stream.vtt" => reply(StatusCode::OK, b"WEBVTT".to_vec()),
        _ => reply(StatusCode::NOT_FOUND, vec![]),
    }
}

async fn server() -> (Upstream, Seen) {
    let seen = Seen::default();
    let app = Router::new().fallback(jellyfin).with_state(seen.clone());
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let upstream = Upstream {
        base_url: format!("http://{}", listener.local_addr().unwrap()),
        allow_invalid_certs: false,
        device_id: "dev".into(),
        token: "sekret".into(),
    };
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    (upstream, seen)
}

fn temp() -> PathBuf {
    std::env::temp_dir().join(format!("velum-test-{}", uuid::Uuid::new_v4()))
}

fn queue(root: &Path) -> Downloads {
    Downloads::load(root.join("downloads.json"), root.join("media"), || {}).unwrap()
}

fn request(kind: Kind, path: &str) -> NewDownload {
    NewDownload {
        item_id: "abc".into(),
        media_source_id: "s".into(),
        play_session_id: None,
        kind,
        path: path.into(),
        container: Some("mov,mp4,m4a".into()),
        title: "Duna: Parte 2".into(),
        subtitles: vec![Subtitle {
            index: 2,
            label: "Português".into(),
            language: "por".into(),
            path: "/Videos/abc/s/Subtitles/2/0/Stream.vtt?api_key=REDACTED".into(),
            file: String::new(),
        }],
        meta: serde_json::Value::Null,
        position_ticks: 0,
        played: false,
        music: None,
        for_tv: false,
    }
}

/// Marks a partial download as coming from a version of the server file.
fn started_from(folder: &Path, modified: &str) {
    let record = serde_json::json!({ "modified": modified, "size": VIDEO.len() });
    fs::write(folder.join("source.json"), record.to_string()).unwrap();
}

async fn run_next(downloads: &Downloads, upstream: &Upstream) -> Download {
    let job = downloads.start_next().unwrap();
    downloads.perform(&job, Ok(upstream.clone())).await;
    downloads.get(&job.download.id).unwrap()
}

const ORIGINAL: &str = "/Videos/abc/stream?static=true";

#[tokio::test]
async fn saves_the_original_file_with_its_subtitles() {
    let (upstream, _) = server().await;
    let root = temp();
    let downloads = queue(&root);
    downloads
        .add("srv", "ana", request(Kind::Original, ORIGINAL))
        .unwrap();

    let done = run_next(&downloads, &upstream).await;

    assert_eq!(done.status, Status::Completed, "{:?}", done.error);
    assert_eq!(done.video_file, "video.mp4");
    assert_eq!(fs::read(done.folder.join("video.mp4")).unwrap(), VIDEO);
    assert_eq!(fs::read(done.folder.join("sub-2.vtt")).unwrap(), b"WEBVTT");
    assert_eq!(done.bytes_done, VIDEO.len() as u64);
    assert_eq!(done.bytes_total, Some(VIDEO.len() as u64));
    // Survives a restart, and never holds the token.
    let saved = fs::read_to_string(root.join("downloads.json")).unwrap();
    assert!(!saved.contains("sekret"));
    assert_eq!(queue(&root).list("srv", "ana").len(), 1);
    assert!(queue(&root).list("srv", "bia").is_empty());
    fs::remove_dir_all(root).unwrap();
}

#[tokio::test]
async fn continues_a_partial_file() {
    let (upstream, seen) = server().await;
    let root = temp();
    let downloads = queue(&root);
    let queued = downloads
        .add("srv", "ana", request(Kind::Original, ORIGINAL))
        .unwrap();
    fs::create_dir_all(&queued.folder).unwrap();
    fs::write(queued.folder.join("video.mp4.part"), &VIDEO[..7]).unwrap();
    started_from(&queued.folder, MODIFIED);

    let done = run_next(&downloads, &upstream).await;

    assert_eq!(done.status, Status::Completed, "{:?}", done.error);
    assert_eq!(fs::read(done.folder.join("video.mp4")).unwrap(), VIDEO);
    assert!(
        seen.lock()
            .unwrap()
            .iter()
            .any(|r| r.ends_with("static=true bytes=7-"))
    );
    fs::remove_dir_all(root).unwrap();
}

#[tokio::test]
async fn saves_converted_video_as_a_local_playlist() {
    let (upstream, seen) = server().await;
    let root = temp();
    let downloads = queue(&root);
    let queued = downloads
        .add(
            "srv",
            "ana",
            request(Kind::Converted, "/videos/abc/master.m3u8?api_key=REDACTED"),
        )
        .unwrap();
    // A segment saved by an earlier attempt is not requested again.
    fs::create_dir_all(&queued.folder).unwrap();
    fs::write(queued.folder.join("seg-00000.ts"), b"first").unwrap();
    started_from(&queued.folder, MODIFIED);

    let done = run_next(&downloads, &upstream).await;

    assert_eq!(done.status, Status::Completed, "{:?}", done.error);
    assert_eq!((done.parts_done, done.parts_total), (2, 2));
    assert_eq!(
        fs::read(done.folder.join("seg-00001.ts")).unwrap(),
        b"second"
    );
    let playlist = fs::read_to_string(done.folder.join("index.m3u8")).unwrap();
    assert_eq!(
        playlist,
        "#EXTM3U\n#EXTINF:6,\nseg-00000.ts\n#EXTINF:4,\nseg-00001.ts\n#EXT-X-ENDLIST"
    );
    let requests = seen.lock().unwrap().join("\n");
    assert!(!requests.contains("hls1/main/0.ts"));
    assert!(!requests.contains("api_key"));
    fs::remove_dir_all(root).unwrap();
}

#[tokio::test]
async fn starts_over_when_the_server_file_was_replaced() {
    let (upstream, _) = server().await;
    for older in [Some("Mon, 01 Jan 2024 00:00:00 GMT"), None] {
        let root = temp();
        let downloads = queue(&root);
        let queued = downloads
            .add("srv", "ana", request(Kind::Original, ORIGINAL))
            .unwrap();
        fs::create_dir_all(&queued.folder).unwrap();
        fs::write(queued.folder.join("video.mp4.part"), b"OLDDATA").unwrap();
        if let Some(date) = older {
            started_from(&queued.folder, date);
        }

        let done = run_next(&downloads, &upstream).await;

        assert_eq!(done.status, Status::Completed, "{:?}", done.error);
        assert_eq!(fs::read(done.folder.join("video.mp4")).unwrap(), VIDEO);
        assert!(!done.folder.join("source.json").exists());
        fs::remove_dir_all(root).unwrap();
    }
}

#[tokio::test]
async fn discards_segments_of_a_replaced_file() {
    let (upstream, _) = server().await;
    let root = temp();
    let downloads = queue(&root);
    let queued = downloads
        .add(
            "srv",
            "ana",
            request(Kind::Converted, "/videos/abc/master.m3u8"),
        )
        .unwrap();
    fs::create_dir_all(&queued.folder).unwrap();
    fs::write(queued.folder.join("seg-00000.ts"), b"old version").unwrap();
    started_from(&queued.folder, "Mon, 01 Jan 2024 00:00:00 GMT");

    let done = run_next(&downloads, &upstream).await;

    assert_eq!(done.status, Status::Completed, "{:?}", done.error);
    assert_eq!(
        fs::read(done.folder.join("seg-00000.ts")).unwrap(),
        b"first"
    );
    assert!(!done.folder.join("source.json").exists());
    fs::remove_dir_all(root).unwrap();
}

#[tokio::test]
async fn keeps_the_error_and_can_retry() {
    let (upstream, _) = server().await;
    let root = temp();
    let downloads = queue(&root);
    let queued = downloads
        .add("srv", "ana", request(Kind::Original, "/Videos/gone/stream"))
        .unwrap();

    let failed = run_next(&downloads, &upstream).await;
    assert_eq!(failed.status, Status::Failed);
    assert_eq!(failed.error.unwrap().kind, ErrorKind::NotFound);

    downloads.resume(&queued.id).unwrap();
    assert_eq!(downloads.get(&queued.id).unwrap().status, Status::Queued);
    fs::remove_dir_all(root).unwrap();
}

#[tokio::test]
async fn refuses_paths_outside_the_video_endpoints() {
    let (upstream, seen) = server().await;
    let root = temp();
    let downloads = queue(&root);
    let mut bad = request(Kind::Original, "/Users/Me");
    bad.subtitles.clear();
    downloads.add("srv", "ana", bad).unwrap();

    let failed = run_next(&downloads, &upstream).await;

    assert_eq!(failed.error.unwrap().kind, ErrorKind::InvalidUrl);
    assert!(!seen.lock().unwrap().iter().any(|r| r.contains("Users")));
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn pausing_and_deleting_the_active_download() {
    let root = temp();
    let downloads = queue(&root);
    let queued = downloads
        .add("srv", "ana", request(Kind::Original, ORIGINAL))
        .unwrap();
    let job = downloads.start_next().unwrap();
    assert!(downloads.start_next().is_none(), "one at a time");

    downloads.pause(&queued.id).unwrap();
    assert!(job.cancel.is_cancelled());
    downloads.finish(&job, None);
    assert_eq!(downloads.get(&queued.id).unwrap().status, Status::Paused);

    downloads.resume(&queued.id).unwrap();
    let job = downloads.start_next().unwrap();
    fs::create_dir_all(&queued.folder).unwrap();
    fs::write(queued.folder.join("video.mp4.part"), b"half").unwrap();
    downloads.delete(&queued.id).unwrap();
    assert!(job.cancel.is_cancelled());
    assert!(queued.folder.exists(), "still open by the transfer");
    downloads.finish(&job, None);
    assert!(!queued.folder.exists());
    assert!(downloads.list("srv", "ana").is_empty());
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn deleting_keeps_files_the_app_did_not_create() {
    let root = temp();
    let downloads = queue(&root);
    let queued = downloads
        .add("srv", "ana", request(Kind::Original, ORIGINAL))
        .unwrap();
    fs::create_dir_all(&queued.folder).unwrap();
    for name in ["video.mp4", "sub-2.vtt", "notes.txt"] {
        fs::write(queued.folder.join(name), b"x").unwrap();
    }

    downloads.delete(&queued.id).unwrap();

    assert!(queued.folder.join("notes.txt").exists());
    assert!(!queued.folder.join("video.mp4").exists());
    assert!(!queued.folder.join("sub-2.vtt").exists());
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn synchronization_does_not_discard_newer_progress() {
    let root = temp();
    let downloads = queue(&root);
    let id = downloads
        .add("srv", "ana", request(Kind::Original, ORIGINAL))
        .unwrap()
        .id;
    downloads.set_progress(&id, 100, false).unwrap();
    let seen = downloads.get(&id).unwrap().updated_at;

    downloads.set_synced(&id, seen - 1, 5, true).unwrap();
    assert!(downloads.get(&id).unwrap().dirty);

    downloads.set_synced(&id, seen, 100, false).unwrap();
    assert!(!downloads.get(&id).unwrap().dirty);
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn folder_names_are_valid_everywhere() {
    assert_eq!(
        folder_name("Duna: Parte 2?", "0123456789"),
        "Duna Parte 2 [01234567]"
    );
    assert_eq!(folder_name("../..", "ab"), "download [ab]");
}

fn song() -> NewDownload {
    NewDownload {
        item_id: "abc".into(),
        container: Some("flac".into()),
        title: "Peaches (Feat. Daniel Caesar)".into(),
        subtitles: vec![],
        music: Some(Music {
            artist: "Justin Bieber".into(),
            album: "Justice: The Complete Edition".into(),
            cover_item_id: Some("album1".into()),
        }),
        ..request(Kind::Original, ORIGINAL)
    }
}

#[test]
fn songs_are_kept_by_artist_and_album() {
    let root = temp();
    let downloads = queue(&root);
    let added = downloads.add("srv", "ana", song()).unwrap();
    assert_eq!(added.video_file, "audio.flac");
    let relative = added.folder.strip_prefix(root.join("media")).unwrap();
    let parts: Vec<_> = relative.iter().map(|p| p.to_string_lossy()).collect();
    assert_eq!(parts[0], "Justin Bieber");
    assert_eq!(parts[1], "Justice The Complete Edition");
    assert!(parts[2].starts_with("Peaches (Feat. Daniel Caesar) ["));
    assert_eq!(parts.len(), 3);
}

#[test]
fn plays_heard_offline_are_kept_until_told_to_the_server() {
    let root = temp();
    let downloads = queue(&root);
    let added = downloads.add("srv", "ana", song()).unwrap();
    downloads.add_play(&added.id, 1_000).unwrap();
    downloads.add_play(&added.id, 3_000).unwrap();
    downloads.add_play(&added.id, 2_000).unwrap();
    let kept = downloads.get(&added.id).unwrap();
    assert_eq!((kept.pending_plays, kept.last_played_at), (3, 3_000));

    // One more is heard while the first two are being sent.
    downloads.add_play(&added.id, 4_000).unwrap();
    downloads.plays_synced(&added.id, 3).unwrap();
    assert_eq!(downloads.get(&added.id).unwrap().pending_plays, 1);
    downloads.plays_synced(&added.id, 5).unwrap();
    assert_eq!(downloads.get(&added.id).unwrap().pending_plays, 0);

    // Survives a restart.
    downloads.add_play(&added.id, 5_000).unwrap();
    let again = queue(&root);
    assert_eq!(again.get(&added.id).unwrap().pending_plays, 1);
}

#[test]
fn a_song_is_never_converted() {
    let downloads = queue(&temp());
    let converted = NewDownload {
        kind: Kind::Converted,
        ..song()
    };
    assert!(downloads.add("srv", "ana", converted).is_err());
}

#[test]
fn deleting_a_song_leaves_no_empty_folders_but_keeps_shared_ones() {
    let root = temp();
    let downloads = queue(&root);
    let first = downloads.add("srv", "ana", song()).unwrap();
    let other = NewDownload {
        item_id: "def".into(),
        title: "Anyone".into(),
        ..song()
    };
    let second = downloads.add("srv", "ana", other).unwrap();
    for d in [&first, &second] {
        fs::create_dir_all(&d.folder).unwrap();
        fs::write(d.folder.join(&d.video_file), b"x").unwrap();
    }
    let album = first.folder.parent().unwrap().to_path_buf();
    downloads.delete(&first.id).unwrap();
    assert!(!first.folder.exists());
    assert!(second.folder.exists(), "the other song stays");
    downloads.delete(&second.id).unwrap();
    assert!(!album.exists());
    assert!(!album.parent().unwrap().exists(), "the artist folder too");
    assert!(root.join("media").exists(), "never the download folder");
}

#[test]
fn removing_an_account_deletes_or_keeps_its_downloads() {
    let root = temp();
    let downloads = queue(&root);
    let mut ids = Vec::new();
    for user in ["ana", "bia"] {
        let added = downloads
            .add("srv", user, request(Kind::Original, ORIGINAL))
            .unwrap();
        fs::create_dir_all(&added.folder).unwrap();
        fs::write(added.folder.join("video.mp4"), b"x").unwrap();
        ids.push(added);
    }
    assert_eq!(downloads.count("srv", None), 2);
    assert_eq!(downloads.count("srv", Some("ana")), 1);
    assert_eq!(downloads.count("other", None), 0);

    downloads.release("srv", Some("ana"), false).unwrap();
    assert_eq!(downloads.get(&ids[0].id).unwrap().status, Status::Paused);
    assert_eq!(downloads.get(&ids[1].id).unwrap().status, Status::Queued);
    assert!(ids[0].folder.join("video.mp4").exists());

    downloads.release("srv", None, true).unwrap();
    assert_eq!(downloads.count("srv", None), 0);
    assert!(ids.iter().all(|d| !d.folder.exists()));
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn a_version_for_the_tv_is_a_converted_one_and_old_records_are_not() {
    let downloads = queue(&temp());
    let tv = NewDownload {
        for_tv: true,
        ..request(
            Kind::Converted,
            "/videos/abc/main.m3u8?AllowVideoStreamCopy=false",
        )
    };
    assert!(downloads.add("srv", "ana", tv).unwrap().for_tv);

    // Only a converted download can be one: an original is the file as it is.
    let original = NewDownload {
        item_id: "def".into(),
        for_tv: true,
        ..request(Kind::Original, ORIGINAL)
    };
    assert!(!downloads.add("srv", "ana", original).unwrap().for_tv);

    // Records saved before this existed lack the field.
    let mut saved = serde_json::to_value(downloads.list("srv", "ana")[0].clone()).unwrap();
    saved.as_object_mut().unwrap().remove("forTv");
    let old: Download = serde_json::from_value(saved).unwrap();
    assert!(!old.for_tv);
}
