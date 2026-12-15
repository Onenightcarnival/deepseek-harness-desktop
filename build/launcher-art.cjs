'use strict'

const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

/** 固定种子的轨道光带、粒子和星芒。 */
function renderOrbit() {
  const canvas = document.createElement('canvas')
  canvas.width = 1920
  canvas.height = 1080
  const c = canvas.getContext('2d')
  c.scale(3, 3)
  c.fillStyle = '#0a1128'
  c.fillRect(0, 0, 640, 360)
  c.globalCompositeOperation = 'lighter'
  let seed = 42911
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const normal = () => rand() + rand() + rand() + rand() - 2
  const { sin, cos, PI } = Math
  function bloom(x, y, r, color, alpha) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, 'transparent')
    c.globalAlpha = alpha
    c.fillStyle = g
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  function point(x, y, r, color, alpha) {
    c.fillStyle = color
    c.globalAlpha = alpha
    c.beginPath()
    c.arc(x, y, r, 0, 2 * PI)
    c.fill()
  }
  function star(x, y, r, color) {
    bloom(x, y, r * 6, color, .38)
    bloom(x, y, r * 2, color, .9)
    point(x, y, r * .44, '#ffffff', 1)
    c.fillStyle = '#e5f6ff'
    c.beginPath()
    for (let i = 0; i < 8; i++) {
      const d = i % 2 ? .16 : 1
      c.lineTo(x + r * d * cos(i * PI / 4) * 2.2, y + r * d * sin(i * PI / 4) * 1.6)
    }
    c.fill()
  }
  bloom(342, 119, 221, '#075bb9', .46)
  bloom(514, 248, 237, '#6229dc', .56)
  for (let i = 0; i < 1300; i++) {
    const x = rand() * 640, y = rand() * 360
    point(x, y, rand() ** 5 * .9 + .18, '#bcd7ff', rand() * .7)
  }
  c.save()
  c.translate(401, 177)
  c.rotate(-.52)
  for (let i = 0; i < 84; i++) {
    c.beginPath()
    for (let x = -500; x <= 440; x += 4) {
      const y = 42 * sin(x * .012 + i * .009) + 8 * sin(x * .034 + i * .026) + (i - 42) * (.61 + .46 * cos(x * .018))
      c.lineTo(x, y)
    }
    c.lineWidth = .38
    c.globalAlpha = .09
    c.strokeStyle = i % 3 ? '#2578f7' : '#b4a1ff'
    c.stroke()
  }
  for (const r of [162, 180, 211, 260]) {
    c.beginPath()
    c.ellipse(0, 0, r * 1.36, r * .95, 0, 0, PI * 2)
    c.lineWidth = .56
    c.globalAlpha = .24
    c.strokeStyle = '#8daaff'
    c.stroke()
  }
  const gradient = c.createLinearGradient(-110, -85, 83, 120)
  const colors = ['#17e5ff', '#2994ff', '#3654ff', '#7e42fb', '#d16bff']
  colors.forEach((color, i) => gradient.addColorStop(i / 4, color))
  function orbit(t, a, fuzz) {
    const b = a + 2 * t + .4 * sin(t * 3)
    const r = 105 + 9 * sin(3 * t + .6) + (32 + 9 * cos(t * 3)) * cos(b) + fuzz
    const z = 32 * sin(b) + 19 * cos(t * 3)
    return [r * cos(t) * 1.14 + z * .28, r * sin(t) * .88 + z * .54]
  }
  for (let i = 0; i < 390; i++) {
    const a = i / 390 * PI * 2
    const hot = (cos(a * 3) + 1) / 2
    const spread = normal() * 1.4
    c.beginPath()
    const phase = rand() * 6
    for (let k = 0; k <= 400; k++) {
      const t = k / 400 * 2 * PI
      const [x, y] = orbit(t, a, spread * sin(t * 4 + phase))
      c.lineTo(x, y)
    }
    c.strokeStyle = gradient
    c.lineWidth = .42 + .48 * hot
    c.globalAlpha = .024 + .09 * hot ** 5
    c.stroke()
  }
  for (let i = 0; i < 26400; i++) {
    const t = rand() * 2 * PI
    const [x, y] = orbit(t, rand() * 2 * PI, normal() * (rand() ** 4 * 84 + 4))
    point(x, y, rand() ** 4 * .95 + .22, i % 9 ? gradient : '#e7ffff', rand() * .82)
  }
  for (const [x, y] of [[-141, -35], [83, -106], [126, 61], [-67, 89]]) {
    bloom(x, y, 63, y > 0 ? '#7236ff' : '#0d80ff', .56)
  }
  c.restore()
  for (const [x, y, r] of [[247, 110, 1.7], [547, 213, 2], [485, 36, 1.1], [237, 316, 2.3], [304, 81, 3.1], [559, 116, 1.4]]) {
    star(x, y, r, y < 180 ? '#35cfff' : '#ae80ff')
  }
  return canvas.toDataURL('image/webp', .96)
}

/** Windows 图标各尺寸独立从 SVG 栅格化。 */
async function renderMark(svg, size) {
  const img = new Image()
  img.src = 'data:image/svg+xml;base64,' + svg
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, size, size)
  return canvas.toDataURL('image/png')
}

function iconFile(images) {
  const header = Buffer.alloc(6 + 16 * images.length)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = header.length
  for (const [i, { size, data }] of images.entries()) {
    const pos = 6 + i * 16
    header[pos] = header[pos + 1] = size % 256
    header.writeUInt16LE(1, pos + 4)
    header.writeUInt16LE(32, pos + 6)
    header.writeUInt32LE(data.length, pos + 8)
    header.writeUInt32LE(offset, pos + 12)
    offset += data.length
  }
  return Buffer.concat([header, ...images.map(img => img.data)])
}

app.setPath('userData', fs.mkdtempSync(path.join(app.getPath('temp'), 'launcher-art-')))
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true } })
  await win.loadURL('about:blank')
  const dir = path.join(__dirname, '../launcher')
  const svg = fs.readFileSync(path.join(dir, 'mark.svg'), 'base64')
  const draw = async (fn, ...args) => {
    const url = await win.webContents.executeJavaScript('(' + fn.toString() + ')(...' + JSON.stringify(args) + ')')
    return Buffer.from(url.split(',')[1], 'base64')
  }
  const images = []
  for (const size of [16, 20, 24, 32, 40, 48, 64, 128, 256]) images.push({ size, data: await draw(renderMark, svg, size) })
  fs.writeFileSync(path.join(dir, 'launcher.ico'), iconFile(images))
  fs.writeFileSync(path.join(dir, 'orbit.webp'), await draw(renderOrbit))
  fs.writeFileSync(path.join(app.getPath('userData'), 'mark.png'), images.at(-1).data)
  console.log('Icon preview:', app.getPath('userData'))
  app.exit(0)
}).catch((error) => {
  console.error(error)
  app.exit(1)
})
