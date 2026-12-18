'use strict'

const { spawnSync } = require('node:child_process')

/** Windows 生成 NSIS 安装器，macOS 生成应用包。custom-protocol 特性启用主进程的页面来源校验。 */
const bundles = { win32: 'nsis', darwin: 'app' }[process.platform]
if (!bundles) throw new Error('Unsupported platform: ' + process.platform)
const cli = require.resolve('@tauri-apps/cli/tauri.js')
const args = ['build', '--bundles', bundles, '--features', 'custom-protocol', '--', '--locked']
const result = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit' })
if (result.error) throw result.error
process.exit(result.status ?? 1)
