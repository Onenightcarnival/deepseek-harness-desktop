'use strict'

const semver = require('semver')
const repo = 'Onenightcarnival/deepseek-harness-desktop'
const projectUrl = 'https://github.com/' + repo
const releaseRoot = projectUrl + '/releases/tag/launcher-v'

/** 仅匹配已发布且提供 Windows x64 安装包的 Launcher 版本。 */
function latestVersion(releases) {
  const versions = []
  for (const release of releases) {
    const tag = release?.tag_name
    if (release?.draft || typeof tag !== 'string' || !tag.startsWith('launcher-v')) continue
    const version = tag.slice('launcher-v'.length)
    if (!version || semver.valid(version) !== version) continue
    const file = 'DSH-Launcher-Setup-' + version + '-win-x64.exe'
    if (release.assets?.some(asset => asset.name === file)) versions.push(version)
  }
  return versions.sort(semver.rcompare)[0] || null
}

async function checkUpdate(fetch, current) {
  const res = await fetch('https://api.github.com/repos/' + repo + '/releases?per_page=100', {
    headers: { accept: 'application/vnd.github+json', 'user-agent': 'DSH-Launcher' },
    cache: 'no-store', signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw new Error('GitHub API ' + res.status)
  const latest = latestVersion(await res.json())
  return { latest, available: !!latest && semver.gt(latest, current) }
}

module.exports = { checkUpdate, latestVersion, projectUrl, releaseRoot }
