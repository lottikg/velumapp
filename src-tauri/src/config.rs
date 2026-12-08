//! Non-secret settings, persisted as JSON. Tokens never go in this file.

use std::{fs, path::PathBuf, sync::Mutex};

use serde::{Deserialize, Serialize};

use crate::error::{Error, ErrorKind, Result};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct User {
    pub id: String,
    pub name: String,
    /// Jellyfin device id this user's token was issued to.
    pub device_id: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Server {
    pub id: String,
    pub name: String,
    pub url: String,
    #[serde(default)]
    pub allow_invalid_certs: bool,
    #[serde(default)]
    pub users: Vec<User>,
    #[serde(default)]
    pub active_user_id: Option<String>,
}

impl Server {
    pub fn user(&self, user_id: &str) -> Result<&User> {
        self.users
            .iter()
            .find(|u| u.id == user_id)
            .ok_or_else(|| Error::new(ErrorKind::NotFound, "unknown user"))
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Config {
    /// Random id of this installation, base of every device id.
    #[serde(default)]
    pub install_id: String,
    #[serde(default)]
    pub servers: Vec<Server>,
    #[serde(default)]
    pub active_server_id: Option<String>,
}

impl Config {
    pub fn server(&self, id: &str) -> Result<&Server> {
        self.servers
            .iter()
            .find(|s| s.id == id)
            .ok_or_else(|| Error::new(ErrorKind::NotFound, "unknown server"))
    }

    pub fn server_mut(&mut self, id: &str) -> Result<&mut Server> {
        self.servers
            .iter_mut()
            .find(|s| s.id == id)
            .ok_or_else(|| Error::new(ErrorKind::NotFound, "unknown server"))
    }
}

pub struct ConfigStore {
    path: PathBuf,
    config: Mutex<Config>,
}

fn storage(e: impl std::fmt::Display) -> Error {
    Error::new(ErrorKind::Storage, e.to_string())
}

impl ConfigStore {
    pub fn load(path: PathBuf) -> std::io::Result<Self> {
        let mut config: Config = match fs::read(&path) {
            Ok(bytes) => match serde_json::from_slice(&bytes) {
                Ok(config) => config,
                Err(_) => {
                    // Keep the unreadable file around instead of overwriting it.
                    fs::rename(&path, path.with_extension("json.corrupt"))?;
                    Config::default()
                }
            },
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Config::default(),
            Err(e) => return Err(e),
        };
        if config.install_id.is_empty() {
            config.install_id = uuid::Uuid::new_v4().simple().to_string();
        }
        Ok(Self {
            path,
            config: Mutex::new(config),
        })
    }

    pub fn snapshot(&self) -> Config {
        self.config.lock().expect("config lock").clone()
    }

    /// Applies a change and writes it to disk. Memory is only updated if both
    /// the change and the write succeed.
    pub fn update<T>(&self, change: impl FnOnce(&mut Config) -> Result<T>) -> Result<T> {
        let mut guard = self.config.lock().expect("config lock");
        let mut next = guard.clone();
        let out = change(&mut next)?;
        if let Some(dir) = self.path.parent() {
            fs::create_dir_all(dir).map_err(storage)?;
        }
        let tmp = self.path.with_extension("json.tmp");
        fs::write(&tmp, serde_json::to_vec_pretty(&next).map_err(storage)?).map_err(storage)?;
        fs::rename(&tmp, &self.path).map_err(storage)?;
        *guard = next;
        Ok(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_path() -> PathBuf {
        std::env::temp_dir()
            .join(format!("velum-test-{}", uuid::Uuid::new_v4()))
            .join("config.json")
    }

    #[test]
    fn persists_between_loads_and_keeps_install_id() {
        let path = temp_path();
        let store = ConfigStore::load(path.clone()).unwrap();
        store
            .update(|c| {
                c.active_server_id = Some("a".into());
                Ok(())
            })
            .unwrap();
        let again = ConfigStore::load(path.clone()).unwrap().snapshot();
        assert_eq!(again.active_server_id.as_deref(), Some("a"));
        assert_eq!(again.install_id, store.snapshot().install_id);
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn corrupt_file_is_preserved() {
        let path = temp_path();
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, b"not json").unwrap();
        let store = ConfigStore::load(path.clone()).unwrap();
        assert!(store.snapshot().servers.is_empty());
        assert_eq!(
            fs::read(path.with_extension("json.corrupt")).unwrap(),
            b"not json"
        );
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }
}
