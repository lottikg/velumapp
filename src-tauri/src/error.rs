use serde::{Deserialize, Serialize};

/// Machine-readable error category. The frontend translates it, so no
/// user-facing text is produced on the Rust side.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ErrorKind {
    InvalidUrl,
    Network,
    Timeout,
    Tls,
    NotJellyfin,
    UnsupportedVersion,
    InvalidCredentials,
    Unauthorized,
    Http,
    NotFound,
    DuplicateServer,
    Keyring,
    Storage,
    /// The server does not let this user download.
    Forbidden,
    /// The server answered with something the app cannot save.
    Unsupported,
    /// Could not reach or talk to a cast device.
    CastDevice,
    /// Could not check for or install an update.
    Update,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Error {
    pub kind: ErrorKind,
    /// Technical detail, shown as secondary information.
    pub message: String,
}

pub type Result<T> = std::result::Result<T, Error>;

impl Error {
    pub fn new(kind: ErrorKind, message: impl Into<String>) -> Self {
        Self {
            kind,
            message: message.into(),
        }
    }
}

impl From<keyring::Error> for Error {
    fn from(e: keyring::Error) -> Self {
        Self::new(ErrorKind::Keyring, e.to_string())
    }
}

impl From<std::io::Error> for Error {
    fn from(e: std::io::Error) -> Self {
        Self::new(ErrorKind::Storage, e.to_string())
    }
}

impl From<reqwest::Error> for Error {
    fn from(e: reqwest::Error) -> Self {
        // Walk the source chain: reqwest hides the TLS reason in it.
        let mut message = e.to_string();
        let mut source = std::error::Error::source(&e);
        while let Some(s) = source {
            message = format!("{message}: {s}");
            source = s.source();
        }
        let lower = message.to_lowercase();
        let kind = if e.is_timeout() {
            ErrorKind::Timeout
        } else if lower.contains("certificate") {
            ErrorKind::Tls
        } else {
            ErrorKind::Network
        };
        Self::new(kind, message)
    }
}
