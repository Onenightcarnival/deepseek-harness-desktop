'use strict'

/** 关闭托盘时，窗口始终保留可见的恢复入口。 */
function preferences(raw = {}) {
  const trayIcon = raw.trayIcon !== false
  return {
    openAtLogin: raw.openAtLogin === true,
    keepAwake: raw.keepAwake === true,
    skipWelcome: raw.skipWelcome !== false,
    experimentalAppearance: raw.experimentalAppearance === true,
    language: ['zh', 'en'].includes(raw.language) ? raw.language : 'system',
    theme: ['light', 'dark'].includes(raw.theme) ? raw.theme : 'system',
    trayIcon,
    startMinimized: trayIcon && raw.startMinimized === true,
    minimizeToTray: trayIcon && raw.minimizeToTray === true,
    closeToTray: trayIcon && raw.closeToTray === true,
  }
}

function chinese(language, locale) {
  return language === 'zh' || (language === 'system' && locale.toLowerCase().startsWith('zh'))
}

module.exports = { preferences, chinese }
