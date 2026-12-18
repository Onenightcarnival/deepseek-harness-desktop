'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { productName, version } = require('../package.json')
const { launcherIcon, macIcon } = require('./launcher-art.cjs')
const target = process.env.CARGO_TARGET_DIR || path.resolve('src-tauri/target')
const release = path.join(target, 'release')
const out = path.resolve('dist/launcher')
const mac = process.platform === 'darwin'
const binary = fs.readFileSync(path.join(release, mac ? 'dsh-launcher' : 'dsh-launcher.exe'))
if (binary.includes('DSH_TEST_ROOT')) throw new Error('Unexpected test build')

const sha256 = data => createHash('sha256').update(data).digest('hex')

/** 写入产物和同目录的 SHA-256 清单。 */
function publish(dir, name, data) {
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, name), data)
  fs.writeFileSync(path.join(dir, 'SHA256SUMS.txt'), sha256(data) + '  ' + name + '\n')
  console.log(name, (data.length / 1048576).toFixed(2), 'MiB', sha256(data))
}

/** 主程序和 NSIS 安装器分别嵌入 ICO 中的每张 PNG。 */
function verifyIcons(setup) {
  const icon = launcherIcon()
  for (let i = 0; i < icon.readUInt16LE(4); i++) {
    const entry = 6 + 16 * i
    const start = icon.readUInt32LE(entry + 12)
    const png = icon.subarray(start, start + icon.readUInt32LE(entry + 8))
    for (const [name, file] of [['Launcher', binary], ['NSIS', setup]]) {
      if (!file.includes(png)) throw new Error(name + ' 缺少当前图标：' + (icon[entry] || 256) + ' px')
    }
  }
}

/** 磁盘映像包含应用包和「应用程序」目录的链接。 */
function diskImage(bundle) {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-launcher-dmg-'))
  try {
    execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle])
    execFileSync('/usr/bin/ditto', [bundle, path.join(stage, 'volume', path.basename(bundle))])
    fs.symlinkSync('/Applications', path.join(stage, 'volume/Applications'))
    const image = path.join(stage, 'launcher.dmg')
    execFileSync('/usr/bin/hdiutil', ['create', '-quiet', '-volname', productName, '-srcfolder', path.join(stage, 'volume'), '-fs', 'HFS+', '-format', 'UDZO', image])
    return fs.readFileSync(image)
  } finally {
    fs.rmSync(stage, { recursive: true, force: true })
  }
}

if (mac) {
  const app = path.join(release, 'bundle/macos', productName + '.app/Contents')
  const icons = fs.readdirSync(path.join(app, 'Resources')).filter(name => name.endsWith('.icns'))
  if (icons.length !== 1 || !fs.readFileSync(path.join(app, 'Resources', icons[0])).equals(macIcon())) {
    throw new Error('应用包缺少当前图标')
  }
  publish(out, 'DSH-Launcher-' + version + '-mac-arm64.dmg', diskImage(path.dirname(app)))
} else {
  const setup = fs.readFileSync(path.join(release, 'bundle/nsis', productName + '_' + version + '_x64-setup.exe'))
  verifyIcons(setup)
  publish(out, 'DSH-Launcher-Setup-' + version + '-win-x64.exe', setup)
  publish(path.join(out, 'portable'), 'DSH-Launcher-' + version + '-win-x64.exe', binary)
}
