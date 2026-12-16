# DSH Launcher

[DeepSeek Harness Desktop](https://www.deepseek.com/harness/) 的第三方 Windows x64 启动器。管理官方客户端、插件和网络代理，支持从旧桌面壳迁移数据。

[安装与启动](#安装与启动) · [客户端设置](#官方客户端设置) · [插件](#插件管理) · [代理](#网络代理) · [更新与卸载](#更新与卸载) · [构建与发布](#构建与发布)

| 当前环境 | 操作 |
|---|---|
| 仍在使用 `v0.3.2` 桌面壳 | **先备份，再卸载旧壳**。按[迁移指南](docs/migration.md)直接升级到首个 Tauri 启动器 |
| 首次使用 | [安装 DSH Launcher](#安装启动器)，在「启动」页下载官方客户端 |
| 已有官方客户端 | [安装启动器](#安装启动器)，在「启动」页核对客户端版本和路径 |
| 官方客户端已初始化，旧配置待导入 | 从托盘退出官方客户端，打开[旧版迁移](docs/migration.md#导入旧版配置) |

## 安装与启动

- **运行环境**　Windows x64、WebView2。安装器可联网补装 WebView2。
- **官方客户端**　单独安装，适配基线为 `0.3.0-rc.3`。插件和迁移功能使用客户端自带的 Node.js 与 CLI。
- **登录**　启动器免登录。模型服务按各自要求配置凭据。

### 外观与动画

「鲸歌」采用黑白近景粒子剪影，默认跟随系统外观。任务栏、开始菜单和托盘共用黑底白鲸图标。

| 入口 | 操作 |
|---|---|
| 顶栏 · 暂停 / 继续 | 控制首页剪影与侧栏波纹，本次运行有效。系统启用减少动态效果时默认暂停 |
| 顶栏 · 月亮 / 太阳 | 切换并保存深色或浅色 |
| 设置 → 外观 → 主题 | 跟随系统、浅色、深色 |

### 安装启动器

**安装包**　`DSH-Launcher-Setup-<版本>-win-x64.exe`

| 来源 | SHA-256 校验依据 |
|---|---|
| [本地构建](#构建与发布)，首发前可用 | 安装包同目录的 `SHA256SUMS.txt` |
| [GitHub Releases](https://github.com/Onenightcarnival/deepseek-harness-desktop/releases)，首发后可用 | 对应版本的发布说明 |

**安装包未签名。** 在安装包目录打开 PowerShell，运行以下命令并输入文件名。摘要一致后运行安装包，安装到当前 Windows 账户。

```powershell
$file = Read-Host '安装包文件名'
(Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash
```

### 启动官方客户端

**DSH Launcher → 启动**　「选择程序」右侧的下拉按钮打开「客户端管理」。下载需要代理时，先[保存代理设置](#网络代理)。

| 客户端状态 | 操作 |
|---|---|
| 尚未安装 | 「下载并安装」→ 校验通过 →「安装客户端」 |
| 已有官方安装包 | 「客户端管理」→「选择本地安装包」 |
| 已安装但未识别 | 「选择程序」→ 官方安装目录中的 `DeepSeek Harness.exe` |
| 就绪 | 「启动客户端」 |
| 运行中 | 「返回客户端」 |

**首次启动**　取消勾选官方安装器的「安装后自动运行」。如已运行，从托盘退出，再通过 DSH Launcher 启动。启动器在此时应用代理参数和首次配置。

<details>
<summary>下载与校验</summary>

- 在线下载核对大小和 SHA-512，支持暂停和跨启动续传。服务器忽略续传请求时重新下载。取消下载会清除未完成的文件。
- 本地安装使用缓存副本，保留原文件。
- 缓存后和运行前均核验 Windows 签名、发布者、产品及版本。验签可能需要联网。校验失败或版本低于已安装版本时停止安装。

</details>

## 官方客户端设置

从托盘退出官方客户端 → 在启动器中刷新 → 修改「设置 → 官方客户端」→ 重新启动客户端。

三项默认关闭。启动器仅补齐缺失的账号和日志设置。存在共享覆盖或配置冲突时，对应选项只读。

| 选项 | 关闭时 | 仍然生效 |
|---|---|---|
| 登录与意见反馈 | 隐藏登录、意见反馈、账号设置、通知和退出登录入口 | 已有登录状态、常规设置、独立消息反馈、欢迎页和服务端认证 |
| 上传会话日志（官方模型 API） | 后续请求不附带 `dsh_session_log` | 模型请求正文和子智能体归属请求头 |
| 内置更新与渠道选择 | 停用常规自动和手动更新检查，隐藏「版本与更新」 | 启动器手动检查、[官方强制更新策略](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.3/apps/desktop/README.md#mandatory-update-policy) |

**重新开启日志上传可能补传关闭期间的会话记录，需单独确认。**

<details>
<summary>配置文件与更新源</summary>

- [账号菜单](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.3/packages/client/ui-settings-account/src/client/AccountMenu.tsx)与[会话日志](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.3/packages/session/session-log-deepseek/README.md)的覆盖项位于 `profiles/desktop/cordis.patch.yml`。
- 关闭内置更新后，`resources/app-update.yml` 在原目录改名为 `app-update.yml.launcher-disabled-<客户端版本>`。客户端仍调度检查，常规检查在请求更新源前停止。
- `profiles/desktop/.launcher/update-settings/` 中的扩展隐藏更新渠道和当前版本。启动页显示客户端版本。官方 EXE、`app.asar` 和系统网络规则保持原样。
- 开启内置更新后，启动器恢复当前版本的更新源并撤销扩展挂载。设置对直接打开的客户端也生效。
- 切换失败时，核对更新源、同名备份、安装目录写入权限和 desktop 配置。

</details>

## 插件管理

**写入条件**　官方客户端已完成首次初始化，已从托盘退出，启动器已刷新。进程状态未知时禁止修改。变更在下次启动客户端时生效。

| 入口 | 功能 |
|---|---|
| 精选插件 | 查看包名、说明、版本和安装状态。目录缓存一小时，支持手动刷新 |
| 插件管理 | 安装 npm 包、指定版本（如 `@scope/plugin@1.0.0`）、导入 `.tgz`、链接目录、移除插件 |
| 插件环境 | 核对运行时、依赖布局和缺失包，维护 pnpm 工作区 |

- 精选页按内核主、次版本（`x.y`）选择最新的 Toolkit。根清单 `engines.dsh` 指定的上下限包含预发布版本的比较。旧版未声明范围时，使用 `@deepseek-ai/dsh` 依赖的主、次版本。安装和下载均校验 SHA-256。
- **全家桶与独立子包互斥。** 切换前先移除冲突包。
- 仅安装可信插件。保留本地包、源目录和下载缓存，供重装依赖使用。源目录变更会影响链接的插件。

### 插件环境

工作区文件为 `profiles/desktop/pnpm-workspace.yaml`。工作区或插件清单变化后，先刷新再编辑。

| 操作 | 结果 |
|---|---|
| 编辑配置 | 支持 `hoisted` 和 `isolated`。更改布局时重装依赖。自定义安装根目录和跨目录工作区需手动维护 |
| 切换到 hoisted | 保留其他工作区选项 |
| 恢复默认 | 使用当前目录、`nodeLinker: hoisted` 和 `autoInstallPeers: false` |
| 重装依赖 | 默认离线，冻结已有锁文件，跳过安装脚本和 pnpmfile。缺包时可允许联网补齐。失败时尝试恢复原环境 |
| 恢复备份 | 要求插件清单匹配。仅配置备份还要求布局兼容。完整恢复会替换依赖目录 |
| 恢复中断的维护 | 恢复上次未完成操作前的环境 |

**「允许所有依赖执行构建脚本」默认关闭。** 开启 `dangerouslyAllowAllBuilds` 后，当前和将来的直接、间接依赖均可在安装时执行本机代码。切换开关只备份和保存配置。单独授权使用 [pnpm 的 allowBuilds](https://pnpm.io/settings/build#allowbuilds)。

## 网络代理

1. 在「网络代理」选择「直连」「系统代理」或「手动 HTTP 代理」。
2. 点击「保存」→「测试已保存的连接」，核对 GitHub 连接结果。
3. 退出官方客户端，通过启动器重新启动。**代理转发期间保持启动器运行。**

系统模式使用 Windows 解析的 HTTP 代理。手动模式支持认证和直连地址，如 `*.example.com`、`10.*`。客户端、Host 和 CLI 通过随机回环端口转发，回环地址始终直连。直接运行或客户端自行重启时，代理参数可能不同。

## 窗口与托盘

| 入口 | 行为 |
|---|---|
| 顶部空白区、标题、左上角品牌区 | 拖动窗口，双击最大化或还原 |
| 右上角 GitHub 图标 | 打开项目仓库 |
| 设置 → 外观 | 简体中文或 English，浅色或深色。默认跟随系统。关闭 Windows 动画效果后，启动页保持静态 |
| 设置 → 启动与电源 | 开机自启只打开启动器。防止休眠覆盖由启动器启动的客户端整个运行期，含空闲时间 |
| 设置 → 系统托盘 | 分别设置启动、最小化和关闭时的托盘行为。禁用托盘图标会停用关联选项 |
| 托盘图标 | 单击图标或再次打开启动器可恢复窗口 |

- **托盘开启**　代理转发、防止休眠或执行任务期间，关闭窗口后启动器继续运行。
- **托盘关闭**　代理转发期间退出启动器，系统会提示连接将断开。

## 更新与卸载

| 操作 | 入口 |
|---|---|
| 更新启动器 | 设置 → 启动器更新 → 检查更新 → 下载更新 |
| 更新官方客户端 | 启动 → 客户端管理 → 检查客户端更新。使用[稳定频道](https://download.deepseek.com/dsh-desk/feeds/win-x64/stable.yml)，支持同版本重装和 Toolkit 兼容性检查 |
| 卸载官方客户端 | 启动 → 客户端管理 → 系统卸载管理 → DeepSeek Harness |
| 卸载启动器 | Windows → 已安装的应用 → DSH Launcher |

**卸载启动器或更换客户端目录前**，如需保留官方更新功能，先在[官方客户端设置](#官方客户端设置)中开启「内置更新与渠道选择」。

### 启动器原地更新

安装版从最近 100 条 Release 中选择带同版本 Windows x64 安装包的最高语义版本，包含预发布版。下载使用启动器代理，支持后台下载、取消和重试。

| 校验完成后的操作 | 结果 |
|---|---|
| 立即重启 | 退出启动器，覆盖安装到原目录，自动启动新版 |
| 退出时安装 | 本次运行中退出启动器时安装，下次手动启动新版。隐藏到托盘时继续等待 |
| 取消计划 | 保留已下载的更新，取消本次退出时的安装计划 |

**更新期间代理转发会中断。** 正在使用启动器代理的官方客户端需要在更新后通过启动器重新启动。

安装包未签名。下载后与执行前均校验 GitHub 发布附件的 SHA-256、大小、产品名和版本。校验失败时阻止安装。免安装版或安装记录与当前程序不匹配时，点击「打开安装器」进入安装向导，原 EXE 保留。

## 数据目录

「启动 → 客户端管理 → 数据目录」打开 `DSH_HOME`。默认路径为 `%USERPROFILE%\.dsh`。启动页支持复制客户端位置和插件目录。

| 路径 | 内容 |
|---|---|
| `%APPDATA%\DSH Launcher` | 启动器设置、精选缓存、`packages` 插件包、`desktop-installers` 官方安装包、`launcher-updates` 启动器更新包、`migrations` 迁移备份 |
| `%DSH_HOME%\profiles\desktop` | 官方客户端插件、工作区和配置覆盖项 |
| `%DSH_HOME%\profiles\web` | [旧版迁移](docs/migration.md)的只读来源 |
| `%DSH_HOME%\backups\desktop-plugin-environment` | 插件环境备份 |

代理密码和迁移备份由当前 Windows 账户的 DPAPI 加密。工作区与备份可能包含私有源配置和凭据，请勿公开。

## 构建与发布

**开发环境**　Windows x64、Visual Studio C++ Build Tools、Windows SDK、WebView2、Rust stable MSVC、rustfmt、Node.js 24、npm 10。

工具链与缓存目录需支持硬链接。自定义路径使用 `CARGO_HOME`、`RUSTUP_HOME` 和 `CARGO_TARGET_DIR`。命令在仓库根目录的 PowerShell 中执行。

| 任务 | 命令 |
|---|---|
| 安装依赖 | `npm ci` |
| 启动开发窗口 | `npm start` |
| 从侧栏标志 `launcher/mark.svg` 生成窗口、托盘、安装和卸载图标 | `npm run art` |
| 检查与测试 | [验证命令和输入](AGENTS.md#验证) |
| 生成安装版和免安装版 | `npm run dist` |
| 验证安装升级判断 | `npm run test:upgrade`，在打包后执行 |

| 本地产物 | SHA-256 清单 |
|---|---|
| `dist/launcher/DSH-Launcher-Setup-<版本>-win-x64.exe` | `dist/launcher/SHA256SUMS.txt` |
| `dist/launcher/portable/DSH-Launcher-<版本>-win-x64.exe` | `dist/launcher/portable/SHA256SUMS.txt` |

免安装版依赖已安装的 WebView2，与安装版共用数据目录。

### 发布

[Windows Launcher 工作流](.github/workflows/release.yml)只上传 `DSH-Launcher-Setup-<版本>-win-x64.exe`，SHA-256 写入 Release 正文。

| 触发方式 | 结果 |
|---|---|
| 手动运行 | 按源码版本构建 Actions 产物，不发布 |
| 推送 `vX.Y.Z`，如 `v0.5.3` | 正式 Release |
| 推送预发布标签，如 `v0.5.0-rc.1` | 预发布 Release |

**标签决定发布版本。** 工作流仅在 CI 工作目录内同步 npm 和 Cargo 版本。推送 `v0.5.3` 时，程序版本为 `0.5.3`，安装包为 `DSH-Launcher-Setup-0.5.3-win-x64.exe`。源码版本保持不变。

在已[验证](AGENTS.md#验证)的待发布提交上，使用有仓库写权限的账户执行。

```powershell
$version = Read-Host '发布版本号（不含 v）'
git tag "v$version"
if ($LASTEXITCODE -eq 0) { git push origin "refs/tags/v$version" }
```

[协作规范](AGENTS.md) · [MIT 许可证](LICENSE)
