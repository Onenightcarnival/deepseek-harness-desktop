# 协作规范

**DSH Launcher** · Windows x64、macOS Apple 芯片 · Tauri 2 · WebView2、WebKit

启动器管理安装、启动、代理、插件和迁移。官方客户端提供工作区、会话、浏览器和内核运行时。

## 文档、注释与 UI 文案

1. 采用**声明式**表达，直接陈述职责、契约、状态和行为。
2. **只呈现设计结果**，省略作者动机、推导过程、方案比较和自我解释。
3. **用结构表达逻辑**，每项一个结论。标题区分任务，步骤标明顺序，列表并列要点，表格对应条件与结果。

| 载体 | 内容 |
|---|---|
| 文档 | 功能、用法、配置、边界与约束。同一事实只维护一处，其他位置引用链接 |
| 代码注释 | 职责、输入输出、契约与非显然的边界。JavaScript 函数用 JSDoc，Rust 接口用文档注释，避免复述代码 |
| UI 文案 | 字段、状态、动作和必要提示。诊断按需展开，详细说明归入文档 |

- 界面提供简体中文和英文，默认跟随系统语言。两种语言的键集和插值参数保持一致。
- 按功能分组展示字段、状态和操作。只读原因随限制显示，精选卡片直接展示插件说明。
- 数据上传、权限扩大和不可逆操作的风险在操作处呈现。迁移确认显示覆盖范围，Auto Review 单独确认。

## 文档维护

| 变更 | 同步更新 |
|---|---|
| 简介、功能清单、运行环境、启动器安装或界面截图 | [README.md](README.md) |
| 客户端安装与设置、插件、代理、外观、窗口、更新、卸载或数据目录 | [使用说明](docs/usage.md) |
| 开发环境、构建命令、产物或发布流程 | [构建与发布](docs/development.md) |
| 旧数据识别、导入范围、冲突处理或恢复 | [迁移指南](docs/migration.md) |
| 文件职责、运行约束、验证命令或测试输入 | [文件地图](#文件地图)、[运行约束](#运行约束)、[验证](#验证) |

- 行为变更同步更新文档和注释，删除失效说明和历史排错过程。
- 命令列明平台、依赖和输入。中英文说明保持相同的功能、边界与约束。
- README 包含简介、截图、功能清单、按环境区分的入口、启动器安装和文档索引。功能细节链接到 `docs`。
- 截图保存在 `docs/images`，使用演示数据，不含本机路径和账号。对应界面变化后重新生成。
- `CLAUDE.md` 仅包含 `@AGENTS.md`。

## 文件地图

### 主程序 · [src-tauri/src](src-tauri/src)

| 模块 | 职责 |
|---|---|
| `main.rs` | Tauri 入口、命令分发、来源校验、应用状态、写操作互斥、profile 事务回调 |
| `shell.rs` | 托盘、主题、关闭行为和权限确认 |
| `platform/mod.rs` | 平台接口清单。两个实现提供相同的常量和函数，其余模块不含平台分支 |
| `platform/windows.rs` | 安装位置、任务栏图标、进程、登录项、系统唤醒、DPAPI、Authenticode 验证、NSIS 原地更新和系统代理解析 |
| `platform/authenticode.rs` | Windows 原生签名信任链、发布者、版本资源与错误码。客户端安装、自更新和镜像构建共用 |
| `platform/welcome.rs` | Windows 启动阶段的欢迎页识别和「稍后配置」操作 |
| `platform/macos.rs` | 应用包结构、程序坞与退出事件、进程、登录项、系统唤醒、密钥文件加密、磁盘映像挂载与 Developer ID 验证、应用包安装和系统代理解析 |
| `desktop.rs` | 官方安装结构与 ASAR 校验、客户端启动、运行时调用、匿名管道 |
| `installer.rs` | 安装源选择、GitHub 镜像与官方稳定版清单、断点续传、安装包校验、进度和安装状态 |
| `catalog.rs` | 精选目录、版本匹配、缓存、摘要校验和插件互斥 |
| `updater.rs` | 启动器发布筛选、下载与校验、退出时安装和平台更新入口 |
| `config.rs` | 数据目录、设置归一化、原子写入、旧版加密记录兼容 |
| `proxy.rs` | HTTP 与 CONNECT 回环转发、直连规则、请求客户端、GitHub 附件下载的重定向范围 |
| `smoke.rs` | 隔离测试目录、窗口状态检查和 WebView 测试入口 |

### 界面与配置事务 · [launcher](launcher)

| 文件 | 职责 |
|---|---|
| `index.html`、`style.css`、`ui.js` | 页面布局、窗口按钮、导航、状态和中英文文案。`macCopy` 覆盖 macOS 的系统用语 |
| `tauri.js` | 前端命令白名单、官方客户端安装与启动器更新进度订阅 |
| `installer-ui.js`、`catalog-icons.js` | 客户端安装交互、安装源选择、精选插件图标 |
| `mark.svg`、`launcher.ico`、`launcher.icns`、`launcher.png` | 侧栏鲸鱼标志与同源的 Windows、macOS 多尺寸图标 |
| `whalesong.js`、`currents.js` | 鲸歌近景剪影与粒子渲染、侧栏波纹、明暗转场和两种外观的动画调度 |
| `azure.js`、`azure.css`、`azure-*.webp` | 实验性原画外观、昼夜背景、角色立绘、鲸鱼和海鸟动效 |
| `desktop-skin.js`、`skins/` | 官方客户端皮肤识别、切换、昼夜插画、按场景生成的主题色板、首页与主会话背景 |
| `profile-worker.js`、`desktop.js` | profile 事务、CLI 参数校验、代理环境和插件操作 |
| `desktop-settings.js`、`update-policy.js` | 账号与日志设置、共享覆盖检测、常规更新源和设置页扩展 |
| `profile-environment.js`、`environment-ui.js` | pnpm 工作区、构建授权、依赖重装和备份恢复 |
| `migration.js`、`preferences.js` | 来源检测、候选项与扫描快照、启动偏好归一化 |
| `migration-patch.js`、`migration-sessions.js` | YAML 合并、会话完整性与权限模式检查 |
| `migration-local.js`、`migration-store.js` | 本地包校验、缓存、加密备份、回退和恢复前差异检查 |
| `migration-ui.js`、`migration.css` | 迁移列表、预览、独立操作栏和恢复入口 |

### 构建与交付

| 文件 | 职责 |
|---|---|
| [package.json](package.json)、[Cargo.toml](src-tauri/Cargo.toml) | npm 命令、应用版本、依赖和 Rust 构建特性 |
| [tauri.conf.json](src-tauri/tauri.conf.json)、[hooks.nsh](src-tauri/hooks.nsh) | 窗口能力、NSIS、旧启动器识别、快捷方式和自启项归属检查 |
| [tauri.macos.conf.json](src-tauri/tauri.macos.conf.json) | macOS 的系统标题栏、应用包图标、最低系统版本和临时签名 |
| [desktop-skins.cjs](build/desktop-skins.cjs) | 为每套预置皮肤生成同名插件包，随主程序内嵌 |
| [skin-previews.cjs](build/skin-previews.cjs) | 用 sharp 将预置皮肤的昼夜插画缩小为「客户端皮肤」卡片的预览图 |
| [tauri-web.cjs](build/tauri-web.cjs) | 复制前端白名单并生成皮肤预览图至 `staging/tauri-web`，将 profile 事务打包为 `staging/profile-worker.cjs` |
| [launcher-art.cjs](build/launcher-art.cjs) | 从侧栏标志生成 ICO、ICNS 和 PNG。ICO 在 24 px 及以下减少留白，macOS 图标按系统规格留边 |
| [tauri-dist.cjs](build/tauri-dist.cjs) | 按平台选择 NSIS 或应用包，启用 `custom-protocol` 特性 |
| [tauri-package.cjs](build/tauri-package.cjs) | 核验图标，Windows 命名安装器和免安装版，macOS 用 `hdiutil` 生成磁盘映像，计算 SHA-256 |
| [verify-windows.rs](src-tauri/examples/verify-windows.rs) | Windows 镜像构建的原生校验入口，只读取安装包 |
| [desktop-mirror.cjs](build/desktop-mirror.cjs) | 下载当前平台的官方稳定版安装包，核对清单摘要、签名者和版本，原样保存到 `dist/mirror` |
| [release.yml](.github/workflows/release.yml)、[release-version.cjs](build/release-version.cjs) | 标签构建在 CI 工作目录内同步 npm、Cargo 及锁文件中的应用版本，手动构建沿用源码版本。每次运行产出两个平台的启动器和官方安装包镜像共四个文件，发布任务核对摘要，标签构建将其上传到 Release |
| [build/reference](build/reference) | JavaScript 测试使用的客户端检测、下载与更新行为基准。生产入口在 Rust 模块中 |

## 运行约束

### 窗口与进程

- **平台**　平台差异集中在 `platform` 模块。新增平台行为时两个实现同步提供同名接口，并更新 `platform/mod.rs` 的接口清单。
- **窗口**　生产版单实例，测试版隔离运行。窗口按钮独立于内容滚动和业务操作锁。关闭事件统一经 `CloseRequested` 处理托盘行为。macOS 使用系统窗口按钮，应用菜单的退出与托盘退出走同一检查。
- **拖动**　Windows 的标题栏和品牌区使用 WebView2 原生拖动区域，右侧按钮组和模态对话框除外。macOS 和不支持原生拖动区域的 WebView2 使用 Tauri 拖动标记。
- **外观**　仅 `general.experimentalAppearance` 为布尔值 `true` 时启用原画。立绘和海景随应用打包，首次启用时加载。两种外观共用明暗设置、暂停状态和动画时钟。
- **客户端皮肤**　以 desktop profile 的插件声明和安装清单为准。启动器只向官方 CLI 提交内嵌包的本地路径或指定插件名。切换前检查客户端退出状态。「客户端皮肤」页的卡片只提交皮肤标识，预览图在构建时生成。
- **命令**　仅接受本地 `main` 窗口请求，发布构建校验页面来源。前端无文件系统、Shell 或任意命令执行权限。新增动作同步检查前端白名单、Rust 分发和参数校验。
- **运行时**　主程序内嵌 profile 模块，按操作调用官方运行时。参数、备份和凭据通过匿名管道传递。插件来源作为独立 CLI 参数传入。
- **客户端启动**　macOS 经 `/usr/bin/open` 打开应用包，系统权限归属客户端。代理参数和环境变量随命令传递，命令在客户端退出后结束。
- **欢迎页**　Windows 仅检查本次创建的客户端进程的首个可见窗口，使用 UI Automation 按控件 ID 选择「添加 API Key → 稍后配置」。不读取输入框，不写入凭据。
- **代理**　Rust 主进程加密保存代理密码。每次启动客户端时重新读取已保存的代理配置，按目标选择直连、系统或手动代理。子进程只接收回环代理地址。连接测试访问 npm 官方源。

官方客户端检测要求以下文件齐全。读取 ASAR 后释放文件句柄。资源目录在 Windows 为主程序同级的 `resources`，在 macOS 为应用包的 `Contents/Resources`。

| 文件 | Windows | macOS |
|---|---|---|
| 主程序 | `DeepSeek Harness.exe` | `Contents/MacOS/DeepSeek Harness` |
| 应用归档 | `app.asar` | `app.asar` |
| CLI 入口 | `runtime/cli/bin/dsh.cmd` | `runtime/cli/bin/dsh` |
| Node.js 运行时 | `runtime/primary-runtime/dependencies/node/bin/node.exe` | `runtime/primary-runtime/dependencies/node/bin/node` |

### 安装与更新

| 对象 | 约束 |
|---|---|
| 官方客户端 | 仅接受本仓库 Release 的同名镜像附件、固定的官方清单或本地对话框选定的安装包。主进程下载、缓存、验签、安装，安装前复核签名和版本，结束后重新检测 |
| 安装源 | 默认优先 GitHub 镜像。GitHub 无法访问、没有当前平台的镜像或镜像低于已安装版本时使用官方清单。镜像地址限定为 `v<版本>` 标签下的官方文件名，摘要取 GitHub 为附件计算的 SHA-256 |
| macOS 安装 | 校验磁盘映像签名的 Developer ID 团队标识后只读挂载，再校验应用包的签名，将应用包复制到应用程序目录并换名替换。签名校验不依赖网络和公证查询。同名应用包不是官方客户端时须经主进程确认 |
| 公开版桌面壳 | [v0.3.2 直接迁移到首个 Tauri 启动器](docs/migration.md)。安装器不卸载旧桌面壳 |
| 内部测试版启动器 | Electron 兼容钩子核对 GUID、默认路径、版本、文件和卸载命令。用户确认后调用固定卸载文件。静默安装保留测试版 |
| 官方内置更新 | Windows 仅对识别出的官方更新源做同目录改名，按版本保留备份。设置页扩展通过独立文件 URL 挂载。保留强制更新策略。macOS 的更新源位于受签名保护的应用包内，内置更新保持开启，启动器不修改应用包 |
| 启动器更新 | 遵循[发布约定](docs/development.md#发布)。主进程限定仓库、资产地址、版本、大小和 SHA-256。执行前复核文件，前端仅提交动作 |
| 原地安装 | Windows 当前程序与 NSIS 卸载记录匹配时使用 `/UPDATE /P`，立即重启附加 `/R`。退出时安装须明确选择，隐藏到托盘不触发安装 |
| macOS 启动器更新 | 校验后退出并打开磁盘映像，由用户替换应用包 |

### 账号与日志

保留显式选择与共享覆盖。重新开启上传须经主进程确认。

**可写字段**

- `ui-settings-account.disabled`
- `ui-account-notifications.disabled`
- `session-log-deepseek.config.enabled`

### 插件与迁移

- **安装**　插件与激活清单只通过官方 CLI 变更。精选包按内核主、次版本匹配，遵守声明的版本上下限并通过 SHA-256 校验。安装前复核全家桶和独立子包的互斥状态。
- **维护**　仅写入 `profiles/desktop` 对应的插件环境。切换策略、编辑或恢复备份时，启用所有依赖构建须经主进程确认。重装跳过安装脚本与 pnpmfile。
- **扫描**　旧版 `profiles/web` 和会话文件只读。全选仅覆盖可导入项和差异项。离线包在扫描和安装时校验内容，链接目录复核清单。路径和摘要保留在事务模块。
- **写入**　界面仅提交快照标识、候选编号、备份编号和确认状态。写入前重算候选项、检查运行状态并备份。
- **恢复**　复核迁移后的修改，冲突时停止恢复。

## 验证

[构建环境](docs/development.md#构建) · Windows x64 或 macOS Apple 芯片 · 仓库根目录 · [发布检查顺序](.github/workflows/release.yml)

按变更范围执行对应检查。平台专属代码在对应平台上验证。

| 命令 | 覆盖范围与输入 |
|---|---|
| `npm run lint` | JavaScript 语法、格式与重复检查。规则见 `.oxlintrc.json` 和 `.oxlintrc.format.json` |
| `npm run format:check` | 只检查格式。`npm run format` 写回两空格缩进、单引号、无分号和多行尾逗号等格式 |
| `cargo fmt --manifest-path src-tauri/Cargo.toml --check` | Rust 格式，依赖 rustfmt |
| `npm test` | 前端打包边界、版本一致性、发布契约、官方清单解析、配置、插件环境、迁移与回退 |
| `npm run test:native` | Rust 安装器、安装源与镜像筛选、更新筛选、精选目录、代理、加密、托盘约束和当前平台的平台层 |
| `npm run test:ui` | 隔离 WebView 窗口，验证窗口边框与控件、主题、语言、代理、精选页面、客户端皮肤页和模拟更新。Windows 另验证首次显示与托盘恢复后的任务栏图标、原地更新流程。测试版禁止执行更新安装器 |
| `npm run dist` | 重新构建生产程序。Windows 生成 NSIS 安装包和免安装版，macOS 生成磁盘映像。`smoke` 特性仅供测试 |
| `npm run test:upgrade` | Windows。在打包后运行，使用 Tauri 缓存中的 NSIS 编译模拟输入，验证升级与自启路径判断。测试不改写真实注册表 |

### 可选测试输入

| 环境变量 | 输入 | 对应检查 |
|---|---|---|
| `DSH_TEST_DRAG` | Windows 交互桌面，值为 `1` | `npm run test:ui` 按提示从顶部空白区向右、左上角品牌区向左各拖动至少 24 个物理像素，每次限时 60 秒，核对原生窗口坐标 |
| `DSH_TEST_PNPM` | `pnpm.cjs` 入口的完整路径，另需 `tar` | `npm test` 增加本地 tgz 离线重装和锁文件校验 |
| `LAUNCHER_TEST_EXE` | 保留完整资源目录的官方主程序副本。Windows 为 `DeepSeek Harness.exe`，macOS 为应用包内的 `Contents/MacOS/DeepSeek Harness` | `npm run test:ui` 增加已安装场景、工作区修改及迁移恢复。Windows 的 `welcome_to_workspace` 在交互式桌面使用临时配置验证欢迎页跳转 |
| `DSH_LAUNCHER_FIXTURE` | Windows 当前源码版本的启动器 NSIS 安装包 | `launcher_windows_installer` 检查自更新版本及官方客户端发布者限制，不运行安装器 |
| `DSH_INSTALLER_FIXTURE` | 与官方稳定版一致的安装包，需联网。Windows 为签名 EXE，macOS 为磁盘映像 | `signed_resume` 续传最后 256 KiB 并验证签名，不运行安装器。Windows 的 `signed_windows_installer` 验证原件、临时副本和内容篡改后的原生错误码。macOS 的 `disk_image_install` 另将应用包安装到临时目录 |
| `DSH_ELECTRON_FIXTURE` | 同一 Windows 账户创建的内部测试版 beta.11 隔离目录 `launcher-test-*`，含测试代理凭据和备份 | `electron_fixture` 验证测试版加密记录 |

### 原生集成测试

使用测试副本和临时配置。设置 `DSH_INSTALLER_FIXTURE` 和 `DSH_ELECTRON_FIXTURE`，Windows 另设 `LAUNCHER_TEST_EXE` 和 `DSH_LAUNCHER_FIXTURE`。`public_asset` 需联网获取高于 `0.5.0` 的公开启动器安装包，仅验证下载和安装前校验。

```powershell
node build/tauri-web.cjs
cargo test --release --locked --manifest-path src-tauri/Cargo.toml --features custom-protocol -- --include-ignored
```
