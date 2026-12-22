'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const desktop = require('../launcher/desktop.js')
const { inspectDesktop, desktopHome } = require('./reference/desktop.js')
const pkg = require('../package.json')
const { preferences, chinese } = require('../launcher/preferences.js')
const { latestVersion, checkUpdate } = require('./reference/updates.js')
const { desktopSettings, setDesktopSetting, applyDesktopDefaults } = require('../launcher/desktop-settings.js')
const yaml = require('yaml')
const { configureUpdates } = require('../launcher/update-policy.js')

test('内置更新默认停用，版本源与界面恢复不影响其他配置', (t) => {
  const write = fixture(t)
  const home = path.dirname(write('anchor'))
  const client = { exe: write('client/DeepSeek Harness.exe'), resources: path.join(home, 'client/resources'), version: '0.3.0-rc.2' }
  const text = 'provider: generic\nurl: https://download.deepseek.com/dsh-desk/feeds/win-x64/\nchannel: stable\n'
  const source = write('client/resources/app-update.yml', text)
  const patch = write('profiles/desktop/cordis.patch.yml', '# keep\n- insert:\n    - id: original\n      name: example\n')
  const saved = source + '.launcher-disabled-' + client.version
  const read = () => fs.readFileSync(patch, 'utf8')
  configureUpdates(home, client, false)
  assert.equal(fs.readFileSync(saved, 'utf8'), text)
  assert.ok(!fs.existsSync(source))
  const first = read()
  assert.match(first, /# keep/)
  assert.equal(yaml.parse(first)[1].insert[0].id, 'dsh-launcher-update-settings')
  configureUpdates(home, client, false)
  assert.equal(read(), first)
  fs.writeFileSync(source, text)
  configureUpdates(home, client, false)
  assert.ok(!fs.existsSync(source))
  configureUpdates(home, client, true)
  assert.deepEqual(yaml.parse(read()), [{ insert: [{ id: 'original', name: 'example' }] }])
  assert.equal(fs.readFileSync(source, 'utf8'), text)
  assert.ok(!fs.existsSync(saved))
})

test('macOS 的内置更新保持开启，应用包和 desktop 配置保持原样', (t) => {
  const write = fixture(t)
  const home = path.dirname(write('anchor'))
  const resources = path.join(home, 'DeepSeek Harness.app/Contents/Resources')
  const client = { exe: write('DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness'), resources, version: '0.3.0-rc.4' }
  const text = 'provider: generic\nurl: https://download.deepseek.com/dsh-desk/feeds/mac-arm64/\nchannel: stable\n'
  const source = write('DeepSeek Harness.app/Contents/Resources/app-update.yml', text)
  configureUpdates(home, client, true)
  assert.deepEqual(fs.readdirSync(resources), ['app-update.yml'])
  assert.equal(fs.readFileSync(source, 'utf8'), text)
  assert.ok(!fs.existsSync(path.join(home, 'profiles')))
})

test('更新策略不替换未知来源、冲突备份或用户同名配置', (t) => {
  const write = fixture(t)
  const home = path.dirname(write('anchor'))
  const client = { exe: write('client/DeepSeek Harness.exe'), resources: path.join(home, 'client/resources'), version: '0.3.0-rc.2' }
  const source = write('client/resources/app-update.yml', 'url: https://example.org/')
  const patch = write('profiles/desktop/cordis.patch.yml', '[]')
  const change = () => configureUpdates(home, client, false)
  assert.throws(change, /updateConflict/)
  assert.equal(fs.readFileSync(patch, 'utf8'), '[]')
  const official = 'provider: generic\nurl: https://download.deepseek.com/dsh-desk/feeds/win-x64/'
  fs.writeFileSync(source, official)
  const saved = write('client/resources/app-update.yml.launcher-disabled-0.3.0-rc.2', 'other')
  assert.throws(change, /updateConflict/)
  assert.equal(fs.readFileSync(saved, 'utf8'), 'other')
  fs.unlinkSync(saved)
  fs.writeFileSync(patch, '- insert: [{ id: dsh-launcher-update-settings, name: user-entry }]')
  assert.throws(change, /updateConflict/)
  assert.equal(fs.readFileSync(source, 'utf8'), official)
})

test('官方客户端菜单与日志独立，保留账号配置、注释和已有通知策略', (t) => {
  const write = fixture(t)
  const home = path.dirname(write('anchor'))
  const file = write('profiles/desktop/cordis.patch.yml', [
    '# keep settings', '- id: ui-settings-account', '  config: { step: 2, usage: compact }',
    '- id: ui-account-notifications', '  disabled: true',
    '- id: session-log-deepseek', '  config: { enabled: false, maxBytes: 50000 }',
    '- id: unrelated', '  config: { env: !!js env.EXAMPLE }', '',
  ].join('\n'))
  const first = desktopSettings(home)
  assert.equal(first.accountMenu, false)
  assert.equal(first.pendingDefaults, true)
  assert.equal(first.sessionLog, false)
  setDesktopSetting(home, 'accountMenu', false, first.revision)
  assert.equal(desktopSettings(home).accountMenu, false)
  assert.throws(() => setDesktopSetting(home, 'sessionLog', true, first.revision), /settingsChanged/)
  setDesktopSetting(home, 'accountMenu', true, desktopSettings(home).revision)
  assert.equal(desktopSettings(home).sessionLog, false)
  setDesktopSetting(home, 'sessionLog', true, desktopSettings(home).revision)
  const result = fs.readFileSync(file, 'utf8')
  assert.match(result, /# keep settings/)
  assert.match(result, /!!js env.EXAMPLE/)
  const rows = yaml.parse(result, { logLevel: 'silent' })
  assert.deepEqual(rows[0].config, { step: 2, usage: 'compact' })
  assert.equal(rows[1].disabled, true)
  assert.deepEqual(rows[2].config, { enabled: true, maxBytes: 50000 })
})

test('空配置只写入指定字段，主目录覆盖、重复行和损坏文件不改写', (t) => {
  const write = fixture(t)
  const home = path.dirname(write('anchor'))
  const key = 'profiles/desktop/cordis.patch.yml'
  const apply = (name, value) => setDesktopSetting(home, name, value, desktopSettings(home).revision)
  assert.equal(desktopSettings(home).sessionLog, false)
  apply('sessionLog', false)
  assert.deepEqual(yaml.parse(fs.readFileSync(path.join(home, key), 'utf8')), [{ id: 'session-log-deepseek', config: { enabled: false } }])
  apply('accountMenu', false)
  assert.equal(yaml.parse(fs.readFileSync(path.join(home, key), 'utf8')).filter(r => r.disabled).length, 2)
  apply('accountMenu', true)
  assert.ok(!fs.readFileSync(path.join(home, key), 'utf8').includes('ui-account-notifications'))
  write('cordis.patch.yml', '- id: session-log-deepseek\n  config: { enabled: true }\n')
  assert.equal(desktopSettings(home).sessionLog, null)
  assert.throws(() => apply('sessionLog', false), /settingsLocked/)
  assert.throws(() => apply('other', true), /settingsLocked/)
  for (const bad of ['- id: ui-settings-account\n- id: ui-settings-account\n', '[broken']) {
    const file = write(key, bad)
    assert.throws(() => apply('accountMenu', false), /settingsLocked/)
    assert.equal(fs.readFileSync(file, 'utf8'), bad)
  }
})

test('首次启动前同时关闭账号菜单、通知和上传，保留用户后续选择', (t) => {
  const write = fixture(t)
  const home = path.dirname(write('anchor'))
  const dir = path.join(home, 'profiles/desktop')
  const file = path.join(dir, 'cordis.patch.yml')
  const before = desktopSettings(home)
  assert.equal(before.accountMenu, false)
  assert.equal(before.sessionLog, false)
  assert.ok(!fs.existsSync(dir))
  applyDesktopDefaults(home)
  assert.deepEqual(fs.readdirSync(dir), ['cordis.patch.yml'])
  const rows = yaml.parse(fs.readFileSync(file, 'utf8'))
  assert.equal(rows.find(r => r.id === 'ui-settings-account').disabled, true)
  assert.equal(rows.find(r => r.id === 'ui-account-notifications').disabled, true)
  assert.equal(rows.find(r => r.id === 'session-log-deepseek').config.enabled, false)
  assert.equal(desktopSettings(home).pendingDefaults, false)
  for (const key of ['accountMenu', 'sessionLog']) setDesktopSetting(home, key, true, desktopSettings(home).revision)
  const enabled = fs.readFileSync(file, 'utf8')
  applyDesktopDefaults(home)
  assert.equal(fs.readFileSync(file, 'utf8'), enabled)
  assert.equal(desktopSettings(home).accountMenu, true)
  assert.equal(desktopSettings(home).sessionLog, true)
})

test('升级只填缺项，保留显式选择、其他配置以及共享层，异常文件不覆盖', (t) => {
  const write = fixture(t)
  const home = path.dirname(write('anchor'))
  const key = 'profiles/desktop/cordis.patch.yml'
  const file = write(key, '# keep\n- id: ui-settings-account\n  config: { step: 3 }\n- id: session-log-deepseek\n  config: { enabled: true }\n')
  applyDesktopDefaults(home)
  const saved = fs.readFileSync(file, 'utf8')
  assert.match(saved, /# keep/)
  assert.equal(yaml.parse(saved)[0].config.step, 3)
  assert.equal(yaml.parse(saved)[0].disabled, true)
  assert.equal(desktopSettings(home).sessionLog, true)
  write(key, '- id: ui-settings-account\n  disabled: false\n- id: session-log-deepseek\n  config: { maxBytes: 50000 }\n')
  applyDesktopDefaults(home)
  assert.equal(desktopSettings(home).accountMenu, true)
  assert.deepEqual(yaml.parse(fs.readFileSync(file, 'utf8'))[1].config, { maxBytes: 50000, enabled: false })
  write(key, '[]')
  write('cordis.patch.yml', '- id: session-log-deepseek\n  config: { enabled: true }\n')
  applyDesktopDefaults(home)
  assert.equal(desktopSettings(home).sessionLog, null)
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /session-log-deepseek/)
  write(key, '[broken')
  assert.throws(() => applyDesktopDefaults(home), /defaultsFailed/)
  assert.equal(fs.readFileSync(file, 'utf8'), '[broken')
})

test('语言、主题及托盘联动', () => {
  assert.equal(chinese('system', 'zh-CN'), true)
  assert.equal(chinese('en', 'zh-CN'), false)
  assert.equal(chinese('zh', 'en-US'), true)
  assert.equal(preferences().trayIcon, true)
  const hidden = { trayIcon: false, minimizeToTray: true, startMinimized: true, closeToTray: true, theme: 'invalid' }
  assert.deepEqual(preferences(hidden), {
    trayIcon: false, minimizeToTray: false, startMinimized: false, closeToTray: false, keepAwake: false,
    openAtLogin: false, skipWelcome: true, experimentalAppearance: false, language: 'system', theme: 'system',
  })
  assert.equal(preferences({ startMinimized: true }).startMinimized, true)
  assert.equal(preferences({ skipWelcome: false }).skipWelcome, false)
  assert.equal(preferences().experimentalAppearance, false)
  assert.equal(preferences({ experimentalAppearance: 'true' }).experimentalAppearance, false)
})

test('更新按版本号选择 Windows Launcher，跳过旧壳、草稿和不含安装包的版本', async () => {
  const release = version => ({
    tag_name: 'v' + version, assets: [{ name: 'DSH-Launcher-Setup-' + version + '-win-x64.exe' }],
  })
  const list = [
    { ...release('8.0.0'), assets: [{ name: 'DeepSeek-Harness-Setup-8.0.0.exe' }] },
    { ...release('7.0.0'), draft: true }, { ...release('6.0.0'), assets: [] },
    release('bad'), release('0.4.0-alpha.9'), release('0.4.0-alpha.10'),
  ]
  assert.equal(latestVersion(list.slice(0, 4)), null)
  assert.equal(latestVersion([...list, release('0.4.0')]), '0.4.0')
  const fetch = async () => ({ ok: true, json: async () => list })
  assert.deepEqual(await checkUpdate(fetch, '0.4.0-alpha.9'), { latest: '0.4.0-alpha.10', available: true })
  assert.equal((await checkUpdate(fetch, '0.4.0')).available, false)
  await assert.rejects(checkUpdate(async () => ({ ok: false, status: 403 }), '0.4.0'), /GitHub API 403/)
})

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'DSH launcher & tests-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  return (file, data = '') => {
    const dest = path.join(root, file)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.writeFileSync(dest, typeof data === 'string' ? data : JSON.stringify(data))
    return dest
  }
}

test('同名旧壳、缺失 CLI 及错误的包标识均不可启动', (t) => {
  const write = fixture(t)
  const exe = write('DeepSeek Harness.exe')
  write('resources/dsh/package.json', {})
  assert.equal(inspectDesktop(exe), null)
  write('resources/runtime/cli/bin/dsh.cmd')
  const cli = write('resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js')
  const version = '0.3.0-rc.2'
  write('resources/app.asar/package.json', { name: 'deepseek-harness-desktop', version })
  assert.equal(inspectDesktop(exe), null)
  write('resources/app.asar/package.json', { name: '@deepseek-ai/dsh-desktop', version })
  assert.deepEqual(inspectDesktop(exe), { exe, version, cli })
})

test('鲸歌背景在发送前后保持独立于会话滚动区，并跟随明暗主题', () => {
  const createSkin = require('../launcher/skins/client.js')
  const react = { createElement: (type, props, ...children) => ({ type, props, children }), Fragment: Symbol('fragment') }
  for (const scene of require('../launcher/desktop-skin.js').scenes) {
    let frame
    createSkin(() => react, 'test', '', scene).apply({
      effect: (apply, name) => { if (name === 'Whalesong conversation') apply() },
      slots: {
        inject: (_, register) => register(),
        register: ({ name }, component) => {
          assert.equal(name, 'conversation.hero.frame')
          frame = component
        },
      },
    })
    const messages = {}
    for (const hero of [true, false]) {
      for (const colorScheme of ['light', 'dark']) {
        const useTheme = select => select({ active: { colorScheme } })
        const { children } = frame({ hero, useTheme, children: messages })
        const [backdrop, scroll] = children
        assert.equal(scroll, messages)
        assert.equal(backdrop.props.className, 'whalesong-lab')
        assert.equal(backdrop.props['data-skin'], scene)
        assert.equal(backdrop.props['data-scene'], colorScheme)
        assert.equal(backdrop.props['aria-hidden'], true)
      }
    }
  }
})

test('输入框透明度分皮肤保存、重置并在卸载时释放样式', () => {
  const vm = require('node:vm')
  const storage = new Map()
  const style = new Map()
  const document = {
    head: { appendChild() {} }, createElement: () => ({ remove() {} }),
    documentElement: { style: { setProperty: style.set.bind(style), removeProperty: style.delete.bind(style) } },
  }
  const react = { createElement: (type, props, ...children) => ({ type, props, children }), useState: value => [value, () => {}] }
  const localStorage = { getItem: key => storage.get(key) ?? null, setItem: storage.set.bind(storage) }
  function mount(scene) {
    let options, cleanup
    const create = vm.runInNewContext('(' + require('../launcher/skins/client.js').toString() + ')', { document, localStorage })
    create(() => react, 'test', '', scene).apply({
      effect: (fn, name) => {
        if (name === 'Whalesong styles') cleanup = fn()
        if (name === 'Whalesong transparency') fn()
      },
      slots: {
        inject: (_, register) => register(),
        register: ({ name }, component) => {
          assert.equal(name, 'settings.general.item')
          options = component
        },
      },
    })
    const [label,, reset] = options({ t: key => key }).children
    return { slider: label.children[1].props, reset: reset.props.onClick, cleanup }
  }
  const first = mount('graphite')
  assert.equal(first.slider.value, 42)
  first.slider.onChange({ target: { valueAsNumber: 55 } })
  assert.equal(style.get('--ws-input-opacity'), '45%')
  first.cleanup()
  assert.equal(style.size, 0)
  const frost = mount('frost')
  assert.equal(frost.slider.value, 24)
  frost.cleanup()
  const restored = mount('graphite')
  assert.equal(restored.slider.value, 55)
  restored.reset()
  assert.equal(style.get('--ws-input-opacity'), '58%')
  restored.cleanup()
})

test('鲸歌皮肤的控件、菜单和选中态在两种配色下保持文字对比度', () => {
  const skinTokens = require('../launcher/skins/palette.js')

  /** sRGB 不透明前景与底色的相对亮度。 */
  function luminance(hex) {
    const channels = hex.slice(1, 7).match(/../g).map((pair) => {
      const c = Number.parseInt(pair, 16) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
  }

  for (const scene of require('../launcher/desktop-skin.js').scenes) {
    const tokens = skinTokens(scene)
    for (const mode of ['light', 'dark']) {
      const color = key => tokens['--dsw-' + key][mode]
      const contrast = (fg, bg) => {
        const a = luminance(color(fg))
        const b = luminance(color(bg))
        assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5, scene + ' ' + mode + ' ' + fg + ' / ' + bg)
      }
      assert.equal(color('specific-menu'), color('menu-surface-fill'))
      assert.equal(color('specific-selector'), color('alias-bg-module-platform'))
      assert.notEqual(color('alias-bg-module-platform'), color('alias-appearance-selected-fill'))
      for (const surface of ['alias-settings-card-fill', 'alias-bg-module-platform', 'alias-appearance-selected-fill', 'specific-menu']) {
        for (const label of ['primary', 'secondary', 'tertiary', 'caption']) contrast('alias-label-' + label, surface)
      }
      for (const state of ['fill', 'hover']) contrast('alias-label-primary-foreground', 'alias-button-primary-' + state)
    }
  }
})

test('官方客户端皮肤只接受内置场景，切换与恢复均使用单次插件事务', async () => {
  const { skinName, changeSkin } = require('../launcher/desktop-skin.js')
  const calls = []
  const apply = (choice, skinTheme) => changeSkin(choice, { skinTheme }, scene => 'file:' + scene + '.tgz', args => calls.push(args))
  await assert.rejects(apply('file:foreign.tgz', 'default'), /Forbidden/)
  await apply('default', 'default')
  await apply('lookback', 'default')
  await apply('lookback', 'lookback')
  await apply('strait', 'lookback')
  await apply('default', 'strait')
  assert.deepEqual(calls, [
    ['add', 'file:lookback.tgz', '--ignore-scripts'],
    ['add', 'file:strait.tgz', '--ignore-scripts'],
    ['remove', skinName],
  ])
  await assert.rejects(changeSkin('lookback', { skinTheme: 'strait' }, () => 'file:lookback.tgz', () => {
    throw Object.assign(new Error('error'), { diagnostic: { reason: 'incompatible' } })
  }), /incompatible/)
})

test('皮肤状态读取 desktop profile，兼容预览版和手动移除', (t) => {
  const { skinName } = require('../launcher/desktop-skin.js')
  const write = fixture(t)
  const home = path.dirname(write('anchor'))
  const pkg = { name: 'dsh-profile-desktop', dependencies: { [skinName]: 'file:skin.tgz' }, dsh: { profile: { bundles: [skinName] } } }
  const info = () => desktop.profileInfo(home).skinTheme
  const file = 'profiles/desktop/node_modules/' + skinName + '/package.json'
  write('profiles/desktop/package.json', pkg)
  assert.equal(info(), 'legacy')
  write(file, { version: '0.1.0-preview.4' })
  assert.equal(info(), 'strait')
  write(file, { version: '0.1.0-lookback.1', whalesong: 'lookback' })
  assert.equal(info(), 'lookback')
  pkg.dsh.profile.bundles = []
  write('profiles/desktop/package.json', pkg)
  assert.equal(info(), 'legacy')
  delete pkg.dependencies[skinName]
  write('profiles/desktop/package.json', pkg)
  assert.equal(info(), 'default')
})

test('web 独立，desktop 初始化后按声明读取插件', (t) => {
  const write = fixture(t)
  const home = path.dirname(write('a'))
  assert.equal(desktopHome(home, '~/custom'), path.join(home, 'custom'))
  const pkg = { name: 'dsh-profile-desktop', dependencies: { '@scope/demo': '1', '../bad': '1' }, dsh: { profile: { bundles: [] } } }
  write('profiles/web/package.json', pkg)
  assert.equal(desktop.profileInfo(home).initialized, false)
  write('profiles/desktop/package.json', '!')
  assert.equal(desktop.profileInfo(home).invalid, true)
  write('profiles/desktop/package.json', pkg)
  write('profiles/desktop/node_modules/@scope/demo/package.json', { version: '1.2.3' })
  const profile = desktop.profileInfo(home)
  assert.deepEqual(profile.plugins, [{ name: '@scope/demo', version: '1.2.3' }])
  assert.deepEqual(desktop.pluginArgs('remove', '@scope/demo', profile), ['remove', '@scope/demo'])
  assert.throws(() => desktop.pluginArgs('remove', 'other', profile))
  assert.deepEqual(desktop.pluginArgs('add', '@scope/demo@1.0.0-rc.1', profile), ['add', '@scope/demo@1.0.0-rc.1'])
  for (const input of ['--help', 'file:abc', 'name & del', '../demo']) assert.throws(() => desktop.pluginArgs('add', input, profile))
})

test('代理与 CLI 参数独立，密码和继承的代理不进入客户端', () => {
  const client = { exe: 'DeepSeek Harness.exe', cli: 'app.asar/cli.js' }
  const source = { Electron_Run_As_Node: '1', Https_Proxy: 'old', ALL_PROXY: 'old' }
  const direct = desktop.command(client, 'home', { mode: 'none' }, 9, null, source)
  assert.deepEqual(direct.env, { DSH_HOME: 'home' })
  assert.deepEqual(direct.args, ['--no-proxy-server'])
  const manual = { mode: 'manual', password: 'secret' }
  const proxied = desktop.command(client, 'home', manual, 9999, null, source)
  assert.equal(proxied.env.HTTPS_PROXY, 'http://127.0.0.1:9999')
  assert.equal(proxied.args[0], '--proxy-server=' + proxied.env.HTTPS_PROXY)
  assert.ok(!JSON.stringify(proxied).includes('secret'))
  assert.throws(() => desktop.command(client, 'home', manual, 0))
  const spec = 'file:D:/a b & c.tgz'
  const cli = desktop.command(client, 'home', manual, 9999, ['add', spec], source)
  assert.equal(cli.env.ELECTRON_RUN_AS_NODE, '1')
  assert.deepEqual(cli.args, ['--expose-internals', client.cli, 'plugin', '--profile', 'desktop', 'add', spec])
})

const tauri = require('../src-tauri/tauri.conf.json')
const { prepare, releaseVersion } = require('./release-version.cjs')

test('标签版本同步到 npm、Rust 和安装包，手动构建使用源码版本', async (t) => {
  const write = fixture(t)
  const root = path.dirname(write('package.json', { version: '0.5.0' }))
  write('package-lock.json', { version: '0.5.0', packages: { '': { version: '0.5.0' }, dep: { version: '0.5.0' } } })
  const entry = 'name = "dsh-launcher"\r\nversion = "0.5.0"\r\n'
  write('src-tauri/Cargo.toml', '[package]\r\n' + entry)
  write('src-tauri/Cargo.lock', '[[package]]\r\n' + entry + '[[package]]\r\nname = "dep"\r\nversion = "0.5.0"\r\n')
  const read = file => fs.readFileSync(path.join(root, file), 'utf8')
  assert.equal(prepare(root).installer, 'DSH-Launcher-Setup-0.5.0-win-x64.exe')
  assert.equal(prepare(root).image, 'DSH-Launcher-0.5.0-mac-arm64.dmg')
  for (const tag of ['0.5.1', 'v0.5', 'vv0.5.1', 'v0.5.01', 'v0.5.1\nextra=1']) {
    assert.throws(() => releaseVersion(tag, '0.5.0'))
  }
  const { installer, prerelease } = prepare(root, 'v0.5.1')
  assert.equal(installer, 'DSH-Launcher-Setup-0.5.1-win-x64.exe')
  assert.equal(prerelease, false)
  assert.equal(JSON.parse(read('package.json')).version, '0.5.1')
  const lock = JSON.parse(read('package-lock.json'))
  assert.equal(lock.version, '0.5.1')
  assert.equal(lock.packages[''].version, '0.5.1')
  assert.equal(lock.packages.dep.version, '0.5.0')
  for (const file of ['src-tauri/Cargo.toml', 'src-tauri/Cargo.lock']) {
    assert.ok(read(file).includes(entry.replace('0.5.0', '0.5.1')))
  }
  assert.ok(read('src-tauri/Cargo.lock').includes('name = "dep"\r\nversion = "0.5.0"'))
  const fetch = async () => ({ ok: true, json: async () => [{ tag_name: 'v0.5.1', assets: [{ name: installer }] }] })
  assert.deepEqual(await checkUpdate(fetch, '0.5.0'), { latest: '0.5.1', available: true })
  assert.equal((await checkUpdate(fetch, '0.5.1')).available, false)
  assert.equal(prepare(root, 'v0.6.0-rc.1').prerelease, true)
})

test('每次运行产出四个独立文件并核对摘要，v 标签将其发布到 Release', () => {
  const workflow = yaml.parse(fs.readFileSync(path.join(__dirname, '../.github/workflows/release.yml'), 'utf8'))
  const { windows, macos, release } = workflow.jobs
  assert.deepEqual(workflow.on.push.tags, ['v*'])
  assert.deepEqual(release.needs, ['windows', 'macos'])
  assert.equal(release.if, undefined)
  const [download, verify, publish] = release.steps
  assert.match(download.uses, /^actions\/download-artifact@v8$/)
  assert.equal(download.with['merge-multiple'], true)
  assert.match(verify.run, /sha256sum --check --strict SHA256SUMS\.txt/)
  assert.match(publish.uses, /^softprops\/action-gh-release@/)
  assert.match(publish.if, /github.event_name == 'push'/)
  const files = publish.with.files.trim().split('\n')
  for (const [job, name, output] of [[windows, 'windows', 'installer'], [macos, 'macos', 'image']]) {
    assert.equal(job.steps.find(step => step.id === 'version').run, 'node build/release-version.cjs')
    assert.equal(job.steps.find(step => step.id === 'mirror').run, 'node build/desktop-mirror.cjs')
    const uploads = job.steps.filter(s => s.uses === 'actions/upload-artifact@v7').map(s => s.with)
    assert.deepEqual(uploads.map(item => item.path), [
      'dist/launcher/${{ steps.version.outputs.' + output + ' }}', 'dist/mirror/${{ steps.mirror.outputs.client }}',
    ])
    for (const item of uploads) assert.ok(item.archive === false && item['if-no-files-found'] === 'error')
    assert.ok(files.includes('dist/${{ needs.' + name + '.outputs.' + output + ' }}'))
    assert.ok(files.includes('dist/${{ needs.' + name + '.outputs.client }}'))
    for (const [digest, file] of [['sha256', output], ['client_sha256', 'client']]) {
      const line = '${{ needs.' + name + '.outputs.' + digest + ' }}  ${{ needs.' + name + '.outputs.' + file + ' }}'
      assert.ok(Object.values(verify.env).includes(line), line)
      assert.ok(publish.with.body.includes(line), line)
    }
  }
  assert.equal(files.length, 4)
  assert.equal(Object.keys(verify.env).length, 4)
  assert.equal(publish.with.fail_on_unmatched_files, true)
})

test('官方清单只接受固定地址的稳定版安装包', () => {
  const { release } = require('./desktop-mirror.cjs')
  const sha512 = Buffer.alloc(64, 7).toString('base64')
  const bin = 'https://download.deepseek.com/dsh-desk/bin/'
  const win = bin + 'win-x64/stable/deepseek-harness-0.3.0-rc.4-win-x64.exe'
  const feed = files => yaml.stringify({ version: '0.3.0-rc.4', files })
  assert.deepEqual(release(feed([{ url: win, size: 9, sha512 }]), 'win32'), {
    version: '0.3.0-rc.4', url: win, name: 'deepseek-harness-0.3.0-rc.4-win-x64.exe', size: 9, sha512,
  })
  const zip = [{ url: bin + 'mac-arm64/stable/deepseek-harness-0.3.0-rc.4-mac-arm64.zip', size: 9, sha512 }]
  assert.deepEqual(release(feed(zip), 'darwin'), {
    version: '0.3.0-rc.4', url: bin + 'mac-arm64/stable/deepseek-harness-0.3.0-rc.4-mac-arm64.dmg',
    name: 'deepseek-harness-0.3.0-rc.4-mac-arm64.dmg',
  })
  assert.throws(() => release(feed(zip), 'win32'))
  assert.throws(() => release(feed([{ url: win, size: 0, sha512 }]), 'win32'))
  assert.throws(() => release(feed([{ url: win, size: 9, sha512: 'AAAA' }]), 'win32'))
  assert.throws(() => release(yaml.stringify({ version: '../0.3.0', files: [] }), 'darwin'))
  assert.throws(() => release(feed([]), 'linux'))
})

test('Windows Launcher 应用标识与打包入口', () => {
  assert.equal(tauri.identifier, 'io.github.onenightcarnival.dshlauncher')
  assert.equal(tauri.bundle.windows.nsis.installMode, 'currentUser')
  assert.equal(tauri.bundle.publisher, pkg.author)
  assert.equal(tauri.bundle.windows.webviewInstallMode.type, 'downloadBootstrapper')
  assert.deepEqual(tauri.bundle.targets, ['nsis'])
  assert.ok(!pkg.devDependencies.electron && !pkg.dependencies.electron)
  assert.ok(!pkg.scripts.dist.includes('smoke'))
})

test('macOS 应用包使用同源图标、系统标题栏和临时签名', () => {
  const mac = require('../src-tauri/tauri.macos.conf.json')
  const { macIcon, macImage } = require('./launcher-art.cjs')
  assert.deepEqual(mac.bundle.targets, ['app'])
  assert.deepEqual(mac.bundle.icon, ['../launcher/launcher.icns', '../launcher/launcher.png'])
  assert.equal(mac.bundle.macOS.signingIdentity, '-')
  const [base] = tauri.app.windows
  const [window] = mac.app.windows
  assert.equal(mac.app.windows.length, 1)
  assert.ok(window.decorations && window.hiddenTitle && window.titleBarStyle === 'Overlay')
  for (const key of ['title', 'width', 'height', 'minWidth', 'minHeight', 'visible', 'resizable', 'dragDropEnabled']) {
    assert.equal(window[key], base[key], key)
  }
  const read = name => fs.readFileSync(path.join(__dirname, '../launcher', name))
  assert.ok(read('launcher.icns').equals(macIcon()), '侧栏标志与 macOS 图标不同步，请运行 npm run art')
  assert.ok(read('launcher.png').equals(macImage(512)), '侧栏标志与 macOS 图标不同步，请运行 npm run art')
  assert.match(pkg.scripts.dist, /tauri-dist\.cjs/)
})

test('Windows 安装器、卸载器、主窗口和托盘共用多尺寸 ICO', () => {
  const icon = 'launcher/launcher.ico'
  assert.deepEqual(tauri.bundle.icon, ['../' + icon])
  assert.equal(tauri.bundle.windows.nsis.installerIcon, '../' + icon)
  assert.equal(tauri.bundle.windows.nsis.uninstallerIcon, '../' + icon)
  const bytes = fs.readFileSync(path.join(__dirname, '..', icon))
  const { launcherIcon } = require('./launcher-art.cjs')
  assert.ok(bytes.equals(launcherIcon()), '侧栏标志与 Windows 图标不同步，请运行 npm run art')
  assert.equal(bytes.readUInt16LE(2), 1)
  const sizes = []
  for (let i = 0; i < bytes.readUInt16LE(4); i++) {
    const entry = 6 + i * 16
    const offset = bytes.readUInt32LE(entry + 12)
    const size = bytes[entry] || 256
    assert.equal(bytes.readUInt32BE(offset), 0x89504e47)
    assert.equal(bytes.readUInt32BE(offset + 16), size)
    assert.equal(bytes.readUInt32BE(offset + 20), size)
    sizes.push(size)
  }
  assert.deepEqual(sizes, [16, 20, 24, 32, 40, 48, 64, 128, 256])
})
