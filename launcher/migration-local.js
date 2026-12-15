'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { fileURLToPath } = require('node:url')
const { createHash, randomUUID } = require('node:crypto')
const { createGunzip } = require('node:zlib')
const { pipeline } = require('node:stream/promises')
const tar = require('tar')
const semver = require('semver')
const { fenced, digest } = require('./migration-store.js')

const archiveName = /^([a-f0-9]{64})\.tgz$/i
const maxManifest = 1024 * 1024

/** 仅解析旧清单的本地路径，拒绝网络共享和设备路径。 */
function localPath(web, spec) {
  if (typeof spec !== 'string' || !/^(file|link):/i.test(spec)) return
  const raw = spec.slice(5)
  if (!raw || raw.includes('\0')) return
  const file = /^file:\/\/\//i.test(spec) ? fileURLToPath(spec) : raw
  if (/^[\\/]{2}/.test(file) || file.replace(/^[A-Za-z]:[\\/]/, '').includes(':')) return
  return path.resolve(web, file)
}

/** 缓存与原件按 sources.json 的精确路径关联，多个历史版本不按文件名猜测。 */
function locate(web, file) {
  const pin = archiveName.exec(path.basename(file))?.[1]?.toLowerCase()
  if (fs.existsSync(file)) return { file, pin }
  const cache = '.desktop-archives/'
  if (pin) {
    const moved = fenced(web, cache + pin + '.tgz')
    if (fs.existsSync(moved)) return { file: moved, pin }
  }
  const index = JSON.parse(fs.readFileSync(fenced(web, cache + 'sources.json'), 'utf8'))
  if (pin) {
    const original = localPath(web, index[path.basename(file)])
    if (original && /\.tgz$/i.test(original)) return { file: original, pin }
  } else {
    const matches = Object.keys(index).filter(key => archiveName.test(key) && localPath(web, index[key]) === file)
    if (matches.length === 1) return { file: fenced(web, cache + matches[0]), pin: matches[0].slice(0, -4).toLowerCase() }
  }
  throw new Error('missingArchive')
}

/** 流式读取 npm 包清单，不解包到磁盘，不运行包脚本。 */
async function inspectArchive(file) {
  const hash = createHash('sha256')
  const chunks = []
  let size = 0, count = 0, invalid = false
  const parser = tar.t({
    strict: true,
    onReadEntry(entry) {
      const name = entry.path.replace(/^\.\//, '')
      if (entry.linkpath || !name.startsWith('package/') || name.includes('\\') || name.split('/').includes('..')) invalid = true
      if (name.toLowerCase() !== 'package/package.json') return
      if (++count !== 1 || name !== 'package/package.json' || entry.type !== 'File' || entry.size > maxManifest) {
        invalid = true
        return
      }
      entry.on('data', chunk => chunks.push(chunk))
    },
  })
  const input = fs.createReadStream(file)
  input.on('data', chunk => hash.update(chunk))
  parser.on('error', () => { invalid = true })
  await pipeline(input, createGunzip(), async (source) => {
    for await (const chunk of source) {
      size += chunk.length
      if (invalid || size > 512 * 1024 * 1024) throw new Error('invalidArchive')
      parser.write(chunk)
    }
    parser.end()
  })
  if (invalid || count !== 1) throw new Error('invalidArchive')
  return { manifest: JSON.parse(Buffer.concat(chunks).toString('utf8')), hash: hash.digest('hex') }
}

function inspectDirectory(file) {
  const manifest = fenced(file, 'package.json')
  if (fs.statSync(manifest).size > maxManifest) throw new Error('invalidPackage')
  const data = fs.readFileSync(manifest)
  return { manifest: JSON.parse(data.toString('utf8')), hash: digest(data) }
}

/** 解析成功的来源只留在主进程，快照包含路径、版本和内容指纹。 */
async function resolveLocal(home, name, spec) {
  const web = path.join(home, 'profiles/web')
  const origin = localPath(web, spec)
  if (!origin) return null
  const archive = /^file:.*\.tgz$/i.test(spec)
  const { file, pin } = archive ? locate(web, origin) : { file: origin }
  const stat = fs.lstatSync(file)
  if (archive ? !stat.isFile() : !stat.isDirectory()) return null
  const result = archive ? await inspectArchive(file) : inspectDirectory(file)
  const { manifest, hash } = result
  if (pin && pin !== hash) return null
  if (manifest.name !== name || !semver.valid(manifest.version)) return null
  return { kind: archive ? 'archive' : 'folder', file, hash, version: manifest.version }
}

/** 包缓存独立于旧 profile，目录继续使用原目录的实时链接。 */
async function localInstallSpec(userData, source) {
  const { kind, file, hash } = source
  if (kind === 'folder') {
    if (!fs.lstatSync(file).isDirectory() || inspectDirectory(file).hash !== hash) throw new Error('stale')
    return 'link:' + file.replaceAll('\\', '/')
  }
  const target = fenced(userData, 'packages/' + hash + '/plugin.tgz')
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const tmp = target + '.' + randomUUID() + '.tmp'
  const saved = fs.existsSync(target)
  try {
    if (!saved) await fs.promises.copyFile(file, tmp, fs.constants.COPYFILE_EXCL)
    const check = createHash('sha256')
    for await (const chunk of fs.createReadStream(saved ? target : tmp)) check.update(chunk)
    if (check.digest('hex') !== hash) throw new Error('checksum')
    if (!saved) fs.renameSync(tmp, target)
  } finally { fs.rmSync(tmp, { force: true }) }
  return 'file:' + target.replaceAll('\\', '/')
}

module.exports = { resolveLocal, localInstallSpec }
