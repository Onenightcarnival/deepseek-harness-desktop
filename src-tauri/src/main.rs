#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod catalog;
mod config;
mod desktop;
mod installer;
mod platform;
mod proxy;
mod shell;
#[cfg(feature = "smoke")]
mod smoke;
mod updater;

use anyhow::{anyhow, bail, ensure, Result};
use config::Paths;
use desktop::Client;
use serde_json::{json, Value};
use std::{
    path::Path,
    sync::{
        atomic::{AtomicBool, Ordering::SeqCst},
        mpsc, Arc, Mutex,
    },
};
use tauri::{AppHandle, Manager};

/// 可安装皮肤与内嵌包一一对应。
fn skin_archive(scene: &str) -> Option<&'static [u8]> {
    match scene {
        "lookback" => Some(include_bytes!("../../staging/skins/lookback.tgz")),
        "strait" => Some(include_bytes!("../../staging/skins/strait.tgz")),
        "frost" => Some(include_bytes!("../../staging/skins/frost.tgz")),
        "graphite" => Some(include_bytes!("../../staging/skins/graphite.tgz")),
        "journal" => Some(include_bytes!("../../staging/skins/journal.tgz")),
        _ => None,
    }
}

struct Host {
    paths: Paths,
    settings: Mutex<Value>,
    client: Mutex<Option<Client>>,
    proxy: proxy::Proxy,
    installer: Arc<installer::Installer>,
    update: updater::Updater,
    busy: AtomicBool,
    launched: AtomicBool,
    managed: AtomicBool,
    wake: mpsc::Sender<bool>,
}

fn string(v: &Value) -> Result<&str> {
    v.as_str().ok_or_else(|| anyhow!("Forbidden"))
}
fn boolean(v: &Value) -> Result<bool> {
    v.as_bool().ok_or_else(|| anyhow!("Forbidden"))
}

impl Host {
    fn new(paths: Paths) -> Result<Self> {
        let settings = paths.load()?;
        let proxy = proxy::Proxy::start(paths.proxy(&settings["proxy"])?)?;
        let installer = Arc::new(installer::Installer::new(&paths.data));
        let update = updater::Updater::new(&paths.data);
        let (wake, rx) = mpsc::channel();
        std::thread::spawn(move || platform::wake_thread(rx));
        Ok(Self {
            paths,
            settings: Mutex::new(settings),
            client: Mutex::new(None),
            proxy,
            installer,
            update,
            busy: AtomicBool::new(false),
            launched: AtomicBool::new(false),
            managed: AtomicBool::new(false),
            wake,
        })
    }
    /// 平台不支持停用时，官方内置更新视为开启。
    fn native_updates(settings: &Value) -> bool {
        !platform::NATIVE_UPDATE_SWITCH || settings["nativeUpdates"] == true
    }
    fn general(&self) -> Value {
        self.settings.lock().unwrap()["general"].clone()
    }
    fn sync_wake(&self) {
        let _ = self
            .wake
            .send(self.launched.load(SeqCst) && self.general()["keepAwake"] == true);
    }
    fn current(&self) -> Result<Client> {
        self.client
            .lock()
            .unwrap()
            .clone()
            .filter(|c| c.current())
            .ok_or_else(|| anyhow!("refresh"))
    }
    fn save(&self, app: &AppHandle, changes: Value) -> Result<()> {
        let before = self.settings.lock().unwrap().clone();
        let mut after = before.clone();
        for (key, value) in changes.as_object().ok_or_else(|| anyhow!("Forbidden"))? {
            match key.as_str() {
                "general" => after[key] = config::general(value),
                "proxy" | "migrationDone" | "exe" | "nativeUpdates" | "migrationVisible" => {
                    after[key] = value.clone()
                }
                "installSource" => after[key] = json!(installer::Source::parse(value)),
                _ => bail!("Forbidden"),
            }
        }
        let proxy = if before["proxy"] != after["proxy"] {
            Some(self.paths.proxy(&after["proxy"])?)
        } else {
            None
        };
        let logged = before["general"]["openAtLogin"] == true;
        let login = after["general"]["openAtLogin"] == true;
        if logged != login {
            platform::set_login(login).map_err(|_| anyhow!("loginFailed"))?;
        }
        if let Err(e) = self.paths.save(&after) {
            if logged != login {
                let _ = platform::set_login(logged);
            }
            return Err(e);
        }
        if let Some(p) = proxy {
            self.proxy.replace(p);
        }
        let changed = before["general"] != after["general"];
        *self.settings.lock().unwrap() = after;
        if changed {
            shell::preferences(app, &self.general())?;
            self.sync_wake();
        }
        Ok(())
    }
    fn featured(
        &self,
        client: &Client,
        by: &str,
        key: &str,
        expected: Option<&str>,
    ) -> Result<Option<String>> {
        let data = catalog::catalog(&self.proxy, &self.paths, &client.version, false)?;
        let version = string(&data["compatible"]["version"]).map_err(|_| anyhow!("noMatch"))?;
        ensure!(expected.is_none_or(|v| v == version), "refresh");
        let entries = &data["packages"];
        let row = entries
            .as_array()
            .and_then(|rows| rows.iter().find(|r| r[by] == key))
            .ok_or_else(|| anyhow!("noMatch"))?;
        if row["kind"] == "file" {
            ensure!(by == "id", "invalidPackage");
            if let Some(path) = rfd::FileDialog::new()
                .set_file_name(string(&row["asset"]["name"])?)
                .save_file()
            {
                catalog::download(&self.proxy, &self.paths, row, Some(path.clone()))?;
                if let Some(dir) = path.parent() {
                    platform::open(&dir.to_string_lossy())?;
                }
            }
            return Ok(None);
        }
        client.guard()?;
        catalog::conflict(row, entries, &self.paths.home)?;
        let file = catalog::download(&self.proxy, &self.paths, row, None)?;
        client.guard()?;
        catalog::conflict(row, entries, &self.paths.home)?;
        Ok(Some(format!(
            "file:{}",
            file.to_string_lossy().replace('\\', "/")
        )))
    }
    fn worker(&self, app: &AppHandle, client: &Client, action: &str, args: Value) -> Result<Value> {
        let s = self.settings.lock().unwrap().clone();
        let migration = matches!(
            action,
            "migrationScan" | "migrationApply" | "migrationRestore"
        );
        let zh = config::zh(&s["general"]);
        let proxy = if migration {
            s["proxy"].clone()
        } else {
            json!({"mode":self.proxy.config()["mode"]})
        };
        let request = json!({
            "action":action,"args":args,"client":client,"port":self.proxy.port,
            "home":self.paths.home,"legacy":self.paths.legacy,"userData":self.paths.data,
            "settings":{"general":s["general"],"proxy":proxy,"migrationDone":s["migrationDone"]==true},
            "nativeUpdates":Self::native_updates(&s)
        });
        client.worker(request, |op, data| {
            match op {
                "guard" => client.guard()?,
                "confirmBuild" if action == "environmentApply" => {
                    return Ok(json!(shell::confirm("build", zh)))
                }
                "confirmLog" if action == "saveDesktopSetting" => {
                    return Ok(json!(shell::confirm("logs", zh)))
                }
                "updates" if action == "saveDesktopSetting" => {
                    self.save(app, json!({"nativeUpdates":boolean(data)?}))?
                }
                "settings" if matches!(action, "migrationApply" | "migrationRestore") => {
                    ensure!(
                        data.as_object().is_some_and(|m| m
                            .keys()
                            .all(|k| matches!(k.as_str(), "migrationDone" | "general" | "proxy"))),
                        "Forbidden"
                    );
                    self.save(app, data.clone())?
                }
                "skin" if action == "setSkinTheme" => {
                    use sha2::{Digest, Sha256};
                    let bytes = skin_archive(string(data)?).ok_or_else(|| anyhow!("Forbidden"))?;
                    let file = config::safe(
                        &self.paths.home,
                        &format!("skins/whalesong-{:x}.tgz", Sha256::digest(bytes)),
                    )?;
                    config::write(&file, bytes)?;
                    return Ok(json!(format!(
                        "file:{}",
                        file.to_string_lossy().replace('\\', "/")
                    )));
                }
                "featured" if action == "migrationApply" => {
                    return Ok(json!(self.featured(client, "name", string(data)?, None)?))
                }
                "normalize" if migration => return proxy::normalize(data),
                "encode" if migration => return config::encoded(data),
                "decode" if migration => return self.paths.proxy(data),
                "seal" if migration => return Ok(json!(config::seal(string(data)?)?)),
                "unseal" if migration => {
                    return Ok(json!(String::from_utf8(self.paths.unseal(string(data)?)?)?))
                }
                _ => bail!("Forbidden"),
            }
            Ok(Value::Null)
        })
    }

    fn status(&self, app: &AppHandle) -> Result<Value> {
        let settings = self.settings.lock().unwrap().clone();
        let mut selected = self.current().ok();
        if selected.is_none() {
            #[cfg(not(feature = "smoke"))]
            {
                selected = desktop::detect(&settings["exe"]);
            }
            #[cfg(feature = "smoke")]
            {
                selected = smoke::client();
            }
            *self.client.lock().unwrap() = selected.clone();
        }
        let mut state = "missing";
        let mut controls = json!({"accountMenu":false,"sessionLog":false});
        let profile = if let Some(client) = &selected {
            state = match platform::running(&client.exe) {
                Ok(true) => "running",
                Ok(false) => "ready",
                Err(_) => "unknown",
            };
            let result = self.worker(app, client, "status", json!([]))?;
            controls = result["controls"].clone();
            result["profile"].clone()
        } else {
            desktop::profile(&self.paths.home)
        };
        controls["nativeUpdates"] = json!(Self::native_updates(&settings));
        controls["nativeUpdatesFixed"] = json!(!platform::NATIVE_UPDATE_SWITCH);
        if state == "ready" {
            self.managed.store(false, SeqCst);
        }
        let detected = self.paths.detected();
        let mut proxy = self.proxy.config();
        if proxy["password"].as_str().is_some_and(|p| !p.is_empty()) {
            proxy["password"] = json!("••••••••");
        }
        Ok(json!({
            "state":state,"exe":selected.as_ref().map(|c|&c.exe),"version":selected.as_ref().map(|c|&c.version),
            "controls":controls,"profile":profile,"setup":self.installer.snapshot(),
            "launcherUpdate":self.update.snapshot(),
            "launcher":env!("CARGO_PKG_VERSION"),"platform":std::env::consts::OS,"zh":config::zh(&settings["general"]),"general":settings["general"],
            "managed":self.managed.load(SeqCst),"proxy":proxy,
            "installSource":installer::Source::parse(&settings["installSource"]),
            "migrationVisible":settings["migrationVisible"].as_bool().unwrap_or(detected),
            "migrationAlert":detected&&settings["migrationDone"]!=true
        }))
    }
    fn select(&self, app: &AppHandle, client: Client) -> Result<()> {
        self.save(app, json!({"exe":client.exe}))?;
        *self.client.lock().unwrap() = Some(client);
        Ok(())
    }
    /// 每次启动从已保存的配置恢复转发规则。客户端只接收当前回环端口。
    fn launch_proxy(&self) -> Result<Option<u16>> {
        let saved = self.paths.load()?["proxy"].take();
        let config = self.paths.proxy(&saved)?;
        let port = (config["mode"] != "none").then_some(self.proxy.port);
        self.settings.lock().unwrap()["proxy"] = saved;
        self.proxy.replace(config);
        Ok(port)
    }
    fn launch(self: &Arc<Self>, app: &AppHandle, focus: bool) -> Result<()> {
        let c = self.current()?;
        let running = platform::running(&c.exe)?;
        ensure!(
            focus == running,
            "{}",
            if running { "alreadyRunning" } else { "refresh" }
        );
        let port = self.launch_proxy()?;
        if !focus {
            self.worker(app, &c, "prepare", json!([]))?;
        }
        let mut child = c.launch(&self.paths.home, port)?;
        if !focus {
            self.launched.store(true, SeqCst);
            self.managed.store(port.is_some(), SeqCst);
            self.sync_wake();
            let skip_welcome = self.general()["skipWelcome"] == true;
            let this = self.clone();
            std::thread::spawn(move || {
                if skip_welcome {
                    platform::skip_welcome(&mut child);
                }
                let _ = child.wait();
                this.launched.store(false, SeqCst);
                this.managed.store(false, SeqCst);
                this.sync_wake();
            });
        }
        Ok(())
    }
    fn setup(self: &Arc<Self>, app: &AppHandle, op: &str) -> Result<()> {
        let client = self.client.lock().unwrap().clone();
        if let Some(c) = &client {
            ensure!(c.current(), "refresh")
        }
        let current = client.as_ref().map_or("", |c| &c.version);
        match op {
            "focus" => self.launch(app, true)?,
            "apps" => platform::open(platform::APPS)?,
            "cache" | "data" | "directory" => {
                let dir = match op {
                    "cache" => self.installer.root()?,
                    "data" => self.paths.home.clone(),
                    _ => platform::location(&self.current()?.exe),
                };
                open_folder(&dir)?
            }
            "check" | "download" | "resume" | "local" => {
                let local = if op == "local" {
                    let Some(file) = rfd::FileDialog::new()
                        .add_filter("DeepSeek Harness", platform::SETUP_FILTER)
                        .pick_file()
                    else {
                        return Ok(());
                    };
                    Some(file)
                } else {
                    None
                };
                let source =
                    installer::Source::parse(&self.settings.lock().unwrap()["installSource"]);
                self.installer.begin(
                    app.clone(),
                    self.proxy.clone(),
                    op,
                    current.into(),
                    local,
                    source,
                )?;
            }
            "pause" | "cancel" => self.installer.interrupt(app, op == "pause")?,
            "install" => self.installer.install(app, current, |path, target| {
                ensure!(
                    !platform::running(client.as_ref().map_or(Path::new(""), |c| &c.exe))?,
                    "quitBeforeInstall"
                );
                ensure!(
                    !self
                        .paths
                        .home
                        .join("backups/desktop-plugin-environment/pending.json")
                        .exists(),
                    "envPending"
                );
                if let Some(c) = client.as_ref() {
                    self.worker(app, c, "defaults", json!([]))?;
                } else {
                    desktop::initial_defaults(&self.paths)?;
                }
                ensure!(
                    !platform::install_conflict()
                        || shell::confirm("replace", config::zh(&self.general())),
                    "installerFailed"
                );
                platform::install_client(path)?;
                let installed = desktop::detect(&Value::Null)
                    .or_else(|| desktop::detect(&self.settings.lock().unwrap()["exe"]))
                    .ok_or_else(|| anyhow!("installMissing"))?;
                ensure!(
                    semver::Version::parse(&installed.version)? >= semver::Version::parse(target)?,
                    "installMissing"
                );
                self.select(app, installed.clone())?;
                if !platform::running(&installed.exe)? {
                    self.worker(app, &installed, "prepare", json!([]))?;
                }
                Ok(())
            })?,
            _ => bail!("Forbidden"),
        }
        Ok(())
    }

    fn invoke(self: &Arc<Self>, app: &AppHandle, name: &str, mut args: Value) -> Result<Value> {
        let arg = &args[0];
        match name {
            "status" => return self.status(app),
            "start" => self.launch(app, false)?,
            "setupAction" => self.setup(app, string(arg)?)?,
            "select" => {
                if let Some(file) = rfd::FileDialog::new()
                    .add_filter(desktop::EXE, platform::CLIENT_FILTER)
                    .pick_file()
                {
                    self.select(
                        app,
                        desktop::inspect(&platform::chosen(&file))
                            .ok_or_else(|| anyhow!("invalidClient"))?,
                    )?;
                }
            }
            "showMigration" => self.save(app, json!({"migrationVisible":boolean(arg)?}))?,
            "installSource" => {
                ensure!(
                    matches!(arg.as_str(), Some("github" | "official")),
                    "Forbidden"
                );
                ensure!(!self.installer.active(), "busy");
                self.save(app, json!({"installSource":arg}))?
            }
            "saveGeneral" => {
                ensure!(arg.is_object(), "Forbidden");
                self.save(app, json!({"general":arg}))?;
                let general = self.general();
                return Ok(json!({"zh":config::zh(&general),"general":general}));
            }
            "saveProxy" => {
                let mut input = arg.clone();
                if input["password"] == "••••••••" {
                    input["password"] = self.proxy.config()["password"].clone();
                }
                self.save(app, json!({"proxy":config::encoded(&input)?}))?;
            }
            "testProxy" => {
                let res = self
                    .proxy
                    .client(10, false)?
                    .get("https://registry.npmjs.org/-/ping")
                    .send()
                    .map_err(|_| anyhow!("npmUnavailable"))?;
                ensure!(res.status().is_success(), "npmUnavailable");
                return Ok(json!(format!(
                    "registry.npmjs.org · HTTP {}",
                    res.status().as_u16()
                )));
            }
            "profile" => open_folder(&self.paths.home.join("profiles/desktop"))?,
            "environmentFolder" => {
                open_folder(&self.paths.home.join("backups/desktop-plugin-environment"))?
            }
            "github" => platform::open(catalog::PROJECT)?,
            "releases" => platform::open(catalog::RELEASES)?,
            "official" => platform::open("https://www.deepseek.com/harness/")?,
            "updates" | "downloadUpdate" | "updateAction" => {
                match name {
                    "updates" => self.update.check(app, &self.proxy)?,
                    "downloadUpdate" => self.update.download(app, &self.proxy)?,
                    _ if arg == "restart" => {
                        ensure!(!self.installer.active(), "launcherBusy");
                        if !self.managed.load(SeqCst)
                            || shell::confirm("quit", config::zh(&self.general()))
                        {
                            self.update.install(app, true)?;
                        }
                    }
                    _ => self.update.choice(app, string(arg)?)?,
                }
                return Ok(self.update.snapshot());
            }
            "catalog" | "setupCompatibility" => {
                let version = if name == "catalog" {
                    self.current().ok().map(|c| c.version).unwrap_or_default()
                } else {
                    string(&self.installer.snapshot()["version"])?.to_string()
                };
                let data = catalog::catalog(&self.proxy, &self.paths, &version, arg == true)?;
                if name == "catalog" {
                    return Ok(data);
                }
                ensure!(
                    data["compatible"].is_object() || data["error"].is_null(),
                    "catalogUnavailable"
                );
                return Ok(json!({"version":version,"toolkit":data["compatible"]["version"]}));
            }
            "install" => {
                let c = self.current()?;
                if let Some(spec) =
                    self.featured(&c, "id", string(arg)?, Some(string(&args[1])?))?
                {
                    return self.worker(app, &c, "trustedSpec", json!([spec]));
                }
            }
            "local" => {
                let c = self.current()?;
                c.guard()?;
                let (kind, selection) = match string(arg)? {
                    "archive" => (
                        "file",
                        rfd::FileDialog::new()
                            .add_filter("npm", &["tgz"])
                            .pick_file(),
                    ),
                    "directory" => ("link", rfd::FileDialog::new().pick_folder()),
                    _ => bail!("invalidPackage"),
                };
                if let Some(p) = selection {
                    let spec = format!("{kind}:{}", p.to_string_lossy().replace('\\', "/"));
                    return self.worker(app, &c, "trustedSpec", json!([spec]));
                }
            }
            "saveDesktopSetting"
                if arg == "nativeUpdates"
                    && platform::NATIVE_UPDATE_SWITCH
                    && self.client.lock().unwrap().is_none() =>
            {
                self.save(app, json!({"nativeUpdates":boolean(&args[1])?}))?
            }
            "setSkinTheme" | "saveDesktopSetting" | "plugins" | "environmentApply"
            | "environmentStatus" | "migrationApply" | "migrationRestore" | "migrationScan" => {
                if name == "setSkinTheme" {
                    ensure!(
                        arg == "default" || skin_archive(string(arg)?).is_some(),
                        "Forbidden"
                    );
                }
                if name == "plugins" {
                    ensure!(arg == "add" || arg == "remove", "invalidPackage");
                }
                if name == "saveDesktopSetting" {
                    boolean(&args[1])?;
                    ensure!(
                        platform::NATIVE_UPDATE_SWITCH || arg != "nativeUpdates",
                        "Forbidden"
                    );
                    ensure!(
                        matches!(
                            arg.as_str(),
                            Some("accountMenu" | "sessionLog" | "nativeUpdates")
                        ),
                        "Forbidden"
                    );
                }
                ensure!(self.client.lock().unwrap().is_some(), "missingHint");
                return self.worker(app, &self.current()?, name, args.take());
            }
            _ => bail!("Forbidden"),
        }
        Ok(Value::Null)
    }
}

#[test]
fn launch_reapplies_saved_proxy_without_resaving() {
    let root = tempfile::tempdir().unwrap();
    let host = Host::new(Paths {
        data: root.path().join("data"),
        home: root.path().join("home"),
        legacy: root.path().join("legacy"),
    })
    .unwrap();
    assert_eq!(host.launch_proxy().unwrap(), None);
    let manual = json!({
        "mode":"manual", "host":"127.0.0.1", "port":7890,
        "login":"demo", "password":"fixture-secret", "bypass":"*.example.com"
    });
    let saved = json!({"proxy":config::encoded(&manual).unwrap()});
    host.paths.save(&saved).unwrap();
    for _ in 0..2 {
        host.proxy.replace(json!({"mode":"none"}));
        assert_eq!(host.launch_proxy().unwrap(), Some(host.proxy.port));
        assert_eq!(host.proxy.config(), proxy::normalize(&manual).unwrap());
        assert_eq!(host.paths.load().unwrap()["proxy"], saved["proxy"]);
    }
    host.paths
        .save(&json!({"proxy":{"mode":"system"}}))
        .unwrap();
    assert_eq!(host.launch_proxy().unwrap(), Some(host.proxy.port));
    assert_eq!(host.proxy.config(), json!({"mode":"system"}));
    host.paths.save(&json!({"proxy":{"mode":"none"}})).unwrap();
    assert_eq!(host.launch_proxy().unwrap(), None);
    assert_eq!(host.proxy.config(), json!({"mode":"none"}));
}

fn open_folder(path: &Path) -> Result<()> {
    ensure!(path.is_dir(), "folderUnavailable");
    platform::open(&path.to_string_lossy())
}

#[tauri::command]
async fn launcher(
    window: tauri::WebviewWindow,
    app: AppHandle,
    state: tauri::State<'_, Arc<Host>>,
    name: String,
    args: Vec<Value>,
) -> Result<Value, String> {
    if window.label() != "main" {
        return Err("Forbidden".into());
    }
    #[cfg(feature = "custom-protocol")]
    {
        let url = window.url().map_err(|_| "Forbidden".to_string())?;
        if !platform::app_page(&url) || !matches!(url.path(), "/" | "/index.html") {
            return Err("Forbidden".into());
        }
    }
    #[cfg(feature = "smoke")]
    if name == "smokeWindow" {
        return smoke::check(&window, &args[0]).map_err(|err| err.to_string());
    }
    #[cfg(feature = "smoke")]
    if name == "smokeResult" {
        let ok = args[0]["ok"] == true;
        std::fs::write(state.paths.data.join("result.json"), args[0].to_string()).unwrap();
        app.exit(if ok { 0 } else { 1 });
        return Ok(Value::Null);
    }
    let host = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let read = matches!(
            name.as_str(),
            "updates" | "downloadUpdate" | "catalog" | "setupCompatibility"
        );
        if read && host.busy.load(SeqCst) || !read && host.busy.swap(true, SeqCst) {
            return Err("busy".into());
        }
        let result = host.invoke(&app, &name, Value::Array(args));
        if !read {
            host.busy.store(false, SeqCst);
        }
        result.map_err(|e| e.to_string())
    })
    .await
    .map_err(|_| "runtimeFailed".to_string())?
}

fn main() {
    let builder = tauri::Builder::default();
    #[cfg(not(feature = "smoke"))]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
        shell::show(app)
    }));
    let result = builder
        .invoke_handler(tauri::generate_handler![launcher])
        .setup(|app| {
            #[cfg(feature = "smoke")]
            let paths = smoke::paths()?;
            #[cfg(not(feature = "smoke"))]
            let paths = Paths::new()?;
            let host = Arc::new(Host::new(paths)?);
            let general = host.general();
            app.manage(host);
            platform::set_taskbar_icon(app.handle());
            shell::preferences(app.handle(), &general)?;
            if general["startMinimized"] != true {
                shell::show(app.handle());
            }
            Ok(())
        })
        .on_window_event(shell::window_event)
        .on_menu_event(shell::menu_event)
        .on_page_load(|_webview, _payload| {
            #[cfg(feature = "smoke")]
            if _payload.event() == tauri::webview::PageLoadEvent::Finished {
                smoke::start(_webview)
            }
        })
        .build(tauri::generate_context!());
    match result {
        Ok(app) => app.run(platform::run_event),
        Err(error) => {
            rfd::MessageDialog::new()
                .set_title("DSH Launcher")
                .set_level(rfd::MessageLevel::Error)
                .set_description(error.to_string())
                .show();
            std::process::exit(1)
        }
    }
}
