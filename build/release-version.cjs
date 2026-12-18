'use strict'

const fs = require('node:fs')
const path = require('node:path')
const semver = require('semver')

/** 标签构建采用 v 后面的精确版本，手动构建沿用源码版本。 */
function releaseVersion(tag, source) {
  const version = tag === undefined ? source : tag.slice(1)
  if ((tag !== undefined && tag !== 'v' + version) || !version || semver.valid(version) !== version) {
    throw new Error('Invalid launcher version: ' + (tag ?? source))
  }
  return version
}

/** 仅替换 dsh-launcher 自身的版本，保留依赖版本和锁定摘要。 */
function cargoVersion(text, source, version) {
  const entry = /(^name = "dsh-launcher"\r?\nversion = ")([^"]+)"/gm
  const matches = [...text.matchAll(entry)]
  if (matches.length !== 1 || matches[0][2] !== source) throw new Error('Cargo version mismatch')
  return text.replace(entry, (_, prefix) => prefix + version + '"')
}

function prepare(root, tag) {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8')
  const pkg = JSON.parse(read('package.json'))
  const lock = JSON.parse(read('package-lock.json'))
  const source = pkg.version
  const version = releaseVersion(tag, source)
  if (lock.version !== source || lock.packages[''].version !== source) throw new Error('npm version mismatch')
  const manifest = cargoVersion(read('src-tauri/Cargo.toml'), source, version)
  const cargoLock = cargoVersion(read('src-tauri/Cargo.lock'), source, version)
  if (version !== source) {
    pkg.version = version
    lock.version = version
    lock.packages[''].version = version
    const write = (file, text) => fs.writeFileSync(path.join(root, file), text)
    write('package.json', JSON.stringify(pkg, null, 2) + '\n')
    write('package-lock.json', JSON.stringify(lock, null, 2) + '\n')
    write('src-tauri/Cargo.toml', manifest)
    write('src-tauri/Cargo.lock', cargoLock)
  }
  return {
    installer: 'DSH-Launcher-Setup-' + version + '-win-x64.exe', image: 'DSH-Launcher-' + version + '-mac-arm64.dmg',
    prerelease: !!semver.prerelease(version),
  }
}

if (require.main === module) {
  const { GITHUB_ACTIONS, GITHUB_EVENT_NAME, GITHUB_REF_TYPE, GITHUB_REF_NAME, GITHUB_OUTPUT } = process.env
  if (GITHUB_ACTIONS !== 'true' || !GITHUB_OUTPUT) throw new Error('Expected a GitHub Actions workspace')
  const push = GITHUB_EVENT_NAME === 'push'
  if (push && (GITHUB_REF_TYPE !== 'tag' || !GITHUB_REF_NAME)) throw new Error('Expected a version tag')
  const { installer, image, prerelease } = prepare(path.resolve(__dirname, '..'), push ? GITHUB_REF_NAME : undefined)
  fs.appendFileSync(GITHUB_OUTPUT, 'installer=' + installer + '\nimage=' + image + '\nprerelease=' + prerelease + '\n')
  console.log('Windows x64:', installer)
  console.log('macOS arm64:', image)
}

module.exports = { prepare, releaseVersion }
