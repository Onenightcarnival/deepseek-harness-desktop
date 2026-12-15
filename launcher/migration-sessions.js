'use strict'

const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const { createInterface } = require('node:readline')
const { pipeline } = require('node:stream/promises')

/** 只检查工作区会话的文件头、事件序号和最后一次权限选择。 */
async function inspect(file, id) {
  const input = fs.createReadStream(file)
  const stream = file.endsWith('.zstd') ? zlib.createZstdDecompress() : null
  const lines = createInterface({ input: stream || input, crlfDelay: Infinity })
  const done = stream ? pipeline(input, stream) : Promise.resolve()
  done.catch(() => lines.close())
  let header, preset, previous
  try {
    for await (const line of lines) {
      if (!line.trim()) continue
      const event = JSON.parse(line)
      if (!header) {
        if (event.type !== 'session' || event.id !== id) throw new Error('header')
        header = event
        continue
      }
      if (header.version === 4 && (!Number.isInteger(event.seq) || event.seq !== (previous ?? -1) + 1)) {
        throw new Error('sequence')
      }
      previous = event.seq
      if (event.type === 'permission/preset') preset = event.data?.preset
    }
    await done
    if (!header) throw new Error('incomplete')
    return preset
  } finally {
    lines.close()
    input.destroy()
    stream?.destroy()
  }
}

/** 同一会话优先读取最新格式。归档和子会话不单独计入工作区。 */
async function sessions(home) {
  const stats = { total: 0, auto: 0, failed: 0, missing: 0 }
  const index = path.join(home, 'storages/workspace.json')
  if (!fs.existsSync(index)) return { ...stats, noIndex: true }
  try {
    const workspace = JSON.parse(await fs.promises.readFile(index, 'utf8'))
    const archived = new Set(workspace.global?.archivedSessionIds || [])
    const ids = new Set(Object.values(workspace.tables.workspaces).flatMap(w => w.sessionIds || []).filter(id => !archived.has(id)))
    stats.total = ids.size
    const base = path.join(home, 'sessions')
    if (!fs.existsSync(base)) return { ...stats, missing: ids.size }
    const files = new Map()
    const formats = ['session.v4.jsonl.zstd', 'session.v4.jsonl', 'session.v3.jsonl.zstd', 'session.jsonl.zstd', 'session.jsonl']
    for (const bucket of await fs.promises.readdir(base, { withFileTypes: true })) {
      if (!bucket.isDirectory() || bucket.isSymbolicLink()) continue
      const dir = path.join(base, bucket.name)
      for (const entry of await fs.promises.readdir(dir, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.isSymbolicLink() || !ids.has(entry.name)) continue
        const folder = path.join(dir, entry.name)
        const names = await fs.promises.readdir(folder, { withFileTypes: true })
        const name = formats.find(f => names.some(item => item.isFile() && item.name === f))
        if (name) files.set(entry.name, path.join(folder, name))
      }
    }
    for (const id of ids) {
      if (!files.has(id)) { stats.missing++; continue }
      try {
        if (await inspect(files.get(id), id) === 'auto') stats.auto++
      } catch { stats.failed++ }
    }
    return stats
  } catch { return { ...stats, noIndex: true } }
}

module.exports = { sessions }
