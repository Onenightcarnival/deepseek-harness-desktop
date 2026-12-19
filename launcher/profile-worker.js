'use strict'

const fs = require('node:fs')
const path = require('node:path')
const desktop = require('./desktop.js')
const { changeSkin } = require('./desktop-skin.js')
const { environment, workspace } = require('./profile-environment.js')
const { applyDesktopDefaults, desktopSettings, setDesktopSetting } = require('./desktop-settings.js')
const { configureUpdates } = require('./update-policy.js')
const { migration } = require('./migration.js')
const { localInstallSpec } = require('./migration-local.js')

/** 每次调用独占一对匿名管道。参数、备份和凭据仅在管道中传输。 */
function receive() {
  const parts = []
  const buffer = Buffer.alloc(65536)
  for (;;) {
    const size = fs.readSync(0, buffer, 0, buffer.length)
    if (!size) throw new Error('disconnected')
    parts.push(Buffer.from(buffer.subarray(0, size)))
    if (buffer[size - 1] === 10) return JSON.parse(Buffer.concat(parts).toString('utf8'))
  }
}

function send(message) {
  const data = Buffer.from(JSON.stringify(message) + '\n')
  for (let offset = 0; offset < data.length;) offset += fs.writeSync(1, data, offset)
}

function host(op, value) {
  send({ op, value })
  const response = receive()
  if (response.error) throw new Error(response.error)
  return response.value
}

async function execute(request) {
  const { home, userData, legacy, client, port, action, args, nativeUpdates } = request
  const env = environment(path.join(home, 'profiles/desktop'))
  let settings = request.settings
  const profile = () => desktop.profileInfo(home)
  function guard(maintenance = false) {
    host('guard')
    if (!maintenance && env.pending()) throw new Error('envPending')
    const info = profile()
    if (!info.initialized) throw new Error(info.invalid ? 'invalidProfile' : 'initialize')
    return info
  }
  function plugin(argv, maintenance = false) {
    guard(maintenance)
    const proxy = settings.proxy || { mode: 'none' }
    return desktop.pluginCommand(desktop.command(client, home, proxy, port, argv))
  }
  function prepare() {
    if (env.pending()) throw new Error('envPending')
    applyDesktopDefaults(home)
    configureUpdates(home, client, nativeUpdates)
  }
  function checkRevision(revision) {
    host('guard')
    if (env.pending()) throw new Error('envPending')
    if (desktopSettings(home).revision !== revision) throw new Error('settingsChanged')
  }
  const assistant = migration({
    home, userData, legacy, version: client.version, getSettings: () => settings,
    setSettings(changes) {
      host('settings', changes)
      settings = { ...settings, ...changes }
    },
    normalizeProxy: value => host('normalize', value),
    encodeProxy: value => host('encode', value),
    decodeProxy: value => host('decode', value),
    seal: text => Buffer.from(host('seal', text), 'base64'),
    unseal: bytes => host('unseal', bytes.toString('base64')),
    guard, remove: name => plugin(['remove', name]),
    async add(entry) {
      if (entry.local) return plugin(['add', await localInstallSpec(userData, entry.local)])
      if (entry.featured) return plugin(['add', host('featured', entry.name)])
      return plugin(desktop.pluginArgs('add', entry.name + '@' + entry.version))
    },
  })
  switch (action) {
    case 'status':
      return { controls: desktopSettings(home), profile: profile() }
    case 'prepare':
      host('guard')
      prepare()
      break
    case 'defaults':
      host('guard')
      if (env.pending()) throw new Error('envPending')
      applyDesktopDefaults(home)
      break
    case 'saveDesktopSetting': {
      const [key, enabled, revision] = args
      checkRevision(revision)
      if (key === 'nativeUpdates') {
        configureUpdates(home, client, enabled)
        try { host('updates', enabled) } catch (error) {
          configureUpdates(home, client, nativeUpdates)
          throw error
        }
      } else {
        guard()
        if (key === 'sessionLog' && enabled && !host('confirmLog')) return { canceled: true }
        guard()
        setDesktopSetting(home, key, enabled, revision)
      }
      break
    }
    case 'setSkinTheme':
      await changeSkin(args[0], guard(), scene => host('skin', scene), plugin)
      if (profile().skinTheme !== args[0]) throw new Error('skinFailed')
      break
    case 'plugins':
      return plugin(desktop.pluginArgs(args[0], args[1], guard()))
    case 'trustedSpec':
      return plugin(['add', args[0]])
    case 'migrationScan':
      return assistant.scan()
    case 'migrationApply':
      await assistant.scan()
      return assistant.apply(args[0])
    case 'migrationRestore':
      return assistant.restore(args[0], args[1])
    case 'environmentStatus': {
      let versions = {}
      try {
        versions = JSON.parse(fs.readFileSync(path.join(client.resources, 'runtime/versions.json'), 'utf8'))
      } catch { /* 旧版运行时无清单 */ }
      return { ...env.status(), node: versions.node, pnpm: versions.pnpm }
    }
    case 'environmentApply': {
      guard(true)
      const change = args[0]
      if (change.action === 'recover') {
        if (!env.pending() || change.revision !== env.status().revision) throw new Error('stale')
        env.recover()
        return { recovered: true }
      }
      const plan = env.plan(change)
      if (workspace(plan.text ?? '').toJS()?.dangerouslyAllowAllBuilds === true && !env.status().allowAll) {
        if (!host('confirmBuild')) return { canceled: true }
        guard(true)
        if (env.plan(change).text !== plan.text) throw new Error('stale')
      }
      const reinstall = (_dir, frozen) => {
        const argv = ['install', '--ignore-scripts', '--ignore-pnpmfile']
        if (frozen) argv.push('--frozen-lockfile')
        if (!change.online) argv.push('--offline')
        return plugin(argv, true)
      }
      const intact = (base, name) => {
        const pkg = JSON.parse(fs.readFileSync(path.join(base, name, 'package.json'), 'utf8'))
        return !!pkg.version && (!pkg.main || fs.existsSync(path.join(base, name, pkg.main)))
      }
      try {
        const commit = await env.replace(change, reinstall, intact)
        commit()
        return { ok: true }
      } catch (error) {
        if (!env.pending()) throw error
        try {
          guard(true)
          env.recover()
        } catch { throw new Error('envPending') }
        return { restored: true, code: error.diagnostic?.code }
      }
    }
    default: throw new Error('Forbidden')
  }
}

execute(receive()).then(value => send({ value }), error => send({ error: error.message }))
