use crate::{catalog::PROJECT, config::safe, platform, proxy::Proxy};
use anyhow::{anyhow, bail, ensure, Result};
use reqwest::{blocking::Response, redirect::Policy};
use semver::Version;
use serde::Serialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File, OpenOptions},
    io::{Read, Write},
    os::windows::fs::OpenOptionsExt,
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter};

const FEED: &str =
    "https://api.github.com/repos/Onenightcarnival/deepseek-harness-desktop/releases?per_page=100";
const LIMIT: u64 = 64 * 1024 * 1024;
const INVALID: &str = "launcherInvalid";

#[derive(Clone, Debug)]
struct Release {
    version: Version,
    size: u64,
    sha256: String,
}

fn filename(version: &Version) -> String {
    format!("DSH-Launcher-Setup-{version}-win-x64.exe")
}

fn url(version: &Version) -> String {
    format!(
        "{PROJECT}/releases/download/v{version}/{}",
        filename(version)
    )
}

fn cache(data: &Path, version: &Version) -> Result<PathBuf> {
    safe(data, &format!("launcher-updates/{}", filename(version)))
}

/// 按版本与文件名筛选。最新包缺少可信元数据时停止，不回退到较低版本。
fn latest(list: &Value, current: &Version) -> Result<Option<Release>> {
    let releases = list.as_array().ok_or_else(|| anyhow!("updateError"))?;
    let found = releases
        .iter()
        .filter_map(|row| {
            if row["draft"] != false {
                return None;
            }
            let version = Version::parse(row["tag_name"].as_str()?.strip_prefix('v')?).ok()?;
            let expected = filename(&version);
            let asset = row["assets"]
                .as_array()?
                .iter()
                .find(|a| a["name"] == expected)?;
            Some((version, asset))
        })
        .max_by(|(a, _), (b, _)| a.cmp_precedence(b));
    let Some((version, asset)) = found else {
        return Ok(None);
    };
    if !version.cmp_precedence(current).is_gt() {
        return Ok(None);
    }
    let size = asset["size"].as_u64().unwrap_or_default();
    let digest = asset["digest"]
        .as_str()
        .and_then(|s| s.strip_prefix("sha256:"))
        .unwrap_or_default();
    ensure!(
        asset["state"] == "uploaded"
            && asset["browser_download_url"] == url(&version)
            && (1..=LIMIT).contains(&size)
            && digest.len() == 64
            && digest.bytes().all(|c| c.is_ascii_hexdigit()),
        INVALID
    );
    Ok(Some(Release {
        version,
        size,
        sha256: digest.to_ascii_lowercase(),
    }))
}

fn fetch(proxy: &Proxy, current: &Version) -> Result<Option<Release>> {
    let response = proxy
        .client(15, false)?
        .get(FEED)
        .send()?
        .error_for_status()?;
    ensure!(response.status() == 200, "updateError");
    latest(&response.json()?, current)
}

fn request(proxy: &Proxy, item: &Release) -> Result<Response> {
    let redirects = Policy::custom(|attempt| {
        let dest = attempt.url();
        if attempt.previous().len() < 5
            && dest.scheme() == "https"
            && dest.port().is_none()
            && matches!(
                dest.host_str(),
                Some(
                    "github.com"
                        | "release-assets.githubusercontent.com"
                        | "objects.githubusercontent.com"
                )
            )
        {
            attempt.follow()
        } else {
            attempt.stop()
        }
    });
    let response = proxy
        .client_builder(45)?
        .https_only(true)
        .redirect(redirects)
        .build()?
        .get(url(&item.version))
        .send()?;
    ensure!(response.status() == 200, "launcherDownloadFailed");
    ensure!(
        response.content_length().is_none_or(|len| len == item.size),
        INVALID
    );
    Ok(response)
}

fn transfer(
    mut input: impl Read,
    dir: &Path,
    item: &Release,
    mut progress: impl FnMut(u64) -> Result<()>,
) -> Result<tempfile::NamedTempFile> {
    fs::create_dir_all(dir)?;
    let mut file = tempfile::Builder::new().suffix(".part").tempfile_in(dir)?;
    let mut received = 0;
    let mut hash = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = input.read(&mut buf)?;
        if n == 0 {
            break;
        }
        received += n as u64;
        ensure!(received <= item.size, INVALID);
        hash.update(&buf[..n]);
        file.write_all(&buf[..n])?;
        progress(received)?;
    }
    ensure!(
        received == item.size && format!("{:x}", hash.finalize()) == item.sha256,
        INVALID
    );
    file.as_file().sync_data()?;
    Ok(file)
}

/// 安装前重新计算摘要，文件句柄保持只读共享直至安装器进程创建。
fn verified(file: &Path, item: &Release) -> Result<File> {
    ensure!(file.symlink_metadata()?.is_file(), INVALID);
    let mut input = OpenOptions::new().read(true).share_mode(1).open(file)?;
    ensure!(
        input.metadata()?.len() == item.size && item.size <= LIMIT,
        INVALID
    );
    let mut hash = Sha256::new();
    let mut nsis = false;
    let mut first = true;
    let mut buf = [0u8; 65536];
    loop {
        let n = input.read(&mut buf)?;
        if n == 0 {
            break;
        }
        if first {
            ensure!(buf[..n].starts_with(b"MZ"), INVALID);
            first = false;
        }
        nsis |= buf[..n].windows(12).any(|s| s == b"NullsoftInst");
        hash.update(&buf[..n]);
    }
    ensure!(
        nsis && format!("{:x}", hash.finalize()) == item.sha256,
        INVALID
    );
    let info = platform::signature(file)?;
    ensure!(
        info["product"] == "DSH Launcher"
            && info["version"] == item.version.to_string()
            && (info["valid"] == true || info["status"] == "NotSigned"),
        INVALID
    );
    Ok(input)
}

#[derive(Debug, Default, Clone, Copy, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
enum Phase {
    #[default]
    Idle,
    Checking,
    Current,
    Available,
    Downloading,
    Canceling,
    Verifying,
    Ready,
    Deferred,
    Installing,
    Failed,
}

#[derive(Default)]
struct State {
    phase: Phase,
    release: Option<Release>,
    received: u64,
    error: Option<&'static str>,
}

pub struct Updater {
    data: PathBuf,
    current: Version,
    installed: bool,
    state: Mutex<State>,
}

impl Updater {
    pub fn new(data: &Path) -> Self {
        let current = Version::parse(env!("CARGO_PKG_VERSION")).unwrap();
        let installed = cfg!(feature = "smoke") || platform::installed_launcher();
        if installed {
            if let Ok(path) = cache(data, &current) {
                if path.is_file() {
                    let _ = fs::remove_file(path);
                }
            }
        }
        Self {
            data: data.into(),
            current,
            installed,
            state: Mutex::new(State::default()),
        }
    }
    pub fn active(&self) -> bool {
        matches!(
            self.state.lock().unwrap().phase,
            Phase::Downloading | Phase::Canceling | Phase::Verifying | Phase::Installing
        )
    }
    pub fn deferred(&self) -> bool {
        self.state.lock().unwrap().phase == Phase::Deferred
    }
    pub fn snapshot(&self) -> Value {
        let state = self.state.lock().unwrap();
        json!({"phase":state.phase,"latest":state.release.as_ref().map(|r|r.version.to_string()),
            "size":state.release.as_ref().map(|r|r.size),"received":state.received,"installed":self.installed,"error":state.error})
    }
    fn publish(&self, app: &AppHandle) {
        let _ = app.emit("launcher-update", self.snapshot());
    }
    fn transition(&self, app: &AppHandle, phase: Phase, error: Option<&'static str>) {
        {
            let mut s = self.state.lock().unwrap();
            s.phase = phase;
            s.error = error;
        }
        self.publish(app);
    }
    pub fn check(&self, app: &AppHandle, proxy: &Proxy) -> Result<()> {
        {
            let mut s = self.state.lock().unwrap();
            ensure!(
                matches!(
                    s.phase,
                    Phase::Idle | Phase::Current | Phase::Available | Phase::Failed
                ),
                "busy"
            );
            *s = State {
                phase: Phase::Checking,
                ..State::default()
            };
        }
        self.publish(app);
        let result = if cfg!(feature = "smoke") {
            let v = Version::new(
                self.current.major,
                self.current.minor,
                self.current.patch + 1,
            );
            let sample = json!([{
                "tag_name":format!("v{v}"), "draft":false, "assets":[{
                    "name":filename(&v), "state":"uploaded", "size":SAMPLE.len(),
                    "browser_download_url":url(&v), "digest":format!("sha256:{:x}", Sha256::digest(SAMPLE))
                }]
            }]);
            latest(&sample, &self.current)
        } else {
            fetch(proxy, &self.current)
        };
        match result {
            Ok(release) => {
                let phase = if release.is_some() {
                    Phase::Available
                } else {
                    Phase::Current
                };
                self.state.lock().unwrap().release = release;
                self.transition(app, phase, None);
            }
            Err(e) => self.transition(
                app,
                Phase::Failed,
                Some(if e.to_string() == INVALID {
                    INVALID
                } else {
                    "updateError"
                }),
            ),
        }
        Ok(())
    }
    pub fn download(&self, app: &AppHandle, proxy: &Proxy) -> Result<()> {
        let item = {
            let mut s = self.state.lock().unwrap();
            ensure!(s.phase == Phase::Available, "busy");
            let item = s.release.clone().ok_or_else(|| anyhow!("updateError"))?;
            s.phase = Phase::Downloading;
            s.received = 0;
            s.error = None;
            item
        };
        self.publish(app);
        let result = self.receive(app, proxy, &item);
        match result {
            Ok(()) => self.transition(app, Phase::Ready, None),
            Err(e) => {
                let error = if self.state.lock().unwrap().phase == Phase::Canceling {
                    None
                } else if e.to_string() == INVALID {
                    Some(INVALID)
                } else {
                    Some("launcherDownloadFailed")
                };
                self.transition(app, Phase::Available, error)
            }
        }
        Ok(())
    }
    fn receive(&self, app: &AppHandle, proxy: &Proxy, item: &Release) -> Result<()> {
        let dest = cache(&self.data, &item.version)?;
        let mut last = Instant::now();
        let input: Box<dyn Read> = if cfg!(feature = "smoke") {
            std::thread::sleep(Duration::from_millis(700));
            Box::new(std::io::Cursor::new(SAMPLE))
        } else {
            Box::new(request(proxy, item)?)
        };
        let tmp = transfer(input, dest.parent().unwrap(), item, |n| {
            {
                let mut s = self.state.lock().unwrap();
                ensure!(s.phase == Phase::Downloading, "cancelled");
                s.received = n;
            }
            if last.elapsed() >= Duration::from_millis(100) || n == item.size {
                self.publish(app);
                last = Instant::now();
            }
            Ok(())
        })?;
        {
            let mut s = self.state.lock().unwrap();
            ensure!(s.phase == Phase::Downloading, "cancelled");
            s.phase = Phase::Verifying;
        }
        self.publish(app);
        tmp.persist(&dest)?;
        #[cfg(not(feature = "smoke"))]
        if verified(&dest, item).is_err() {
            let _ = fs::remove_file(&dest);
            bail!(INVALID)
        }
        Ok(())
    }
    pub fn choice(&self, app: &AppHandle, action: &str) -> Result<()> {
        {
            let mut s = self.state.lock().unwrap();
            s.phase = match (action, s.phase) {
                ("cancel", Phase::Downloading) => Phase::Canceling,
                ("later", Phase::Ready) if self.installed => Phase::Deferred,
                ("undo", Phase::Deferred) => Phase::Ready,
                _ => bail!("busy"),
            };
        }
        self.publish(app);
        Ok(())
    }
    pub fn install(&self, app: &AppHandle, restart: bool) -> Result<()> {
        let item = {
            let mut s = self.state.lock().unwrap();
            ensure!(
                s.phase == Phase::Deferred || (restart && s.phase == Phase::Ready),
                "busy"
            );
            let item = s.release.clone().ok_or_else(|| anyhow!("updateError"))?;
            ensure!(item.version.cmp_precedence(&self.current).is_gt(), INVALID);
            s.phase = Phase::Installing;
            item
        };
        self.publish(app);
        let launched = (|| -> Result<()> {
            ensure!(
                cfg!(feature = "smoke") || self.installed == platform::installed_launcher(),
                "launcherInstallFailed"
            );
            let path = cache(&self.data, &item.version)?;
            let _lock = verified(&path, &item).map_err(|_| anyhow!(INVALID))?;
            ensure!(!cfg!(feature = "smoke"), "launcherInstallFailed");
            std::process::Command::new(&path)
                .args(arguments(self.installed, restart))
                .current_dir(path.parent().unwrap())
                .spawn()?;
            Ok(())
        })();
        if let Err(e) = launched {
            let error = if e.to_string() == INVALID {
                INVALID
            } else {
                "launcherInstallFailed"
            };
            self.transition(app, Phase::Available, Some(error));
            bail!(error)
        }
        app.exit(0);
        Ok(())
    }
}

fn arguments(installed: bool, restart: bool) -> Vec<&'static str> {
    if !installed {
        return vec![];
    }
    let mut args = vec!["/UPDATE", "/P"];
    if restart {
        args.push("/R");
    }
    args
}

const SAMPLE: &[u8] = b"Test fixture only - no executable";

#[cfg(test)]
mod tests {
    use super::*;

    fn asset(tag: &str, bytes: &[u8]) -> Value {
        let version = Version::parse(tag).unwrap();
        json!({"tag_name":format!("v{tag}"),"draft":false,"assets":[{
            "name":filename(&version),"state":"uploaded","size":bytes.len(),
            "browser_download_url":url(&version),"digest":format!("sha256:{:x}",Sha256::digest(bytes))
        }]})
    }

    #[test]
    fn exact_assets_and_versions() {
        let rows = json!([
            {"tag_name":"v3.0.0","draft":false,"assets":[{"name":"DeepSeek-Harness-Setup-3.0.0.exe"}]},
            {"tag_name":"v2.0.0","draft":false,"assets":[{"name":"DSH-Launcher-2.0.0-win-x64.exe"}]},
            {"tag_name":"v1.0.0","draft":true,"assets":[{"name":"DSH-Launcher-Setup-1.0.0-win-x64.exe"}]},
            {"tag_name":"v0.9.0","draft":false,"assets":[{"name":"DSH-Launcher-Setup-0.8.0-win-x64.exe"}]},
            asset("0.5.1",b"test"),asset("0.5.3-rc.9",b"test"),asset("0.5.3-rc.10",b"test")
        ]);
        let current = Version::new(0, 5, 2);
        assert_eq!(
            latest(&rows, &current)
                .unwrap()
                .unwrap()
                .version
                .to_string(),
            "0.5.3-rc.10"
        );
        let rows = json!([asset("0.5.3", b"test"), asset("0.5.3-rc.10", b"test")]);
        let version = latest(&rows, &current).unwrap().unwrap().version;
        assert_eq!(version, Version::new(0, 5, 3));
        assert!(latest(&rows, &version).unwrap().is_none());
        assert!(latest(&rows, &Version::new(0, 6, 0)).unwrap().is_none());
    }

    #[test]
    fn reject_bad_release_metadata() {
        let current = Version::new(0, 5, 2);
        for (key, value) in [
            ("size", json!(LIMIT + 1)),
            ("size", json!(0)),
            ("digest", Value::Null),
            ("digest", json!("sha256:1234")),
            ("state", json!("starter")),
            (
                "browser_download_url",
                json!("https://example.org/DSH-Launcher-Setup-0.5.3-win-x64.exe"),
            ),
        ] {
            let mut row = asset("0.5.3", b"fixture");
            row["assets"][0][key] = value;
            assert!(latest(&json!([row]), &current).is_err(), "{key}");
        }
    }

    #[test]
    fn partial_and_tampered_updates_never_run() {
        let data = b"MZ-NullsoftInst-fixture";
        let release = latest(&json!([asset("0.5.3", data)]), &Version::new(0, 5, 2))
            .unwrap()
            .unwrap();
        let root = tempfile::tempdir().unwrap();
        let dir = root.path();
        assert!(transfer(&data[..1], dir, &release, |_| Ok(())).is_err());
        assert!(transfer(&data[..], dir, &release, |_| bail!("cancelled")).is_err());
        assert!(transfer(&[0; 23][..], dir, &release, |_| Ok(())).is_err());
        assert_eq!(fs::read_dir(dir).unwrap().count(), 0);
        let file = transfer(&data[..], dir, &release, |_| Ok(())).unwrap();
        let mut corrupt = data.to_vec();
        corrupt[0] = 0;
        fs::write(file.path(), corrupt).unwrap();
        assert!(verified(file.path(), &release).is_err());
    }

    #[test]
    fn nsis_modes() {
        assert_eq!(arguments(true, true), ["/UPDATE", "/P", "/R"]);
        assert_eq!(arguments(true, false), ["/UPDATE", "/P"]);
        assert!(arguments(false, true).is_empty());
    }

    #[test]
    #[ignore = "downloads the public Launcher installer without executing it"]
    fn public_asset() {
        let proxy = Proxy::start(json!({"mode":"none"})).unwrap();
        let release = fetch(&proxy, &Version::new(0, 5, 0)).unwrap().unwrap();
        let temp = tempfile::tempdir().unwrap();
        let file = temp.path().join(filename(&release.version));
        transfer(
            request(&proxy, &release).unwrap(),
            temp.path(),
            &release,
            |_| Ok(()),
        )
        .unwrap()
        .persist(&file)
        .unwrap();
        let lock = verified(&file, &release).unwrap();
        assert!(OpenOptions::new().write(true).open(&file).is_err());
        drop(lock);
        println!("Verified {} · {} bytes", release.version, release.size);
    }
}
