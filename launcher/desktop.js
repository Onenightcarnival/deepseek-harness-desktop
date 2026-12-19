'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { skinName, installedSkin } = require('./desktop-skin.js')
const { workspace } = require('./profile-environment.js')

const pkgName = /^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i
const run = promisify(execFile)

/** 只展示 desktop profile 声明的外部依赖。 */
function profileInfo(home) {
  const dir = path.join(home, 'profiles/desktop')
  const manifest = path.join(dir, 'package.json')
  if (!fs.existsSync(manifest)) return { dir, initialized: false, plugins: [] }
  try {
    const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'))
    if (pkg.name !== 'dsh-profile-desktop' || !Array.isArray(pkg.dsh?.profile?.bundles)) throw new Error()
    let skinTheme = 'default'
    const plugins = Object.keys(pkg.dependencies || {}).filter(name => pkgName.test(name)).map((name) => {
      let installed
      try {
        installed = JSON.parse(fs.readFileSync(path.join(dir, 'node_modules', name, 'package.json'), 'utf8'))
      } catch { /* 依赖尚未安装 */ }
      if (name === skinName) skinTheme = pkg.dsh.profile.bundles.includes(name) ? installedSkin(installed) : 'legacy'
      return { name, version: installed?.version || null }
    })
    return { dir, initialized: true, plugins, skinTheme }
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

const proxyKeys = new Set([
  'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'FTP_PROXY', 'NO_PROXY', 'NODE_USE_ENV_PROXY',
  'NPM_CONFIG_PROXY', 'NPM_CONFIG_HTTPS_PROXY', 'NPM_CONFIG_NOPROXY',
  'GLOBAL_AGENT_HTTP_PROXY', 'GLOBAL_AGENT_HTTPS_PROXY', 'GLOBAL_AGENT_NO_PROXY', 'ELECTRON_RUN_AS_NODE',
])

/** 官方 CLI 仅接收启动器的回环代理地址。 */
function commandEnv(source, home, port) {
  const env = { ...source, DSH_HOME: home }
  for (const key of Object.keys(env)) {
    if (proxyKeys.has(key.toUpperCase())) delete env[key]
  }
  if (!port) return env
  const url = 'http://127.0.0.1:' + port
  const direct = '127.0.0.1,localhost,::1'
  return {
    ...env, HTTP_PROXY: url, http_proxy: url, HTTPS_PROXY: url, https_proxy: url,
    NO_PROXY: direct, no_proxy: direct, npm_config_proxy: url, npm_config_https_proxy: url,
    npm_config_noproxy: direct, NODE_USE_ENV_PROXY: '1', NODE_USE_SYSTEM_CA: '1',
  }
}

/** Windows 官方 dsh.cmd 的 argv 调用形式，插件参数不经过 cmd.exe。 */
function command(desktop, home, proxy, port, args, source = process.env) {
  const enabled = proxy.mode !== 'none'
  if (enabled && !port) throw new Error('proxyUnavailable')
  const env = commandEnv(source, home, enabled ? port : 0)
  const flags = enabled ? ['--proxy-server=http://127.0.0.1:' + port] : ['--no-proxy-server']
  if (!args) return { file: desktop.exe, args: flags, env }
  env.ELECTRON_RUN_AS_NODE = '1'
  const options = args.length === 2 && args[0] === 'add' && sshWithoutBuild(home, args[1]) ? ['--ignore-scripts'] : []
  return { file: desktop.exe, args: ['--expose-internals', desktop.cli, 'plugin', '--profile', 'desktop', ...args, ...options], env }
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
  profileInfo, command,
  pluginCommand, pluginArgs, pluginFailure, sshWithoutBuild,
}
