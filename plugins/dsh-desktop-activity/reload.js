import { readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

const REQUEST = 'dsh-desktop:reload-profile'
const RESPONSE = 'dsh-desktop:reload-result'

/** The shell supplies package names only. All sources are resolved by the host. */
export async function reloadProfile(ctx, { added, removed }) {
  const hmr = ctx.get('hmr')
  if (!hmr?.runExclusive || !hmr.reconcileProfile) return 'no-hmr'
  const result = await hmr.runExclusive(() => hmr.reconcileProfile())
  if (result.restartReason || result.pending?.length) return result.restartReason || result.pending[0].reason || 'pending'
  const clients = ctx.get('clientModules')
  const manager = ctx.get('pluginManager')
  const dir = ctx.get('profileContext')?.dir
  if (!manager || !dir || !(added.length || removed.length)) return 'unverified'
  const bundles = await manager.listBundles({ names: [...added, ...removed] })
  const inventory = await ctx.get('pluginInventory')?.list()
  for (const name of removed) {
    const bundle = bundles.find(b => b.name === name)
    if (bundle?.enabled || bundle?.rows.some(row => row.entryId) || clients?.artifactBaseline(name)) return 'still-loaded'
  }
  for (const name of added) {
    if (!/^(?:@[\w.-]+\/)?[\w-][\w.-]*$/.test(name)) return 'invalid-name'
    const bundle = bundles.find(b => b.name === name)
    if (!bundle?.enabled || !bundle.installed || bundle.error) return 'inactive-bundle'
    for (const row of bundle.rows) {
      const entry = inventory?.entries.find(item => item.entryId === row.entryId)
      // A row the profile switched off has no fiber and is not expected to run.
      if (entry?.enabled === false) continue
      if (!row.entryId || (inventory && entry?.fiberPhase !== 'active')) return 'inactive-entry'
    }
    const root = join(dir, 'node_modules', name)
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    if (manifest.version !== bundle.version) return 'stale-version'
    if (!manifest.dsh?.client) continue
    const ref = manifest.exports?.['./client']
    const file = typeof ref === 'string' ? ref : ref?.default
    const served = clients?.artifactBaseline(name)?.path
    if (!file || !served || realpathSync.native(join(root, file)) !== realpathSync.native(served)) return 'stale-client'
    const rev = clients.rebuilt(name)
    if (!rev || !clients.graph().entries.some(entry => entry.id === name && entry.rev === rev)) return 'missing-client'
  }
  return null
}

/** Only the parent process can request a reconciliation, after the CLI has released the profile lock. */
export function followReloads(ctx, channel) {
  const receive = async (message) => {
    if (message?.type !== REQUEST || typeof message.id !== 'string') return
    let reason
    try { reason = await reloadProfile(ctx, message) } catch (error) {
      ctx.logger.warn('desktop plugin reload: %o', error)
      reason = 'reconcile-failed'
    }
    if (channel.connected) channel.send({ type: RESPONSE, id: message.id, reason }, () => {})
  }
  channel.on('message', receive)
  return () => channel.off('message', receive)
}
