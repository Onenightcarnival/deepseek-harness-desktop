'use strict'

const { parse } = require('./migration-patch.js')
const { digest, fenced, read, write } = require('./migration-store.js')

const account = 'ui-settings-account'
const notices = 'ui-account-notifications'
const log = 'session-log-deepseek'
const managedNotice = ' DSH Launcher: account menu'
const settings = ['accountMenu', 'sessionLog']

/** 每个选项只编辑匹配的顶层覆盖项。用户主目录的更高优先级配置只读。 */
function inspect(home) {
  const file = fenced(home, 'profiles/desktop/cordis.patch.yml')
  const text = read(file)?.toString('utf8') ?? ''
  const global = read(fenced(home, 'cordis.patch.yml'))?.toString('utf8') ?? ''
  const { doc, rows } = parse(text)
  if (!rows.length) doc.contents.flow = false
  const shared = parse(global).rows
  const revision = digest(JSON.stringify([home, text, global]))
  const entries = new Map()
  for (const id of [account, notices, log]) {
    const matches = rows.flatMap((row, index) => row.id === id ? [index] : [])
    const index = matches[0]
    const row = rows[index] || {}
    const disabled = row.disabled
    const enabled = row.config?.enabled
    const locked = matches.length > 1 || shared.some(item => item.id === id) ||
      (disabled !== undefined && typeof disabled !== 'boolean') || doc.getIn([index, 'disabled'], true)?.tag ||
      (id === log && ((enabled !== undefined && typeof enabled !== 'boolean') || doc.getIn([index, 'config', 'enabled'], true)?.tag))
    entries.set(id, { index, disabled, enabled, locked: !!locked })
  }
  const menu = entries.get(account)
  const notifications = entries.get(notices)
  const upload = entries.get(log)
  const menuLocked = menu.locked || notifications.locked
  const needsMenu = !menuLocked && (menu.disabled === undefined || (menu.disabled && !notifications.disabled))
  const needsLog = !upload.locked && !upload.disabled && upload.enabled === undefined
  const view = {
    revision,
    accountMenu: menuLocked ? null : menu.disabled === false,
    sessionLog: upload.locked ? null : !upload.disabled && upload.enabled === true,
    logDisabled: upload.disabled === true,
    pendingDefaults: needsMenu || needsLog,
  }

  function entry(id) {
    const index = entries.get(id).index
    if (index !== undefined) return doc.contents.items[index]
    const node = doc.createNode({ id })
    doc.contents.add(node)
    return node
  }

  /** 仅恢复由启动器停用的账号通知。 */
  function menuVisible(visible) {
    entry(account).set('disabled', !visible)
    if (!visible && !notifications.disabled) {
      const node = entry(notices)
      node.set('disabled', doc.createNode(true))
      node.get('disabled', true).comment = managedNotice
    } else if (visible && notifications.index !== undefined) {
      const node = entry(notices)
      if (node.get('disabled', true)?.comment === managedNotice) {
        node.delete('disabled')
        if (node.items.length === 1) doc.contents.delete(notifications.index)
      }
    }
  }

  function uploadEnabled(enabled) {
    const node = entry(log)
    if (!node.has('config')) node.set('config', doc.createNode({}))
    node.setIn(['config', 'enabled'], enabled)
  }

  function commit() {
    const result = doc.toString({ lineWidth: 0 })
    parse(result)
    if (inspect(home).view.revision !== revision) throw new Error('settingsChanged')
    write(file, result)
  }

  /** 只补齐缺省值，保留用户明确选择和更高优先级的覆盖。 */
  function applyDefaults() {
    if (!view.pendingDefaults) return
    if (needsMenu) menuVisible(false)
    if (needsLog) uploadEnabled(false)
    commit()
  }

  function change(key, enabled, expected) {
    if (revision !== expected) throw new Error('settingsChanged')
    if (!settings.includes(key) || typeof enabled !== 'boolean' || view[key] === null ||
      (key === 'sessionLog' && view.logDisabled)) throw new Error('settingsLocked')
    if (view[key] === enabled && !(key === 'accountMenu' ? needsMenu : needsLog)) return
    if (key === 'accountMenu') menuVisible(enabled)
    else uploadEnabled(enabled)
    commit()
  }
  return { view, change, applyDefaults }
}

function desktopSettings(home) {
  try { return inspect(home).view } catch { return { accountMenu: null, sessionLog: null } }
}

function setDesktopSetting(home, key, enabled, expected) {
  try { inspect(home).change(key, enabled, expected) } catch (err) {
    if (err.message === 'settingsChanged') throw err
    throw new Error('settingsLocked')
  }
}

function applyDesktopDefaults(home) {
  try { inspect(home).applyDefaults() } catch (err) {
    if (err.message === 'settingsChanged') throw err
    throw new Error('defaultsFailed')
  }
}

module.exports = { desktopSettings, setDesktopSetting, applyDesktopDefaults }
