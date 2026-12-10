use super::*;

fn load() -> Load {
    Load {
        id: "l1".into(),
        tracks: vec![Track {
            id: 3,
            url: "http://pc/x/videos/a/s/Subtitles/2/0/Stream.vtt".into(),
            name: "Português".into(),
            language: "por".into(),
        }],
        active_track: None,
        text_style: json!({ "fontScale": 1.2 }),
        music: None,
        idle: false,
        url: "http://pc/x/videos/a/master.m3u8".into(),
        content_type: "application/x-mpegURL".into(),
        title: "Filme".into(),
        start_seconds: 12.5,
    }
}

fn from_device(namespace: &str, payload: Value) -> Message {
    Message {
        source: "app-1".into(),
        destination: SENDER.into(),
        namespace: namespace.into(),
        payload: payload.to_string(),
    }
}

fn payload(message: &Message) -> Value {
    serde_json::from_str(&message.payload).unwrap()
}

fn running_app() -> Message {
    from_device(
        RECEIVER,
        json!({ "type": "RECEIVER_STATUS", "status": { "applications": [
            { "appId": preferred_receiver(), "transportId": "app-1", "sessionId": "s-1" },
            { "appId": DEFAULT_RECEIVER, "transportId": "app-1", "sessionId": "s-1" }
        ] } }),
    )
}

fn media_status(state: &str, time: f64, reason: Option<&str>) -> Message {
    from_device(
        MEDIA,
        json!({ "type": "MEDIA_STATUS", "status": [
            { "mediaSessionId": 7, "playerState": state, "currentTime": time, "idleReason": reason }
        ] }),
    )
}

#[test]
fn launches_the_receiver_and_loads_from_the_resume_point() {
    let mut controller = Controller::new(load());
    let start = controller.start();
    assert_eq!(payload(&start[1])["appId"], DEFAULT_RECEIVER);

    let out = controller.handle(&running_app());

    assert_eq!(out[0].destination, "app-1");
    assert_eq!(payload(&out[0])["type"], "CONNECT");
    let load = payload(&out[1]);
    assert_eq!(load["type"], "LOAD");
    assert_eq!(load["currentTime"], 12.5);
    assert_eq!(
        load["media"]["contentId"],
        "http://pc/x/videos/a/master.m3u8"
    );
    assert_eq!(controller.update.state, State::Loading);
    // A repeated status must not load again.
    assert!(controller.handle(&running_app()).is_empty());
}

#[test]
fn follows_the_player_and_controls_it() {
    let mut controller = Controller::new(load());
    controller.handle(&running_app());
    controller.handle(&media_status("PLAYING", 20.0, None));
    assert_eq!(controller.update.state, State::Playing);
    assert_eq!(controller.update.current_time, 20.0);

    let pause = payload(&controller.command(Command::Pause)[0]);
    assert_eq!(
        (&pause["type"], &pause["mediaSessionId"]),
        (&json!("PAUSE"), &json!(7))
    );

    let stop = controller.command(Command::Stop);
    assert_eq!(payload(&stop[0])["sessionId"], "s-1");
    assert!(controller.finished());
}

#[test]
fn answers_pings() {
    let mut controller = Controller::new(load());
    let out = controller.handle(&from_device(HEARTBEAT, json!({ "type": "PING" })));
    assert_eq!(payload(&out[0])["type"], "PONG");
}

#[test]
fn reports_failures_and_takeovers() {
    let mut controller = Controller::new(load());
    controller.handle(&running_app());
    controller.handle(&from_device(
        MEDIA,
        json!({ "type": "LOAD_FAILED", "detailedErrorCode": 104 }),
    ));
    assert_eq!(controller.update.state, State::Failed);
    assert_eq!(controller.update.detail.as_deref(), Some("LOAD_FAILED 104"));

    let mut controller = Controller::new(load());
    controller.handle(&running_app());
    controller.handle(&from_device(
        RECEIVER,
        json!({ "type": "RECEIVER_STATUS", "status": {} }),
    ));
    assert_eq!(controller.update.state, State::Ended);

    let mut controller = Controller::new(load());
    controller.handle(&running_app());
    controller.handle(&media_status("IDLE", 0.0, Some("FINISHED")));
    assert_eq!(controller.update.state, State::Ended);
}

#[tokio::test]
async fn talks_to_a_device_over_a_stream() {
    let (ours, mut device) = tokio::io::duplex(4096);
    let (commands, receiver) = mpsc::channel(4);
    let (updates_tx, mut updates) = mpsc::unbounded_channel();
    let session = tokio::spawn(run(
        ours,
        Controller::new(load()),
        receiver,
        move |update| {
            let _ = updates_tx.send(update.state);
        },
    ));
    let send = |message: Message| protocol::encode(&message);

    assert_eq!(
        payload(&protocol::read(&mut device).await.unwrap())["type"],
        "CONNECT"
    );
    device.write_all(&send(running_app())).await.unwrap();
    while updates.recv().await != Some(State::Loading) {}
    device
        .write_all(&send(media_status("PLAYING", 13.0, None)))
        .await
        .unwrap();
    while updates.recv().await != Some(State::Playing) {}

    commands.send(Command::Stop).await.unwrap();
    loop {
        let message = protocol::read(&mut device).await.unwrap();
        if payload(&message)["type"] == "STOP" {
            break;
        }
    }
    session.await.unwrap();
}

#[test]
fn offers_subtitles_and_switches_them() {
    let mut controller = Controller::new(load());
    let loading = payload(&controller.handle(&running_app())[1]);
    assert_eq!(loading["media"]["tracks"][0]["trackId"], 3);
    assert_eq!(
        loading["media"]["tracks"][0]["trackContentType"],
        "text/vtt"
    );
    assert_eq!(loading["media"]["textTrackStyle"]["fontScale"], 1.2);
    assert_eq!(loading["activeTrackIds"], json!([]));
    controller.handle(&media_status("PLAYING", 20.0, None));

    let on = payload(&controller.command(Command::Subtitle(Some(3)))[0]);
    assert_eq!(on["type"], "EDIT_TRACKS_INFO");
    assert_eq!(on["activeTrackIds"], json!([3]));
    let off = payload(&controller.command(Command::Subtitle(None))[0]);
    assert_eq!(off["activeTrackIds"], json!([]));
}

#[test]
fn seeks_and_changes_the_device_volume() {
    let mut controller = Controller::new(load());
    controller.handle(&running_app());
    controller.handle(&media_status("PLAYING", 20.0, None));

    let seek = payload(&controller.command(Command::Seek(90.0))[0]);
    assert_eq!(
        (&seek["type"], &seek["currentTime"]),
        (&json!("SEEK"), &json!(90.0))
    );
    assert_eq!(controller.update.current_time, 90.0);

    let volume = controller.command(Command::Volume(1.5));
    assert_eq!(volume[0].destination, PLATFORM);
    assert_eq!(payload(&volume[0])["volume"]["level"], 1.0);

    // The volume is reported along with the running app.
    let mut status = payload(&running_app());
    status["status"]["volume"] = json!({ "level": 0.4, "muted": true });
    controller.handle(&from_device(RECEIVER, status));
    assert_eq!(
        (controller.update.volume, controller.update.muted),
        (0.4, true)
    );
    assert!(!controller.finished());
}

#[test]
fn replaces_the_video_without_ending_the_session() {
    let mut controller = Controller::new(load());
    controller.handle(&running_app());
    controller.handle(&media_status("PLAYING", 20.0, None));

    let next = Load {
        id: "l2".into(),
        start_seconds: 20.0,
        ..load()
    };
    let out = controller.command(Command::Load(Box::new(next)));
    assert_eq!(payload(&out[0])["type"], "LOAD");
    assert_eq!(controller.update.load_id, "l2");

    // Last words of the replaced video.
    controller.handle(&media_status("IDLE", 0.0, Some("INTERRUPTED")));
    controller.handle(&from_device(
        MEDIA,
        json!({ "type": "LOAD_CANCELLED", "requestId": 1 }),
    ));
    assert_eq!(controller.update.state, State::Loading);
    assert!(!controller.finished());
}

#[test]
fn ends_when_nothing_is_running_on_the_device() {
    let mut controller = Controller::new(load());
    controller.handle(&running_app());
    controller.handle(&from_device(
        RECEIVER,
        json!({ "type": "RECEIVER_STATUS", "status": { "volume": { "level": 0.4 } } }),
    ));
    assert_eq!(controller.update.state, State::Ended);
}

fn song() -> Load {
    Load {
        id: "s1".into(),
        tracks: vec![],
        active_track: None,
        text_style: Value::Null,
        music: Some(Music {
            artist: "Banda".into(),
            album: "Disco".into(),
            cover_url: Some("http://pc/x/Items/al/Images/Primary".into()),
        }),
        ..load()
    }
}

#[test]
fn describes_a_song_with_its_cover() {
    let mut controller = Controller::new(song());
    let loading = payload(&controller.handle(&running_app())[1]);
    let metadata = &loading["media"]["metadata"];
    assert_eq!(metadata["metadataType"], 3);
    assert_eq!(metadata["artist"], "Banda");
    assert_eq!(metadata["albumName"], "Disco");
    assert_eq!(
        metadata["images"][0]["url"],
        "http://pc/x/Items/al/Images/Primary"
    );
    // No subtitles to offer, and nothing to style.
    assert!(loading["media"].get("tracks").is_none());
    assert!(loading["media"].get("textTrackStyle").is_none());
}

#[test]
fn a_finished_song_leaves_the_session_open_for_the_next() {
    let mut controller = Controller::new(song());
    controller.handle(&running_app());
    controller.handle(&media_status("PLAYING", 20.0, None));
    controller.handle(&media_status("IDLE", 0.0, Some("FINISHED")));
    assert_eq!(controller.update.state, State::Finished);
    assert!(!controller.finished());

    let next = Load {
        id: "s2".into(),
        ..song()
    };
    let out = controller.command(Command::Load(Box::new(next)));
    assert_eq!(payload(&out[0])["type"], "LOAD");
    // A film, in contrast, ends the session.
    let mut film = Controller::new(load());
    film.handle(&running_app());
    film.handle(&media_status("PLAYING", 20.0, None));
    film.handle(&media_status("IDLE", 0.0, Some("FINISHED")));
    assert_eq!(film.update.state, State::Ended);
}

#[test]
fn waits_with_nothing_to_play_until_something_is_loaded() {
    let mut controller = Controller::new(Load::idle());
    controller.start();
    let out = controller.handle(&running_app());
    // Only the connection to the app: no LOAD.
    assert_eq!(out.len(), 1);
    assert_eq!(payload(&out[0])["type"], "CONNECT");
    assert_eq!(controller.update.state, State::Idle);
    assert!(!controller.finished());

    let out = controller.command(Command::Load(Box::new(load())));
    assert_eq!(payload(&out[0])["type"], "LOAD");
    assert_eq!(controller.update.load_id, "l1");
}

#[test]
fn falls_back_to_the_generic_player_if_velum_s_receiver_is_refused() {
    let mut controller = Controller::with_receiver(load(), "ABC12345");
    let start = controller.start();
    assert_eq!(payload(&start[1])["appId"], "ABC12345");

    let refused = from_device(
        RECEIVER,
        json!({ "type": "LAUNCH_ERROR", "reason": "NOT_ALLOWED" }),
    );
    let again = controller.handle(&refused);
    assert_eq!(payload(&again[0])["appId"], DEFAULT_RECEIVER);
    assert!(!controller.finished());

    // The generic player answers like any other.
    let app = from_device(
        RECEIVER,
        json!({ "type": "RECEIVER_STATUS", "status": { "applications": [
            { "appId": DEFAULT_RECEIVER, "transportId": "app-1", "sessionId": "s-1" }
        ] } }),
    );
    assert_eq!(payload(&controller.handle(&app)[1])["type"], "LOAD");

    // Refused twice, there is nothing else to try.
    let mut stuck = Controller::with_receiver(load(), DEFAULT_RECEIVER);
    stuck.start();
    stuck.handle(&refused);
    assert!(stuck.finished());
}

#[test]
fn films_use_the_generic_player_and_songs_and_the_waiting_screen_use_velum_s() {
    assert_eq!(load().receiver(), DEFAULT_RECEIVER);
    assert_eq!(song().receiver(), preferred_receiver());
    assert_eq!(Load::idle().receiver(), preferred_receiver());
    assert_ne!(DEFAULT_RECEIVER, preferred_receiver());
}
