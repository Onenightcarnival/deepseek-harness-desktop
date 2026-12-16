'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { createHash, randomUUID } = require('node:crypto')
const { isDeepStrictEqual: equal } = require('node:util')

const digest = data => createHash('sha256').update(data).digest('hex')
const stamp = data => data === null ? null : digest(data)

/** 迁移文件限定在指定根目录内，路径各层均不允许链接。 */
function fenced(root, relative) {
  let file = root
  for (const part of relative.split(/[\\/]/)) {
    if (!part || part === '.' || part === '..' || part.includes(':') || /[. ]$/.test(part)) throw new Error('unsafePath')
    file = path.join(file, part)
    if (fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('unsafePath')
  }
  return file
}

function read(file) {
  try { return fs.readFileSync(file) } catch (err) {
    if (err.code === 'ENOENT') return null
    throw err
  }
}

function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = file + '.' + randomUUID() + '.tmp'
  try {
    fs.writeFileSync(tmp, data, { flag: 'wx', mode: 0o600 })
    fs.renameSync(tmp, file)
  } finally { fs.rmSync(tmp, { force: true }) }
}

function pluginSnapshot(home, name) {
  const pkg = JSON.parse(fs.readFileSync(fenced(home, 'profiles/desktop/package.json'), 'utf8'))
  const spec = Object.hasOwn(pkg.dependencies || {}, name) ? pkg.dependencies[name] : null
  return { spec, active: pkg.dsh.profile.bundles.includes(name) }
}

/** 备份按 DSH_HOME 分区。恢复只撤销本次新增的插件及尚未再次编辑的文件。 */
function backupStore(env) {
  const { home, userData, seal, unseal } = env
  const directory = 'migrations/' + digest(home).slice(0, 24)
  const folder = path.join(userData, directory)
  const file = id => fenced(folder, id + '.bin')
  const persist = (journal) => {
    fenced(userData, directory)
    write(file(journal.id), seal(JSON.stringify(journal)))
  }
  function latest() {
    fenced(userData, directory)
    if (!fs.existsSync(folder)) return null
    const names = fs.readdirSync(folder).filter(n => /^\d{13}-[0-9a-f-]{36}\.bin$/.test(n)).sort().reverse()
    for (const name of names) {
      const journal = JSON.parse(unseal(fs.readFileSync(fenced(folder, name))))
      if (journal.home !== home || journal.id + '.bin' !== name) throw new Error('invalidBackup')
      if (journal.state !== 'restored') return journal
    }
    return null
  }

  function validate(journal) {
    for (const entry of journal.files) {
      const now = stamp(read(fenced(home, entry.key)))
      if (now !== entry.after && now !== entry.before) throw new Error('backupChanged')
    }
    if (journal.settings) {
      const now = env.getSettings()
      for (const key of Object.keys(journal.settings.after)) {
        if (!equal(now[key], journal.settings.after[key]) && !equal(now[key], journal.settings.before[key])) {
          throw new Error('backupChanged')
        }
      }
    }
    for (const { name, after } of journal.plugins) {
      const now = pluginSnapshot(home, name)
      if ((now.spec || now.active) && (!after || !equal(now, after))) throw new Error('backupChanged')
    }
  }

  async function restore(journal) {
    await env.guard()
    validate(journal)
    journal.state = 'pending'
    persist(journal)
    for (const { name } of [...journal.plugins].reverse()) {
      const current = pluginSnapshot(home, name)
      if (!current.spec && !current.active) continue
      await env.remove(name)
      const post = pluginSnapshot(home, name)
      if (post.spec || post.active) throw new Error('restoreFailed')
    }
    await env.guard()
    validate(journal)
    for (const entry of journal.files) {
      const dest = fenced(home, entry.key)
      if (stamp(read(dest)) === entry.before) continue
      if (entry.before === null) fs.unlinkSync(dest)
      else write(dest, Buffer.from(entry.data, 'base64'))
    }
    for (const dir of journal.createdDirs) {
      const dest = fenced(home, dir)
      if (fs.existsSync(dest) && !fs.readdirSync(dest).length) fs.rmdirSync(dest)
    }
    if (journal.settings) await env.setSettings(journal.settings.before)
    journal.state = 'restored'
    persist(journal)
  }

  async function apply(files, plugins, changes) {
    const time = Date.now()
    const createdDirs = []
    const journal = {
      id: time + '-' + randomUUID(), home, time, state: 'pending', plugins: [], createdDirs,
      files: files.map(({ key, data }) => {
        const before = read(fenced(home, key))
        if (key.startsWith('config-center/disabled-skills/')) {
          if (before) throw new Error('stale')
          let dir = path.posix.dirname(key)
          while (dir.startsWith('config-center/disabled-skills/') && !fs.existsSync(fenced(home, dir))) {
            if (!createdDirs.includes(dir)) createdDirs.push(dir)
            dir = path.posix.dirname(dir)
          }
        }
        return { key, before: stamp(before), data: before?.toString('base64'), after: stamp(data) }
      }),
    }
    journal.createdDirs.sort((a, b) => b.length - a.length)
    const current = env.getSettings()
    if (Object.keys(changes).length) {
      const before = Object.fromEntries(Object.keys(changes).map(k => [k, current[k]]))
      journal.settings = { before, after: changes }
    }
    persist(journal)
    let failedPlugin
    try {
      if (journal.settings) await env.setSettings(changes)
      for (const plugin of plugins) {
        failedPlugin = plugin.name
        await env.guard()
        const now = pluginSnapshot(home, plugin.name)
        if (now.spec || now.active) throw new Error('stale')
        const record = { name: plugin.name }
        journal.plugins.push(record)
        persist(journal)
        try { await env.add(plugin) } finally {
          record.after = pluginSnapshot(home, plugin.name)
          persist(journal)
        }
        if (!record.after.spec || (plugin.bundle && !record.after.active)) throw new Error('installFailed')
        failedPlugin = null
      }
      await env.guard()
      for (const [index, entry] of journal.files.entries()) {
        const dest = fenced(home, entry.key)
        if (stamp(read(dest)) !== entry.before) throw new Error('stale')
        write(dest, files[index].data)
      }
      journal.state = 'complete'
      persist(journal)
      return { count: files.length + plugins.length }
    } catch (error) {
      const known = ['installFailed', 'stale', 'quitDesktop', 'unknownProcess', 'noMatch', 'conflict', 'checksum', 'loginFailed', 'refresh']
      const diagnostic = error.diagnostic || { reason: known.includes(error.message) ? error.message : 'migrationFailed' }
      const failure = { failed: true, failedPlugin, diagnostic }
      try { await restore(journal) } catch { return { ...failure, pending: true } }
      return failure
    }
  }
  return { latest, apply, restore }
}

module.exports = { backupStore, digest, fenced, read, write }
