'use strict'
/**
 * Featured plugins: the dsh-toolkit release catalog without Electron
 * dependencies. Resolves which GitHub Release of the toolkit matches the
 * bundled kernel, names its assets and verifies their checksums.
 *
 * Compatibility rule: every toolkit tag pins exactly one kernel version in
 * the repository root package.json (`dependencies["@deepseek-ai/dsh"]`); a
 * release is compatible when that pin equals the bundled kernel version.
 *
 * Catalog: every toolkit tag carries `featured.json` at the repository root,
 * listing its packages with their copy; `normalizeCatalog` validates it.
 */

/** GitHub repository ("owner/name") whose releases carry the toolkit packages. */
const FEATURED_REPO = 'Onenightcarnival/dsh-toolkit'
/** Profile whose plugins the configuration center manages. */
const FEATURED_PROFILE = 'web'
/** Catalog file at the root of every toolkit tag. */
const CATALOG_FILE = 'featured.json'

const ENTRY_ID = /^[a-z0-9][a-z0-9-]{0,63}$/
const ASSET_STEM = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
const NPM_NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/
const EXT_OF_KIND = { bundle: 'tgz', module: 'tgz', file: 'zip' }
const TEXT_LIMIT = 400

/** `{ zh, en }` copy; a missing language takes the other one. */
function localizedText(value) {
  if (!value || typeof value !== 'object') return null
  const zh = typeof value.zh === 'string' ? value.zh.trim().slice(0, TEXT_LIMIT) : ''
  const en = typeof value.en === 'string' ? value.en.trim().slice(0, TEXT_LIMIT) : ''
  if (!zh && !en) return null
  return { zh: zh || en, en: en || zh }
}

/**
 * Catalog entries of one toolkit tag. Each entry is `{ id, kind, name,
 * asset, ext, title, description }`: `kind` is `bundle` (all-in-one, at most
 * one), `module` (standalone plugin, exclusive with the bundle) or `file`
 * (downloaded only); `asset` is the release file stem (`<asset>-<version>.<ext>`);
 * `name` is the npm package name of `bundle` / `module` entries. Invalid,
 * duplicate and second-bundle entries are dropped.
 * @returns the entries, or null when `json` has no `packages` list.
 */
function normalizeCatalog(json) {
  if (!json || !Array.isArray(json.packages)) return null
  const entries = []
  const ids = new Set()
  let bundle = false
  for (const p of json.packages) {
    if (!p || typeof p !== 'object') continue
    const ext = EXT_OF_KIND[p.kind]
    if (!ext || p.ext !== ext || !ENTRY_ID.test(String(p.id)) || ids.has(p.id)) continue
    if (typeof p.asset !== 'string' || !ASSET_STEM.test(p.asset)) continue
    if (typeof p.name !== 'string' || p.name.length === 0 || p.name.length > 214) continue
    if (p.kind !== 'file' && !NPM_NAME.test(p.name)) continue
    if (p.kind === 'bundle' && bundle) continue
    const title = localizedText(p.title)
    if (!title) continue
    ids.add(p.id)
    if (p.kind === 'bundle') bundle = true
    entries.push({ id: p.id, kind: p.kind, name: p.name, asset: p.asset, ext, title, description: localizedText(p.description) || { zh: '', en: '' } })
  }
  return entries
}

const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/

/** `v1.2.3` → `1.2.3`; other tags return null. */
function releaseVersion(tag) {
  const version = String(tag || '').replace(/^v/, '')
  return EXACT_VERSION.test(version) ? version : null
}

/**
 * The kernel version a toolkit tag pins, read from its root package.json.
 * @returns the exact version, or null when absent or not an exact pin.
 */
function pinnedKernel(packageJson) {
  const spec = packageJson && packageJson.dependencies && packageJson.dependencies['@deepseek-ai/dsh']
  return typeof spec === 'string' && EXACT_VERSION.test(spec) ? spec : null
}

/** Release asset file name of a catalog entry at a toolkit version. */
function assetName(entry, version) {
  return `${entry.asset}-${version}.${entry.ext}`
}

/** `SHA256SUMS.txt` → { [fileName]: hexDigest }. */
function parseSha256Sums(text) {
  const sums = {}
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = /^([0-9a-f]{64})\s+\*?(\S.*)$/i.exec(line.trim())
    if (m) sums[m[2].trim()] = m[1].toLowerCase()
  }
  return sums
}

/**
 * Reduce a GitHub releases listing to the fields the catalog uses, newest
 * first; drafts and tags that are not versions are dropped.
 */
function normalizeReleases(list) {
  const releases = []
  for (const rel of Array.isArray(list) ? list : []) {
    if (!rel || rel.draft) continue
    const version = releaseVersion(rel.tag_name)
    if (!version) continue
    releases.push({
      tag: String(rel.tag_name),
      version,
      prerelease: Boolean(rel.prerelease),
      htmlUrl: typeof rel.html_url === 'string' ? rel.html_url : `https://github.com/${FEATURED_REPO}/releases/tag/${rel.tag_name}`,
      publishedAt: typeof rel.published_at === 'string' ? rel.published_at : null,
      assets: (Array.isArray(rel.assets) ? rel.assets : [])
        .filter(a => a && typeof a.name === 'string' && typeof a.browser_download_url === 'string')
        .map(a => ({ name: a.name, url: a.browser_download_url, size: Number(a.size) || 0 })),
    })
  }
  return releases.sort((a, b) => compareVersionsDesc(a.version, b.version))
}

function compareVersionsDesc(a, b) {
  const { compareVersions } = require('./runtime.js')
  return compareVersions(b, a)
}

/**
 * First release whose pinned kernel equals the bundled kernel version.
 * @param releases - normalized releases, newest first, each with `kernel` (exact version, null, or undefined when unresolved).
 */
function pickCompatibleRelease(releases, kernelVersion) {
  if (!kernelVersion) return null
  return releases.find(rel => rel.kernel === kernelVersion) || null
}

/**
 * Catalog rows for the UI: install state of every entry against the
 * compatible release and the installed package versions.
 * @param entries - normalized catalog entries.
 * @param installed - { [packageName]: version } read from the profile.
 */
function catalogRows(entries, compatible, installed) {
  const sums = compatible && compatible.sums ? compatible.sums : {}
  return entries.map((entry) => {
    const installedVersion = installed[entry.name] || null
    let asset = null
    if (compatible) {
      const name = assetName(entry, compatible.version)
      const found = compatible.assets.find(a => a.name === name)
      if (found) asset = { ...found, sha256: sums[name] || null }
    }
    let state
    if (entry.kind === 'file') state = asset ? 'download' : 'unavailable'
    else if (!asset) state = installedVersion ? 'installed' : 'unavailable'
    else if (!installedVersion) state = 'install'
    else if (installedVersion === compatible.version) state = 'installed'
    else state = 'update'
    return { ...entry, installedVersion, asset, state }
  })
}

/**
 * Packages that must be removed before `entry` is installed: the bundle
 * replaces installed modules; a module cannot join an installed bundle.
 * @param entries - normalized catalog entries.
 * @param installed - { [packageName]: version } read from the profile.
 * @returns { remove: string[] } or { blocked: 'bundle-installed' }.
 */
function installPlan(entry, entries, installed) {
  if (entry.kind === 'bundle') {
    const remove = entries.filter(e => e.kind === 'module' && installed[e.name]).map(e => e.name)
    return { remove }
  }
  if (entry.kind === 'module') {
    const bundle = entries.find(e => e.kind === 'bundle')
    if (bundle && installed[bundle.name]) return { blocked: 'bundle-installed' }
    return { remove: [] }
  }
  return { remove: [] }
}

module.exports = {
  FEATURED_REPO, FEATURED_PROFILE, CATALOG_FILE,
  releaseVersion, pinnedKernel, normalizeCatalog, assetName, parseSha256Sums, normalizeReleases,
  pickCompatibleRelease, catalogRows, installPlan,
}
