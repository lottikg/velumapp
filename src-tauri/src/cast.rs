//! Google Cast: finds devices on the local network and plays a video on one.

mod protocol;
mod relay;
mod session;
mod vtt;

use std::{
    collections::HashMap,
    net::{IpAddr, Ipv4Addr, SocketAddr, UdpSocket},
    pin::Pin,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use mdns_sd::{ServiceDaemon, ServiceEvent};
use serde::Serialize;
use serde_json::Value;
use tokio::sync::mpsc;
use tokio_rustls::{
    TlsConnector,
    rustls::{
        ClientConfig, DigitallySignedStruct, SignatureScheme,
        client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier},
        crypto::{self, CryptoProvider},
        pki_types::{CertificateDer, ServerName, UnixTime},
    },
};

use crate::{
    error::{Error, ErrorKind, Result},
    stream::Upstream,
};

pub use session::{Command, State};

const SERVICE: &str = "_googlecast._tcp.local.";
const SEARCH_FOR: Duration = Duration::from_secs(3);
/// Wait after ending a receiver app before launching a different one.
const SWITCH_GRACE: Duration = Duration::from_millis(2000);

#[derive(Debug, Clone, Serialize)]
pub struct Device {
    pub id: String,
    pub name: String,
    pub model: String,
    #[serde(skip)]
    address: SocketAddr,
}

/// Subtitle offered to the device.
pub struct Subtitle {
    pub id: u32,
    /// Server path of the WebVTT file.
    pub path: String,
    pub name: String,
    pub language: String,
}

/// What a song needs besides its file.
pub struct Music {
    pub artist: String,
    pub album: String,
    /// Server path of the cover image.
    pub cover: Option<String>,
}

/// What to play, as decided by the interface.
pub struct Media {
    pub load_id: String,
    pub item_id: String,
    pub media_source_id: String,
    /// Server path of the file or playlist.
    pub path: String,
    pub content_type: &'static str,
    pub title: String,
    pub start_seconds: f64,
    pub subtitles: Vec<Subtitle>,
    pub active_subtitle: Option<u32>,
    pub text_style: Value,
    pub music: Option<Music>,
    /// Folder of a download, when the files come from the disk.
    pub folder: Option<std::path::PathBuf>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub load_id: String,
    pub state: State,
    pub device_name: String,
    pub current_time: f64,
    pub duration: Option<f64>,
    pub volume: f64,
    pub muted: bool,
    pub detail: Option<String>,
}

type Report = Arc<dyn Fn(&Status) + Send + Sync>;

/// Frees what the server holds for a video, e.g. its transcoding.
pub type Release = Pin<Box<dyn Future<Output = ()> + Send>>;

#[derive(Clone)]
struct Session {
    device_id: String,
    commands: mpsc::Sender<Command>,
    /// The receiver app on the device: songs and films use different ones.
    receiver: &'static str,
    relay: Arc<relay::Relay>,
    /// For the video currently loaded.
    release: Arc<Mutex<Option<Release>>>,
}

pub struct Cast {
    /// Found by the last searches: the interface refers to them by id only.
    devices: Mutex<HashMap<String, Device>>,
    session: Mutex<Option<Session>>,
    report: Report,
}

/// Server paths become addresses of the relay.
fn load_for(base_url: &str, media: Media) -> session::Load {
    let url = |path: &str| format!("{base_url}{path}");
    session::Load {
        id: media.load_id,
        url: url(&media.path),
        content_type: media.content_type.into(),
        title: media.title,
        start_seconds: media.start_seconds,
        tracks: media
            .subtitles
            .into_iter()
            .map(|s| session::Track {
                id: s.id,
                url: url(&s.path),
                name: s.name,
                language: s.language,
            })
            .collect(),
        active_track: media.active_subtitle,
        text_style: media.text_style,
        idle: false,
        music: media.music.map(|m| session::Music {
            artist: m.artist,
            album: m.album,
            cover_url: m.cover.map(|path| url(&path)),
        }),
    }
}

fn device_error(e: impl std::fmt::Display) -> Error {
    Error::new(ErrorKind::CastDevice, e.to_string())
}

/// Listens for announcements for a few seconds. Blocks.
fn search() -> Result<Vec<Device>> {
    let daemon = ServiceDaemon::new().map_err(device_error)?;
    let events = daemon.browse(SERVICE).map_err(device_error)?;
    let deadline = Instant::now() + SEARCH_FOR;
    let mut found = HashMap::new();
    while let Ok(event) = events.recv_timeout(deadline.saturating_duration_since(Instant::now())) {
        let ServiceEvent::ServiceResolved(info) = event else {
            continue;
        };
        let mut addresses: Vec<Ipv4Addr> = info.get_addresses_v4().into_iter().collect();
        addresses.sort();
        let Some(&address) = addresses.first() else {
            continue;
        };
        let id = info
            .get_property_val_str("id")
            .unwrap_or_else(|| info.get_fullname())
            .to_string();
        let name = info
            .get_property_val_str("fn")
            .unwrap_or("Chromecast")
            .to_string();
        let model = info
            .get_property_val_str("md")
            .unwrap_or_default()
            .to_string();
        found.insert(
            id.clone(),
            Device {
                id,
                name,
                model,
                address: SocketAddr::new(IpAddr::V4(address), info.get_port()),
            },
        );
    }
    let _ = daemon.shutdown();
    let mut devices: Vec<Device> = found.into_values().collect();
    devices.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(devices)
}

/// Cast devices present self-signed certificates, so their identity cannot be
/// checked this way. Nothing secret is sent over this connection.
#[derive(Debug)]
struct SelfSigned(Arc<CryptoProvider>);

impl ServerCertVerifier for SelfSigned {
    fn verify_server_cert(
        &self,
        _: &CertificateDer<'_>,
        _: &[CertificateDer<'_>],
        _: &ServerName<'_>,
        _: &[u8],
        _: UnixTime,
    ) -> std::result::Result<ServerCertVerified, tokio_rustls::rustls::Error> {
        Ok(ServerCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> std::result::Result<HandshakeSignatureValid, tokio_rustls::rustls::Error> {
        crypto::verify_tls12_signature(
            message,
            cert,
            dss,
            &self.0.signature_verification_algorithms,
        )
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> std::result::Result<HandshakeSignatureValid, tokio_rustls::rustls::Error> {
        crypto::verify_tls13_signature(
            message,
            cert,
            dss,
            &self.0.signature_verification_algorithms,
        )
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        self.0.signature_verification_algorithms.supported_schemes()
    }
}

/// TLS that accepts any certificate. Only for what the user chose to trust:
/// a device on the local network, or a server marked as having an invalid
/// certificate.
pub(crate) fn lenient_tls() -> Result<ClientConfig> {
    let provider = Arc::new(crypto::aws_lc_rs::default_provider());
    Ok(ClientConfig::builder_with_provider(provider.clone())
        .with_safe_default_protocol_versions()
        .map_err(device_error)?
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(SelfSigned(provider)))
        .with_no_client_auth())
}

async fn connect(
    address: SocketAddr,
) -> Result<tokio_rustls::client::TlsStream<tokio::net::TcpStream>> {
    let config = lenient_tls()?;
    let timeout = |_| Error::new(ErrorKind::CastDevice, "the device did not answer");
    let connecting = async {
        let tcp = tokio::net::TcpStream::connect(address).await?;
        TlsConnector::from(Arc::new(config))
            .connect(ServerName::IpAddress(address.ip().into()), tcp)
            .await
    };
    tokio::time::timeout(Duration::from_secs(8), connecting)
        .await
        .map_err(timeout)?
        .map_err(device_error)
}

/// The address of the interface that reaches `device`. Sends nothing.
fn local_address(device: SocketAddr) -> Result<IpAddr> {
    let socket = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0)).map_err(device_error)?;
    socket.connect(device).map_err(device_error)?;
    Ok(socket.local_addr().map_err(device_error)?.ip())
}

impl Cast {
    pub fn new(report: impl Fn(&Status) + Send + Sync + 'static) -> Self {
        Self {
            devices: Mutex::default(),
            session: Mutex::default(),
            report: Arc::new(report),
        }
    }

    pub async fn discover(&self) -> Result<Vec<Device>> {
        let devices = tauri::async_runtime::spawn_blocking(search)
            .await
            .map_err(device_error)??;
        let mut known = self.devices.lock().expect("devices lock");
        for device in &devices {
            known.insert(device.id.clone(), device.clone());
        }
        Ok(devices)
    }

    fn device(&self, device_id: &str) -> Result<Device> {
        self.devices
            .lock()
            .expect("devices lock")
            .get(device_id)
            .cloned()
            .ok_or_else(|| Error::new(ErrorKind::NotFound, "device not found"))
    }

    /// The session on `device_id` running `receiver`, if it is still alive.
    /// Any other is ended first, so that its stop cannot hit the next one.
    async fn reusable(&self, device_id: &str, receiver: &str) -> Option<Session> {
        let previous = self.session.lock().expect("session lock").clone()?;
        if previous.device_id == device_id
            && previous.receiver == receiver
            && !previous.commands.is_closed()
        {
            return Some(previous);
        }
        if !previous.commands.is_closed() {
            let _ = previous.commands.send(Command::Stop).await;
            let _ = tokio::time::timeout(Duration::from_secs(3), previous.commands.closed()).await;
            // The device is still shutting the old app down: launching another
            // right away fails with LAUNCH_ERROR SYSTEM_ERROR.
            tokio::time::sleep(SWITCH_GRACE).await;
        }
        None
    }

    /// Opens the receiver on the device and leaves it waiting, with its idle
    /// screen. Does nothing if the device is already connected.
    pub async fn connect_idle(&self, device_id: &str, upstream: Upstream) -> Result<()> {
        let device = self.device(device_id)?;
        if self
            .reusable(device_id, session::receiver_for(true))
            .await
            .is_some()
        {
            return Ok(());
        }
        let target = relay::Target {
            upstream,
            // Nothing to give until something is played.
            item_id: String::new(),
            media_source_id: String::new(),
            cover: None,
            folder: None,
        };
        self.open(
            device,
            target,
            |_| session::Load::idle(),
            Box::pin(async {}),
        )
        .await
    }

    /// Starts playing. On the device already in use the video is replaced in
    /// place; another device ends the previous session.
    pub async fn play(
        &self,
        device_id: &str,
        upstream: Upstream,
        media: Media,
        release: Release,
    ) -> Result<()> {
        let device = self.device(device_id)?;
        let target = relay::Target {
            upstream,
            item_id: media.item_id.clone(),
            media_source_id: media.media_source_id.clone(),
            cover: media.music.as_ref().and_then(|m| m.cover.clone()),
            folder: media.folder.clone(),
        };

        let wanted = session::receiver_for(media.music.is_some());
        if let Some(session) = self.reusable(device_id, wanted).await {
            session.relay.retarget(target);
            let old = session
                .release
                .lock()
                .expect("release lock")
                .replace(release);
            if let Some(old) = old {
                tauri::async_runtime::spawn(old);
            }
            let load = load_for(&session.relay.base_url, media);
            return session
                .commands
                .send(Command::Load(Box::new(load)))
                .await
                .map_err(device_error);
        }
        self.open(device, target, |base| load_for(base, media), release)
            .await
    }

    /// A new session on the device. `load` is told the relay's address.
    async fn open(
        &self,
        device: Device,
        target: relay::Target,
        load: impl FnOnce(&str) -> session::Load,
        release: Release,
    ) -> Result<()> {
        let stream = connect(device.address).await?;
        let relay = Arc::new(relay::Relay::start(
            local_address(device.address)?,
            device.address.ip(),
            target,
        )?);
        let load = load(&relay.base_url);
        let (commands, receiver) = mpsc::channel(32);
        let release = Arc::new(Mutex::new(Some(release)));
        *self.session.lock().expect("session lock") = Some(Session {
            device_id: device.id,
            commands,
            receiver: load.receiver(),
            relay: relay.clone(),
            release: release.clone(),
        });

        let report = self.report.clone();
        let device_name = device.name;
        let publish = move |update: &session::Update| {
            let next = Status {
                load_id: update.load_id.clone(),
                state: update.state,
                device_name: device_name.clone(),
                current_time: update.current_time,
                duration: update.duration,
                volume: update.volume,
                muted: update.muted,
                detail: update.detail.clone(),
            };
            report(&next);
        };
        let relay = Arc::downgrade(&relay);
        tauri::async_runtime::spawn(async move {
            session::run(stream, session::Controller::new(load), receiver, publish).await;
            // The session entry holds the relay: dropping it closes the port.
            if let Some(relay) = relay.upgrade() {
                relay.close();
            }
            let release = release.lock().expect("release lock").take();
            if let Some(release) = release {
                release.await;
            }
        });
        Ok(())
    }

    /// Does nothing without a session.
    pub async fn command(&self, command: Command) {
        let commands = self
            .session
            .lock()
            .expect("session lock")
            .as_ref()
            .map(|s| s.commands.clone());
        if let Some(commands) = commands {
            let _ = commands.send(command).await;
        }
    }
}
