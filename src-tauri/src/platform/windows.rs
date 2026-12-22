use super::authenticode;
use anyhow::{anyhow, ensure, Context, Result};
use semver::Version;
use std::{
    env,
    fs::{File, OpenOptions},
    os::windows::{fs::OpenOptionsExt, process::CommandExt},
    path::{Path, PathBuf},
    process::Command,
    ptr::{null, null_mut},
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    GetWindowLongPtrW, LoadImageW, SendMessageW, GWLP_HINSTANCE, ICON_BIG, IMAGE_ICON,
    LR_DEFAULTSIZE, LR_SHARED, WM_SETICON,
};
use windows_sys::Win32::{
    Foundation::{CloseHandle, LocalFree, HWND, INVALID_HANDLE_VALUE},
    Security::Cryptography::{
        CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    },
    System::{
        Diagnostics::ToolHelp::{
            CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
            TH32CS_SNAPPROCESS,
        },
        Power::{SetThreadExecutionState, ES_CONTINUOUS, ES_SYSTEM_REQUIRED},
        Threading::{
            OpenProcess, QueryFullProcessImageNameW, CREATE_NO_WINDOW,
            PROCESS_QUERY_LIMITED_INFORMATION,
        },
    },
    UI::Shell::ShellExecuteW,
};
use winreg::{enums::HKEY_CURRENT_USER, RegKey};

const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const APP: &str = "DSH Launcher";

/// 官方客户端主程序文件名。
pub const EXE: &str = "DeepSeek Harness.exe";
/// 相对资源目录的官方 Node.js 运行时。
pub const NODE: &str = "runtime/primary-runtime/dependencies/node/bin/node.exe";
/// 相对资源目录的官方 CLI 入口。
pub const CLI_BIN: &str = "runtime/cli/bin/dsh.cmd";
/// 选择客户端程序时的文件类型。
pub const CLIENT_FILTER: &[&str] = &["exe"];
/// 选择本地安装包时的文件类型。
pub const SETUP_FILTER: &[&str] = &["exe"];
/// 缓存中的官方安装包文件名。
pub const SETUP: &str = "DeepSeek-Harness-Setup.exe";
/// 系统的应用卸载入口。
pub const APPS: &str = "ms-settings:appsfeatures";
/// 官方稳定版更新清单。
pub const CLIENT_FEED: &str = "https://download.deepseek.com/dsh-desk/feeds/win-x64/stable.yml";

/// 官方清单是否列出安装包及其 SHA-512。
pub const FEED_DIGEST: bool = true;
/// 磁盘已满的系统错误码。
pub const DISK_FULL: i32 = 112;

/// 官方安装包的固定下载地址。
pub fn client_url(version: &str) -> String {
    format!("https://download.deepseek.com/dsh-desk/bin/win-x64/stable/deepseek-harness-{version}-win-x64.exe")
}

/// 当前用户的主目录和应用数据目录。
#[cfg(not(feature = "smoke"))]
pub fn user_dirs() -> Result<(PathBuf, PathBuf)> {
    let base = PathBuf::from(env::var_os("APPDATA").ok_or_else(|| anyhow!("APPDATA"))?);
    let user = PathBuf::from(env::var_os("USERPROFILE").ok_or_else(|| anyhow!("USERPROFILE"))?);
    Ok((user, base))
}

/// 主程序所在安装结构的资源目录。
pub fn resources(exe: &Path) -> Option<PathBuf> {
    Some(exe.parent()?.join("resources"))
}

/// 文件对话框的选择结果对应的主程序路径。
pub fn chosen(path: &Path) -> PathBuf {
    path.to_owned()
}

/// 在文件管理器中展示的客户端位置。
pub fn location(exe: &Path) -> PathBuf {
    exe.parent().unwrap_or(exe).to_owned()
}

/// 已登记和默认安装位置下的主程序候选路径。
pub fn candidates() -> Vec<PathBuf> {
    roots().into_iter().map(|dir| dir.join(EXE)).collect()
}

/// NSIS 的 /UPDATE 根据当前用户的卸载记录确定覆盖目录。
pub fn installed_launcher() -> bool {
    let Ok(key) = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\DSH Launcher")
    else {
        return false;
    };
    let Ok(exe) = env::current_exe() else {
        return false;
    };
    let Some(dir) = exe.parent() else {
        return false;
    };
    let get = |name: &str| key.get_value::<String, _>(name).unwrap_or_default();
    let matches =
        |key: &str, path: &Path| get(key).eq_ignore_ascii_case(&format!("\"{}\"", path.display()));
    exe.file_name()
        .is_some_and(|name| name.eq_ignore_ascii_case("dsh-launcher.exe"))
        && get("MainBinaryName").eq_ignore_ascii_case("dsh-launcher.exe")
        && matches("InstallLocation", dir)
        && matches("UninstallString", &dir.join("uninstall.exe"))
        && dir.join("uninstall.exe").is_file()
}

/// 系统管理共享图标的生命周期，窗口隐藏到托盘后仍可复用。
fn taskbar_icon(window: &tauri::WebviewWindow) -> Option<(HWND, isize)> {
    let hwnd = window.hwnd().ok()?.0;
    let instance = unsafe { GetWindowLongPtrW(hwnd, GWLP_HINSTANCE) };
    if instance == 0 {
        return None;
    }
    let icon = unsafe {
        LoadImageW(
            instance as _,
            tauri::utils::platform::WINDOWS_APP_ICON_RESOURCE_ID as *const u16,
            IMAGE_ICON,
            0,
            0,
            LR_DEFAULTSIZE | LR_SHARED,
        )
    };
    (!icon.is_null()).then_some((hwnd, icon as isize))
}

/// 首次显示前绑定任务栏大图标，保留 Tauri 管理的窗口小图标。
pub fn set_taskbar_icon(app: &tauri::AppHandle) {
    use tauri::Manager;
    if let Some((hwnd, icon)) = app
        .get_webview_window("main")
        .as_ref()
        .and_then(taskbar_icon)
    {
        unsafe { SendMessageW(hwnd, WM_SETICON, ICON_BIG as usize, icon) };
    }
}

#[cfg(feature = "smoke")]
pub fn taskbar_icon_matches(window: &tauri::WebviewWindow) -> bool {
    use windows_sys::Win32::UI::WindowsAndMessaging::WM_GETICON;
    taskbar_icon(window).is_some_and(|(hwnd, icon)| unsafe {
        SendMessageW(hwnd, WM_GETICON, ICON_BIG as usize, 0) == icon
    })
}

/// 打包后的前端页面来源。
pub fn app_page(url: &url::Url) -> bool {
    url.host_str() == Some("tauri.localhost")
}

/// 应用事件循环的平台事件。Windows 的窗口与托盘事件由窗口回调处理。
pub fn run_event(_app: &tauri::AppHandle, _event: tauri::RunEvent) {}

/// 启动客户端的命令。追加的参数传给客户端，进程随客户端退出。
pub fn client_command(exe: &Path) -> Command {
    Command::new(exe)
}

pub fn hidden(file: &Path) -> Command {
    let mut child = Command::new(file);
    child.creation_flags(CREATE_NO_WINDOW);
    child
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}

pub fn confirm(text: &str) -> bool {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        MessageBoxW, IDYES, MB_DEFBUTTON2, MB_ICONWARNING, MB_SETFOREGROUND, MB_YESNO,
    };
    unsafe {
        MessageBoxW(
            null_mut(),
            wide(text).as_ptr(),
            wide(APP).as_ptr(),
            MB_YESNO | MB_ICONWARNING | MB_DEFBUTTON2 | MB_SETFOREGROUND,
        ) == IDYES
    }
}

pub fn open(file: &str) -> Result<()> {
    let code = unsafe { ShellExecuteW(null_mut(), null(), wide(file).as_ptr(), null(), null(), 1) };
    ensure!((code as usize) > 32, "folderUnavailable");
    Ok(())
}

fn roots() -> Vec<PathBuf> {
    let mut found = Vec::new();
    if let Ok(key) = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Uninstall")
    {
        for sub in key
            .enum_keys()
            .flatten()
            .filter_map(|k| key.open_subkey(k).ok())
        {
            let label: String = sub.get_value("DisplayName").unwrap_or_default();
            if label.contains("DeepSeek") && label.contains("Harness") {
                if let Ok(dir) = sub.get_value::<String, _>("InstallLocation") {
                    found.push(dir.into())
                }
            }
        }
    }
    for base in ["LOCALAPPDATA", "ProgramFiles"]
        .into_iter()
        .filter_map(env::var_os)
        .map(PathBuf::from)
    {
        found.push(base.join("Programs/DeepSeek Harness"));
        found.push(base.join("DeepSeek Harness"));
    }
    found
}

/// 同时检查可执行文件名和路径。无法读取进程时保持只读。
pub fn running(exe: &Path) -> Result<bool> {
    let mut unknown = false;
    let mut matched = false;
    unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        ensure!(snapshot != INVALID_HANDLE_VALUE, "unknownProcess");
        let mut entry: PROCESSENTRY32W = std::mem::zeroed();
        entry.dwSize = std::mem::size_of_val(&entry) as u32;
        let mut exists = Process32FirstW(snapshot, &mut entry);
        while exists != 0 {
            let name = String::from_utf16_lossy(&entry.szExeFile);
            if name
                .trim_end_matches('\0')
                .eq_ignore_ascii_case("DeepSeek Harness.exe")
            {
                let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, entry.th32ProcessID);
                let mut full = vec![0u16; 32768];
                let mut count = full.len() as u32;
                if handle.is_null()
                    || QueryFullProcessImageNameW(handle, 0, full.as_mut_ptr(), &mut count) == 0
                {
                    unknown = true
                } else {
                    let file = String::from_utf16_lossy(&full[..count as usize]);
                    matched = file.eq_ignore_ascii_case(&exe.to_string_lossy())
                        || crate::desktop::inspect(Path::new(&file)).is_some();
                }
                if !handle.is_null() {
                    CloseHandle(handle);
                }
                if matched {
                    break;
                }
            }
            exists = Process32NextW(snapshot, &mut entry);
        }
        CloseHandle(snapshot);
    }
    ensure!(matched || !unknown, "unknownProcess");
    Ok(matched)
}

pub fn login() -> bool {
    RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(RUN)
        .ok()
        .and_then(|key| key.get_value::<String, _>(APP).ok())
        .is_some_and(|s| {
            s.trim_matches('"')
                .eq_ignore_ascii_case(&env::current_exe().unwrap_or_default().to_string_lossy())
        })
}
pub fn set_login(enabled: bool) -> Result<()> {
    ensure!(!cfg!(feature = "smoke"), "loginFailed");
    let (key, _) = RegKey::predef(HKEY_CURRENT_USER).create_subkey(RUN)?;
    if enabled {
        key.set_value(APP, &format!("\"{}\"", env::current_exe()?.display()))?;
    } else if login() {
        key.delete_value(APP)?;
    }
    ensure!(login() == enabled, "loginFailed");
    Ok(())
}

/// Windows 的执行状态属于调用线程。
pub fn wake_thread(rx: std::sync::mpsc::Receiver<bool>) {
    while let Ok(on) = rx.recv() {
        unsafe {
            SetThreadExecutionState(ES_CONTINUOUS | if on { ES_SYSTEM_REQUIRED } else { 0 });
        }
    }
}

/// DPAPI 以当前 Windows 账户加密和解密。
pub fn protect(data: &[u8], encrypt: bool) -> Result<Vec<u8>> {
    let input = CRYPT_INTEGER_BLOB {
        cbData: data.len().try_into()?,
        pbData: data.as_ptr().cast_mut(),
    };
    unsafe {
        let mut output: CRYPT_INTEGER_BLOB = std::mem::zeroed();
        let ok = if encrypt {
            CryptProtectData(
                &input,
                null(),
                null(),
                null(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        } else {
            CryptUnprotectData(
                &input,
                null_mut(),
                null(),
                null(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        };
        ensure!(ok != 0, "invalidBackup");
        let result = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
        LocalFree(output.pbData.cast());
        Ok(result)
    }
}

/// 官方安装包为 NSIS 程序，由 DeepSeek 签名。返回安装包内的产品版本。
pub fn client_package(file: &Path, marker: bool) -> Result<String> {
    ensure!(marker, "wrongInstaller");
    authenticode::client_version(file)
}

/// 官方安装器自行处理已有安装。
pub fn install_conflict() -> bool {
    false
}

/// 运行官方安装器并等待其结束。
pub fn install_client(setup: &Path) -> Result<()> {
    let status = Command::new(setup)
        .current_dir(setup.parent().unwrap())
        .status()
        .map_err(|_| anyhow!("installerFailed"))?;
    ensure!(status.success(), "installerFailed");
    Ok(())
}

/// 官方内置更新可由启动器停用。更新源位于安装目录。
pub const NATIVE_UPDATE_SWITCH: bool = true;
/// 安装版支持原地更新和退出时安装。
pub const IN_PLACE_UPDATE: bool = true;

/// 启动器发布附件的文件名。
pub fn launcher_asset(version: &Version) -> String {
    format!("DSH-Launcher-Setup-{version}-win-x64.exe")
}

/// 启动器安装包为 NSIS 程序，产品名与版本须与发布一致。未签名的安装包可通过。
pub fn launcher_package(file: &Path, version: &str, marker: bool) -> Result<()> {
    ensure!(marker, "launcherInvalid");
    let actual = authenticode::launcher_version(file).context("launcherInvalid")?;
    ensure!(actual == version, "launcherInvalid");
    Ok(())
}

/// 只读共享打开，安装器进程创建前文件不可改写。
pub fn open_shared(file: &Path) -> std::io::Result<File> {
    OpenOptions::new().read(true).share_mode(1).open(file)
}

/// 已安装时使用 NSIS 原地更新参数。未安装时打开安装向导。
pub fn update_launcher(setup: &Path, installed: bool, restart: bool) -> Result<()> {
    Command::new(setup)
        .args(update_arguments(installed, restart))
        .current_dir(setup.parent().unwrap())
        .spawn()?;
    Ok(())
}

pub fn update_arguments(installed: bool, restart: bool) -> Vec<&'static str> {
    if !installed {
        return vec![];
    }
    let mut args = vec!["/UPDATE", "/P"];
    if restart {
        args.push("/R");
    }
    args
}

fn proxy_endpoint(dest: &url::Url, servers: &str, exceptions: &str) -> Option<(String, u16)> {
    if crate::proxy::bypass(dest.host_str()?, exceptions) {
        return None;
    }
    for server in servers.split([';', ' ']).filter(|s| !s.is_empty()) {
        let target = match server.split_once('=') {
            Some((kind, endpoint)) if kind == dest.scheme() => endpoint,
            Some(_) => continue,
            None => server,
        };
        let url =
            url::Url::parse(&format!("http://{}", target.trim_start_matches("http://"))).ok()?;
        return Some((url.host_str()?.to_owned(), url.port_or_known_default()?));
    }
    None
}

/// WinHTTP 对每个目标解析系统代理、PAC 和绕过列表。
pub fn system_proxy(dest: &str) -> Option<(String, u16)> {
    use windows_sys::Win32::{Foundation::GlobalFree, Networking::WinHttp::*};
    unsafe fn string(p: *mut u16) -> String {
        if p.is_null() {
            return String::new();
        }
        let mut len = 0;
        while *p.add(len) != 0 {
            len += 1;
        }
        String::from_utf16_lossy(std::slice::from_raw_parts(p, len))
    }
    let url = url::Url::parse(dest).ok()?;
    unsafe {
        let mut ie: WINHTTP_CURRENT_USER_IE_PROXY_CONFIG = std::mem::zeroed();
        if WinHttpGetIEProxyConfigForCurrentUser(&mut ie) == 0 {
            return None;
        }
        let mut servers = string(ie.lpszProxy);
        let mut bypass = string(ie.lpszProxyBypass);
        if ie.fAutoDetect != 0 || !ie.lpszAutoConfigUrl.is_null() {
            let session = WinHttpOpen(
                wide(APP).as_ptr(),
                WINHTTP_ACCESS_TYPE_NO_PROXY,
                null(),
                null(),
                0,
            );
            if !session.is_null() {
                let mut opts: WINHTTP_AUTOPROXY_OPTIONS = std::mem::zeroed();
                if !ie.lpszAutoConfigUrl.is_null() {
                    opts.dwFlags = WINHTTP_AUTOPROXY_CONFIG_URL;
                    opts.lpszAutoConfigUrl = ie.lpszAutoConfigUrl;
                } else {
                    opts.dwFlags = WINHTTP_AUTOPROXY_AUTO_DETECT;
                    opts.dwAutoDetectFlags =
                        WINHTTP_AUTO_DETECT_TYPE_DHCP | WINHTTP_AUTO_DETECT_TYPE_DNS_A;
                }
                let mut result: WINHTTP_PROXY_INFO = std::mem::zeroed();
                if WinHttpGetProxyForUrl(session, wide(dest).as_ptr(), &mut opts, &mut result) != 0
                {
                    servers = string(result.lpszProxy);
                    bypass = string(result.lpszProxyBypass);
                    GlobalFree(result.lpszProxy.cast());
                    GlobalFree(result.lpszProxyBypass.cast());
                }
                WinHttpCloseHandle(session);
            }
        }
        for p in [ie.lpszAutoConfigUrl, ie.lpszProxy, ie.lpszProxyBypass] {
            GlobalFree(p.cast());
        }
        proxy_endpoint(&url, &servers, &bypass)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unsigned_client_reports_windows_status() {
        let home = tempfile::tempdir().unwrap();
        let file = home.path().join("未签名.part");
        std::fs::copy(env::current_exe().unwrap(), &file).unwrap();
        let error = client_package(&file, true).unwrap_err();
        assert_eq!(error.to_string(), "badSignature");
        assert_eq!(
            crate::platform::verification_detail(&error).as_deref(),
            Some("WinVerifyTrust (0x800B0100)")
        );
        let marker = client_package(&file, false).unwrap_err();
        assert_eq!(marker.to_string(), "wrongInstaller");
        assert!(crate::platform::verification_detail(&marker).is_none());
    }

    #[test]
    #[ignore = "requires DSH_INSTALLER_FIXTURE, never runs the installer"]
    fn signed_windows_installer() {
        use std::io::{Read, Seek, SeekFrom, Write};
        let file = PathBuf::from(env::var_os("DSH_INSTALLER_FIXTURE").unwrap());
        let release = crate::installer::verify(&file, None, "").unwrap();
        let home = tempfile::tempdir().unwrap();
        let part = home.path().join("下载缓存 & test.part");
        std::fs::copy(&file, &part).unwrap();
        assert_eq!(client_package(&part, true).unwrap(), release.version);
        let mut copy = OpenOptions::new()
            .read(true)
            .write(true)
            .open(&part)
            .unwrap();
        let mut byte = [0];
        copy.seek(SeekFrom::Start(4096)).unwrap();
        copy.read_exact(&mut byte).unwrap();
        copy.seek(SeekFrom::Start(4096)).unwrap();
        copy.write_all(&[byte[0] ^ 1]).unwrap();
        drop(copy);
        let error = client_package(&part, true).unwrap_err();
        assert_eq!(error.to_string(), "badSignature");
        assert_eq!(
            crate::platform::verification_detail(&error).as_deref(),
            Some("WinVerifyTrust (0x80096010)")
        );
    }

    #[test]
    #[ignore = "requires DSH_LAUNCHER_FIXTURE, never runs the installer"]
    fn launcher_windows_installer() {
        let file = PathBuf::from(env::var_os("DSH_LAUNCHER_FIXTURE").unwrap());
        let _lock = open_shared(&file).unwrap();
        launcher_package(&file, env!("CARGO_PKG_VERSION"), true).unwrap();
        assert!(launcher_package(&file, "0.0.0", true).is_err());
        let error = client_package(&file, true).unwrap_err();
        assert_eq!(error.to_string(), "badSignature");
    }

    #[test]
    fn nsis_modes() {
        assert_eq!(update_arguments(true, true), ["/UPDATE", "/P", "/R"]);
        assert_eq!(update_arguments(true, false), ["/UPDATE", "/P"]);
        assert!(update_arguments(false, true).is_empty());
    }
}
