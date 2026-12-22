'use strict'

const path = require('node:path')
const sharp = require('sharp')
const { scenes } = require('../launcher/desktop-skin.js')

const source = path.resolve(__dirname, '../launcher/skins')

/** 客户端皮肤卡片的预览图文件名，按皮肤和昼夜排列。 */
const previews = scenes.flatMap(scene => ['day', 'night'].map(period => 'skin-' + scene + '-' + period + '.webp'))

const sticker = 'skin-journal-sticker.webp'

/** 将昼夜插画缩小为 3:2 的预览图，写入前端目录。 */
async function buildPreviews(output) {
  await Promise.all(previews.map(file => sharp(path.join(source, file.slice(5)))
    .resize(660, 440, { fit: 'cover' })
    .webp({ quality: 80 })
    .toFile(path.join(output, file))))
  await sharp(path.join(source, 'journal-sticker.webp')).resize(240, 240)
    .webp({ quality: 85 }).toFile(path.join(output, sticker))
}

if (require.main === module) {
  buildPreviews(path.resolve(process.argv[2])).catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
}

module.exports = { previews, sticker }
