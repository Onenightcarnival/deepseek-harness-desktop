'use strict'

;(() => {
  const { core, event } = window.__TAURI__
  const methods = [
    'status', 'select', 'start', 'official', 'saveProxy', 'testProxy', 'plugins', 'local', 'catalog', 'install',
    'profile', 'releases', 'saveGeneral', 'setSkinTheme', 'saveDesktopSetting', 'updates', 'downloadUpdate', 'updateAction', 'github',
    'showMigration', 'migrationScan', 'migrationApply', 'migrationRestore', 'environmentStatus',
    'environmentApply', 'environmentFolder', 'setupAction', 'setupCompatibility', 'installSource',
  ]
  const progress = new Set()
  const updates = new Set()
  const listening = Promise.all([
    event.listen('setup-progress', ({ payload }) => progress.forEach(handler => handler(payload))),
    event.listen('launcher-update', ({ payload }) => updates.forEach(handler => handler(payload))),
  ])
  const api = Object.fromEntries(methods.map(name => [name, async (...args) => {
    try {
      await listening
      const value = await core.invoke('launcher', { name, args })
      return { value }
    } catch (error) {
      return { error: String(error) }
    }
  }]))
  api.onSetupProgress = callback => progress.add(callback)
  api.onLauncherUpdate = callback => updates.add(callback)
  window.launcher = Object.freeze(api)
})()
