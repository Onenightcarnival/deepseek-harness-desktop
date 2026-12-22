'use strict'

const fs = require('node:fs')
const path = require('node:path')
const tar = require('tar')
const skinTokens = require('../launcher/skins/palette.js')
const createSkin = require('../launcher/skins/client.js')
const { skinName, scenes } = require('../launcher/desktop-skin.js')

/** 预置皮肤共用一个插件标识，切换时由官方 CLI 替换该依赖。 */
module.exports = function buildSkins(output) {
  const source = path.resolve(__dirname, '../launcher/skins')
  const styles = fs.readFileSync(path.join(source, 'theme.css'), 'utf8')
  for (const scene of scenes) {
    const cwd = path.join(output, scene)
    fs.mkdirSync(path.join(cwd, 'package'), { recursive: true })
    const manifest = {
      name: skinName, version: '0.1.0-' + scene + '.6', private: true, type: 'module',
      engines: { dsh: '>=0.3.0-0 <0.4.0-0' }, main: './index.js',
      exports: { '.': './index.js', './client': './client.js', './package.json': './package.json' },
      dsh: {
        bundle: { patch: './cordis.patch.yml' },
        client: {
          platform: 'web',
          inject: ['@deepseek-ai/dsh-client-ui-renderer', '@deepseek-ai/dsh-client-ui-conversation', '@deepseek-ai/dsh-client-ui-theme',
            '@deepseek-ai/dsh-client-ui-settings', '@deepseek-ai/dsh-client-locale'],
        },
      },
      whalesong: scene,
    }
    const sticker = scene === 'journal' ? '\n.ws-sticker {background-image:url(sticker.webp)}' : ''
    const css = (styles + sticker).replace(/url\((day|night|sticker)\.webp\)/g, (_, period) => {
      const file = path.join(source, scene + '-' + period + '.webp')
      return 'url(data:image/webp;base64,' + fs.readFileSync(file).toString('base64') + ')'
    })
    const files = {
      'package.json': JSON.stringify(manifest, null, 2),
      'index.js': 'export function apply() {}\n',
      'cordis.patch.yml': "- insert:\n    - id: whalesong-lab\n      name: '" + skinName + "'\n",
      'client.js': `window.__ModuleLoader__.load({id:'${skinName}',factory:require=>(${createSkin})(require,'${skinName}',${JSON.stringify(css)},'${scene}',${JSON.stringify(skinTokens(scene))})})\n`,
    }
    for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(cwd, 'package', file), text)
    const file = path.join(output, scene + '.tgz')
    tar.c({ cwd, file, gzip: true, portable: true, noMtime: true, sync: true }, Object.keys(files).map(f => 'package/' + f))
  }
}
