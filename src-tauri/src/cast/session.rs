//! Conversation with one device: launches Google's Default Media Receiver,
//! loads a video and follows its status.

use std::time::Duration;

use serde::Serialize;
use serde_json::{Value, json};
use tokio::{
    io::{AsyncRead, AsyncWrite, AsyncWriteExt},
    sync::mpsc,
};

use super::protocol::{self, Message};

/// Google's generic player, present on every device.
const DEFAULT_RECEIVER: &str = "CC1AD845";

/// Velum's own receiver (the `receiver/` folder, published on GitHub Pages),
/// registered in the Google Cast console. Empty if none is registered; then
/// the generic player is used.
pub const VELUM_RECEIVER: &str = "41982366";

fn preferred_receiver() -> &'static str {
    if VELUM_RECEIVER.is_empty() {
        DEFAULT_RECEIVER
    } else {
        VELUM_RECEIVER
    }
}

/// Velum's receiver only shows songs and its waiting screen. Films go to the
/// generic player: the custom one never got a picture out of the Chromecast's
/// video decoder, while the generic one plays them.
pub fn receiver_for(song: bool) -> &'static str {
    if song {
        preferred_receiver()
    } else {
        DEFAULT_RECEIVER
    }
}
const SENDER: &str = "sender-0";
const PLATFORM: &str = "receiver-0";
const CONNECTION: &str = "urn:x-cast:com.google.cast.tp.connection";
const HEARTBEAT: &str = "urn:x-cast:com.google.cast.tp.heartbeat";
const RECEIVER: &str = "urn:x-cast:com.google.cast.receiver";
const MEDIA: &str = "urn:x-cast:com.google.cast.media";

const POLL: Duration = Duration::from_secs(1);
/// The device is considered gone after this long without a message.
const SILENCE: Duration = Duration::from_secs(20);

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum State {
    Connecting,
    /// Connected, with nothing to play yet.
    Idle,
    Loading,
    Buffering,
    Playing,
    Paused,
    /// A track played to its end. The device stays connected, ready for the next one.
    Finished,
    /// Finished, stopped or taken over by someone else.
    Ended,
    Failed,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Command {
    Play,
    Pause,
    Stop,
    Seek(f64),
    /// 0 to 1.
    Volume(f64),
    Muted(bool),
    /// Subtitle track to show, if any.
    Subtitle(Option<u32>),
    TextStyle(Value),
    /// Replaces the video without leaving the device.
    Load(Box<Load>),
}

#[derive(Debug, Clone, PartialEq)]
pub struct Track {
    pub id: u32,
    pub url: String,
    pub name: String,
    pub language: String,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Music {
    pub artist: String,
    pub album: String,
    pub cover_url: Option<String>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Load {
    /// Chosen by the caller, echoed in every update about this video.
    pub id: String,
    pub url: String,
    pub content_type: String,
    pub title: String,
    pub start_seconds: f64,
    /// WebVTT subtitles.
    pub tracks: Vec<Track>,
    pub active_track: Option<u32>,
    /// Subtitle appearance, in the protocol's `TextTrackStyle` shape.
    pub text_style: Value,
    /// A song, not a film: shown with its cover, and followed by another.
    pub music: Option<Music>,
    /// Only open the receiver and wait: there is nothing to load yet.
    pub idle: bool,
}

impl Load {
    /// The receiver app that shows this load.
    pub fn receiver(&self) -> &'static str {
        receiver_for(self.idle || self.music.is_some())
    }

    pub fn idle() -> Self {
        Self {
            id: "idle".into(),
            url: String::new(),
            content_type: String::new(),
            title: String::new(),
            start_seconds: 0.0,
            tracks: vec![],
            active_track: None,
            text_style: Value::Null,
            music: None,
            idle: true,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Update {
    pub load_id: String,
    pub state: State,
    pub current_time: f64,
    pub duration: Option<f64>,
    pub volume: f64,
    pub muted: bool,
    /// Technical reason of a failure.
    pub detail: Option<String>,
}

/// Protocol state, separate from the network so it can be tested.
pub struct Controller {
    load: Load,
    request_id: u32,
    /// Request that loaded the current video.
    load_request: u32,
    /// The receiver being asked for; the generic one if Velum's is refused.
    receiver: &'static str,
    /// Address of the running receiver app, and its session.
    app: Option<(String, String)>,
    media_session: Option<i64>,
    /// Session of a replaced video, whose last messages must be ignored.
    replaced_session: Option<i64>,
    pub update: Update,
}

impl Controller {
    pub fn new(load: Load) -> Self {
        let receiver = load.receiver();
        Self::with_receiver(load, receiver)
    }

    fn with_receiver(load: Load, receiver: &'static str) -> Self {
        let update = Update {
            load_id: load.id.clone(),
            state: State::Connecting,
            current_time: load.start_seconds,
            duration: None,
            volume: 1.0,
            muted: false,
            detail: None,
        };
        Self {
            load,
            receiver,
            request_id: 0,
            load_request: 0,
            app: None,
            media_session: None,
            replaced_session: None,
            update,
        }
    }

    pub fn finished(&self) -> bool {
        matches!(self.update.state, State::Ended | State::Failed)
    }

    fn message(destination: &str, namespace: &str, payload: Value) -> Message {
        Message {
            source: SENDER.into(),
            destination: destination.into(),
            namespace: namespace.into(),
            payload: payload.to_string(),
        }
    }

    /// A request, numbered as the protocol requires.
    fn request(&mut self, destination: &str, namespace: &str, mut payload: Value) -> Message {
        self.request_id += 1;
        payload["requestId"] = self.request_id.into();
        Self::message(destination, namespace, payload)
    }

    fn fail(&mut self, detail: impl Into<String>) {
        self.update.state = State::Failed;
        self.update.detail = Some(detail.into());
    }

    pub fn start(&mut self) -> Vec<Message> {
        vec![
            Self::message(PLATFORM, CONNECTION, json!({ "type": "CONNECT" })),
            self.launch(),
        ]
    }

    fn launch(&mut self) -> Message {
        let receiver = self.receiver;
        self.request(
            PLATFORM,
            RECEIVER,
            json!({ "type": "LAUNCH", "appId": receiver }),
        )
    }

    /// Periodic keep-alive, also refreshing the position.
    pub fn poll(&mut self) -> Vec<Message> {
        let mut out = vec![Self::message(
            PLATFORM,
            HEARTBEAT,
            json!({ "type": "PING" }),
        )];
        if let (Some((transport, _)), Some(_)) = (self.app.clone(), self.media_session) {
            out.push(self.request(&transport, MEDIA, json!({ "type": "GET_STATUS" })));
        }
        out
    }

    fn load_message(&mut self, transport: &str, session: &str) -> Message {
        let tracks: Vec<Value> = self
            .load
            .tracks
            .iter()
            .map(|t| {
                json!({
                    "trackId": t.id,
                    "type": "TEXT",
                    "subtype": "SUBTITLES",
                    "trackContentId": t.url,
                    "trackContentType": "text/vtt",
                    "name": t.name,
                    "language": t.language,
                })
            })
            .collect();
        let metadata = match &self.load.music {
            Some(music) => json!({
                "metadataType": 3,
                "title": self.load.title,
                "artist": music.artist,
                "albumName": music.album,
                "images": music.cover_url.iter().map(|url| json!({ "url": url })).collect::<Vec<_>>(),
            }),
            None => json!({ "metadataType": 0, "title": self.load.title }),
        };
        let mut media = json!({
            "contentId": self.load.url,
            "contentType": self.load.content_type,
            "streamType": "BUFFERED",
            "metadata": metadata,
        });
        if !tracks.is_empty() {
            media["tracks"] = tracks.into();
            media["textTrackStyle"] = self.load.text_style.clone();
        }
        let payload = json!({
            "type": "LOAD",
            "sessionId": session,
            "autoplay": true,
            "currentTime": self.load.start_seconds,
            "activeTrackIds": self.load.active_track.into_iter().collect::<Vec<_>>(),
            "media": media,
        });
        let message = self.request(transport, MEDIA, payload);
        self.load_request = self.request_id;
        self.update.state = State::Loading;
        message
    }

    /// A request about the video being played, if there is one.
    fn media_request(&mut self, mut payload: Value) -> Vec<Message> {
        match (self.app.clone(), self.media_session) {
            (Some((transport, _)), Some(session)) => {
                payload["mediaSessionId"] = session.into();
                vec![self.request(&transport, MEDIA, payload)]
            }
            _ => vec![],
        }
    }

    pub fn command(&mut self, command: Command) -> Vec<Message> {
        match command {
            Command::Stop => {
                self.update.state = State::Ended;
                match self.app.clone() {
                    Some((_, session)) => vec![self.request(
                        PLATFORM,
                        RECEIVER,
                        json!({ "type": "STOP", "sessionId": session }),
                    )],
                    None => vec![],
                }
            }
            Command::Load(load) => {
                self.replaced_session = self.media_session.take().or(self.replaced_session);
                self.update.load_id = load.id.clone();
                self.update.current_time = load.start_seconds;
                self.update.duration = None;
                self.load = *load;
                match self.app.clone() {
                    Some((transport, session)) => vec![self.load_message(&transport, &session)],
                    // Still launching: loaded when the app answers.
                    None => vec![],
                }
            }
            Command::Play => self.media_request(json!({ "type": "PLAY" })),
            Command::Pause => self.media_request(json!({ "type": "PAUSE" })),
            Command::Seek(position) => {
                let out = self.media_request(json!({ "type": "SEEK", "currentTime": position }));
                if !out.is_empty() {
                    self.update.current_time = position;
                }
                out
            }
            Command::Subtitle(track) => {
                self.load.active_track = track;
                self.media_request(json!({
                    "type": "EDIT_TRACKS_INFO",
                    "activeTrackIds": track.into_iter().collect::<Vec<_>>(),
                }))
            }
            Command::TextStyle(style) => {
                self.load.text_style = style.clone();
                self.media_request(json!({ "type": "EDIT_TRACKS_INFO", "textTrackStyle": style }))
            }
            Command::Volume(level) => self.set_volume(json!({ "level": level.clamp(0.0, 1.0) })),
            Command::Muted(muted) => self.set_volume(json!({ "muted": muted })),
        }
    }

    /// Volume belongs to the device, not to the video.
    fn set_volume(&mut self, volume: Value) -> Vec<Message> {
        vec![self.request(
            PLATFORM,
            RECEIVER,
            json!({ "type": "SET_VOLUME", "volume": volume }),
        )]
    }

    pub fn handle(&mut self, message: &Message) -> Vec<Message> {
        let Ok(payload) = serde_json::from_str::<Value>(&message.payload) else {
            return vec![];
        };
        let kind = payload["type"].as_str().unwrap_or_default();
        match (message.namespace.as_str(), kind) {
            (HEARTBEAT, "PING") => {
                vec![Self::message(
                    &message.source,
                    HEARTBEAT,
                    json!({ "type": "PONG" }),
                )]
            }
            (RECEIVER, "RECEIVER_STATUS") => self.receiver_status(&payload),
            (RECEIVER, "LAUNCH_ERROR") => {
                // Velum's receiver may not be allowed here (not yet published, or
                // the device is not registered): the generic player still works.
                if self.receiver != DEFAULT_RECEIVER && self.app.is_none() {
                    self.receiver = DEFAULT_RECEIVER;
                    return vec![self.launch()];
                }
                self.fail(format!("LAUNCH_ERROR {}", payload["reason"]));
                vec![]
            }
            (MEDIA, "MEDIA_STATUS") => {
                self.media_status(&payload);
                vec![]
            }
            (MEDIA, "LOAD_FAILED" | "LOAD_CANCELLED" | "ERROR") => {
                // A replaced load being cancelled is expected.
                let request = payload["requestId"].as_u64().unwrap_or(0);
                if request == 0 || request == u64::from(self.load_request) {
                    let code = &payload["detailedErrorCode"];
                    self.fail(if code.is_null() {
                        kind.to_string()
                    } else {
                        format!("{kind} {code}")
                    });
                }
                vec![]
            }
            (MEDIA, "INVALID_REQUEST") => {
                if payload["requestId"].as_u64() == Some(u64::from(self.load_request)) {
                    self.fail(kind);
                }
                vec![]
            }
            // The app closed the channel: another sender replaced it.
            (CONNECTION, "CLOSE") => {
                if self.app.as_ref().is_some_and(|a| a.0 == message.source) {
                    self.update.state = State::Ended;
                }
                vec![]
            }
            _ => vec![],
        }
    }

    fn receiver_status(&mut self, payload: &Value) -> Vec<Message> {
        let volume = &payload["status"]["volume"];
        if let Some(level) = volume["level"].as_f64() {
            self.update.volume = level;
        }
        if let Some(muted) = volume["muted"].as_bool() {
            self.update.muted = muted;
        }
        let ours = payload["status"]["applications"]
            .as_array()
            .and_then(|apps| apps.iter().find(|a| a["appId"] == self.receiver))
            .and_then(|a| {
                Some((
                    a["transportId"].as_str()?.to_string(),
                    a["sessionId"].as_str()?.to_string(),
                ))
            });
        match (&self.app, ours) {
            (None, Some((transport, session))) => {
                self.app = Some((transport.clone(), session.clone()));
                let connect = Self::message(&transport, CONNECTION, json!({ "type": "CONNECT" }));
                if self.load.idle {
                    self.update.state = State::Idle;
                    return vec![connect];
                }
                vec![connect, self.load_message(&transport, &session)]
            }
            // Our app is gone: stopped, or someone else is using the device.
            // With nothing running, the status carries no application list.
            (Some((_, session)), current) => {
                if current.is_none_or(|(_, s)| s != *session) {
                    self.update.state = State::Ended;
                }
                vec![]
            }
            (None, None) => vec![],
        }
    }

    fn media_status(&mut self, payload: &Value) {
        let Some(status) = payload["status"].as_array().and_then(|s| s.first()) else {
            return;
        };
        if let Some(id) = status["mediaSessionId"].as_i64() {
            if self.replaced_session == Some(id) {
                return;
            }
            self.media_session = Some(id);
        }
        if let Some(duration) = status["media"]["duration"].as_f64() {
            self.update.duration = Some(duration);
        }
        if let Some(time) = status["currentTime"].as_f64() {
            // Reports zero while loading and after ending.
            if time > 0.0 {
                self.update.current_time = time;
            }
        }
        self.update.state = match status["playerState"].as_str() {
            Some("PLAYING") => State::Playing,
            Some("PAUSED") => State::Paused,
            Some("BUFFERING") => State::Buffering,
            Some("IDLE") => match status["idleReason"].as_str() {
                Some("ERROR") => return self.fail("IDLE ERROR"),
                // One song ending is not the end of the session.
                Some("FINISHED") if self.load.music.is_some() => State::Finished,
                Some("FINISHED" | "CANCELLED" | "INTERRUPTED") => State::Ended,
                _ => return,
            },
            _ => return,
        };
    }
}

/// Drives a controller over a connection until the video ends or `Stop`.
pub async fn run<S>(
    stream: S,
    mut controller: Controller,
    mut commands: mpsc::Receiver<Command>,
    report: impl Fn(&Update),
) where
    S: AsyncRead + AsyncWrite + Send + 'static,
{
    let (mut reader, mut writer) = tokio::io::split(stream);
    let (incoming_tx, mut incoming) = mpsc::channel(16);
    let reading = tokio::spawn(async move {
        while let Ok(message) = protocol::read(&mut reader).await {
            if incoming_tx.send(message).await.is_err() {
                break;
            }
        }
    });

    let mut poll = tokio::time::interval(POLL);
    let mut silence = Box::pin(tokio::time::sleep(SILENCE));
    let mut outgoing = controller.start();
    let mut last = None;
    loop {
        for message in outgoing.drain(..) {
            if writer.write_all(&protocol::encode(&message)).await.is_err() {
                controller.fail("connection lost");
                break;
            }
        }
        let _ = writer.flush().await;
        if last.as_ref() != Some(&controller.update) {
            report(&controller.update);
            last = Some(controller.update.clone());
        }
        if controller.finished() {
            break;
        }

        outgoing = tokio::select! {
            message = incoming.recv() => match message {
                Some(message) => {
                    silence.as_mut().reset(tokio::time::Instant::now() + SILENCE);
                    controller.handle(&message)
                }
                None => {
                    controller.fail("connection closed by the device");
                    vec![]
                }
            },
            // A dropped sender means the session was replaced: stop it.
            command = commands.recv() => controller.command(command.unwrap_or(Command::Stop)),
            _ = poll.tick() => controller.poll(),
            _ = &mut silence => {
                controller.fail("the device stopped answering");
                vec![]
            }
        };
    }
    reading.abort();
}

#[cfg(test)]
mod tests;
