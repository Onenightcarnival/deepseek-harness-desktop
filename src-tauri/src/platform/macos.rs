use aes_gcm::{
    aead::{Aead, AeadCore, OsRng},
    Aes256Gcm, KeyInit, Nonce,
};
use anyhow::{anyhow, ensure, Result};
use semver::Version;
use std::{
    env,
    ffi::OsStr,
    fs::{self, File, OpenOptions},
    io::{Read, Seek, SeekFrom, Write},
    os::unix::{ffi::OsStrExt, fs::OpenOptionsExt},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::Mutex,
    time::{Duration, Instant},
};

const LABEL: &str = "io.github.onenightcarnival.dshlauncher";
const BUNDLE: &str = "DeepSeek Harness.app";
/// 官方磁盘映像和应用包的代码签名要求：Apple 签发的 Developer ID 和 DeepSeek 的团队标识。
/// 签名校验不依赖网络。公证票据只附在磁盘映像上，不作为校验条件。
const REQUIREMENT: &str = "anchor apple generic and certificate 1[field.1.2.840.113635.100.6.2.6] exists and certificate leaf[field.1.2.840.113635.100.6.1.13] exists and certificate leaf[subject.OU] = \"NAN929V4UM\"";

/// 官方客户端主程序文件名。
pub const EXE: &str = "DeepSeek Harness";
/// 相对资源目录的官方 Node.js 运行时。
pub const NODE: &str = "runtime/primary-runtime/dependencies/node/bin/node";
/// 相对资源目录的官方 CLI 入口。
pub const CLI_BIN: &str = "runtime/cli/bin/dsh";
/// 选择客户端程序时的文件类型。
pub const CLIENT_FILTER: &[&str] = &["app"];
/// 选择本地安装包时的文件类型。
pub const SETUP_FILTER: &[&str] = &["dmg"];
/// 缓存中的官方安装包文件名。
pub const SETUP: &str = "DeepSeek-Harness.dmg";
/// 应用程序目录。移除应用即卸载。
pub const APPS: &str = "/Applications";
/// 官方稳定版更新清单。
pub const CLIENT_FEED: &str =
    "https://download.deepseek.com/dsh-desk/feeds/mac-arm64/stable-mac.yml";

/// 官方清单是否列出安装包及其 SHA-512。
pub const FEED_DIGEST: bool = false;
/// 磁盘已满的系统错误码。
pub const DISK_FULL: i32 = libc::ENOSPC;

/// 官方安装包的固定下载地址。
pub fn client_url(version: &str) -> String {
    format!("https://download.deepseek.com/dsh-desk/bin/mac-arm64/stable/deepseek-harness-{version}-mac-arm64.dmg")
}

fn home() -> Result<PathBuf> {
    Ok(PathBuf::from(
        env::var_os("HOME").ok_or_else(|| anyhow!("HOME"))?,
    ))
}

/// 当前用户的主目录和应用数据目录。
#[cfg(not(feature = "smoke"))]
pub fn user_dirs() -> Result<(PathBuf, PathBuf)> {
    let user = home()?;
    let base = user.join("Library/Application Support");
    Ok((user, base))
}

/// 程序坞与菜单栏图标取自应用包，无需绑定窗口图标。
pub fn set_taskbar_icon(_app: &tauri::AppHandle) {}

#[cfg(feature = "smoke")]
pub fn taskbar_icon_matches(_window: &tauri::WebviewWindow) -> bool {
    true
}

/// 打包后的前端页面来源。
pub fn app_page(url: &url::Url) -> bool {
    url.scheme() == "tauri" && url.host_str() == Some("localhost")
}

/// 点击程序坞图标时恢复窗口。应用菜单的退出与托盘菜单的退出行为一致。
pub fn run_event(app: &tauri::AppHandle, event: tauri::RunEvent) {
    match event {
        tauri::RunEvent::Reopen { .. } => crate::shell::show(app),
        tauri::RunEvent::ExitRequested {
            code: None, api, ..
        } => {
            api.prevent_exit();
            crate::shell::quit(app);
        }
        _ => (),
    }
}

/// 主程序位于 `Contents/MacOS`，资源目录为 `Contents/Resources`。
pub fn resources(exe: &Path) -> Option<PathBuf> {
    let contents = exe.parent()?.parent()?;
    (exe.parent()?.file_name()? == "MacOS" && contents.file_name()? == "Contents")
        .then(|| contents.join("Resources"))
}

/// 文件对话框选中应用包时，返回包内的主程序。
pub fn chosen(path: &Path) -> PathBuf {
    if path.extension().is_some_and(|ext| ext == "app") {
        path.join("Contents/MacOS").join(EXE)
    } else {
        path.to_owned()
    }
}

/// 在访达中展示的位置为应用包所在目录。
pub fn location(exe: &Path) -> PathBuf {
    exe.ancestors().nth(4).unwrap_or(exe).to_owned()
}

/// 系统与当前用户的应用程序目录下的主程序候选路径。
pub fn candidates() -> Vec<PathBuf> {
    let mut dirs = vec![PathBuf::from(APPS)];
    if let Ok(home) = home() {
        dirs.push(home.join("Applications"));
    }
    dirs.into_iter()
        .map(|dir| dir.join(BUNDLE).join("Contents/MacOS").join(EXE))
        .collect()
}

/// 启动客户端的命令。追加的参数传给客户端，进程随客户端退出。
///
/// 经 LaunchServices 打开应用包，麦克风、相机和文件夹权限归属客户端。`open` 将自身的环境变量传给客户端。
pub fn client_command(exe: &Path) -> Command {
    let mut cmd = Command::new("/usr/bin/open");
    cmd.args(["-n", "-W", "-a"])
        .arg(exe.ancestors().nth(3).unwrap_or(exe))
        .arg("--args");
    cmd
}

pub fn hidden(file: &Path) -> Command {
    Command::new(file)
}

pub fn confirm(text: &str) -> bool {
    rfd::MessageDialog::new()
        .set_title("DSH Launcher")
        .set_level(rfd::MessageLevel::Warning)
        .set_description(text)
        .set_buttons(rfd::MessageButtons::YesNo)
        .show()
        == rfd::MessageDialogResult::Yes
}

/// 以系统默认方式打开文件夹、文件或网址。
pub fn open(target: &str) -> Result<()> {
    let status = Command::new("/usr/bin/open")
        .arg(target)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()?;
    ensure!(status.success(), "folderUnavailable");
    Ok(())
}

/// 同时检查可执行文件名和路径。无法列出进程时保持只读。
pub fn running(exe: &Path) -> Result<bool> {
    let size = std::mem::size_of::<libc::pid_t>();
    let total = unsafe { libc::proc_listallpids(std::ptr::null_mut(), 0) };
    ensure!(total > 0, "unknownProcess");
    let mut pids = vec![0 as libc::pid_t; total as usize + 256];
    let count =
        unsafe { libc::proc_listallpids(pids.as_mut_ptr().cast(), (pids.len() * size) as _) };
    ensure!(count > 0, "unknownProcess");
    let mut buf = vec![0u8; libc::PROC_PIDPATHINFO_MAXSIZE as usize];
    for pid in pids.into_iter().take(count as usize).filter(|pid| *pid > 0) {
        let len = unsafe { libc::proc_pidpath(pid, buf.as_mut_ptr().cast(), buf.len() as u32) };
        if len <= 0 {
            continue;
        }
        let path = Path::new(OsStr::from_bytes(&buf[..len as usize]));
        if path.file_name().is_some_and(|name| name == EXE)
            && (path == exe || crate::desktop::inspect(path).is_some())
        {
            return Ok(true);
        }
    }
    Ok(false)
}

fn agent() -> Result<PathBuf> {
    Ok(home()?
        .join("Library/LaunchAgents")
        .join(format!("{LABEL}.plist")))
}

fn escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

fn program() -> Option<String> {
    Some(format!(
        "<string>{}</string>",
        escape(env::current_exe().ok()?.to_str()?)
    ))
}

/// 登录项为当前用户的 LaunchAgent，指向正在运行的启动器。
pub fn login() -> bool {
    let Some(program) = program() else {
        return false;
    };
    agent()
        .ok()
        .and_then(|file| fs::read_to_string(file).ok())
        .is_some_and(|text| text.contains(&program))
}

pub fn set_login(enabled: bool) -> Result<()> {
    ensure!(!cfg!(feature = "smoke"), "loginFailed");
    let file = agent()?;
    if enabled {
        let program = program().ok_or_else(|| anyhow!("loginFailed"))?;
        let text = format!(
            "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n\
             <!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n\
             <plist version=\"1.0\">\n<dict>\n\
             \t<key>Label</key>\n\t<string>{LABEL}</string>\n\
             \t<key>ProgramArguments</key>\n\t<array>\n\t\t{program}\n\t</array>\n\
             \t<key>RunAtLoad</key>\n\t<true/>\n\
             \t<key>ProcessType</key>\n\t<string>Interactive</string>\n\
             </dict>\n</plist>\n"
        );
        crate::config::write(&file, text.as_bytes())?;
    } else if file.exists() {
        fs::remove_file(&file)?;
    }
    ensure!(login() == enabled, "loginFailed");
    Ok(())
}

/// `caffeinate -i` 阻止空闲休眠，并随启动器进程结束。
pub fn wake_thread(rx: std::sync::mpsc::Receiver<bool>) {
    let mut child: Option<Child> = None;
    let stop = |child: &mut Option<Child>| {
        if let Some(mut process) = child.take() {
            let _ = process.kill();
            let _ = process.wait();
        }
    };
    while let Ok(on) = rx.recv() {
        if !on {
            stop(&mut child);
        } else if child.is_none() {
            child = Command::new("/usr/bin/caffeinate")
                .args(["-i", "-w", &std::process::id().to_string()])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .ok();
        }
    }
    stop(&mut child);
}

fn key_file() -> Result<PathBuf> {
    if cfg!(test) {
        return Ok(env::temp_dir().join("dsh-launcher-test.key"));
    }
    if cfg!(feature = "smoke") {
        let root = env::var_os("DSH_TEST_ROOT").ok_or_else(|| anyhow!("invalidBackup"))?;
        return Ok(PathBuf::from(root).join("data/secret.key"));
    }
    Ok(home()?.join("Library/Application Support/DSH Launcher/secret.key"))
}

fn key() -> Result<Aes256Gcm> {
    let file = key_file()?;
    let bytes = match fs::read(&file) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            fs::create_dir_all(file.parent().unwrap())?;
            let bytes = Aes256Gcm::generate_key(OsRng).to_vec();
            match OpenOptions::new()
                .write(true)
                .create_new(true)
                .mode(0o600)
                .open(&file)
            {
                Ok(mut out) => {
                    out.write_all(&bytes)?;
                    out.sync_data()?;
                    bytes
                }
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => fs::read(&file)?,
                Err(e) => return Err(e.into()),
            }
        }
        Err(e) => return Err(e.into()),
    };
    Aes256Gcm::new_from_slice(&bytes).map_err(|_| anyhow!("invalidBackup"))
}

/// AES-256-GCM 加密和解密。密钥文件位于启动器数据目录，仅当前 macOS 账户可读写。
pub fn protect(data: &[u8], encrypt: bool) -> Result<Vec<u8>> {
    let cipher = key()?;
    if encrypt {
        let nonce = Aes256Gcm::generate_nonce(&mut OsRng);
        let mut out = b"m1".to_vec();
        out.extend_from_slice(&nonce);
        out.extend(
            cipher
                .encrypt(&nonce, data)
                .map_err(|_| anyhow!("invalidBackup"))?,
        );
        return Ok(out);
    }
    ensure!(data.len() >= 30 && data.starts_with(b"m1"), "invalidBackup");
    cipher
        .decrypt(Nonce::from_slice(&data[2..14]), &data[14..])
        .map_err(|_| anyhow!("invalidBackup"))
}

fn tool(program: &str, args: &[&OsStr]) -> bool {
    Command::new(program)
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|status| status.success())
}

/// 签名有效并满足 DeepSeek 的 Developer ID 要求。磁盘映像的签名覆盖整个文件。
fn signed(target: &Path, bundle: bool) -> bool {
    let requirement = format!("-R={REQUIREMENT}");
    let mut args: Vec<&OsStr> = vec!["--verify".as_ref(), "--strict".as_ref()];
    if bundle {
        args.push("--deep".as_ref());
    }
    args.extend([requirement.as_ref(), target.as_os_str()]);
    tool("/usr/bin/codesign", &args)
}

/// 只读挂载的磁盘映像。挂载前校验映像的签名，离开作用域时卸载并移除挂载点。
struct Volume(tempfile::TempDir);

impl Volume {
    fn attach(image: &Path) -> Result<Self> {
        let mut magic = [0u8; 4];
        let mut input = File::open(image)?;
        input.seek(SeekFrom::End(-512))?;
        input.read_exact(&mut magic)?;
        ensure!(&magic == b"koly", "wrongInstaller");
        ensure!(signed(image, false), "badSignature");
        let point = tempfile::Builder::new().prefix("dsh-launcher-").tempdir()?;
        ensure!(
            tool(
                "/usr/bin/hdiutil",
                &[
                    "attach".as_ref(),
                    "-quiet".as_ref(),
                    "-nobrowse".as_ref(),
                    "-readonly".as_ref(),
                    "-noautoopen".as_ref(),
                    "-mountpoint".as_ref(),
                    point.path().as_os_str(),
                    image.as_os_str(),
                ],
            ),
            "wrongInstaller"
        );
        Ok(Self(point))
    }

    /// 映像根目录下的官方应用包。应用包及其嵌套代码的签名须满足同一要求。
    fn app(&self) -> Result<(PathBuf, String)> {
        let app = self.0.path().join(BUNDLE);
        ensure!(
            app.symlink_metadata().is_ok_and(|meta| meta.is_dir()),
            "wrongInstaller"
        );
        ensure!(signed(&app, true), "badSignature");
        let client = crate::desktop::inspect(&app.join("Contents/MacOS").join(EXE))
            .ok_or_else(|| anyhow!("wrongInstaller"))?;
        Ok((app, client.version))
    }
}

impl Drop for Volume {
    fn drop(&mut self) {
        let point = self.0.path().as_os_str();
        if !tool(
            "/usr/bin/hdiutil",
            &["detach".as_ref(), "-quiet".as_ref(), point],
        ) {
            tool(
                "/usr/bin/hdiutil",
                &[
                    "detach".as_ref(),
                    "-quiet".as_ref(),
                    "-force".as_ref(),
                    point,
                ],
            );
        }
    }
}

/// 官方安装包为磁盘映像。校验映像和应用包的签名，返回客户端版本。
pub fn client_package(file: &Path, _marker: bool) -> Result<String> {
    Ok(Volume::attach(file)?.app()?.1)
}

/// 安装位置。系统应用程序目录不可写时使用当前用户的应用程序目录。
fn applications() -> Result<PathBuf> {
    let system = PathBuf::from(APPS);
    if tempfile::Builder::new()
        .prefix(".dsh-launcher-")
        .tempfile_in(&system)
        .is_ok()
    {
        return Ok(system);
    }
    let user = home()?.join("Applications");
    fs::create_dir_all(&user)?;
    Ok(user)
}

/// 应用程序目录中存在同名但不是官方客户端的应用包。安装会替换它。
pub fn install_conflict() -> bool {
    applications().is_ok_and(|dir| {
        let app = dir.join(BUNDLE);
        app.exists() && crate::desktop::inspect(&app.join("Contents/MacOS").join(EXE)).is_none()
    })
}

/// 复制到同目录的临时名称后再换名，失败时保留原应用包。
fn install_into(setup: &Path, dir: &Path) -> Result<()> {
    let volume = Volume::attach(setup).map_err(|_| anyhow!("installerFailed"))?;
    let (app, _) = volume.app().map_err(|_| anyhow!("installerFailed"))?;
    let dest = dir.join(BUNDLE);
    let stage = tempfile::Builder::new()
        .prefix(".dsh-launcher-")
        .tempdir_in(dir)
        .map_err(|_| anyhow!("installerFailed"))?;
    let fresh = stage.path().join(BUNDLE);
    ensure!(
        tool("/usr/bin/ditto", &[app.as_os_str(), fresh.as_os_str()]),
        "installerFailed"
    );
    tool(
        "/usr/bin/xattr",
        &[
            "-dr".as_ref(),
            "com.apple.quarantine".as_ref(),
            fresh.as_os_str(),
        ],
    );
    let previous = stage.path().join("previous.app");
    let replaced = dest.symlink_metadata().is_ok();
    if replaced {
        fs::rename(&dest, &previous).map_err(|_| anyhow!("installerFailed"))?;
    }
    if fs::rename(&fresh, &dest).is_err() {
        if replaced {
            let _ = fs::rename(&previous, &dest);
        }
        return Err(anyhow!("installerFailed"));
    }
    Ok(())
}

/// 将磁盘映像中的应用包安装到应用程序目录，替换已有的同名应用包。
pub fn install_client(setup: &Path) -> Result<()> {
    install_into(
        setup,
        &applications().map_err(|_| anyhow!("installerFailed"))?,
    )
}

/// 更新源位于受签名保护的应用包内，官方内置更新保持启用。
pub const NATIVE_UPDATE_SWITCH: bool = false;
/// 启动器通过磁盘映像手动更新。
pub const IN_PLACE_UPDATE: bool = false;

pub fn installed_launcher() -> bool {
    false
}

/// 启动器发布附件的文件名。
pub fn launcher_asset(version: &Version) -> String {
    format!("DSH-Launcher-{version}-mac-arm64.dmg")
}

/// 启动器更新包为 UDIF 磁盘映像，末尾 512 字节以 `koly` 开头。
pub fn launcher_package(file: &Path, _version: &str, _marker: bool) -> Result<()> {
    let mut input = File::open(file)?;
    let mut magic = [0u8; 4];
    input.seek(SeekFrom::End(-512))?;
    input.read_exact(&mut magic)?;
    ensure!(&magic == b"koly", "launcherInvalid");
    Ok(())
}

pub fn open_shared(file: &Path) -> std::io::Result<File> {
    File::open(file)
}

/// 打开磁盘映像，由用户将新版拖入应用程序目录。
pub fn update_launcher(setup: &Path, _installed: bool, _restart: bool) -> Result<()> {
    open(&setup.to_string_lossy()).map_err(|_| anyhow!("launcherInstallFailed"))
}

static PROXIES: Mutex<Option<(Instant, String)>> = Mutex::new(None);

fn proxies() -> Option<String> {
    let mut cache = PROXIES.lock().unwrap();
    if let Some((time, text)) = cache.as_ref() {
        if time.elapsed() < Duration::from_secs(3) {
            return Some(text.clone());
        }
    }
    let out = Command::new("/usr/sbin/scutil")
        .arg("--proxy")
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .ok()?;
    let text = String::from_utf8(out.stdout).ok()?;
    *cache = Some((Instant::now(), text.clone()));
    Some(text)
}

/// 解析 `scutil --proxy` 的 HTTP、HTTPS 代理和例外列表。
fn proxy_endpoint(dest: &url::Url, text: &str) -> Option<(String, u16)> {
    let prefix = if dest.scheme() == "https" {
        "HTTPS"
    } else {
        "HTTP"
    };
    let mut listing = false;
    let mut exceptions = vec![];
    let (mut enabled, mut host, mut port) = (false, String::new(), 0u16);
    for line in text.lines() {
        let Some((key, value)) = line.split_once(" : ") else {
            listing = false;
            continue;
        };
        let (key, value) = (key.trim(), value.trim());
        if key == "ExceptionsList" {
            listing = true;
        } else if listing && key.parse::<u32>().is_ok() {
            exceptions.push(value.to_owned());
        } else if let Some(field) = key.strip_prefix(prefix) {
            match field {
                "Enable" => enabled = value == "1",
                "Proxy" => host = value.to_owned(),
                "Port" => port = value.parse().unwrap_or(0),
                _ => (),
            }
        }
    }
    if !enabled || host.is_empty() || port == 0 {
        return None;
    }
    if crate::proxy::bypass(dest.host_str()?, &exceptions.join(",")) {
        return None;
    }
    Some((host, port))
}

/// 系统设置中的 HTTP 与 HTTPS 代理。自动代理配置不参与解析。
pub fn system_proxy(dest: &str) -> Option<(String, u16)> {
    proxy_endpoint(&url::Url::parse(dest).ok()?, &proxies()?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundle_layout() {
        let exe = Path::new("/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness");
        assert_eq!(
            resources(exe).unwrap(),
            Path::new("/Applications/DeepSeek Harness.app/Contents/Resources")
        );
        assert_eq!(chosen(Path::new("/Applications/DeepSeek Harness.app")), exe);
        assert_eq!(location(exe), Path::new("/Applications"));
        assert!(resources(Path::new("/tmp/DeepSeek Harness")).is_none());
        assert_eq!(candidates()[0], exe);
    }

    /// 客户端是自身权限的责任进程，并收到参数和环境变量。命令在客户端退出后结束。
    #[test]
    fn client_owns_its_permissions() {
        let dir = tempfile::tempdir().unwrap();
        let contents = dir.path().join("Fixture App.app/Contents");
        let exe = contents.join("MacOS").join(EXE);
        fs::create_dir_all(exe.parent().unwrap()).unwrap();
        fs::write(
            contents.join("Info.plist"),
            format!("<?xml version=\"1.0\" encoding=\"UTF-8\"?><plist version=\"1.0\"><dict><key>CFBundleIdentifier</key><string>{LABEL}.fixture</string><key>CFBundleExecutable</key><string>{EXE}</string><key>CFBundlePackageType</key><string>APPL</string><key>LSUIElement</key><true/></dict></plist>"),
        )
        .unwrap();
        let source = dir.path().join("fixture.c");
        fs::write(
            &source,
            r#"#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
pid_t responsibility_get_pid_responsible_for_pid(pid_t);
int main(int argc, char **argv) {
    FILE *out = fopen(getenv("DSH_FIXTURE_OUT"), "w");
    fprintf(out, "%d %s", responsibility_get_pid_responsible_for_pid(getpid()) == getpid(), argc > 1 ? argv[1] : "");
    return fclose(out);
}
"#,
        )
        .unwrap();
        assert!(tool(
            "/usr/bin/cc",
            &[source.as_os_str(), "-o".as_ref(), exe.as_os_str()]
        ));
        let out = dir.path().join("out.txt");
        let status = client_command(&exe)
            .arg("--no-proxy-server")
            .env("DSH_FIXTURE_OUT", &out)
            .status()
            .unwrap();
        assert!(status.success());
        assert_eq!(fs::read_to_string(out).unwrap(), "1 --no-proxy-server");
    }

    #[test]
    fn system_proxy_listing() {
        let text = "<dictionary> {\n  ExceptionsList : <array> {\n    0 : *.local\n    1 : 10.*\n  }\n  HTTPEnable : 1\n  HTTPPort : 8080\n  HTTPProxy : proxy.test\n  HTTPSEnable : 0\n  HTTPSPort : 8443\n  HTTPSProxy : secure.test\n}\n";
        let http = |s: &str| proxy_endpoint(&url::Url::parse(s).unwrap(), text);
        assert_eq!(
            http("http://example.org:80"),
            Some(("proxy.test".into(), 8080))
        );
        assert_eq!(http("https://example.org:443"), None);
        assert_eq!(http("http://printer.local:80"), None);
        assert_eq!(http("http://10.0.0.8:80"), None);
    }

    #[test]
    fn unsigned_disk_image() {
        let dir = tempfile::tempdir().unwrap();
        let source = dir.path().join("volume");
        fs::create_dir_all(source.join(BUNDLE)).unwrap();
        let image = dir.path().join("client.dmg");
        assert!(tool(
            "/usr/bin/hdiutil",
            &[
                "create".as_ref(),
                "-quiet".as_ref(),
                "-srcfolder".as_ref(),
                source.as_os_str(),
                "-format".as_ref(),
                "UDZO".as_ref(),
                image.as_os_str()
            ]
        ));
        let error = |file: &Path| client_package(file, false).unwrap_err().to_string();
        assert_eq!(error(&image), "badSignature");
        assert!(install_into(&image, dir.path()).is_err());
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 2);
        let text = dir.path().join("notes.dmg");
        fs::write(&text, vec![b'x'; 2048]).unwrap();
        assert_eq!(error(&text), "wrongInstaller");
    }

    #[test]
    #[ignore = "requires the official disk image"]
    fn disk_image_install() {
        let image = PathBuf::from(env::var_os("DSH_INSTALLER_FIXTURE").unwrap());
        let version = client_package(&image, false).unwrap();
        let dir = tempfile::tempdir().unwrap();
        let exe = dir.path().join(BUNDLE).join("Contents/MacOS").join(EXE);
        for _ in 0..2 {
            install_into(&image, dir.path()).unwrap();
            assert_eq!(crate::desktop::inspect(&exe).unwrap().version, version);
            assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
        }
        assert!(tool(
            "/usr/bin/codesign",
            &[
                "--verify".as_ref(),
                "--deep".as_ref(),
                "--strict".as_ref(),
                dir.path().join(BUNDLE).as_os_str()
            ]
        ));
    }

    #[test]
    fn protected_round_trip() {
        let sealed = protect(b"fixture", true).unwrap();
        assert!(!sealed.windows(7).any(|part| part == b"fixture"));
        assert_eq!(protect(&sealed, false).unwrap(), b"fixture");
        assert!(protect(b"plain", false).is_err());
    }
}
