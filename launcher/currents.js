'use strict'

window.currents = (() => {
  const stage = document.querySelector('.currents')
  const tide = document.querySelector('.tide canvas')
  const rail = tide.getContext('2d')
  const { paint, cursor } = window.createWhalesong(stage.getContext('2d'))
  const { sin, cos } = Math
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const contrast = matchMedia('(forced-colors: active)')
  const root = document.documentElement
  let paused = reduce.matches
  let visible = true
  let clock = 0,
    last = 0,
    splash = -10,
    request = 0
  let wave
  let scene
  let illustrated = false
  function flow(t) {
    const w = tide.width,
      h = tide.height
    rail.clearRect(0, 0, w, h)
    if (!w || !h) return
    const m = Math.min(w * 0.23, h * 0.29)
    for (let j = 0; j < 13; j++) {
      rail.globalAlpha = 0.38 + 0.48 * (1 - j / 13)
      for (let i = 0; i <= 64; i++) {
        const u = i / 64,
          f = j / 12
        const y = h * 0.54 + m * (sin(u * 6.8 - 1.6 + f * 2.7 + t * 0.75) * 0.66 + cos(u * 3 + f * 4 - t * 0.46) * 0.32)
        const r = w * (0.004 + 0.003 * sin(u * 6 + f * 1.8 + t))
        rail.fillRect(u * w, y, r, r)
      }
    }
  }

  function draw() {
    if (contrast.matches || document.hidden) return
    if (illustrated) {
      scene.paint(clock, clock - splash, visible || document.getElementById('viewer').open, root.dataset.theme === 'dark')
      return
    }
    if (visible && stage.width && stage.height) paint(clock, clock - splash, root.dataset.theme === 'dark')
    flow(clock)
  }

  function tick(now) {
    if (now - last >= 32) {
      if (last) clock += Math.min(0.066, (now - last) / 1000)
      last = now
      draw()
    }
    request = requestAnimationFrame(tick)
  }

  /** 隐藏窗口和高对比度模式停帧。侧栏独立于首页滚动。 */
  function sync() {
    cancelAnimationFrame(request)
    last = 0
    draw()
    if (!paused && !contrast.matches && !document.hidden && (visible || tide.height)) {
      request = requestAnimationFrame(tick)
    }
  }

  function pause(value) {
    paused = value
    root.classList.toggle('paused', value)
    if (paused) {
      splash = -10
      wave?.cancel()
      cursor.x = -1000
    }
    sync()
  }

  function burst() {
    if (!paused && visible && !contrast.matches) splash = clock
  }

  /** 原画资源在首次开启后加载。两种外观共享时钟、暂停状态和窗口可见性。 */
  function theme(next, enabled) {
    const previous = root.dataset.theme
    if (next === previous && enabled === illustrated) return
    root.dataset.theme = next
    wave?.cancel()
    if (enabled !== illustrated) {
      if (enabled && !scene) scene = window.createAzure(hero, rail, () => clock)
      illustrated = enabled
      document.getElementById('azureStyle').media = enabled ? 'all' : 'not all'
      if (scene) scene.element.hidden = !enabled
      splash = -10
      cursor.x = -1000
      sync()
      return
    }
    draw()
    if (illustrated || !previous || paused || contrast.matches || !visible || document.hidden) return
    burst()
    const rect = stage.getBoundingClientRect()
    const x = rect.right - rect.height * 0.267
    const y = rect.top + rect.height * 0.33
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    const circle = radius => 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'
    wave = document
      .querySelector('.inversion')
      .animate([{ clipPath: circle(r) }, { clipPath: circle(0) }], {
        duration: 720,
        easing: 'cubic-bezier(.57,.04,.2,1)',
      })
  }

  const hero = stage.closest('.hero')
  hero.addEventListener('pointermove', (event) => {
    if (paused || illustrated) return
    const box = stage.getBoundingClientRect()
    if (!box.height) return
    cursor.x = 800 + ((event.clientX - box.right) * 560) / box.height
    cursor.y = ((event.clientY - box.top) * 560) / box.height
  })
  hero.addEventListener('pointerleave', () => {
    cursor.x = -1000
  })
  const resize = new ResizeObserver((entries) => {
    const ratio = Math.min(2, devicePixelRatio)
    for (const { target, contentRect } of entries) {
      target.width = Math.round(contentRect.width * ratio)
      target.height = Math.round(contentRect.height * ratio)
    }
    sync()
  })
  resize.observe(stage)
  resize.observe(tide)
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (!visible) {
      splash = -10
      cursor.x = -1000
    }
    sync()
  }).observe(hero)
  document.addEventListener('visibilitychange', sync)
  contrast.addEventListener('change', sync)
  reduce.addEventListener('change', () => {
    pause(reduce.matches)
    document.dispatchEvent(new Event('motionchange'))
  })
  root.classList.toggle('paused', paused)
  return {
    get paused() {
      return paused
    },
    pause,
    theme,
    burst,
  }
})()
