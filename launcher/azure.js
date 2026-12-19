'use strict'

/** 实验性原画场景。首页横幅和全屏立绘共用同一组图层。 */
window.createAzure = (hero, rail, clock) => {
  const { sin, cos, PI, max, min } = Math
  const element = document.getElementById('azureScene').content.firstElementChild.cloneNode(true)
  const layer = id => element.querySelector('#' + id)
  const sea = layer('sea').getContext('2d')
  const dust = layer('dust').getContext('2d')
  const whale = layer('whale')
  const circle = layer('clockRing')
  const dial = layer('dial')
  const fish = layer('petSwim')
  const tail = layer('petTail')
  const birds = layer('birds')
  const rays = layer('rays')
  let jump = -10
  whale.onclick = () => { jump = clock() }
  hero.prepend(element)

  function svg(parent, tag, props) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [key, value] of Object.entries(props)) node.setAttribute(key, value)
    parent.append(node)
    return node
  }
  function rotate(node, angle, x = 0, y = 0, dx = 0, dy = 0) {
    node.setAttribute('transform', `translate(${dx} ${dy}) rotate(${angle} ${x} ${y})`)
  }
  for (let i = 0; i < 144; i++) {
    const r = i % 12 === 0 ? 230 : i % 3 === 0 ? 235 : 238
    svg(circle, 'path', {
      d: 'M0 -241V-' + r, transform: 'rotate(' + i * 2.5 + ')',
      'stroke-width': i % 12 === 0 ? 1.7 : 0.9, opacity: i % 3 === 0 ? 0.9 : 0.47,
    })
  }
  for (let i = 0; i < 12; i++) {
    const frame = svg(dial, 'g', { transform: `rotate(${i * 30 + 16}) translate(0 -264)` })
    svg(frame, 'path', { d: 'M0 -10L5 0L0 10L-5 0Z', opacity: 0.9 })
    svg(frame, 'path', { d: 'M-21 0H-9L0 -15L9 0H21M0 13V19', 'stroke-width': 0.8, opacity: 0.72 })
    svg(frame, 'use', { href: '#star', transform: 'scale(4)', fill: '#fffada' })
  }
  for (const angle of [-62, 38, 105, 143]) {
    const frame = svg(dial, 'g', { transform: `rotate(${angle}) translate(0 -287)` })
    svg(frame, 'circle', { r: 8, opacity: 0.52 })
    svg(frame, 'use', { href: '#star', transform: 'scale(16)', fill: 'white', stroke: 'none' })
  }

  const random = Math.random
  const ripples = Array.from({ length: 320 }, () => ({
    x: random() * 1440, y: 597 + 305 * random() ** 2, phase: random() * 7, r: random(), speed: 1 + random() * 2,
  }))
  const motes = Array.from({ length: 99 }, () => ({
    x: random() * 1440, y: random() * 900, phase: random() * 7, speed: 1 + random() * 1.9, r: random() ** 2, type: random(),
  }))
  const glints = [
    [601, 326], [530, 230], [1271, 168], [597, 588], [1388, 546], [716, 665],
    [731, 360], [701, 251], [551, 693], [1231, 300], [1285, 341], [926, 458],
  ]
  const whalePath = new Path2D(
    'M-29 2C-29 -12 -13 -15 -3 -10C6 -6 13 -3 22 -9Q13 -11 11 -19Q20 -21 25 -15Q27 -23 35 -23Q35 -14 27 -10Q26 8 4 12C-5 16 -30 15 -29 2M-19 -2a1.55 1.55 0 1 0 3.1 0a1.55 1.55 0 1 0-3.1 0',
  )
  const petal = new Path2D('M-9 0Q-4 -5 9 -2Q4 5 -9 0')
  const spark = new Path2D('M0 -1Q.06 -0.06 0.75 0Q.06 0.06 0 1Q-0.06 0.06 -0.75 0Q-0.06 -0.06 0 -1')
  function star(ctx, x, y, r, color) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(r, r)
    ctx.fillStyle = color
    ctx.fill(spark)
    ctx.restore()
  }

  function water(t, dark) {
    sea.clearRect(0, 580, 1440, 320)
    sea.fillStyle = dark ? '#bde4ff' : '#fffde6'
    for (const p of ripples) {
      const a = max(0, sin(t * p.speed + p.phase)) ** 4
      if (a < 0.02) continue
      const depth = (p.y - 595) / 305
      const x = p.x + sin(t * 0.72 + p.phase) * (7 + 23 * p.r)
      const y = p.y + sin(t * 0.63 + p.phase) * (1 + depth * 6)
      const length = 3 + p.r * 38 * (depth + 0.15)
      sea.globalAlpha = a * (1 - depth * 0.71) * 0.77
      sea.fillRect(x, y, length, 0.77 + p.r * 1.8)
      if (p.r > 0.78 && p.y < 736) star(sea, x + length * 0.45, y, a * (3 + p.r * 9), sea.fillStyle)
    }
  }

  function particles(t, elapsed, full) {
    dust.clearRect(0, 0, 1440, 900)
    for (const p of motes) {
      const x = 1510 - (1510 - p.x + t * (5 + 12 * p.speed)) % 1580
      const y = (p.y + 950 - t * 5 * p.r % 950 + 22 * sin(t * 0.57 + p.phase)) % 950 - 25
      if (full ? x > 620 && x < 820 && y < 245 : x > 875 && x < 1130 && y > 115 && y < 435) continue
      const size = 0.5 + p.r * 4.8
      dust.globalAlpha = (0.35 + 0.28 * sin(t * p.speed + p.phase)) * p.type + 0.17
      if (p.type > 0.83) {
        dust.save()
        dust.translate(x, y)
        dust.rotate(sin(t * 0.7 + p.phase) + p.phase)
        dust.scale(0.55 + size * 0.15, 0.44 + Math.abs(cos(t + p.phase)))
        dust.fillStyle = p.r > 0.35 ? '#fffcec' : '#95f6ff'
        dust.fill(petal)
        dust.restore()
      } else {
        dust.beginPath()
        dust.arc(x, y, size, 0, 2 * PI)
        if (p.type > 0.6) {
          dust.strokeStyle = '#efffff'
          dust.stroke()
        } else {
          dust.fillStyle = p.r > 0.8 ? '#fff2b6' : '#edffff'
          dust.fill()
        }
      }
    }
    for (const [i, [x, y]] of glints.entries()) {
      const u = (0.5 + 0.5 * cos(t * 1.72 + i * 5.831)) ** 3
      dust.globalAlpha = 0.52 + 0.48 * u
      dust.shadowColor = '#ffe79b'
      dust.shadowBlur = 10
      star(dust, x, y, 4 + 12 * u, '#fff9df')
    }
    dust.shadowBlur = 0
    if (!full) {
      for (let i = 0; i < 11; i++) {
        const u = (t * 0.45 + i / 11) % 1
        dust.globalAlpha = sin(PI * u)
        star(dust, 1302 + cos(i * 12 + t * 0.3) * (22 + u * 61), 405 - u * 170, 4 + i % 4, i % 2 ? '#fff' : '#ffeda9')
      }
    }
    if (elapsed >= 0 && elapsed < 2.4) {
      const p = elapsed / 2.4
      dust.globalAlpha = sin(PI * Math.sqrt(p))
      for (let i = 0; i < 114; i++) {
        const r = i * 51 % 207
        const x = 328 + cos(i * 6.6) * r * (0.2 + p * 2.7) + p * p * (480 + r * 3)
        const y = 710 + sin(i * 147.53) * r * p * 2.2 - p * (r + 160)
        star(dust, x, y, (3 + r % 7) * sin(PI * p), i % 3 ? '#fff9c7' : '#b3ffff')
      }
    }
  }

  function sidebar(t, dark) {
    const { width, height } = rail.canvas
    if (!width || !height) return
    rail.clearRect(0, 0, width, height)
    rail.save()
    const scale = width / 200
    rail.scale(scale, scale)
    const base = height / scale * 0.69
    const ink = dark ? '#5cb0ff' : '#639eef'
    rail.strokeStyle = ink
    rail.lineWidth = 0.72
    for (let i = 0; i < 11; i++) {
      const u = i / 10
      rail.beginPath()
      for (let x = -5; x <= 205; x += 2) {
        const y = base + 19 * u + (10 + 4 * u) * sin(0.039 * x - 2.1 * u + t * 0.49) + 6 * cos(0.062 * x + t * 0.53 + u * 1.1)
        rail.lineTo(x, y)
      }
      rail.globalAlpha = 0.47 - 0.23 * u
      rail.stroke()
      if (i === 3 || i === 9) {
        rail.lineTo(205, base + 61)
        rail.lineTo(-5, base + 61)
        const gradient = rail.createLinearGradient(0, base - 10, 0, base + 53)
        gradient.addColorStop(0, ink)
        gradient.addColorStop(1, ink + '00')
        rail.fillStyle = gradient
        rail.globalAlpha = 0.19
        rail.fill()
      }
    }
    if (base > 67) {
      rail.save()
      rail.translate(121 + 5 * cos(t * 0.45), base - 21 + sin(t * 1.33) * 4)
      rail.rotate(-0.16 + 0.1 * sin(t))
      rail.scale(0.72, 0.72)
      rail.fillStyle = dark ? '#83caff' : '#75aaf2'
      rail.globalAlpha = 0.84
      rail.fill(whalePath, 'evenodd')
      rail.restore()
      for (const [x, y, r] of [[70, -21, 5], [99, -46, 4], [154, -49, 6], [80, -34, 3], [163, -22, 3]]) {
        rail.globalAlpha = 0.58 + 0.29 * sin(t + x)
        star(rail, x, base + y, r, ink)
      }
    }
    rail.restore()
  }

  function paint(t, elapsed, visible, dark) {
    sidebar(t, dark)
    if (!visible) return
    const bounce = sin(PI * min(1, min(t - jump, elapsed) / 1.38))
    rotate(circle, t * 0.96)
    rotate(dial, -t * 1.6)
    rotate(fish, 7 * sin(1.62 * t) - 15 * bounce, 89, 72, 4 * sin(t * 1.31), 9 * sin(1.93 * t) - 41 * bounce)
    rotate(tail, 10 * sin(t * 3.4), 138, 55)
    rotate(birds, 1.3 * sin(t * 0.33), 677, 175, 25 * sin(t * 0.29), 7 * sin(t * 0.74))
    rotate(rays, 1.6 * sin(t * 0.23), 148)
    water(t, dark)
    particles(t, elapsed, element.parentElement.id === 'viewer')
  }
  return { element, paint }
}
