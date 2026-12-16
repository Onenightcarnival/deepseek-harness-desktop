'use strict'

;(() => {
  const canvas = document.querySelector('.currents')
  const tide = document.querySelector('.tide canvas')
  const whale = document.querySelector('.whale')
  const hero = canvas.parentElement
  const ctx = canvas.getContext('2d')
  const rail = tide.getContext('2d')
  if (!ctx || !rail) return
  const dark = matchMedia('(prefers-color-scheme: dark)')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const contrast = matchMedia('(forced-colors: active)')
  const pointer = { x: -200, y: -200 }
  const { sin, cos, PI } = Math
  const tau = 2 * PI
  let visible = false
  let frame
  let last = 0
  let time = 0

  function fit(surface) {
    const ratio = Math.min(devicePixelRatio, 2)
    const el = surface.canvas
    el.width = Math.round(el.clientWidth * ratio)
    el.height = Math.round(el.clientHeight * ratio)
    surface.setTransform(ratio, 0, 0, ratio, 0, 0)
  }

  /** 侧栏静态波面。 */
  function drawTide() {
    fit(rail)
    const { clientWidth: w, clientHeight: h } = tide
    if (!w || h < 30) return
    const gradient = rail.createLinearGradient(0, 0, w, 0)
    gradient.addColorStop(0, dark.matches ? '#2876ff' : '#7087ff')
    gradient.addColorStop(.54, dark.matches ? '#4cddff' : '#007fef')
    gradient.addColorStop(1, dark.matches ? '#736aff' : '#9566ff')
    rail.fillStyle = rail.strokeStyle = gradient
    rail.lineWidth = .65
    for (let i = 0; i < 36; i++) {
      const z = i / 35
      rail.beginPath()
      for (let x = 0; x <= w; x += 3) {
        const u = x / w
        const y = h * (.48 + .19 * sin(5 * u + z * 2.5 - 2.6) + .32 * (z - .5) + .09 * cos(8 * u - z * 2))
        rail.lineTo(x, y)
        rail.globalAlpha = .35 + .25 * sin(z * 9 + u * 7)
        if (i % 2 === 0) rail.fillRect(x, y, .95, .95)
      }
      rail.globalAlpha = i % 9 === 0 ? .46 : .1
      rail.stroke()
    }
  }

  const points = Array.from({ length: 720 }, (_, i) => ({
    offset: Math.random(), speed: .022 + Math.random() * .05,
    depth: Math.random(), radius: i % 23 ? .4 + Math.random() * .65 : 1.5,
    phase: Math.random() * tau,
  }))

  /** 三层粒子分别沿波面、鲸身和上方星轨流动。 */
  function draw() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    ctx.clearRect(0, 0, w, h)
    const night = dark.matches
    const colors = night ? ['#53caff', '#8c99ff', '#c8faff'] : ['#0b79fc', '#7060f8', '#ffffff']
    const running = document.getElementById('state').dataset.state === 'running'
    const width = whale.clientWidth
    const height = whale.clientHeight
    const top = (h - height) / 2
    for (const [i, point] of points.entries()) {
      const { depth, phase, radius } = point
      const u = (point.offset + time * point.speed) % 1
      const wave = i < 410
      let x = w * u
      let y
      if (wave) {
        y = h * (.934 + .045 * sin(11 * u + depth * 1.6 + time * .44) + .085 * (depth - .5) + .006 * cos(phase + time))
      } else if (i < 575) {
        x = w - width * (.84 - .74 * u)
        y = top + height * (.34 + .24 * sin(3.4 * u) - .08 * u + .13 * (depth - .5) + .02 * sin(time + 8 * u))
      } else {
        x = w * (.46 + .54 * u)
        y = h * (.34 * depth - .16 * sin(u * 3) + .04 * cos(time * .6 + phase))
      }
      const dx = x - pointer.x
      const dy = y - pointer.y
      const force = Math.max(0, 1 - (dx * dx + dy * dy) / 8800)
      x += (dx - dy) * force * .32
      y += (dy + dx) * force * .32
      const light = .55 + .38 * sin(time * 1.6 + phase)
      ctx.globalAlpha = Math.min(1, light * Math.min(1, u * 9, (1 - u) * 12) * (night ? .92 : .68) + force * .45)
      ctx.fillStyle = colors[i % 3]
      const size = radius * (1 + force)
      if (radius > 1.4) {
        ctx.fillRect(x - size * 2, y, size * 4, .7)
        ctx.fillRect(x, y - size * 2, .7, size * 4)
      }
      ctx.beginPath()
      ctx.ellipse(x, y, size * (running && wave ? 1.6 : 1), size, 0, 0, tau)
      ctx.fill()
    }
  }

  function tick(now) {
    if (now - last >= 32) {
      time += Math.min(now - last, 66) / 1000
      last = now
      draw()
    }
    frame = requestAnimationFrame(tick)
  }

  function sync() {
    cancelAnimationFrame(frame)
    pointer.x = pointer.y = -200
    if (!visible || document.hidden || contrast.matches) return
    fit(ctx)
    draw()
    if (!reduce.matches) frame = requestAnimationFrame(tick)
  }

  hero.addEventListener('pointermove', (event) => {
    if (reduce.matches) return
    const rect = canvas.getBoundingClientRect()
    pointer.x = event.clientX - rect.left
    pointer.y = event.clientY - rect.top
  })
  hero.addEventListener('pointerleave', () => { pointer.x = pointer.y = -200 })
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    sync()
  }).observe(canvas)
  new ResizeObserver(sync).observe(canvas)
  new ResizeObserver(drawTide).observe(tide)
  document.addEventListener('visibilitychange', sync)
  dark.addEventListener('change', drawTide)
  for (const media of [dark, contrast, reduce]) media.addEventListener('change', sync)
})()
