'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const os = require('node:os')

function run(program, args, options) {
  const r = spawnSync(program, args, { stdio: 'inherit', ...options })
  if (r.error) throw r.error
  return r.status
}

const target = process.env.CARGO_TARGET_DIR || path.resolve('src-tauri/target')
assert.equal(run('cargo', ['build', '--manifest-path', 'src-tauri/Cargo.toml', '--release', '--locked', '--features', 'smoke,custom-protocol']), 0)

for (const exe of ['', process.env.LAUNCHER_TEST_EXE].filter(item => item !== undefined)) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-tauri-test-'))
  function fixture(name, data) {
    const file = path.join(root, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data))
    return file
  }
  fixture('fixture', '')
  fixture('data/launcher.json', { migrationVisible: true, general: { language: 'zh' } })
  fixture('home/profiles/desktop/package.json', { name: 'dsh-profile-desktop', dependencies: {}, dsh: { profile: { bundles: [] } } })
  fixture('home/profiles/desktop/pnpm-workspace.yaml', 'nodeLinker: hoisted\npackages:\n  - .\n')
  fixture('home/profiles/web/cordis.patch.yml', '- id: goal\n  config:\n    defaultMaxGoalRounds: 6\n')
  const before = '- id: goal\n  config:\n    defaultMaxGoalRounds: 3\n'
  const patch = fixture('home/profiles/desktop/cordis.patch.yml', before)
  const title = { zh: '示例', en: 'Demo' }
  fixture('data/featured-cache.json', {
    fetchedAt: Date.now(), releases: [{ tag: 'v1.0.0', version: '1.0.0', assets: [] }],
    kernels: { 'v1.0.0': '>=0.3.0-rc.1 <0.4.0-0' }, sums: { 'v1.0.0': {} },
    catalogs: { 'v1.0.0': [{ id: 'demo', name: 'demo', kind: 'module', asset: 'demo', ext: 'tgz', title, description: title }] },
  })
  const env = { ...process.env, DSH_TEST_ROOT: root, WEBVIEW2_USER_DATA_FOLDER: path.join(root, 'webview') }
  if (exe) env.LAUNCHER_TEST_EXE = exe
  else delete env.LAUNCHER_TEST_EXE
  console.log('WebView fixture', root)
  const binary = process.platform === 'win32' ? 'dsh-launcher.exe' : 'dsh-launcher'
  const status = run(path.join(target, 'release', binary), [], { env, timeout: env.DSH_TEST_DRAG === '1' ? 200000 : 65000 })
  const result = JSON.parse(fs.readFileSync(path.join(root, 'data/result.json'), 'utf8'))
  console.log(result)
  assert.ok(result.ok)
  assert.equal(status, 0)
  assert.equal(result.version, require('../package.json').version)
  assert.equal(result.desktop === 'missing', !exe)
  assert.ok(!fs.readFileSync(path.join(root, 'data/launcher.json'), 'utf8').includes('fixture-secret'))
  assert.match(fs.readFileSync(patch, 'utf8'), /defaultMaxGoalRounds: 3/)
}
