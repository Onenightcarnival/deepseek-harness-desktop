'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { environment, workspace, recommended } = require('../profile-environment')

const config = 'pnpm-workspace.yaml'
const legacy = '# keep\n# user settings\nautoInstallPeers: false\nallowBuilds:\n  local: false\n'
const modules = 'node_modules'
const manifest = 'package.json'
const metadata = path.join(modules, '.modules.yaml')

/** A disposable web profile with a normal dependency and a compatibility stub. */
function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'desktop-environment-'))
  const dir = path.join(home, 'profiles/web')
  const file = rel => path.join(dir, rel)
  const put = (rel, value) => {
    fs.mkdirSync(path.dirname(file(rel)), { recursive: true })
    fs.writeFileSync(file(rel), value)
  }
  t.after(() => {
    if (path.dirname(home) === path.resolve(os.tmpdir()) && path.basename(home).startsWith('desktop-environment-')) {
      fs.rmSync(home, { recursive: true, force: true })
    }
  })
  put(config, legacy)
  put(manifest, JSON.stringify({ name: 'environment-test', private: true, dependencies: { example: '1.0.0' } }))
  put(metadata, 'nodeLinker: isolated\n')
  const dep = JSON.stringify({ name: 'example', version: '1.0.0' })
  put('node_modules/example/package.json', dep)
  put('node_modules/example/index.js', 'before')
  put('node_modules/local-stub/package.json', '{}')
  put('node_modules/local-stub/.dsh-desktop-stub', '')
  const manager = environment(dir)
  const request = (action = 'migrate') => ({ action, revision: manager.status().revision })
  const install = () => {
    put(metadata, '{"nodeLinker":"hoisted"}')
    put('node_modules/example/package.json', dep)
    put('node_modules/example/index.js', 'after')
  }
  const read = rel => fs.readFileSync(file(rel), 'utf8')
  return { manager, request, file, put, read, install, dir, home }
}

const intact = (base, name) => fs.existsSync(path.join(base, name, 'index.js'))

test('desktop workspace policy preserves YAML, skips rebuild and restores separately from web', async (t) => {
  const f = fixture(t)
  const dir = path.join(f.home, 'profiles/desktop')
  fs.mkdirSync(dir)
  fs.writeFileSync(path.join(dir, manifest), f.read(manifest))
  fs.writeFileSync(path.join(dir, config), legacy)
  const manager = environment(dir)
  const state = manager.status()
  assert.notEqual(manager.root, f.manager.root)
  assert.equal(state.allowAll, false)
  const enable = { action: 'policy', enabled: true, revision: state.revision }
  const fail = () => assert.fail('policy must not reinstall packages')
  const commit = await manager.replace(enable, fail)
  assert.equal(manager.status().allowAll, true)
  assert.match(manager.status().text, /# user settings/)
  assert.equal(workspace(manager.status().text).getIn(['allowBuilds', 'local']), false)
  commit()
  assert.throws(() => manager.plan(enable), /重新检测/)
  assert.equal(f.manager.status().backups.length, 0)
  const after = manager.status()
  const metadataPath = path.join(dir, metadata)
  fs.mkdirSync(path.dirname(metadataPath), { recursive: true })
  fs.writeFileSync(metadataPath, 'nodeLinker: isolated\n')
  assert.equal(manager.status().backups[0].compatible, false)
  fs.unlinkSync(metadataPath)
  const restore = await manager.replace({ action: 'restore', revision: after.revision, id: after.backups[0].id }, fail)
  restore()
  assert.equal(manager.status().text, legacy)
  await manager.replace(enable, fail)
  assert.equal(manager.pending(), true)
  manager.recover()
  assert.equal(manager.status().text, legacy)
  assert.throws(() => workspace('dangerouslyAllowAllBuilds: "true"'))
  assert.throws(() => workspace('dangerously-allow-all-builds: true'))
  assert.throws(() => workspace('dangerouslyAllowAllBuilds: true\ndangerouslyAllowAllBuilds: false'))
})

test('migration, manual restore, stale editor and unmanaged packages', async (t) => {
  const { manager, request, read, install, file, put } = fixture(t)
  const before = request()
  assert.equal(manager.status().state, 'legacy')
  const commit = await manager.replace(before, install, intact)
  assert.equal(manager.status().pending, true)
  commit()
  assert.equal(manager.status().state, 'ready')
  assert.equal(manager.status().pending, false)
  assert.match(read(config), /# user settings/)
  assert.match(read(config), /local: false/)
  assert.equal(read('node_modules/example/index.js'), 'after')
  assert(fs.existsSync(file('node_modules/local-stub/.dsh-desktop-stub')))
  assert.throws(() => manager.plan(before), /重新检测/)
  const restore = request('restore')
  assert.throws(() => manager.plan({ ...restore, id: '../web' }), /备份/)
  put('cordis.patch.yml', '# new user preferences')
  const id = manager.status().backups[0].id
  const done = await manager.replace({ ...request('restore'), id }, null, intact)
  done()
  assert.equal(read('node_modules/example/index.js'), 'before')
  assert.equal(read(config), legacy)
  assert.equal(read('cordis.patch.yml'), '# new user preferences')
  assert.equal(manager.status().backups.length, 1)
})

test('configuration detection, duplicate YAML keys, isolated layouts and explicit defaults', (t) => {
  const { manager, file, put } = fixture(t)
  assert.equal(workspace(recommended('')).get('nodeLinker'), 'hoisted')
  assert(!recommended('').includes('dangerouslyAllowAllBuilds'))
  assert.throws(() => workspace('nodeLinker: isolated\nnodeLinker: hoisted'))
  assert.throws(() => workspace('packages: ["../*"]'))
  put(config, 'broken: [')
  assert.equal(manager.status().state, 'invalid')
  put(config, 'nodeLinker: hoisted')
  assert.equal(manager.status().state, 'mismatch')
  fs.unlinkSync(file(config))
  assert.equal(manager.status().state, 'missing')
})

test('interrupted rebuild and failed verification restore the old modules, lockfile and configuration', async (t) => {
  const { dir, manager, request, install, put, read } = fixture(t)
  put('pnpm-lock.yaml', 'before')
  await assert.rejects(manager.replace(request(), () => {
    put('pnpm-lock.yaml', 'changed')
    put(metadata, 'nodeLinker: hoisted')
    throw new Error('offline')
  }, intact), /offline/)
  assert(environment(dir).recover())
  assert.equal(read('pnpm-lock.yaml'), 'before')
  assert.equal(read(config), legacy)
  await assert.rejects(manager.replace(request(), install, () => false), /校验失败/)
  assert(manager.recover())
  assert(!manager.recover())
  assert.equal(read('node_modules/example/index.js'), 'before')
  await manager.replace(request(), install, intact)
  assert(environment(dir).recover())
  assert.equal(read('node_modules/example/index.js'), 'before')
})

test('real pnpm migrates a local tgz without network or lockfile changes', { skip: !process.env.DSHDESKTOP_TEST_RUNTIME }, async (t) => {
  const { manager, request, dir, put, read, home } = fixture(t)
  const pnpm = path.join(process.env.DSHDESKTOP_TEST_RUNTIME, 'tools/node_modules/pnpm/bin/pnpm.cjs')
  const pkg = path.join(home, 'package')
  fs.mkdirSync(pkg)
  fs.writeFileSync(path.join(pkg, manifest), read('node_modules/example/package.json'))
  fs.writeFileSync(path.join(pkg, 'index.js'), 'module.exports = {}')
  const tgz = path.join(home, 'example.tgz')
  execFileSync('tar', ['-czf', tgz, '-C', home, 'package'], { windowsHide: true })
  put(manifest, JSON.stringify({ name: 'environment-test', private: true, dependencies: { example: 'file:../../example.tgz' } }))
  const args = [pnpm, '--config.auto-install-peers=false', 'install', '--offline', '--ignore-scripts', '--ignore-pnpmfile']
  const run = flags => execFileSync(process.execPath, [...args, ...flags], { cwd: dir, windowsHide: true })
  run(['--lockfile-only'])
  const lock = read('pnpm-lock.yaml')
  const commit = await manager.replace(request(), () => run(['--frozen-lockfile']), intact)
  commit()
  assert.equal(manager.status().state, 'ready')
  assert.equal(read('pnpm-lock.yaml'), lock)
  assert(!fs.lstatSync(path.join(dir, modules, 'example')).isSymbolicLink())
})
