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
const RECEIVER_APP: &str = "CC1AD845";
const SENDER: &str = "sender-0";
const PLATFORM: &str = "receiver-0";
const CONNECTION: &str = "urn:x-cast:com.google.cast.tp.connection";
const HEARTBEAT: &str = "urn:x-cast:com.google.cast.tp.heartbeat";
const RECEIVER: &str = "urn:x-cast:com.google.cast.receiver";
const MEDIA: &str = "urn:x-cast:com.google.cast.media";

const POLL: Duration = Duration::from_secs(3);
/// The device is considered gone after this long without a message.
const SILENCE: Duration = Duration::from_secs(20);

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum State {
    Connecting,
    Loading,
    Buffering,
    Playing,
    Paused,
    /// Finished, stopped or taken over by someone else.
    Ended,
    Failed,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Command {
    Play,
    Pause,
    Stop,
}

#[derive(Debug, Clone)]
pub struct Load {
    pub url: String,
    pub content_type: String,
    pub title: String,
    pub start_seconds: f64,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Update {
    pub state: State,
    pub current_time: f64,
    /// Technical reason of a failure.
    pub detail: Option<String>,
}

/// Protocol state, separate from the network so it can be tested.
pub struct Controller {
    load: Load,
    request_id: u32,
    /// Address of the running receiver app, and its session.
    app: Option<(String, String)>,
    media_session: Option<i64>,
    pub update: Update,
}

impl Controller {
    pub fn new(load: Load) -> Self {
        let update = Update {
            state: State::Connecting,
            current_time: load.start_seconds,
            detail: None,
        };
        Self {
            load,
            request_id: 0,
            app: None,
            media_session: None,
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
            self.request(
                PLATFORM,
                RECEIVER,
                json!({ "type": "LAUNCH", "appId": RECEIVER_APP }),
            ),
        ]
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

    pub fn command(&mut self, command: Command) -> Vec<Message> {
        let Some((transport, session)) = self.app.clone() else {
            if command == Command::Stop {
                self.update.state = State::Ended;
            }
            return vec![];
        };
        if command == Command::Stop {
            self.update.state = State::Ended;
            return vec![self.request(
                PLATFORM,
                RECEIVER,
                json!({ "type": "STOP", "sessionId": session }),
            )];
        }
        let Some(media_session) = self.media_session else {
            return vec![];
        };
        let kind = if command == Command::Play {
            "PLAY"
        } else {
            "PAUSE"
        };
        vec![self.request(
            &transport,
            MEDIA,
            json!({ "type": kind, "mediaSessionId": media_session }),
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
                self.fail(format!("LAUNCH_ERROR {}", payload["reason"]));
                vec![]
            }
            (MEDIA, "MEDIA_STATUS") => {
                self.media_status(&payload);
                vec![]
            }
            (MEDIA, "LOAD_FAILED" | "LOAD_CANCELLED" | "INVALID_REQUEST" | "ERROR") => {
                let code = &payload["detailedErrorCode"];
                self.fail(if code.is_null() {
                    kind.to_string()
                } else {
                    format!("{kind} {code}")
                });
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
        let ours = payload["status"]["applications"]
            .as_array()
            .and_then(|apps| apps.iter().find(|a| a["appId"] == RECEIVER_APP))
            .and_then(|a| {
                Some((
                    a["transportId"].as_str()?.to_string(),
                    a["sessionId"].as_str()?.to_string(),
                ))
            });
        match (&self.app, ours) {
            (None, Some((transport, session))) => {
                self.app = Some((transport.clone(), session.clone()));
                self.update.state = State::Loading;
                let load = json!({
                    "type": "LOAD",
                    "sessionId": session,
                    "autoplay": true,
                    "currentTime": self.load.start_seconds,
                    "media": {
                        "contentId": self.load.url,
                        "contentType": self.load.content_type,
                        "streamType": "BUFFERED",
                        "metadata": { "metadataType": 0, "title": self.load.title },
                    },
                });
                vec![
                    Self::message(&transport, CONNECTION, json!({ "type": "CONNECT" })),
                    self.request(&transport, MEDIA, load),
                ]
            }
            // Our app is gone: someone else is using the device now.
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
            self.media_session = Some(id);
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
