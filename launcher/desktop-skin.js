'use strict'

const skinName = '@onenightcarnival/dsh-whalesong-lab'
const scenes = ['lookback', 'strait', 'frost', 'graphite', 'journal']

/** 旧预览包保留卸载入口。 */
function installedSkin(pkg) {
  if (scenes.includes(pkg?.whalesong)) return pkg.whalesong
  return pkg?.version === '0.1.0-preview.4' ? 'strait' : 'legacy'
}

/** 单次 CLI 事务替换同名插件，失败时保留原依赖。 */
async function changeSkin(scene, profile, archive, plugin) {
  const current = profile.skinTheme ?? 'default'
  if (scene !== 'default' && !scenes.includes(scene)) throw new Error('Forbidden')
  if (scene === current) return
  const args = scene === 'default' ? ['remove', skinName] : ['add', archive(scene), '--ignore-scripts']
  try {
    await plugin(args)
  } catch (err) {
    if (!err.diagnostic) throw err
    throw new Error(err.diagnostic.reason === 'incompatible' ? 'incompatible' : 'skinFailed')
  }
}

module.exports = { skinName, scenes, installedSkin, changeSkin }
