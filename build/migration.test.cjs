'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const yaml = require('yaml')
const { zstdCompressSync } = require('node:zlib')
const { migration, legacyPresent, legacyProxy } = require('../launcher/migration.js')
const { preferences } = require('../launcher/preferences.js')
const { sessions } = require('../launcher/migration-sessions.js')
const { localInstallSpec } = require('../launcher/migration-local.js')
const { digest } = require('../launcher/migration-store.js')
const tar = require('tar')
const { pluginFailure, command } = require('../launcher/desktop.js')

const auto = '@deepseek-ai/dsh-experimental-auto-review'
const patch = 'profiles/desktop/cordis.patch.yml'
const manifest = 'profiles/desktop/package.json'
const legacy = 'profiles/web/cordis.patch.yml'
const userPatch = '# comment\n- id: ui-settings-account\n  config: { enabled: true }\n- id: goal\n  config: { defaultMaxGoalRounds: 4 }\n'

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-migration-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const file = key => path.join(root, key)
  const text = key => fs.readFileSync(file(key), 'utf8')
  const put = (key, data) => {
    fs.mkdirSync(path.dirname(file(key)), { recursive: true })
    fs.writeFileSync(file(key), Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data))
  }
  put(manifest, { name: 'dsh-profile-desktop', dependencies: {}, dsh: { profile: { bundles: [] } } })
  put(patch, userPatch)
  const settings = { migrationDone: false, proxy: null, general: preferences({ language: 'en' }) }
  const env = {
    home: root, legacy: file('old'), userData: file('launcher'), version: '0.3.0-rc.2',
    getSettings: () => ({ ...settings }),
    setSettings: async change => Object.assign(settings, change),
    normalizeProxy: value => value, encodeProxy: p => ({ mode: p.mode, secret: Buffer.from(p.password).toString('base64') }),
    decodeProxy: p => p || { mode: 'none' },
    seal: data => Buffer.from(data).toString('base64'), unseal: data => Buffer.from(data.toString(), 'base64').toString(),
    guard: async () => {},
    add: async (plugin) => {
      const pkg = JSON.parse(text(manifest))
      pkg.dependencies[plugin.name] = plugin.version
      pkg.dsh.profile.bundles.push(plugin.name)
      put(manifest, pkg)
      put('profiles/desktop/node_modules/' + plugin.name + '/package.json', { version: plugin.version })
    },
    remove: async (name) => {
      const pkg = JSON.parse(text(manifest))
      delete pkg.dependencies[name]
      pkg.dsh.profile.bundles = pkg.dsh.profile.bundles.filter(n => n !== name)
      put(manifest, pkg)
    },
  }
  const service = migration(env)
  return { env, settings, file, put, text, ...service }
}

function request(scan, labels, overrides) {
  const rows = scan.rows.filter(r => labels.includes(r.label))
  assert.equal(rows.length, labels.length)
  return { token: scan.token, ids: rows.map(r => r.id), confirmed: true, ...overrides }
}

test('只读扫描、差异选择、脱敏、原文备份和重新启动后恢复', async (t) => {
  const f = fixture(t)
  assert.equal(legacyPresent(f.env.home, f.env.legacy), false)
  const source = [
    { id: 'goal', config: { defaultMaxGoalRounds: 8 } },
    { id: 'agent-default-model', config: { model: 'alpha', provider: 'custom' } },
    { id: 'llm-pi-ai', config: { providers: { a: { apiKey: 'hidden-key' } } } },
    { insert: [{ id: 'mcp-demo', name: '@deepseek-ai/dsh-mcp-client', disabled: true,
      config: { serverName: 'demo', command: 'hidden-command', env: { PASS: 'hidden-password' } } }] },
    { id: 'ui-settings-account', config: { enabled: false } },
  ]
  f.put(legacy, yaml.stringify(source))
  assert.equal(legacyPresent(f.env.home, f.env.legacy), true)
  const scan = await f.scan()
  assert.equal(scan.rows.length, 4)
  assert.doesNotMatch(JSON.stringify(scan), /hidden-/)
  assert.equal(fs.existsSync(f.env.userData), false)
  assert.equal(scan.rows.find(r => r.label === 'goal').status, 'conflict')
  const selected = request(scan, ['goal', 'demo', 'llm-pi-ai'])
  await assert.rejects(f.apply({ ...selected, confirmed: false }), /confirmRisk/)
  await f.apply(selected)
  assert.equal(f.text(legacy), yaml.stringify(source))
  assert.match(f.text(patch), /# comment/)
  const result = yaml.parse(f.text(patch))
  assert.equal(result.length, 4)
  assert.equal(result[0].config.enabled, true)
  assert.equal(result[1].config.defaultMaxGoalRounds, 8)
  assert.equal(result.find(r => r.insert).insert[0].disabled, true)
  assert.ok(!result.some(r => r.id === 'agent-default-model'))
  const resumed = migration(f.env)
  const post = await resumed.scan()
  assert.equal(post.rows.find(r => r.label === 'demo').status, 'same')
  await resumed.restore(post.backup.id)
  assert.equal(f.text(patch), userPatch)
  assert.equal(f.settings.migrationDone, false)
})

test('模型按 id 合并，目标独有模型和服务商保留，冲突 MCP 编号禁止覆盖', async (t) => {
  const f = fixture(t)
  const model = list => ({ id: 'llm-pi-ai', config: { providers: list } })
  f.put(patch, yaml.stringify([model({ x: { models: [{ id: 'a' }, { id: 'b', name: 'b' }] }, y: {} }),
    { insert: [{ id: 'mcp-a', name: 'unrelated' }] }]))
  f.put(legacy, yaml.stringify([model({ x: { models: [{ id: 'b', name: 'new' }] } }),
    { insert: [{ id: 'mcp-a', name: '@deepseek-ai/dsh-mcp-client', config: { serverName: 'a' } }] }]))
  const scan = await f.scan()
  assert.equal(scan.rows.find(r => r.label === 'a').status, 'manual')
  await assert.rejects(f.apply(request(scan, ['a'])), /stale/)
  await f.apply(request(scan, ['llm-pi-ai']))
  const result = yaml.parse(f.text(patch))[0].config.providers
  assert.deepEqual(result, { x: { models: [{ id: 'a' }, { id: 'b', name: 'new' }] }, y: {} })
})

test('扫描后修改、客户端运行和恢复前修改均不能覆盖', async (t) => {
  const f = fixture(t)
  f.put(legacy, '- id: goal\n  config: { defaultMaxGoalRounds: 9 }\n')
  const scan = await f.scan()
  f.put(patch, '[]')
  await assert.rejects(f.apply(request(scan, ['goal'])), /stale/)
  const fresh = await f.scan()
  f.env.guard = async () => { throw new Error('quitDesktop') }
  await assert.rejects(f.apply(request(fresh, ['goal'])), /quitDesktop/)
  f.env.guard = async () => {}
  await f.apply(request(fresh, ['goal']))
  const { backup } = await f.scan()
  f.put(patch, '# later\n[]')
  await assert.rejects(f.restore(backup.id), /backupChanged/)
  assert.equal(f.text(patch), '# later\n[]')
})

test('工作区 Auto 诊断、损坏与缺失文件、权限二次确认、固定官方版本', async (t) => {
  const f = fixture(t)
  const ids = ['auto', 'bad', 'missing', 'archived']
  f.put('storages/workspace.json', { global: { archivedSessionIds: ['archived'] }, tables: { workspaces: { ws: { sessionIds: ids } } } })
  const events = [{ type: 'session', version: 4, id: 'auto' }, { type: 'permission/preset', seq: 0, data: { preset: 'auto' } }]
  f.put('sessions/bucket/auto/session.v4.jsonl.zstd', zstdCompressSync(Buffer.from(events.map(e => JSON.stringify(e)).join('\n'))))
  f.put('sessions/bucket/bad/session.v4.jsonl.zstd', 'bad')
  assert.deepEqual(await sessions(f.env.home), { total: 3, auto: 1, failed: 1, missing: 1 })
  const scan = await f.scan()
  await assert.rejects(f.apply(request(scan, [auto])), /confirmRisk/)
  await f.apply(request(scan, [auto], { autoConfirmed: true }))
  assert.equal(JSON.parse(f.text(manifest)).dependencies[auto], f.env.version)
  const after = await f.scan()
  assert.equal(after.stats.autoActive, true)
  await assert.rejects(f.restore(after.backup.id), /confirmRisk/)
  await f.restore(after.backup.id, true)
  assert.deepEqual(JSON.parse(f.text(manifest)).dependencies, {})
})

test('SSH 安装失败时保留 stdout 中的构建错误码，回退半安装包并隐藏原始输出', async (t) => {
  const f = fixture(t)
  const name = '@linxin666/dsh-ssh'
  f.put('profiles/web/package.json', { dependencies: { [name]: '0.4.26' } })
  const add = f.env.add
  f.env.add = async (plugin) => {
    await add(plugin)
    throw pluginFailure({
      stdout: '[ERR_PNPM_IGNORED_BUILDS] Ignored build scripts: cpu-features@0.0.10, ssh2@1.17.0\nsecret',
      stderr: 'Command failed with exit code 1: secret/logs/operation-abc123/pnpm.log',
    })
  }
  const scan = await f.scan()
  assert.equal(scan.rows[0].skipBuild, true)
  const result = await f.apply(request(scan, [name]))
  assert.equal(result.failedPlugin, name)
  assert.deepEqual(result.diagnostic, {
    reason: 'buildBlocked', code: 'ERR_PNPM_IGNORED_BUILDS', builds: ['cpu-features@0.0.10', 'ssh2@1.17.0'], operation: 'operation-abc123',
  })
  assert.doesNotMatch(JSON.stringify(result), /secret/)
  assert.deepEqual(JSON.parse(f.text(manifest)).dependencies, {})
})

test('SSH 0.4.26 仅在未授权构建时跳过脚本，其他安装和用户策略保持原样', async (t) => {
  const f = fixture(t)
  const spec = '@linxin666/dsh-ssh@0.4.26'
  const args = name => command({ exe: 'desktop', cli: 'cli' }, f.env.home, { mode: 'none' }, 0, ['add', name], {}).args
  assert.equal(args(spec).at(-1), '--ignore-scripts')
  assert.equal(args('other@1.0.0').at(-1), 'other@1.0.0')
  const policy = 'profiles/desktop/pnpm-workspace.yaml'
  f.put(policy, 'dangerouslyAllowAllBuilds: false\n')
  const scan = await f.scan()
  assert.equal(args(spec).at(-1), '--ignore-scripts')
  f.put(policy, 'dangerouslyAllowAllBuilds: true\n')
  assert.equal(args(spec).at(-1), spec)
  assert.equal(f.text(policy), 'dangerouslyAllowAllBuilds: true\n')
  assert.deepEqual(scan.rows, [])
})

function archiveFixture(f, name, version = '1.0.0') {
  f.put('package/package.json', { name, version })
  const file = f.file('demo.tgz')
  tar.c({ cwd: f.env.home, file, gzip: true, sync: true }, ['package'])
  return fs.readFileSync(file)
}

test('离线包按 SHA-256 缓存迁移，缓存缺失时核对原件，恢复保留源文件', async (t) => {
  const f = fixture(t)
  const bytes = archiveFixture(f, '@demo/local')
  const key = digest(bytes) + '.tgz'
  const dir = 'profiles/web/.desktop-archives/'
  f.put('profiles/web/package.json', { dependencies: { '@demo/local': 'file:.desktop-archives/' + key } })
  f.put(dir + key, bytes)
  const scan = await f.scan()
  assert.equal(scan.rows[0].status, 'new')
  assert.equal(scan.rows[0].from, '1.0.0')
  assert.ok(!fs.existsSync(f.env.userData))
  assert.ok(!JSON.stringify(scan).includes(key))
  const add = f.env.add
  let cached
  f.env.add = async (plugin) => {
    cached = await localInstallSpec(f.env.userData, plugin.local)
    await add(plugin)
  }
  await f.apply(request(scan, ['@demo/local']))
  assert.equal(cached, 'file:' + path.join(f.env.userData, 'packages', digest(bytes), 'plugin.tgz').replaceAll('\\', '/'))
  assert.deepEqual(fs.readFileSync(cached.slice(5)), bytes)
  await f.restore((await f.scan()).backup.id)
  assert.deepEqual(fs.readFileSync(f.file(dir + key)), bytes)
  fs.unlinkSync(f.file(dir + key))
  f.put(dir + 'sources.json', { [key]: 'file:' + f.file('demo.tgz') })
  assert.equal((await f.scan()).rows[0].status, 'new')
  f.put('demo.tgz', archiveFixture(f, '@demo/local', '2.0.0'))
  assert.equal((await f.scan()).rows[0].status, 'manual')
})

test('离线包名称、损坏文件和扫描后改包均受检查，目录链接校验清单', async (t) => {
  const f = fixture(t)
  f.put('profiles/web/package.json', { dependencies: {
    demo: 'file:../../demo.tgz', mismatch: 'file:../../demo.tgz', broken: 'file:bad.tgz', linked: 'link:../../linked dir',
  } })
  archiveFixture(f, 'demo')
  f.put('profiles/web/bad.tgz', 'invalid')
  f.put('linked dir/package.json', { name: 'linked', version: '2.0.0' })
  const scan = await f.scan()
  assert.deepEqual(scan.rows.map(r => r.status), ['new', 'manual', 'manual', 'new'])
  const add = f.env.add
  f.env.add = async (plugin) => {
    const spec = await localInstallSpec(f.env.userData, plugin.local)
    assert.equal(spec, 'link:' + f.file('linked dir').replaceAll('\\', '/'))
    await add(plugin)
  }
  archiveFixture(f, 'demo', '1.1.0')
  await assert.rejects(f.apply(request(scan, ['demo'])), /stale/)
  const result = await f.apply(request(await f.scan(), ['linked']))
  assert.equal(result.failed, undefined)
  assert.equal(JSON.parse(f.text(manifest)).dependencies.linked, '2.0.0')
})

test('缺失的离线包和目录链接给出不同的手动操作，扫描不泄露路径或放行自动安装', async (t) => {
  const f = fixture(t)
  f.put('profiles/web/package.json', { dependencies: {
    archive: 'file:.desktop-archives/deadbeef.tgz', directory: 'link:D:/private-dir', remote: 'git+https://example.org/demo.git',
  } })
  const scan = await f.scan()
  assert.deepEqual(scan.rows.map(r => [r.label, r.status, r.localSource]), [
    ['archive', 'manual', 'archive'], ['directory', 'manual', 'folder'], ['remote', 'manual', undefined],
  ])
  assert.doesNotMatch(JSON.stringify(scan), /deadbeef|private-dir|example\.org/)
  await assert.rejects(f.apply(request(scan, ['archive'])), /stale/)
})

test('第二个插件安装失败，回退新增插件，保留原插件和旧配置', async (t) => {
  const f = fixture(t)
  f.put('profiles/web/package.json', { dependencies: { first: '1.0.0', second: '2.0.0', local: 'link:../../other' } })
  const add = f.env.add
  f.env.add = async (plugin) => {
    if (plugin.name === 'second') throw new Error('installation failed')
    await add(plugin)
  }
  const scan = await f.scan()
  assert.equal(scan.rows.find(row => row.label === 'local').status, 'manual')
  const result = await f.apply(request(scan, ['first', 'second']))
  assert.equal(result.failedPlugin, 'second')
  assert.deepEqual(JSON.parse(f.text(manifest)).dependencies, {})
  assert.equal((await f.scan()).backup, null)
  assert.equal(f.settings.migrationDone, false)
})

test('Toolkit 偏好、停用技能、启动偏好和旧代理可选择导入并回退', async (t) => {
  const f = fixture(t)
  f.settings.general.experimentalAppearance = true
  f.put('profiles/web/dsh-toolkit.json', { hiddenSidebarPanels: ['db'] })
  f.put('old/disabled-skills/quiet/SKILL.md', 'quiet')
  f.put('old/disabled-skills/busy.md', 'legacy')
  f.put('skills/busy.md', 'active')
  f.put('old/general.json', { openAtLogin: true, trayIcon: true, closeToTray: true })
  f.put('old/proxy.json', { enabled: true, url: 'http://user:private-password@localhost:4567' })
  assert.equal(legacyProxy({ enabled: true, url: 'http://localhost:8080' }).port, '8080')
  const scan = await f.scan()
  assert.doesNotMatch(JSON.stringify(scan), /private-password/)
  assert.equal(scan.rows.find(r => r.label === 'busy').status, 'existing')
  await f.apply(request(scan, ['quiet', 'hiddenSidebarPanels', 'openAtLogin', 'proxy']))
  assert.equal(f.settings.general.openAtLogin, true)
  assert.equal(f.settings.general.closeToTray, false)
  assert.equal(f.settings.general.language, 'en')
  assert.equal(f.settings.general.experimentalAppearance, true)
  assert.equal(f.settings.proxy.mode, 'manual')
  assert.equal(f.text('config-center/disabled-skills/quiet/SKILL.md'), 'quiet')
  assert.equal(f.text('skills/busy.md'), 'active')
  const after = await f.scan()
  await f.restore(after.backup.id)
  assert.ok(!fs.existsSync(f.file('config-center/disabled-skills/quiet')))
  assert.ok(!fs.existsSync(f.file('profiles/desktop/dsh-toolkit.json')))
  assert.equal(f.settings.general.openAtLogin, false)
  assert.equal(f.settings.general.experimentalAppearance, true)
  assert.equal(f.settings.proxy, null)
})

test('非法配置与动态表达式不产生可执行迁移项', async (t) => {
  const f = fixture(t)
  f.put(legacy, '- id: goal\n  config: { value: !!js expr }')
  assert.equal((await f.scan()).rows[0].status, 'manual')
  f.put(legacy, '[bad')
  assert.deepEqual((await f.scan()).warnings, ['patch'])
  assert.equal(f.text(patch), userPatch)
})

test('插件回退失败保留可恢复记录，重新打开后继续撤销', async (t) => {
  const f = fixture(t)
  f.put('profiles/web/package.json', { dependencies: { demo: '1.0.0', broken: '1.0.0' } })
  const { add, remove } = f.env
  f.env.add = async (plugin) => {
    if (plugin.name === 'broken') throw new Error('unavailable')
    await add(plugin)
  }
  f.env.remove = async () => { throw new Error('busy') }
  const result = await f.apply(request(await f.scan(), ['demo', 'broken']))
  assert.ok(result.pending)
  const resumed = migration(f.env)
  const scan = await resumed.scan()
  assert.ok(scan.backup.pending)
  await assert.rejects(resumed.apply(request(scan, ['broken'])), /pendingRestore/)
  f.env.remove = remove
  await resumed.restore(scan.backup.id)
  assert.equal((await resumed.scan()).backup, null)
  assert.deepEqual(JSON.parse(f.text(manifest)).dependencies, {})
})

test('迁移保持全家桶与子包互斥，保留目标已有插件', async (t) => {
  const f = fixture(t)
  const name = '@onenightcarnival/dsh-toolkit'
  const moduleName = '@onenightcarnival/dsh-rdb'
  f.put('profiles/web/package.json', { dependencies: { [name]: '1.0.0', [moduleName]: '1.0.0' } })
  await assert.rejects(f.apply(request(await f.scan(), [name, moduleName])), /conflict/)
  await f.env.add({ name, version: '1.0.0' })
  const scan = await f.scan()
  assert.equal(scan.rows.find(r => r.label === moduleName).status, 'exclusive')
  await assert.rejects(f.apply(request(scan, [moduleName])), /stale/)
  assert.equal(JSON.parse(f.text(manifest)).dependencies[name], '1.0.0')
})
