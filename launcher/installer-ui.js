'use strict'

window.setupView = (() => {
  const copy = {
    manageDesktop: ['客户端管理', 'Manage Desktop'], site: ['官方下载页 ↗', 'Official site ↗'],
    localSetup: ['选择本地安装包', 'Choose installer'], checkDesktop: ['检查客户端更新', 'Check Desktop updates'],
    appDirectory: ['安装目录', 'App folder'], dataDirectory: ['数据目录', 'Data folder'],
    windowsApps: ['系统卸载管理', 'Windows apps'], cache: ['下载目录', 'Downloads'],
    focusDesktop: ['返回客户端', 'Show Desktop'], downloadInstall: ['下载并安装', 'Download & install'],
    checkRelease: ['查询官方版本', 'Check latest release'], newRelease: ['发现客户端更新', 'Desktop update available'],
    sameRelease: ['已安装当前版本', 'Current version installed'], availableRelease: ['官方客户端 · Windows x64', 'Official Desktop · Windows x64'],
    reinstall: ['下载并重装', 'Download to reinstall'], updateDesktop: ['下载更新', 'Download update'],
    installDesktop: ['安装客户端', 'Install Desktop'], startSetup: ['打开官方安装器', 'Run installer'],
    checkInstaller: ['正在查询发布信息…', 'Checking the release…'],
    installSource: ['安装源', 'Install source'], sourceGithub: ['GitHub Releases 优先', 'GitHub Releases first'],
    sourceOfficial: ['官方下载地址', 'Official download'], fromGithub: ['GitHub 镜像', 'GitHub mirror'], fromOfficial: ['官方地址', 'Official'],
    sourceHint: ['GitHub 无法访问、没有镜像或版本低于已安装版本时，使用官方下载地址。', 'Uses the official download when GitHub is unreachable, has no mirror, or offers an older version.'],
    downloading: ['正在下载官方客户端', 'Downloading Desktop'], paused: ['下载已暂停', 'Download paused'],
    verifying: ['正在校验安装包和发布者…', 'Verifying installer and publisher…'],
    installing: ['正在安装客户端', 'Installing Desktop'], verified: ['官方安装包已验证', 'Official installer verified'],
    cached: ['安装包已缓存', 'Installer cached'], stopped: ['安装未完成', 'Installation incomplete'],
    installHelp: ['请取消勾选安装完成后自动运行', 'Uncheck automatic launch after installation'],
    fetching: ['下载中', 'Downloading'], remaining: ['剩余约', 'About'], seconds: ['秒', 's'], minutes: ['分钟', 'min'],
    pause: ['暂停', 'Pause'], resume: ['继续下载', 'Resume'], stopDownload: ['取消下载', 'Cancel download'],
    retryDownload: ['重新下载', 'Retry download'], dismissSetup: ['收起', 'Dismiss'], removeSetup: ['清除安装包', 'Clear installer'],
    quitBeforeInstall: ['请从托盘完全退出官方客户端后再安装。', 'Quit Desktop from the tray before installation.'],
    downloadFailed: ['下载中断，请检查代理或网络后重试。', 'Download interrupted. Check your proxy or network and retry.'],
    badRelease: ['无法读取官方版本，请重试或使用本地安装包。', 'Cannot read the official release. Retry or select a local installer.'],
    invalidRange: ['续传数据异常，请重新下载。', 'Invalid resume response. Download again.'],
    sizeMismatch: ['安装包大小不符，请重新下载。', 'Unexpected file size. Download again.'],
    digestMismatch: ['摘要校验失败，已阻止安装。', 'Digest mismatch. Installation blocked.'],
    badSignature: ['签名无效或发布者不匹配，已阻止安装。', 'Invalid signature or unexpected publisher. Installation blocked.'],
    wrongInstaller: ['请选择官方 DeepSeek Harness Windows 安装包。', 'Choose the official DeepSeek Harness Windows installer.'],
    verifyFailed: ['无法完成 Windows 签名检查，已阻止安装。', 'Windows signature verification unavailable. Installation blocked.'],
    olderVersion: ['安装包版本低于已安装版本，已阻止降级。', 'Older installer detected. Downgrade blocked.'],
    installerFailed: ['安装已取消或安装器异常退出。', 'Installation cancelled or the installer exited with an error.'],
    installMissing: ['尚未检测到目标版本，请刷新或选择已安装的客户端。', 'Target version not detected. Refresh or locate Desktop.'],
    diskFull: ['磁盘空间不足。', 'Not enough disk space.'], folderUnavailable: ['目录暂不可用。', 'Folder unavailable.'],
    compat: ['检查 Toolkit 兼容性', 'Check Toolkit compatibility'], compatible: ['匹配版本', 'Matching release'],
    incompatibleToolkit: ['暂未找到匹配的 Toolkit 版本。', 'No matching Toolkit release found.'],
    catalogUnavailable: ['暂时无法获取 Toolkit 版本。', 'Toolkit releases are unavailable.'],
  }
  /** macOS 的安装用语。键集是 copy 的子集。 */
  const macCopy = {
    localSetup: ['选择本地磁盘映像', 'Choose disk image'], appDirectory: ['应用位置', 'App location'],
    availableRelease: ['官方客户端 · macOS Apple 芯片', 'Official Desktop · macOS Apple silicon'],
    startSetup: ['安装到应用程序', 'Install to Applications'],
    verifying: ['正在校验磁盘映像和开发者签名…', 'Verifying disk image and developer signature…'],
    verified: ['官方磁盘映像已验证', 'Official disk image verified'], cached: ['磁盘映像已缓存', 'Disk image cached'],
    installHelp: ['安装会替换「应用程序」中的 DeepSeek Harness', 'Installation replaces DeepSeek Harness in Applications'],
    removeSetup: ['清除磁盘映像', 'Clear disk image'],
    quitBeforeInstall: ['请完全退出官方客户端后再安装。', 'Quit Desktop before installation.'],
    badRelease: ['无法读取官方版本，请重试或使用本地磁盘映像。', 'Cannot read the official release. Retry or select a local disk image.'],
    sizeMismatch: ['磁盘映像大小不符，请重新下载。', 'Unexpected file size. Download again.'],
    wrongInstaller: ['请选择官方 DeepSeek Harness macOS 磁盘映像（Apple 芯片）。', 'Choose the official DeepSeek Harness disk image for Apple silicon.'],
    verifyFailed: ['无法完成 macOS 签名检查，已阻止安装。', 'macOS signature verification unavailable. Installation blocked.'],
    olderVersion: ['磁盘映像版本低于已安装版本，已阻止降级。', 'Older disk image detected. Downgrade blocked.'],
    installerFailed: ['安装未完成。请检查「应用程序」文件夹的写入权限。', 'Installation incomplete. Check write access to the Applications folder.'],
  }
  let $, t, run, call, message, state, compatibility, setBusy
  const mb = bytes => (bytes / 1048576).toFixed(1) + ' MiB'
  const text = (id, value) => { $(id).textContent = value }

  /** 仅在本次校验失败时附加系统诊断。 */
  function errorText(status, translate) {
    return [translate(status.error), status.verificationDetail].filter(Boolean).join(' · ')
  }

  function bind(api) {
    ;({ $, t, run, call, message, setBusy } = api)
    window.launcher.onSetupProgress((snapshot) => {
      if (!state) return
      state.setup = snapshot
      render(state)
    })
    $('manageDesktop').onclick = () => {
      $('clientTools').hidden = !$('clientTools').hidden
      $('manageDesktop').setAttribute('aria-expanded', String(!$('clientTools').hidden))
      render(state)
    }
    $('official').onclick = () => call('official').catch(err => message(err.message, true))
    for (const button of document.querySelectorAll('[data-setup]')) {
      button.onclick = () => act(button.dataset.setup)
    }
    $('installSource').onchange = event => run('installSource', [event.target.value])
  }

  async function act(action) {
    message('')
    if (action === 'compat') {
      const release = state.setup.version
      $('transferInfo').hidden = false
      text('transferInfo', t('checking'))
      try {
        const result = await call('setupCompatibility')
        if (release === state.setup.version && release === result.version) {
          compatibility = result
          render(state)
        }
      } catch (err) { text('transferInfo', t(err.message)) }
      return
    }
    if (action === 'install') setBusy(true)
    try {
      await call('setupAction', action)
      if (action === 'install') {
        $('clientTools').hidden = true
        $('manageDesktop').setAttribute('aria-expanded', 'false')
        await run('', [], 'home')
      }
      if (action === 'cancel') compatibility = null
    } catch (err) {
      if (action === 'install' || action === 'focus') await run('', [], 'home')
      if (state?.setup?.error === err.message && state.setup.verificationDetail) {
        message(errorText(state.setup, t), true)
        return
      }
      const known = ['busy', 'refresh', 'envPending', 'defaultsFailed', 'updateConflict', 'updatePolicyFailed', 'settingsChanged']
      message(t(Object.hasOwn(copy, err.message) || known.includes(err.message)
        ? err.message : 'installerFailed'), true)
    } finally {
      if (action === 'install') setBusy(false)
    }
  }

  function render(model) {
    state = model
    const job = model.setup
    const { phase, version, size, received, speed } = job
    const missing = !state.exe
    const running = state.state === 'running'
    const same = state.version === version
    const locked = ['verifying', 'installing'].includes(phase)
    const downloading = phase === 'downloading'
    const canInstall = ['ready', 'cached'].includes(phase)
    const active = locked || downloading || phase === 'checking'
    const paused = phase === 'paused' || job.resumable
    const name = missing ? canInstall ? 'installDesktop' : paused ? 'resume' : downloading ? 'fetching'
      : phase === 'failed' ? 'retryDownload' : 'downloadInstall' : running ? 'focusDesktop' : 'launch'
    const start = $('start')
    if (missing) {
      text('state', t(phase === 'ready' ? 'verified' : phase === 'cached' ? 'cached' : phase === 'paused' ? 'paused'
        : downloading ? 'fetching' : 'missing'))
      $('state').dataset.state = canInstall ? 'ready' : 'missing'
    }
    text('startText', t(phase === 'installing' ? 'installing' : phase === 'verifying' ? 'verifying' : name))
    start.disabled = state.state === 'unknown' || locked || (missing && active)
    start.onclick = () => {
      if (!missing) return running ? act('focus') : run('start')
      return act(canInstall ? 'install' : paused ? 'resume' : 'download')
    }
    $('select').disabled = locked
    $('installSource').value = state.installSource
    $('installSource').disabled = active
    const manage = $('manageDesktop')
    manage.title = t('manageDesktop')
    manage.setAttribute('aria-label', t('manageDesktop'))
    for (const b of document.querySelectorAll('[data-setup]')) {
      const key = b.dataset.setup
      b.hidden = missing && ['directory', 'apps'].includes(key)
      b.disabled = active && ['check', 'local'].includes(key)
      if (key === 'check') b.textContent = t(missing ? 'checkRelease' : 'checkDesktop')
    }
    const panel = $('transfer')
    panel.hidden = phase === 'idle' || phase === 'finished' ||
      (phase === 'cached' && same && $('clientTools').hidden)
    if (panel.hidden) return
    const progressOnly = downloading && panel.dataset.phase === phase && panel.lang === document.documentElement.lang
    panel.lang = document.documentElement.lang
    panel.dataset.phase = phase
    const titles = {
      checking: 'checkInstaller', available: missing ? 'availableRelease' : same ? 'sameRelease' : 'newRelease',
      paused: 'paused', downloading: 'downloading', verifying: 'verifying', ready: 'verified', cached: 'cached',
      installing: 'installing', failed: 'stopped',
    }
    text('transferTitle', t(titles[phase]) + (version ? '  ·  v' + version : '') + (job.source ? '  ·  ' + t(job.source === 'github' ? 'fromGithub' : 'fromOfficial') : ''))
    const bar = $('transferBar')
    bar.hidden = !downloading && !paused
    bar.value = size ? (received || 0) / size : 0
    text('transferSize', !size ? '' : bar.hidden ? mb(size) : mb(received || 0) + ' / ' + mb(size) + '  ·  ' + Math.floor(bar.value * 100) + '%')
    let info = job.error ? errorText(job, t) : ''
    if (downloading && speed) {
      const time = Math.ceil((size - received) / speed)
      info = (speed < 1048576 ? Math.ceil(speed / 1024) + ' KiB' : mb(speed)) + '/s  ·  ' + t('remaining') + ' ' +
        (time < 60 ? time + ' ' + t('seconds') : Math.ceil(time / 60) + ' ' + t('minutes'))
    }
    if (canInstall || phase === 'installing') info = t('installHelp')
    if (canInstall && running) info = t('quitBeforeInstall')
    if (progressOnly) {
      text('transferInfo', info)
      $('transferInfo').hidden = !info
      return
    }
    const buttons = $('transferActions')
    buttons.replaceChildren()
    function add(label, action, primary = false, disabled = false) {
      const button = document.createElement('button')
      button.textContent = t(label)
      button.disabled = disabled
      button.dataset.command = action
      if (primary) button.className = 'primary'
      button.onclick = () => act(action)
      buttons.append(button)
    }
    if (downloading) add('pause', 'pause')
    if (paused && !missing) add('resume', 'resume', true)
    if (phase === 'available' && !missing) add(same ? 'reinstall' : 'updateDesktop', 'download', true)
    if (phase === 'failed' && !paused && !missing) add('retryDownload', job.error === 'badRelease' ? 'check' : 'download')
    if (canInstall && !missing) add('startSetup', 'install', true, running || state.state === 'unknown')
    if (canInstall) add('cache', 'cache')
    if (!missing && !same && (phase === 'available' || canInstall)) {
      if (compatibility?.version === version) {
        const desc = compatibility.toolkit ? t('compatible') + ' · Toolkit v' + compatibility.toolkit : t('incompatibleToolkit')
        info += (info ? '  ' : '') + desc
      } else add('compat', 'compat')
    }
    if (!locked) add(canInstall ? 'removeSetup' : paused || downloading ? 'stopDownload' : 'dismissSetup', 'cancel')
    text('transferInfo', info)
    $('transferInfo').hidden = !info
  }

  return { copy, macCopy, bind, render, errorText }
})()
