//! Google Cast: finds devices on the local network and plays a video on one.

mod protocol;
mod relay;
mod session;

use std::{
    collections::HashMap,
    net::{IpAddr, Ipv4Addr, SocketAddr, UdpSocket},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use mdns_sd::{ServiceDaemon, ServiceEvent};
use serde::Serialize;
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

#[derive(Debug, Clone, Serialize)]
pub struct Device {
    pub id: String,
    pub name: String,
    pub model: String,
    #[serde(skip)]
    address: SocketAddr,
}

/// What to play, as decided by the interface.
pub struct Media {
    pub item_id: String,
    pub media_source_id: String,
    /// Server path of the file or playlist.
    pub path: String,
    pub content_type: &'static str,
    pub title: String,
    pub start_seconds: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub state: State,
    pub device_name: String,
    pub item_id: String,
    pub title: String,
    pub current_time: f64,
    pub detail: Option<String>,
}

type Report = Arc<dyn Fn(&Status) + Send + Sync>;

pub struct Cast {
    /// Found by the last searches: the interface refers to them by id only.
    devices: Mutex<HashMap<String, Device>>,
    session: Mutex<Option<mpsc::Sender<Command>>>,
    status: Arc<Mutex<Option<Status>>>,
    report: Report,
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

async fn connect(
    address: SocketAddr,
) -> Result<tokio_rustls::client::TlsStream<tokio::net::TcpStream>> {
    let provider = Arc::new(crypto::aws_lc_rs::default_provider());
    let config = ClientConfig::builder_with_provider(provider.clone())
        .with_safe_default_protocol_versions()
        .map_err(device_error)?
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(SelfSigned(provider)))
        .with_no_client_auth();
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
            status: Arc::default(),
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

    pub fn status(&self) -> Option<Status> {
        self.status.lock().expect("status lock").clone()
    }

    /// Starts playing, replacing any previous session. `finished` runs once the
    /// session is over.
    pub async fn play(
        &self,
        device_id: &str,
        upstream: Upstream,
        media: Media,
        finished: impl Future<Output = ()> + Send + 'static,
    ) -> Result<()> {
        let device = self
            .devices
            .lock()
            .expect("devices lock")
            .get(device_id)
            .cloned()
            .ok_or_else(|| Error::new(ErrorKind::NotFound, "device not found"))?;
        let previous = self.session.lock().expect("session lock").take();
        if let Some(previous) = previous {
            let _ = previous.send(Command::Stop).await;
            // Wait, so that its stop cannot hit the session about to start.
            let _ = tokio::time::timeout(Duration::from_secs(3), previous.closed()).await;
        }

        let stream = connect(device.address).await?;
        let relay = relay::Relay::start(
            local_address(device.address)?,
            device.address.ip(),
            upstream,
            media.item_id.clone(),
            media.media_source_id,
        )?;
        let load = session::Load {
            url: format!("{}{}", relay.base_url, media.path),
            content_type: media.content_type.into(),
            title: media.title.clone(),
            start_seconds: media.start_seconds,
        };
        let (commands, receiver) = mpsc::channel(8);
        *self.session.lock().expect("session lock") = Some(commands.clone());

        let status = self.status.clone();
        let report = self.report.clone();
        let base = Status {
            state: State::Connecting,
            device_name: device.name,
            item_id: media.item_id,
            title: media.title,
            current_time: media.start_seconds,
            detail: None,
        };
        let publish = move |update: &session::Update| {
            let next = Status {
                state: update.state,
                current_time: update.current_time,
                detail: update.detail.clone(),
                ..base.clone()
            };
            *status.lock().expect("status lock") = Some(next.clone());
            report(&next);
        };
        tauri::async_runtime::spawn(async move {
            session::run(stream, session::Controller::new(load), receiver, publish).await;
            // Closes the port on the local network.
            drop(relay);
            drop(commands);
            finished.await;
        });
        Ok(())
    }

    /// Does nothing without a session.
    pub async fn command(&self, command: Command) {
        let session = self.session.lock().expect("session lock").clone();
        if let Some(session) = session {
            let _ = session.send(command).await;
        }
    }
}
