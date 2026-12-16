'use strict'

;(async () => {
  const find = selector => document.querySelector(selector)
  const delay = () => new Promise(resolve => setTimeout(resolve, 50))
  const check = (pass, label) => { if (!pass) throw new Error(label) }
  const wait = async (test, label) => {
    for (let i = 0; i < 180; i++) {
      if (await test()) return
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
    await wait(() => !find('main').inert && !find('#' + key).hidden, key)
  }
  const change = async (key, value) => {
    const input = find('[name=' + key + ']')
    input.value = value
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await wait(() => !find('#general').inert, key)
    check(!find('#notice').classList.contains('error'), key + ' ' + find('#notice').innerText)
  }
  const native = action => window.__TAURI__.core.invoke('launcher', { name: 'smokeWindow', args: [action] })
  const finish = result => window.__TAURI__.core.invoke('launcher', { name: 'smokeResult', args: [result] })
  try {
    await wait(() => !find('main').inert && !!find('#state').dataset.state, 'boot')
    const first = await api('status')
    check(['ready', 'missing', 'running'].includes(first.state), 'state')
    check(find('#build').innerText === 'v' + first.launcher, 'version')
    const frame = await native('state')
    check(!frame.framed && frame.resizable, 'frameless window')
    check(find('#closeWindow').title === '关闭', 'window language')
    find('#maximize').click()
    await wait(() => find('#maximize').title === '还原', 'maximize')
    find('header').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, detail: 2 }))
    await wait(() => find('#maximize').title === '最大化', 'double click restore')
    await page('settings')
    const updatePhase = phase => find('#updateResult').dataset.phase === phase
    const updateButton = action => find('[data-update="' + action + '"]')
    find('#check').click()
    await wait(() => updatePhase('available'), 'check launcher update')
    check(updateButton('download').textContent === '下载更新', 'in-app action')
    updateButton('download').click()
    await wait(() => updatePhase('downloading') && !find('#launcherProgress').hidden, 'progress')
    updateButton('cancel').click()
    await wait(() => updatePhase('available'), 'cancel launcher download')
    updateButton('download').click()
    await wait(() => updatePhase('downloading'), 'retry launcher download')
    await page('home')
    await page('settings')
    await wait(() => updatePhase('ready'), 'download and verify')
    updateButton('later').click()
    await wait(() => updatePhase('deferred'), 'defer update')
    await page('home')
    await page('settings')
    check((await api('status')).launcherUpdate.phase === 'deferred', 'deferred state')
    updateButton('undo').click()
    await wait(() => updatePhase('ready'), 'undo deferred update')
    await change('language', 'en')
    check(document.documentElement.lang === 'en', 'English')
    check(updateButton('restart').textContent === 'Restart now', 'launcher update language')
    check(find('#maximize').title === 'Maximize', 'window English')
    await change('theme', 'dark')
    await page('home')
    await wait(() => getComputedStyle(find('.whale')).backgroundImage.includes('whale-dark'), 'dark')
    await native('compact')
    await wait(() => window.innerWidth <= 792, 'compact width')
    await page('environment')
    check(find('#title').getBoundingClientRect().right <= find('#pageActions').getBoundingClientRect().left, 'header overlap')
    check(find('#closeWindow').getBoundingClientRect().right <= innerWidth, 'close button clipped')
    await page('settings')
    check(find('#updateBox').scrollWidth <= find('#updateBox').clientWidth, 'compact updater')
    updateButton('restart').click()
    await wait(() => updatePhase('available') && find('#updateNote').textContent.includes('blocked'), 'refuse test payload')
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
    const top = find('header').getBoundingClientRect().top
    find('main').scrollTop = 300
    check(find('header').getBoundingClientRect().top === top, 'fixed window controls')
    await page('network')
    await api('saveProxy', { mode: 'manual', host: '127.0.0.1', port: 7890, login: 'demo', password: 'fixture-secret' })
    const last = await api('status')
    check(last.proxy.mode === 'manual' && last.proxy.password !== 'fixture-secret', 'proxy')
    check((await window.launcher.plugins('add', '--unsafe')).error, 'plugin validation')
    find('#minimize').click()
    await wait(async () => (await native('state')).minimized, 'minimize')
    await native('restore')
    await wait(async () => !(await native('state')).minimized, 'unminimize')
    await api('saveGeneral', { ...last.general, trayIcon: true, closeToTray: true })
    find('#closeWindow').click()
    await wait(async () => !(await native('state')).visible, 'close to tray')
    await native('restore')
    await finish({ ok: true, desktop: first.state, version: first.launcher, frameless: true, webview: navigator.userAgent })
  } catch (error) {
    await finish({ ok: false, message: error.message, stack: error.stack, text: document.body.innerText.slice(0, 500) })
  }
})()
