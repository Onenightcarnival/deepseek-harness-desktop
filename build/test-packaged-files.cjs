'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const semver = require('semver')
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
const { scenes, skinName } = require('../launcher/desktop-skin.js')
for (const scene of scenes) {
  const folder = path.join(root, 'staging/skins', scene, 'package')
  const skin = JSON.parse(fs.readFileSync(path.join(folder, 'package.json'), 'utf8'))
  assert.equal(skin.name, skinName)
  assert.equal(skin.whalesong, scene)
  const accepts = version => semver.satisfies(version, skin.engines.dsh, { includePrerelease: true })
  for (const version of ['0.3.0-0', '0.3.0-rc.3', '0.3.0', '0.3.99', '0.4.0-0', '0.4.0-rc.1', '0.4.0', '0.4.1-rc.1', '0.4.99']) {
    assert.ok(accepts(version), scene + ' should accept ' + version)
  }
  for (const version of ['0.2.99', '0.5.0-0', '0.5.0-rc.1', '0.5.0', '1.3.0']) {
    assert.ok(!accepts(version), scene + ' should reject ' + version)
  }
  const script = fs.readFileSync(path.join(folder, 'client.js'), 'utf8')
  const imageCount = scene === 'journal' ? 3 : 2
  assert.equal(script.split('data:image/webp;base64,').length - 1, imageCount)
  assert.match(script, /settings\.general\.item/)
  assert.ok(skin.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-settings'))
  assert.doesNotMatch(script, /\[data-conversation-scroll\]::after|padding-inline-(start|end)/)
}
const { previews, sticker } = require('./skin-previews.cjs')
assert.ok(assets.has(sticker) && styles.includes(sticker))
assert.equal(previews.length, scenes.length * 2)
for (const file of previews) {
  const image = fs.readFileSync(path.join(dir, file))
  assert.equal(image.toString('ascii', 8, 12), 'WEBP')
  assert.ok(image.length < 48 * 1024, file)
  assert.ok(html.includes('src="' + file + '"'), file)
}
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
