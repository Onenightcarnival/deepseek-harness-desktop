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
const svg = fs.readFileSync(path.join(dir, 'mark.svg'), 'utf8')
const images = [16, 20, 24, 32, 40, 48, 64, 128, 256].map((size) => {
  const source = svg.replace(/@media \(max-width: 24px\) \{([\s\S]+?)\n    \}/, size <= 24 ? '$1' : '')
  const image = new Resvg(source, { fitTo: { mode: 'width', value: size } })
  return { size, data: image.render().asPng() }
})
fs.writeFileSync(path.join(dir, 'launcher.ico'), iconFile(images))
