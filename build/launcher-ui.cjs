'use strict'
const { app, dialog, nativeTheme, shell } = require('electron')
let external
shell.openExternal = async (url) => { external = url }
const updates = require('../launcher/updates.js')
updates.checkUpdate = async () => ({ latest: '0.5.0', available: true })
let login = false
app.getLoginItemSettings = () => ({ openAtLogin: login })
app.setLoginItemSettings = (options) => { login = options.openAtLogin }
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const desktop = require('../launcher/desktop.js')
const setup = require('../launcher/installer.js')

const root = path.resolve(__dirname, '../staging')
fs.mkdirSync(root, { recursive: true })
const testDir = fs.mkdtempSync(path.join(root, 'launcher-test-'))
app.setPath('userData', testDir)
app.setPath('appData', testDir)
process.env.DSH_HOME = path.join(testDir, 'home')
const original = desktop.inspectDesktop
const exe = process.env.LAUNCHER_TEST_EXE
const inspected = exe ? original(exe) : { version: '0.3.0-rc.2' }
assert.ok(inspected, 'Missing official Desktop CLI')
const client = { ...inspected, exe: path.join(testDir, 'fixture', 'DeepSeek Harness.exe') }
const resources = path.join(testDir, 'fixture/resources')
const feed = path.join(resources, 'app-update.yml')
const feedText = 'provider: generic\nurl: https://download.deepseek.com/dsh-desk/feeds/win-x64/\nchannel: stable\n'
fs.mkdirSync(resources, { recursive: true })
fs.writeFileSync(feed, feedText)
if (exe) fs.copyFileSync(path.join(path.dirname(exe), 'resources/runtime/versions.json'), path.join(resources, 'versions.json'))
let installed = false
desktop.detectDesktop = async () => installed ? client : null
desktop.inspectDesktop = file => file === client.exe ? client : null
const makeInstaller = setup.createInstaller
const payload = Buffer.alloc(4 * 1024 * 1024)
payload.write('MZ-NullsoftInst')
const assetName = 'deepseek-harness-' + client.version + '-win-x64.exe'
const hash = require('node:crypto').createHash('sha512').update(payload).digest('base64')
setup.createInstaller = options => makeInstaller({
  ...options,
  inspect: async () => ({
    valid: true, version: client.version, signer: 'Hangzhou DeepSeek Artificial Intelligence Co., Ltd.', product: 'DeepSeek Harness',
  }),
  fetch: async (url, request) => {
    if (url.endsWith('stable.yml')) {
      return Response.json({ version: client.version, files: [{ url: assetName, size: payload.length, sha512: hash }] })
    }
    assert.ok(url.endsWith(assetName))
    if (request.headers.Range) return new Response(payload)
    return new Response(new ReadableStream({
      start(controller) { controller.enqueue(payload.subarray(0, payload.length / 2)) },
    }))
  },
})
setup.runInstaller = async (file) => {
  assert.ok(file.startsWith(testDir))
  assert.ok(fs.readFileSync(file).equals(payload))
  const patch = fs.readFileSync(path.join(process.env.DSH_HOME, 'profiles/desktop/cordis.patch.yml'), 'utf8')
  assert.equal(require('yaml').parse(patch).find(row => row.id === 'session-log-deepseek').config.enabled, false)
  installed = true
}
let active = false
desktop.running = async () => active
desktop.launch = async (cmd) => {
  assert.equal(cmd.file, client.exe)
  assert.ok(cmd.args[0].startsWith('--proxy-server=http://127.0.0.1:'))
  const rows = require('yaml').parse(fs.readFileSync(path.join(cmd.env.DSH_HOME, 'profiles/desktop/cordis.patch.yml'), 'utf8'))
  assert.equal(rows.find(row => row.id === 'ui-settings-account').disabled, true)
  assert.equal(rows.find(row => row.id === 'ui-account-notifications').disabled, true)
  assert.equal(rows.find(row => row.id === 'session-log-deepseek').config.enabled, false)
  assert.ok(rows.some(row => row.insert?.some(child => child.id === 'dsh-launcher-update-settings')))
  assert.ok(!fs.existsSync(feed))
  active = true
}
dialog.showOpenDialog = async () => ({ filePaths: [client.exe] })
let approveBuilds = false
let confirmations = 0
dialog.showMessageBox = async (_win, options) => {
  assert.equal(options.defaultId, 0)
  confirmations++
  return { response: approveBuilds ? 1 : 0 }
}
dialog.showErrorBox = (_title, message) => { console.error(message); app.exit(1) }
const timeout = setTimeout(() => { console.error('UI timeout'); app.exit(1) }, 60000)
app.once('browser-window-created', (_event, win) => {
  win.webContents.setBackgroundThrottling(false)
  win.webContents.on('console-message', (details) => {
    if (details.level === 'error') console.error(details.message, details.lineNumber)
  })
  win.webContents.once('did-finish-load', async () => {
    const evaluate = code => win.webContents.executeJavaScript(code).catch((error) => {
      throw new Error(code + ' — ' + error.message)
    })
    const interact = async (code) => {
      await evaluate(code)
      while (await evaluate('document.body.inert || document.getElementById("general").inert')) {
        await new Promise(resolve => setTimeout(resolve, 50))
      }
      if (await evaluate('document.querySelector("output").classList.contains("error")')) {
        throw new Error(await evaluate('document.querySelector("output").textContent'))
      }
    }
    const capture = async (name) => {
      await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))')
      await new Promise(resolve => setTimeout(resolve, 200))
      const image = await win.capturePage()
      const width = await evaluate('window.innerWidth')
      fs.writeFileSync(path.join(testDir, name + '.png'), image.resize({ width, quality: 'best' }).toPNG())
    }
    const select = (name, value) => interact(
      'document.querySelector("[name=' + name + ']").value="' + value + '";' +
      'document.querySelector("[name=' + name + ']").dispatchEvent(new Event("change",{bubbles:true}))',
    )
    const toggle = name => interact('document.querySelector("[name=' + name + ']").click()')
    const checkArtwork = async (theme) => {
      assert.ok(await evaluate(`getComputedStyle(document.querySelector('.whale')).backgroundImage.includes('whale-${theme}.webp')`))
      assert.ok(await evaluate(`(async () => {
        const image = new Image()
        image.src = 'whale-${theme}.webp'
        await image.decode()
        return image.naturalWidth / image.naturalHeight === 1.5
      })()`))
      assert.ok(await evaluate(`[...document.querySelectorAll('canvas')].every(el => el.width && el.height)`))
    }
    const motion = async () => evaluate(`(async () => {
      const el = document.querySelector('.currents')
      const before = el.toDataURL()
      await new Promise(resolve => setTimeout(resolve, 160))
      return el.toDataURL() !== before
    })()`)
    try {
      await interact('true')
      assert.equal(await evaluate('document.querySelector("#state").dataset.state'), 'missing')
      const waitFor = async (code) => {
        for (let i = 0; i < 240; i++) {
          if (await evaluate(code)) return
          await new Promise(resolve => setTimeout(resolve, 40))
        }
        throw new Error('Expected ' + code + ' · ' + await evaluate('document.getElementById("transfer").innerText'))
      }
      await capture('get-desktop')
      assert.equal(await evaluate('document.querySelector("#hint").hidden'), true)
      await interact('document.getElementById("start").click()')
      await waitFor('document.getElementById("transferBar").value === 0.5')
      await capture('download')
      await interact('document.querySelector("[data-command=pause]").click()')
      await waitFor('document.getElementById("transfer").dataset.phase === "paused"')
      await interact('document.getElementById("start").click()')
      await waitFor('document.getElementById("transfer").dataset.phase === "ready"')
      assert.equal(installed, false)
      await capture('verified')
      await interact('document.getElementById("start").click()')
      await waitFor('document.getElementById("state").dataset.state === "ready"')
      assert.equal(installed, true)
      assert.ok(!fs.existsSync(feed))
      await interact('document.getElementById("manageDesktop").click()')
      await interact('document.querySelector("[data-setup=check]").click()')
      await waitFor('document.getElementById("transfer").dataset.phase === "available"')
      await capture('client-tools')
      await interact('document.getElementById("manageDesktop").click()')
      await interact('document.querySelector("[data-command=cancel]").click()')
      await waitFor('document.getElementById("transfer").hidden')
      assert.equal(await evaluate('document.querySelector("footer").innerText'), 'v' + require('../package.json').version)
      await interact('document.getElementById("github").click()')
      assert.equal(external, 'https://github.com/Onenightcarnival/deepseek-harness-desktop')
      await interact('document.querySelector("[data-page=settings]").click()')
      await select('language', 'en')
      assert.equal(await evaluate('document.documentElement.lang'), 'en')
      await select('theme', 'dark')
      assert.equal(nativeTheme.themeSource, 'dark')
      await toggle('openAtLogin')
      assert.equal(login, true)
      await toggle('openAtLogin')
      await toggle('closeToTray')
      win.close()
      assert.equal(win.isVisible(), false)
      win.show()
      await toggle('trayIcon')
      assert.equal(await evaluate('document.querySelector("[name=closeToTray]").disabled'), true)
      await toggle('trayIcon')
      await toggle('minimizeToTray')
      await toggle('startMinimized')
      const general = JSON.parse(fs.readFileSync(path.join(testDir, 'launcher.json'), 'utf8')).general
      assert.equal(general.startMinimized && general.minimizeToTray && !general.closeToTray, true)
      await capture('settings-dark')
      assert.match(await evaluate('document.querySelector("#desktopHint").innerText'), /Launch Desktop/)
      assert.doesNotMatch(await evaluate('document.querySelector("#settings").innerText'), /app-update\.yml/)
      await select('language', 'zh')
      await select('theme', 'light')
      await capture('settings')
      await interact('document.querySelector("[data-page=home]").click()')
      await interact('document.querySelector("#select").click()')
      assert.equal(await evaluate('document.querySelector("#state").dataset.state'), 'ready')
      assert.equal(await evaluate('document.querySelector(".brand img").naturalWidth'), 256)
      await interact('document.querySelector("nav [data-page=plugins]").click()')
      assert.equal(await evaluate('document.querySelector("#spec").disabled'), true)
      const dir = path.join(process.env.DSH_HOME, 'profiles/desktop')
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
        name: 'dsh-profile-desktop', dependencies: {}, dsh: { profile: { bundles: [] } },
      }))
      const gotoPage = name => interact('document.querySelector("nav [data-page=' + name + ']").click()')
      const yaml = path.join(dir, 'pnpm-workspace.yaml')
      const workspace = '# keep\npackages:\n  - .\nnodeLinker: hoisted\nautoInstallPeers: false\n'
      fs.writeFileSync(yaml, workspace)
      await gotoPage('environment')
      const switchBuilds = () => interact('document.querySelector("#allowAllBuilds").click()')
      await switchBuilds()
      assert.equal(confirmations, 1)
      assert.equal(fs.readFileSync(yaml, 'utf8'), workspace)
      approveBuilds = true
      await switchBuilds()
      assert.equal(confirmations, 2)
      assert.match(fs.readFileSync(yaml, 'utf8'), /dangerouslyAllowAllBuilds: true/)
      assert.equal(await evaluate('document.querySelector("#allowAllBuilds").checked'), true)
      await switchBuilds()
      assert.equal(confirmations, 2)
      assert.match(fs.readFileSync(yaml, 'utf8'), /dangerouslyAllowAllBuilds: false/)
      await capture('workspace')
      await interact('document.querySelector(".envActions button").click()')
      assert.match(await evaluate('document.querySelector("#envDialog textarea").value'), /# keep/)
      await interact('document.querySelector("#envDialog button").click()')
      await gotoPage('home')
      assert.equal(await evaluate('document.querySelectorAll("#home h3, #home [data-page]").length'), 0)
      assert.equal(await evaluate('document.getElementById("count").textContent'), '0')
      assert.equal(await evaluate('document.getElementById("proxyMode").textContent'), '直连')
      await capture('launch-light')
      await checkArtwork('light')
      await gotoPage('settings')
      assert.ok(await evaluate('document.querySelector("#desktopHint").hidden'))
      assert.equal(await evaluate('document.querySelectorAll("#general article").length'), 4)
      assert.ok(await evaluate('document.querySelector("#check").getBoundingClientRect().bottom <= innerHeight'))
      await capture('settings-light')
      await select('theme', 'dark')
      const setClient = name => interact('document.getElementById("' + name + '").click()')
      const switched = name => evaluate('document.getElementById("' + name + '").checked')
      assert.equal(await switched('accountMenu'), false)
      assert.equal(await switched('sessionLog'), false)
      assert.equal(await switched('nativeUpdates'), false)
      await setClient('nativeUpdates')
      assert.equal(await switched('nativeUpdates'), true)
      await setClient('nativeUpdates')
      assert.ok(!fs.existsSync(feed))
      await setClient('nativeUpdates')
      assert.equal(fs.readFileSync(feed, 'utf8'), feedText)
      await setClient('nativeUpdates')
      assert.equal(await switched('nativeUpdates'), false)
      approveBuilds = false
      await setClient('sessionLog')
      assert.equal(confirmations, 3)
      assert.equal(await switched('sessionLog'), false)
      await gotoPage('settings')
      await capture('desktop-settings')
      await interact('document.querySelector("#check").click()')
      await waitFor('!document.getElementById("check").disabled')
      assert.match(await evaluate('document.querySelector("#updateMessage").textContent'), /0\.5\.0/)
      await interact('document.getElementById("openUpdate").click()')
      assert.equal(external, 'https://github.com/Onenightcarnival/deepseek-harness-desktop/releases/tag/launcher-v0.5.0')
      await setClient('accountMenu')
      assert.equal(await switched('accountMenu'), true)
      approveBuilds = true
      await setClient('sessionLog')
      assert.equal(await switched('sessionLog'), true)
      await setClient('sessionLog')
      assert.equal(await switched('sessionLog'), false)
      await gotoPage('home')
      await capture('launch-dark')
      assert.ok(await evaluate('document.querySelector("#hint").hidden'))
      await checkArtwork('dark')
      const debug = win.webContents.debugger
      debug.attach()
      for (const value of ['reduce', 'no-preference']) {
        await debug.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] })
        await waitFor(`matchMedia('(prefers-reduced-motion: ${value})').matches`)
        await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))')
        assert.equal(await motion(), value === 'no-preference')
      }
      debug.detach()
      await evaluate('Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>{window.testPath=text}}})')
      await interact('document.querySelector("[data-copy=location]").click()')
      assert.equal(await evaluate('window.testPath'), client.exe)
      await gotoPage('settings')
      await select('language', 'en')
      win.setSize(790, 570)
      await capture('settings-compact')
      assert.equal(await evaluate('getComputedStyle(document.querySelector("#general")).gridTemplateColumns.split(" ").length'), 1)
      assert.ok(await evaluate('document.querySelector("main").scrollWidth <= document.querySelector("main").clientWidth'))
      await gotoPage('home')
      await capture('launch-compact')
      assert.ok(await evaluate('document.querySelector("#manageDesktop").offsetTop === document.querySelector("#start").offsetTop'))
      assert.ok(await evaluate('document.querySelector("#dir").getBoundingClientRect().bottom <= window.innerHeight'))
      assert.ok(await evaluate('document.querySelector("main").scrollWidth <= document.querySelector("main").clientWidth'))
      win.setSize(1040, 732)
      await gotoPage('settings')
      await select('language', 'zh')
      assert.equal(await evaluate('document.getElementById("migrationNav").hidden'), true)
      await interact('document.getElementById("showMigration").click()')
      await gotoPage('migration')
      assert.equal(await evaluate('document.querySelectorAll(".migrationRow").length'), 0)
      const web = path.join(process.env.DSH_HOME, 'profiles/web')
      fs.mkdirSync(web, { recursive: true })
      const legacyPatch = '- id: goal\n  config:\n    defaultMaxGoalRounds: 6\n'
      fs.writeFileSync(path.join(web, 'cordis.patch.yml'), legacyPatch)
      const localDir = path.join(web, 'package')
      fs.mkdirSync(localDir)
      fs.writeFileSync(path.join(localDir, 'package.json'), JSON.stringify({ name: 'local-plugin', version: '1.2.0' }))
      require('tar').c({ cwd: web, file: path.join(web, 'offline.tgz'), gzip: true, sync: true }, ['package'])
      fs.writeFileSync(path.join(web, 'package.json'), JSON.stringify({
        dependencies: {
          'offline-demo': 'file:.desktop-archives/demo.tgz', 'local-plugin': 'file:offline.tgz',
          '@linxin666/dsh-ssh': '0.4.26', 'dsh-better-sidebar': '0.35.1',
        },
      }))
      const storages = path.join(process.env.DSH_HOME, 'storages')
      const session = path.join(process.env.DSH_HOME, 'sessions/demo/session-demo')
      fs.mkdirSync(storages, { recursive: true })
      fs.mkdirSync(session, { recursive: true })
      fs.writeFileSync(path.join(storages, 'workspace.json'), JSON.stringify({
        tables: { workspaces: { demo: { sessionIds: ['session-demo'] } } },
      }))
      const events = [
        { type: 'session', version: 4, id: 'session-demo' },
        { type: 'permission/preset', seq: 0, data: { preset: 'auto' } },
      ]
      const compressed = require('node:zlib').zstdCompressSync(Buffer.from(events.map(e => JSON.stringify(e)).join('\n')))
      fs.writeFileSync(path.join(session, 'session.v4.jsonl.zstd'), compressed)
      const patch = path.join(dir, 'cordis.patch.yml')
      const originalPatch = '- id: goal\n  config:\n    defaultMaxGoalRounds: 3\n'
      fs.writeFileSync(patch, originalPatch)
      await gotoPage('migration')
      assert.match(await evaluate('document.querySelector(".sessionCheck").innerText'), /Auto Review/)
      const manualRow = () => evaluate('document.querySelector(".migrationGroup .migrationRow").innerText')
      const checkFooter = async () => {
        const result = await evaluate(`(() => {
          const list = document.querySelector('.migrationScroll')
          const bar = document.querySelector('.migrationActions')
          const before = bar.getBoundingClientRect()
          list.scrollTop = list.scrollHeight
          const last = [...list.querySelectorAll('.migrationRow')].at(-1).getBoundingClientRect()
          const end = bar.getBoundingClientRect()
          const ok = last.bottom <= end.top && list.getBoundingClientRect().bottom <= end.top &&
            end.top === before.top && end.bottom <= innerHeight && bar.scrollWidth <= bar.clientWidth &&
            list.scrollWidth <= list.clientWidth
          list.scrollTop = 0
          return ok
        })()`)
        assert.equal(result, true)
      }
      await checkFooter()
      assert.equal(await evaluate('document.querySelector(".migrationRow:nth-child(2) input").disabled'), false)
      assert.match(await evaluate('document.querySelector(".migrationRow:nth-child(2)").innerText'), /本地离线包/)
      assert.match(await manualRow(), /从 .tgz 安装.*[\s\S]*需手动处理/)
      assert.doesNotMatch(await manualRow(), /手动 HTTP 代理/)
      assert.equal(await evaluate('document.querySelector(".migrationGroup .migrationRow input").disabled'), true)
      await interact('document.querySelector(".migrationGroup .migrationRow:last-child input").click()')
      await interact('document.querySelector(".migrationActions .primary").click()')
      assert.equal(await evaluate('document.querySelectorAll("#migrationConfirm input").length'), 2)
      await interact('document.querySelector("#migrationConfirm button").click()')
      await interact('document.querySelector(".migrationGroup .migrationRow:last-child input").click()')
      await interact('document.querySelector(".migrationGroup:last-of-type .migrationRow input").click()')
      await capture('migration')
      await interact('document.querySelector(".migrationActions .primary").click()')
      assert.match(await evaluate('document.querySelector("#migrationConfirm").innerText'), /覆盖当前值/)
      assert.ok(await evaluate('document.querySelector("#migrationConfirm .primary").disabled'))
      await interact('document.querySelector("#migrationConfirm input").click()')
      await capture('migration-preview')
      await interact('document.querySelector("#migrationConfirm .primary").click()')
      assert.match(fs.readFileSync(patch, 'utf8'), /defaultMaxGoalRounds: 6/)
      assert.equal(fs.readFileSync(path.join(web, 'cordis.patch.yml'), 'utf8'), legacyPatch)
      assert.ok(!await evaluate('document.getElementById("migrationNav").classList.contains("attention")'))
      await interact('document.querySelector(".migrationBackup button").click()')
      await interact('document.querySelector("#migrationConfirm .primary").click()')
      assert.equal(fs.readFileSync(patch, 'utf8'), originalPatch)
      await gotoPage('settings')
      await select('language', 'en')
      await select('theme', 'light')
      await gotoPage('migration')
      assert.match(await manualRow(), /Install .tgz[\s\S]*Manual action required/)
      assert.doesNotMatch(await manualRow(), /Manual HTTP proxy/)
      win.setSize(790, 570)
      await checkFooter()
      await capture('migration-compact')
      win.setSize(1040, 732)
      await capture('migration-light')
      await gotoPage('settings')
      await select('language', 'zh')
      await select('theme', 'dark')
      const tag = 'v1.0.0'
      const asset = { name: 'demo-1.0.0.tgz', url: 'https://example.invalid/demo' }
      const entry = { id: 'demo', kind: 'module', name: 'demo', asset: 'demo', ext: 'tgz', title: { zh: '示例', en: 'Demo' } }
      const entries = ['bundle', 'module', 'module', 'module', 'file'].map((kind, index) => ({
        ...entry, id: 'demo' + index, name: 'demo' + index, kind, description: entry.title,
      }))
      fs.writeFileSync(path.join(testDir, 'featured-cache.json'), JSON.stringify({
        fetchedAt: Date.now(), releases: [{ tag, version: '1.0.0', assets: [asset] }], kernels: { [tag]: client.version },
        catalogs: { [tag]: entries }, sums: { [tag]: { [asset.name]: '0'.repeat(64) } },
      }))
      await interact('document.querySelector("nav [data-page=featured]").click()')
      while (!await evaluate('!!document.querySelector("#catalog button")')) await new Promise(resolve => setTimeout(resolve, 50))
      assert.equal(await evaluate('document.querySelector("#catalog button").disabled'), false)
      const setInstalled = async (name) => {
        const file = path.join(dir, 'package.json')
        const manifest = JSON.parse(fs.readFileSync(file, 'utf8'))
        fs.writeFileSync(file, JSON.stringify({ ...manifest, dependencies: { [name]: '1.0.0' } }))
        await interact('document.querySelector("nav [data-page=featured]").click()')
        while (!await evaluate('!!document.querySelector("#catalog .tag")')) await new Promise(resolve => setTimeout(resolve, 50))
      }
      await setInstalled('demo0')
      assert.ok(await evaluate('document.querySelector("#featured .guard").hidden'))
      assert.equal(await evaluate('document.querySelector(".module details").open'), false)
      await interact('document.querySelector(".module summary").click()')
      assert.ok(await evaluate('document.querySelector(".module details p").offsetHeight > 0'))
      await interact('document.querySelector(".module summary").click()')
      assert.equal(await evaluate('document.querySelectorAll(".module button").length'), 0)
      assert.equal(await evaluate('document.querySelectorAll(".file button").length'), 1)
      assert.equal(await evaluate('getComputedStyle(document.getElementById("catalog")).gridTemplateColumns.split(" ").length'), 2)
      const blockedModule = await evaluate('window.launcher.install("demo1", "1.0.0")')
      assert.equal(blockedModule.error, 'conflict')
      await capture('featured')
      const samples = path.join(__dirname, '../../dsh-toolkit/featured.json')
      if (fs.existsSync(samples)) {
        const actual = require('../featured.js').normalizeCatalog(JSON.parse(fs.readFileSync(samples, 'utf8')))
        const catalogFile = path.join(testDir, 'featured-cache.json')
        const previous = fs.readFileSync(catalogFile, 'utf8')
        const catalog = JSON.parse(previous)
        catalog.catalogs[tag] = actual
        catalog.releases[0].assets = actual.map(p => ({ ...asset, name: p.asset + '-1.0.0.' + p.ext }))
        catalog.sums[tag] = Object.fromEntries(catalog.releases[0].assets.map(a => [a.name, '0'.repeat(64)]))
        fs.writeFileSync(catalogFile, JSON.stringify(catalog))
        await setInstalled(actual.find(p => p.kind === 'bundle').name)
        await capture('toolkit')
        fs.writeFileSync(catalogFile, previous)
      }
      win.setSize(1360, 760)
      await setInstalled('demo1')
      assert.equal(await evaluate('document.querySelectorAll(".bundle button").length'), 0)
      assert.ok(await evaluate('getComputedStyle(document.getElementById("catalog")).gridTemplateColumns.split(" ").length') >= 3)
      const blockedBundle = await evaluate('window.launcher.install("demo0", "1.0.0")')
      assert.equal(blockedBundle.error, 'conflict')
      win.setSize(980, 700)
      await interact('document.querySelector("nav [data-page=network]").click()')
      await capture('network')
      await select('mode', 'manual')
      await interact('document.querySelector("[name=host]").value="127.0.0.1"; document.querySelector("[name=port]").value="7890"')
      await interact('document.querySelector("[name=login]").value="tester"; document.querySelector("[name=password]").value="fixture-pass"')
      await interact('document.querySelector("#proxy").requestSubmit()')
      assert.ok(!fs.readFileSync(path.join(testDir, 'launcher.json'), 'utf8').includes('fixture-pass'))
      await interact('document.querySelector("nav [data-page=home]").click()')
      assert.equal(await evaluate('document.getElementById("count").textContent'), '1')
      assert.equal(await evaluate('document.getElementById("proxyMode").textContent'), '手动 HTTP 代理')
      await new Promise(resolve => setTimeout(resolve, 200))
      fs.writeFileSync(path.join(testDir, 'home.png'), (await win.capturePage()).toPNG())
      await interact('document.querySelector("#start").click()')
      assert.ok(active)
      await capture('running')
      assert.equal(await evaluate('document.querySelector("#start").disabled'), false)
      const blocked = await evaluate('window.launcher.plugins("add", "demo")')
      assert.equal(blocked.error, 'quitDesktop')
      await gotoPage('settings')
      assert.equal(await evaluate('document.getElementById("accountMenu").disabled'), true)
      assert.match(await evaluate('document.getElementById("desktopHint").innerText'), /退出客户端/)
      assert.equal(await evaluate('document.getElementById("sessionLog").disabled'), true)
      assert.equal(await evaluate('document.getElementById("nativeUpdates").disabled'), true)
      const denied = await evaluate('window.launcher.saveDesktopSetting("accountMenu",false,"")')
      assert.equal(denied.error, 'quitDesktop')
      await gotoPage('environment')
      assert.equal(await evaluate('document.querySelector("#allowAllBuilds").disabled'), true)
      const locked = await evaluate('window.launcher.environmentApply({action:"policy",enabled:true})')
      assert.equal(locked.error, 'quitDesktop')
      win.close()
      assert.equal(win.isVisible(), false)
      console.log('PASS: Windows Launcher UI', testDir)
      clearTimeout(timeout)
      app.exit(0)
    } catch (error) {
      console.error(error)
      app.exit(1)
    }
  })
})
require('../launcher/main.js')
