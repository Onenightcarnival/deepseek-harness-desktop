'use strict'

const { contextBridge, ipcRenderer } = require('electron')

const methods = ['status', 'select', 'start', 'official', 'saveProxy', 'testProxy', 'plugins', 'local', 'catalog', 'install', 'profile', 'releases']
methods.push('saveGeneral', 'saveDesktopSetting', 'updates', 'openUpdate', 'github')
methods.push('showMigration', 'migrationScan', 'migrationApply', 'migrationRestore')
methods.push('environmentStatus', 'environmentApply', 'environmentFolder')
const api = Object.fromEntries(methods.map(name => [name, (...args) => ipcRenderer.invoke('launcher:' + name, ...args)]))
contextBridge.exposeInMainWorld('launcher', api)
