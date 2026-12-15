'use strict'

const glyphs = {
  bundle: 'm12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5',
  module: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  file: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  rdb: 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0M4 6v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
  s3: 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 5l10 5',
  http: 'M3 8h17l-4-4m5 12H4l4 4',
  otel: 'M2 12h5l3-9 4 18 3-9h5',
  browser: 'M3 4h18v16H3zM3 9h18M6 6.5h.2m3 0h.2M8 13l2 2-2 2m5 0h3',
  'browser-workspace': 'M3 4h18v13H3zM12 17v4M8 21h8M3 8h18',
  subscriptions: 'M3 5h18v14H3zM3 10h18M7 15h3',
  'config-center': 'M4 6h6m4 0h6M4 12h2m4 0h10M4 18h10m4 0h2M10 4h4v4h-4zM6 10h4v4H6zM14 16h4v4h-4z',
  memory: 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3',
  gateway: 'M9 2h6v6H9zM2 16h6v6H2zM16 16h6v6h-6zM12 8v4m-7 4v-4h14v4',
  html: 'm7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  voice: 'M8 6a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3',
  livechat: 'M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4',
  evolve: 'M3 20Q3 5 21 3q-2 18-15 15M3 21l12-12',
}

/** 图标路径仅采自内置图形，未知条目按包类型显示。 */
window.catalogIcon = (entry) => {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  const path = document.createElementNS(ns, 'path')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', 'line')
  svg.setAttribute('aria-hidden', 'true')
  path.setAttribute('d', Object.hasOwn(glyphs, entry.id) ? glyphs[entry.id] : glyphs[entry.kind])
  svg.append(path)
  return svg
}
