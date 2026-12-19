'use strict'

/** 实验性原画场景。首页横幅和全屏立绘共用同一组图层。 */
window.createAzure = (hero, rail, clock) => {
  const { sin, cos, PI, min } = Math
  const element = document.getElementById('azureScene').content.firstElementChild.cloneNode(true)
  const layer = id => element.querySelector('#' + id)
  const whale = layer('whale')
  const fish = layer('petSwim')
  const tail = layer('petTail')
  const birds = layer('birds')
  let jump = -10
  whale.onclick = () => { jump = clock() }
  hero.prepend(element)

  /** 绕指定支点旋转并平移场景元素。 */
  function rotate(node, angle, x = 0, y = 0, dx = 0, dy = 0) {
    node.setAttribute('transform', `translate(${dx} ${dy}) rotate(${angle} ${x} ${y})`)
  }

  const whalePath = new Path2D(
    'M-29 2C-29 -12 -13 -15 -3 -10C6 -6 13 -3 22 -9Q13 -11 11 -19Q20 -21 25 -15Q27 -23 35 -23Q35 -14 27 -10Q26 8 4 12C-5 16 -30 15 -29 2M-19 -2a1.55 1.55 0 1 0 3.1 0a1.55 1.55 0 1 0-3.1 0',
  )
  const spark = new Path2D('M0 -1Q.06 -0.06 0.75 0Q.06 0.06 0 1Q-0.06 0.06 -0.75 0Q-0.06 -0.06 0 -1')
  /** 侧栏星点。 */
  function star(ctx, x, y, r, color) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(r, r)
    ctx.fillStyle = color
    ctx.fill(spark)
    ctx.restore()
  }

  /** 侧栏波纹与鲸鱼。 */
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

  /** 侧栏独立于原画可见性。 */
  function paint(t, elapsed, visible, dark) {
    sidebar(t, dark)
    if (!visible) return
    const bounce = sin(PI * min(1, min(t - jump, elapsed) / 1.38))
    rotate(fish, 7 * sin(1.62 * t) - 15 * bounce, 89, 72, 4 * sin(t * 1.31), 9 * sin(1.93 * t) - 41 * bounce)
    rotate(tail, 10 * sin(t * 3.4), 138, 55)
    rotate(birds, 1.3 * sin(t * 0.33), 677, 175, 25 * sin(t * 0.29), 7 * sin(t * 0.74))
  }
  return { element, paint }
}
