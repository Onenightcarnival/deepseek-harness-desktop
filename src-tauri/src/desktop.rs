use crate::{
    config::{safe, Paths},
    platform,
};
use anyhow::{anyhow, bail, ensure, Result};
use semver::Version;
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    fs::{self, File},
    io::{BufRead, BufReader, Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    time::SystemTime,
};

pub use platform::EXE;
const CLI: &str = "dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js";
const WORKER: &[u8] = include_bytes!("../../staging/profile-worker.cjs");

#[derive(Clone, Serialize)]
pub struct Client {
    pub exe: PathBuf,
    pub version: String,
    /// 官方安装结构的资源目录，供 profile 事务定位运行时清单和更新源。
    resources: PathBuf,
    cli: PathBuf,
    #[serde(skip)]
    runtime: PathBuf,
    #[serde(skip)]
    stamp: Vec<(u64, SystemTime)>,
}

fn fingerprint(exe: &Path, runtime: &Path) -> Option<Vec<(u64, SystemTime)>> {
    let dir = platform::resources(exe)?;
    [
        exe,
        runtime,
        &dir.join("app.asar"),
        &dir.join(platform::CLI_BIN),
    ]
    .into_iter()
    .map(|file| {
        let meta = file.metadata().ok()?;
        if !meta.is_file() {
            return None;
        }
        Some((meta.len(), meta.modified().ok()?))
    })
    .collect()
}

fn manifest(path: &Path) -> Option<Value> {
    let mut file = File::open(path).ok()?;
    let len = file.metadata().ok()?.len();
    let mut header = [0u8; 16];
    file.read_exact(&mut header).ok()?;
    let word = |i| u32::from_le_bytes(header[i..i + 4].try_into().unwrap()) as u64;
    let offset = 8 + word(4);
    let n = word(12);
    if word(0) != 4 || n > 32 * 1024 * 1024 || n + 16 > offset || offset > len {
        return None;
    }
    let mut bytes = vec![0; n as usize];
    file.read_exact(&mut bytes).ok()?;
    let root: Value = serde_json::from_slice(&bytes).ok()?;
    for name in [CLI, "package.json"] {
        let item = name
            .split('/')
            .try_fold(&root, |v, p| v.get("files")?.get(p))?;
        let size = item.get("size")?.as_u64()?;
        let pos = offset.checked_add(item.get("offset")?.as_str()?.parse().ok()?)?;
        if size == 0 || pos.checked_add(size)? > len {
            return None;
        }
        if name == "package.json" {
            if size > 1024 * 1024 {
                return None;
            }
            file.seek(SeekFrom::Start(pos)).ok()?;
            bytes.resize(size as usize, 0);
            file.read_exact(&mut bytes).ok()?;
            return serde_json::from_slice(&bytes).ok();
        }
    }
    None
}

pub fn inspect(exe: &Path) -> Option<Client> {
    if !exe.is_absolute() || !exe.file_name()?.to_str()?.eq_ignore_ascii_case(EXE) {
        return None;
    }
    let resources = platform::resources(exe)?;
    let archive = resources.join("app.asar");
    let runtime = resources.join(platform::NODE);
    let stamp = fingerprint(exe, &runtime)?;
    let pkg = manifest(&archive)?;
    if pkg["name"] != "@deepseek-ai/dsh-desktop" {
        return None;
    }
    let version = Version::parse(pkg["version"].as_str()?.trim_start_matches('v'))
        .ok()?
        .to_string();
    Some(Client {
        exe: exe.to_owned(),
        version,
        resources,
        cli: archive.join(CLI),
        runtime,
        stamp,
    })
}

pub fn detect(saved: &Value) -> Option<Client> {
    if let Some(c) = saved.as_str().and_then(|s| inspect(Path::new(s))) {
        return Some(c);
    }
    platform::candidates().iter().find_map(|exe| inspect(exe))
}

pub fn profile(home: &Path) -> Value {
    let dir = home.join("profiles/desktop");
    let file = dir.join("package.json");
    let pkg: Value = fs::read(&file)
        .ok()
        .and_then(|s| serde_json::from_slice(&s).ok())
        .unwrap_or_default();
    let valid = pkg["name"] == "dsh-profile-desktop" && pkg["dsh"]["profile"]["bundles"].is_array();
    let mut plugins = vec![];
    if valid {
        if let Some(deps) = pkg["dependencies"].as_object() {
            for name in deps.keys().filter(|n| crate::catalog::package(n)) {
                let file = dir.join("node_modules").join(name).join("package.json");
                let v = fs::read(file)
                    .ok()
                    .and_then(|s| serde_json::from_slice::<Value>(&s).ok())
                    .and_then(|p| p.get("version").cloned());
                plugins.push(json!({"name":name,"version":v}));
            }
        }
    }
    json!({"dir":dir,"initialized":valid,"invalid":file.exists()&&!valid,"plugins":plugins})
}

/// 首次安装前仅新建空白 profile 的隐私覆盖。已有配置交给已安装的运行时按字段合并。
pub fn initial_defaults(paths: &Paths) -> Result<()> {
    let file = safe(&paths.home, "profiles/desktop/cordis.patch.yml")?;
    if file.exists() || safe(&paths.home, "cordis.patch.yml")?.exists() {
        return Ok(());
    }
    let dir = file.parent().unwrap();
    fs::create_dir_all(dir)?;
    let mut tmp = tempfile::NamedTempFile::new_in(dir)?;
    tmp.write_all(b"- id: ui-settings-account\n  disabled: true\n- id: ui-account-notifications\n  disabled: true # DSH Launcher: account menu\n- id: session-log-deepseek\n  config:\n    enabled: false\n")?;
    tmp.persist_noclobber(file)?;
    Ok(())
}

fn environment(cmd: &mut Command, home: &Path, port: Option<u16>) {
    for key in [
        "HTTP_PROXY",
        "HTTPS_PROXY",
        "ALL_PROXY",
        "FTP_PROXY",
        "NO_PROXY",
        "NODE_USE_ENV_PROXY",
        "NPM_CONFIG_PROXY",
        "NPM_CONFIG_HTTPS_PROXY",
        "NPM_CONFIG_NOPROXY",
        "GLOBAL_AGENT_HTTP_PROXY",
        "GLOBAL_AGENT_HTTPS_PROXY",
        "GLOBAL_AGENT_NO_PROXY",
        "ELECTRON_RUN_AS_NODE",
        "NODE_OPTIONS",
        "NODE_PATH",
    ] {
        cmd.env_remove(key);
    }
    cmd.env("DSH_HOME", home);
    if let Some(port) = port {
        for key in [
            "HTTP_PROXY",
            "HTTPS_PROXY",
            "npm_config_proxy",
            "npm_config_https_proxy",
        ] {
            cmd.env(key, format!("http://127.0.0.1:{port}"));
        }
        cmd.env("NO_PROXY", "127.0.0.1,localhost,::1")
            .env("npm_config_noproxy", "127.0.0.1,localhost,::1")
            .env("NODE_USE_ENV_PROXY", "1")
            .env("NODE_USE_SYSTEM_CA", "1");
    }
}

fn launch_command(exe: &Path, home: &Path, port: Option<u16>) -> Command {
    let mut cmd = platform::client_command(exe);
    environment(&mut cmd, home, port);
    let flag = port
        .map(|p| format!("--proxy-server=http://127.0.0.1:{p}"))
        .unwrap_or_else(|| "--no-proxy-server".into());
    cmd.arg(flag)
        .current_dir(exe.parent().unwrap())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    cmd
}

impl Client {
    pub fn current(&self) -> bool {
        fingerprint(&self.exe, &self.runtime).as_ref() == Some(&self.stamp)
    }
    pub fn guard(&self) -> Result<()> {
        ensure!(self.current(), "refresh");
        ensure!(!platform::running(&self.exe)?, "quitDesktop");
        Ok(())
    }
    pub fn launch(&self, home: &Path, port: Option<u16>) -> Result<std::process::Child> {
        ensure!(self.current(), "refresh");
        Ok(launch_command(&self.exe, home, port).spawn()?)
    }

    /// 仅运行内嵌的 profile 事务模块，工作结束后释放官方运行时和临时文件。
    pub fn worker(
        &self,
        request: Value,
        reply: impl Fn(&str, &Value) -> Result<Value>,
    ) -> Result<Value> {
        ensure!(self.current(), "refresh");
        let mut script = tempfile::Builder::new().suffix(".cjs").tempfile()?;
        script.write_all(WORKER)?;
        let mut cmd = platform::hidden(&self.runtime);
        environment(&mut cmd, Path::new(request["home"].as_str().unwrap()), None);
        let mut child = cmd
            .arg(script.path())
            .current_dir(script.path().parent().unwrap())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit())
            .spawn()?;
        let mut input = child.stdin.take().unwrap();
        let mut output = BufReader::new(child.stdout.take().unwrap());
        let result = (|| {
            let mut msg = request;
            loop {
                serde_json::to_writer(&mut input, &msg)?;
                input.write_all(b"\n")?;
                input.flush()?;
                let mut line = String::new();
                if output.read_line(&mut line)? == 0 {
                    bail!("runtimeFailed")
                }
                let response: Value =
                    serde_json::from_str(&line).map_err(|_| anyhow!("runtimeFailed"))?;
                if let Some(error) = response["error"].as_str() {
                    bail!("{}", error)
                }
                let Some(op) = response["op"].as_str() else {
                    return Ok(response["value"].clone());
                };
                msg = match reply(op, &response["value"]) {
                    Ok(v) => json!({"value":v}),
                    Err(e) => json!({"error":e.to_string()}),
                };
            }
        })();
        drop(input);
        if result.is_err() {
            let _ = child.kill();
        }
        let _ = child.wait();
        result
    }
}

#[test]
fn desktop_and_host_use_the_current_loopback_port() {
    let exe = Path::new("client").join(EXE);
    for port in [Some(43101), Some(43102), None] {
        let command = launch_command(&exe, Path::new("home"), port);
        let url = port.map(|p| format!("http://127.0.0.1:{p}"));
        let flag = url.as_ref().map_or_else(
            || "--no-proxy-server".to_owned(),
            |s| format!("--proxy-server={s}"),
        );
        assert_eq!(command.get_args().last(), Some(flag.as_ref()));
        for name in [
            "HTTP_PROXY",
            "HTTPS_PROXY",
            "npm_config_proxy",
            "npm_config_https_proxy",
        ] {
            assert!(
                command.get_envs().any(|(key, value)| {
                    key.eq_ignore_ascii_case(name)
                        && value == url.as_deref().map(std::ffi::OsStr::new)
                }),
                "{name}"
            );
        }
    }
}
