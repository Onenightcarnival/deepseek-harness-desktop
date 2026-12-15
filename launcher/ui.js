'use strict'

const copy = {
  home: ['启动', 'Launch'], featured: ['精选插件', 'Featured'], plugins: ['插件管理', 'Plugins'], network: ['网络代理', 'Network'],
  official: ['官方下载 ↗', 'Get Desktop ↗'], refreshAction: ['刷新', 'Refresh'], select: ['选择程序', 'Locate Desktop'],
  setup: ['配置中心', 'Configuration'], location: ['客户端位置', 'Application'], profile: ['插件目录', 'Desktop profile'],
  missing: ['未检测到官方客户端', 'Desktop not found'], ready: ['可以启动', 'Ready'], running: ['运行中', 'Running'],
  unknown: ['进程状态未知', 'Unknown state'], launch: ['启动客户端', 'Launch Desktop'], download: ['下载官方客户端', 'Download Desktop'],
  missingHint: ['安装 Windows 版后刷新，或选择已安装的 DeepSeek Harness.exe。', 'Install Desktop for Windows and refresh, or locate DeepSeek Harness.exe.'],
  initialize: ['首次启动官方客户端并完成初始化后，完全退出客户端即可管理插件。', 'Launch Desktop once to initialize the profile, then quit it to manage plugins.'],
  readyHint: ['使用当前网络设置打开官方客户端。', 'Launch Desktop with the current network settings.'],
  quitDesktop: ['请从系统托盘完全退出官方客户端，再刷新后管理插件。', 'Quit Desktop from the system tray, then refresh to manage plugins.'],
  alreadyRunning: ['客户端已在运行，新的启动设置将在下次启动时生效。', 'Desktop is already running. Launch settings apply on the next start.'],
  unknownProcess: ['无法确认客户端进程状态，请完全退出客户端后刷新。', 'Cannot verify Desktop status. Quit Desktop and refresh.'],
  invalidProfile: ['无法读取 desktop 配置，请使用官方客户端检查插件环境。', 'Invalid desktop profile. Check plugins in Desktop.'],
  invalidClient: ['请选择包含内置 CLI 的官方客户端，旧桌面壳不适用。', 'Select the official Desktop with its bundled CLI. The old shell is unsupported.'],
  managed: ['本地代理正在运行，关闭启动器窗口会保留托盘进程。', 'The local proxy stays active in the tray when you close this window.'],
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
  document.documentElement.lang = state.zh ? 'zh-CN' : 'en'
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t) })
  document.querySelectorAll('nav button').forEach(el => el.classList.toggle('active', el.dataset.page === page))
  document.querySelectorAll('section').forEach((el) => { el.hidden = el.id !== page })
  document.querySelectorAll('.guard').forEach((el) => { el.textContent = t(guard() || 'maintenance') })
  $('build').textContent = 'Windows x64   ·   v' + state.launcher
  $('title').textContent = t(page)
  $('state').textContent = t(state.state)
  $('state').dataset.state = state.state
  $('version').textContent = state.version ? 'v' + state.version : ''
  $('start').textContent = t({ missing: 'download', ready: 'launch' }[state.state] || state.state)
  $('start').disabled = ['running', 'unknown'].includes(state.state)
  $('hint').textContent = t(state.managed ? 'managed' : state.state === 'running' ? 'alreadyRunning' : guard() || 'readyHint')
  $('location').textContent = state.exe || '—'
  $('dir').textContent = state.profile.dir
  $('modeLink').textContent = t(state.proxy.mode) + '  ›'
  $('count').textContent = (state.profile.initialized ? state.profile.plugins.length : '—') + '  ›'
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

function toggleMode() {
  const manual = $('proxy').elements.mode.value === 'manual'
  $('manual').hidden = !manual
  for (const input of $('manual').querySelectorAll('input')) input.disabled = !manual
}

let revision = 0
async function loadCatalog(force, request) {
  $('match').textContent = t('busy')
  $('catalog').replaceChildren()
  const data = await call('catalog', force)
  if (revision !== request) return
  const lang = state.zh ? 'zh' : 'en'
  const version = data.compatible?.version
  $('match').textContent = version ? 'Toolkit v' + version + '  ·  Desktop v' + data.kernel : t('noMatch')
  for (const entry of data.packages) {
    const file = entry.kind === 'file'
    const label = !entry.asset?.sha256 ? 'unavailable' : file ? 'file' : entry.state === 'installed' ? 'present' : entry.state
    const disabled = ['present', 'unavailable'].includes(label) || (!file && guard())
    $('catalog').append(item(entry.title[lang], entry.description[lang], entry.installedVersion || entry.name,
      label, () => run('install', [entry.id, version]), disabled))
  }
  if (!data.packages.length) $('catalog').textContent = t('noEntries')
  if (data.error) message(data.error, true)
}

async function run(key, args = [], next = page) {
  if (pending) return
  const request = ++revision
  pending = true
  document.body.inert = true
  message(t('busy'))
  try {
    const result = key ? await call(key, ...args) : null
    if (key === 'plugins') $('spec').value = ''
    if (page !== next) document.querySelector('main').scrollTop = 0
    page = next
    state = await call('status')
    render()
    const note = { start: 'started', saveProxy: 'saved', install: 'done', plugins: 'done' }[key]
    message(result?.canceled ? '' : typeof result === 'string' && result || (note && t(note)))
    if (page === 'featured') {
      loadCatalog(key === null, request).catch((err) => {
        if (revision === request) { $('match').textContent = t('noEntries'); message(t(err.message), true) }
      })
    }
  } catch (err) {
    message(t(err.message), true)
  } finally {
    document.body.inert = false
    pending = false
  }
}

document.querySelectorAll('[data-page]').forEach((el) => { el.onclick = () => run('', [], el.dataset.page) })
$('refresh').onclick = () => run(null)
$('start').onclick = () => run(state.exe ? 'start' : 'official')
for (const name of ['official', 'select', 'releases']) $(name).onclick = () => run(name)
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
