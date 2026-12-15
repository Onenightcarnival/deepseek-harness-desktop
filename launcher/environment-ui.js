'use strict'

window.environmentView = (() => {
  const copy = {
    environment: ['插件环境', 'Plugin environment'],
    envRuntime: ['运行环境', 'Runtime'], envConfigured: ['配置布局', 'Configured layout'],
    envActual: ['实际布局', 'Installed layout'], envPlugins: ['插件数 / 缺失', 'Plugins / Missing'],
    envReady: ['已就绪', 'Ready'], envMissing: ['未配置工作区', 'Workspace missing'],
    envMismatch: ['布局不一致', 'Layout mismatch'], envLegacy: ['建议迁移到 hoisted', 'Consider hoisted layout'],
    envIncomplete: ['依赖不完整', 'Incomplete install'], envInvalid: ['配置异常', 'Invalid workspace'],
    envPolicy: ['允许所有依赖执行构建脚本', 'Allow all dependency build scripts'],
    envRisk: ['高风险。开启后，当前和未来的直接及间接依赖可在安装时执行本机代码。仅信任个别依赖时，请在 YAML 中使用 allowBuilds。', 'High risk. Current and future dependencies can run local code during installation. Use allowBuilds in YAML to trust individual packages.'],
    envScope: ['仅影响官方 desktop 工作区。切换开关会备份并保存配置，不会立即运行脚本。', 'Only affects the desktop workspace. Toggling backs up and saves the file without running scripts.'],
    envEdit: ['编辑配置', 'Edit YAML'], envReset: ['恢复默认', 'Reset to defaults'], envMigrate: ['切换到 hoisted', 'Use hoisted'],
    envReinstall: ['重装依赖', 'Reinstall'], envBackups: ['环境备份', 'Environment backups'],
    envFolder: ['备份目录', 'Backup folder'], envRestore: ['恢复备份', 'Restore backup'],
    envConfig: ['仅配置', 'Config only'], envFull: ['配置与依赖', 'Config and dependencies'],
    envIncompatible: ['清单或布局不兼容', 'Incompatible manifest or layout'], envNoBackup: ['首次维护前自动备份。', 'A backup is created before each change.'],
    envConfirm: ['确认应用', 'Apply changes'], envRecover: ['恢复中断的维护', 'Recover interrupted operation'],
    envPending: ['插件环境维护未完成，请在「插件环境」中恢复备份。', 'Maintenance was interrupted. Recover the backup in Plugin environment.'],
    envWorking: ['正在维护插件环境，请保持官方客户端关闭…', 'Updating the workspace. Keep Desktop closed…'],
    envOnline: ['允许联网补齐依赖', 'Allow downloads of missing dependencies'],
    envEditNote: ['保存前自动备份。更换布局时会重装依赖。仅输入可信配置。', 'The current settings will be backed up. Layout changes reinstall dependencies. Only enter trusted configuration.'],
    envInstallNote: ['使用官方 CLI 重装，保留已有锁文件，跳过安装脚本。', 'Reinstall through the Desktop CLI with existing lockfile frozen and scripts skipped.'],
    envRestoreNote: ['当前配置会先备份。恢复完整环境时将同时切换依赖目录。', 'Current settings will be backed up. Full restoration also swaps the dependencies directory.'],
    envUpdated: ['工作区已更新。', 'Workspace updated.'], envRestored: ['已恢复原环境。', 'Previous environment restored.'],
    envFailed: ['维护失败，已恢复原环境。', 'Maintenance failed. Previous environment restored.'],
    envFailure: ['维护失败，请检查文件占用和写入权限。', 'Maintenance failed. Check file locks and write permissions.'],
    '配置文件过大或内容无效': ['配置文件过大或内容无效', 'Invalid workspace or file larger than 256 KiB'],
    '请检查 YAML 格式': ['请检查 YAML 格式及布尔值', 'Check YAML syntax and boolean values'],
    '不支持此依赖布局': ['不支持此依赖布局', 'Unsupported nodeLinker'],
    '自定义工作区路径需要手动维护': ['自定义工作区路径需要手动维护', 'Custom workspace paths require manual maintenance'],
    '环境已更改，请重新检测': ['环境已更改，请重新检测', 'Workspace changed. Refresh and retry.'],
    '无效的备份': ['无效的备份', 'Invalid backup'],
    '路径为符号链接，无法安全切换': ['路径为符号链接，无法安全切换', 'Symlinked paths cannot be swapped safely'],
  }
  function node(tag, text, cls) {
    const el = document.createElement(tag)
    if (text) el.textContent = text
    if (cls) el.className = cls
    return el
  }

  function errorText(key, t) {
    return Object.hasOwn(copy, key) || ['quitDesktop', 'initialize', 'refresh', 'invalidProfile', 'unknownProcess', 'stale'].includes(key)
      ? t(key) : t('envFailure')
  }

  function report({ key, result, t, message }) {
    if (key !== 'environmentApply' || result?.canceled) return message('')
    if (result.restored) return message([t('envFailed'), result.code].filter(Boolean).join(' '), true)
    message(t(result.recovered ? 'envRestored' : 'envUpdated'))
  }

  function render({ data, state, guard, t, run }) {
    const root = document.getElementById('environment')
    const blocked = !!guard || data.pending
    const apply = options => run('environmentApply', [{ revision: data.revision, ...options }])
    function button(key, click, disabled = blocked, cls) {
      const b = node('button', t(key), cls)
      b.disabled = disabled
      b.onclick = click
      return b
    }
    function row(...children) {
      const line = node('div', '', 'row')
      line.append(...children)
      return line
    }
    function metrics(items) {
      const grid = node('div', '', 'metrics')
      for (const [label, value] of items) {
        const cell = node('span')
        cell.append(node('small', t(label)), value || '—')
        grid.append(cell)
      }
      return grid
    }
    const dialog = document.getElementById('envDialog')
    function review(action, key, text, backup) {
      const restoring = action === 'restore' || action === 'recover'
      const note = restoring ? 'envRestoreNote' : action === 'reinstall' ? 'envInstallNote' : 'envEditNote'
      dialog.replaceChildren(node('h2', t(key)), node('p', t(note)))
      const editor = node('textarea')
      editor.value = text ?? ''
      editor.spellcheck = false
      editor.readOnly = action !== 'edit'
      editor.setAttribute('aria-label', 'pnpm-workspace.yaml')
      const online = node('input')
      online.type = 'checkbox'
      if (!restoring) {
        const label = node('label', '', 'riskCheck')
        label.append(online, t('envOnline'))
        dialog.append(editor, label)
      } else if (backup) dialog.append(node('p', backup.selectedOptions[0].text))
      const submit = button('envConfirm', () => {
        dialog.close()
        apply({ action, id: backup?.value, text: editor.value, online: online.checked })
      }, false, 'primary')
      dialog.append(row(button('cancel', () => dialog.close(), false), submit))
      dialog.showModal()
    }
    const status = 'env' + data.state[0].toUpperCase() + data.state.slice(1)
    root.replaceChildren()
    if (guard) root.append(node('p', t(guard), 'envWarn'))
    if (data.pending) {
      root.append(row(node('p', t('envPending'), 'grow envWarn'),
        button('envRecover', () => review('recover', 'envRecover'), !!guard)))
    }
    const runtime = node('article')
    runtime.append(row(node('strong', t('envRuntime'), 'grow'),
      button('open', () => run('profile'), !state.profile.initialized, 'link')))
    runtime.append(node('code', data.dir, 'envPath'))
    runtime.append(metrics([['Desktop', state.version], ['Node.js', data.node], ['pnpm', data.pnpm]]))
    root.append(runtime)
    const config = node('article')
    config.append(row(node('strong', 'pnpm-workspace.yaml', 'grow'),
      node('span', t(status), data.state === 'ready' ? 'healthy' : 'envWarn')))
    config.append(metrics([['envConfigured', data.configured], ['envActual', data.actual], ['envPlugins', data.count + ' / ' + data.missing.length]]))
    if (data.error || data.missing.length) config.append(node('p', data.error ? errorText(data.error, t) : data.missing.join(', '), 'envWarn'))
    const actions = row(
      button('envEdit', () => review('edit', 'envEdit', data.text ?? data.defaults)),
      button('envReset', () => review('reset', 'envReset', data.defaults)),
      button('envReinstall', () => review('reinstall', 'envReinstall', data.text ?? data.defaults), blocked || !!data.error),
    )
    actions.classList.add('envActions')
    if (data.configured !== 'hoisted' && !data.error) {
      actions.append(button('envMigrate', () => review('migrate', 'envMigrate', data.proposed), blocked, 'primary'))
    }
    config.append(actions)
    root.append(config)
    const policy = node('article', '', 'options')
    const label = node('label')
    const description = node('span', t('envPolicy'))
    description.append(node('code', 'dangerouslyAllowAllBuilds'))
    const toggle = node('input')
    toggle.id = 'allowAllBuilds'
    toggle.type = 'checkbox'
    toggle.setAttribute('role', 'switch')
    toggle.checked = data.allowAll
    toggle.disabled = blocked || !!data.error
    toggle.onchange = () => apply({ action: 'policy', enabled: toggle.checked })
    label.append(description, toggle)
    policy.append(label, node('p', t('envRisk'), 'envWarn'), node('p', t('envScope')))
    root.append(policy)
    const panel = node('article')
    panel.append(row(node('strong', t('envBackups'), 'grow'),
      button('envFolder', () => run('environmentFolder'), !data.backups.length, 'link')))
    if (!data.backups.length) panel.append(node('p', t('envNoBackup')))
    else {
      const select = node('select', '', 'grow')
      select.setAttribute('aria-label', t('envBackups'))
      for (const item of data.backups) {
        const date = new Date(item.time).toLocaleString(state.zh ? 'zh-CN' : 'en-US')
        const kind = item.configOnly ? 'envConfig' : 'envFull'
        const option = new Option(date + ' · ' + t(item.compatible ? kind : 'envIncompatible'), item.id)
        option.disabled = !item.compatible
        select.add(option)
      }
      select.value = data.backups.find(b => b.compatible)?.id || ''
      panel.append(row(select, button('envRestore', () => review('restore', 'envRestore', '', select), blocked || !select.value)))
    }
    root.append(panel)
  }
  return { copy, render, report, errorText }
})()
