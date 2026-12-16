'use strict'

const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

/** 各尺寸独立设置 SVG 视口，按对应的媒体查询栅格化。 */
async function renderMark(svg, size) {
  const mark = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
  mark.setAttribute('width', size)
  mark.setAttribute('height', size)
  const img = new Image()
  img.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(mark))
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
  const svg = fs.readFileSync(path.join(dir, 'mark.svg'), 'utf8')
  const draw = async (fn, ...args) => {
    const url = await win.webContents.executeJavaScript('(' + fn.toString() + ')(...' + JSON.stringify(args) + ')')
    return Buffer.from(url.split(',')[1], 'base64')
  }
  const images = []
  for (const size of [16, 20, 24, 32, 40, 48, 64, 128, 256]) {
    images.push({ size, data: await draw(renderMark, svg, size) })
  }
  fs.writeFileSync(path.join(dir, 'launcher.ico'), iconFile(images))
  fs.writeFileSync(path.join(app.getPath('userData'), 'mark.png'), images.at(-1).data)
  console.log('Icon preview:', app.getPath('userData'))
  app.exit(0)
}).catch((error) => {
  console.error(error)
  app.exit(1)
})
