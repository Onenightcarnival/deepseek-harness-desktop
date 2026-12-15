'use strict'
const { app, dialog } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const desktop = require('../launcher/desktop.js')

const root = path.resolve(__dirname, '../staging')
fs.mkdirSync(root, { recursive: true })
const testDir = fs.mkdtempSync(path.join(root, 'launcher-test-'))
app.setPath('userData', testDir)
process.env.DSH_HOME = path.join(testDir, 'home')
const original = desktop.inspectDesktop
const exe = process.env.LAUNCHER_TEST_EXE
const client = exe ? original(exe) : { exe: 'C:\\Demo\\DeepSeek Harness.exe', version: '0.3.0-rc.2' }
assert.ok(client, 'Missing official Desktop CLI')
desktop.detectDesktop = async () => null
desktop.inspectDesktop = file => file === client.exe ? client : null
let active = false
desktop.running = async () => active
desktop.launch = async (cmd) => {
  assert.equal(cmd.file, client.exe)
  assert.ok(cmd.args[0].startsWith('--proxy-server=http://127.0.0.1:'))
  active = true
}
dialog.showOpenDialog = async () => ({ filePaths: [client.exe] })
dialog.showErrorBox = (_title, message) => { console.error(message); app.exit(1) }
const timeout = setTimeout(() => { console.error('UI timeout'); app.exit(1) }, 30000)
app.once('browser-window-created', (_event, win) => {
  win.webContents.on('console-message', (_e, details) => {
    if (details.level === 'error') console.error(details.message)
  })
  win.webContents.once('did-finish-load', async () => {
    const evaluate = code => win.webContents.executeJavaScript(code)
    const interact = async (code) => {
      await evaluate(code)
      while (await evaluate('document.body.inert')) await new Promise(resolve => setTimeout(resolve, 50))
      if (await evaluate('document.querySelector("output").classList.contains("error")')) {
        throw new Error(await evaluate('document.querySelector("output").textContent'))
      }
    }
    try {
      await interact('true')
      assert.equal(await evaluate('document.querySelector("#state").dataset.state'), 'missing')
      await interact('document.querySelector("#select").click()')
      assert.equal(await evaluate('document.querySelector("#state").dataset.state'), 'ready')
      await interact('document.querySelector("nav [data-page=plugins]").click()')
      assert.equal(await evaluate('document.querySelector("#spec").disabled'), true)
      const dir = path.join(process.env.DSH_HOME, 'profiles/desktop')
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
        name: 'dsh-profile-desktop', dependencies: {}, dsh: { profile: { bundles: [] } },
      }))
      const tag = 'v1.0.0'
      const asset = { name: 'demo-1.0.0.tgz', url: 'https://example.invalid/demo' }
      const entry = { id: 'demo', kind: 'module', name: 'demo', asset: 'demo', ext: 'tgz', title: { zh: '示例', en: 'Demo' } }
      fs.writeFileSync(path.join(testDir, 'featured-cache.json'), JSON.stringify({
        fetchedAt: Date.now(), releases: [{ tag, version: '1.0.0', assets: [asset] }], kernels: { [tag]: client.version },
        catalogs: { [tag]: [{ ...entry, description: entry.title }] }, sums: { [tag]: { [asset.name]: '0'.repeat(64) } },
      }))
      await interact('document.querySelector("nav [data-page=featured]").click()')
      while (!await evaluate('!!document.querySelector("#catalog button")')) await new Promise(resolve => setTimeout(resolve, 50))
      assert.equal(await evaluate('document.querySelector("#catalog button").disabled'), false)
      await interact('document.querySelector("nav [data-page=network]").click()')
      await interact('document.querySelector("select").value="manual"; document.querySelector("select").onchange()')
      await interact('document.querySelector("[name=host]").value="127.0.0.1"; document.querySelector("[name=port]").value="7890"')
      await interact('document.querySelector("[name=login]").value="tester"; document.querySelector("[name=password]").value="fixture-pass"')
      await interact('document.querySelector("#proxy").requestSubmit()')
      assert.ok(!fs.readFileSync(path.join(testDir, 'launcher.json'), 'utf8').includes('fixture-pass'))
      await interact('document.querySelector("nav [data-page=home]").click()')
      await new Promise(resolve => setTimeout(resolve, 200))
      fs.writeFileSync(path.join(testDir, 'home.png'), (await win.capturePage()).toPNG())
      await interact('document.querySelector("#start").click()')
      assert.ok(active)
      assert.equal(await evaluate('document.querySelector("#start").disabled'), true)
      const blocked = await evaluate('window.launcher.plugins("add", "demo")')
      assert.equal(blocked.error, 'quitDesktop')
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
