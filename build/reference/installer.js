'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { pipeline } = require('node:stream/promises')
const { Readable } = require('node:stream')
const { execFile, spawn } = require('node:child_process')
const { promisify } = require('node:util')
const yaml = require('yaml')
const semver = require('semver')
const { fenced, write } = require('../../launcher/migration-store.js')

const publisher = 'Hangzhou DeepSeek Artificial Intelligence Co., Ltd.'
const origin = 'https://download.deepseek.com'
const feed = origin + '/dsh-desk/feeds/win-x64/stable.yml'
const maximum = 2 * 1024 ** 3
const errors = new Set([
  'badRelease', 'invalidRange', 'sizeMismatch', 'digestMismatch', 'badSignature', 'wrongInstaller',
  'verifyFailed', 'olderVersion', 'downloadFailed', 'installerFailed', 'installMissing', 'diskFull',
])

function validVersion(value) {
  return typeof value === 'string' && !!value && semver.valid(value) === value
}

/** 固定 Windows x64 稳定频道。远端清单和断点记录均需通过相同校验。 */
function releaseInfo(doc) {
  if (!validVersion(doc?.version) || !Array.isArray(doc.files)) throw new Error('badRelease')
  const name = 'deepseek-harness-' + doc.version + '-win-x64.exe'
  const url = origin + '/dsh-desk/bin/win-x64/stable/' + name
  const asset = doc.files.find(f => f?.url === url || f?.url === name)
  if (!asset || !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > maximum ||
      typeof asset.sha512 !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(asset.sha512)) throw new Error('badRelease')
  return { version: doc.version, size: asset.size, sha512: asset.sha512, url }
}

async function getRelease(fetch, signal) {
  const response = await fetch(feed, {
    cache: 'no-store', redirect: 'error', credentials: 'omit',
    signal: AbortSignal.any([signal, AbortSignal.timeout(18000)]),
  })
  if (!response.ok) throw new Error('badRelease')
  const body = await response.text()
  if (body.length > 65536) throw new Error('badRelease')
  try { return releaseInfo(yaml.parse(body, { maxAliasCount: 0 })) } catch { throw new Error('badRelease') }
}

/** 通过 PowerShell 的 Windows 信任链检查签名。文件路径始终作为环境数据传入。 */
async function signature(file) {
  const command = [
    '$ErrorActionPreference="Stop"',
    '$file=$env:DSH_LAUNCHER_SETUP',
    '$sig=Get-AuthenticodeSignature -LiteralPath $file',
    '$info=(Get-Item -LiteralPath $file).VersionInfo',
    '$name=if ($sig.SignerCertificate) { $sig.SignerCertificate.GetNameInfo("SimpleName", $false) } else { "" }',
    '@{valid=($sig.Status -eq "Valid");signer=$name;product=$info.ProductName;version=$info.ProductVersion} | ConvertTo-Json -Compress',
  ].join('; ')
  const ps = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe')
  try {
    const env = { ...process.env, DSH_LAUNCHER_SETUP: path.resolve(file) }
    for (const key of Object.keys(env)) if (key.toLowerCase() === 'psmodulepath') delete env[key]
    env.PSModulePath = path.join(path.dirname(ps), 'Modules')
    const { stdout } = await promisify(execFile)(ps, ['-NoProfile', '-NonInteractive', '-Command', command], {
      env, windowsHide: true, timeout: 60000,
    })
    return JSON.parse(stdout)
  } catch { throw new Error('verifyFailed') }
}

/** 在线与本地安装均核验产品、签名主体与 NSIS 载荷。 */
async function verify(file, expected, inspect = signature) {
  const stat = fs.lstatSync(file)
  if (!stat.isFile() || stat.size !== expected.size || stat.size > maximum) throw new Error('sizeMismatch')
  const hash = createHash('sha512')
  let nsis = false
  for await (const chunk of fs.createReadStream(file, { highWaterMark: 1024 * 1024 })) {
    hash.update(chunk)
    if (!nsis) nsis = chunk.includes('NullsoftInst')
  }
  const sha512 = hash.digest('base64')
  if (expected.sha512 && expected.sha512 !== sha512) throw new Error('digestMismatch')
  if (!nsis) throw new Error('wrongInstaller')
  const info = await inspect(file)
  if (info.valid !== true || info.signer !== publisher) throw new Error('badSignature')
  if (info.product !== 'DeepSeek Harness' || !validVersion(info.version) ||
      (expected.version && info.version !== expected.version)) throw new Error('wrongInstaller')
  return { version: info.version, sha512, size: stat.size }
}

/** 交互式官方安装器。用户选择安装目录和完成后的操作。 */
function runInstaller(file) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, [], { cwd: path.dirname(file), stdio: 'ignore', windowsHide: false })
    child.once('error', () => reject(new Error('installerFailed')))
    child.once('exit', code => code === 0 ? resolve() : reject(new Error('installerFailed')))
  })
}

/** 仅对同版本、同摘要的部分文件续传。服务器忽略 Range 时从头接收。 */
async function transfer(fetch, release, file, controller, progress) {
  let offset = fs.existsSync(file) ? fs.lstatSync(file).size : 0
  if (offset === release.size) return
  if (offset > release.size) offset = 0
  let timer
  const reset = () => {
    clearTimeout(timer)
    timer = setTimeout(() => controller.abort('timeout'), 45000)
  }
  reset()
  try {
    const response = await fetch(release.url, {
      headers: offset ? { Range: 'bytes=' + offset + '-' } : {},
      signal: controller.signal, redirect: 'error', credentials: 'omit', cache: 'no-store',
    })
    if (response.status === 200) offset = 0
    else if (response.status === 206) {
      const range = 'bytes ' + offset + '-' + (release.size - 1) + '/' + release.size
      if (response.headers.get('content-range') !== range) throw new Error('invalidRange')
    } else throw new Error('downloadFailed')
    const length = response.headers.get('content-length')
    if (!response.body || (length && Number(length) !== release.size - offset)) throw new Error('sizeMismatch')
    let received = offset
    let last = 0
    const start = Date.now()
    progress(offset, 0)
    const input = Readable.fromWeb(response.body, { signal: controller.signal })
    await pipeline(input, async function* chunks(source) {
      for await (const chunk of source) {
        reset()
        received += chunk.length
        if (received > release.size) throw new Error('sizeMismatch')
        const now = Date.now()
        if (now - last >= 200 || received === release.size) {
          progress(received, Math.round((received - offset) * 1000 / Math.max(250, now - start)))
          last = now
        }
        yield chunk
      }
    }, fs.createWriteStream(file, { flags: offset ? 'a' : 'w', mode: 0o600 }), { signal: controller.signal })
    if (received !== release.size) throw new Error('downloadFailed')
  } finally { clearTimeout(timer) }
}

function createInstaller({ userData, fetch, notify, inspect = signature }) {
  const root = () => fenced(userData, 'desktop-installers')
  const resource = name => fenced(userData, 'desktop-installers/' + name)
  const setup = () => resource('DeepSeek-Harness-Setup.exe')
  const part = () => resource('download.part')
  const meta = () => resource('release.json')
  let state = { phase: 'idle' }
  let release, control, task
  const size = () => fs.statSync(part(), { throwIfNoEntry: false })?.size || 0
  const publish = (phase, extra = {}) => {
    state = { phase, version: release?.version, size: release?.size, ...extra }
    notify(state)
  }
  function clear() {
    for (const file of [part(), setup(), meta()]) fs.rmSync(file, { force: true })
    release = null
  }
  function load() {
    try {
      const record = JSON.parse(fs.readFileSync(meta(), 'utf8'))
      const info = releaseInfo({ version: record.version, files: [record] })
      if (!fs.existsSync(setup()) && !fs.existsSync(part())) return
      release = info
      if (fs.existsSync(setup())) publish('cached')
      else publish('paused', { received: size() })
    } catch { /* 空缓存或过期记录 */ }
  }

  async function validate(file, expected, current) {
    publish('verifying')
    const result = await verify(file, expected, inspect)
    if (current && semver.lt(result.version, current)) throw new Error('olderVersion')
    return result
  }

  async function receive(action, current, local, controller) {
    if (action === 'local') {
      if (path.resolve(local).toLowerCase() === setup().toLowerCase() && release) {
        await validate(setup(), release, current)
        publish('ready')
        return
      }
      const stat = fs.lstatSync(local)
      if (!stat.isFile() || !stat.size || stat.size > maximum) throw new Error('wrongInstaller')
      const temp = resource('selected.tmp')
      publish('verifying')
      try {
        await fs.promises.copyFile(local, temp)
        const info = await validate(temp, { size: stat.size }, current)
        clear()
        release = { ...info, url: origin + '/dsh-desk/bin/win-x64/stable/deepseek-harness-' + info.version + '-win-x64.exe' }
        write(meta(), JSON.stringify(release))
        fs.renameSync(temp, setup())
      } finally { fs.rmSync(temp, { force: true }) }
      publish('ready')
      return
    }
    if (action !== 'resume') {
      publish('checking')
      const info = await getRelease(fetch, controller.signal)
      controller.signal.throwIfAborted()
      if (current && semver.lt(info.version, current)) throw new Error('olderVersion')
      if (action === 'check') {
        publish('available', { version: info.version, size: info.size })
        return
      }
      if (release?.sha512 !== info.sha512 || release?.version !== info.version) clear()
      release = info
    }
    if (fs.existsSync(setup())) {
      await validate(setup(), release, current)
    } else {
      write(meta(), JSON.stringify(release))
      publish('downloading', { received: size(), speed: 0 })
      await transfer(fetch, release, part(), controller, (received, speed) => publish('downloading', { received, speed }))
      controller.signal.throwIfAborted()
      await validate(part(), release, current)
      fs.renameSync(part(), setup())
    }
    publish('ready')
  }

  function begin(action, current, local) {
    if (task || state.phase === 'installing') throw new Error('busy')
    if (!['check', 'local', 'download', 'resume'].includes(action)) throw new Error('badRelease')
    if (action === 'resume' && (!release || !(state.phase === 'paused' || state.resumable))) throw new Error('badRelease')
    fs.mkdirSync(root(), { recursive: true })
    const controller = new AbortController()
    control = controller
    task = receive(action, current, local, controller).catch((error) => {
      const reason = controller.signal.reason
      if (reason === 'cancel') {
        if (state.phase === 'downloading') clear()
        publish('idle')
        load()
        return
      }
      if (reason === 'pause') { publish('paused', { received: size() }); return }
      const key = error.code === 'ENOSPC' ? 'diskFull' : errors.has(error.message) ? error.message : 'downloadFailed'
      if (action !== 'local' && ['digestMismatch', 'badSignature', 'invalidRange', 'sizeMismatch', 'wrongInstaller'].includes(key)) clear()
      publish('failed', { error: key, received: size(), resumable: !!release && !!size() })
    }).finally(() => { control = null; task = null })
  }

  async function interrupt(action) {
    if (action === 'pause' && state.phase !== 'downloading') throw new Error('busy')
    if (task) {
      if (!['checking', 'downloading'].includes(state.phase)) throw new Error('busy')
      control.abort(action)
      await task
    } else if (action === 'cancel' && state.phase !== 'installing') {
      if (['ready', 'cached', 'paused'].includes(state.phase) || state.resumable) clear()
      publish('idle')
      load()
    }
  }

  async function install(current, prepare, execute = runInstaller) {
    if (task || !['ready', 'cached'].includes(state.phase)) throw new Error('busy')
    try {
      await validate(setup(), release, current)
      await prepare()
      publish('installing')
      await execute(setup())
      publish('finished')
    } catch (error) {
      if (errors.has(error.message) && !['installerFailed', 'installMissing'].includes(error.message)) {
        clear()
        publish('failed', { error: error.message })
      } else if (fs.existsSync(setup())) publish('ready')
      else publish('failed', { error: 'installMissing' })
      throw error
    }
  }

  load()
  return { begin, interrupt, install, root, snapshot: () => state, wait: () => task, active: () => !!task }
}

module.exports = { createInstaller, releaseInfo, verify, transfer, getRelease, runInstaller, signature }
