'use strict'

const { app, net } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const featured = require('../featured.js')

function request(url, options) {
  return net.fetch(url, { ...options, signal: AbortSignal.timeout(30000) })
}

const FEATURED_CACHE_TTL_MS = 60 * 60 * 1000
const GITHUB_HEADERS = { accept: 'application/vnd.github+json', 'user-agent': 'dsh-desktop' }
function featuredCachePath() { return path.join(app.getPath('userData'), 'featured-cache.json') }
/** Cache: releases listing with ETag; pinned kernel, catalog and checksums per tag. */
function readFeaturedCache() {
  const empty = { releases: [], kernels: {}, catalogs: {}, sums: {} }
  try {
    return { ...empty, ...JSON.parse(fs.readFileSync(featuredCachePath(), 'utf8')) }
  } catch { return empty }
}
function writeFeaturedCache(cache) {
  try { fs.writeFileSync(featuredCachePath(), JSON.stringify(cache)) } catch { /* Cache only. */ }
}

/**
 * GitHub releases of FEATURED_REPO. The listing is reused for an hour and
 * revalidated with its ETag; a failed request keeps the cached listing and
 * reports the error.
 */
async function fetchFeaturedReleases(force) {
  const cache = readFeaturedCache()
  const fresh = cache.fetchedAt && Date.now() - cache.fetchedAt < FEATURED_CACHE_TTL_MS
  if (fresh && !force && cache.releases.length > 0) return { cache, fromCache: true }
  const headers = { ...GITHUB_HEADERS }
  if (cache.etag && cache.releases.length > 0) headers['if-none-match'] = cache.etag
  let res
  try {
    res = await request(`https://api.github.com/repos/${featured.FEATURED_REPO}/releases?per_page=30`, { headers })
  } catch (err) {
    return { cache, fromCache: true, error: String((err && err.message) || err) }
  }
  if (res.status === 304) {
    cache.fetchedAt = Date.now()
    writeFeaturedCache(cache)
    return { cache, fromCache: true }
  }
  if (!res.ok) return { cache, fromCache: true, error: `GitHub API ${res.status}` }
  cache.releases = featured.normalizeReleases(await res.json())
  cache.etag = res.headers.get('etag') || null
  cache.fetchedAt = Date.now()
  writeFeaturedCache(cache)
  return { cache, fromCache: false }
}

/** Kernel version a toolkit tag pins (root package.json). Tags are immutable, so the answer is cached for good. */
async function resolveFeaturedKernel(cache, tag) {
  if (Object.prototype.hasOwnProperty.call(cache.kernels, tag)) return cache.kernels[tag]
  const url = `https://raw.githubusercontent.com/${featured.FEATURED_REPO}/${encodeURIComponent(tag)}/package.json`
  const res = await request(url, { headers: { 'user-agent': 'dsh-desktop' } })
  if (!res.ok) throw new Error(`GitHub raw ${res.status}`)
  const kernel = featured.pinnedKernel(await res.json())
  cache.kernels[tag] = kernel
  writeFeaturedCache(cache)
  return kernel
}

/**
 * Catalog entries of a toolkit tag (`featured.json`); null when the tag has
 * none. Tags are immutable, so the answer is cached for good.
 */
async function resolveFeaturedCatalog(cache, tag) {
  if (Object.prototype.hasOwnProperty.call(cache.catalogs, tag)) return cache.catalogs[tag]
  const url = `https://raw.githubusercontent.com/${featured.FEATURED_REPO}/${encodeURIComponent(tag)}/${featured.CATALOG_FILE}`
  const res = await request(url, { headers: { 'user-agent': 'dsh-desktop' } })
  if (!res.ok && res.status !== 404) throw new Error(`GitHub raw ${res.status}`)
  const entries = res.ok ? featured.normalizeCatalog(await res.json()) : null
  cache.catalogs[tag] = entries
  writeFeaturedCache(cache)
  return entries
}

/** `SHA256SUMS.txt` of a release as { fileName: digest }; empty when the release has none. */
async function fetchFeaturedSums(cache, release) {
  if (cache.sums[release.tag]) return cache.sums[release.tag]
  const asset = release.assets.find(a => a.name === 'SHA256SUMS.txt')
  if (!asset) return {}
  const res = await request(asset.url, { headers: { 'user-agent': 'dsh-desktop' } })
  if (!res.ok) throw new Error(`SHA256SUMS.txt ${res.status}`)
  const sums = featured.parseSha256Sums(await res.text())
  cache.sums[release.tag] = sums
  writeFeaturedCache(cache)
  return sums
}

/**
 * The catalog shown by the configuration center: Desktop version, newest
 * release, the release pinned to this kernel and every package's state.
 * Kernels are resolved newest-first and stop at the first match. Entries
 * come from the compatible release's tag, or the newest release's when none
 * matches; `catalogMissing` names a tag without `featured.json`.
 */
async function featuredCatalog(kernel, profile, force) {
  const { cache, fromCache, error } = await fetchFeaturedReleases(force)
  const releases = cache.releases.map(rel => ({ ...rel, kernel: cache.kernels[rel.tag] }))
  let compatible = null
  let resolveError = null
  for (const rel of releases) {
    try {
      rel.kernel = await resolveFeaturedKernel(cache, rel.tag)
    } catch (err) {
      resolveError = String((err && err.message) || err)
      break
    }
    if (!kernel) break
    if (rel.kernel === kernel) { compatible = rel; break }
  }
  if (compatible) {
    try { compatible.sums = await fetchFeaturedSums(cache, compatible) } catch (err) {
      compatible.sums = {}
      resolveError = err.message
    }
  }
  const latest = releases[0] || null
  const source = compatible || latest
  let entries = null
  let catalogError = null
  if (source) {
    try { entries = await resolveFeaturedCatalog(cache, source.tag) } catch (err) { catalogError = String((err && err.message) || err) }
  }
  const installed = Object.fromEntries(profile.plugins.map(p => [p.name, p.version || '?']))
  return {
    kernel,
    fromCache,
    fetchedAt: cache.fetchedAt || null,
    error: error || resolveError || catalogError || null,
    latest: latest ? { version: latest.version, kernel: latest.kernel ?? null, htmlUrl: latest.htmlUrl } : null,
    compatible: compatible
      ? { version: compatible.version, tag: compatible.tag, htmlUrl: compatible.htmlUrl, publishedAt: compatible.publishedAt }
      : null,
    catalogMissing: source && !catalogError && entries === null ? source.version : null,
    packages: entries ? featured.catalogRows(entries, compatible, installed) : [],
    releasesUrl: `https://github.com/${featured.FEATURED_REPO}/releases`,
  }
}

/**
 * Download a release asset to `dest` through Chromium networking (proxy
 * settings apply), report progress and verify the SHA-256. A
 * partial file is written next to `dest` and removed on failure.
 */
async function downloadFeaturedAsset(asset, dest, onProgress) {
  const res = await request(asset.url, { headers: { 'user-agent': 'dsh-desktop' } })
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)
  const total = Number(res.headers.get('content-length')) || asset.size || 0
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  const partial = `${dest}.${crypto.randomUUID()}.part`
  const hash = crypto.createHash('sha256')
  const out = fs.createWriteStream(partial)
  const failed = new Promise((_, reject) => out.once('error', reject))
  let received = 0
  try {
    const reader = res.body.getReader()
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), failed])
      if (done) break
      hash.update(value)
      received += value.length
      if (!out.write(value)) await Promise.race([new Promise(resolve => out.once('drain', resolve)), failed])
      onProgress(received, total)
    }
    await Promise.race([new Promise(resolve => out.end(resolve)), failed])
  } catch (err) {
    out.destroy()
    fs.rmSync(partial, { force: true })
    throw err
  }
  const digest = hash.digest('hex')
  if (digest !== asset.sha256) {
    fs.rmSync(partial, { force: true })
    throw new Error('checksum')
  }
  fs.renameSync(partial, dest)
  return digest
}

module.exports = { featuredCatalog, downloadFeaturedAsset }
