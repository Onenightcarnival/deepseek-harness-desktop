'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { productName, version } = require('../package.json')
const target = process.env.CARGO_TARGET_DIR || path.resolve('src-tauri/target')
const release = path.join(target, 'release')
const installer = path.join(release, 'bundle/nsis', productName + '_' + version + '_x64-setup.exe')
const artifact = 'DSH-Launcher-Setup-' + version + '-win-x64.exe'
const out = path.resolve('dist/launcher')
const checksum = createHash('sha256').update(fs.readFileSync(installer)).digest('hex')
fs.mkdirSync(out, { recursive: true })
fs.copyFileSync(installer, path.join(out, artifact))
fs.writeFileSync(path.join(out, 'SHA256SUMS.txt'), checksum + '  ' + artifact + '\n')
const portable = path.join(out, 'portable')
const exe = 'DSH-Launcher-' + version + '-win-x64.exe'
const binary = fs.readFileSync(path.join(release, 'dsh-launcher.exe'))
if (binary.includes('DSH_TEST_ROOT')) throw new Error('Unexpected test build')
fs.mkdirSync(portable, { recursive: true })
fs.writeFileSync(path.join(portable, exe), binary)
fs.writeFileSync(path.join(portable, 'SHA256SUMS.txt'), createHash('sha256').update(binary).digest('hex') + '  ' + exe + '\n')
console.log(artifact, (fs.statSync(installer).size / 1048576).toFixed(2), 'MiB', checksum)
