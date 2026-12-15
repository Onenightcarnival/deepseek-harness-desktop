'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const desktop = require('../launcher/desktop.js')
const { createForwarder } = require('../proxy-forward.js')
const pkg = require('../package.json')

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'DSH launcher & tests-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  return (file, data = '') => {
    const dest = path.join(root, file)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.writeFileSync(dest, typeof data === 'string' ? data : JSON.stringify(data))
    return dest
  }
}

test('同名旧壳、缺失 CLI 及错误的包标识均不可启动', (t) => {
  const write = fixture(t)
  const exe = write('DeepSeek Harness.exe')
  write('resources/dsh/package.json', {})
  assert.equal(desktop.inspectDesktop(exe), null)
  write('resources/runtime/cli/bin/dsh.cmd')
  const cli = write('resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js')
  const version = '0.3.0-rc.2'
  write('resources/app.asar/package.json', { name: 'deepseek-harness-desktop', version })
  assert.equal(desktop.inspectDesktop(exe), null)
  write('resources/app.asar/package.json', { name: '@deepseek-ai/dsh-desktop', version })
  assert.deepEqual(desktop.inspectDesktop(exe), { exe, version, cli })
})

test('web 独立，desktop 初始化后按声明读取插件', (t) => {
  const write = fixture(t)
  const home = path.dirname(write('a'))
  assert.equal(desktop.desktopHome(home, '~/custom'), path.join(home, 'custom'))
  const pkg = { name: 'dsh-profile-desktop', dependencies: { '@scope/demo': '1', '../bad': '1' }, dsh: { profile: { bundles: [] } } }
  write('profiles/web/package.json', pkg)
  assert.equal(desktop.profileInfo(home).initialized, false)
  write('profiles/desktop/package.json', '!')
  assert.equal(desktop.profileInfo(home).invalid, true)
  write('profiles/desktop/package.json', pkg)
  write('profiles/desktop/node_modules/@scope/demo/package.json', { version: '1.2.3' })
  const profile = desktop.profileInfo(home)
  assert.deepEqual(profile.plugins, [{ name: '@scope/demo', version: '1.2.3' }])
  assert.deepEqual(desktop.pluginArgs('remove', '@scope/demo', profile), ['remove', '@scope/demo'])
  assert.throws(() => desktop.pluginArgs('remove', 'other', profile))
  assert.deepEqual(desktop.pluginArgs('add', '@scope/demo@1.0.0-rc.1', profile), ['add', '@scope/demo@1.0.0-rc.1'])
  for (const input of ['--help', 'file:abc', 'name & del', '../demo']) assert.throws(() => desktop.pluginArgs('add', input, profile))
})

test('代理与 CLI 参数独立，密码和继承的代理不进入客户端', () => {
  const client = { exe: 'DeepSeek Harness.exe', cli: 'app.asar/cli.js' }
  const source = { Electron_Run_As_Node: '1', Https_Proxy: 'old', ALL_PROXY: 'old' }
  const direct = desktop.command(client, 'home', { mode: 'none' }, 9, null, source)
  assert.deepEqual(direct.env, { DSH_HOME: 'home' })
  assert.deepEqual(direct.args, ['--no-proxy-server'])
  const manual = { mode: 'manual', password: 'secret' }
  const proxied = desktop.command(client, 'home', manual, 9999, null, source)
  assert.equal(proxied.env.HTTPS_PROXY, 'http://127.0.0.1:9999')
  assert.equal(proxied.args[0], '--proxy-server=' + proxied.env.HTTPS_PROXY)
  assert.ok(!JSON.stringify(proxied).includes('secret'))
  assert.throws(() => desktop.command(client, 'home', manual, 0))
  const spec = 'file:D:/a b & c.tgz'
  const cli = desktop.command(client, 'home', manual, 9999, ['add', spec], source)
  assert.equal(cli.env.ELECTRON_RUN_AS_NODE, '1')
  assert.deepEqual(cli.args, ['--expose-internals', client.cli, 'plugin', '--profile', 'desktop', 'add', spec])
})

test('回环转发器将外部 HTTP 请求交给指定代理', async (t) => {
  const upstream = http.createServer((req, res) => res.end(req.url))
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve))
  t.after(() => upstream.close())
  const fwd = await createForwarder({ getConfig: () => ({ mode: 'manual', host: '127.0.0.1', port: upstream.address().port }) })
  t.after(() => fwd.close())
  const target = 'http://example.invalid/test'
  const result = await new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: fwd.port, path: target, agent: false }, (res) => {
      let body = ''
      res.on('data', (chunk) => { body += chunk })
      res.on('end', () => resolve(body))
    }).on('error', reject)
  })
  assert.equal(result, target)
})

test('Windows Launcher 与旧壳使用不同的安装及发布标识', () => {
  assert.equal(pkg.main, 'launcher/main.js')
  assert.notEqual(pkg.build.appId, 'ai.deepseek.harness.desktop')
  assert.equal(pkg.build.win.requestedExecutionLevel, 'asInvoker')
  assert.equal(pkg.build.afterPack, undefined)
  assert.equal(pkg.build.extraResources, undefined)
  assert.equal(pkg.build.publish, null)
})
