'use strict'

const copy = {
  ...window.migrationView.copy,
  ...window.environmentView.copy,
  ...window.setupView.copy,
  home: ['启动', 'Launch'], featured: ['精选插件', 'Featured'], plugins: ['插件管理', 'Plugins'], network: ['网络代理', 'Network'],
  refreshAction: ['刷新', 'Refresh'], select: ['选择程序', 'Locate app'],
  github: ['在 GitHub 上查看启动器项目', 'View Launcher on GitHub'],
  copyPath: ['复制路径', 'Copy path'], copied: ['已复制', 'Copied'], copyFailed: ['无法复制路径', 'Could not copy path'],
  settings: ['设置', 'Settings'], appearance: ['外观', 'Appearance'], language: ['启动器语言', 'Launcher language'],
  desktopControls: ['官方客户端', 'Official Desktop'],
  accountMenu: ['显示「登录」和「意见反馈」菜单', 'Show the Sign in and Feedback menu'],
  sessionLog: ['使用官方模型 API 时上传 Session Log', 'Upload Session Log when using the official model API'],
  nativeUpdates: ['官方客户端内置更新与渠道选择', 'Built-in Desktop updates and channel selection'],
  nativeUpdateHint: ['关闭时，启动器将官方 app-update.yml 改名保留，隐藏「版本与更新」。可在「客户端管理」中手动检查更新。强制更新策略仍生效。', 'When off, Launcher renames and keeps app-update.yml and hides Version & Updates. Check updates in Manage Desktop. Mandatory policies still apply.'],
  updateConflict: ['官方更新源或本地扩展与预期不符。请检查安装目录和 desktop 配置。', 'Unexpected update source or local extension. Check the installation and desktop profile.'],
  updatePolicyFailed: ['无法切换内置更新。请检查安装目录与 desktop 配置的写入权限。', 'Cannot change built-in updates. Check write access to the installation and desktop profile.'],
  desktopHint: ['下次启动客户端时生效。隐藏账号菜单会同时隐藏账号通知和退出登录入口，保留「设置」。', 'Applies at the next launch. Hiding the account menu also hides account notifications and Sign out. Settings stays available.'],
  desktopBusy: ['请从系统托盘退出官方客户端，再刷新并修改。', 'Quit Desktop from the system tray, then refresh to make changes.'],
  settingsChanged: ['官方配置已变化，请刷新后重试。', 'Desktop settings changed. Refresh and try again.'],
  settingsLocked: ['存在共享覆盖或无法安全编辑的配置，相关选项只读。', 'Shared overrides or unsupported settings make the affected options read-only.'],
  logDisabled: ['Session Log 插件已停用，上传已关闭。', 'The Session Log plugin is disabled. Uploads are off.'],
  desktopSaved: ['已保存，下次启动官方客户端时生效。', 'Saved. Applies at the next Desktop launch.'],
  defaultsPending: ['未设置的选项默认关闭，下次通过启动器启动时写入。', 'Unset options default to off and will be saved when you next launch Desktop here.'],
  defaultsFailed: ['无法写入隐私默认值，客户端未启动。请检查 desktop 配置和写入权限。', 'Desktop was not started. Check the profile and write permissions to save privacy defaults.'],
  theme: ['主题', 'Theme'], auto: ['跟随系统', 'System'], light: ['浅色', 'Light'], dark: ['深色', 'Dark'],
  startup: ['启动与托盘', 'Startup and tray'], openAtLogin: ['开机自动启动', 'Start Launcher at sign-in'],
  trayIcon: ['显示托盘图标', 'Show tray icon'], startMinimized: ['启动时最小化到托盘', 'Start minimized to tray'],
  minimizeToTray: ['最小化时隐藏到托盘', 'Minimize to tray'], closeToTray: ['关闭时最小化到托盘', 'Close to tray'],
  keepAwake: ['客户端运行时保持系统唤醒（仅限从此处启动）', 'Keep Windows awake while Desktop launched here is running'],
  trayHelp: ['启用托盘后，代理转发或保持唤醒期间关闭窗口会保留后台进程。', 'With the tray enabled, closing the window keeps the proxy and sleep prevention active.'],
  loginFailed: ['登录启动项设置失败，请检查 Windows 启动应用设置。', 'Unable to change sign-in startup. Check Windows Startup apps.'],
  launcherUpdates: ['启动器更新', 'Launcher updates'], check: ['检查更新', 'Check for updates'], checking: ['正在检查…', 'Checking…'],
  openUpdate: ['查看发布页 ↗', 'View release ↗'], updateFound: ['发现新版本', 'New version available'],
  upToDate: ['当前已是最新版本', 'Launcher is up to date'], notReleased: ['尚无已发布的 Windows 启动器版本', 'No Windows Launcher release is available yet'],
  updateError: ['检查失败，请检查网络或代理后重试。', 'Check failed. Verify the network or proxy and try again.'],
  included: ['已包含在全家桶', 'Included in bundle'], blocked: ['与已装子包互斥', 'Standalone modules installed'],
  exclusive: ['全家桶与独立子包二选一。切换前请先移除已装的冲突包。', 'Choose the bundle or standalone modules. Remove conflicting packages before switching.'],
  location: ['客户端位置', 'Application'], profile: ['插件目录', 'Desktop profile'],
  missing: ['未检测到官方客户端', 'Desktop not found'], ready: ['可以启动', 'Ready'], running: ['运行中', 'Running'],
  unknown: ['进程状态未知', 'Unknown state'], launch: ['启动客户端', 'Launch Desktop'], download: ['下载官方客户端', 'Download Desktop'],
  missingHint: ['下载并校验官方 Windows 安装包，或选择已安装的客户端。', 'Download and verify the Windows installer, or locate an existing app.'],
  initialize: ['首次启动官方客户端并完成初始化后，完全退出客户端即可管理插件。', 'Launch Desktop once to initialize the profile, then quit it to manage plugins.'],
  readyHint: ['使用当前网络设置打开官方客户端。', 'Launch with the current network settings.'],
  quitDesktop: ['请从系统托盘完全退出官方客户端，再刷新后管理插件。', 'Quit Desktop from the system tray, then refresh to manage plugins.'],
  alreadyRunning: ['客户端已在运行，新的启动设置将在下次启动时生效。', 'Desktop is already running. Launch settings apply on the next start.'],
  unknownProcess: ['无法确认客户端进程状态，请完全退出客户端后刷新。', 'Cannot verify Desktop status. Quit Desktop and refresh.'],
  invalidProfile: ['无法读取 desktop 配置，请使用官方客户端检查插件环境。', 'Invalid desktop profile. Check plugins in Desktop.'],
  invalidClient: ['请选择包含内置 CLI 的官方客户端，旧桌面壳不适用。', 'Select the official Desktop with its bundled CLI. The old shell is unsupported.'],
  managed: ['本地代理正在运行，请保持启动器运行。', 'Keep Launcher running while using its local proxy.'],
  installed: ['已安装的插件', 'Installed plugins'], empty: ['暂无外部插件', 'No external plugins'], open: ['打开目录', 'Open folder'],
  archive: ['从 .tgz 安装', 'Install .tgz'], folder: ['链接本地目录', 'Link folder'], add: ['安装', 'Install'], remove: ['移除', 'Remove'],
  confirmRemove: ['确认移除此插件？', 'Remove this plugin?'], invalidPackage: ['请输入有效的 npm 包名和可选版本。', 'Enter an npm package name with an optional version.'],
  maintenance: ['插件变更在下次启动官方客户端时生效。请仅安装可信来源的插件。', 'Changes apply on the next launch. Install plugins only from trusted sources.'],
  install: ['安装', 'Install'], update: ['更新', 'Update'], file: ['下载', 'Download'], present: ['已安装', 'Installed'],
  unavailable: ['不可用', 'Unavailable'], noMatch: ['没有匹配当前客户端的 Toolkit 版本', 'No compatible Toolkit release'],
  noEntries: ['未获取到精选目录', 'Catalog unavailable'], checksum: ['文件校验失败', 'Checksum mismatch'],
  conflict: ['全家桶与独立插件互斥，请先在插件管理中移除冲突的包。', 'Remove conflicting packages first. The bundle and standalone modules are mutually exclusive.'],
  networkHint: ['保存后，精选下载使用当前代理。客户端请完全退出后通过启动器重新启动。', 'Downloads use the saved proxy. Quit Desktop and relaunch it here to apply the settings.'],
  mode: ['代理模式', 'Proxy mode'], none: ['直连', 'Direct'], system: ['系统代理', 'System proxy'], manual: ['手动 HTTP 代理', 'Manual HTTP proxy'],
  host: ['主机', 'Host'], port: ['端口', 'Port'], bypass: ['直连地址', 'Bypass'], login: ['用户名（可选）', 'Username (optional)'],
  password: ['密码', 'Password'], save: ['保存设置', 'Save settings'], test: ['测试已保存的连接', 'Test saved connection'],
  passwordHint: ['密码由 Windows 当前账户加密保存。代理开启时，请保持启动器运行。', 'Passwords are encrypted for your Windows account. Keep Launcher running while using its proxy.'],
  invalidProxy: ['请检查代理主机和端口。', 'Check the proxy host and port.'], proxyUnavailable: ['本地代理不可用', 'Local proxy unavailable'],
  refresh: ['客户端或插件版本已变化，请刷新后重试。', 'Desktop or plugin version changed. Refresh and retry.'],
  busy: ['正在处理…', 'Working…'], done: ['已完成', 'Done'], started: ['已发送启动请求', 'Launch requested'], saved: ['设置已保存', 'Settings saved'],
}
const $ = id => document.getElementById(id)
let state
let page = 'home'
let pending = false
const t = key => copy[key]?.[state?.zh === false ? 1 : 0] ?? key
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

function render() {
  $('migrationNav').hidden = !state.migrationVisible
  $('migrationNav').classList.toggle('attention', state.migrationAlert)
  $('showMigration').checked = state.migrationVisible
  document.documentElement.lang = state.zh ? 'zh-CN' : 'en'
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t) })
  document.querySelectorAll('nav button').forEach(el => el.classList.toggle('active', el.dataset.page === page))
  document.querySelectorAll('section').forEach((el) => { el.hidden = el.id !== page })
  document.querySelectorAll('.guard').forEach((el) => { el.textContent = t(guard() || 'maintenance') })
  $('build').textContent = 'v' + state.launcher
  $('github').title = t('github')
  $('github').setAttribute('aria-label', t('github'))
  $('currentVersion').textContent = 'DSH Launcher v' + state.launcher
  const controls = state.controls
  const blocked = guard()
  const hint = blocked === 'quitDesktop' ? 'desktopBusy' : blocked
  const locked = controls.accountMenu === null || controls.sessionLog === null
  $('nativeUpdates').checked = controls.nativeUpdates
  $('nativeUpdates').disabled = ['running', 'unknown'].includes(state.state)
  for (const id of ['accountMenu', 'sessionLog']) {
    const field = $(id)
    field.indeterminate = controls[id] === null
    field.checked = !field.indeterminate && controls[id]
    field.disabled = !!blocked || controls[id] === null || (id === 'sessionLog' && controls.logDisabled)
  }
  $('desktopHint').textContent = [hint || 'desktopHint', controls.pendingDefaults && 'defaultsPending',
    locked && 'settingsLocked', controls.logDisabled && 'logDisabled']
    .filter(Boolean).map(t).join(' ')
  for (const field of $('general').elements) {
    if (field.type === 'checkbox') field.checked = state.general[field.name]
    else field.value = state.general[field.name]
    field.disabled = !state.general.trayIcon && ['startMinimized', 'minimizeToTray', 'closeToTray'].includes(field.name)
  }
  showUpdate()
  $('title').textContent = t(page)
  $('state').textContent = t(state.state)
  $('state').dataset.state = state.state
  $('version').textContent = state.version ? 'v' + state.version : ''
  $('hint').textContent = t(state.managed ? 'managed' : state.state === 'running' ? 'alreadyRunning' : guard() || 'readyHint')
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
  for (const el of [...$('add').elements, $('archive'), $('folder')]) el.disabled = !!guard()
  $('open').disabled = !state.profile.initialized
  $('installed').replaceChildren(...state.profile.plugins.map(p => item(p.name, '', p.version || '—', 'remove', () => {
    if (window.confirm(t('confirmRemove') + '\n' + p.name)) run('plugins', ['remove', p.name])
  }, guard())))
  if (!state.profile.plugins.length) $('installed').textContent = t('empty')
  for (const field of $('proxy').elements) {
    if (field.name) field.value = state.proxy[field.name] || ''
  }
  toggleMode()
}

let update
function showUpdate() {
  $('updateResult').hidden = !update
  $('openUpdate').hidden = !update?.available
  if (!update) return
  $('updateMessage').textContent = update.error ? t('updateError') + ' ' + update.error
    : update.available ? t('updateFound') + ' v' + update.latest : t(update.latest ? 'upToDate' : 'notReleased')
}

async function checkUpdates() {
  $('check').disabled = true
  $('check').textContent = t('checking')
  $('updateResult').hidden = true
  try { update = await call('updates') } catch (err) { update = { error: err.message } } finally {
    $('check').disabled = false
    $('check').textContent = t('check')
    showUpdate()
  }
}

async function changeGeneral(field) {
  const value = field.type === 'checkbox' ? field.checked : field.value
  $('general').inert = true
  message('')
  try {
    const result = await call('saveGeneral', { ...state.general, [field.name]: value })
    Object.assign(state, result)
  } catch (err) {
    message(t(err.message), true)
  } finally {
    render()
    $('general').inert = false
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
  $('exclusive').hidden = !bundle && !modules
  $('exclusive').textContent = t('exclusive')
  $('catalog').append(...data.packages.map(entry => featuredCard(entry, version, bundle, modules)))
  if (!data.packages.length) $('catalog').textContent = t('noEntries')
  if (data.error) message(data.error, true)
}

async function run(key, args = [], next = page) {
  if (pending) return
  const request = ++revision
  pending = true
  document.body.inert = true
  if (next === 'migration' || next === 'environment') document.querySelector('main').scrollTop = 0
  const progress = { migrationApply: 'migrating', migrationRestore: 'restoring', environmentApply: 'envWorking' }
  message(t(progress[key] || 'busy'))
  try {
    const result = key ? await call(key, ...args) : null
    if (key === 'plugins') $('spec').value = ''
    if (page !== next) document.querySelector('main').scrollTop = 0
    page = next
    state = await call('status')
    render()
    const note = {
      start: state.state === 'running' ? null : 'started', saveProxy: 'saved', install: 'done', plugins: 'done',
      saveDesktopSetting: 'desktopSaved',
    }[key]
    if (page === 'environment') {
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
    if (key === 'saveDesktopSetting') {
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
    document.body.inert = false
    pending = false
  }
}

document.querySelectorAll('nav [data-page]').forEach((el) => { el.onclick = () => run('', [], el.dataset.page) })
$('refresh').onclick = () => run(null)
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
window.setupView.bind({ $, t, run, call, message })
for (const name of ['select', 'releases']) $(name).onclick = () => run(name)
$('general').onchange = event => changeGeneral(event.target)
for (const key of ['accountMenu', 'sessionLog', 'nativeUpdates']) {
  $(key).onchange = event => run('saveDesktopSetting', [key, event.target.checked, state.controls.revision])
}
$('showMigration').onchange = event => run('showMigration', [event.target.checked])
$('check').onclick = checkUpdates
$('openUpdate').onclick = () => run('openUpdate')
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
