use std::{
    process::Child,
    thread::sleep,
    time::{Duration, Instant},
};
use windows::{
    core::{w, PCWSTR},
    Win32::{
        Foundation::HWND,
        System::Com::{
            CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER,
            COINIT_MULTITHREADED,
        },
        UI::{
            Accessibility::{
                CUIAutomation, IUIAutomation, IUIAutomationElement, IUIAutomationInvokePattern,
                TreeScope_Descendants, UIA_AutomationIdPropertyId, UIA_ButtonControlTypeId,
                UIA_InvokePatternId,
            },
            WindowsAndMessaging::{
                FindWindowExW, GetWindowLongPtrW, GetWindowThreadProcessId, IsWindowVisible,
                GWL_STYLE, WS_MAXIMIZEBOX,
            },
        },
    },
};

/// 仅跟踪本次启动的首个可见窗口。工作区出现后不再处理登录和会话失效提示。
fn first_window(child: &mut Child) -> Option<HWND> {
    let deadline = Instant::now() + Duration::from_secs(30);
    while Instant::now() < deadline && child.try_wait().ok()?.is_none() {
        let mut previous = None;
        unsafe {
            while let Ok(hwnd) =
                FindWindowExW(None, previous, w!("Chrome_WidgetWin_1"), PCWSTR::null())
            {
                previous = Some(hwnd);
                let mut owner = 0;
                GetWindowThreadProcessId(hwnd, Some(&mut owner));
                if owner == child.id() && IsWindowVisible(hwnd).as_bool() {
                    return Some(hwnd);
                }
            }
        }
        sleep(Duration::from_millis(100));
    }
    None
}

fn can_maximize(hwnd: HWND) -> bool {
    unsafe { GetWindowLongPtrW(hwnd, GWL_STYLE) as u32 & WS_MAXIMIZEBOX.0 != 0 }
}

struct Welcome {
    automation: IUIAutomation,
    window: IUIAutomationElement,
}

impl Welcome {
    fn button(&self, id: &str, enabled: bool) -> Option<IUIAutomationElement> {
        unsafe {
            let condition = self
                .automation
                .CreatePropertyCondition(UIA_AutomationIdPropertyId, &id.into())
                .ok()?;
            let button = self
                .window
                .FindFirst(TreeScope_Descendants, &condition)
                .ok()?;
            (button.CurrentControlType().ok()? == UIA_ButtonControlTypeId
                && button.CurrentIsEnabled().ok()?.as_bool() == enabled
                && !button.CurrentIsOffscreen().ok()?.as_bool())
            .then_some(button)
        }
    }

    fn invoke_after(&self, marker: &str, enabled: bool, id: &str) -> Option<()> {
        for _ in 0..20 {
            if self.button(marker, enabled).is_some() {
                return unsafe {
                    self.button(id, true)?
                        .GetCurrentPatternAs::<IUIAutomationInvokePattern>(UIA_InvokePatternId)
                        .ok()?
                        .Invoke()
                        .ok()
                };
            }
            sleep(Duration::from_millis(50));
        }
        None
    }

    fn skip(hwnd: HWND, pid: u32) -> Option<()> {
        unsafe {
            let automation: IUIAutomation =
                CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER).ok()?;
            let window = automation.ElementFromHandle(hwnd).ok()?;
            if window.CurrentProcessId().ok()? as u32 != pid {
                return None;
            }
            let page = Self { automation, window };
            page.invoke_after("sign-in", true, "api-key")?;
            page.invoke_after("save-key", false, "skip-key")
        }
    }
}

/// Windows UI Automation 只调用欢迎页的「添加 API Key」和「稍后配置」。
pub fn skip_welcome(child: &mut Child) {
    let Some(hwnd) = first_window(child) else {
        return;
    };
    if can_maximize(hwnd) {
        return;
    }
    unsafe {
        if CoInitializeEx(None, COINIT_MULTITHREADED).is_ok() {
            let _ = Welcome::skip(hwnd, child.id());
            CoUninitialize();
        }
    }
}

#[test]
#[ignore = "requires an isolated Windows Desktop executable and an interactive session"]
fn welcome_to_workspace() {
    use std::{env, fs, path::PathBuf, process::Command};
    let exe = PathBuf::from(env::var_os("LAUNCHER_TEST_EXE").unwrap());
    assert!(crate::desktop::inspect(&exe).is_some());
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let mut cmd = Command::new(&exe);
    for key in ["DSH_HOME", "APPDATA", "LOCALAPPDATA", "USERPROFILE"] {
        fs::create_dir(root.join(key)).unwrap();
        cmd.env(key, root.join(key));
    }
    let mut child = cmd
        .current_dir(exe.parent().unwrap())
        .arg(format!(
            "--user-data-dir={}",
            root.join("profile").display()
        ))
        .arg("--proxy-server=http://127.0.0.1:9")
        .env("DSH_TELEMETRY_DISABLED", "1")
        .env("HTTP_PROXY", "http://127.0.0.1:9")
        .env("HTTPS_PROXY", "http://127.0.0.1:9")
        .env("NO_PROXY", "localhost,127.0.0.1,::1")
        .env_remove("DEEPSEEK_API_KEY")
        .env_remove("ANTHROPIC_API_KEY")
        .env_remove("OPENAI_API_KEY")
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .unwrap();
    let welcome = first_window(&mut child);
    skip_welcome(&mut child);
    sleep(Duration::from_secs(1));
    let workspace = first_window(&mut child);
    let entered = workspace.is_some_and(can_maximize) && welcome != workspace;
    let _ = child.kill();
    let _ = child.wait();
    assert!(
        welcome.is_some() && entered,
        "welcome={welcome:?} workspace={workspace:?}"
    );
}
