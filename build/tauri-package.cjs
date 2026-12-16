'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { productName, version } = require('../package.json')
const { launcherIcon } = require('./launcher-art.cjs')
const target = process.env.CARGO_TARGET_DIR || path.resolve('src-tauri/target')
const release = path.join(target, 'release')
const installer = path.join(release, 'bundle/nsis', productName + '_' + version + '_x64-setup.exe')
const artifact = 'DSH-Launcher-Setup-' + version + '-win-x64.exe'
const out = path.resolve('dist/launcher')
const setup = fs.readFileSync(installer)
const binary = fs.readFileSync(path.join(release, 'dsh-launcher.exe'))
if (binary.includes('DSH_TEST_ROOT')) throw new Error('Unexpected test build')

/** 主程序和 NSIS 安装器分别嵌入 ICO 中的每张 PNG。 */
function verifyIcons() {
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

verifyIcons()
const checksum = createHash('sha256').update(setup).digest('hex')
fs.mkdirSync(out, { recursive: true })
fs.writeFileSync(path.join(out, artifact), setup)
fs.writeFileSync(path.join(out, 'SHA256SUMS.txt'), checksum + '  ' + artifact + '\n')
const portable = path.join(out, 'portable')
const exe = 'DSH-Launcher-' + version + '-win-x64.exe'
fs.mkdirSync(portable, { recursive: true })
fs.writeFileSync(path.join(portable, exe), binary)
fs.writeFileSync(path.join(portable, 'SHA256SUMS.txt'), createHash('sha256').update(binary).digest('hex') + '  ' + exe + '\n')
console.log(artifact, (fs.statSync(installer).size / 1048576).toFixed(2), 'MiB', checksum)
