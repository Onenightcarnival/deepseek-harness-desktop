'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const yaml = require('yaml')
const { parse } = require('./migration-patch.js')
const { digest, fenced, read, write } = require('./migration-store.js')

const id = 'dsh-launcher-update-settings'
const name = '@onenightcarnival/dsh-launcher-update-settings'
const base = 'profiles/desktop/.launcher/update-settings/'
const feedName = 'resources/app-update.yml'

/** 只作用于常规设置中由 updates 分组生成的标题与控件。 */
function apply(ctx) {
  const sheet = document.createElement('style')
  sheet.textContent = 'section[aria-labelledby$="-updates"]:has(> h3[id$="-updates"]) { display:none!important; interactivity:inert }'
  document.head.appendChild(sheet)
  ctx.effect(() => () => sheet.remove())
}

const assets = {
  'package.json': JSON.stringify({
    name, version: '1.0.0', type: 'module', main: './index.js',
    exports: { '.': './index.js', './client': './client.js' },
    dsh: { client: { platform: 'web', inject: [] } },
  }, null, 2),
  'index.js': 'export function apply() {}\n',
  'client.js': 'window.__ModuleLoader__.load({id:' + JSON.stringify(name) + ',factory:()=>({apply:' + apply.toString() + '})})\n',
}

/** 使用文件 URL 挂载不含依赖的本地界面扩展，保留其他 insert 行。 */
function surface(home, enabled) {
  const file = fenced(home, 'profiles/desktop/cordis.patch.yml')
  const before = read(file)
  const { doc, rows } = parse(before?.toString('utf8'))
  const url = pathToFileURL(fenced(home, base + 'index.js')).href
  let found = false
  for (const [i, row] of rows.entries()) {
    if (row.id === id) throw new Error('updateConflict')
    if (!Array.isArray(row.insert)) continue
    for (const [k, entry] of row.insert.entries()) {
      if (entry?.id !== id) continue
      if (found || entry.name !== url) throw new Error('updateConflict')
      found = true
      if (enabled) {
        if (row.insert.length === 1) doc.contents.delete(i)
        else doc.deleteIn([i, 'insert', k])
      }
    }
  }
  if (!enabled) {
    for (const [asset, data] of Object.entries(assets)) {
      const target = fenced(home, base + asset)
      if (read(target)?.toString('utf8') !== data) write(target, data)
    }
    if (!found) {
      if (!rows.length) doc.contents.flow = false
      doc.contents.add(doc.createNode({ insert: [{ id, name: url }] }))
    }
  }
  if (found === !enabled) return () => {}
  const text = doc.toString({ lineWidth: 0 })
  parse(text)
  return () => {
    if (read(file)?.toString('utf8') !== before?.toString('utf8')) throw new Error('settingsChanged')
    write(file, text)
  }
}

/** 官方普通更新源按安装版本就地保留。缺少更新源时不创建自定义源。 */
function feed(client, enabled) {
  const dir = path.dirname(client.exe)
  const file = fenced(dir, feedName)
  const saved = fenced(dir, feedName + '.launcher-disabled-' + client.version)
  const source = enabled ? saved : file
  const dest = enabled ? file : saved
  if (enabled && fs.existsSync(file)) return () => {}
  const data = read(source)
  if (!data) return () => {}
  const config = yaml.parse(data.toString('utf8'), { maxAliasCount: 0 })
  if (config?.provider !== 'generic' || !/^https:\/\/download\.deepseek\.com\/dsh-desk\/feeds\/win-x64\/?$/.test(config.url)) {
    throw new Error('updateConflict')
  }
  if (fs.existsSync(dest) && digest(read(dest)) !== digest(data)) throw new Error('updateConflict')
  fs.renameSync(source, dest)
  return () => {
    if (!fs.existsSync(source) && digest(read(dest)) === digest(data)) fs.renameSync(dest, source)
  }
}

function configureUpdates(home, client, enabled) {
  try {
    const commit = surface(home, enabled)
    const rollback = feed(client, enabled)
    try { commit() } catch (error) { rollback(); throw error }
  } catch (error) {
    if (['updateConflict', 'settingsChanged'].includes(error.message)) throw error
    throw new Error('updatePolicyFailed')
  }
}

module.exports = { configureUpdates }
