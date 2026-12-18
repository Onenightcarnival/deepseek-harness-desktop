'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const { Readable, Transform } = require('node:stream')
const { pipeline } = require('node:stream/promises')
const semver = require('semver')
const yaml = require('yaml')

const origin = 'https://download.deepseek.com/dsh-desk/'
const limit = 2 * 1024 * 1024 * 1024
/** 官方 Windows 安装包的 Authenticode 签名者。 */
const publisher = 'Hangzhou DeepSeek Artificial Intelligence Co., Ltd.'
/** 官方 macOS 应用的 Apple 开发者团队标识。 */
const team = 'NAN929V4UM'
const targets = {
  win32: { feed: 'feeds/win-x64/stable.yml', file: version => 'bin/win-x64/stable/deepseek-harness-' + version + '-win-x64.exe' },
  darwin: { feed: 'feeds/mac-arm64/stable-mac.yml', file: version => 'bin/mac-arm64/stable/deepseek-harness-' + version + '-mac-arm64.dmg' },
}

/**
 * 读取官方稳定版清单。
 * @param {string} text 清单 YAML。
 * @param {'win32' | 'darwin'} platform 目标平台。
 * @returns {{ version: string, url: string, name: string, size?: number, sha512?: string }}
 * 清单列出安装包时返回其大小和 Base64 的 SHA-512。macOS 清单只列更新包，磁盘映像没有这两项。
 */
function release(text, platform) {
  const target = targets[platform]
  if (!target) throw new Error('Unsupported platform: ' + platform)
  const feed = yaml.parse(text, { maxAliasCount: 0 })
  const version = feed?.version
  if (typeof version !== 'string' || semver.valid(version) !== version) throw new Error('Invalid official release')
  const url = origin + target.file(version)
  const name = path.posix.basename(url)
  const listed = Array.isArray(feed.files) ? feed.files.find(file => file?.url === url || file?.url === name) : undefined
  if (!listed) {
    if (platform === 'win32') throw new Error('Installer missing from the official feed')
    return { version, url, name }
  }
  const digest = Buffer.from(String(listed.sha512), 'base64')
  if (!Number.isSafeInteger(listed.size) || listed.size <= 0 || listed.size > limit || digest.length !== 64) {
    throw new Error('Invalid official release')
  }
  return { version, url, name, size: listed.size, sha512: digest.toString('base64') }
}

/** 下载到指定文件，返回大小和两种摘要。 */
async function download(url, file) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30 * 60 * 1000) })
  if (!response.ok || !response.body) throw new Error('Download failed: HTTP ' + response.status)
  const sha512 = createHash('sha512')
  const sha256 = createHash('sha256')
  let size = 0
  const meter = new Transform({
    transform(chunk, _encoding, done) {
      size += chunk.length
      if (size > limit) return done(new Error('Installer exceeds the size limit'))
      sha512.update(chunk)
      sha256.update(chunk)
      done(null, chunk)
    },
  })
  await pipeline(Readable.fromWeb(response.body), meter, fs.createWriteStream(file))
  return { size, sha512: sha512.digest('base64'), sha256: sha256.digest('hex') }
}

/** Authenticode 签名有效，签名者、产品名和版本与官方发布一致。使用系统自带的 Windows PowerShell 及其模块目录。 */
function verifyWindows(file, version) {
  const shell = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0')
  const script = `$ErrorActionPreference='Stop'
$sig=Get-AuthenticodeSignature -LiteralPath $env:DSH_MIRROR_FILE
$info=(Get-Item -LiteralPath $env:DSH_MIRROR_FILE).VersionInfo
@{status=$sig.Status.ToString();signer=$sig.SignerCertificate.GetNameInfo('SimpleName',$false);product=$info.ProductName;version=$info.ProductVersion} | ConvertTo-Json -Compress`
  const info = JSON.parse(execFileSync(path.join(shell, 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', script], {
    env: { ...process.env, DSH_MIRROR_FILE: file, PSModulePath: path.join(shell, 'Modules') }, encoding: 'utf8',
  }))
  if (info.status !== 'Valid' || info.signer !== publisher || info.product !== 'DeepSeek Harness' || info.version !== version) {
    throw new Error('Unexpected Windows installer: ' + JSON.stringify(info))
  }
}

/** 磁盘映像和应用包的签名满足 DeepSeek 的 Developer ID 要求，版本与官方发布一致。映像的签名覆盖整个文件。 */
function verifyMac(file, version) {
  const run = (program, args) => execFileSync(program, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const requirement = '-R=anchor apple generic and certificate 1[field.1.2.840.113635.100.6.2.6] exists' +
    ' and certificate leaf[field.1.2.840.113635.100.6.1.13] exists and certificate leaf[subject.OU] = "' + team + '"'
  run('/usr/bin/codesign', ['--verify', '--strict', requirement, file])
  const mount = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-mirror-'))
  run('/usr/bin/hdiutil', ['attach', '-quiet', '-nobrowse', '-readonly', '-noautoopen', '-mountpoint', mount, file])
  try {
    const app = path.join(mount, 'DeepSeek Harness.app')
    run('/usr/bin/codesign', ['--verify', '--deep', '--strict', requirement, app])
    const found = run('/usr/bin/plutil', ['-extract', 'CFBundleShortVersionString', 'raw', path.join(app, 'Contents/Info.plist')]).trim()
    if (found !== version) throw new Error('Unexpected macOS client version: ' + found)
  } finally {
    run('/usr/bin/hdiutil', ['detach', '-quiet', mount])
    fs.rmSync(mount, { recursive: true, force: true })
  }
}

/** 下载当前平台的官方稳定版安装包，校验后原样保存到 dist/mirror。 */
async function main() {
  const platform = process.platform
  const feed = await fetch(origin + targets[platform].feed, { redirect: 'error', signal: AbortSignal.timeout(30000) })
  if (!feed.ok) throw new Error('Official feed: HTTP ' + feed.status)
  const item = release(await feed.text(), platform)
  const out = path.resolve('dist/mirror')
  fs.mkdirSync(out, { recursive: true })
  const file = path.join(out, item.name)
  const got = await download(item.url, file)
  if ((item.size && got.size !== item.size) || (item.sha512 && got.sha512 !== item.sha512)) {
    throw new Error('Installer differs from the official feed')
  }
  if (platform === 'win32') verifyWindows(file, item.version)
  else verifyMac(file, item.version)
  fs.writeFileSync(path.join(out, 'SHA256SUMS.txt'), got.sha256 + '  ' + item.name + '\n')
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, 'client=' + item.name + '\nclient_sha256=' + got.sha256 + '\n')
  }
  console.log(item.name, (got.size / 1048576).toFixed(2), 'MiB', got.sha256)
}

if (require.main === module) main().catch((error) => { console.error(error); process.exit(1) })
module.exports = { release, verifyMac, verifyWindows }
