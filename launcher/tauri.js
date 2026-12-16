'use strict'

;(() => {
  const { core, event } = window.__TAURI__
  const methods = [
    'status', 'select', 'start', 'official', 'saveProxy', 'testProxy', 'plugins', 'local', 'catalog', 'install',
    'profile', 'releases', 'saveGeneral', 'saveDesktopSetting', 'updates', 'openUpdate', 'github',
    'showMigration', 'migrationScan', 'migrationApply', 'migrationRestore', 'environmentStatus',
    'environmentApply', 'environmentFolder', 'setupAction', 'setupCompatibility',
  ]
  const progress = new Set()
  const listening = event.listen('setup-progress', ({ payload }) => {
    for (const handler of progress) handler(payload)
  })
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
  window.launcher = Object.freeze(api)
})()
