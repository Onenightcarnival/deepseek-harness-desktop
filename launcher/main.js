'use strict'

const { app, BrowserWindow, Menu, Tray, dialog, ipcMain, shell, net, nativeTheme, powerSaveBlocker, safeStorage } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const desktop = require('./desktop.js')
const proxy = require('./proxy.js')
const { featuredCatalog, downloadFeaturedAsset } = require('./catalog.js')
const { installPlan } = require('../featured.js')
const { preferences, chinese } = require('./preferences.js')
const { checkUpdate, projectUrl, releaseRoot } = require('./updates.js')
const { migration, legacyPresent } = require('./migration.js')
const { localInstallSpec } = require('./migration-local.js')
const { environment, workspace } = require('../profile-environment.js')
const { desktopSettings, setDesktopSetting, applyDesktopDefaults } = require('./desktop-settings.js')
const { configureUpdates } = require('./update-policy.js')
const setup = require('./installer.js')
const semver = require('semver')
const version = require('../package.json').version

const page = path.join(__dirname, 'index.html')
const icon = path.join(__dirname, 'launcher.ico')
const site = 'https://www.deepseek.com/harness/'
const releases = 'https://github.com/Onenightcarnival/dsh-toolkit/releases'
let win, tray, home, desktopApp, forwarder, proxyConfig, settingsFile
let settings = {}
let busy = false
let quitting = false
let managed = false
let zh = true
let general = preferences()
let launched = false
let wakeId
let updateVersion
let assistant, legacy, profileEnv, installer
const tr = (cn, en) => zh ? cn : en

/** 写入成功后切换内存设置。 */
function save(next) {
  const data = { ...settings, ...next }
  fs.writeFileSync(settingsFile + '.tmp', JSON.stringify(data, null, 2))
  fs.renameSync(settingsFile + '.tmp', settingsFile)
  settings = data
}

async function status() {
  desktopApp = desktop.inspectDesktop(desktopApp?.exe) || await desktop.detectDesktop(settings.exe)
  let state = 'missing'
  if (desktopApp) {
    try { state = await desktop.running(desktopApp) ? 'running' : 'ready' } catch { state = 'unknown' }
  }
  if (state === 'ready') managed = false
  const detected = legacyPresent(home, legacy)
  return {
    state, exe: desktopApp?.exe, version: desktopApp?.version, profile: desktop.profileInfo(home),
    proxy: proxyConfig, managed, zh, launcher: version, general,
    controls: { ...desktopSettings(home), nativeUpdates: settings.nativeUpdates === true },
    setup: installer.snapshot(),
    migrationVisible: settings.migrationVisible ?? detected,
    migrationAlert: detected && !settings.migrationDone,
  }
}

function current() {
  const now = desktop.inspectDesktop(desktopApp?.exe)
  if (!now || now.version !== desktopApp.version) throw new Error('refresh')
  return now
}

async function writable(maintenance = false) {
  const client = current()
  if (await desktop.running(client)) throw new Error('quitDesktop')
  if (!maintenance && profileEnv.pending()) throw new Error('envPending')
  const profile = desktop.profileInfo(home)
  if (!profile.initialized) throw new Error(profile.invalid ? 'invalidProfile' : 'initialize')
  return profile
}

async function changePlugin(args) {
  await writable()
  return desktop.pluginCommand(desktop.command(current(), home, proxyConfig, forwarder.port, args))
}

async function select() {
  const result = await dialog.showOpenDialog(win, {
    title: tr('选择官方 DeepSeek Harness.exe', 'Select the official DeepSeek Harness.exe'),
    properties: ['openFile'], filters: [{ name: 'DeepSeek Harness', extensions: ['exe'] }],
  })
  if (result.canceled) return
  const client = desktop.inspectDesktop(result.filePaths[0])
  if (!client) throw new Error('invalidClient')
  save({ exe: client.exe })
  desktopApp = client
}

async function start() {
  if (profileEnv.pending()) throw new Error('envPending')
  const client = current()
  if (await desktop.running(client)) throw new Error('alreadyRunning')
  applyDesktopDefaults(home)
  configureUpdates(home, client, settings.nativeUpdates === true)
  await desktop.launch(desktop.command(client, home, proxyConfig, forwarder.port), () => {
    launched = false
    managed = false
    syncAwake()
  })
  launched = true
  managed = proxyConfig.mode !== 'none'
  syncAwake()
}

/** 安装进程与官方 CLI 操作互斥，下载进度不占用配置写锁。 */
function setupProgress(snapshot) {
  if (!win || win.isDestroyed()) return
  win.setProgressBar(snapshot.phase === 'downloading' ? snapshot.received / snapshot.size : -1)
  win.webContents.send('launcher:setupProgress', snapshot)
}

async function setupAction(action) {
  if (action === 'pause' || action === 'cancel') return installer.interrupt(action)
  const currentVersion = desktopApp && current().version
  if (['download', 'resume', 'check'].includes(action)) return installer.begin(action, currentVersion)
  if (action === 'local') {
    const selected = await dialog.showOpenDialog(win, {
      title: tr('选择官方 Windows 安装包', 'Select the official Windows installer'),
      properties: ['openFile'], filters: [{ name: 'DeepSeek Harness', extensions: ['exe'] }],
    })
    if (!selected.canceled) installer.begin('local', currentVersion, selected.filePaths[0])
    return
  }
  if (action === 'install') {
    await installer.install(currentVersion, async () => {
      if (profileEnv.pending()) throw new Error('envPending')
      if (await desktop.running(desktopApp || { exe: '' })) throw new Error('quitBeforeInstall')
      applyDesktopDefaults(home)
    }, async (file) => {
      await setup.runInstaller(file)
      const installed = await desktop.detectDesktop()
      desktopApp = installed || desktop.inspectDesktop(settings.exe)
      if (!desktopApp || semver.lt(desktopApp.version, installer.snapshot().version)) throw new Error('installMissing')
      save({ exe: desktopApp.exe })
      if (!await desktop.running(desktopApp)) configureUpdates(home, desktopApp, settings.nativeUpdates === true)
    })
    return
  }
  if (action === 'focus') {
    const client = current()
    if (!await desktop.running(client)) throw new Error('refresh')
    await desktop.launch(desktop.command(client, home, proxyConfig, forwarder.port))
    return
  }
  if (action === 'apps') return shell.openExternal('ms-settings:appsfeatures')
  const folder = action === 'cache' ? installer.root() : action === 'data' ? home
    : action === 'directory' ? path.dirname(current().exe) : null
  if (!folder || !fs.existsSync(folder) || await shell.openPath(folder)) throw new Error('folderUnavailable')
}

async function setupCompatibility() {
  const { version: target } = installer.snapshot()
  if (!target) throw new Error('refresh')
  const data = await featuredCatalog(target, desktop.profileInfo(home), false)
  if (!data.compatible && data.error) throw new Error('catalogUnavailable')
  return { version: target, toolkit: data.compatible?.version }
}

async function local(kind) {
  await writable()
  const dir = kind === 'directory'
  const result = await dialog.showOpenDialog(win, {
    properties: [dir ? 'openDirectory' : 'openFile'], filters: [{ name: 'npm', extensions: ['tgz'] }],
  })
  if (result.canceled) return
  return changePlugin(['add', (dir ? 'link:' : 'file:') + result.filePaths[0].replaceAll('\\', '/')])
}

async function catalog(force) {
  return featuredCatalog(desktopApp ? current().version : null, desktop.profileInfo(home), !!force)
}

/** 只接受目录 ID，下载地址、版本和摘要由主进程重新核对。 */
async function install(id, expectedVersion) {
  const data = await catalog(false)
  const row = data.packages.find(item => item.id === id)
  if (!/^[a-f0-9]{64}$/.test(row?.asset?.sha256) || data.compatible?.version !== expectedVersion) throw new Error('refresh')
  const { asset } = row
  if (row.kind === 'file') {
    const result = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), asset.name) })
    if (!result.canceled) {
      await downloadFeaturedAsset(asset, result.filePath, () => {})
      shell.showItemInFolder(result.filePath)
    }
    return { canceled: result.canceled }
  }
  const check = async () => {
    const profile = await writable()
    const installed = Object.fromEntries(profile.plugins.map(p => [p.name, true]))
    const plan = installPlan(row, data.packages, installed)
    if (plan.blocked || plan.remove.length) throw new Error('conflict')
  }
  await check()
  const dest = path.join(app.getPath('userData'), 'packages', asset.sha256, asset.name)
  await downloadFeaturedAsset(asset, dest, (received, size) => {
    if (size) win.setProgressBar(received / size)
  })
  await check()
  return changePlugin(['add', 'file:' + dest.replaceAll('\\', '/')])
}

async function saveProxy(input) {
  const next = proxy.normalize(input)
  await proxy.configure(next.mode, forwarder.port)
  try {
    save({ proxy: proxy.encode(next) })
    proxyConfig = next
  } catch (error) {
    await proxy.configure(proxyConfig.mode, forwarder.port)
    throw error
  }
}

async function testProxy() {
  const res = await net.fetch('https://api.github.com/zen', { signal: AbortSignal.timeout(10000), cache: 'no-store' })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  return 'GitHub · HTTP ' + res.status
}

/** 仅在启动器拉起的官方客户端存活期间请求系统保持唤醒。 */
function syncAwake() {
  const active = general.keepAwake && launched && !quitting
  if (active && wakeId === undefined) wakeId = powerSaveBlocker.start('prevent-app-suspension')
  if (!active && wakeId !== undefined) {
    powerSaveBlocker.stop(wakeId)
    wakeId = undefined
  }
}

function applyPreferences(next) {
  general = next
  zh = chinese(general.language, app.getLocale())
  nativeTheme.themeSource = general.theme
  syncAwake()
  if (!general.trayIcon) {
    tray?.destroy()
    tray = null
    return
  }
  if (!tray) {
    tray = new Tray(icon)
    tray.setToolTip('DSH Launcher')
    tray.on('click', show)
  }
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: tr('打开启动器', 'Open Launcher'), click: show },
    { label: tr('退出', 'Quit'), click: exit },
  ]))
}

/** 登录项只注册当前启动器。 */
function saveGeneral(input) {
  const next = preferences(input)
  const changeLogin = general.openAtLogin !== next.openAtLogin
  if (changeLogin) {
    app.setLoginItemSettings({ openAtLogin: next.openAtLogin })
    if (app.getLoginItemSettings().openAtLogin !== next.openAtLogin) throw new Error('loginFailed')
  }
  try { save({ general: next }) } catch (error) {
    if (changeLogin) app.setLoginItemSettings({ openAtLogin: general.openAtLogin })
    throw error
  }
  applyPreferences(next)
  return { general, zh }
}

async function updates() {
  updateVersion = null
  const result = await checkUpdate((url, options) => net.fetch(url, options), version)
  if (result.available) updateVersion = result.latest
  return result
}

/** 仅应用备份中列出的启动器设置。代理密码始终以 Windows 加密形式落盘。 */
async function importSettings(changes) {
  if (changes.general) saveGeneral(changes.general)
  if (changes.proxy !== undefined) {
    const next = proxy.normalize(proxy.decode(changes.proxy))
    await proxy.configure(next.mode, forwarder.port)
    save({ proxy: changes.proxy })
    proxyConfig = next
  }
  save({ migrationDone: changes.migrationDone })
}

function migrationAssistant() {
  return migration({
    home, legacy, userData: app.getPath('userData'),
    get version() { return desktopApp?.version },
    getSettings: () => ({ general, proxy: settings.proxy ?? null, migrationDone: !!settings.migrationDone }),
    setSettings: importSettings, normalizeProxy: proxy.normalize, encodeProxy: proxy.encode,
    decodeProxy: raw => proxy.normalize(proxy.decode(raw)),
    seal: text => safeStorage.encryptString(text),
    unseal: bytes => safeStorage.decryptString(bytes),
    guard: writable,
    remove: name => changePlugin(['remove', name]),
    async add(plugin) {
      if (plugin.local) {
        const spec = await localInstallSpec(app.getPath('userData'), plugin.local)
        return changePlugin(['add', spec])
      }
      if (plugin.featured) {
        const data = await catalog(false)
        const row = data.packages.find(p => p.name === plugin.name && p.kind !== 'file')
        if (!row?.asset?.sha256 || !data.compatible) throw new Error('noMatch')
        return install(row.id, data.compatible.version)
      }
      return changePlugin(desktop.pluginArgs('add', plugin.name + '@' + plugin.version))
    },
  })
}

function environmentStatus() {
  const state = profileEnv.status()
  let versions = {}
  if (desktopApp) {
    const file = path.join(path.dirname(desktopApp.exe), 'resources/runtime/versions.json')
    try { versions = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { /* 旧版本无运行时清单。 */ }
  }
  return { ...state, node: versions.node, pnpm: versions.pnpm }
}

/** 仅允许官方 CLI 重装当前 desktop 的锁定依赖。 */
async function reinstall(_dir, frozen, online) {
  await writable(true)
  const args = ['install', '--ignore-scripts', '--ignore-pnpmfile']
  if (frozen) args.push('--frozen-lockfile')
  if (!online) args.push('--offline')
  await desktop.pluginCommand(desktop.command(current(), home, proxyConfig, forwarder.port, args))
}

function intact(base, name) {
  const entry = path.join(base, name, 'package.json')
  const pkg = JSON.parse(fs.readFileSync(entry, 'utf8'))
  return !!pkg.version && (!pkg.main || fs.existsSync(path.join(base, name, pkg.main)))
}

async function environmentApply(request) {
  await writable(true)
  if (request.action === 'recover') {
    if (!profileEnv.pending() || request.revision !== profileEnv.status().revision) throw new Error('stale')
    profileEnv.recover()
    return { recovered: true }
  }
  const plan = profileEnv.plan(request)
  const enables = workspace(plan.text ?? '').toJS()?.dangerouslyAllowAllBuilds === true
  if (enables && !profileEnv.status().allowAll) {
    const choice = await dialog.showMessageBox(win, {
      type: 'warning',
      message: tr('允许所有依赖运行构建脚本？', 'Allow build scripts for all dependencies?'),
      detail: tr('当前和将来安装的直接与间接依赖都可在本机执行代码。此设置持续生效，直到手动关闭。',
        'Current and future dependencies, including indirect ones, can run code on this computer until you turn this off.'),
      buttons: [tr('取消', 'Cancel'), tr('允许所有构建', 'Allow all builds')], defaultId: 0, cancelId: 0,
    })
    if (choice.response !== 1) return { canceled: true }
    await writable(true)
    if (profileEnv.plan(request).text !== plan.text) throw new Error('stale')
  }
  try {
    const commit = await profileEnv.replace(request, (dir, frozen) => reinstall(dir, frozen, request.online === true), intact)
    commit()
    return { ok: true }
  } catch (error) {
    if (!profileEnv.pending()) throw error
    try {
      await writable(true)
      profileEnv.recover()
    } catch { throw new Error('envPending') }
    return { restored: true, code: error.diagnostic?.code }
  }
}

/** 重新启用日志上传需要单独确认。提交前复核客户端状态和配置版本。 */
async function saveDesktopSetting(key, enabled, revision) {
  if (key === 'nativeUpdates') {
    if (typeof enabled !== 'boolean') throw new Error('settingsLocked')
    if (desktopApp) {
      const client = current()
      if (await desktop.running(client)) throw new Error('quitDesktop')
      if (profileEnv.pending()) throw new Error('envPending')
      if (desktopSettings(home).revision !== revision) throw new Error('settingsChanged')
      configureUpdates(home, current(), enabled)
    }
    save({ nativeUpdates: enabled })
    return
  }
  await writable()
  if (key === 'sessionLog' && enabled === true) {
    const choice = await dialog.showMessageBox(win, {
      type: 'warning', defaultId: 0, cancelId: 0,
      message: tr('重新开启 Session Log 上传？', 'Enable Session Log uploads again?'),
      detail: tr('使用官方模型 API 时，客户端可能补传关闭期间产生的会话记录。',
        'When using the official model API, Desktop may also send session events recorded while uploads were off.'),
      buttons: [tr('取消', 'Cancel'), tr('开启上传', 'Enable uploads')],
    })
    if (choice.response !== 1) return { canceled: true }
    await writable()
  }
  setDesktopSetting(home, key, enabled, revision)
}

const actions = {
  setupAction, setupCompatibility,
  saveDesktopSetting,
  environmentStatus, environmentApply,
  environmentFolder: async () => {
    profileEnv.status()
    const error = await shell.openPath(profileEnv.root)
    if (error) throw new Error(error)
  },
  saveGeneral, updates,
  showMigration: visible => save({ migrationVisible: visible === true }),
  migrationScan: () => assistant.scan(),
  migrationApply: request => assistant.apply(request),
  migrationRestore: (id, autoConfirmed) => assistant.restore(id, autoConfirmed),
  openUpdate: () => {
    if (updateVersion) return shell.openExternal(releaseRoot + updateVersion)
  },
  status, select, start, local, catalog, install, saveProxy, testProxy,
  official: () => shell.openExternal(site),
  github: () => shell.openExternal(projectUrl),
  releases: () => shell.openExternal(releases),
  plugins: async (action, spec) => changePlugin(desktop.pluginArgs(action, spec, await writable())),
  profile: async () => {
    const result = await shell.openPath(desktop.profileInfo(home).dir)
    if (result) throw new Error(result)
  },
}

/** IPC 仅接受配置窗口本地主 frame，启动和插件写入串行执行。 */
function register() {
  for (const [key, handler] of Object.entries(actions)) {
    ipcMain.handle('launcher:' + key, async (event, ...args) => {
      if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame ||
        event.senderFrame.url !== pathToFileURL(page).href) throw new Error('Forbidden')
      if (busy) return { error: 'busy' }
      if (key === 'catalog' || key === 'updates' || key === 'setupCompatibility') {
        try { return { value: await handler(...args) } } catch (error) { return { error: error.message } }
      }
      busy = true
      try { return { value: await handler(...args) } } catch (err) { return { error: err.message } } finally {
        busy = false
        if (!win.isDestroyed() && !installer.active()) win.setProgressBar(-1)
      }
    })
  }
}

function show() {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function exit() {
  if (busy) { show(); return }
  if (managed && dialog.showMessageBoxSync(win, {
    type: 'warning', message: tr('退出后，使用此代理的客户端将断开网络连接。', 'Quitting disconnects clients using this proxy.'),
    buttons: [tr('取消', 'Cancel'), tr('退出', 'Quit')], cancelId: 0,
  }) === 0) return
  quitting = true
  app.quit()
}

async function boot() {
  settingsFile = path.join(app.getPath('userData'), 'launcher.json')
  home = desktop.desktopHome(app.getPath('home'))
  profileEnv = environment(path.join(home, 'profiles/desktop'))
  legacy = path.join(app.getPath('appData'), 'DeepSeek Harness')
  assistant = migrationAssistant()
  if (fs.existsSync(settingsFile)) settings = JSON.parse(fs.readFileSync(settingsFile, 'utf8'))
  applyPreferences(preferences({ ...settings.general, openAtLogin: app.getLoginItemSettings().openAtLogin }))
  proxyConfig = proxy.normalize(proxy.decode(settings.proxy))
  forwarder = await proxy.connect(() => proxyConfig)
  await proxy.configure(proxyConfig.mode, forwarder.port)
  installer = setup.createInstaller({
    userData: app.getPath('userData'), fetch: (url, options) => net.fetch(url, options), notify: setupProgress,
  })
  Menu.setApplicationMenu(null)
  win = new BrowserWindow({
    title: 'DSH Launcher', icon, width: 1040, height: 732, minWidth: 790, minHeight: 570, show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#090f1d' : '#f4f7fd',
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, preload: path.join(__dirname, 'preload.js') },
  })
  win.webContents.on('will-navigate', event => event.preventDefault())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.on('minimize', () => {
    if (general.minimizeToTray && tray) win.hide()
  })
  win.on('close', (event) => {
    if (quitting) return
    event.preventDefault()
    if (tray && (general.closeToTray || managed || busy || installer.active() || wakeId !== undefined)) win.hide()
    else exit()
  })
  register()
  await win.loadFile(page)
  if (!general.startMinimized || !tray) show()
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', show)
  app.on('before-quit', () => { quitting = true; syncAwake() })
  app.on('will-quit', () => forwarder?.close())
  app.whenReady().then(boot).catch((error) => {
    dialog.showErrorBox('DSH Launcher', error.message)
    app.quit()
  })
}
