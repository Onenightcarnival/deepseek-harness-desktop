'use strict'

const fs = require('node:fs')
const path = require('node:path')
const semver = require('semver')

const exeName = 'DeepSeek Harness.exe'
const cliPath = 'dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js'
let cachedArchive

/** 临时读取外部 ASAR 的文件表与应用清单。关闭句柄后，Windows 安装器可替换整个目录。 */
function desktopManifest(archive) {
  const stat = fs.statSync(archive, { bigint: true })
  if (stat.isDirectory()) {
    if (!fs.statSync(path.join(archive, cliPath)).isFile()) return null
    return JSON.parse(fs.readFileSync(path.join(archive, 'package.json'), 'utf8'))
  }
  if (!stat.isFile()) return null
  const key = [archive, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join('|')
  if (key === cachedArchive?.key) return cachedArchive.pkg
  const fd = fs.openSync(archive, 'r')
  const read = (position, length) => {
    const buffer = Buffer.alloc(length)
    if (fs.readSync(fd, buffer, 0, length, position) !== length) throw new Error('invalidClient')
    return buffer
  }
  try {
    const header = read(0, 16)
    const dataStart = 8 + header.readUInt32LE(4)
    const jsonLength = header.readUInt32LE(12)
    if (header.readUInt32LE(0) !== 4 || jsonLength > 32 * 1024 * 1024 || 16 + jsonLength > dataStart) return null
    const directory = JSON.parse(read(16, jsonLength).toString('utf8'))
    const manifest = directory.files['package.json']
    const cli = cliPath.split('/').reduce((parent, name) => parent?.files?.[name], directory)
    for (const entry of [manifest, cli]) {
      if (!Number.isSafeInteger(entry?.size) || entry.size <= 0 || !/^\d+$/.test(entry.offset) ||
        dataStart + Number(entry.offset) + entry.size > stat.size) return null
    }
    if (manifest.size > 1024 * 1024) return null
    const pkg = JSON.parse(read(dataStart + Number(manifest.offset), manifest.size).toString('utf8'))
    cachedArchive = { key, pkg }
    return pkg
  } finally { fs.closeSync(fd) }
}

/** Windows Desktop 与旧桌面壳使用相同的程序名。 */
function inspectDesktop(exe) {
  if (!exe || !path.isAbsolute(exe) || path.basename(exe).toLowerCase() !== exeName.toLowerCase()) return null
  const resources = path.join(path.dirname(exe), 'resources')
  const archive = path.join(resources, 'app.asar')
  const cli = path.join(archive, cliPath)
  try {
    if (![exe, path.join(resources, 'runtime/cli/bin/dsh.cmd')].every(file => fs.statSync(file).isFile())) return null
    const pkg = desktopManifest(archive)
    if (!pkg) return null
    const version = semver.valid(pkg.version)
    if (!version || pkg.name !== '@deepseek-ai/dsh-desktop') return null
    return { exe, version, cli }
  } catch { return null }
}

/** 官方配置目录与 CLI 使用同一个绝对 DSH_HOME。 */
function desktopHome(home, raw = process.env.DSH_HOME) {
  const value = raw?.trim() || path.join(home, '.dsh')
  return path.resolve(value.replace(/^~(?=[\\/]|$)/, () => home))
}

module.exports = { inspectDesktop, desktopHome }
