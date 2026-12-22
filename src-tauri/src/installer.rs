use crate::{
    config::{safe, write},
    platform,
    proxy::Proxy,
};
use anyhow::{anyhow, bail, ensure, Result};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use semver::Version;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256, Sha512};
use std::{
    fs::{self, File, OpenOptions},
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU8, Ordering::SeqCst},
        Arc, Mutex,
    },
    time::Instant,
};
use tauri::{AppHandle, Emitter, Manager};

use platform::{client_url as url, CLIENT_FEED as FEED, SETUP as EXE};

const MAX: u64 = 2 * 1024 * 1024 * 1024;
const IDLE: u8 = 0;
const RECEIVING: u8 = 1;
const PAUSE: u8 = 2;
const CANCEL: u8 = 3;
const VERIFYING: u8 = 4;
const META: &str = "release.json";
const PART: &str = "download.part";

/// 安装包来源。GitHub 为启动器发布附带的官方安装包镜像。
#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Source {
    Github,
    #[default]
    Official,
}

impl Source {
    /// 设置值。缺省优先使用 GitHub。
    pub fn parse(value: &Value) -> Self {
        if value == "official" {
            Self::Official
        } else {
            Self::Github
        }
    }
}

/// 待下载或已缓存的官方安装包。`sha512` 为 Base64，`sha256` 为十六进制，至少由来源提供一项。
/// 官方 macOS 清单不含磁盘映像的摘要，其完整性由签名校验确定。
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Release {
    pub version: String,
    size: u64,
    #[serde(default)]
    sha512: String,
    #[serde(default)]
    sha256: String,
    url: String,
    #[serde(default)]
    source: Source,
}

fn allowed(version: &str, current: &str) -> Result<()> {
    let v = Version::parse(version).map_err(|_| anyhow!("badRelease"))?;
    ensure!(
        current.is_empty() || v >= Version::parse(current)?,
        "olderVersion"
    );
    Ok(())
}

/// 官方安装包的文件名。镜像附件沿用此名称。
fn asset(version: &str) -> String {
    url(version).rsplit('/').next().unwrap().to_owned()
}

/// 镜像地址限定为本仓库 `v<版本>` 标签下的同名附件。
fn mirrored(link: &str, version: &str) -> bool {
    link.strip_prefix(crate::catalog::PROJECT)
        .and_then(|rest| rest.strip_prefix("/releases/download/v"))
        .and_then(|rest| rest.split_once('/'))
        .is_some_and(|(tag, name)| Version::parse(tag).is_ok() && name == asset(version))
}

fn hex(digest: &str) -> bool {
    digest.len() == 64 && digest.bytes().all(|c| c.is_ascii_hexdigit())
}

impl Release {
    fn validate(&self) -> Result<()> {
        allowed(&self.version, "")?;
        let digest = match self.source {
            Source::Official => {
                self.url == url(&self.version)
                    && self.sha256.is_empty()
                    && if self.sha512.is_empty() {
                        !platform::FEED_DIGEST
                    } else {
                        B64.decode(&self.sha512).is_ok_and(|data| data.len() == 64)
                    }
            }
            Source::Github => {
                mirrored(&self.url, &self.version) && self.sha512.is_empty() && hex(&self.sha256)
            }
        };
        ensure!(digest && self.size > 0 && self.size <= MAX, "badRelease");
        Ok(())
    }
    /// 官方清单。安装包不在清单内的平台只取版本号，大小另行查询。
    fn parse(data: &[u8]) -> Result<Self> {
        ensure!(data.len() <= 65536, "badRelease");
        let root: Value = serde_yaml::from_slice(data)?;
        let version = root["version"]
            .as_str()
            .ok_or_else(|| anyhow!("badRelease"))?;
        allowed(version, "")?;
        let full = url(version);
        let name = asset(version);
        let file = root["files"]
            .as_array()
            .and_then(|v| v.iter().find(|f| f["url"] == full || f["url"] == name));
        ensure!(file.is_some() || !platform::FEED_DIGEST, "badRelease");
        Ok(Self {
            version: version.into(),
            url: full,
            size: file.map_or(0, |f| f["size"].as_u64().unwrap_or(0)),
            sha512: file
                .map(|f| f["sha512"].as_str().unwrap_or_default().to_owned())
                .unwrap_or_default(),
            sha256: String::new(),
            source: Source::Official,
        })
    }
    fn official(proxy: &Proxy) -> Result<Self> {
        let response = proxy.client(18, false)?.get(FEED).send()?;
        ensure!(response.status() == 200, "badRelease");
        let mut body = Vec::new();
        response.take(65537).read_to_end(&mut body)?;
        let mut release = Self::parse(&body).map_err(|_| anyhow!("badRelease"))?;
        if release.size == 0 {
            let head = proxy.client(18, false)?.head(&release.url).send()?;
            ensure!(head.status() == 200, "badRelease");
            release.size = head
                .headers()
                .get(reqwest::header::CONTENT_LENGTH)
                .and_then(|v| v.to_str().ok())
                .and_then(|v| v.parse().ok())
                .unwrap_or(0);
        }
        release.validate().map_err(|_| anyhow!("badRelease"))?;
        Ok(release)
    }
    /// 发布列表中版本最高的镜像附件。附件须已上传，并带有 GitHub 计算的 SHA-256。
    fn mirror(list: &Value) -> Option<Self> {
        let suffix = asset("");
        let suffix = suffix.strip_prefix("deepseek-harness-")?;
        list.as_array()?
            .iter()
            .filter(|row| row["draft"] == false)
            .filter_map(|row| row["assets"].as_array())
            .flatten()
            .filter_map(|item| {
                let name = item["name"].as_str()?;
                let version = name
                    .strip_prefix("deepseek-harness-")?
                    .strip_suffix(suffix)?;
                let release = Self {
                    version: version.into(),
                    size: item["size"].as_u64()?,
                    sha512: String::new(),
                    sha256: item["digest"]
                        .as_str()?
                        .strip_prefix("sha256:")?
                        .to_ascii_lowercase(),
                    url: item["browser_download_url"].as_str()?.into(),
                    source: Source::Github,
                };
                (item["state"] == "uploaded" && release.validate().is_ok())
                    .then(|| Some((Version::parse(version).ok()?, release)))?
            })
            .max_by(|(a, _), (b, _)| a.cmp(b))
            .map(|(_, release)| release)
    }
    fn github(proxy: &Proxy) -> Result<Option<Self>> {
        let response = proxy
            .client(15, false)?
            .get(crate::updater::FEED)
            .send()?
            .error_for_status()?;
        Ok(Self::mirror(&response.json()?))
    }
    /// GitHub 无法访问、没有镜像或镜像低于已安装版本时，改用官方清单。
    pub fn fetch(proxy: &Proxy, source: Source, current: &str) -> Result<Self> {
        if source == Source::Github {
            if let Ok(Some(release)) = Self::github(proxy) {
                if allowed(&release.version, current).is_ok() {
                    return Ok(release);
                }
            }
        }
        Self::official(proxy)
    }
    fn request(&self, proxy: &Proxy) -> Result<reqwest::blocking::RequestBuilder> {
        Ok(match self.source {
            Source::Github => proxy.github(45)?.get(&self.url),
            Source::Official => proxy.client(45, false)?.get(&self.url),
        })
    }
}

pub fn verify(file: &Path, expected: Option<&Release>, current: &str) -> Result<Release> {
    let meta = file.symlink_metadata()?;
    let size = meta.len();
    ensure!(
        meta.is_file() && size > 0 && size <= MAX && expected.is_none_or(|r| r.size == size),
        "sizeMismatch"
    );
    let mut f = File::open(file)?;
    let mut hash = Sha512::new();
    let mut short = Sha256::new();
    let mut nsis = false;
    let mut buf = vec![0; 1024 * 1024];
    loop {
        let n = f.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hash.update(&buf[..n]);
        short.update(&buf[..n]);
        nsis |= !nsis && buf[..n].windows(12).any(|s| s == b"NullsoftInst");
    }
    let sha512 = B64.encode(hash.finalize());
    let sha256 = format!("{:x}", short.finalize());
    ensure!(
        expected.is_none_or(|r| (r.sha512.is_empty() || r.sha512 == sha512)
            && (r.sha256.is_empty() || r.sha256 == sha256)),
        "digestMismatch"
    );
    let version = platform::client_package(file, nsis)?;
    ensure!(
        expected.is_none_or(|r| r.version == version),
        "wrongInstaller"
    );
    allowed(&version, current)?;
    Ok(Release {
        url: url(&version),
        version,
        size,
        sha512,
        sha256: String::new(),
        source: Source::Official,
    })
}

fn offset(status: u16, range: &str, start: u64, total: u64) -> Result<u64> {
    match status {
        200 => Ok(0),
        206 if range == format!("bytes {start}-{}/{total}", total - 1) => Ok(start),
        206 => bail!("invalidRange"),
        _ => bail!("downloadFailed"),
    }
}

pub struct Installer {
    data: PathBuf,
    view: Mutex<Value>,
    task: AtomicU8,
}

impl Installer {
    pub fn new(data: &Path) -> Self {
        let this = Self {
            data: data.to_owned(),
            view: Mutex::new(json!({"phase":"idle"})),
            task: AtomicU8::new(IDLE),
        };
        *this.view.lock().unwrap() = this.cached();
        this
    }
    pub fn snapshot(&self) -> Value {
        self.view.lock().unwrap().clone()
    }
    pub fn active(&self) -> bool {
        self.task.load(SeqCst) != IDLE
    }
    pub fn root(&self) -> Result<PathBuf> {
        safe(&self.data, "desktop-installers")
    }
    fn path(&self, name: &str) -> Result<PathBuf> {
        safe(&self.root()?, name)
    }
    fn record(&self) -> Result<Release> {
        let item: Release = serde_json::from_slice(&fs::read(self.path(META)?)?)?;
        item.validate()?;
        Ok(item)
    }
    fn size(&self) -> u64 {
        self.path(PART)
            .ok()
            .and_then(|p| p.metadata().ok())
            .map_or(0, |m| m.len())
    }
    fn cached(&self) -> Value {
        if let Ok(r) = self.record() {
            let ready = self.path(EXE).is_ok_and(|p| p.is_file());
            if ready || self.size() > 0 {
                return json!({"version":r.version,"size":r.size,"source":r.source,"received":self.size(),"phase":if ready{"cached"}else{"paused"}});
            }
        }
        json!({"phase":"idle"})
    }
    fn clear(&self) -> Result<()> {
        for name in [PART, META, EXE] {
            let file = self.path(name)?;
            if file.exists() {
                fs::remove_file(file)?
            }
        }
        Ok(())
    }
    fn publish(&self, app: &AppHandle, value: Value) {
        *self.view.lock().unwrap() = value.clone();
        let _ = app.emit("setup-progress", &value);
        if let Some(window) = app.get_webview_window("main") {
            use tauri::window::{ProgressBarState, ProgressBarStatus};
            let status = if value["phase"] == "downloading" {
                ProgressBarStatus::Normal
            } else {
                ProgressBarStatus::None
            };
            let progress = 100 * value["received"].as_u64().unwrap_or_default()
                / value["size"].as_u64().unwrap_or(1).max(1);
            let _ = window.set_progress_bar(ProgressBarState {
                status: Some(status),
                progress: Some(progress.min(100)),
            });
        }
    }
    fn state(&self, app: &AppHandle, phase: &str, r: &Release) {
        self.publish(
            app,
            json!({"phase":phase,"version":r.version,"size":r.size,"source":r.source}),
        )
    }
    fn transfer(&self, proxy: &Proxy, item: &Release, report: impl Fn(u64, u64)) -> Result<()> {
        let mut start = self.size();
        if start == item.size {
            return Ok(());
        }
        if start > item.size {
            start = 0
        }
        report(start, 0);
        let mut req = item.request(proxy)?;
        if start > 0 {
            req = req.header("Range", format!("bytes={start}-"))
        }
        let mut response = req.send()?;
        start = offset(
            response.status().as_u16(),
            response
                .headers()
                .get("content-range")
                .and_then(|s| s.to_str().ok())
                .unwrap_or_default(),
            start,
            item.size,
        )?;
        ensure!(
            response
                .content_length()
                .is_none_or(|len| len == item.size - start),
            "sizeMismatch"
        );
        let mut file = OpenOptions::new()
            .write(true)
            .create(true)
            .append(start > 0)
            .truncate(start == 0)
            .open(self.path(PART)?)?;
        let mut received = start;
        let now = Instant::now();
        let mut last = now;
        let mut buf = [0u8; 65536];
        while self.task.load(SeqCst) == RECEIVING {
            let n = response.read(&mut buf)?;
            if n == 0 {
                break;
            }
            received += n as u64;
            ensure!(received <= item.size, "sizeMismatch");
            file.write_all(&buf[..n])?;
            if last.elapsed().as_millis() >= 200 || received == item.size {
                report(
                    received,
                    (received - start) * 1000 / (now.elapsed().as_millis() as u64).max(250),
                );
                last = Instant::now();
            }
        }
        ensure!(
            self.task.load(SeqCst) == RECEIVING && received == item.size,
            "downloadFailed"
        );
        Ok(())
    }
    fn receive(
        &self,
        app: &AppHandle,
        proxy: &Proxy,
        action: &str,
        current: &str,
        local: Option<PathBuf>,
        source: Source,
    ) -> Result<()> {
        fs::create_dir_all(self.root()?)?;
        let setup = self.path(EXE)?;
        if let Some(path) = local {
            self.publish(app, json!({"phase":"verifying"}));
            let meta = path.symlink_metadata()?;
            ensure!(meta.is_file() && meta.len() <= MAX, "wrongInstaller");
            let mut tmp = tempfile::Builder::new()
                .suffix(".part")
                .tempfile_in(self.root()?)?;
            std::io::copy(&mut File::open(path)?, tmp.as_file_mut())?;
            let release = verify(tmp.path(), None, current)?;
            self.clear()?;
            write(&self.path(META)?, &serde_json::to_vec(&release)?)?;
            tmp.persist(setup)?;
            self.state(app, "ready", &release);
            return Ok(());
        }
        let item = if action == "resume" {
            self.record()?
        } else {
            self.publish(app, json!({"phase":"checking"}));
            let r = Release::fetch(proxy, source, current)?;
            ensure!(self.task.load(SeqCst) == RECEIVING, "downloadFailed");
            allowed(&r.version, current)?;
            if action == "check" {
                self.state(app, "available", &r);
                return Ok(());
            }
            if !self.record().is_ok_and(|old| {
                old.url == r.url
                    && old.size == r.size
                    && old.sha512 == r.sha512
                    && old.sha256 == r.sha256
            }) {
                self.clear()?;
            }
            write(&self.path(META)?, &serde_json::to_vec(&r)?)?;
            r
        };
        allowed(&item.version, current)?;
        let cached = setup.exists();
        if !cached {
            self.transfer(proxy,&item,|n,speed|self.publish(app,json!({"phase":"downloading","version":item.version,"size":item.size,"source":item.source,"received":n,"speed":speed})))?;
        }
        ensure!(
            self.task
                .compare_exchange(RECEIVING, VERIFYING, SeqCst, SeqCst)
                .is_ok(),
            "downloadFailed"
        );
        self.state(app, "verifying", &item);
        let part = self.path(PART)?;
        verify(if cached { &setup } else { &part }, Some(&item), current)?;
        if !cached {
            fs::rename(part, setup)?
        }
        self.state(app, "ready", &item);
        Ok(())
    }
    pub fn begin(
        self: &Arc<Self>,
        app: AppHandle,
        proxy: Proxy,
        action: &str,
        current: String,
        local: Option<PathBuf>,
        source: Source,
    ) -> Result<()> {
        ensure!(
            matches!(action, "check" | "local" | "download" | "resume")
                && (action != "local" || local.is_some()),
            "badRelease"
        );
        if action == "resume" {
            let v = self.snapshot();
            ensure!(
                v["phase"] == "paused" || v["resumable"] == true,
                "badRelease"
            )
        }
        ensure!(
            self.task
                .compare_exchange(IDLE, RECEIVING, SeqCst, SeqCst)
                .is_ok(),
            "busy"
        );
        let this = self.clone();
        let action = action.to_string();
        std::thread::spawn(move || {
            let result = this.receive(&app, &proxy, &action, &current, local, source);
            if let Err(e) = result {
                let code = this.task.load(SeqCst);
                if code == CANCEL {
                    if this.snapshot()["phase"] == "downloading" {
                        let _ = this.clear();
                    }
                    this.publish(&app, this.cached());
                } else if code == PAUSE {
                    let mut v = this.snapshot();
                    v["phase"] = json!("paused");
                    v["received"] = json!(this.size());
                    this.publish(&app, v);
                } else {
                    let text = e.to_string();
                    let reason = match text.as_str() {
                        "badRelease" | "invalidRange" | "sizeMismatch" | "digestMismatch"
                        | "badSignature" | "wrongInstaller" | "verifyFailed" | "olderVersion" => {
                            text.as_str()
                        }
                        _ if e
                            .downcast_ref::<std::io::Error>()
                            .is_some_and(|err| err.raw_os_error() == Some(platform::DISK_FULL)) =>
                        {
                            "diskFull"
                        }
                        _ => "downloadFailed",
                    };
                    if action != "local"
                        && matches!(
                            reason,
                            "invalidRange"
                                | "sizeMismatch"
                                | "digestMismatch"
                                | "badSignature"
                                | "wrongInstaller"
                        )
                    {
                        let _ = this.clear();
                    }
                    this.publish(&app, json!({
                        "phase":"failed", "error":reason,
                        "verificationDetail": platform::verification_detail(&e),
                        "received":this.size(), "resumable":this.size()>0 && this.record().is_ok()
                    }));
                }
            }
            this.task.store(IDLE, SeqCst);
        });
        Ok(())
    }
    pub fn interrupt(&self, app: &AppHandle, pause: bool) -> Result<()> {
        let v = self.snapshot();
        if self.active() {
            ensure!(
                v["phase"] == "downloading" || (!pause && v["phase"] == "checking"),
                "busy"
            );
            ensure!(
                self.task
                    .compare_exchange(
                        RECEIVING,
                        if pause { PAUSE } else { CANCEL },
                        SeqCst,
                        SeqCst
                    )
                    .is_ok(),
                "busy"
            );
        } else {
            ensure!(!pause, "busy");
            if matches!(v["phase"].as_str(), Some("ready" | "paused" | "cached"))
                || v["resumable"] == true
            {
                self.clear()?
            }
            self.publish(app, self.cached())
        }
        Ok(())
    }
    pub fn install(
        &self,
        app: &AppHandle,
        current: &str,
        run: impl FnOnce(&Path, &str) -> Result<()>,
    ) -> Result<()> {
        ensure!(
            !self.active() && matches!(self.snapshot()["phase"].as_str(), Some("ready" | "cached")),
            "busy"
        );
        let item = self.record()?;
        let path = self.path(EXE)?;
        self.state(app, "verifying", &item);
        if let Err(e) = verify(&path, Some(&item), current) {
            let _ = self.clear();
            self.publish(
                app,
                json!({
                    "phase":"failed", "error":e.to_string(),
                    "verificationDetail":platform::verification_detail(&e)
                }),
            );
            return Err(e);
        }
        self.state(app, "installing", &item);
        let result = run(&path, &item.version);
        self.state(
            app,
            if result.is_ok() { "finished" } else { "ready" },
            &item,
        );
        result
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn official(version: &str) -> Release {
        Release {
            version: version.into(),
            size: 14,
            sha512: B64.encode([0; 64]),
            sha256: String::new(),
            url: url(version),
            source: Source::Official,
        }
    }

    #[test]
    fn releases_and_ranges() {
        let name = asset("0.3.0-rc.2");
        let mut doc = json!({"version":"0.3.0-rc.2","files":[{"url":name,"size":37,"sha512":B64.encode([0;64])}]});
        let parsed = Release::parse(&serde_json::to_vec(&doc).unwrap()).unwrap();
        assert!(parsed.validate().is_ok());
        doc["files"][0]["url"] = json!("https://example.invalid/download");
        // 清单未列出安装包：有摘要的平台拒绝，其余平台只取版本号，大小待查询。
        match Release::parse(&serde_json::to_vec(&doc).unwrap()) {
            Ok(item) => {
                assert!(!platform::FEED_DIGEST);
                assert!(item.size == 0 && item.sha512.is_empty() && item.validate().is_err());
            }
            Err(_) => assert!(platform::FEED_DIGEST),
        }
        assert!(allowed("0.2.0", "0.3.0-rc.2").is_err());
        assert_eq!(offset(206, "bytes 5-99/100", 5, 100).unwrap(), 5);
        assert_eq!(offset(200, "", 5, 100).unwrap(), 0);
        assert!(offset(206, "bytes 6-99/100", 5, 100).is_err());
    }

    #[test]
    fn cached_records() {
        let old = json!({"version":"0.3.0-rc.2","size":14,"sha512":B64.encode([0;64]),"url":url("0.3.0-rc.2")});
        let item: Release = serde_json::from_value(old).unwrap();
        assert_eq!(item.source, Source::Official);
        assert!(item.validate().is_ok());
        assert_eq!(Source::parse(&Value::Null), Source::Github);
        assert_eq!(Source::parse(&json!("official")), Source::Official);
    }

    fn row(tag: &str, version: &str, change: impl FnOnce(&mut Value)) -> Value {
        let name = asset(version);
        let mut item = json!({
            "name":name,"state":"uploaded","size":300,"digest":format!("sha256:{}", "AB".repeat(32)),
            "browser_download_url":format!("{}/releases/download/{tag}/{name}", crate::catalog::PROJECT)
        });
        change(&mut item);
        json!({"tag_name":tag,"draft":false,"assets":[{"name":"DSH-Launcher-Setup-0.6.0-win-x64.exe"},item]})
    }

    #[test]
    fn mirror_assets() {
        let keep = |_: &mut Value| ();
        let list = json!([
            row("v0.6.2", "0.3.0-rc.3", keep),
            row("v0.6.1", "0.3.0-rc.4", keep),
            row("v0.6.0", "0.3.0-rc.10", |item| item["state"] =
                json!("starter")),
        ]);
        let found = Release::mirror(&list).unwrap();
        assert_eq!(found.version, "0.3.0-rc.4");
        assert_eq!(found.source, Source::Github);
        assert_eq!(found.sha256, "ab".repeat(32));
        assert!(found
            .url
            .ends_with(&format!("/v0.6.1/{}", asset("0.3.0-rc.4"))));
        let mut draft = row("v0.7.0", "0.3.1", keep);
        draft["draft"] = json!(true);
        assert!(Release::mirror(&json!([draft])).is_none());
        for change in [
            (|item: &mut Value| item["digest"] = Value::Null) as fn(&mut Value),
            |item| item["digest"] = json!("sha256:1234"),
            |item| item["size"] = json!(0),
            |item| item["browser_download_url"] = json!("https://example.org/setup"),
            |item| item["name"] = json!("deepseek-harness-latest.zip"),
        ] {
            assert!(Release::mirror(&json!([row("v0.6.1", "0.3.0-rc.4", change)])).is_none());
        }
        assert!(Release::mirror(&json!({"message":"rate limited"})).is_none());
        assert!(!mirrored(&url("0.3.0-rc.4"), "0.3.0-rc.4"));
    }

    #[test]
    fn altered_cache() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("stub.exe");
        fs::write(&file, b"MZNullsoftInst").unwrap();
        let item = official("1.0.0");
        assert_eq!(
            verify(&file, Some(&item), "").unwrap_err().to_string(),
            "digestMismatch"
        );
        let mirror = Release {
            sha512: String::new(),
            sha256: "0".repeat(64),
            url: format!(
                "{}/releases/download/v9.9.9/{}",
                crate::catalog::PROJECT,
                asset("1.0.0")
            ),
            source: Source::Github,
            ..item
        };
        assert!(mirror.validate().is_ok());
        assert_eq!(
            verify(&file, Some(&mirror), "").unwrap_err().to_string(),
            "digestMismatch"
        );
    }
}

#[test]
#[ignore = "requires the signed Desktop installer and the official feed"]
fn signed_resume() {
    let file = PathBuf::from(std::env::var_os("DSH_INSTALLER_FIXTURE").unwrap());
    let proxy = Proxy::start(json!({"mode":"none"})).unwrap();
    let item = Release::official(&proxy).unwrap();
    assert_eq!(file.metadata().unwrap().len(), item.size);
    let home = tempfile::tempdir().unwrap();
    let cache = Installer::new(home.path());
    write(
        &cache.path(META).unwrap(),
        &serde_json::to_vec(&item).unwrap(),
    )
    .unwrap();
    let offset = item.size - 256 * 1024;
    let part = cache.path(PART).unwrap();
    std::io::copy(
        &mut File::open(file).unwrap().take(offset),
        &mut File::create(&part).unwrap(),
    )
    .unwrap();
    let job = Installer::new(home.path());
    assert_eq!(job.snapshot()["phase"], "paused");
    assert_eq!(job.size(), offset);
    job.task.store(RECEIVING, SeqCst);
    job.transfer(&proxy, &item, |_, _| {}).unwrap();
    let ready = job.path(EXE).unwrap();
    fs::rename(part, &ready).unwrap();
    assert_eq!(
        verify(&ready, Some(&item), "").unwrap().version,
        item.version
    );
}
