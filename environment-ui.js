'use strict'

;(() => {
  const api = window.pluginApi
  const get = id => document.getElementById('env-' + id)
  const dialog = get('dialog')
  const labels = {
    ready: ['已就绪', '依赖布局一致，支持插件热更新。'],
    missing: ['未配置', '创建工作区配置并安装插件依赖。'],
    legacy: ['建议迁移', '使用 hoisted 可避免切换插件版本后仍加载旧文件。'],
    mismatch: ['布局不一致', '修改布局后需要重新安装插件依赖。'],
    incomplete: ['需要修复', '缺少依赖或安装记录，请重新安装。'],
    invalid: ['配置异常', '请编辑配置或恢复默认值。'],
  }
  const actions = {
    migrate: ['一键迁移', '切换到 hoisted，保留其他工作区设置。'],
    edit: ['编辑配置', '修改 pnpm-workspace.yaml 后将重新安装依赖。'],
    reset: ['恢复默认', '当前工作区配置将替换为以下默认值。'],
    reinstall: ['重新安装', '按当前配置重新安装依赖，已有锁文件将保持不变。'],
    restore: ['恢复所选备份', '恢复所选时点的工作区配置和依赖，当前环境将另行备份。'],
  }
  let data, request, message, working = false, generation = 0

  /** Keep the last result visible across language changes. */
  function report(key, error = false, detail = '') {
    message = { key, error, detail }
    const box = get('message')
    box.hidden = !key
    box.className = 'msg ' + (error ? 'err' : 'ok')
    box.textContent = key ? t(key) + (detail ? ' ' + detail : '') : ''
  }

  function lock(active) {
    working = active
    for (const button of document.querySelectorAll('#pane-environment button')) button.disabled = active
  }

  function listBackups() {
    const history = get('history')
    const selected = history.value
    const count = data.backups.length
    get('backup-summary').textContent = count ? t('共 {0} 份备份', count) : t('首次维护前自动备份。')
    get('manage').disabled = working || !count
    history.replaceChildren()
    for (const backup of data.backups) {
      const time = new Date(backup.time).toLocaleString(document.documentElement.lang)
      const suffix = backup.compatible ? '' : ' · ' + t('插件清单已变更')
      const option = new Option(time + ' · ' + (backup.layout || '—') + suffix, backup.id)
      option.disabled = !backup.compatible
      history.add(option)
    }
    if (data.backups.some(item => item.compatible && item.id === selected)) history.value = selected
    get('restore').disabled = working || !history.value
  }

  function render() {
    if (message) report(message.key, message.error, message.detail)
    if (!data) return
    const [label, hint] = labels[data.state]
    for (const key of ['kernel', 'node', 'pnpm', 'dir']) get(key).textContent = data[key] || '—'
    get('configured').textContent = data.configured || t('未指定')
    get('actual').textContent = data.actual || t('未检测到')
    get('state').textContent = t(label)
    get('state').dataset.state = data.state
    get('nav').classList.toggle('env-alert', data.state !== 'ready')
    get('hint').textContent = data.error ? t(data.error) : t(hint)
    get('count').textContent = t('清单内有 {0} 个插件，缺失 {1} 个。', data.count, data.missing.length)
    const migrate = get('migrate')
    migrate.hidden = data.state === 'ready' || data.state === 'invalid'
    migrate.textContent = t(data.state === 'missing' ? '创建默认配置' : data.configured === 'hoisted' ? '修复布局' : '一键迁移')
    get('reinstall').disabled = working || data.state === 'invalid'
    listBackups()
    if (request) describe(request.action)
  }

  /** Ignore slower reads started before a newer request. */
  async function refresh(clear = false) {
    const current = ++generation
    if (clear) report('')
    try {
      const status = await api.environmentStatus()
      if (generation !== current) return
      if (status.failure) throw new Error(status.failure)
      data = status
      lock(!!status.phase)
      if (status.phase) {
        report(status.phase)
        setTimeout(() => { if (current === generation) void refresh() }, 1200)
      } else if (status.pending) report('上次维护未完成，请重启应用恢复备份。', true)
      render()
    } catch (error) {
      if (current !== generation) return
      lock(true)
      get('refresh').disabled = false
      report('检测失败', true, error.message)
    }
  }

  function describe(action) {
    get('title').textContent = t(action === 'migrate' ? get('migrate').textContent : actions[action][0])
    get('note').textContent = t(actions[action][1])
    if (action === 'restore') get('note').textContent += ' ' + get('history').selectedOptions[0].textContent
  }

  /** The only editable document is the current profile's pnpm workspace. */
  function open(action) {
    if (!data || working) return
    request = { action, revision: data.revision }
    if (action === 'restore') request.id = get('history').value
    describe(action)
    const yaml = get('yaml')
    yaml.hidden = action === 'restore'
    yaml.readOnly = action !== 'edit'
    yaml.value = action === 'reset' ? data.defaults : action === 'migrate' ? data.proposed : data.text ?? data.defaults
    get('online').checked = false
    get('network').style.display = action === 'restore' ? 'none' : ''
    dialog.showModal()
  }

  get('cancel').onclick = () => dialog.close()
  dialog.onclose = () => { request = null }
  get('confirm').onclick = async () => {
    const payload = { ...request, online: get('online').checked }
    if (payload.action === 'edit') payload.text = get('yaml').value
    generation++
    dialog.close()
    lock(true)
    report('正在维护插件环境')
    try {
      const result = await api.environmentApply(payload)
      if (result.ok) {
        report('插件环境已更新，内核已重启。')
        void refreshPlugins()
      } else report(result.restored ? '操作失败，已恢复原环境。' : '操作失败', true, result.error)
    } catch (error) { report('操作失败', true, error.message) }
    await refresh()
  }

  for (const action of Object.keys(actions)) get(action).onclick = () => open(action)
  for (const [id, target] of [['open', 'profile'], ['folder', 'backups']]) {
    get(id).onclick = async () => {
      const error = await api.environmentOpen(target)
      if (error) report('操作失败', true, error)
    }
  }
  get('manage').onclick = () => {
    get('backups').hidden = !get('backups').hidden
    get('manage').setAttribute('aria-expanded', String(!get('backups').hidden))
  }
  get('refresh').onclick = () => { void refresh(true) }
  get('nav').addEventListener('click', () => { if (!working) void refresh() })
  window.addEventListener('desktop-language-change', render)
  api.onEnvironmentProgress(phase => report(phase))
  lock(true)
  void refresh()
})()
