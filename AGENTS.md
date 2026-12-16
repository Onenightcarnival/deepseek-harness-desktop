# 协作规范

DSH Launcher 是 DeepSeek Harness 官方桌面客户端的第三方 Windows x64 启动器。当前主干交付 Tauri 2 启动器。工作区、会话、浏览器和内核运行时由官方客户端提供。

## 文档、注释与 UI 文案

1. **声明式**。直接陈述职责、契约、状态和行为。
2. **仅呈现设计结果**。省略作者动机、推导过程、方案比较和自我解释。
3. **结构清晰**。标题划分主题，列表呈现并列项，表格表达对应关系。每项一个结论。

| 载体 | 内容 |
|---|---|
| 文档 | 功能、用法、配置、边界与约束。同一事实保留一个来源，其余位置链接到该来源 |
| 代码注释 | 职责、输入输出、契约与非显然的边界。JavaScript 函数使用 JSDoc，Rust 接口使用文档注释。避免复述代码 |
| UI 文案 | 字段名称、状态、动作和必要提示。诊断细节按需展开，详细说明放入文档 |

- 界面提供简体中文和英文，默认跟随系统语言。两种语言的键集和插值参数保持一致。
- 按功能分组展示字段、状态和操作。只读原因随限制显示，精选卡片直接展示插件说明。
- 数据上传、权限扩大和不可逆操作的风险在操作处呈现。迁移确认显示覆盖范围，Auto Review 单独确认。

## 文档维护

| 变更 | 同步更新 |
|---|---|
| 安装、升级、界面、配置、构建或发布 | [README.md](README.md) |
| 旧数据识别、导入范围、冲突处理或恢复 | [迁移指南](docs/migration.md) |
| 文件职责、运行约束、验证命令或测试输入 | 本文件的[文件地图](#文件地图)、[运行约束](#运行约束)与[验证](#验证) |

文档和注释随行为更新，删除失效说明和历史排错过程。命令说明列明平台、依赖和输入。中英文说明的功能、边界与约束保持一致。`CLAUDE.md` 仅包含 `@AGENTS.md`。

## 文件地图

### Windows 主程序

下表中的 Rust 模块位于 [src-tauri/src](src-tauri/src)。

| 模块 | 职责 |
|---|---|
| `main.rs` | Tauri 入口、命令分发、来源校验、应用状态、写操作互斥、profile 事务回调 |
| `shell.rs` | 无边框窗口、托盘、主题、关闭行为和权限确认 |
| `platform.rs` | Windows 安装位置、进程、登录项、系统唤醒、DPAPI、签名验证和系统代理解析 |
| `desktop.rs` | 官方安装结构与 ASAR 校验、客户端启动、运行时调用、匿名管道 |
| `installer.rs` | 官方稳定版清单、断点续传、安装包校验、进度和安装状态 |
| `catalog.rs` | 精选目录、版本匹配、缓存、摘要校验、插件互斥和启动器更新检查 |
| `config.rs` | 数据目录、设置归一化、原子写入、旧版加密记录兼容 |
| `proxy.rs` | HTTP 与 CONNECT 回环转发、直连规则、请求客户端 |
| `smoke.rs` | 隔离测试目录、窗口状态检查和 WebView2 测试入口 |

### 界面与配置事务

下表中的文件位于 [launcher](launcher)。

| 文件 | 职责 |
|---|---|
| `index.html`、`style.css`、`ui.js` | 页面布局、窗口按钮、导航、状态和中英文文案 |
| `tauri.js` | 前端命令白名单和安装进度订阅 |
| `installer-ui.js`、`catalog-icons.js` | 客户端安装交互、精选插件图标 |
| `mark.svg`、`launcher.ico`、`whale-*.webp`、`currents.js` | 矢量标志、Windows 图标、明暗主题主视觉和粒子动效 |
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
| [tauri-web.cjs](build/tauri-web.cjs) | 复制前端白名单至 `staging/tauri-web`，将 profile 事务打包为 `staging/profile-worker.cjs` |
| [launcher-art.cjs](build/launcher-art.cjs) | 按尺寸生成 ICO，24 px 及以下使用简化图形 |
| [tauri-package.cjs](build/tauri-package.cjs) | 命名本地安装包和免安装版，分别计算 SHA-256 |
| [release.yml](.github/workflows/release.yml) | 标签校验、构建、测试和单个安装包发布 |
| [build/reference](build/reference) | JavaScript 测试使用的客户端检测、下载与更新行为基准。生产入口在 Rust 模块中 |

## 运行约束

### 窗口与进程

- 顶部窗口控制区独立于滚动内容和业务操作锁。关闭按钮统一走 `CloseRequested` 与托盘逻辑。生产版使用单实例，测试版使用隔离实例。
- Tauri 命令限定于本地 `main` 窗口。前端无文件系统、Shell 或任意命令执行权限。新增动作同时检查前端白名单、Rust 分发和参数校验。
- 官方安装检测核对 `resources/app.asar`、`resources/runtime/cli/bin/dsh.cmd` 和 `resources/runtime/primary-runtime/dependencies/node/bin/node.exe`。读取 ASAR 后及时释放文件句柄。
- profile 模块嵌入主程序，按操作调用官方运行时。参数、备份和凭据通过匿名管道传递。插件来源作为独立 CLI 参数传入。
- 代理配置由 Rust 主进程加密落盘。子进程只接收回环代理地址。主进程按目标选择直连、系统或手动代理。

### 安装与更新

- 官方安装包来源限固定 Windows x64 清单或本地对话框。下载、缓存、验签及安装由主进程处理。运行前复核签名和版本，结束后重新检测实际安装。
- 公开迁移路径为 `v0.3.2` 桌面壳直接迁移到首个 Tauri 启动器。安装器不接管旧桌面壳的卸载。Electron 启动器仅用于内部测试，兼容钩子按 GUID、默认路径、版本、文件和卸载命令识别，经用户确认后调用固定卸载文件。静默安装不移除测试版。
- 官方账号和日志配置只修改 `ui-settings-account.disabled`、`ui-account-notifications.disabled` 和 `session-log-deepseek.config.enabled`。保留显式选择与共享覆盖，重新开启上传由主进程确认。
- 常规更新源只对识别出的官方地址做同目录改名，按客户端版本保留备份。设置页扩展通过独立文件 URL 挂载。保留官方强制更新策略。
- 启动器更新检查和发布工作流共用 [标签与文件名约定](README.md#发布)。同时匹配语义版本和同版本安装包，排除草稿、旧壳产物和单独的免安装版。

### 插件与迁移

- 插件与激活清单只通过官方 CLI 变更。精选安装要求内核版本精确匹配和 SHA-256 验证。安装前复核全家桶与独立子包的互斥状态。
- 插件环境只维护 `profiles/desktop`。切换策略、编辑和恢复备份涉及启用所有依赖构建时，由主进程确认。重装跳过安装脚本与 pnpmfile。
- 旧版 `profiles/web` 和会话文件保持只读。迁移界面仅提交快照标识、候选编号、备份编号和确认状态。写入前重新计算候选项、检查运行状态并备份。
- 离线包在扫描和安装时校验内容，链接目录复核清单。来源路径和摘要留在事务模块。恢复前复核后续修改，冲突时停止恢复。

## 验证

按[构建环境](README.md#构建与发布)准备 Windows x64 开发机。在仓库根目录执行，按变更范围选择检查。发布顺序以 [Windows Launcher 工作流](.github/workflows/release.yml) 为准。

| 命令 | 覆盖范围与输入 |
|---|---|
| `npm run lint` | JavaScript 语法、格式与重复检查。规则见 `.oxlintrc.json` 和 `.oxlintrc.format.json` |
| `npm run format:check` | 只检查格式。`npm run format` 写回两空格缩进、单引号、无分号和多行尾逗号等格式 |
| `cargo fmt --manifest-path src-tauri/Cargo.toml --check` | Rust 格式，依赖 rustfmt |
| `npm test` | 前端打包边界、版本一致性、发布契约、配置、插件环境、迁移与回退 |
| `npm run test:native` | Rust 安装器、更新筛选、精选目录、代理、加密与托盘约束 |
| `npm run test:ui` | 短暂显示隔离的 WebView2 窗口，验证无边框控件、主题、语言、代理与精选页面。默认模拟未安装客户端 |
| `npm run dist` | 重新构建生产程序和 NSIS 安装包。`smoke` 特性仅供测试 |
| `npm run test:upgrade` | 在打包后运行，使用 Tauri 缓存中的 NSIS 编译模拟输入，验证升级与自启路径判断。测试不改写真实注册表 |

### 可选测试输入

| 环境变量 | 输入 | 对应检查 |
|---|---|---|
| `DSH_TEST_PNPM` | `pnpm.cjs` 入口的完整路径，另需 `tar` | `npm test` 增加本地 tgz 离线重装和锁文件校验 |
| `LAUNCHER_TEST_EXE` | 保留完整资源目录的官方 `DeepSeek Harness.exe` 副本 | `npm run test:ui` 增加已安装场景、工作区修改及迁移恢复 |
| `DSH_INSTALLER_FIXTURE` | 与官方稳定版清单一致的签名 EXE，需联网 | `signed_resume` 续传最后 256 KiB 并验证签名，不运行安装器 |
| `DSH_ELECTRON_FIXTURE` | 同一 Windows 账户创建的内部测试版 beta.11 隔离目录 `launcher-test-*`，含测试代理凭据和备份 | `electron_fixture` 验证测试版加密记录 |

最后两项均已准备时，先运行 `npm run test:native` 生成前端和事务模块，再执行以下命令。仅使用测试副本和临时配置。

```powershell
cargo test --release --locked --manifest-path src-tauri/Cargo.toml --features custom-protocol -- --include-ignored
```
