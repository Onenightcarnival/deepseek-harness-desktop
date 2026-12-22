'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const esbuild = require('esbuild')
const buildSkins = require('./desktop-skins.cjs')
const { previews, sticker } = require('./skin-previews.cjs')

const root = path.resolve(__dirname, '..')
const input = path.join(root, 'launcher')
const output = path.join(root, 'staging', 'tauri-web')
const files = [
  'index.html', 'tauri.js', 'ui.js', 'installer-ui.js', 'environment-ui.js', 'migration-ui.js',
  'currents.js', 'whalesong.js', 'catalog-icons.js', 'style.css', 'migration.css', 'mark.svg',
  'azure.css', 'azure.js', 'azure-portrait.webp', 'azure-day.webp', 'azure-night.webp',
]

fs.mkdirSync(output, { recursive: true })
for (const file of fs.readdirSync(output)) {
  if (['whale-dark.webp', 'whale-light.webp'].includes(file)) {
    fs.unlinkSync(path.join(output, file))
    continue
  }
  if (!files.includes(file) && !previews.includes(file) && file !== sticker) throw new Error('Unexpected frontend asset: ' + file)
}
for (const file of files) {
  fs.copyFileSync(path.join(input, file), path.join(output, file))
}
const preview = spawnSync(process.execPath, [path.join(__dirname, 'skin-previews.cjs'), output], { stdio: 'inherit' })
if (preview.status !== 0) throw preview.error ?? new Error('Skin previews failed')
buildSkins(path.join(root, 'staging/skins'))
esbuild.buildSync({
  entryPoints: [path.join(input, 'profile-worker.js')],
  outfile: path.join(root, 'staging', 'profile-worker.cjs'),
  bundle: true, platform: 'node', target: 'node24', format: 'cjs',
  legalComments: 'inline',
})
