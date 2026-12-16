'use strict'

const { Resvg } = require('@resvg/resvg-js')
const fs = require('node:fs')
const path = require('node:path')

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

const dir = path.resolve(__dirname, '../launcher')

/** 侧栏鲸鱼标志配深底亮边，托盘小尺寸减少留白。 */
function launcherIcon() {
  const mark = fs.readFileSync(path.join(dir, 'mark.svg'), 'utf8')
  const images = [16, 20, 24, 32, 40, 48, 64, 128, 256].map((size) => {
    const small = size <= 24
    const source = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
      <rect x="1" y="1" width="62" height="62" rx="15" fill="#090909" stroke="#888" stroke-width="${small ? 2 : 1}"/>
      <g transform="translate(32 33) scale(${small ? 1 : 0.91}) translate(-28 -25)" fill="white">${mark}</g>
    </svg>`
    const image = new Resvg(source, { fitTo: { mode: 'width', value: size } })
    return { size, data: image.render().asPng() }
  })
  return iconFile(images)
}

if (require.main === module) fs.writeFileSync(path.join(dir, 'launcher.ico'), launcherIcon())
module.exports = { launcherIcon }
