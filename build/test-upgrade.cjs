'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const root = path.resolve(__dirname, '..')
const cache = path.join(process.env.LOCALAPPDATA, 'tauri')
const nsis = fs.readdirSync(cache).find(dir => /^NSIS-3\.\d+(\.\d+)?$/i.test(dir))
if (!nsis) throw new Error('Build the NSIS bundle with npm run dist first.')
const options = { cwd: root, windowsHide: true, stdio: 'inherit', timeout: 30000 }
fs.mkdirSync(path.join(root, 'staging'), { recursive: true })
execFileSync(path.join(cache, nsis, 'makensis.exe'), ['/V2', '/INPUTCHARSET', 'UTF8', 'build/test-upgrade.nsi'], options)
execFileSync(path.join(root, 'staging/test-upgrade.exe'), [], options)
console.log('PASS: NSIS upgrade detection and startup ownership')
