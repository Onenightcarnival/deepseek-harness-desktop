'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { createHash, randomUUID } = require('node:crypto')
const YAML = require('yaml')

const WORKSPACE = 'pnpm-workspace.yaml'
const MANIFEST = 'package.json'
const LOCK = 'pnpm-lock.yaml'
const MODULES = 'node_modules'
const FILES = [MANIFEST, WORKSPACE, LOCK, 'cordis.patch.yml']
const DEFAULTS = 'packages:\n  - .\n\nnodeLinker: hoisted\nautoInstallPeers: false\n'
const BACKUP_ID = /^\d{13}-[a-f0-9]{8}$/

/** A profile file, with a distinct value for absence. */
function read(file) {
  try { return fs.readFileSync(file, 'utf8') } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

/** Only ordinary files and directories may be swapped. */
function checkPath(file) {
  if (fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('路径为符号链接，无法安全切换')
}

/** Publish complete files even when the process stops during a write. */
function write(file, value) {
  const pending = file + '.' + randomUUID()
  fs.writeFileSync(pending, value, { flag: 'wx', mode: 0o600 })
  fs.renameSync(pending, file)
}

/** Read the profile's own workspace. Custom install roots need their own migration. */
function workspace(text) {
  if (typeof text !== 'string' || Buffer.byteLength(text) > 262144) throw new Error('配置文件过大或内容无效')
  const doc = YAML.parseDocument(text)
  if (doc.errors.length || doc.warnings.length || (doc.contents && !YAML.isMap(doc.contents))) throw new Error('请检查 YAML 格式')
  const config = doc.toJS({ maxAliasCount: 50 }) ?? {}
  if (config.nodeLinker !== undefined && !['isolated', 'hoisted'].includes(config.nodeLinker)) throw new Error('不支持此依赖布局')
  if (config.autoInstallPeers !== undefined && typeof config.autoInstallPeers !== 'boolean') throw new Error('请检查 YAML 格式')
  if ('dangerously-allow-all-builds' in config ||
      (config.dangerouslyAllowAllBuilds !== undefined && typeof config.dangerouslyAllowAllBuilds !== 'boolean')) {
    throw new Error('请检查 YAML 格式')
  }
  if ((config.packages !== undefined && (!Array.isArray(config.packages) || config.packages.some(p => p !== '.'))) ||
    (config.modulesDir && config.modulesDir !== MODULES) || config.virtualStoreDir || config.lockfileDir ||
    config['modules-dir'] || config['virtual-store-dir'] || config['lockfile-dir']) {
    throw new Error('自定义工作区路径需要手动维护')
  }
  return doc
}

/** Add the kernel defaults without dropping unrelated options or comments. */
function recommended(text) {
  if (!text?.trim()) return DEFAULTS
  const doc = workspace(text)
  if (!doc.contents) doc.contents = doc.createNode({})
  if (!doc.has('packages')) doc.set('packages', ['.'])
  doc.set('nodeLinker', 'hoisted')
  if (!doc.has('autoInstallPeers')) doc.set('autoInstallPeers', false)
  return doc.toString({ lineWidth: 0 })
}

/** On-disk linker recorded by pnpm, independent of the current workspace setting. */
function installedLayout(dir) {
  const source = read(path.join(dir, MODULES, '.modules.yaml'))
  if (!source) return null
  try { return JSON.parse(source).nodeLinker || null } catch {
    try { return YAML.parse(source).nodeLinker || null } catch { return null }
  }
}

/** A snapshot cannot silently overwrite settings changed since the page was opened. */
function revision(dir) {
  const files = FILES.map(file => read(path.join(dir, file)))
  return createHash('sha256').update(JSON.stringify([...files, installedLayout(dir)])).digest('hex')
}

/** Check manifest package names before resolving any local paths. */
function dependencies(dir) {
  const names = Object.keys(JSON.parse(read(path.join(dir, MANIFEST)) || '{}').dependencies || {})
  if (names.some(name => !/^(?:@[\w.-]+\/)?[\w-][\w.-]*$/.test(name))) throw new Error('无效的包名')
  return names
}

/** Environment status for one profile. */
function inspect(dir) {
  const text = read(path.join(dir, WORKSPACE))
  const actual = installedLayout(dir)
  const names = dependencies(dir)
  const missing = names.filter(name => !fs.existsSync(path.join(dir, MODULES, name, MANIFEST)))
  let configured = null
  let proposed = DEFAULTS
  let allowAll = false
  let error
  try {
    const doc = workspace(text ?? '')
    configured = doc.get('nodeLinker') || null
    allowAll = doc.get('dangerouslyAllowAllBuilds') === true
    proposed = recommended(text)
  } catch (reason) { error = reason.message }
  let state = 'ready'
  if (error) state = 'invalid'
  else if (text === null) state = 'missing'
  else if (missing.length || (!actual && names.length)) state = 'incomplete'
  else if (actual && actual !== (configured || 'isolated')) state = 'mismatch'
  else if (configured !== 'hoisted' || actual === 'isolated') state = 'legacy'
  return { dir, text, configured, actual, allowAll, count: names.length, missing, state, proposed, error, revision: revision(dir) }
}

/** Unmanaged desktop stubs and manually installed packages have no lockfile entry. */
function preserveExtras(old, target, names) {
  if (!fs.existsSync(old)) return
  const locals = fs.readdirSync(old).filter(name => !name.startsWith('.')).flatMap((name) => {
    if (!name.startsWith('@') || !fs.lstatSync(path.join(old, name)).isDirectory()) return [name]
    return fs.readdirSync(path.join(old, name)).map(sub => name + '/' + sub)
  })
  for (const name of locals) {
    const from = path.join(old, name), to = path.join(target, name)
    if (names.includes(name) || fs.existsSync(to) || !fs.existsSync(path.join(from, MANIFEST))) continue
    if (!fs.existsSync(path.join(from, '.dsh-desktop-stub')) && !JSON.parse(read(path.join(from, MANIFEST))).dsh) continue
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.cpSync(from, to, { recursive: true, verbatimSymlinks: true, force: false, errorOnExist: true })
  }
}

/** One transaction per profile. Its journal also covers interrupted starts and manual restores. */
function environment(dir) {
  const desktop = path.basename(dir) === 'desktop'
  const root = path.resolve(dir, '../../backups', desktop ? 'desktop-plugin-environment' : 'plugin-environment')
  const managed = desktop ? [MANIFEST, WORKSPACE, LOCK] : FILES
  const modules = path.join(dir, MODULES)
  const marker = path.join(root, 'pending.json')
  const location = (id) => {
    if (typeof id !== 'string' || !BACKUP_ID.test(id)) throw new Error('无效的备份')
    const folder = path.join(root, id)
    checkPath(folder)
    checkPath(path.join(folder, MODULES))
    return folder
  }
  function safePaths() {
    for (const entry of [path.dirname(dir), dir, modules, path.dirname(root), root, marker]) checkPath(entry)
    for (const file of FILES) checkPath(path.join(dir, file))
  }
  function backups(actual) {
    if (!fs.existsSync(root)) return []
    const manifest = read(path.join(dir, MANIFEST))
    return fs.readdirSync(root).filter(id => BACKUP_ID.test(id) && fs.existsSync(path.join(location(id), 'complete')))
      .sort().reverse().map((id) => {
        const folder = location(id)
        const saved = read(path.join(folder, 'config-only'))
        const configOnly = saved !== null
        const layout = configOnly ? saved || null : installedLayout(folder)
        const matches = !configOnly || layout === actual
        return { id, time: Number(id.split('-')[0]), layout, configOnly,
          compatible: matches && read(path.join(folder, MANIFEST)) === manifest }
      })
  }
  function status() {
    safePaths()
    const state = inspect(dir)
    return { ...state, defaults: DEFAULTS, backups: backups(state.actual), pending: fs.existsSync(marker) }
  }
  /** Absent files in the snapshot were created by this operation. Keep them with the failed install. */
  function applyFiles(folder, files = managed) {
    for (const file of files) {
      const from = path.join(folder, file), target = path.join(dir, file)
      checkPath(from)
      if (fs.existsSync(from)) write(target, fs.readFileSync(from))
      else if (fs.existsSync(target)) fs.renameSync(target, path.join(folder, 'generated-' + file))
    }
  }
  /** Revert unfinished work before any profile launches. Repeated recovery is idempotent. */
  function recover() {
    if (!fs.existsSync(marker)) return false
    safePaths()
    const journal = read(marker)
    if (!journal) return false
    const { id, hadModules, restore, configOnly } = JSON.parse(journal)
    const folder = location(id), previous = path.join(folder, MODULES)
    if (!fs.existsSync(path.join(folder, MANIFEST))) throw new Error('无效的备份')
    if (configOnly) {
      applyFiles(folder, [WORKSPACE])
      fs.unlinkSync(marker)
      return true
    }
    if (fs.existsSync(previous) || !hadModules) {
      if (fs.existsSync(modules)) {
        const source = restore && path.join(location(restore), MODULES)
        const dest = source && !fs.existsSync(source) ? source : path.join(folder, 'failed-modules')
        fs.renameSync(modules, dest)
      }
      if (hadModules) fs.renameSync(previous, modules)
    }
    applyFiles(folder)
    fs.unlinkSync(marker)
    return true
  }
  /** Validate actions without changing files or interrupting the running kernel. */
  function plan(request) {
    const state = status()
    if (state.pending || request.revision !== state.revision) throw new Error('环境已更改，请重新检测')
    if (request.action === 'restore') {
      const backup = state.backups.find(b => b.id === request.id && b.compatible)
      if (!backup) throw new Error('无效的备份')
      const source = path.join(location(backup.id), WORKSPACE)
      checkPath(source)
      return { restore: request.id, configOnly: backup.configOnly, text: read(source) }
    }
    if (!['migrate', 'edit', 'reinstall', 'reset', 'policy'].includes(request.action)) throw new Error('无效操作')
    let text = request.text
    if (request.action === 'policy') {
      if (typeof request.enabled !== 'boolean') throw new Error('无效操作')
      const doc = workspace(state.text ?? DEFAULTS)
      if (!doc.contents) doc.contents = doc.createNode({})
      doc.set('dangerouslyAllowAllBuilds', request.enabled)
      text = doc.toString({ lineWidth: 0 })
    }
    if (request.action === 'migrate') text = recommended(state.text)
    if (request.action === 'reset') text = DEFAULTS
    if (request.action === 'reinstall') text = state.text ?? DEFAULTS
    const layout = workspace(text).get('nodeLinker') ?? 'isolated'
    const configOnly = desktop && (request.action === 'policy' ||
      (['edit', 'reset'].includes(request.action) && layout === (state.actual || state.configured || 'isolated')))
    return { text, layout, configOnly }
  }
  /** Caller holds the desktop operation lock and the server is stopped until activation. */
  async function replace(request, install, intact) {
    const { restore, text, layout, configOnly } = plan(request)
    const id = Date.now() + '-' + randomUUID().slice(0, 8)
    const folder = location(id)
    const previous = path.join(folder, MODULES)
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 })
    for (const file of configOnly ? [MANIFEST, WORKSPACE] : managed) {
      const source = path.join(dir, file)
      if (fs.existsSync(source)) fs.copyFileSync(source, path.join(folder, file))
    }
    const hadModules = fs.existsSync(modules)
    if (configOnly) write(path.join(folder, 'config-only'), installedLayout(dir) || '')
    write(marker, JSON.stringify({ id, hadModules, restore, configOnly }))
    if (configOnly) {
      if (restore) applyFiles(location(restore), [WORKSPACE])
      else write(path.join(dir, WORKSPACE), text)
      return () => {
        write(path.join(folder, 'complete'), 'ok')
        fs.unlinkSync(marker)
      }
    }
    if (hadModules) fs.renameSync(modules, previous)
    if (restore) {
      const source = location(restore)
      applyFiles(source, [WORKSPACE, LOCK])
      const saved = path.join(source, MODULES)
      if (fs.existsSync(saved)) fs.renameSync(saved, modules)
    } else {
      write(path.join(dir, WORKSPACE), text)
      const names = dependencies(dir)
      if (names.length || fs.existsSync(path.join(dir, LOCK))) await install(dir, fs.existsSync(path.join(dir, LOCK)))
      if (names.length && installedLayout(dir) !== layout) throw new Error('安装布局与配置不一致')
      for (const name of names) {
        const before = read(path.join(previous, name, MANIFEST))
        const after = read(path.join(modules, name, MANIFEST))
        if (!after || !intact(modules, name) || (before && JSON.parse(before).version !== JSON.parse(after).version)) {
          throw new Error('插件校验失败' + ' ' + name)
        }
      }
      if (!desktop) preserveExtras(previous, modules, names)
    }
    return () => {
      if (restore) fs.unlinkSync(path.join(location(restore), 'complete'))
      write(path.join(folder, 'complete'), 'ok')
      fs.unlinkSync(marker)
    }
  }
  return { status, plan, replace, recover, root, pending: () => fs.existsSync(marker) }
}

module.exports = { environment, workspace, recommended }
