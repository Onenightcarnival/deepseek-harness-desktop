'use strict'

const fs = require('node:fs')
const path = require('node:path')
const semver = require('semver')
const { isDeepStrictEqual: equal } = require('node:util')
const { patchPlan } = require('./migration-patch.js')
const { sessions } = require('./migration-sessions.js')
const { resolveLocal } = require('./migration-local.js')
const { backupStore, digest, fenced, read } = require('./migration-store.js')
const { preferences } = require('./preferences.js')
const { profileInfo, sshWithoutBuild } = require('./desktop.js')

const autoReview = '@deepseek-ai/dsh-experimental-auto-review'
const toolkit = '@onenightcarnival/dsh-toolkit'
const toolkitPrefix = '@onenightcarnival/dsh-'
const builtins = new Set(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host'])
const packageName = /^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i
const targetPatch = 'profiles/desktop/cordis.patch.yml'
const targetToolkit = 'profiles/desktop/dsh-toolkit.json'
const disabled = 'config-center/disabled-skills/'
const json = value => JSON.stringify(value, null, 2) + '\n'

function legacyPresent(home, legacy) {
  return ['general.json', 'proxy.json', 'managed-presets.json', 'desktop-plugins-patch.yml', 'disabled-skills']
    .some(name => fs.existsSync(path.join(legacy, name))) ||
    ['package.json', 'cordis.patch.yml', 'dsh-toolkit.json'].some(name => fs.existsSync(path.join(home, 'profiles/web', name)))
}

function legacyProxy(raw) {
  if (!raw.url || raw.host !== undefined) return { ...raw, login: raw.auth ? raw.login : '', password: raw.auth ? raw.password : '' }
  const url = new URL(raw.url)
  if (url.protocol !== 'http:') throw new Error('unsupported')
  return {
    mode: raw.enabled ? 'manual' : 'none', host: url.hostname, port: url.port || 80, bypass: raw.bypass,
    login: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
  }
}

function skillFiles(root, name) {
  const files = []
  let bytes = 0
  function walk(relative, depth) {
    const file = fenced(root, 'disabled-skills/' + relative)
    const stat = fs.lstatSync(file)
    if (depth > 12 || files.length >= 1000 || stat.isSymbolicLink()) throw new Error('unsupported')
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(file).sort()) walk(relative + '/' + child, depth + 1)
    } else {
      bytes += stat.size
      if (!stat.isFile() || bytes > 32 * 1024 * 1024) throw new Error('unsupported')
      files.push({ key: disabled + relative, data: fs.readFileSync(file) })
    }
  }
  walk(name, 0)
  return files
}

function skillPlan(env, choices, inputs) {
  const dir = fenced(env.legacy, 'disabled-skills')
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const label = entry.isDirectory() ? entry.name : entry.name.replace(/\.md$/, '')
    if (!label || label.startsWith('.') || (!entry.isDirectory() && !entry.name.endsWith('.md'))) continue
    const item = { group: 'skills', label, status: 'manual' }
    choices.push(item)
    try {
      const occupied = ['skills/', disabled].some(prefix =>
        [label, label + '.md'].some(n => fs.existsSync(fenced(env.home, prefix + n))))
      if (occupied) { item.status = 'existing'; continue }
      const files = skillFiles(env.legacy, entry.name)
      if (entry.isDirectory() && !files.some(f => f.key === disabled + label + '/SKILL.md')) continue
      for (const f of files) inputs.push(f.key, digest(f.data))
      item.status = 'new'
      item.files = files
    } catch { /* 链接、超限或不可读的技能保留在旧目录。 */ }
  }
}

/** 官方包与精选包按内核匹配。普通本地插件只使用已校验的原始来源。 */
async function pluginPlan(env, old, dest, stats, choices, inputs) {
  const bundles = new Set(old.dsh?.profile?.bundles || [])
  const active = new Set(dest.dsh?.profile?.bundles || [])
  const installed = new Map(profileInfo(env.home).plugins.map(p => [p.name, p.version]))
  const all = new Set([...bundles, ...Object.keys(old.dependencies || {})])
  if (stats.auto) all.add(autoReview)
  for (const name of all) {
    if (typeof name !== 'string' || !packageName.test(name) || builtins.has(name)) continue
    const official = name.startsWith('@deepseek-ai/')
    const featured = name.startsWith(toolkitPrefix)
    const spec = old.dependencies?.[name]
    const target = installed.get(name)
    const pinned = typeof spec === 'string' && semver.valid(spec) === spec ? spec : null
    const version = official ? env.version : pinned
    const item = {
      group: 'plugins', label: name, from: featured ? 'Toolkit · ' + env.version : version, to: target,
      status: 'new', risk: name === autoReview ? 'autoReview' : 'plugin',
      skipBuild: sshWithoutBuild(env.home, name + '@' + version),
      plugin: { name, featured, version, bundle: bundles.has(name) || name === autoReview },
    }
    if (active.has(name) || installed.has(name)) {
      const activated = !item.plugin.bundle || active.has(name)
      item.status = !activated || (installed.has(name) && !target) ? 'manual'
        : target && version && version !== target ? 'different' : 'existing'
    } else if (featured && [...installed.keys()].some(n => n.startsWith(toolkitPrefix) && (n === toolkit || name === toolkit))) {
      item.status = 'exclusive'
    } else if (!featured && !version) {
      item.status = 'manual'
      if (typeof spec === 'string' && /^(file|link):/i.test(spec)) {
        item.localSource = /^file:.*\.tgz$/i.test(spec) ? 'archive' : 'folder'
        const local = await resolveLocal(env.home, name, spec).catch(() => null)
        if (local) {
          inputs.push(local)
          item.status = 'new'
          item.from = local.version
          item.plugin.version = local.version
          item.plugin.local = local
        }
      }
    }
    choices.push(item)
  }
  stats.autoActive = active.has(autoReview) && (!installed.has(autoReview) || !!installed.get(autoReview))
}

/** 扫描只返回脱敏后的候选项。执行时重建计划并校验源、目标、版本及用户选择。 */
function migration(env) {
  const store = backupStore(env)
  let lastScan
  async function plan(stats) {
    const settings = env.getSettings()
    const choices = []
    const inputs = [env.home, env.version, settings, stats.auto]
    const warnings = []
    const readText = (base, key) => {
      const data = read(fenced(base, key))
      inputs.push(key, data && digest(data))
      return data?.toString('utf8')
    }
    const fromWeb = name => readText(env.home, 'profiles/web/' + name)
    const load = (txt, def = {}) => txt === undefined ? def : JSON.parse(txt)
    let patch
    try {
      patch = patchPlan(fromWeb('cordis.patch.yml'), readText(env.home, targetPatch))
      choices.push(...patch.choices)
    } catch { warnings.push('patch') }
    try {
      const old = load(fromWeb('package.json'))
      const dest = load(readText(env.home, 'profiles/desktop/package.json'))
      await pluginPlan(env, old, dest, stats, choices, inputs)
    } catch { warnings.push('plugins') }
    try {
      const source = load(fromWeb('dsh-toolkit.json')).hiddenSidebarPanels
      const current = load(readText(env.home, targetToolkit))
      if (source !== undefined) {
        if (!Array.isArray(source) || source.length > 200 || !source.every(v =>
          typeof v === 'string' && v.length && v.length <= 128 && !/[\u0000-\u001f\u007f]/.test(v))) throw new Error()
        const prev = current.hiddenSidebarPanels
        choices.push({
          group: 'toolkit', label: 'hiddenSidebarPanels', from: String(source.length), to: String(prev?.length || 0),
          status: equal(prev || [], source) ? 'same' : prev ? 'conflict' : 'new',
          files: [{ key: targetToolkit, data: json({ ...current, hiddenSidebarPanels: source }) }],
        })
      }
    } catch { warnings.push('toolkit') }
    try { skillPlan(env, choices, inputs) } catch { warnings.push('skills') }
    try {
      const old = load(readText(env.legacy, 'general.json'))
      for (const key of ['openAtLogin', 'trayIcon', 'startMinimized', 'closeToTray', 'keepAwake']) {
        if (typeof old[key] !== 'boolean') continue
        const value = settings.general[key]
        choices.push({
          group: 'general', label: key, from: old[key], to: value, status: old[key] === value ? 'same' : 'conflict',
          risk: key === 'openAtLogin' || key === 'keepAwake' ? 'startup' : null,
        })
      }
    } catch { warnings.push('general') }
    try {
      const old = load(readText(env.legacy, 'proxy.json'), null)
      if (old) {
        const source = env.normalizeProxy(legacyProxy(old))
        const current = env.decodeProxy(settings.proxy)
        const summary = p => p.mode === 'manual' ? p.host + ':' + p.port : p.mode
        choices.push({
          group: 'proxy', label: 'proxy', from: summary(source), to: summary(current), risk: 'proxy', proxy: source,
          status: equal(current, source) ? 'same' : settings.proxy ? 'conflict' : 'new',
        })
        if (old.insecure || old.caPath || (old.auth && !old.remember && !old.password)) warnings.push('tls')
      }
    } catch { warnings.push('proxy') }
    const rows = choices.map(({ group, label, status, risk, from, to, skipBuild, localSource }, i) => ({
      id: i, group, label, status, risk, from, to, skipBuild, localSource,
    }))
    const token = digest(JSON.stringify([inputs, rows, warnings]))
    return { choices, rows, token, warnings, patch }
  }

  async function scan() {
    const stats = await sessions(env.home)
    const { rows, token, warnings } = await plan(stats)
    const backup = store.latest()
    lastScan = { token, stats }
    return {
      rows, token, warnings, stats,
      backup: backup && {
        id: backup.id, time: backup.time, pending: backup.state === 'pending',
        autoReview: backup.plugins.some(p => p.name === autoReview),
      },
    }
  }

  async function apply({ token, ids, confirmed, autoConfirmed }) {
    if (!lastScan || lastScan.token !== token || !Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) throw new Error('stale')
    await env.guard()
    fenced(env.home, 'profiles/desktop/package.json')
    if (store.latest()?.state === 'pending') throw new Error('pendingRestore')
    const snapshot = await plan(lastScan.stats)
    if (snapshot.token !== token) throw new Error('stale')
    const selected = ids.map(i => Number.isInteger(i) && snapshot.choices[i])
    if (!selected.every(c => c && ['new', 'conflict'].includes(c.status))) throw new Error('stale')
    if (selected.some(c => c.risk || c.status === 'conflict') && confirmed !== true) throw new Error('confirmRisk')
    if (selected.some(c => c.risk === 'autoReview') && autoConfirmed !== true) throw new Error('confirmRisk')
    const plugins = selected.filter(c => c.plugin).map(c => c.plugin)
    if (plugins.some(p => p.name === toolkit) && plugins.some(p => p.featured && p.name !== toolkit)) throw new Error('conflict')
    const changes = { migrationDone: true }
    const files = []
    for (const c of selected) {
      if (c.apply) c.apply()
      if (c.files) files.push(...c.files)
      if (c.proxy) changes.proxy = env.encodeProxy(c.proxy)
      if (c.group === 'general') {
        changes.general ??= { ...env.getSettings().general }
        changes.general[c.label] = c.from
      }
    }
    if (changes.general) {
      const clean = preferences(changes.general)
      if (selected.some(c => c.group === 'general' && clean[c.label] !== c.from)) throw new Error('trayRequired')
      changes.general = clean
    }
    if (selected.some(c => c.apply)) files.push({ key: targetPatch, data: snapshot.patch.render() })
    lastScan = null
    return store.apply(files, plugins, changes)
  }

  async function restore(id, autoConfirmed) {
    const journal = store.latest()
    if (!journal || journal.id !== id) throw new Error('stale')
    if (journal.plugins.some(p => p.name === autoReview) && autoConfirmed !== true) throw new Error('confirmRisk')
    lastScan = null
    await store.restore(journal)
  }
  return { scan, apply, restore }
}

module.exports = { migration, legacyPresent, legacyProxy }
