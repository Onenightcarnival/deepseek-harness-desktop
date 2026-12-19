'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const conf = require('../src-tauri/tauri.conf.json')
const pkg = require('../package.json')
const root = path.resolve(__dirname, '..')
const manifest = fs.readFileSync(path.join(root, 'src-tauri/Cargo.toml'), 'utf8')
assert.equal(manifest.match(/^version = "([^"]+)"/m)[1], pkg.version)
require('./tauri-web.cjs')
const dir = path.resolve(root, 'src-tauri', conf.build.frontendDist)
const assets = new Set(fs.readdirSync(dir))
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8')
const styles = ['style.css', 'migration.css', 'azure.css'].map(file => fs.readFileSync(path.join(dir, file), 'utf8')).join('\n')
assert.ok(assets.has('whalesong.js'))
for (const scene of ['day', 'night', 'portrait']) {
  const image = fs.readFileSync(path.join(dir, 'azure-' + scene + '.webp'))
  assert.equal(image.toString('ascii', 8, 12), 'WEBP')
}
assert.match(html, /<img [^>]*src="mark\.svg"/)
assert.ok(!assets.has('whale-dark.webp') && !assets.has('whale-light.webp'))
assert.doesNotMatch(html, /id="(?:grain|fit)"/)
for (const [, name] of (html + styles).matchAll(/(?:src="|href="|url\()([a-z0-9.-]+)/gi)) {
  assert.ok(assets.has(name), name)
}
for (const file of assets) {
  assert.doesNotMatch(file, /(?:profile-worker|main\.js|preload|\.exe$|\.cjs$)/)
}
const worker = fs.readFileSync(path.resolve(root, 'staging/profile-worker.cjs'), 'utf8')
assert.doesNotMatch(worker, /require\(["']electron["']\)/)
assert.doesNotMatch(worker, /build[\\/]reference[\\/]|\.dsh-desktop-stub|DSHDESKTOP_/)
assert.match(worker, /migrationApply/)
console.log('PASS: Tauri frontend, runtime module and versions')
