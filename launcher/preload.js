'use strict'

const { contextBridge, ipcRenderer } = require('electron')

const methods = ['status', 'select', 'start', 'official', 'saveProxy', 'testProxy', 'plugins', 'local', 'catalog', 'install', 'profile', 'releases']
methods.push('saveGeneral', 'saveDesktopSetting', 'updates', 'openUpdate', 'github')
methods.push('showMigration', 'migrationScan', 'migrationApply', 'migrationRestore')
methods.push('environmentStatus', 'environmentApply', 'environmentFolder')
methods.push('setupAction', 'setupCompatibility')
const api = Object.fromEntries(methods.map(name => [name, (...args) => ipcRenderer.invoke('launcher:' + name, ...args)]))
api.onSetupProgress = callback => ipcRenderer.on('launcher:setupProgress', (_event, snapshot) => callback(snapshot))
contextBridge.exposeInMainWorld('launcher', api)
