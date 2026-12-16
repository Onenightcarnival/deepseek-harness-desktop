use crate::{config::Paths, desktop};
use anyhow::{ensure, Result};
use std::{env, path::PathBuf};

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
