'use strict'

const fs = require('node:fs')
const disk = process.versions.electron ? require('original-fs') : fs
const path = require('node:path')
const { execFile, spawn } = require('node:child_process')
const { promisify } = require('node:util')
const { applyProxyEnv } = require('../runtime.js')
const { releaseVersion } = require('../featured.js')
const { workspace } = require('../profile-environment.js')

const exeName = 'DeepSeek Harness.exe'
const pkgName = /^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i
const run = promisify(execFile)
const cliPath = 'dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js'
let cachedArchive

/** 临时读取外部 ASAR 的文件表与应用清单。关闭句柄后，Windows 安装器可替换整个目录。 */
function desktopManifest(archive) {
  const stat = disk.statSync(archive, { bigint: true })
  if (stat.isDirectory() && !process.versions.electron) {
    if (!disk.statSync(path.join(archive, cliPath)).isFile()) return null
    return JSON.parse(disk.readFileSync(path.join(archive, 'package.json'), 'utf8'))
  }
  if (!stat.isFile()) return null
  const key = [archive, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join('|')
  if (key === cachedArchive?.key) return cachedArchive.pkg
  const fd = disk.openSync(archive, 'r')
  const read = (position, length) => {
    const buffer = Buffer.alloc(length)
    if (disk.readSync(fd, buffer, 0, length, position) !== length) throw new Error('invalidClient')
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
  } finally { disk.closeSync(fd) }
}

/** Windows Desktop 与旧桌面壳使用相同的程序名。 */
function inspectDesktop(exe) {
  if (!exe || !path.isAbsolute(exe) || path.basename(exe).toLowerCase() !== exeName.toLowerCase()) return null
  const resources = path.join(path.dirname(exe), 'resources')
  const archive = path.join(resources, 'app.asar')
  const cli = path.join(archive, cliPath)
  try {
    if (![exe, path.join(resources, 'runtime/cli/bin/dsh.cmd')].every(file => disk.statSync(file).isFile())) return null
    const pkg = desktopManifest(archive)
    if (!pkg) return null
    const version = releaseVersion(pkg.version)
    if (!version || pkg.name !== '@deepseek-ai/dsh-desktop') return null
    return { exe, version, cli }
  } catch { return null }
}

/** Windows 系统命令使用 UTF-8 输出。 */
async function windows(script) {
  const shell = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe')
  const prefix = '[Console]::OutputEncoding=[Text.UTF8Encoding]::new(); $ErrorActionPreference="Stop"; '
  const { stdout } = await run(shell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', prefix + script],
    { windowsHide: true, timeout: 12000 })
  return stdout.trim().split(/\r?\n/).filter(Boolean)
}

/** 手动指定的有效程序优先。 */
async function detectDesktop(saved) {
  const selected = inspectDesktop(saved)
  if (selected) return selected
  const roots = await windows(
    'Get-ItemProperty "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*" -ErrorAction SilentlyContinue | ' +
    'Where-Object { $_.DisplayName -like "*DeepSeek*Harness*" } | ForEach-Object { $_.InstallLocation }',
  ).catch(() => [])
  for (const base of [process.env.LOCALAPPDATA, process.env.ProgramFiles]) {
    if (base) roots.push(path.join(base, 'Programs/DeepSeek Harness'), path.join(base, 'DeepSeek Harness'))
  }
  for (const root of roots) {
    const desktop = inspectDesktop(path.join(root, exeName))
    if (desktop) return desktop
  }
  return null
}

/** 进程路径不可读时禁止插件写入。 */
async function running(desktop) {
  const paths = await windows(
    'Get-Process -Name "DeepSeek Harness" -ErrorAction SilentlyContinue | ForEach-Object { if ($_.Path) { $_.Path } else { "?" } }; exit 0',
  )
  if (paths.some(file => file.toLowerCase() === desktop.exe.toLowerCase() || inspectDesktop(file))) return true
  if (paths.includes('?')) throw new Error('unknownProcess')
  return false
}

/** 官方配置目录与 CLI 使用同一个绝对 DSH_HOME。 */
function desktopHome(home, raw = process.env.DSH_HOME) {
  const value = raw?.trim() || path.join(home, '.dsh')
  return path.resolve(value.replace(/^~(?=[\\/]|$)/, () => home))
}

/** 只展示 desktop profile 声明的外部依赖。 */
function profileInfo(home) {
  const dir = path.join(home, 'profiles/desktop')
  const manifest = path.join(dir, 'package.json')
  if (!fs.existsSync(manifest)) return { dir, initialized: false, plugins: [] }
  try {
    const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'))
    if (pkg.name !== 'dsh-profile-desktop' || !Array.isArray(pkg.dsh?.profile?.bundles)) throw new Error()
    const plugins = Object.keys(pkg.dependencies || {}).filter(name => pkgName.test(name)).map((name) => {
      let version
      try {
        version = JSON.parse(fs.readFileSync(path.join(dir, 'node_modules', name, 'package.json'), 'utf8')).version
      } catch { /* 依赖尚未安装 */ }
      return { name, version: version || null }
    })
    return { dir, initialized: true, plugins }
  } catch { return { dir, initialized: false, invalid: true, plugins: [] } }
}

/** SSH 0.4.26 可使用 ssh2 的 JavaScript 实现。未选择构建时只对本次安装跳过脚本。 */
function sshWithoutBuild(home, spec) {
  if (spec !== '@linxin666/dsh-ssh@0.4.26') return false
  const file = path.join(home, 'profiles/desktop/pnpm-workspace.yaml')
  if (!fs.existsSync(file)) return true
  try {
    const doc = workspace(fs.readFileSync(file, 'utf8'))
    const config = doc.toJS()
    if (config?.dangerouslyAllowAllBuilds === true) return false
    return !Object.entries(config?.allowBuilds || {}).some(([name, allowed]) =>
      allowed === true && /^(?:ssh2|cpu-features)(?:@|$)/.test(name))
  } catch { return true }
}

/** Windows 官方 dsh.cmd 的 argv 调用形式，插件参数不经过 cmd.exe。 */
function command(desktop, home, proxy, port, args, source = process.env) {
  const enabled = proxy.mode !== 'none'
  if (enabled && !port) throw new Error('proxyUnavailable')
  const env = applyProxyEnv({ ...source, DSH_HOME: home }, enabled ? port : 0, proxy)
  for (const key of Object.keys(env)) {
    if (/^ELECTRON_RUN_AS_NODE$/i.test(key)) delete env[key]
  }
  const flags = enabled ? ['--proxy-server=http://127.0.0.1:' + port] : ['--no-proxy-server']
  if (!args) return { file: desktop.exe, args: flags, env }
  env.ELECTRON_RUN_AS_NODE = '1'
  const options = args.length === 2 && args[0] === 'add' && sshWithoutBuild(home, args[1]) ? ['--ignore-scripts'] : []
  return { file: desktop.exe, args: ['--expose-internals', desktop.cli, 'plugin', '--profile', 'desktop', ...args, ...options], env }
}

/** 启动独立桌面进程。 */
function launch({ file, args, env }, onExit) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { cwd: path.dirname(file), env, stdio: 'ignore', detached: true })
    child.once('error', reject)
    if (onExit) child.once('exit', onExit)
    child.once('spawn', () => {
      child.unref()
      resolve(child.pid)
    })
  })
}

/** 迁移诊断仅包含错误类别、包名、pnpm 错误码及日志编号。 */
function pluginFailure(err) {
  const output = [err.stdout, err.stderr].filter(Boolean).join('\n') || err.message
  const code = output.match(/\b(?:ERR_PNPM_[A-Z0-9_]+|EACCES|EPERM|EBUSY|ETIMEDOUT|ECONNRESET|ENOTFOUND)\b/)?.[0]
  const builds = output.match(/Ignored build scripts: ([^\r\n]+)/)?.[1].split(',').map(s => s.trim())
    .filter(s => /^(?:@[\w.-]+\/)?[\w.-]+(?:@[\d][\w.-]*)?$/.test(s)).slice(0, 12)
  const operation = output.match(/\boperation-[a-zA-Z0-9_-]+(?=[\\/]pnpm\.log)/)?.[0]
  let reason = 'installFailed'
  if (builds?.length || /IGNORED_BUILDS|PREPARE_NOT_ALLOWED/.test(code)) reason = 'buildBlocked'
  else if (/incompatible with dsh|installation rejected|bundle activation rejected/i.test(output)) reason = 'incompatible'
  else if (/FETCH|ETIMEDOUT|ECONNRESET|ENOTFOUND/.test(code)) reason = 'networkFailure'
  else if (/EBUSY|EPERM|EACCES/.test(code)) reason = 'filesBusy'
  const error = new Error(output.slice(-3500))
  error.diagnostic = { reason, code, builds, operation }
  return error
}

/** CLI 独占安装期间的完整输出。 */
async function pluginCommand({ file, args, env }) {
  try {
    const { stdout, stderr } = await run(file, args, { cwd: env.DSH_HOME, env, windowsHide: true, maxBuffer: 8 * 1024 * 1024 })
    return (stdout + stderr).trim()
  } catch (err) { throw pluginFailure(err) }
}

function pluginArgs(action, spec, profile) {
  if (action === 'remove' && profile.plugins.some(p => p.name === spec)) return [action, spec]
  if (action === 'add' && typeof spec === 'string' && spec.length <= 300) {
    const split = spec.lastIndexOf('@')
    const name = split > 0 ? spec.slice(0, split) : spec
    if (pkgName.test(name) && (split <= 0 || /^[\w][\w.-]*$/.test(spec.slice(split + 1)))) return [action, spec]
  }
  throw new Error('invalidPackage')
}

module.exports = {
  inspectDesktop, detectDesktop, running, desktopHome, profileInfo, command, launch,
  pluginCommand, pluginArgs, pluginFailure, sshWithoutBuild,
}
