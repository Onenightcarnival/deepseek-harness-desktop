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
  async function checkWindowDrag() {
    const notice = find('#notice')
    const positions = [await native('position')]
    notice.hidden = false
    for (const [area, direction] of [['顶部空白区', 1], ['左上角品牌区', -1]]) {
      const [start] = positions.at(-1)
      notice.textContent = '拖动测试 · ' + area + (direction > 0 ? ' 向右拖动' : ' 向左拖动')
      const end = Date.now() + 60000
      while (Date.now() < end) {
        await delay()
        const [x] = await native('position')
        if ((x - start) * direction >= 24) break
      }
      await new Promise(resolve => setTimeout(resolve, 350))
      const pos = await native('position')
      check((pos[0] - start) * direction >= 24, 'window drag ' + area)
      positions.push(pos)
    }
    notice.hidden = true
    return positions
  }
  function checkMigrationSelection() {
    const rows = [
      { id: 0, group: 'plugins', label: 'plugin', status: 'new', risk: 'autoReview' },
      { id: 1, group: 'agent', label: 'goal', status: 'conflict' },
      { id: 2, group: 'proxy', label: 'proxy', status: 'same' },
    ]
    const view = window.migrationView
    const render = (guard, backup) => {
      find('#migration').replaceChildren()
      view.render({
        scan: { rows, backup, stats: { total: 0 }, warnings: [] },
        state: { zh: true }, guard, t: key => view.copy[key]?.[0] ?? key,
      })
      return find('.migrationSelectAll input')
    }
    const all = render()
    const boxes = [...document.querySelectorAll('.migrationRow input')]
    const review = find('.migrationActions .primary')
    check(!all.checked && review.disabled && boxes[2].disabled, 'migration defaults')
    boxes[0].click()
    check(all.indeterminate && !review.disabled, 'migration partial')
    all.click()
    check(all.checked && !all.indeterminate && boxes[0].checked && boxes[1].checked && !boxes[2].checked, 'migration all')
    review.click()
    check(find('#migrationConfirm .primary').disabled && document.querySelectorAll('.riskCheck').length === 2, 'migration confirmations')
    find('#migrationConfirm').close()
    all.click()
    check(review.disabled && boxes.every(box => !box.checked), 'migration clear')
    check(render('quitDesktop').disabled && render('', { pending: true, time: 0 }).disabled, 'migration locked')
    find('#migration').replaceChildren()
  }
  const finish = result => window.__TAURI__.core.invoke('launcher', { name: 'smokeResult', args: [result] })
  try {
    await wait(() => !find('main').inert && !!find('#state').dataset.state, 'boot')
    const first = await api('status')
    check(['ready', 'missing', 'running'].includes(first.state), 'state')
    check(find('#build').innerText === 'v' + first.launcher, 'version')
    if (first.platform === 'windows') {
      const verificationDetail = 'WinVerifyTrust (0x80096010)'
      window.setupView.render({ ...first, setup: { phase: 'failed', error: 'badSignature', verificationDetail } })
      check(find('#transferInfo').textContent.includes(verificationDetail), 'native verification error')
      window.setupView.render(first)
    }
    const root = document.documentElement
    const motion = find('#motion')
    const theme = find('#flip')
    const themeField = find('[name=theme]')
    const canvas = find('.currents')
    const skin = find('#appearanceActions #skin')
    check(skin?.getAttribute('role') === 'switch' && motion && theme, 'skin controls')
    check(first.general.experimentalAppearance === false && !find('#azure'), 'default silhouette')
    const changeSkin = async (enabled) => {
      const themeBefore = root.dataset.theme
      const pausedBefore = window.currents.paused
      skin.click()
      await wait(() => !skin.disabled && skin.getAttribute('aria-checked') === String(enabled), 'appearance switch')
      const saved = await api('status')
      check(saved.general.experimentalAppearance === enabled, 'appearance preference')
      check(root.dataset.theme === themeBefore && window.currents.paused === pausedBefore, 'independent appearance')
      await wait(() => !!find('#azure')?.offsetWidth === enabled && !!canvas.offsetWidth !== enabled, 'active scene')
    }
    await wait(() => canvas.width > 0 && canvas.height > 0, 'portrait canvas')
    const paused = window.currents.paused
    if (!paused) motion.click()
    check(window.currents.paused && motion.title === '继续动画', 'pause motion')
    await delay()
    const still = canvas.toDataURL()
    await delay()
    await delay()
    check(still === canvas.toDataURL(), 'paused frame')
    await changeSkin(true)
    await wait(() => find('#handpaint').naturalWidth > 0, 'illustration asset')
    check(skin.title.includes('实验性') && find('#portraitBtn').title === '欣赏完整立绘', 'experimental label')
    const fish = find('#petSwim')
    const transform = fish.getAttribute('transform')
    await delay()
    check(fish.getAttribute('transform') === transform, 'paused whale')
    find('#portraitBtn').click()
    check(find('#viewer').open && find('#viewer #handpaint'), 'full portrait')
    find('#portraitBtn').click()
    await wait(() => !!find('.hero #handpaint'), 'portrait returns to banner')
    motion.click()
    await wait(() => fish.getAttribute('transform') !== transform, 'animated whale')
    motion.click()
    await changeSkin(false)
    await wait(() => canvas.width > 0 && canvas.height > 0, 'restore silhouette')
    motion.click()
    check(!window.currents.paused && motion.title === '暂停动画', 'resume motion')
    await wait(() => still !== canvas.toDataURL(), 'animated frame')
    motion.click()
    const frame = await native('state')
    const mac = root.dataset.platform === 'macos'
    const drag = !mac && frame.testDrag && first.state === 'missing' ? await checkWindowDrag() : undefined
    check(frame.framed === mac && frame.resizable, 'window frame')
    check(frame.taskbarIcon, 'taskbar icon on first show')
    check(find('#closeWindow').title === '关闭', 'window language')
    check(!!find('#windowControls').offsetWidth === !mac, 'window controls')
    if (!mac) {
      if (CSS.supports('app-region', 'drag')) {
        const region = selector => getComputedStyle(find(selector)).getPropertyValue('app-region')
        for (const selector of ['header', '.brand']) check(region(selector) === 'drag', selector + ' native drag')
        for (const selector of ['#appearanceActions', '#pageActions', '#windowControls']) {
          check(region(selector) === 'no-drag', selector + ' interactive')
        }
        const dialog = find('#migrationConfirm')
        dialog.showModal()
        check(region('header') !== 'drag', 'modal blocks title bar drag')
        dialog.close()
        check(region('header') === 'drag', 'restore title bar drag')
      }
      find('#maximize').click()
      await wait(() => find('#maximize').title === '还原', 'maximize')
      find('header').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, detail: 2 }))
      await wait(() => find('#maximize').title === '最大化', 'double click restore')
    }
    await page('skins')
    const skinCards = [...document.querySelectorAll('#skinGrid article')]
    const skinCard = scene => find('#skinGrid [data-skin=' + scene + ']')
    check(find('nav [data-page=skins]').nextElementSibling === find('nav [data-page=settings]'), 'client skin page')
    check(find('#title').textContent === '客户端皮肤' && !find('#skinTheme'), 'client skin title')
    check(skinCards.map(card => card.querySelector('h3').textContent).join() === '官方默认,鲸歌1,鲸歌2,冰晶冬夜,石墨造物,贴纸手账', 'client skin labels')
    check(skinCards.every(card => card.classList.contains('active') === (card.dataset.skin === 'default')), 'client skin default')
    check(skinCards.every(card => card.querySelector('button').disabled === (first.state !== 'ready')), 'client skin guard')
    check(find('#skins .guard').hidden === (first.state === 'ready'), 'client skin hint')
    await wait(() => [...document.querySelectorAll('#skinGrid img')].every(image => image.naturalWidth === 660), 'client skin previews')
    check((await window.launcher.setSkinTheme('file:other.tgz')).error === 'Forbidden', 'skin whitelist')
    if (first.state === 'ready' && first.version.startsWith('0.3.')) {
      const theme = root.dataset.theme
      for (const scene of ['lookback', 'strait', 'frost', 'graphite', 'journal', 'default']) {
        skinCard(scene).querySelector('button').click()
        await wait(() => !find('main').inert, 'switch skin')
        const status = await api('status')
        check(status.profile.skinTheme === scene, scene + ' ' + find('#notice').textContent)
        check(status.profile.plugins.length === (scene === 'default' ? 0 : 1), 'single skin package')
        check(root.dataset.theme === theme && !status.general.experimentalAppearance, 'independent client skin')
        check(skinCards.every(card => card.classList.contains('active') === (card === skinCard(scene))), 'active skin card')
        check(skinCard(scene).querySelector('button').hidden && !skinCard(scene).querySelector('.tag').hidden, 'active skin state')
      }
    }
    await page('settings')
    const skipWelcome = find('#desktopControls [name=skipWelcome]')
    check(skipWelcome && document.querySelectorAll('[name=skipWelcome]').length === 1, 'welcome in Official Desktop')
    check(!!skipWelcome.offsetWidth === !mac, 'welcome preference platform')
    if (!mac) {
      check(skipWelcome.checked, 'skip welcome by default')
      skipWelcome.click()
      await wait(() => !find('#general').inert, 'save welcome preference')
      check((await api('status')).general.skipWelcome === false, 'show welcome next launch')
    }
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
    if (mac) check(!updateButton('later') && !find('#updateNote').hidden, 'manual update')
    else {
      updateButton('later').click()
      await wait(() => updatePhase('deferred'), 'defer update')
      await page('home')
      await page('settings')
      check((await api('status')).launcherUpdate.phase === 'deferred', 'deferred state')
      updateButton('undo').click()
      await wait(() => updatePhase('ready'), 'undo deferred update')
    }
    await change('language', 'en')
    check(document.documentElement.lang === 'en', 'English')
    check(updateButton('restart').textContent === (mac ? 'Open disk image' : 'Restart now'), 'launcher update language')
    check(find('#closeWindow').title === 'Close' && (mac || find('#maximize').title === 'Maximize'), 'window English')
    await change('theme', 'dark')
    await page('home')
    check(root.dataset.theme === 'dark' && getComputedStyle(canvas).filter === 'invert(1)', 'dark')
    check(motion.title === 'Resume animation' && theme.title === 'Switch to light mode', 'English skin controls')
    theme.click()
    await wait(() => !theme.disabled && themeField.value === 'light', 'quick light theme')
    check((await api('status')).general.theme === 'light' && root.dataset.theme === 'light', 'persist light')
    check(window.currents.paused && getComputedStyle(canvas).filter === 'none', 'paused light')
    theme.click()
    await wait(() => !theme.disabled && themeField.value === 'dark', 'quick dark theme')
    check((await api('status')).general.theme === 'dark', 'persist dark')
    if (!paused) motion.click()
    await native('compact')
    await wait(() => window.innerWidth <= 792, 'compact width')
    await changeSkin(true)
    check(skin.title.includes('Experimental') && find('#portraitBtn').title === 'View full artwork', 'English appearance')
    check(getComputedStyle(find('#land')).backgroundImage.includes('azure-night.webp'), 'night scene')
    check(getComputedStyle(find('.tide canvas')).filter === 'none', 'sidebar colors')
    check(getComputedStyle(find('#handpaint')).filter !== 'none', 'night portrait')
    check(find('#handpaint').getBoundingClientRect().right <= find('.hero').getBoundingClientRect().right, 'compact portrait')
    check(find('#start').getBoundingClientRect().top === find('#manageDesktop').getBoundingClientRect().top, 'compact illustrated actions')
    await changeSkin(false)
    check(find('#start').getBoundingClientRect().top === find('#manageDesktop').getBoundingClientRect().top, 'compact launch actions')
    await page('environment')
    check(find('#title').getBoundingClientRect().right <= find('#appearanceActions').getBoundingClientRect().left, 'header overlap')
    check(find('#closeWindow').getBoundingClientRect().right <= innerWidth, 'close button clipped')
    await page('settings')
    check(find('#updateBox').scrollWidth <= find('#updateBox').clientWidth, 'compact updater')
    updateButton('restart').click()
    await wait(() => updatePhase('available') && find('#updateNote').textContent.includes('blocked'), 'refuse test payload')
    await change('language', 'zh')
    await change('theme', 'light')
    await page('home')
    check(root.dataset.theme === 'light' && theme.title === '切换到深色', 'light')
    await page('plugins')
    await page('environment')
    await page('migration')
    check(first.state === 'missing' ? !find('#notice').hidden : !!find('.sessionCheck'), 'session check')
    if (first.state === 'missing') checkMigrationSelection()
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
    await page('home')
    find('#manageDesktop').click()
    const source = find('#installSource')
    check(first.installSource === 'github' && source.value === 'github' && source.offsetWidth > 0, 'default install source')
    check(!!find('[data-setup=apps]').offsetWidth === (!mac && first.state !== 'missing'), 'uninstall entry')
    source.value = 'official'
    source.dispatchEvent(new Event('change', { bubbles: true }))
    await wait(async () => !find('main').inert && (await api('status')).installSource === 'official', 'install source')
    check((await window.launcher.installSource('mirror')).error, 'install source validation')
    await page('featured')
    await wait(() => find('#catalog .card p')?.offsetHeight > 0, 'catalog')
    const top = find('header').getBoundingClientRect().top
    find('main').scrollTop = 300
    check(find('header').getBoundingClientRect().top === top, 'fixed window controls')
    await page('network')
    check(find('#test').textContent.includes('npm'), 'npm connection test')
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
    check((await native('restore')).taskbarIcon, 'taskbar icon after tray restore')
    await finish({ ok: true, desktop: first.state, version: first.launcher, frameless: true, webview: navigator.userAgent, drag })
  } catch (error) {
    await finish({ ok: false, message: error.message, stack: error.stack, text: document.body.innerText.slice(0, 500) })
  }
})()
