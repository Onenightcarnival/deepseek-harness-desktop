use crate::platform;
use aes_gcm::{aead::Aead, Aes256Gcm, KeyInit, Nonce};
use anyhow::{anyhow, ensure, Result};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Value};
#[cfg(not(feature = "smoke"))]
use std::env;
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
};

pub fn write(path: &Path, data: &[u8]) -> Result<()> {
    let dir = path.parent().ok_or_else(|| anyhow!("unsafePath"))?;
    fs::create_dir_all(dir)?;
    let mut out = tempfile::NamedTempFile::new_in(dir)?;
    out.write_all(data)?;
    out.as_file().sync_data()?;
    out.persist(path)?;
    Ok(())
}

pub fn safe(root: &Path, rel: &str) -> Result<PathBuf> {
    let mut path = root.to_path_buf();
    for part in rel.split(['/', '\\']) {
        ensure!(
            !part.is_empty() && !part.ends_with(['.', ' ']) && !part.contains(':'),
            "unsafePath"
        );
        path.push(part);
        match path.symlink_metadata() {
            Ok(meta) => ensure!(!meta.is_symlink(), "unsafePath"),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => (),
            Err(e) => return Err(e.into()),
        }
    }
    Ok(path)
}

pub fn general(raw: &Value) -> Value {
    let tray = raw["trayIcon"] != false;
    let choice = |key: &str, options: &[&str]| {
        let v = raw[key].as_str().unwrap_or_default();
        if options.contains(&v) {
            v.to_owned()
        } else {
            "system".to_owned()
        }
    };
    json!({
        "language":choice("language",&["zh","en"]),
        "theme":choice("theme",&["dark","light"]),
        "experimentalAppearance":raw["experimentalAppearance"]==true,
        "skipWelcome":raw["skipWelcome"]!=false,
        "trayIcon":tray, "openAtLogin":raw["openAtLogin"]==true,"keepAwake":raw["keepAwake"]==true,
        "startMinimized":tray && raw["startMinimized"]==true,
        "minimizeToTray":tray && raw["minimizeToTray"]==true,
        "closeToTray":tray && raw["closeToTray"]==true
    })
}
pub fn zh(g: &Value) -> bool {
    g["language"] == "zh"
        || (g["language"] == "system"
            && sys_locale::get_locale()
                .unwrap_or_default()
                .starts_with("zh"))
}

#[derive(Clone)]
pub struct Paths {
    pub home: PathBuf,
    pub data: PathBuf,
    pub legacy: PathBuf,
}

impl Paths {
    #[cfg(not(feature = "smoke"))]
    pub fn new() -> Result<Self> {
        let (user, base) = platform::user_dirs()?;
        let raw = env::var("DSH_HOME").unwrap_or_default();
        let home = match raw.trim() {
            "" => user.join(".dsh"),
            "~" => user,
            s if s.starts_with("~/") || s.starts_with("~\\") => user.join(&s[2..]),
            s => std::path::absolute(s)?,
        };
        Ok(Self {
            home,
            data: base.join("DSH Launcher"),
            legacy: base.join("DeepSeek Harness"),
        })
    }
    pub fn detected(&self) -> bool {
        [
            "general.json",
            "proxy.json",
            "managed-presets.json",
            "desktop-plugins-patch.yml",
            "disabled-skills",
        ]
        .iter()
        .any(|n| self.legacy.join(n).exists())
            || ["package.json", "cordis.patch.yml", "dsh-toolkit.json"]
                .iter()
                .any(|n| self.home.join("profiles/web").join(n).exists())
    }
    pub fn load(&self) -> Result<Value> {
        fs::create_dir_all(&self.data)?;
        let file = safe(&self.data, "launcher.json")?;
        let mut config = if file.exists() {
            serde_json::from_slice(&fs::read(file)?)?
        } else {
            json!({})
        };
        ensure!(config.is_object(), "settingsLocked");
        config["general"] = general(&config["general"]);
        config["general"]["openAtLogin"] = json!(platform::login());
        Ok(config)
    }
    pub fn save(&self, settings: &Value) -> Result<()> {
        write(
            &safe(&self.data, "launcher.json")?,
            &serde_json::to_vec_pretty(settings)?,
        )
    }

    /// 旧版 Electron 使用同一应用目录的 Windows 用户密钥。新记录直接使用平台加密。
    pub fn unseal(&self, data: &str) -> Result<Vec<u8>> {
        let bytes = B64.decode(data)?;
        if !bytes.starts_with(b"v10") {
            return platform::protect(&bytes, false);
        }
        ensure!(bytes.len() >= 31, "invalidBackup");
        let local: Value = serde_json::from_slice(&fs::read(safe(&self.data, "Local State")?)?)?;
        let wrapped = B64.decode(
            local["os_crypt"]["encrypted_key"]
                .as_str()
                .unwrap_or_default(),
        )?;
        let key = platform::protect(
            wrapped
                .strip_prefix(b"DPAPI")
                .ok_or_else(|| anyhow!("invalidBackup"))?,
            false,
        )?;
        let cipher = Aes256Gcm::new_from_slice(&key).map_err(|_| anyhow!("invalidBackup"))?;
        cipher
            .decrypt(Nonce::from_slice(&bytes[3..15]), &bytes[15..])
            .map_err(|_| anyhow!("invalidBackup"))
    }
    pub fn proxy(&self, raw: &Value) -> Result<Value> {
        if raw.is_null() {
            return Ok(json!({"mode":"none"}));
        }
        let mut value = raw.clone();
        if let Some(secret) = raw["secret"].as_str() {
            value["password"] = json!(String::from_utf8(self.unseal(secret)?)?);
        }
        crate::proxy::normalize(&value)
    }
}

pub fn seal(data: &str) -> Result<String> {
    Ok(B64.encode(platform::protect(data.as_bytes(), true)?))
}
pub fn encoded(value: &Value) -> Result<Value> {
    let mut raw = crate::proxy::normalize(value)?;
    if let Some(password) = raw.as_object_mut().unwrap().remove("password") {
        if let Some(text) = password.as_str().filter(|s| !s.is_empty()) {
            raw["secret"] = json!(seal(text)?);
        }
    }
    Ok(raw)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn experimental_appearance_requires_explicit_opt_in() {
        for raw in [
            json!({}),
            json!({"theme":"dark"}),
            json!({"experimentalAppearance":"true"}),
        ] {
            assert_eq!(general(&raw)["experimentalAppearance"], false);
        }
        let enabled = general(&json!({"theme":"dark","experimentalAppearance":true}));
        assert_eq!(general(&enabled)["experimentalAppearance"], true);
        assert_eq!(enabled["theme"], "dark");
    }

    #[test]
    fn welcome_preference() {
        assert_eq!(general(&json!({}))["skipWelcome"], true);
        assert_eq!(general(&json!({"skipWelcome":false}))["skipWelcome"], false);
    }

    #[test]
    fn tray_dependencies() {
        let result = general(
            &json!({"trayIcon":false,"startMinimized":true,"minimizeToTray":true,"closeToTray":true}),
        );
        for k in [
            "trayIcon",
            "startMinimized",
            "minimizeToTray",
            "closeToTray",
        ] {
            assert_eq!(result[k], false)
        }
    }
    #[test]
    fn protected_data() {
        let dir = tempfile::tempdir().unwrap();
        let paths = Paths {
            data: dir.path().into(),
            legacy: dir.path().into(),
            home: dir.path().into(),
        };
        let value = json!({"mode":"manual","host":"localhost","port":8765,"login":"test","password":"fixture-secret"});
        let raw = encoded(&value).unwrap();
        assert!(!raw.to_string().contains("fixture-secret"));
        assert_eq!(paths.proxy(&raw).unwrap()["password"], "fixture-secret");
        assert!(safe(dir.path(), "a/../b").is_err());
    }
}

#[test]
#[ignore = "requires an isolated beta.11 UI test fixture"]
fn electron_fixture() {
    let data = PathBuf::from(std::env::var_os("DSH_ELECTRON_FIXTURE").unwrap());
    assert!(data
        .file_name()
        .unwrap()
        .to_string_lossy()
        .starts_with("launcher-test-"));
    let paths = Paths {
        home: data.join("home"),
        legacy: data.join("legacy"),
        data,
    };
    let settings = paths.load().unwrap();
    let old = paths.proxy(&settings["proxy"]).unwrap();
    assert!(old["password"] == "fixture-pass");
    let folder = fs::read_dir(paths.data.join("migrations"))
        .unwrap()
        .next()
        .unwrap()
        .unwrap()
        .path();
    let backup = fs::read_dir(folder)
        .unwrap()
        .next()
        .unwrap()
        .unwrap()
        .path();
    let bytes = paths
        .unseal(&B64.encode(fs::read(backup).unwrap()))
        .unwrap();
    let journal: Value = serde_json::from_slice(&bytes).unwrap();
    assert!(journal["files"].is_array() && journal["id"].is_string());
}
