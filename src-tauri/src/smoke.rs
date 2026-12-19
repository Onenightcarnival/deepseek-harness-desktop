use crate::{config::Paths, desktop};
use anyhow::{ensure, Result};
use serde_json::{json, Value};
use std::{env, path::PathBuf};
use tauri::Manager;

pub fn paths() -> Result<Paths> {
    let dir = PathBuf::from(env::var_os("DSH_TEST_ROOT").expect("test root"));
    ensure!(dir.join("fixture").is_file(), "missing fixture");
    Ok(Paths {
        home: dir.join("home"),
        data: dir.join("data"),
        legacy: dir.join("legacy"),
    })
}

pub fn client() -> Option<desktop::Client> {
    env::var_os("LAUNCHER_TEST_EXE").and_then(|s| desktop::inspect(&PathBuf::from(s)))
}

pub fn start(webview: &tauri::Webview) {
    webview
        .eval(include_str!("../../build/tauri-smoke.js"))
        .unwrap()
}

pub fn check(window: &tauri::WebviewWindow, action: &Value) -> Result<Value> {
    if action == "position" {
        let pos = window.outer_position()?;
        return Ok(json!([pos.x, pos.y]));
    }
    if action == "compact" {
        window.set_size(tauri::LogicalSize::new(790., 570.))?;
    }
    if action == "restore" {
        crate::shell::show(window.app_handle());
    }
    Ok(json!({
        "testDrag":env::var("DSH_TEST_DRAG").as_deref() == Ok("1"),
        "taskbarIcon":crate::platform::taskbar_icon_matches(window),
        "framed":window.is_decorated()?, "resizable":window.is_resizable()?,
        "minimized":window.is_minimized()?, "visible":window.is_visible()?,
    }))
}
