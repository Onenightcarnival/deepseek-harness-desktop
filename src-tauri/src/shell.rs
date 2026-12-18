use crate::{config, Host};
use anyhow::Result;
use serde_json::Value;
use std::sync::{atomic::Ordering::SeqCst, Arc};
use tauri::{
    menu::{Menu, MenuEvent, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, Theme, WindowEvent,
};

pub fn confirm(kind: &str, zh: bool) -> bool {
    let text=match (kind,zh){
        ("logs",true)=>"开启会话日志上传？使用官方模型 API 时，客户端可能补传关闭期间的会话记录。",
        ("logs",false)=>"Enable session log uploads? The official model API may also receive events recorded while uploads were off.",
        ("build",true)=>"允许所有依赖运行构建脚本？当前和将来的直接与间接依赖都可在本机执行代码，直到手动关闭。",
        ("build",false)=>"Allow all build scripts? Current and future dependencies, including indirect ones, can run local code until disabled.",
        ("replace",true)=>"「应用程序」中的 DeepSeek Harness 不是官方客户端。安装会替换它，用户数据保留在原位置。继续安装？",
        ("replace",false)=>"DeepSeek Harness in Applications is not the official Desktop. Installation replaces it and keeps user data in place. Continue?",
        ("quit",true)=>"退出后，使用此代理的客户端将断开网络连接。仍要退出？",
        ("quit",false)=>"Quitting disconnects clients using this proxy. Quit anyway?",
        _=>return false
    };
    crate::platform::confirm(text)
}

pub fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn preferences(app: &AppHandle, g: &Value) -> Result<()> {
    let theme = match g["theme"].as_str() {
        Some("dark") => Some(Theme::Dark),
        Some("light") => Some(Theme::Light),
        _ => None,
    };
    app.set_theme(theme);
    if let Some(win) = app.get_webview_window("main") {
        win.set_theme(theme)?;
    }
    if g["trayIcon"] != true {
        app.remove_tray_by_id("launcher");
        return Ok(());
    }
    let zh = config::zh(g);
    let open = MenuItem::with_id(
        app,
        "open",
        if zh {
            "打开启动器"
        } else {
            "Open Launcher"
        },
        true,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(
        app,
        "quit",
        if zh { "退出" } else { "Quit" },
        true,
        None::<&str>,
    )?;
    let menu = Menu::with_items(app, &[&open, &quit])?;
    if let Some(tray) = app.tray_by_id("launcher") {
        tray.set_menu(Some(menu))?;
    } else {
        TrayIconBuilder::with_id("launcher")
            .icon(app.default_window_icon().unwrap().clone())
            .tooltip("DSH Launcher")
            .menu(&menu)
            .show_menu_on_left_click(false)
            .on_tray_icon_event(|tray, ev| {
                if matches!(
                    ev,
                    TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    }
                ) {
                    show(tray.app_handle())
                }
            })
            .build(app)?;
    }
    Ok(())
}

fn exit(app: &AppHandle, host: &Arc<Host>) {
    if host.busy.load(SeqCst) || host.installer.active() || host.update.active() {
        show(app);
        return;
    }
    if host.managed.load(SeqCst) && !confirm("quit", config::zh(&host.general())) {
        return;
    }
    if !host.update.deferred() {
        app.exit(0);
        return;
    }
    if host.busy.swap(true, SeqCst) {
        return;
    }
    let app = app.clone();
    let host = host.clone();
    tauri::async_runtime::spawn_blocking(move || {
        if host.update.install(&app, false).is_err() {
            host.busy.store(false, SeqCst);
            show(&app);
        }
    });
}

/// 托盘菜单和系统退出请求的统一入口。
pub fn quit(app: &AppHandle) {
    exit(app, &app.state::<Arc<Host>>())
}

pub fn menu_event(app: &AppHandle, event: MenuEvent) {
    match event.id.as_ref() {
        "open" => show(app),
        "quit" => quit(app),
        _ => (),
    }
}

pub fn window_event(window: &tauri::Window, event: &WindowEvent) {
    let Some(host) = window.try_state::<Arc<Host>>() else {
        return;
    };
    let g = host.general();
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            if g["trayIcon"] == true
                && (g["closeToTray"] == true
                    || host.managed.load(SeqCst)
                    || host.busy.load(SeqCst)
                    || host.installer.active()
                    || host.update.active()
                    || (host.launched.load(SeqCst) && g["keepAwake"] == true))
            {
                let _ = window.hide();
            } else {
                exit(window.app_handle(), &host);
            }
        }
        WindowEvent::Resized(_)
            if g["minimizeToTray"] == true && window.is_minimized().unwrap_or_default() =>
        {
            let _ = window.hide();
        }
        _ => (),
    }
}
