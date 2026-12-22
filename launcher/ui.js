'use strict'

const copy = {
  skins: ['客户端皮肤', 'Client skins'], skinDefault: ['官方默认', 'Official default'],
  skinLookback: ['鲸歌1', 'Whalesong 1'], skinStrait: ['鲸歌2', 'Whalesong 2'],
  skinFrost: ['冰晶冬夜', 'Frostlight'], skinGraphite: ['石墨造物', 'Graphite'], skinJournal: ['贴纸手账', 'Sticker journal'],
  skinApply: ['启用', 'Enable'], skinActive: ['使用中', 'In use'],
  skinLegacy: ['已安装旧版鲸歌，可选择新皮肤或恢复官方默认。', 'An older Whalesong skin is installed. Choose a skin or restore the official default.'],
  skinFailed: ['皮肤切换失败，请检查官方客户端的插件环境。', 'Skin change failed. Check the Desktop plugin environment.'],
  skinSaved: ['官方客户端皮肤已更新，下次启动生效。', 'Desktop skin updated. Applies on next launch.'],
  experimentalAppearance: ['实验性外观 · 鲸歌原画', 'Experimental appearance · Whalesong artwork'],
  viewPortrait: ['欣赏完整立绘', 'View full artwork'], closePortrait: ['返回启动器', 'Back to Launcher'],
  playWhale: ['逗逗小鲸鱼', 'Play with the whale'],
  ...window.migrationView.copy,
  ...window.environmentView.copy,
  ...window.setupView.copy,
  home: ['启动', 'Launch'], featured: ['精选插件', 'Featured'], plugins: ['插件管理', 'Plugins'], network: ['网络代理', 'Network'],
  refreshAction: ['刷新', 'Refresh'], select: ['选择程序', 'Locate app'],
  minimize: ['最小化', 'Minimize'], maximize: ['最大化', 'Maximize'], restoreWindow: ['还原', 'Restore'], closeWindow: ['关闭', 'Close'],
  github: ['在 GitHub 上查看启动器项目', 'View Launcher on GitHub'],
  copyPath: ['复制路径', 'Copy path'], copied: ['已复制', 'Copied'], copyFailed: ['无法复制路径', 'Could not copy path'],
  settings: ['设置', 'Settings'], appearance: ['外观', 'Appearance'], language: ['语言', 'Language'],
  desktopControls: ['官方客户端', 'Official Desktop'],
  runtimeFailed: ['无法读取官方客户端运行环境，请检查安装目录。', 'Desktop runtime unavailable. Check the installation folder.'],
  accountMenu: ['登录与意见反馈', 'Sign in and feedback'],
  accountScope: ['同时控制账号通知和退出登录入口', 'Also controls account notifications and sign-out'],
  sessionLog: ['上传会话日志（官方模型 API）', 'Upload session logs (official model API)'],
  nativeUpdates: ['内置更新与渠道选择', 'Built-in updates and channels'],
  updateScope: ['关闭后可在启动器检查更新，强制更新仍生效', 'When off, check updates in Launcher. Mandatory updates still apply.'],
  updateConflict: ['官方更新源或本地扩展与预期不符。请检查安装目录和 desktop 配置。', 'Unexpected update source or local extension. Check the installation and desktop profile.'],
  updatePolicyFailed: ['无法切换内置更新。请检查安装目录与 desktop 配置的写入权限。', 'Cannot change built-in updates. Check write access to the installation and desktop profile.'],
  settingsChanged: ['官方配置已变化，请刷新后重试。', 'Desktop settings changed. Refresh and try again.'],
  settingsLocked: ['共享或异常配置只读', 'Shared or invalid settings are read-only'],
  logDisabled: ['会话日志插件已停用', 'Session log plugin disabled'],
  desktopSaved: ['已保存，下次启动客户端生效', 'Saved for the next Desktop launch'],
  defaultsFailed: ['无法写入隐私默认值，客户端未启动。请检查 desktop 配置和写入权限。', 'Desktop was not started. Check the profile and write permissions to save privacy defaults.'],
  theme: ['主题', 'Theme'], auto: ['跟随系统', 'System'], light: ['浅色', 'Light'], dark: ['深色', 'Dark'],
  pauseMotion: ['暂停动画', 'Pause animation'], resumeMotion: ['继续动画', 'Resume animation'],
  useLight: ['切换到浅色', 'Switch to light mode'], useDark: ['切换到深色', 'Switch to dark mode'],
  startup: ['启动与电源', 'Startup and power'], openAtLogin: ['开机自启', 'Start at sign-in'],
  tray: ['系统托盘', 'System tray'], trayIcon: ['显示托盘图标', 'Show tray icon'],
  startMinimized: ['启动时最小化到托盘', 'Start in tray'],
  minimizeToTray: ['最小化到托盘', 'Minimize to tray'], closeToTray: ['关闭时隐藏到托盘', 'Close to tray'],
  keepAwake: ['客户端运行时防止休眠', 'Keep awake while Desktop runs'],
  wakeScope: ['仅限通过启动器启动的客户端', 'Only for Desktop sessions started by Launcher'],
  skipWelcome: ['自动跳过欢迎页', 'Skip welcome on launch'],
  skipWelcomeScope: ['启动客户端时自动选择「稍后配置」，不保存 API Key', 'Choose “Set up later” on launch without saving an API key'],
  trayScope: ['关闭后同时停用所有托盘选项', 'Turning this off disables all tray options'],
  loginFailed: ['登录启动项设置失败，请检查 Windows 启动应用设置。', 'Unable to change sign-in startup. Check Windows Startup apps.'],
  launcherUpdates: ['启动器更新', 'Launcher updates'], check: ['检查更新', 'Check for updates'], checking: ['正在检查…', 'Checking…'],
  updateFound: ['发现新版本', 'New version available'], upToDate: ['当前已是最新版本', 'Launcher is up to date'],
  launcherDownload: ['下载更新', 'Download update'], launcherDownloading: ['正在下载', 'Downloading'],
  launcherCanceling: ['正在取消…', 'Canceling…'], launcherVerifying: ['正在校验更新…', 'Verifying update…'],
  launcherReady: ['更新已就绪', 'Update ready'], launcherRestart: ['立即重启', 'Restart now'],
  launcherLater: ['退出时安装', 'Install on quit'], launcherDeferred: ['将在退出时安装', 'Will install on quit'],
  launcherUndo: ['取消计划', 'Cancel schedule'], launcherInstalling: ['正在启动安装器…', 'Starting installer…'],
  launcherUnsigned: ['安装包未签名，下载后校验 SHA-256。', 'Unsigned installer. SHA-256 checked after download.'],
  launcherPortable: ['免安装版将打开安装向导，保留当前 EXE。', 'Setup will open. The portable EXE will be kept.'],
  launcherWizard: ['打开安装器', 'Run installer'],
  launcherBusy: ['请等待客户端安装或下载完成。', 'Wait for the Desktop download or installation to finish.'],
  launcherDownloadFailed: ['更新下载失败，请检查网络或代理。', 'Download failed. Check your network or proxy.'],
  launcherInvalid: ['安装包校验失败，已阻止更新。', 'Installer verification failed. Update blocked.'],
  launcherInstallFailed: ['无法启动更新，请重试。', 'Could not start the update. Try again.'],
  updateError: ['检查失败，请检查网络或代理后重试。', 'Check failed. Verify the network or proxy and try again.'],
  included: ['已包含在全家桶', 'Included in bundle'], blocked: ['与已装子包互斥', 'Standalone modules installed'],
  location: ['客户端位置', 'Application'], profile: ['插件目录', 'Desktop profile'],
  missing: ['未检测到客户端', 'Desktop not found'], ready: ['就绪', 'Ready'], running: ['运行中', 'Running'],
  unknown: ['进程状态未知', 'Unknown state'], launch: ['启动客户端', 'Launch Desktop'], download: ['下载官方客户端', 'Download Desktop'],
  missingHint: ['请先安装或选择客户端', 'Install or locate Desktop first'],
  initialize: ['首次使用请先启动客户端', 'Launch Desktop once to initialize'],
  quitDesktop: ['从托盘退出客户端后刷新', 'Quit Desktop from the tray, then refresh'],
  alreadyRunning: ['客户端已在运行', 'Desktop is already running'],
  unknownProcess: ['无法确认客户端进程状态，请完全退出客户端后刷新。', 'Cannot verify Desktop status. Quit Desktop and refresh.'],
  invalidProfile: ['无法读取 desktop 配置，请使用官方客户端检查插件环境。', 'Invalid desktop profile. Check plugins in Desktop.'],
  invalidClient: ['请选择包含内置 CLI 的官方客户端，旧桌面壳不适用。', 'Select the official Desktop with its bundled CLI. The old shell is unsupported.'],
  managed: ['代理转发中，需保持启动器运行', 'Proxy active. Keep Launcher running.'],
  restartForProxy: ['请完全退出客户端，刷新后从这里启动以应用已保存的代理。', 'Quit Desktop fully, refresh, then launch it here to apply the saved proxy.'],
  installed: ['已安装的插件', 'Installed plugins'], empty: ['暂无外部插件', 'No external plugins'], open: ['打开目录', 'Open folder'],
  archive: ['从 .tgz 安装', 'Install .tgz'], folder: ['链接本地目录', 'Link folder'], add: ['安装', 'Install'], remove: ['移除', 'Remove'],
  confirmRemove: ['确认移除此插件？', 'Remove this plugin?'], invalidPackage: ['请输入有效的 npm 包名和可选版本。', 'Enter an npm package name with an optional version.'],
  trusted: ['仅安装可信来源的插件', 'Only install trusted plugins'],
  install: ['安装', 'Install'], update: ['更新', 'Update'], file: ['下载', 'Download'], present: ['已安装', 'Installed'],
  unavailable: ['不可用', 'Unavailable'], noMatch: ['没有匹配当前客户端的 Toolkit 版本', 'No compatible Toolkit release'],
  noEntries: ['未获取到精选目录', 'Catalog unavailable'], checksum: ['文件校验失败', 'Checksum mismatch'],
  conflict: ['全家桶与独立插件互斥，请先在插件管理中移除冲突的包。', 'Remove conflicting packages first. The bundle and standalone modules are mutually exclusive.'],
  mode: ['代理模式', 'Proxy mode'], none: ['直连', 'Direct'], system: ['系统代理', 'System proxy'], manual: ['手动 HTTP 代理', 'Manual HTTP proxy'],
  host: ['主机', 'Host'], port: ['端口', 'Port'], bypass: ['直连地址', 'Bypass'], login: ['用户名（可选）', 'Username (optional)'],
  password: ['密码', 'Password'], save: ['保存', 'Save'], test: ['测试 npm 连接', 'Test npm connection'],
  npmUnavailable: ['无法连接 npm 官方源，请检查网络和已保存的代理。', 'Cannot reach the npm registry. Check the network and saved proxy.'],
  passwordHint: ['密码由当前 Windows 账户加密保存', 'Encrypted for the current Windows account'],
  proxySaved: ['代理已保存，下次启动客户端生效', 'Proxy saved for the next Desktop launch'],
  invalidProxy: ['请检查代理主机和端口。', 'Check the proxy host and port.'], proxyUnavailable: ['本地代理不可用', 'Local proxy unavailable'],
  refresh: ['客户端或插件版本已变化，请刷新后重试。', 'Desktop or plugin version changed. Refresh and retry.'],
  busy: ['正在处理…', 'Working…'], done: ['已完成', 'Done'], started: ['已发送启动请求', 'Launch requested'],
}
/** macOS 的系统用语。键集是 copy 的子集。 */
const macCopy = {
  ...window.setupView.macCopy,
  updateScope: ['应用包受 macOS 签名保护，内置更新由官方客户端管理', 'macOS protects the signed app bundle. Desktop manages its built-in updates.'],
  openAtLogin: ['登录时打开', 'Open at login'],
  tray: ['菜单栏', 'Menu bar'], trayIcon: ['显示菜单栏图标', 'Show menu bar icon'],
  startMinimized: ['启动时只显示菜单栏图标', 'Start in the menu bar'],
  minimizeToTray: ['最小化到菜单栏', 'Minimize to menu bar'], closeToTray: ['关闭时隐藏到菜单栏', 'Close to menu bar'],
  trayScope: ['关闭后同时停用所有菜单栏选项', 'Turning this off disables all menu bar options'],
  loginFailed: ['登录项设置失败，请检查「系统设置 → 通用 → 登录项」。', 'Unable to change the login item. Check System Settings → General → Login Items.'],
  launcherLater: ['稍后', 'Later'],
  launcherInstalling: ['正在打开磁盘映像…', 'Opening disk image…'],
  launcherUnsigned: ['磁盘映像未签名，下载后校验 SHA-256。', 'Unsigned disk image. SHA-256 checked after download.'],
  launcherPortable: ['启动器将退出并打开磁盘映像。请把新版拖入「应用程序」。', 'Launcher will quit and open the disk image. Drag the new version to Applications.'],
  launcherWizard: ['打开磁盘映像', 'Open disk image'],
  launcherInvalid: ['磁盘映像校验失败，已阻止更新。', 'Disk image verification failed. Update blocked.'],
  quitDesktop: ['退出客户端后刷新', 'Quit Desktop, then refresh'],
  passwordHint: ['密码使用仅当前 macOS 账户可读的密钥加密保存', 'Encrypted with a key readable only by the current macOS account'],
}
const mac = /Macintosh/.test(navigator.userAgent)
document.documentElement.dataset.platform = mac ? 'macos' : 'windows'
const $ = id => document.getElementById(id)
let state
let page = 'home'
let pending = false
const t = key => ((mac && macCopy[key]) || copy[key])?.[state?.zh === false ? 1 : 0] ?? key
const call = async (key, ...args) => {
  const result = await window.launcher[key](...args)
  if (result.error) throw new Error(result.error)
  return result.value
}

function message(text, error = false) {
  $('notice').hidden = !text
  $('notice').textContent = text
  $('notice').classList.toggle('error', error)
}

function guard() {
  if (state.state === 'missing') return 'missingHint'
  if (state.state === 'unknown') return 'unknownProcess'
  if (state.state === 'running') return 'quitDesktop'
  if (state.profile.invalid) return 'invalidProfile'
  return state.profile.initialized ? '' : 'initialize'
}

function item(title, info, version, action, click, disabled) {
  const row = document.createElement('article')
  row.className = 'item'
  const box = document.createElement('div')
  for (const [tag, value] of [['strong', title], ['p', info], ['small', version]]) {
    if (!value) continue
    const el = document.createElement(tag)
    el.textContent = value
    box.append(el)
  }
  const button = document.createElement('button')
  button.textContent = t(action)
  button.disabled = !!disabled
  button.onclick = click
  row.append(box, button)
  return row
}

function hint(el, key) {
  el.hidden = !key
  el.textContent = key ? t(key) : ''
}

const preferences = document.querySelectorAll('#general [name]')
const skinCards = document.querySelectorAll('#skinGrid article')
document.querySelector('[data-tip="skipWelcomeScope"]').hidden = mac
const systemDark = matchMedia('(prefers-color-scheme: dark)')

function actionLabel(id, key) {
  const button = $(id)
  button.title = t(key)
  button.setAttribute('aria-label', button.title)
}

function motionLabel() {
  const paused = window.currents.paused
  $('motion').classList.toggle('paused', paused)
  actionLabel('motion', paused ? 'resumeMotion' : 'pauseMotion')
}

/** 原画外观和明暗主题独立保存。 */
function appearance() {
  if (!state) return
  const { theme: mode, experimentalAppearance = false } = state.general
  const dark = mode === 'dark' || (mode === 'system' && systemDark.matches)
  window.currents.theme(dark ? 'dark' : 'light', experimentalAppearance)
  $('skin').setAttribute('aria-checked', String(experimentalAppearance))
  actionLabel('skin', 'experimentalAppearance')
  if (experimentalAppearance) {
    actionLabel('whale', 'playWhale')
    actionLabel('portraitBtn', $('viewer').open ? 'closePortrait' : 'viewPortrait')
    $('portraitBtn').onclick = togglePortrait
    $('viewer').setAttribute('aria-label', t('viewPortrait'))
  }
  for (const row of shortcuts) {
    row.classList.toggle('jump', experimentalAppearance)
    if (experimentalAppearance) {
      row.setAttribute('role', 'button')
      row.tabIndex = 0
    } else {
      row.removeAttribute('role')
      row.removeAttribute('tabindex')
    }
  }
  document.querySelector('[name=theme]').value = mode
  actionLabel('flip', dark ? 'useLight' : 'useDark')
  motionLabel()
}

function lockAppearance(busy = pending) {
  for (const id of ['skin', 'flip']) $(id).disabled = busy || !state || $('general').inert
}

function setBusy(busy) {
  for (const area of document.querySelectorAll('nav, #pageActions, main')) area.inert = busy
  lockAppearance(busy)
}

function windowLabels() {
  for (const id of ['minimize', 'maximize', 'closeWindow', 'refresh']) {
    const button = $(id)
    const key = id === 'refresh' ? 'refreshAction' : button.classList.contains('maximized') ? 'restoreWindow' : id
    actionLabel(id, key)
  }
}

const appWindow = window.__TAURI__.window.getCurrentWindow()
async function syncWindow() {
  $('maximize').classList.toggle('maximized', await appWindow.isMaximized())
  windowLabels()
}
$('minimize').onclick = () => appWindow.minimize()
$('maximize').onclick = () => appWindow.toggleMaximize().then(syncWindow)
$('closeWindow').onclick = () => appWindow.close()
window.addEventListener('resize', syncWindow)
syncWindow()

function render() {
  $('migrationNav').hidden = !state.migrationVisible
  $('migrationNav').classList.toggle('attention', state.migrationAlert)
  $('showMigration').checked = state.migrationVisible
  document.documentElement.lang = state.zh ? 'zh-CN' : 'en'
  windowLabels()
  appearance()
  actionLabel('select', 'select')
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t) })
  document.querySelectorAll('[data-tip]').forEach((el) => {
    el.title = t(el.dataset.tip)
    el.querySelector('input').setAttribute('aria-description', el.title)
  })
  document.querySelectorAll('nav button').forEach(el => el.classList.toggle('active', el.dataset.page === page))
  document.querySelectorAll('section').forEach((el) => { el.hidden = el.id !== page })
  $('build').textContent = 'v' + state.launcher
  $('github').title = t('github')
  $('github').setAttribute('aria-label', t('github'))
  $('currentVersion').textContent = 'v' + state.launcher
  const controls = state.controls
  const blocked = guard()
  const scene = state.profile.skinTheme ?? 'default'
  for (const card of skinCards) {
    const active = card.dataset.skin === scene
    card.classList.toggle('active', active)
    card.querySelector('.tag').hidden = !active
    const button = card.querySelector('button')
    button.hidden = active
    button.disabled = !!blocked
  }
  hint(document.querySelector('#skins .guard'), blocked || (scene === 'legacy' && 'skinLegacy'))
  hint(document.querySelector('#plugins .guard'), blocked || 'trusted')
  hint(document.querySelector('#featured .guard'), blocked)
  const locked = controls.accountMenu === null || controls.sessionLog === null
  $('nativeUpdates').checked = controls.nativeUpdates
  $('nativeUpdates').disabled = controls.nativeUpdatesFixed || ['running', 'unknown'].includes(state.state)
  for (const id of ['accountMenu', 'sessionLog']) {
    const field = $(id)
    field.indeterminate = controls[id] === null
    field.checked = !field.indeterminate && controls[id]
    field.disabled = !!blocked || controls[id] === null || (id === 'sessionLog' && controls.logDisabled)
  }
  hint($('desktopHint'), blocked || (locked && 'settingsLocked') || (controls.logDisabled && 'logDisabled'))
  for (const field of preferences) {
    if (field.type === 'checkbox') field.checked = state.general[field.name]
    else field.value = state.general[field.name]
    field.disabled = !state.general.trayIcon && ['startMinimized', 'minimizeToTray', 'closeToTray'].includes(field.name)
  }
  showUpdate(update || state.launcherUpdate)
  $('title').textContent = t(page)
  $('state').textContent = t(state.state)
  $('state').dataset.state = state.state
  $('version').textContent = state.version ? 'v' + state.version : ''
  const proxyHint = state.managed ? 'managed' : state.state === 'running' && state.proxy.mode !== 'none' && 'restartForProxy'
  hint($('hint'), state.state === 'unknown' ? 'unknownProcess' : proxyHint)
  window.setupView.render(state)
  $('location').textContent = state.exe || '—'
  $('dir').textContent = state.profile.dir
  for (const button of document.querySelectorAll('[data-copy]')) {
    const path = $(button.dataset.copy)
    path.title = path.textContent
    button.disabled = path.textContent === '—'
    button.title = t('copyPath')
    button.setAttribute('aria-label', t('copyPath') + ' · ' + t(button.dataset.copy === 'dir' ? 'profile' : 'location'))
  }
  $('proxyMode').textContent = t(state.proxy.mode)
  $('count').textContent = state.profile.initialized ? state.profile.plugins.length : '—'
  for (const el of [...$('add').elements, $('archive'), $('folder')]) el.disabled = !!blocked
  $('open').disabled = !state.profile.initialized
  $('installed').replaceChildren(...state.profile.plugins.map(p => item(p.name, '', p.version || '—', 'remove', () => {
    if (window.confirm(t('confirmRemove') + '\n' + p.name)) run('plugins', ['remove', p.name])
  }, blocked)))
  if (!state.profile.plugins.length) $('installed').textContent = t('empty')
  for (const field of $('proxy').elements) {
    if (field.name) field.value = state.proxy[field.name] || ''
  }
  toggleMode()
}

let update
function showUpdate(status) {
  update = status
  const { phase, latest, received, size, installed, error } = status
  const panel = $('updateResult')
  const percent = size ? Math.floor(received * 100 / size) : 0
  const checking = phase === 'checking'
  const downloading = phase === 'downloading'
  const ready = phase === 'ready' || phase === 'deferred'
  const messages = {
    current: 'upToDate', available: 'updateFound', downloading: 'launcherDownloading',
    verifying: 'launcherVerifying', canceling: 'launcherCanceling', ready: 'launcherReady',
    deferred: 'launcherDeferred', installing: 'launcherInstalling', failed: 'updateError',
  }
  const refreshActions = !downloading || panel.dataset.phase !== phase || panel.lang !== document.documentElement.lang
  panel.dataset.phase = phase
  panel.lang = document.documentElement.lang
  panel.hidden = phase === 'idle' || checking
  $('check').disabled = !['idle', 'current', 'available', 'failed'].includes(phase)
  $('check').textContent = t(checking ? 'checking' : 'check')
  $('launcherProgress').hidden = !downloading
  $('launcherProgress').value = size ? received / size : 0
  $('launcherProgress').setAttribute('aria-label', t('launcherUpdates'))
  if (panel.hidden) return
  const title = phase === 'failed' ? error : messages[phase]
  $('updateMessage').textContent = t(title) + (latest ? ' v' + latest : '') + (downloading ? ' · ' + percent + '%' : '')
  if (!refreshActions) return
  const actions = $('updateActions')
  actions.replaceChildren()
  const add = (label, action, primary = false) => {
    const button = document.createElement('button')
    button.dataset.update = action
    button.textContent = t(label)
    button.classList.toggle('primary', primary)
    button.onclick = () => runUpdate(action)
    actions.append(button)
  }
  if (phase === 'available') add(error ? 'retryDownload' : 'launcherDownload', 'download', true)
  if (downloading) add('cancel', 'cancel')
  if (ready) {
    if (installed) {
      if (phase === 'deferred') add('launcherUndo', 'undo')
      else add('launcherLater', 'later')
    }
    add(installed ? 'launcherRestart' : 'launcherWizard', 'restart', true)
  }
  const note = error || (phase === 'available' && 'launcherUnsigned') || (ready && !installed && 'launcherPortable')
  $('updateNote').classList.toggle('error', !!error)
  hint($('updateNote'), phase !== 'failed' && note)
  if (error && status.verificationDetail) $('updateNote').textContent = window.setupView.errorText(status, t)
}

async function runUpdate(action) {
  try {
    const result = action === 'check' ? await call('updates') : action === 'download'
      ? await call('downloadUpdate') : await call('updateAction', action)
    showUpdate(result)
  } catch (err) {
    if (update?.error === err.message && update.verificationDetail) return
    $('updateNote').classList.add('error')
    hint($('updateNote'), Object.hasOwn(copy, err.message) ? err.message : 'updateError')
  }
}

async function changeGeneral(field) {
  const value = field.type === 'checkbox' ? field.checked : field.value
  $('general').inert = true
  lockAppearance()
  message('')
  try {
    const result = await call('saveGeneral', { ...state.general, [field.name]: value })
    Object.assign(state, result)
  } catch (err) {
    message(t(err.message), true)
  } finally {
    $('general').inert = false
    lockAppearance()
    if (field.name === 'theme' || field.name === 'experimentalAppearance') appearance()
    else render()
  }
}

function toggleMode() {
  const manual = $('proxy').elements.mode.value === 'manual'
  $('manual').hidden = !manual
  for (const input of $('manual').querySelectorAll('input')) input.disabled = !manual
}

let revision = 0

function featuredCard(entry, version, bundle, modules) {
  const lang = state.zh ? 'zh' : 'en'
  const card = document.createElement('article')
  card.className = 'card ' + entry.kind
  const title = document.createElement('h3')
  title.append(window.catalogIcon(entry), entry.title[lang])
  const name = document.createElement('small')
  name.textContent = name.title = entry.name
  const description = document.createElement('p')
  description.textContent = entry.description[lang]
  const footer = document.createElement('div')
  footer.className = 'row'
  const info = document.createElement('span')
  info.className = 'grow'
  const installed = entry.installedVersion
  const file = entry.kind === 'file'
  info.textContent = installed && installed !== '?' ? 'v' + installed : ''
  if (version && version !== installed) info.textContent += (info.textContent ? ' → ' : '') + 'v' + version
  footer.append(info)
  const action = (key, handler, primary = false) => {
    const button = document.createElement('button')
    button.textContent = t(key)
    button.disabled = !file && !!guard()
    if (primary) button.className = 'primary'
    button.onclick = handler
    footer.append(button)
  }
  const tag = (key) => {
    const badge = document.createElement('span')
    badge.className = 'tag'
    badge.textContent = t(key)
    footer.append(badge)
  }
  if (installed && !file) {
    action('remove', () => {
      if (window.confirm(t('confirmRemove') + '\n' + entry.name)) run('plugins', ['remove', entry.name])
    })
  }
  if (entry.kind === 'module' && bundle) tag('included')
  else if (entry.kind === 'bundle' && modules) tag('blocked')
  else if (entry.state === 'installed') tag('present')
  else if (!entry.asset?.sha256) tag('unavailable')
  else action(file ? 'file' : entry.state, () => run('install', [entry.id, version]), true)
  card.append(title, name, description, footer)
  return card
}

async function loadCatalog(force, request) {
  $('match').textContent = t('busy')
  $('catalog').replaceChildren()
  const data = await call('catalog', force)
  if (revision !== request) return
  const version = data.compatible?.version
  $('match').textContent = version ? 'Toolkit v' + version + '  ·  Desktop v' + data.kernel : t('noMatch')
  const bundle = data.packages.some(p => p.kind === 'bundle' && p.installedVersion)
  const modules = data.packages.some(p => p.kind === 'module' && p.installedVersion)
  $('catalog').append(...data.packages.map(entry => featuredCard(entry, version, bundle, modules)))
  if (!data.packages.length) $('catalog').textContent = t('noEntries')
  if (data.error) message(data.error, true)
}

async function run(key, args = [], next = page) {
  if (pending) return
  const request = ++revision
  pending = true
  setBusy(true)
  if (next === 'migration' || next === 'environment') document.querySelector('main').scrollTop = 0
  const progress = { migrationApply: 'migrating', migrationRestore: 'restoring', environmentApply: 'envWorking' }
  message(t(progress[key] || 'busy'))
  try {
    if (key === 'start') window.currents.burst()
    const result = key ? await call(key, ...args) : null
    if (key === 'plugins') $('spec').value = ''
    if (page !== next) document.querySelector('main').scrollTop = 0
    page = next
    state = await call('status')
    render()
    const note = {
      start: state.state === 'running' ? null : 'started', saveProxy: 'proxySaved', install: 'done', plugins: 'done',
      saveDesktopSetting: 'desktopSaved', setSkinTheme: 'skinSaved',
    }[key]
    if (!state.exe && (page === 'environment' || page === 'migration')) {
      $(page).replaceChildren()
      message(t('missingHint'))
    } else if (page === 'environment') {
      const data = await call('environmentStatus')
      window.environmentView.render({ data, state, guard: guard(), t, run })
      window.environmentView.report({ key, result, t, message })
    } else if (page === 'migration') {
      $('migration').replaceChildren()
      message(t('scanning'))
      const scan = await call('migrationScan')
      window.migrationView.render({ scan, state, guard: guard(), t, run, result, key })
      message('')
    } else message(result?.canceled ? '' : typeof result === 'string' && result || (note && t(note)))
    if (page === 'featured') {
      loadCatalog(key === null, request).catch((err) => {
        if (revision === request) { $('match').textContent = t('noEntries'); message(t(err.message), true) }
      })
    }
  } catch (err) {
    if (key === 'setSkinTheme') {
      try { state = await call('status') } catch { /* 沿用最近一次成功读取的状态 */ }
      render()
      message(t(Object.hasOwn(copy, err.message) ? err.message : 'skinFailed'), true)
    } else if (key === 'saveDesktopSetting') {
      render()
      message(t(err.message), true)
    } else if (page === 'environment') {
      if (key === 'environmentApply') {
        try {
          const data = await call('environmentStatus')
          window.environmentView.render({ data, state, guard: guard(), t, run })
        } catch { $('environment').replaceChildren() }
      } else $('environment').replaceChildren()
      message(window.environmentView.errorText(err.message, t), true)
    } else if (page === 'migration') {
      $('migration').replaceChildren()
      const retry = document.createElement('button')
      retry.textContent = t('retryScan')
      retry.onclick = () => run(null)
      $('migration').append(retry)
      message(Object.hasOwn(copy, err.message) ? t(err.message) : t('migrationFailed'), true)
    } else message(t(err.message), true)
  } finally {
    pending = false
    setBusy(false)
  }
}

document.querySelectorAll('nav [data-page]').forEach((el) => { el.onclick = () => run('', [], el.dataset.page) })
$('refresh').onclick = () => run(null)
$('motion').onclick = () => {
  window.currents.pause(!window.currents.paused)
  motionLabel()
}
document.addEventListener('motionchange', motionLabel)
systemDark.addEventListener('change', appearance)
$('skin').onclick = () => changeGeneral({ name: 'experimentalAppearance', value: !state.general.experimentalAppearance })
const shortcuts = [$('proxyMode').parentElement, $('count').parentElement]
for (const row of shortcuts) {
  row.onclick = () => {
    if (row.classList.contains('jump')) run('', [], row === shortcuts[0] ? 'network' : 'plugins')
  }
  row.onkeydown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      row.click()
    }
  }
}

function togglePortrait() {
  const viewer = $('viewer')
  if (viewer.open) return viewer.close()
  viewer.append($('azure'))
  actionLabel('portraitBtn', 'closePortrait')
  viewer.showModal()
  $('portraitBtn').focus()
}
$('viewer').onclick = (event) => { if (event.target.id === 'azure') $('viewer').close() }
$('viewer').onclose = () => {
  document.querySelector('.hero').prepend($('azure'))
  actionLabel('portraitBtn', 'viewPortrait')
  $('portraitBtn').focus({ preventScroll: true })
}
$('flip').onclick = () => changeGeneral({
  name: 'theme', value: document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark',
})
for (const button of document.querySelectorAll('[data-copy]')) {
  let reset
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText($(button.dataset.copy).textContent)
      window.clearTimeout(reset)
      button.classList.add('copied')
      button.title = t('copied')
      reset = window.setTimeout(() => {
        button.classList.remove('copied')
        button.title = t('copyPath')
      }, 1600)
    } catch { message(t('copyFailed'), true) }
  }
}
$('github').onclick = () => call('github').catch(err => message(err.message, true))
window.setupView.bind({ $, t, run, call, message, setBusy })
for (const name of ['select', 'releases']) $(name).onclick = () => run(name)
for (const field of preferences) field.onchange = () => changeGeneral(field)
for (const key of ['accountMenu', 'sessionLog', 'nativeUpdates']) {
  $(key).onchange = event => run('saveDesktopSetting', [key, event.target.checked, state.controls.revision])
}
for (const card of skinCards) card.querySelector('button').onclick = () => run('setSkinTheme', [card.dataset.skin])
$('showMigration').onchange = event => run('showMigration', [event.target.checked])
window.launcher.onLauncherUpdate(showUpdate)
$('check').onclick = () => runUpdate('check')
$('open').onclick = () => run('profile')
$('archive').onclick = () => run('local', ['archive'])
$('folder').onclick = () => run('local', ['directory'])
$('add').onsubmit = (event) => {
  event.preventDefault()
  run('plugins', ['add', $('spec').value.trim()])
}
$('proxy').elements.mode.onchange = toggleMode
$('proxy').onsubmit = (event) => {
  event.preventDefault()
  run('saveProxy', [Object.fromEntries(new FormData(event.target))])
}
$('test').onclick = () => run('testProxy')
run('')
