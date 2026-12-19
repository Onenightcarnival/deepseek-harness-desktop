'use strict'

/** 官方客户端主题与空白会话插槽。 */
module.exports = function createSkin(require, name, css, scene) {
  const React = require('react')
  const el = React.createElement
  const text = ['#172f4f', '#edf3ff']
  const secondary = ['#395477', '#c3d1e7']
  const muted = ['#506582', '#b7c8e1']
  const accent = ['#225da7', '#98c6ff']
  const inverse = ['#ffffff', '#122138']
  const panel = ['#ffffff', '#222e43']
  const card = ['#f8faff', '#1b2639']
  const control = ['#eaf1fb', '#2d3d57']
  const hover = ['#dce9fb', '#3a5070']
  const selected = ['#dceaff', '#304e76']
  const menu = ['#f9fbfff5', '#202c40f7']
  const tooltip = ['#243550', '#354965']
  const palette = {
    'alias-bg-base': ['#f7fbff', '#141d2e'],
    'alias-bg-layer-1': card,
    'alias-bg-layer-2': panel,
    'alias-bg-layer-3': control,
    'alias-bg-module-platform': control,
    'alias-bg-multi-select': card,
    'alias-bg-overlay': ['#dfe7f4', '#475b78'],
    'alias-bg-mask-drop': ['#f6faffcc', '#19263bcd'],
    'alias-bg-document-preview': ['#edf3fb', '#182234'],
    'alias-card-fill': card,
    'alias-card-fill-hover': control,
    'alias-settings-card-fill': card,
    'alias-settings-card-stroke': ['#d6e0ef', '#354762'],
    'alias-border-l1': ['#35699c1a', '#accbf41f'],
    'alias-border-l2': ['#4775a535', '#a7c5ef38'],
    'alias-border-l2-darkmode-thin': ['#4775a535', '#a7c5ef24'],
    'alias-border-l3': ['#406b943d', '#9bbde84f'],
    'alias-border-l4': ['#406b9452', '#9bbde866'],
    'alias-border-selected': ['#6084b7', '#8caedc'],
    'alias-appearance-selected-border': ['#507eb8', '#96c3ff'],
    'alias-appearance-selected-fill': selected,

    'alias-label-primary': text,
    'alias-label-primary-bluish': text,
    'alias-label-primary-dimmed': secondary,
    'alias-label-primary-foreground': inverse,
    'alias-label-primary-inverted': inverse,
    'alias-label-secondary': secondary,
    'alias-label-tertiary': muted,
    'alias-label-caption': ['#536985', '#b0c3de'],
    'alias-label-dimmed': ['#c6d3e5', '#465978'],
    'alias-label-document-preview': secondary,
    'alias-brand-primary': accent,
    'alias-brand-primary-invert': accent,
    'alias-brand-text': ['#193d67', '#d4eaff'],
    'alias-state-business-primary': accent,
    'alias-state-business-tertiary': selected,
    'alias-state-idle-primary': ['#7389a7', '#768dae'],
    'alias-link': accent,

    'alias-interactive-bg-hover': ['#336bc41c', '#9cc5ff26'],
    'alias-interactive-bg-hover-accent': ['#336bc433', '#9cc5ff40'],
    'alias-interactive-bg-hover-solid': hover,
    'alias-interactive-bg-active': ['#336bc42b', '#92bfff38'],
    'alias-button-primary-fill': accent,
    'alias-button-primary-hover': ['#194d90', '#bcdaff'],
    'alias-button-primary-dimmed': ['#d2dfef', '#405471'],
    'alias-button-info-fill': accent,
    'alias-button-info-hover': ['#194d90', '#bcdaff'],
    'alias-button-contrast-fill': ['#415d82', '#d3e5ff'],
    'alias-button-elevated-fill': panel,
    'alias-button-floating-fill': panel,
    'alias-button-floating-hover': hover,
    'alias-button-ghost-active-border': ['#7096c6', '#7295c6'],
    'alias-button-ghost-active-fill': selected,
    'alias-button-ghost-active-hover': ['#c6dcfc', '#3d5f8b'],
    'alias-button-tool-bar-fill': ['#243957aa', '#304562dc'],
    'alias-button-tool-bar-fill-invisible': ['#1b2c475e', '#14223b80'],
    'alias-button-tool-bar-hover': ['#223b5dcd', '#455e80ee'],
    'alias-switch-thumb': ['#ffffff', '#b5cbea'],

    'menu-surface-fill': menu,
    'specific-menu': menu,
    'alias-menu-group-header-fill': ['#eff5fefd', '#26354dfc'],
    'alias-menu-icon': secondary,
    'alias-hovercard-bg': ['#233551', '#263851'],
    'alias-hovercard-label-primary': ['#ffffff', '#f3f7ff'],
    'alias-hovercard-label-secondary': ['#dae7fc', '#dce8ff'],
    'alias-hovercard-label-tertiary': ['#b5cbe8', '#b9cce6'],
    'alias-toast-bg': tooltip,
    'alias-toast-action': ['#b4d8ff', '#cce6ff'],
    'alias-tooltip-bg': tooltip,
    'alias-tooltip-key-bg': ['#435872', '#516787'],
    'alias-scrollbar-bg-l1': ['#d9e3f2', '#354661'],
    'alias-scrollbar-bg-l2': ['#c2d2e7', '#4a5f7d'],
    'alias-scrollbar-hover-l1': ['#adc3df', '#506a8d'],
    'alias-scrollbar-hover-l2': ['#94afd2', '#6682aa'],

    'specific-sidebar-fill': ['#edf2fb', '#192339'],
    'specific-sidebar-nav-item-active': selected,
    'specific-sidebar-nav-item-active-accent': control,
    'specific-selector': control,
    'specific-tip': control,
    'specific-input-major': panel,
    'specific-login-input': card,
    'specific-bubble': ['#e4efff', '#293e5d'],
    'specific-bubble-highlight': selected,
    'alias-markdown-citation': control,
    'alias-markdown-code-block': ['#f1f5fc', '#152035'],
    'alias-markdown-code-block-banner': ['#e9f0fb', '#263650'],
    'alias-markdown-code-segment-selected': panel,
    'alias-markdown-code-segment-unselected': card,
    'alias-markdown-inline-code': control,
    'alias-markdown-placeholder': card,
    'alias-markdown-tag': control,
    'alias-illustration-background': panel,
    'alias-illustration-backing': control,
    'alias-illustration-detail': muted,
    'alias-illustration-inset': control,
    'alias-illustration-shadow': ['#c6d5e9', '#4b607e'],
    'alias-illustration-surface': ['#dce7f8', '#506584'],
  }
  const tokens = Object.fromEntries(Object.entries(palette).map(([key, [light, dark]]) => ['--dsw-' + key, { light, dark }]))

  /** 首页和对话共用跟随客户端色板的插画。 */
  function Frame({ useTheme, children }) {
    const scheme = useTheme(snapshot => snapshot.active.colorScheme)
    const backdrop = el('div', {
      className: 'whalesong-lab', 'data-skin': scene, 'data-scene': scheme, 'aria-hidden': true,
    }, scene === 'strait' && el('div', { className: 'ws-shore' }))
    return el(React.Fragment, null, backdrop, children)
  }

  /** 插件卸载时释放主题、插槽与样式。 */
  function apply(ctx) {
    ctx.effect(() => ctx.theme.overrideTokens(name, tokens), 'Whalesong palette')
    ctx.effect(() => ctx.slots.inject('conversation.hero.frame', () => ctx.slots.register({
      name: 'conversation.hero.frame', id: 'whalesong-lab',
    }, Frame)), 'Whalesong conversation')
    ctx.effect(() => {
      const style = document.createElement('style')
      style.textContent = css
      document.head.appendChild(style)
      return () => style.remove()
    }, 'Whalesong styles')
  }

  return { inject: ['slots', 'theme'], apply }
}
