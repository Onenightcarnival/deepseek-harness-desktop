use anyhow::{anyhow, bail, ensure, Result};
use std::{
    env,
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::Command,
    ptr::{null, null_mut},
};
use windows_sys::Win32::{
    Foundation::{CloseHandle, LocalFree, INVALID_HANDLE_VALUE},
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

pub fn roots() -> Vec<PathBuf> {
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

pub fn dpapi(data: &[u8], encrypt: bool) -> Result<Vec<u8>> {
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

pub fn signature(file: &Path) -> Result<serde_json::Value> {
    let shell = PathBuf::from(env::var_os("SystemRoot").ok_or_else(|| anyhow!("verifyFailed"))?)
        .join("System32/WindowsPowerShell/v1.0/powershell.exe");
    let script = r#"$ErrorActionPreference='Stop'
$file=$env:DSH_LAUNCHER_SETUP
$sig=Get-AuthenticodeSignature -LiteralPath $file
$info=(Get-Item -LiteralPath $file).VersionInfo
$name=if ($sig.SignerCertificate) { $sig.SignerCertificate.GetNameInfo("SimpleName",$false) } else { "" }
@{valid=($sig.Status -eq "Valid");status=$sig.Status.ToString();signer=$name;product=$info.ProductName;version=$info.ProductVersion} | ConvertTo-Json -Compress"#;
    let out = hidden(&shell)
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .env("DSH_LAUNCHER_SETUP", file)
        .env("PSModulePath", shell.parent().unwrap().join("Modules"))
        .output()?;
    if !out.status.success() {
        bail!("verifyFailed")
    }
    Ok(serde_json::from_slice(&out.stdout)?)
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
