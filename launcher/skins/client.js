'use strict'

/** 官方客户端主题与主会话插槽。 */
module.exports = function createSkin(require, name, css, scene, tokens) {
  const React = require('react')
  const el = React.createElement

  const preference = name + ':transparency:' + scene
  const defaults = { lookback: 30, strait: 20, frost: 24, graphite: 42, journal: 18 }
  const initial = defaults[scene]
  const labels = {
    zh: { title: '输入框透明度', reset: '恢复默认' },
    en: { title: 'Input transparency', reset: 'Reset' },
  }

  /** 仅输入卡片底色透出背景，文字和操作图标保持原色。 */
  function setTransparency(value) {
    document.documentElement.style.setProperty('--ws-input-opacity', (100 - value) + '%')
  }

  /** 本地偏好按场景隔离，受限存储下沿用本次选择。 */
  function readTransparency() {
    try {
      const value = localStorage.getItem(preference)
      if (value !== null && /^\d{1,2}$/.test(value) && Number(value) <= 60) return Number(value)
    } catch { /* 隐私模式使用当前会话的设置 */ }
    return initial
  }

  let current
  function Transparency({ t }) {
    const [value, setValue] = React.useState(current)
    function change(next) {
      current = next
      setValue(next)
      setTransparency(next)
      try { localStorage.setItem(preference, String(next)) } catch { /* 本次会话有效 */ }
    }
    return el('div', { className: 'ws-transparency' },
      el('label', null, t('title'),
        el('input', {
          type: 'range', min: 0, max: 60, step: 1, value, 'aria-valuetext': value + '%',
          onChange: event => change(event.target.valueAsNumber),
        })),
      el('output', null, value + '%'),
      el('button', { type: 'button', disabled: value === initial, onClick: () => change(initial) }, t('reset')))
  }

  /** 首页和对话共用跟随客户端色板的插画。 */
  function Frame({ hero, useTheme, children }) {
    const scheme = useTheme(snapshot => snapshot.active.colorScheme)
    const backdrop = el('div', {
      className: 'whalesong-lab', 'data-skin': scene, 'data-scene': scheme, 'aria-hidden': true,
    }, scene === 'strait' && el('div', { className: 'ws-shore' }),
    scene === 'journal' && hero && el('div', { className: 'ws-sticker' }))
    return el(React.Fragment, null, backdrop, children)
  }

  /** 插件卸载时释放主题、插槽与样式。 */
  function apply(ctx) {
    ctx.effect(() => ctx.theme.overrideTokens(name, tokens), 'Whalesong palette')
    ctx.effect(() => ctx.slots.inject('conversation.hero.frame', () => ctx.slots.register({
      name: 'conversation.hero.frame', id: 'whalesong-lab',
    }, Frame)), 'Whalesong conversation')
    ctx.effect(() => ctx.locale.register('whalesongSkin', labels), 'Whalesong labels')
    ctx.effect(() => ctx.slots.inject('settings.general.item', () => ctx.slots.register({
      name: 'settings.general.item', id: 'whalesong-transparency', order: 10.5, locale: 'whalesongSkin',
    }, Transparency)), 'Whalesong transparency')
    ctx.effect(() => {
      current = readTransparency()
      setTransparency(current)
      const style = document.createElement('style')
      style.textContent = css
      document.head.appendChild(style)
      return () => {
        style.remove()
        document.documentElement.style.removeProperty('--ws-input-opacity')
      }
    }, 'Whalesong styles')
  }

  return { inject: ['slots', 'theme', 'locale'], apply }
}
