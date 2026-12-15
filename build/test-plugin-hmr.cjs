'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawn, execFileSync } = require('node:child_process')
const { once } = require('node:events')
const { setTimeout: pause } = require('node:timers/promises')

const root = path.resolve(__dirname, '..')
const runtime = process.env.DSHDESKTOP_TEST_RUNTIME || path.join(root, 'staging', process.platform + '-' + process.arch, 'dsh')
const cli = path.join(runtime, 'node_modules/@deepseek-ai/dsh/lib/bin.js')
const pnpm = path.join(runtime, 'tools/node_modules/pnpm/bin/pnpm.cjs')
const args = ['--expose-internals', cli]
const name = '@local-test/live-panel'
const source = path.join(root, 'plugins/dsh-desktop-activity/index.js').replaceAll('\\', '/')

/** Local fixture with independently observable client and server versions, and one row switched off. */
function pack(home, version) {
  const release = Math.min(version, 2)
  const dir = path.join(home, 'package')
  fs.mkdirSync(dir, { recursive: true })
  const manifest = {
    name, version: release + '.0.0', type: 'module', engines: { dsh: '>=0.3.0-rc.1' },
    exports: { '.': './index.js', './client': './client.js' },
    dsh: { bundle: { patch: './cordis.patch.yml' }, client: { platform: 'web', inject: [] } },
  }
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(manifest))
  fs.writeFileSync(path.join(dir, 'cordis.patch.yml'), JSON.stringify([{ insert: [{ id: 'qa-panel', name }, { id: 'qa-off', name, disabled: true }] }]))
  fs.writeFileSync(path.join(dir, 'client.js'), 'window.__ModuleLoader__.load({id:"' + name +
    '",factory(){return {name:"qa-client-' + version + '",apply(){}}}})\n')
  fs.writeFileSync(path.join(dir, 'index.js'), [
    'export const inject=["webServer"]',
    'export function apply(ctx){ctx.effect(()=>ctx.webServer.register({kind:"exact",auth:"required",path:"/api/qa-panel",',
    'handler(req,res){res.end("qa-' + version + '")}}))}',
  ].join('\n'))
  const tgz = path.join(home, 'p' + release + '.tgz')
  execFileSync('tar', ['-czf', tgz, '-C', home, 'package'], { windowsHide: true })
  return 'file:' + tgz.replaceAll('\\', '/')
}

/** Actual shell command and IPC path, isolated from the current desktop and its proxy. */
function shellCommands(child, home, env) {
  const code = fs.readFileSync(path.join(root, 'main.js'), 'utf8')
  const source = code.slice(code.indexOf('const ARCHIVE_PREFIX = '), code.indexOf('let pluginWindow = null'))
  return require('node:vm').runInNewContext(source + '\n;({ install: runDshCli, displayedSpecs })', {
    crypto: require('node:crypto'), path, fs, setTimeout, clearTimeout, spawn, serverProc: child,
    pluginOperations: 0, environmentBusy: false, restartingServer: false, featuredBusy: false,
    profileEnvironment: () => require('../profile-environment').environment(path.join(home, '.dsh/profiles/web')),
    process: { env, execPath: process.execPath }, app: { getPath: () => home }, dshEntry: () => cli,
    writeCliLaunchers: () => home, nodePreloadArgs: () => [], prependEnvPath: value => value,
    withProxyEnv: value => value, withNodePreloadEnv: value => value, environmentError: String, t: String,
  })
}

/** Launch the bundled CLI against an isolated profile. No desktop or network registry is required. */
async function test(home) {
  const patch = path.join(home, 'overlay.yml')
  fs.writeFileSync(patch, JSON.stringify([{ insert: [{ id: 'desktop-activity', name: source }] }]))
  const env = { ...process.env, DSH_HOME: path.join(home, '.dsh'), HOME: home, USERPROFILE: home, npm_config_offline: 'true' }
  const key = Object.keys(env).find(k => k.toLowerCase() === 'path') || 'PATH'
  env[key] = home + path.delimiter + env[key]
  const win = process.platform === 'win32'
  const shim = (win ? '@echo off\r\n' : '#!/bin/sh\nexec ') + '"' + process.execPath + '" "' + pnpm +
    '" --config.auto-install-peers=false --config.offline=true ' + (win ? '%*\r\n' : '"$@"\n')
  fs.writeFileSync(path.join(home, win ? 'pnpm.cmd' : 'pnpm'), shim, { mode: 0o700 })
  const opts = { cwd: home, env, windowsHide: true }
  const child = spawn(process.execPath, [...args, 'web', '--patch', patch, '--no-open', '--port', '0'], {
    ...opts, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  })
  let logs = ''
  const append = (data) => { logs += data.toString() }
  child.stdout.on('data', append)
  child.stderr.on('data', append)
  try {
    let url
    for (let i = 0; i < 200 && child.exitCode === null; i++) {
      await pause(150)
      url = logs.match(/dsh web: (http:\/\/127\.0\.0\.1:\d+\/\S+)/)?.[1]
      if (url) break
    }
    assert(url, 'kernel failed to start')
    const res = await fetch(url, { redirect: 'manual' })
    const cookie = res.headers.getSetCookie().map(v => v.split(';')[0]).join('; ')
    const get = route => fetch(new URL(route, url), { headers: { cookie }, signal: AbortSignal.timeout(10000) })
    const { install, displayedSpecs } = shellCommands(child, home, env)
    const profile = path.join(home, '.dsh/profiles/web')
    const shown = () => displayedSpecs(JSON.parse(fs.readFileSync(path.join(profile, 'package.json'), 'utf8')).dependencies)[name]
    // Build 3 replaces version 2 at the same path and keeps its package version.
    for (const version of [1, 2, 3, 0]) {
      const operation = version ? ['add', pack(home, version)] : ['remove', name]
      const result = await install(['plugin', '--profile', 'web', ...operation], version === 1)
      assert.equal(result.code, 0, result.output)
      assert.equal(result.restartRequired, false, result.output)
      // The list shows the chosen path, not the content-addressed copy the profile depends on.
      if (version) assert.equal(shown(), operation[1])
      if (version === 3) {
        fs.rmSync(path.join(profile, '.desktop-archives/sources.json'))
        assert.equal(shown(), '本地 .tgz（v{0}）')
      }
      const response = await get('/api/qa-panel')
      const html = await (await get('/')).text()
      const resource = html.match(/plugins\/\?\?@local-test\/live-panel\/client\.js&rev=[\da-f]+/)?.[0]
      console.log({ pid: child.pid, version, restart: result.restartRequired, status: response.status, resource })
      if (version) {
        assert.equal(await response.text(), 'qa-' + version)
        assert(resource)
        assert((await (await get('/' + resource)).text()).includes('qa-client-' + version))
      } else {
        assert.equal(response.status, 404)
        assert.equal(resource, undefined)
      }
    }
  } catch (error) {
    console.error(logs.replace(/https?:\/\/\S+/g, '[url]').slice(-1400))
    throw error
  } finally {
    if (child.exitCode === null) {
      const exited = once(child, 'close')
      child.kill()
      await exited
    }
  }
}

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'desktop-hmr-'))
test(home).catch((error) => { console.error(error); process.exitCode = 1 }).finally(() => {
  if (path.dirname(home) === path.resolve(os.tmpdir()) && path.basename(home).startsWith('desktop-hmr-')) {
    fs.rmSync(home, { recursive: true, force: true })
  }
})
