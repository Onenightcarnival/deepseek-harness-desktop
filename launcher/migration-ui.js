'use strict'

window.migrationView = (() => {
  const copy = {
    migration: ['旧版迁移', 'Migration'], showMigration: ['显示「旧版迁移」页签', 'Show Migration in the sidebar'],
    scanning: ['正在检查旧版配置和工作区会话…', 'Checking legacy settings and workspace sessions…'],
    source: ['旧版桌面壳', 'Legacy shell'], destination: ['官方客户端', 'Official Desktop'],
    scanSummary: ['工作区会话', 'Workspace sessions'],
    'agent-default-model': ['默认模型', 'Default model'], 'llm-pi-ai': ['自定义模型服务', 'Custom model providers'],
    'llm-deepseek': ['DeepSeek 模型', 'DeepSeek models'], 'llm-openai': ['OpenAI 模型', 'OpenAI models'],
    'llm-anthropic': ['Anthropic 模型', 'Anthropic models'], goal: ['目标模式', 'Goal mode'],
    'agent-preset-registry': ['智能体预设', 'Agent presets'], 'compaction-basic': ['上下文压缩', 'Context compaction'],
    migrating: ['正在备份并迁移，请保持官方客户端关闭…', 'Backing up and migrating. Keep Desktop closed…'],
    restoring: ['正在恢复备份，请保持官方客户端关闭…', 'Restoring backup. Keep Desktop closed…'],
    failed: ['无法读取', 'Unreadable'], missingFile: ['文件缺失', 'Missing files'],
    noIndex: ['未找到可读取的工作区索引。', 'No readable workspace index found.'],
    shared: ['历史会话与工作区共用原目录，无需复制。', 'Sessions and workspaces already share the same home.'],
    autoMissing: ['个会话依赖未启用的 Auto Review。', 'session(s) require the inactive Auto Review integration.'],
    autoActive: ['个会话使用 Auto Review，插件已登记。', 'session(s) use Auto Review. The plugin is registered.'],
    models: ['模型与服务商', 'Models and providers'], mcp: ['MCP 服务', 'MCP servers'], agent: ['Agent 设置', 'Agent settings'],
    skills: ['停用技能', 'Disabled skills'], toolkit: ['Toolkit 偏好', 'Toolkit preferences'],
    hiddenSidebarPanels: ['隐藏的侧栏面板数', 'Hidden sidebar panels'], general: ['启动偏好', 'Startup preferences'],
    proxy: ['网络代理', 'Network proxy'], patch: ['模型、MCP 与 Agent 配置', 'Model, MCP and agent settings'],
    tls: ['旧版证书、跳过 TLS 验证及未保存的密码不导入', 'Custom CA, TLS bypass and unsaved passwords are excluded'],
    unreadable: ['已跳过', 'Skipped'], existing: ['已存在', 'Present'], same: ['相同', 'Identical'],
    new: ['可导入', 'Available'], different: ['版本不同，保留现有版本', 'Different version, keeping installed'],
    conflictLabel: ['存在差异', 'Different'], manualStatus: ['需手动处理', 'Manual action required'],
    archiveHint: ['找不到可验证的离线包。请在「插件管理 → 从 .tgz 安装」中选择原安装包。', 'No verified archive found. Choose the original package in Plugins → Install .tgz.'],
    folderHint: ['找不到可验证的目录。请在「插件管理 → 链接本地目录」中选择插件目录。', 'No verified folder found. Select the plugin folder in Plugins → Link folder.'],
    archiveReady: ['本地离线包 · 将复制到启动器缓存后安装', 'Local archive · Copy to the Launcher cache and install'],
    folderReady: ['本地目录 · 保持链接，目录中的后续修改会影响插件', 'Local folder · Changes in the linked folder affect this plugin'],
    exclusiveStatus: ['与已装插件互斥', 'Conflicting installation'],
    sourceValue: ['旧版', 'Legacy'], targetValue: ['当前', 'Current'], on: ['开启', 'On'], off: ['关闭', 'Off'],
    diffHelp: ['仅迁移勾选项。勾选差异项会采用旧版对应设置，其他配置保留。密钥和命令参数不显示。', 'Only selected items are imported. Selecting a difference uses the legacy setting. Secrets and command arguments are hidden.'],
    pluginHelp: ['只安装缺失的插件。请核对包名和版本，仅导入可信来源。', 'Only missing plugins are installed. Check names and versions and import only trusted sources.'],
    noneFound: ['未找到可迁移的旧版配置。', 'No legacy settings found.'],
    selectCount: ['已选择', 'Selected'], review: ['预览迁移', 'Review changes'], applyMigration: ['备份并迁移', 'Back up and migrate'],
    cancel: ['取消', 'Cancel'], backupTitle: ['最近一次迁移', 'Latest migration'], restoreBackup: ['恢复备份', 'Restore backup'],
    backupHelp: ['写入前自动生成本机加密备份。迁移期间请勿启动客户端。', 'An encrypted local backup is created before writing. Keep Desktop closed during migration.'],
    trust: ['我已核对并信任所选来源，同意应用以上变更。', 'I trust the selected sources and approve these changes.'],
    mcpNote: ['已启用的 MCP 服务可运行本地命令或连接外部服务。请在旧版配置中核对命令和凭据。', 'Enabled MCP servers may run commands or connect to external services. Review commands and credentials in the legacy profile.'],
    trayNote: ['关闭托盘图标会一并关闭启动、最小化和关闭时隐藏到托盘的选项。', 'Turning off the tray also disables start, minimize and close to tray.'],
    plannedVersion: ['将安装', 'Will install'],
    autoRisk: ['我同意启用实验性 Auto Review。此模式具有完整主机访问权限。', 'I agree to enable experimental Auto Review with full host access.'],
    wakeNote: ['保持唤醒将覆盖由启动器启动的客户端整个运行期间，包括空闲时间。', 'Sleep prevention covers the entire Desktop process launched here, including idle time.'],
    restoreNote: ['恢复本次迁移前的设置，撤销本次新增的停用技能和插件。检测到后续修改时将停止恢复。', 'Restore the prior settings and remove disabled skills and plugins added by this migration. Later edits prevent restoration.'],
    restoreRisk: ['移除 Auto Review 会使仍使用该模式的会话无法恢复。请先将相关会话切换到其他权限模式。', 'Removing Auto Review prevents sessions using it from resuming. Switch those sessions to another permission mode first.'],
    migrated: ['迁移完成。下次启动客户端时加载新配置。', 'Migration complete. Desktop loads the settings on its next launch.'],
    restored: ['已恢复迁移前的配置。', 'Previous configuration restored.'],
    reverted: ['迁移失败，已回退本次变更。', 'Migration failed. Changes were rolled back.'],
    pendingRestore: ['上次操作未完成。请保持客户端关闭并恢复备份。', 'An operation was interrupted. Keep Desktop closed and restore the backup.'],
    backupChanged: ['目标已被再次修改，为保留这些更改，恢复已停止。', 'The target changed after migration. Restoration stopped to preserve later edits.'],
    invalidBackup: ['无法读取本机备份。', 'Cannot read the local backup.'],
    stale: ['配置或版本已变化，请刷新后重新选择。', 'Settings or versions changed. Refresh and select again.'],
    trayRequired: ['请同时启用托盘，或取消依赖托盘的选项。', 'Enable the tray or deselect the options that require it.'],
    confirmRisk: ['请确认所选的权限和配置变更。', 'Confirm the selected permissions and changes.'],
    restoreFailed: ['恢复未完成，请检查插件环境后重试。', 'Restore incomplete. Check plugins and retry.'],
    unsafePath: ['检测到不支持的链接或路径。', 'Unsupported link or path.'],
    retryScan: ['重新扫描', 'Rescan'],
    migrationFailed: ['迁移操作失败，请检查配置并重新扫描。', 'Migration failed. Check settings and rescan.'],
    buildBlocked: ['pnpm 拦截了依赖构建脚本，请在「插件环境」中核对构建策略。', 'pnpm blocked dependency builds. Check the policy in Plugin environment.'],
    installFailed: ['插件安装或登记失败。', 'Plugin installation or activation failed.'],
    incompatible: ['官方客户端拒绝安装，请检查插件版本和平台兼容性。', 'Desktop rejected the plugin. Check version and platform compatibility.'],
    networkFailure: ['下载失败，请检查网络、代理和包来源。', 'Download failed. Check the network, proxy and package source.'],
    filesBusy: ['文件被占用或无写入权限。', 'Files are locked or not writable.'],
    sshNoBuild: ['使用 JavaScript 实现，本次安装跳过构建脚本。', 'Use the JavaScript implementation and skip install scripts for this package.'],
  }
  function el(tag, cls, text) {
    const node = document.createElement(tag)
    if (cls) node.className = cls
    if (text != null) node.textContent = text
    return node
  }

  function button(text, action, primary = false) {
    const b = el('button', primary ? 'primary' : '', text)
    b.type = 'button'
    b.onclick = action
    return b
  }

  function render({ scan, state, guard, t, run, result, key }) {
    const page = document.getElementById('migration')
    const root = el('div', 'migrationScroll')
    page.append(root)
    const { rows, stats, warnings, backup } = scan
    const title = r => ['general', 'toolkit', 'proxy', 'agent', 'models'].includes(r.group) ? t(r.label) : r.label
    const value = v => typeof v === 'boolean' ? t(v ? 'on' : 'off') : ['none', 'system'].includes(v) ? t(v) : v
    const labels = { conflict: 'conflictLabel', exclusive: 'exclusiveStatus', manual: 'manualStatus' }
    const tag = r => t(labels[r.status] || r.status)
    const selected = new Set()
    const chosen = () => rows.filter(r => selected.has(r.id))
    const summary = el('span', 'grow')
    const go = button(t('review'), () => confirm(false), true)
    const update = () => {
      go.disabled = !!guard || !selected.size || !!backup?.pending
      const available = rows.filter(r => ['new', 'conflict'].includes(r.status)).length
      summary.textContent = t('selectCount') + '  ' + selected.size + ' / ' + available
    }
    const alert = (text, error) => root.append(el('div', 'migrationNote' + (error ? ' warn' : ''), text))
    const route = el('article', 'route')
    for (const [name, profile] of [['source', 'profiles/web'], ['destination', 'profiles/desktop']]) {
      if (name === 'destination') route.append(el('span', 'transfer', '→'))
      const card = el('div')
      card.append(el('strong', '', t(name)), el('code', '', profile))
      route.append(card)
    }
    root.append(route)
    if (result?.failed) {
      const d = result.diagnostic
      alert([t(result.pending ? 'pendingRestore' : 'reverted'), result.failedPlugin, t(d.reason),
        d.code, d.builds?.join(', '), d.operation].filter(Boolean).join(' · '), true)
    }
    else if (key === 'migrationApply') alert(t('migrated'))
    else if (key === 'migrationRestore') alert(t('restored'))
    if (guard) alert(t(guard), true)
    if (backup) {
      const panel = el('div', 'row migrationBackup')
      const restore = button(t('restoreBackup'), () => confirm(true))
      restore.disabled = !!guard
      const date = new Date(backup.time).toLocaleString(state.zh ? 'zh-CN' : 'en-US')
      panel.append(el('span', 'grow', t('backupTitle') + ' · ' + date), restore)
      root.append(panel)
      if (backup.pending && !result?.failed) alert(t('pendingRestore'), true)
    }
    const info = el('article', 'sessionCheck')
    info.append(el('strong', '', t('scanSummary') + ' · ' + stats.total))
    info.append(el('p', '', stats.noIndex ? t('noIndex') : t('shared')))
    if (stats.failed || stats.missing) {
      info.append(el('div', 'warning', t('failed') + ' ' + stats.failed + ' · ' + t('missingFile') + ' ' + stats.missing))
    }
    if (stats.auto) info.append(el('div', stats.autoActive ? 'ok' : 'warning', stats.auto + ' ' + t(stats.autoActive ? 'autoActive' : 'autoMissing')))
    root.append(info)
    if (warnings.length) alert(t('unreadable') + ' · ' + warnings.map(t).join(' / '), true)
    root.append(el('p', 'migrationHelp', t(rows.length ? 'diffHelp' : 'noneFound')))
    function line(item, editable) {
      const row = el(editable ? 'label' : 'div', 'migrationRow')
      const content = el('div', 'grow')
      content.append(el('strong', '', title(item)))
      const details = []
      if (item.from != null) {
        const planned = item.group === 'plugins' && item.status === 'new'
        details.push(t(planned ? 'plannedVersion' : 'sourceValue') + ' · ' + value(item.from))
      }
      if (item.to != null) details.push(t('targetValue') + ' · ' + value(item.to))
      if (details.length) content.append(el('small', '', details.join('  /  ')))
      if (item.localSource) content.append(el('small', '', t(item.localSource + (item.status === 'new' ? 'Ready' : 'Hint'))))
      if (item.skipBuild && item.status === 'new') content.append(el('small', '', t('sshNoBuild')))
      if (editable) {
        const box = el('input')
        box.type = 'checkbox'
        box.disabled = !['new', 'conflict'].includes(item.status) || !!backup?.pending
        box.onchange = () => {
          if (box.checked) selected.add(item.id)
          else selected.delete(item.id)
          update()
        }
        row.append(box)
      }
      row.append(content, el('span', 'migrationTag ' + item.status, tag(item)))
      return row
    }
    for (const group of ['plugins', 'models', 'mcp', 'agent', 'toolkit', 'skills', 'proxy', 'general']) {
      const items = rows.filter(r => r.group === group)
      if (!items.length) continue
      const list = el('article', 'migrationGroup')
      const heading = el('h3', '', t(group))
      heading.append(el('small', '', '  ·  ' + items.length))
      root.append(heading)
      if (group === 'plugins') root.append(el('p', 'migrationHelp', t('pluginHelp')))
      list.append(...items.map(r => line(r, true)))
      root.append(list)
    }
    const actions = el('div', 'row migrationActions')
    actions.append(summary, button(t('retryScan'), () => run(null)), go)
    if (rows.length) page.append(actions)
    update()

    function confirm(restore) {
      const dialog = document.getElementById('migrationConfirm')
      const items = restore ? [] : chosen()
      const submit = button(t(restore ? 'restoreBackup' : 'applyMigration'), () => {
        dialog.close()
        if (restore) run('migrationRestore', [backup.id, backup.autoReview])
        else run('migrationApply', [{ token: scan.token, ids: [...selected], confirmed: true, autoConfirmed: auto }])
      }, true)
      const auto = items.some(r => r.risk === 'autoReview')
      const checks = []
      function requireCheck(text) {
        const label = el('label', 'riskCheck')
        const box = el('input')
        box.type = 'checkbox'
        checks.push(box)
        submit.disabled = true
        box.onchange = () => { submit.disabled = !checks.every(c => c.checked) }
        label.append(box, el('span', '', t(text)))
        dialog.append(label)
      }
      dialog.replaceChildren(el('h2', '', t(restore ? 'restoreBackup' : 'review')))
      dialog.append(el('p', '', t(restore ? 'restoreNote' : 'backupHelp')))
      const entries = el('div', 'reviewItems')
      entries.append(...items.map(r => line(r, false)))
      if (items.length) dialog.append(entries)
      if (items.some(r => r.label === 'keepAwake' && r.from)) dialog.append(el('p', '', t('wakeNote')))
      if (items.some(r => r.label === 'trayIcon' && !r.from)) dialog.append(el('p', '', t('trayNote')))
      if (items.some(r => r.group === 'mcp')) dialog.append(el('p', '', t('mcpNote')))
      if (items.some(r => r.risk || r.status === 'conflict')) requireCheck('trust')
      if (auto) requireCheck('autoRisk')
      if (restore && backup.autoReview) requireCheck('restoreRisk')
      const buttons = el('div', 'row')
      buttons.append(button(t('cancel'), () => dialog.close()), submit)
      dialog.append(buttons)
      dialog.showModal()
    }
  }
  return { copy, render }
})()
