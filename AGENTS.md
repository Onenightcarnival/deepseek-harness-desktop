# 协作规范

DSH Launcher 是 DeepSeek Harness 官方桌面客户端的第三方 Windows x64 启动器。

## 文档、注释与 UI 文案

1. **声明式**：直接陈述职责、契约、状态和行为。
2. **仅呈现设计结果**：描述当前有效的设计；省略作者动机、推导过程、方案比较和自我解释。
3. **结构清晰**：用标题划分主题，用列表呈现并列项，用表格表达对应关系；一项一个结论。

| 载体 | 内容 |
|---|---|
| 文档 | 功能、用法、配置、边界与约束；同一事实保留一个来源 |
| 代码注释 | 职责、输入输出、契约与非显然的边界；函数级用 JSDoc，不复述代码 |
| UI 文案 | 字段名称、状态、动作与必要提示；详细说明放帮助或文档，诊断细节按需展开 |

用户可见文案陈述结果，不解释动机；简短、具体，术语一致。涉及数据采集、权限或不可逆操作的必要信息在操作处呈现。

- 用户界面提供中文与英文，启动器默认跟随系统语言，可在设置中覆盖。旧壳跟随内核页面语言。
- 启动器按功能分组展示字段、状态和操作。只读原因随限制显示，精选卡片直接展示插件说明，覆盖范围和风险在确认时显示。
- 中英文文案字典包含相同键集，插值参数保持一致。

## 文档维护

- [README.md](README.md) 记录安装、使用、构建与发版；本文件记录架构、验证与维护约束。
- `CLAUDE.md` 仅包含 `@AGENTS.md`。
- 文档和注释随对应行为更新；删除失效说明和历史排错过程。
- 文件职责变化更新文件地图；构建与测试变化更新验证入口；用户行为变化更新 README。
- 命令说明列出依赖、平台和输入要求；中英文说明保留相同的功能、边界与约束。

## Windows Launcher

| 文件 | 职责 |
|---|---|
| `src-tauri/src/main.rs`、`shell.rs` | Tauri 命令、窗口与托盘、单实例、启动与插件操作互斥、IPC 来源校验 |
| `src-tauri/src/platform.rs`、`desktop.rs` | Windows 进程、安装检测、官方运行时、启动参数、签名和系统接口 |
| `src-tauri/src/installer.rs`、`launcher/installer-ui.js` | 官方稳定版清单、下载与续传、签名及摘要校验、交互式安装器和启动页管理 |
| `src-tauri/src/config.rs`、`proxy.rs` | 设置、DPAPI、旧版加密记录兼容、系统代理与 HTTP/CONNECT 回环转发 |
| `launcher/profile-worker.js`、`launcher/desktop.js` | 独立 profile 事务、匿名管道、官方 CLI 和插件参数验证 |
| `launcher/desktop-settings.js` | 官方账号界面、通知和会话日志上传选项，检测共享覆盖与配置版本 |
| `launcher/update-policy.js` | 普通更新源的停用与恢复、desktop 本地设置分组扩展 |
| `src-tauri/tauri.conf.json`、`src-tauri/hooks.nsh` | 无边框窗口能力、Windows NSIS、旧启动器升级、快捷方式与自启项归属检查 |
| `profile-environment.js`、`launcher/environment-ui.js` | 工作区校验、构建策略、配置及依赖备份、恢复与插件环境页面 |
| `src-tauri/src/catalog.rs` | GitHub 目录与缓存、插件互斥、下载校验、启动器更新 |
| `launcher/preferences.js` | 旧版迁移时启动设置归一化及托盘依赖约束 |
| `launcher/installer.js`、`launcher/updates.js`、`proxy-forward.js` | 原版 JS 行为基准，仅供回归测试 |
| `launcher/migration.js` | 旧版检测、脱敏候选项、扫描快照校验与迁移选择 |
| `launcher/migration-local.js` | 本地包及目录来源解析、清单与摘要校验、离线包独立缓存 |
| `launcher/migration-patch.js`、`launcher/migration-sessions.js` | YAML 结构合并、工作区会话完整性与 Auto Review 检查 |
| `launcher/migration-store.js` | Windows 用户加密备份、写入、回退与恢复前差异检查 |
| `launcher/migration-ui.js`、`launcher/migration.css` | 旧版迁移页签、逐项选择、确认与恢复 |
| `launcher/tauri.js` | 本地窗口命令白名单与安装进度订阅 |
| `launcher/index.html`、`launcher/ui.js`、`launcher/style.css` | 启动、精选、插件与代理界面，中英文文案 |
| `launcher/catalog-icons.js` | 精选插件线性图标与包类型回退 |
| `launcher/mark.svg`、`build/launcher-art.cjs` | 矢量标志与多尺寸 `launcher/launcher.ico` 生成 |
| `launcher/whale-light.webp`、`launcher/whale-dark.webp`、`launcher/currents.js` | 明暗主题主视觉、侧栏波面和启动页粒子，按可见性和系统动效偏好调度 |
| `runtime.js`、`featured.js` | CLI 代理环境、版本比较、目录校验与互斥行为基准 |
| `package.json`、`.github/workflows/release.yml` | Windows x64 NSIS、独立安装标识和 launcher-v 标签 |

- Rust 主进程使用 Tauri 2。`build/tauri-web.cjs` 将前端白名单复制到 `staging/tauri-web`，将 profile 模块打包为独立 CJS 并嵌入主程序。profile 模块仅在官方运行时中执行，参数通过匿名管道传递。前端无文件系统、Shell 或通用命令权限。
- 窗口、托盘、安装器和卸载器使用同一多尺寸 ICO。SVG 按目标尺寸独立渲染，24 px 及以下使用简化图形。图形资源更新后执行 `npm run art`、`npm test` 和 `npm run test:ui`。
- 顶部窗口控制区独立于滚动内容和业务操作锁。关闭窗口统一走 Tauri CloseRequested 和托盘逻辑。界面测试使用独立实例及临时目录。
- Electron 升级仅匹配预期 GUID、固定目录、版本和卸载命令，用户确认后调用固定文件。静默安装不移除旧版。`npm run test:upgrade` 使用 Tauri 构建缓存中的 NSIS，验证模拟安装和自启记录，测试不读写真实注册表。
- 官方客户端检测包含 `resources/runtime/cli/bin/dsh.cmd`、`resources/runtime/primary-runtime/dependencies/node/bin/node.exe` 和 `resources/app.asar`。CLI 使用等价的进程参数，插件来源作为独立参数传入。
- 外部 ASAR 通过原生文件系统短时读取，释放文件句柄后再运行官方安装器。安装器来源限 Windows x64 官方清单或本地对话框选择的 EXE。主进程处理缓存、校验和安装，渲染进程只提交动作名。安装前应用隐私缺省值，退出后核对实际版本。
- 客户端内置更新默认关闭。仅对已识别的官方 Windows 常规更新源做同目录改名，保留不同版本的备份和原有强制策略。界面扩展使用 desktop 覆盖层的独立文件 URL 条目。测试仅写临时客户端目录。
- `npm run test:native` 验证 Rust 运行时。`DSH_INSTALLER_FIXTURE` 指向匹配官方稳定版清单的签名安装包，`DSH_ELECTRON_FIXTURE` 指向 beta.11 隔离测试目录。两项均就绪时可向 Cargo 测试传入 `-- --include-ignored` 验证真实断点续传、签名及旧版解密。
- 插件及激活清单仅通过官方 CLI 变更。迁移助手可写入已选的 `cordis.patch.yml` 和 `dsh-toolkit.json` 配置。写入前复核运行状态、安装版本和初始化状态。旧壳 `profiles/web` 和会话文件保持只读。
- 账号和日志设置只写入 desktop 配置的 `ui-settings-account.disabled`、`ui-account-notifications.disabled` 和 `session-log-deepseek.config.enabled`。启动前一次性补齐缺省值，默认关闭账号菜单及日志上传，保留显式选择。配置文件只在主进程解析，上传重新开启前由主进程确认。
- 插件环境页维护 desktop 的 `pnpm-workspace.yaml`。开关、编辑和恢复启用全部构建前须经主进程确认。重装走官方 CLI，跳过脚本。desktop 的维护目录、事务标记与旧 web 环境独立。
- `build/test-profile-environment.cjs` 由 `npm test` 运行，覆盖工作区变更、备份兼容和中断恢复。设置 `DSHDESKTOP_TEST_RUNTIME` 指向含 `tools/node_modules/pnpm/bin/pnpm.cjs` 的旧版运行时后增加离线安装测试。
- 迁移 IPC 只接收扫描标识、候选编号、备份编号和确认状态。主进程复算候选项，备份后写入。Auto Review 需独立确认。迁移测试使用隔离的 home、appData 和 userData。
- 本地来源路径和摘要留在 profile 模块，离线包在扫描和安装时核对内容，目录链接核对清单。迁移列表和底部操作栏分别布局。
- `build/migration.test.cjs` 由 `npm test` 运行，覆盖扫描、脱敏、权限、互斥、失败回退、中断恢复与后续编辑保护。
- 精选下载需命中精确版本和 SHA-256。全家桶与独立包切换保留手动移除步骤。
- 代理密码仅由主进程加密落盘。子进程使用回环端口。配置页只加载本地文件，IPC 限于窗口主 frame。
- `npm test` 覆盖 JS 事务、打包边界及旧版行为基准。`npm run test:ui` 用 `smoke` 特性验证隔离的 WebView2 页面、主题、代理、精选卡片、工作区与迁移恢复。`npm run dist` 仅构建生产特性，版本号须与 Cargo 清单一致。
- 校验规则来自 `.oxlintrc.json` 和 `.oxlintrc.format.json`。JavaScript 使用两空格缩进、单引号、无分号和多行尾逗号。

## 旧版桌面壳

以下约束仅适用于保留的旧桌面壳源码。Launcher 的构建、发布与验证使用上节入口。

### 架构

主进程使用 Electron 内置 Node，以 `ELECTRON_RUN_AS_NODE=1` 启动 dsh 服务。服务监听随机回环端口；主进程解析 stdout 就绪 URL 并加载到 BrowserWindow。

- 主进程使用无构建步骤的 CJS；独立逻辑放在 `runtime.js` 等无 Electron 依赖的模块中。
- 构建依赖为 electron、electron-builder 与 semver；应用更新使用 electron-updater。依赖声明以 `package.json` 为准。
- 数据目录、窗口关闭行为和界面入口见 [README](README.md)。

### 文件地图

| 文件 | 职责 |
|---|---|
| `main.js` | 服务进程、窗口、菜单、应用更新、CLI 启动器、配置中心 IPC、托盘与系统唤醒 |
| `runtime.js` | 版本比较、配置归一化与代理函数 |
| `featured.js` | 精选插件目录：toolkit Release 归一化、内核固定版本解析、目录校验、校验文件解析、安装状态与互斥计划 |
| `win-spawn-shim.js` | 子进程窗口策略、隐形宿主控制台与预加载传播 |
| `plugins/dsh-desktop-activity` | 每 2 秒读取 agents/jobs，经 IPC 上报忙闲 |
| `plugins/dsh-desktop-activity/reload.js` | 接收父进程重载请求，串行执行 HMR 并校验注册和客户端发布状态 |
| `profile-environment.js` | web profile 布局检测、工作区 YAML、依赖备份、切换与中断恢复 |
| `environment-ui.js` | 配置中心的插件环境页、维护确认与进度 |
| `proxy-forward.js` | HTTP / CONNECT 转发与逐连接路由 |
| `plugins.html` | 配置中心界面 |
| `window-chrome.js` | 标题栏、可信主 frame IPC、主题与全屏同步、右键菜单、工作区目录选择 IPC |
| `preload-desktop.js` | 平台布局、菜单桥、主题探针、工作区目录选择入口与配置中心 pluginApi |
| `desktop-browser.js` / `desktop-browser-ipc.js` / `desktop-browser-runtime.js` | 官方浏览器与快捷键接入、主 frame 来源校验、活动内核依赖解析 |
| `vendor/deepseek-desktop/` | 固定提交的官方源码、生成的 CommonJS 和 MIT 许可证 |
| `build/sync-official-browser.cjs` | 生成或校验官方浏览器与快捷键适配产物 |
| `desktop-i18n.js` | 中英文文案与插值 |
| `splash.js` | 启动页语言同步 |
| `desktop.css` / `splash.html` | 原生按钮安全区、拖拽区、主题与启动页 |
| `stage-dsh.mjs` | 安装与裁剪运行时、安装 pnpm、登记预置包 |
| `update-locks.mjs` | 更新内核、插件与依赖闭包的锁文件 |
| `afterPack.js` | 将 staging 复制到 resources/dsh，过滤 tools/uv |
| `desktop-patch.yml` | 随包分发的组合覆盖层 |
| `plugins.json` / `plugins-full.json` | minimal / full 预置清单 |
| `build/installer.nsh` | 安装与卸载的进程清理、阶段提示和提取钩子 |
| `build/extract-long-paths.nsh` | 长路径解压、Robocopy 复制与失败重试 |
| `build/test-*.cjs` / `build/test-*.mjs` | 运行时、窗口、迁移与安装载荷验证 |
| `.oxlintrc.json` / `.oxlintrc.format.json` | oxlint 的规则检查配置与格式规则配置 |
| `.git-blame-ignore-revs` | 纯格式提交的列表，供 `git blame --ignore-revs-file` 使用 |
| `.github/workflows/release.yml` | 原生构建与发布流程 |

### 启动与运行时

| 项目 | 契约 |
|---|---|
| Node 模式 | 传入 `--expose-internals`，允许 cordis 加载器解析 Node 内部模块 |
| Electron 升级 | 内置 Node 须满足 dsh 的 engines，V8 版本须命中 node-addon-require-builtin 指纹表 |
| 参数顺序 | launcher 参数 `--profile` / `--patch` 位于应用参数 `--no-open` / `--port` 之前 |
| 浏览器启动 | 必须传 `--no-open` |
| 就绪 URL | READY_RE 捕获完整 URL，含一次性 token；loadURL 原样使用 |
| Cookie | `loadWebUi` 在每次加载前清理 127.0.0.1 下的全部 `dsh-auth-*` cookie；cookie 按 host 隔离 |
| 单实例 | 仅持有 hasInstanceLock 的进程启动服务；second-instance 恢复主窗口 |
| 退出 | before-quit 设置 quitting；close 事件按托盘设置隐藏或关闭窗口 |
| 服务意外退出 | 先恢复主窗口，再显示错误 |
| 系统唤醒 | agents running、inbox.nextTurn/nextStep 非空或 jobs running/stopping 时视为忙；选项开启且忙时持有 prevent-app-suspension，服务退出即释放 |

### 窗口与 IPC

- `data-desktop-platform` 标识桌面布局；已接入官方浏览器和原生键盘桥的可信主界面同时设置 `data-platform`。启动页、配置窗口与外部网页不设置 `data-platform`，不暴露 `dshDesktop`。
- 启动页是主窗口上的 `WebContentsView` 覆盖层（purpose `splash`），内核启动与重启期间覆盖主内容；主 webContents 只加载内核界面。`loadWebUi` 在界面加载完成后调用 `navigationHistory.clear()` 并移除覆盖层，主窗口历史不保留可后退的页面。
- 主窗口与配置中心的右键菜单由主进程构建：可编辑区域提供撤销 / 重做 / 剪切 / 复制 / 粘贴 / 全选并按 `editFlags` 置灰，选中文本提供复制，其余不弹出；角色标签走 `desktop-i18n.js`，accelerator 为空。启动页与 webview 不提供右键菜单。
- Windows 使用 `data-windows-titlebar`、`data-fullscreen`、`data-window-drag`、`data-shell-overlay` 和 `--dsw-*` 配色 token；拖拽区使用 `env(titlebar-area-width)`。
- Windows 隐藏原生菜单栏，保留 Menu 与快捷键。
- macOS 主内容延伸至窗口顶部；侧栏顶部预留 48px 原生按钮与拖拽区，折叠后将切换与新建入口放在侧栏外的独立非拖拽区域，位于窗口按钮右侧。主界面带 `data-platform=darwin` 时内核侧栏自带原生按钮条（`data-desktop-top-strip`），该条即 48px 标题栏区域，品牌行（最后一个 `data-window-drag`）紧随其下，不再叠加顶部留白。配置中心保留 48px 标题栏。frame 前三列为侧栏、主内容和右栏，布局选择器不匹配编译类名。
- `data-ds-theme-source` 同步到 `nativeTheme.themeSource`；system 保留系统主题监听。
- 共享 preload 仅启用于受管窗口主 frame、精确本地文件或当前内核来源：main 仅当前内核来源，settings 仅 `plugins.html`，splash 仅 `splash.html`；pluginApi 仅暴露给配置中心本地页。
- 工作区目录选择使用内核的自适应 `directory-picker` 行；主窗口的内核页面暴露 `__DSH_DIRECTORY_PICKER__.pick()`，内核的原生目录选择界面经它调用 `desktop:pick-directory`，主进程打开附着于主窗口的系统目录对话框，取消返回 null，进行中的请求复用同一个对话框。该入口与 IPC 只接受主窗口的当前内核来源。
- 应用菜单的「设置…」由官方快捷键模块生成，快捷键随内核的「打开设置」绑定变化；「配置中心…」不带快捷键。
- 主窗口启用 `webviewTag`；官方 guest 管理器校验租约、归属和分区，固定网页隔离策略。浏览器和快捷键 IPC 只接受当前内核来源的受管主 frame。
- `desktop-patch.yml` 在 web profile 中启用官方 `ui-sidebar-browser`。浏览器行为见 [README](README.md#浏览器)，源码同步契约见 [vendor README](vendor/deepseek-desktop/README.md)。
- 内核的自动电脑操作（`ui-cua` 与 `cua-runtime` 组）随 web 组合加载。`desktop-patch.yml` 停用 `app-cast`：实时预览依赖官方桌面端 preload 的 `textures` 通道，壳不暴露该通道。

### 代理链路

转发器在 `app.whenReady` 中、首次 spawn 前启动，监听 127.0.0.1 随机端口。

| 边界 | 行为 |
|---|---|
| 子进程环境 | 按大小写不敏感方式清理 PROXY_ENV_KEYS，再写入 HTTP(S)_PROXY、NO_PROXY、npm_config_proxy 和 NODE_USE_ENV_PROXY=1 |
| npm 配置 | npm_config_proxy 覆盖用户 npmrc 的 proxy |
| 回环地址 | NO_PROXY 包含 127.0.0.1、localhost、::1 |
| none | 直连 |
| manual | 命中 isBypassed 例外列表时直连，否则 CONNECT 上游并注入 Proxy-Authorization |
| system | 按目标 URL 调用 Chromium session.resolveProxy，包含 PAC 与系统例外列表 |
| 配置更新 | 每次连接读取路由配置；proxy:save 重启服务并刷新 TLS 环境 |
| 配置存储 | userData/proxy.json；支持旧 enabled/url 格式迁移；密码不传入子进程环境 |
| CLI shim | 启动时写入转发器端口；will-quit 改为仅清理代理变量；异常退出后的端口在下次启动更新 |
| Chromium | applyChromiumProxy 调用 setProxy，app login 事件提供代理认证 |
| 主进程 HTTP | 使用 electronNet.fetch，遵循 Chromium 代理配置 |

### 预置插件与启动恢复

- stage 将预置清单的精确版本写入 preset-plugins.json；seed 激活，carry 仅加入依赖闭包，互斥皮肤属于 carry。
- 预置包登记为 dsh 应用依赖；激活条目同时写入 profile 的 dependencies 和 dsh.profile.bundles。
- syncPresetPlugins 每次启动同步 seed 名单和版本，跳过不可解析或当前版本排除的包；managed-presets.json 记录托管名单，用户自行安装的插件不在同步范围内。
- profile 内预置包的残缺或版本不匹配副本在同步时清理；已移出 seed 的托管条目撤活。
- 桌面自带 `plugins/<name>` 是纯 JS 包；stage 和 ensureDesktopPlugins 将其复制到活动运行时并登记为应用依赖，不写入 profile 或 preset-plugins.json。
- `--patch` 在用户 profile 层之后应用，用户配置不能覆盖 desktop-patch.yml。
- 插件与精选页的增删共用 CLI。CLI 完成后通过服务子进程 IPC 请求 HMR，未取得确认时保留手动重启内核入口。
- 依赖布局维护仅从本地配置中心主 frame 发起。维护与安装、重启互斥，暂停内核后再切换目录，启动验证成功后提交备份。启动时先恢复未完成事务。

### 精选插件

| 项目 | 契约 |
|---|---|
| 目录 | 读取 tag 对应 `raw.githubusercontent.com/<repo>/<tag>/featured.json`：每个条目含 id、kind（bundle / module / file）、包名、发布文件名前缀、扩展名与中英文标题、说明；来源为兼容 Release，无兼容时为最新 Release；tag 结果永久缓存，缺少该文件时返回 catalogMissing 与空列表 |
| 目录校验 | `normalizeCatalog` 丢弃 id 重复、第二个 bundle、扩展名与 kind 不符（bundle / module 为 tgz，file 为 zip）、包名不是 npm 包名、文件名前缀含路径字符或缺少标题的条目；单语文案以另一语言补齐 |
| 文案 | 配置中心页按界面语言显示条目的 title / description，桌面壳不内置条目文案 |
| Release 列表 | `api.github.com/repos/<FEATURED_REPO>/releases?per_page=30`，缓存 userData/featured-cache.json，TTL 一小时，携带 ETag 重验；请求失败保留缓存并返回 error |
| 兼容判定 | 读取 tag 对应 `raw.githubusercontent.com/<repo>/<tag>/package.json` 的 `dependencies["@deepseek-ai/dsh"]`，仅接受精确版本；与 `runtimeVersion(bundledDshDir())` 相等即兼容，从新到旧取第一个命中；tag 结果永久缓存 |
| 校验 | Release 的 SHA256SUMS.txt 按 tag 缓存；下载时流式计算 SHA-256，已知摘要不匹配则删除文件并失败 |
| 安装 | 下载到 userData/featured-downloads/，经 `localSpec('file', …)` 调用 `runDshCli(['plugin','--profile','web','add', spec])`；全家桶安装前逐个 remove 已装子包，已装全家桶时拒绝子包；成功后删除同一包的其他下载 |
| 已安装版本 | 读取 `~/.dsh/profiles/web/node_modules/<name>/package.json` |
| 进度 | 主进程经 `featured:progress` 向配置窗口发送 download / remove / install / done 阶段 |
| 并发 | 安装与下载同一时刻只允许一项 |

| 检查或触发条件 | 行为 |
|---|---|
| pkgEntryOf | 先取 main，再取 exports["."] 字符串或 default/import/require/node 条件 |
| pkgUsableAt | 加载器条目必须具有可用 JS 入口 |
| pkgIntactAt | 清单及声明产物齐全；元 bundle 可无 JS 入口 |
| 条目包缺失 | healUnresolvableEntries 写入带 `.dsh-desktop-stub` 的无操作占位；真实包可用时移除占位；不得覆盖完整包 |
| Cannot find package / cannot resolve profile bundle | applyBootErrorFix 执行占位、软链或撤销 bundle，启动最多重试 6 次 |
| overlay 解析失败 | 检查用户 dsh 目录内的报错文件，含主目录覆盖层；孤立 `[]` 与块条目并存时备份后删除 `[]`，仍失败时隔离为 `.broken-*` |
| credentials version 类型不匹配 | 数字 version 备份后改为字符串；仍失败时隔离凭证文件 |
| duplicate loader entry id | 撤销冲突的预置 bundle，写入仅对当前应用版本生效的 preset-exclusions.json；新版本重新尝试 |

### 更新发布契约

| 项目 | 契约 |
|---|---|
| GitHub 来源 | electron-updater 使用 package.json 的 updateRepo |
| 更新元数据 | build.publish 为 github；发布上传产物 `*.yml`，排除 builder-debug.yml |
| Windows 载荷 | nsis.differentialPackage=false，下载整包 |
| flavor | minimal 使用 latest.yml；full 通过 publish.channel=full 与 extraMetadata.flavor=full 生成 full.yml |
| 降级 | 设置 autoUpdater.channel 后显式关闭 allowDowngrade |
| 签名 | 未配置 publisherName 时 electron-updater 跳过签名校验 |
| 安装 | quitAndInstall(true, true) 使用 `/S --updated --force-run`，进入 isUpdated 路径 |

用户更新入口与平台行为见 [README 的更新说明](README.md#更新)；内核随安装包固定。

## 构建约束

| 项目 | 约束 |
|---|---|
| staging | npm ci --force 使用 locks/<flavor>.package-lock.json；锁根依赖须匹配插件清单 |
| 锁更新 | 更新 resolved/integrity、依赖闭包并报告依赖结构变化 |
| 平台依赖 | 保留 os/cpu/libc；仅由可选依赖可达的子树标记 optional |
| 版本解析 | 非 lockstep 包按引用区间交集选版；交集为空时按内核包的区间选顶层条目，滞后的引用方使用嵌套私有副本。`@deepseek-ai/dsh*` 区间按 includePrerelease 判定，与内核预检一致；内核包不嵌套副本，滞后的插件 peer 放宽记录 |
| peer | 闭包包含自动安装的 peer；不递归安装可选 peer，但校验已存在的同名包；禁止 --legacy-peer-deps |
| 注册表请求 | 包含超时、重试与进度输出；临时文件使用系统临时目录 |
| better-locale | full 清单 carry 组显式固定版本 |
| pnpm | 固定 11 线，接受 cjs/mjs 入口，从 bundledDshDir()/tools 读取 |
| pnpm 参数 | shim 在子命令前传 --config.minimum-release-age=0、--config.auto-install-peers=false |
| CLI | 分发 dsh、pnpm、node、npx 启动器 |
| 打包 | afterPack 复制运行时 node_modules；仓库位于 pnpm workspace 外 |
| 文件清单 | `build.files` 显式列出打进 asar 的文件；新增主进程模块须同时加入清单，`build/test-packaged-files.cjs` 校验每个本地 require 均在清单内 |
| Python MCP | toolkit 配置中心管理 uv/uvx；桌面不下载、捆绑或生成其启动器 |
| uv 迁移 | 仅清理应用 bin 中同时包含旧缓存变量和 tools/uv 路径的生成文件；保留自定义启动器和缓存 |
| 技能 | DSHDESKTOP_DISABLED_SKILLS 传入 userData/disabled-skills/，供 toolkit 读取旧停用技能 |

### 代码检查与格式

| 项目 | 约束 |
|---|---|
| 工具 | oxlint，加载 `@stylistic/eslint-plugin` 与 `eslint-plugin-sonarjs`；版本以 `package.json` 为准 |
| 规则来源 | [deepseek-ai/deepseek-harness 的 `.oxlintrc.json`](https://github.com/deepseek-ai/deepseek-harness/blob/master/.oxlintrc.json) 中适用于 JavaScript 的语法规则、sonarjs 重复检查与格式规则 |
| `.oxlintrc.format.json` | 可自动修复的格式规则：2 空格缩进、无分号、单引号、多行尾逗号、箭头函数参数括号；`format` 改写，`format:check` 只报告 |
| `.oxlintrc.json` | 继承格式规则，另含语法规则与 140 列行宽；行宽无自动修复 |
| 范围 | 仓库内的 `.js`、`.cjs`、`.mjs`；`plugins.html` 的内联脚本与 `desktop.css` 不在范围内 |
| 忽略 | `node_modules/`、`staging/`、`dist/`、`vendor/`、`.claude/` |
| 生成区域 | `preload-desktop.js` 的官方浏览器桥区域由 `oxlint-disable` / `oxlint-enable` 注释包围，注释位于 BEGIN / END 标记之外；区域文本由 `build/sync-official-browser.cjs` 生成 |

### 运行时裁剪

| 文件 | 处理 |
|---|---|
| sourcemap、.pdb、*.d.ts / *.d.mts / *.d.cts | 删除 |
| 第三方包 README / CHANGELOG 等包说明 | 删除；保留 @deepseek-ai 与插件包说明 |
| 第三方包顶层 test / docs / examples / .github | 仅处理 package.json 同级目录 |
| 其他 Markdown、嵌套同名目录与 LICENSE | 保留，含 SKILL.md 等运行时资源 |
| @deepseek-ai 包的 src / docs | 保留，供创造模式的 dsh-doc 技能查阅 |
| `@deepseek-ai/libreoffice-kit-*` 引擎包 | 只保留目标平台的原生引擎 |

裁剪后验证 GUI 流程、全部 @deepseek-ai/* 入口加载与相对 import 完整性。安装载荷使用 7z。

### Windows 子进程

| 项目 | 约束 |
|---|---|
| EXE 清单 | requestedExecutionLevel=requireAdministrator，由 electron-builder 写入；macOS 配置独立 |
| 环境 | PATH 与代理变量按大小写不敏感查找和修改 |
| 用户终端 | UTF-8 .cmd 经 shell.openPath 打开；首行后执行 chcp 65001 |
| shim | 经 --require 与 NODE_OPTIONS 预载；覆盖 child_process 六个入口及 exec/execFile 的 promisify.custom；ConPTY 不受影响 |
| 预加载传播 | process.execPath 与 argv 数组启动的子进程附加 --require；argv 以 -- 开头时除外 |
| 控制台 | DSHDESKTOP_CONSOLE_HOST=1 通过 CREATE_NO_WINDOW 的 cmd 与 AttachConsole 建立隐形控制台；保留已有真实控制台 |
| 继承 | 附着后非 detached 子进程继承控制台；DSHDESKTOP_INHERIT_CONSOLE=0 关闭继承策略 |
| 控制变量 | 使用 DSHDESKTOP_* 前缀；内核会清理 DSH_* |
| koffi | 从活动 dsh 运行时闭包解析；受限令牌沙箱共享宿主控制台 |
| 诊断 | userData/console-debug.log 记录附着路径与 Win32 错误码；6：目标无控制台，5：本进程已有控制台 |

### Windows 安装器

| 阶段 | 契约 |
|---|---|
| 关闭进程 | 非更新路径命中进程时确认一次；按已知名称和限定路径清理进程树，重试次数有限 |
| 旧卸载器 | 用户开始安装后预运行；失败时清理旧注册项和载荷 |
| 解压 | extractUsing7za 使用 Nsis7z，输出目录带 `\\?\` 前缀 |
| 复制 | Robocopy /E；返回码 0–7 成功，8 及以上或启动失败进入重试 / 取消 |
| 文件保留 | 保留目标目录额外文件；禁止 /MIR |
| 静默失败 | 返回非零退出码 |
| 日志 | 复制日志路径见 README；存活进程诊断写入桌面 dsh-install-debug.txt |
| 明细 | customShowDetails 启用 SetDetailsPrint both 与 InstFiles 列表（1016）；customDetail 按 $LANGUAGE 输出中英文 |
| 钩子 | customCheckAppRunning：解压前；customFiles_x64：复制后；customInstall：安装完成 |

FIND_PROCESS 仅用于运行确认；文件占用由提取和复制阶段的重试处理。

## 验证

按改动范围运行对应检查。安装、staging 和发版命令见 README。

### 本地检查

仓库根目录命令：

```sh
node --check main.js
node --check runtime.js
node --check window-chrome.js
node --check preload-desktop.js
node build/sync-official-browser.cjs --check
node build/test-server-output.cjs
node build/test-windows-execution-level.cjs
node build/test-uv-removal.cjs
node build/test-featured.cjs
node build/test-profile-environment.cjs
node build/test-plugin-hmr.cjs
node build/test-packaged-files.cjs
node -e "require('./runtime.js')"
npm run lint
npm run format:check
```

`npm run lint` 包含格式规则；`npm run format` 按格式规则改写源码。oxlint 的插件运行时要求 Node.js `^20.19.0 || >=22.12.0`。

### 服务与代理

- `test-profile-environment.cjs` 使用独立临时 profile，指定 `DSHDESKTOP_TEST_RUNTIME` 后增加内置 pnpm 离线迁移验证。`test-plugin-hmr.cjs` 默认读取 staging，也可指定包含内核和 tools 的同一运行时目录。

- staging 后运行该平台目录下的 dsh CLI，以 `web --patch desktop-patch.yml --dump-config` 验证组合树。
- 无头启动服务后，使用就绪 token URL 换取 cookie（303），再携带 cookie 请求首页（200）；token 仅可兑换一次。
- 客户端 bundle 使用首页 HTML 中 `/plugins/??…&rev=<hash>` 的精确 URL；验证其中的插件 id。单包路径和自行拼接的组合 URL 不受支持。
- Linux 无头启动依赖 node-pty 本机构建；将编译得到的 pty.node 放入 staging 的 node-pty/prebuilds/linux-x64/。Linux staging 不校验该预编译文件。
- 代理测试注入 resolveSystem，使用 HTTP origin、记录请求的上游代理和 TLS origin；验证外网路由、回环和内网直连、CONNECT TLS 及上游不可达时的 502。

### Electron

- `node build/test-window-chrome.cjs` 使用 staging 内的隔离 userData，覆盖 IPC 来源隔离、工作区目录选择入口、主题、配置控件、原生菜单、按钮安全区、折叠入口、缩放与全屏；截图位于 staging/window-chrome-test/。全屏检查会短暂显示窗口。
- `node build/test-desktop-browser.cjs` 使用 staging 隔离目录和本机 HTTP 页面验证官方浏览器界面、原生快捷键、保活、网页权限、工作区分区、弹窗及主 frame IPC。测试短暂显示窗口以验证真实键盘焦点，窗口未获得系统焦点（屏幕锁定或被其他窗口占用）时在快捷键步骤前失败；沿用 `DSHDESKTOP_TEST_ELECTRON` 与 `DSHDESKTOP_TEST_RUNTIME`。设置 `DSHDESKTOP_TEST_FULL=1` 同时激活运行时清单中的 full 预置插件。
- `DSHDESKTOP_TEST_ELECTRON` 指定 Electron；同时设置 DSHDESKTOP_TEST_RUNTIME（含 node_modules）和 DSHDESKTOP_TEST_HOME（staging 内隔离 profile）时验证真实内核。 真实内核以 `desktop-patch.yml` 组合启动，与应用一致；预览提示与模型引导弹窗在 frame 之后挂载，测试轮询关闭。
- macOS 原生按钮与标题栏配色 在 macOS 验证；Windows 检查其布局与选项。
- Linux 冒烟可用 `xvfb-run electron <仓库目录> --no-sandbox`；验收服务就绪、HTTP 可访问和无 Uncaught 日志。
- 页面检查通过 Playwright 注入 pluginApi 或 CDP 连接；CDP 检查结束时断开连接，调用 browser.close() 会关闭 Electron。
- Linux 关闭窗口检查发送 WM_DELETE_WINDOW ClientMessage；XDestroyWindow 和渲染进程 window.close() 不覆盖 BrowserWindow close 的 preventDefault 路径。
- Xvfb 仅检查托盘代码路径；图标显示须在原生桌面验证。

### 安装器

- NSIS 使用 `-WX` 编译；Linux 编译需要 Wine 64 位与 32 位支持。
- Windows 执行 `node build/test-installer-copy.mjs <makensis.exe> <NSIS插件目录> <7za.exe> [<完整载荷.7z> <win-unpacked目录>]`。
- 验证超过 260 字符的路径、SHA256、首次与覆盖安装、额外文件保留、占用失败与解除占用后的重试。
- 附加完整载荷时逐文件检查真实应用；测试仅写 staging/installer-copy-test-* 和临时日志，不写注册表或快捷方式。
