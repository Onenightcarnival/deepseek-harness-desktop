'use strict'

;(async () => {
  const find = selector => document.querySelector(selector)
  const delay = () => new Promise(resolve => setTimeout(resolve, 50))
  const check = (pass, label) => { if (!pass) throw new Error(label) }
  const wait = async (test, label) => {
    for (let i = 0; i < 180; i++) {
      if (test()) return
      await delay()
    }
    throw new Error(label + ' ' + find('#notice').textContent)
  }
  const api = async (op, ...args) => {
    const result = await window.launcher[op](...args)
    if (result.error) throw new Error(op + ' ' + result.error)
    return result.value
  }
  const page = async (key) => {
    find('[data-page=' + key + ']').click()
    await wait(() => !document.body.inert && !find('#' + key).hidden, key)
  }
  const change = async (key, value) => {
    const input = find('[name=' + key + ']')
    input.value = value
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await wait(() => !find('#general').inert, key)
    check(!find('#notice').classList.contains('error'), key + ' ' + find('#notice').innerText)
  }
  const finish = result => window.__TAURI__.core.invoke('launcher', { name: 'smokeResult', args: [result] })
  try {
    await wait(() => !document.body.inert && !!find('#state').dataset.state, 'boot')
    const first = await api('status')
    check(['ready', 'missing', 'running'].includes(first.state), 'state')
    check(find('#build').innerText === 'v' + first.launcher, 'version')
    await page('settings')
    await change('language', 'en')
    check(document.documentElement.lang === 'en', 'English')
    await change('theme', 'dark')
    await page('home')
    await wait(() => getComputedStyle(find('.whale')).backgroundImage.includes('whale-dark'), 'dark')
    await page('settings')
    await change('language', 'zh')
    await change('theme', 'light')
    await page('home')
    await wait(() => getComputedStyle(find('.whale')).backgroundImage.includes('whale-light'), 'light')
    await page('plugins')
    await page('environment')
    await page('migration')
    check(first.state === 'missing' ? !find('#notice').hidden : !!find('.sessionCheck'), 'session check')
    if (first.state === 'ready') {
      const scan = await api('migrationScan')
      const row = scan.rows.find(r => r.label === 'goal')
      check(row?.status === 'conflict', 'migration scan')
      const migrated = await api('migrationApply', { token: scan.token, ids: [row.id], confirmed: true })
      check(migrated.count === 1, 'migrate')
      const after = await api('migrationScan')
      check(after.backup?.id && after.rows.find(r => r.label === 'goal').status === 'same', 'encrypted backup')
      await api('migrationRestore', after.backup.id, false)
      const workspace = await api('environmentStatus')
      check(workspace.revision, 'workspace')
      await api('environmentApply', { action: 'policy', enabled: false, revision: workspace.revision })
      const controls = (await api('status')).controls
      await api('saveDesktopSetting', 'accountMenu', true, controls.revision)
      check((await api('status')).controls.accountMenu, 'account')
    }
    await page('featured')
    await wait(() => find('#catalog .card p')?.offsetHeight > 0, 'catalog')
    await page('network')
    await api('saveProxy', { mode: 'manual', host: '127.0.0.1', port: 7890, login: 'demo', password: 'fixture-secret' })
    const last = await api('status')
    check(last.proxy.mode === 'manual' && last.proxy.password !== 'fixture-secret', 'proxy')
    check((await window.launcher.plugins('add', '--unsafe')).error, 'plugin validation')
    await finish({ ok: true, desktop: first.state, version: first.launcher, webview: navigator.userAgent })
  } catch (error) {
    await finish({ ok: false, message: error.message, stack: error.stack, text: document.body.innerText.slice(0, 500) })
  }
})()
