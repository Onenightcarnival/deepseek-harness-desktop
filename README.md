# DSH Launcher

[DeepSeek Harness Desktop](https://www.deepseek.com/harness/) 的第三方 Windows x64 启动器。支持下载和启动官方客户端、管理插件、配置代理、迁移旧桌面壳数据。启动器免登录，模型服务按各自要求配置凭据。

[下载启动器](https://github.com/Onenightcarnival/deepseek-harness-desktop/releases) · [更新与卸载](#更新与卸载) · [插件管理](#插件管理) · [网络代理](#网络代理) · [构建与发布](#构建与发布) · [协作规范](AGENTS.md)

| 当前环境 | 从这里开始 |
|---|---|
| 首次使用，或已有官方客户端 | [安装与启动](#安装与启动) |
| 已装 Electron 版 DSH Launcher 0.4 | [升级启动器](#升级启动器)，保留设置、代理凭据和迁移备份 |
| 使用过内置内核的旧桌面壳 | 先启动一次官方客户端，再用[旧版迁移](docs/migration.md)导入 `web` 配置 |
| 能查看旧会话，但输入框显示「会话不可用」 | [检查会话文件和 Auto Review](docs/migration.md#会话不可用) |

## 安装与启动

**运行环境**　Windows x64、WebView2。适配基线为官方客户端 `0.3.0-rc.2`。启动器和官方客户端分别安装。插件管理和迁移使用官方客户端随附的运行时与 CLI，无需另装 Node.js。

### 安装启动器

在 [Releases](https://github.com/Onenightcarnival/deepseek-harness-desktop/releases) 中选择 **DSH Launcher**，下载 `DSH-Launcher-Setup-<版本>-win-x64.exe`。预发布版本的标签带有 `-alpha`、`-beta` 或 `-rc` 等后缀。

**启动器安装包未签名。** 在下载目录打开 PowerShell，输入实际下载的文件名。将输出的 SHA-256 与该版本发布说明中的摘要核对，一致后运行安装包。

```powershell
$file = Read-Host '安装包文件名'
(Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash
```

安装器按当前 Windows 用户安装，缺少 WebView2 时联网补装。[本地构建](#构建与发布)的免安装版需要系统已安装 WebView2，与安装版共用数据目录。

### 启动官方客户端

打开 **DSH Launcher → 启动**。需要代理时先[保存代理设置](#网络代理)。

| 启动页状态 | 操作 |
|---|---|
| 未检测到客户端，尚未安装 | 点击「下载并安装」，校验通过后点击「安装客户端」 |
| 未检测到客户端，已有官方安装包 | 点击「选择程序」右侧的下拉按钮，进入「客户端管理 → 选择本地安装包」 |
| 已安装但未识别 | 点击「选择程序」，选择官方安装目录中的 `DeepSeek Harness.exe`。旧桌面壳的同名程序不适用 |
| 就绪 | 核对版本和客户端位置，点击「启动客户端」 |
| 运行中 | 点击「返回客户端」。需要修改插件时，从系统托盘退出官方客户端，再点击「刷新」 |

在官方安装器完成页**取消勾选安装后自动运行**，回到启动器启动客户端。已自动运行时，先从托盘完全退出客户端。直接使用官方快捷方式启动时，启动器的代理参数和首次配置不会应用。

## 更新与卸载

| 对象 | 入口 | 行为 |
|---|---|---|
| DSH Launcher | 设置 → 启动器更新 → 检查更新 | 检查带 Windows x64 安装包的版本，包含预发布版。点击「查看发布页」下载 |
| 官方客户端 | 启动 → 客户端管理 → 检查客户端更新 | 从[稳定频道](https://download.deepseek.com/dsh-desk/feeds/win-x64/stable.yml)下载更新，支持重装当前版本及检查 Toolkit 兼容性 |
| 官方客户端卸载 | 启动 → 客户端管理 → 系统卸载管理 | 打开 Windows「已安装的应用」，选择 DeepSeek Harness |
| 启动器卸载 | Windows → 已安装的应用 → DSH Launcher | 如需恢复官方内置更新，先按[官方客户端设置](#官方客户端设置)开启对应开关 |

官方客户端在线下载支持暂停、跨启动续传和取消。服务器忽略续传请求时从头下载，取消会移除部分文件。在线包核对大小和 SHA-512。本地包保留原件。两种来源在缓存后和安装前均检查 Windows 签名、发布者、产品和版本。验签可能需要联网。校验失败或版本低于已安装版本时停止安装。

### 升级启动器

从 Electron 版 DSH Launcher 0.4 升级到 Tauri 版时，保留已安装的官方客户端。

1. 完全退出旧启动器，备份 `%APPDATA%\DSH Launcher`，包括 `Local State`、`launcher.json` 和 `migrations`。
2. 运行新版安装器。默认目录中的旧版通过识别后，确认卸载旧版。安装器保留用户数据，核实旧程序和卸载记录已移除后继续安装。
3. 旧版位于自定义目录、安装记录不匹配或静默安装被阻止时，在 Windows「已安装的应用」中卸载旧版 **DSH Launcher**，保留数据，再运行新版安装器。
4. 在「设置 → 启动与电源」核对「开机自启」。安装器只清理目标已不存在且路径与旧版默认程序匹配的旧自启项。免安装版跳过安装迁移。

**回退限制**　新版可在原 Windows 账户下读取旧版加密记录。旧版无法读取新版写入的 DPAPI 记录。回退前另存新版数据，再按需恢复升级前的启动器备份。

## 官方客户端设置

入口为「设置 → 官方客户端」。三个选项默认关闭。启动器在启动前补齐缺失的账号和日志设置，保留已有明确选择。修改前从托盘退出客户端并刷新，修改后重新启动。共享配置覆盖或条目冲突时，对应选项只读。

| 选项 | 关闭时的效果 | 影响范围 |
|---|---|---|
| 登录与意见反馈 | 隐藏「更多」中的登录、意见反馈、账号设置、通知和退出登录入口 | 保留设置入口和已有登录状态。独立消息反馈、欢迎页和服务端认证不受影响 |
| 上传会话日志（官方模型 API） | 后续官方模型请求不附带 `dsh_session_log` | 模型请求正文和子智能体归属请求头仍按官方逻辑发送。**重新开启可能补传关闭期间的会话记录**，需单独确认 |
| 内置更新与渠道选择 | 停用客户端常规自动和手动检查，隐藏「版本与更新」分组 | 启动器仍可手动检查客户端更新。[官方强制更新策略](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/apps/desktop/README.md#mandatory-update-policy)仍生效 |

**更换客户端安装目录或卸载启动器前**，如需继续使用官方内置更新，先开启「内置更新与渠道选择」。该开关会恢复当前版本的更新源并撤销界面扩展。已应用的设置对直接打开的官方客户端也生效。

<details>
<summary>配置文件与更新源</summary>

- [账号菜单](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/client/ui-settings-account/src/client/AccountMenu.tsx)与[会话日志](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/session/session-log-deepseek/README.md)的覆盖项位于 `profiles/desktop/cordis.patch.yml`。
- 关闭内置更新时，启动器将官方安装目录的 `resources/app-update.yml` 改名为 `app-update.yml.launcher-disabled-<客户端版本>`。客户端仍调度检查，常规检查在请求更新源前停止。
- `profiles/desktop/.launcher/update-settings/` 下的本地扩展隐藏更新渠道和当前版本。实际版本显示在启动页。官方 EXE、`app.asar` 和系统网络规则保持原样。
- 更新源无法识别、同名备份内容冲突或写入权限不足时，检查客户端安装目录与 desktop 配置。

</details>

## 插件管理

首次启动官方客户端完成初始化后，从托盘完全退出客户端，在启动器中点击「刷新」。客户端运行中或进程状态未知时，插件修改不可用。变更在下次启动客户端时生效。

| 入口 | 操作 |
|---|---|
| 精选插件 | 查看包名、说明、版本和安装状态。目录缓存一小时，可手动刷新。匹配客户端版本且具备 SHA-256 摘要的包可安装或下载 |
| 插件管理 | 输入 npm 包名或 `@scope/plugin@1.0.0`，也可选择「从 .tgz 安装」「链接本地目录」或移除已安装的外部插件 |
| 插件环境 | 查看运行时、配置布局、实际布局和缺失依赖，编辑工作区或恢复备份 |

**全家桶与独立子包互斥。** 切换前先移除冲突包。只安装可信来源的插件。保留本地包、链接目录和精选下载缓存，后续重装依赖可能需要这些文件。链接目录中的修改会影响插件。

### 插件环境

工作区文件为 `profiles/desktop/pnpm-workspace.yaml`。编辑前核对布局，工作区或插件清单变化后重新刷新。

- **编辑配置**支持 `hoisted` 和 `isolated`。更改布局会重装依赖。自定义安装根目录和跨目录工作区需手动维护。
- **恢复默认**使用当前目录、`nodeLinker: hoisted` 和 `autoInstallPeers: false`。「切换到 hoisted」保留其他工作区选项。
- **重装依赖**默认离线，冻结已有锁文件，跳过安装脚本和 pnpmfile。缺包时可勾选「允许联网补齐依赖」。失败时尝试恢复原环境。
- **恢复备份**要求插件清单匹配。仅配置备份还要求布局兼容。完整恢复会替换依赖目录。操作中断时选择「恢复中断的维护」。

**允许所有依赖执行构建脚本**默认关闭。开启 `dangerouslyAllowAllBuilds` 后，当前和将来的直接、间接依赖均可在安装时执行本机代码。切换开关只备份和保存配置。仅信任部分依赖时，使用 [pnpm 的 allowBuilds](https://pnpm.io/settings/build#allowbuilds) 逐项授权。

## 网络代理

1. 在「网络代理」选择「直连」「系统代理」或「手动 HTTP 代理」。手动模式支持认证和直连地址，例如 `*.example.com`、`10.*`。
2. 点击「保存」，再点击「测试已保存的连接」验证启动器到 GitHub 的连接。
3. 完全退出官方客户端，重新从启动器启动。**转发期间保持启动器运行**，可最小化到托盘。

系统模式使用 Windows 为目标解析的 HTTP 代理。启用代理后，启动器通过随机回环端口转发客户端、Host 和 CLI 的请求。回环地址始终直连。直接启动或客户端自行重启时，代理参数可能不同。

## 窗口与托盘

- 拖动标题、顶部空白区或左上角品牌区移动窗口，双击最大化或还原。右上角 GitHub 图标打开项目仓库。
- 「设置 → 外观」支持简体中文、English、浅色和深色，语言与主题默认跟随系统。关闭 Windows 动画效果后，启动页显示静态画面。
- 「设置 → 启动与电源」的「开机自启」只打开启动器。「客户端运行时防止休眠」仅作用于由启动器启动的客户端，包含空闲时间。
- 「设置 → 系统托盘」控制启动、最小化和关闭时的托盘行为。关闭托盘图标会停用关联选项。点击托盘图标或再次打开启动器可恢复窗口。
- 启用托盘且正在代理转发、保持唤醒或执行任务时，关闭窗口可保留后台进程。关闭托盘后，退出前会提示正在使用的代理将断开。

## 数据目录

启动页可查看并复制客户端位置和插件目录。「客户端管理 → 数据目录」打开当前数据根目录。下表中的 `%DSH_HOME%` 代表该目录，未设置环境变量时使用 `%USERPROFILE%\.dsh`。

| 路径 | 内容 |
|---|---|
| `%APPDATA%\DSH Launcher` | 启动器设置、精选目录缓存、`packages` 插件包、`desktop-installers` 安装包和 `migrations` 迁移备份 |
| `%DSH_HOME%\profiles\desktop` | 官方客户端插件、工作区和配置覆盖项 |
| `%DSH_HOME%\profiles\web` | 旧桌面壳配置，[旧版迁移](docs/migration.md)的只读来源 |
| `%DSH_HOME%\backups\desktop-plugin-environment` | 插件环境备份，可能包含私有源配置，请勿公开 |

代理密码和迁移备份由当前 Windows 用户的 DPAPI 加密。备份配置时保留原始文件和插件来源，避免将含凭据的配置提交到仓库。

## 构建与发布

**Windows x64** · Visual Studio C++ Build Tools · Windows SDK · WebView2 · Rust stable MSVC 和 rustfmt · Node.js 24 · npm 10

在仓库根目录执行。工具链与缓存目录需支持硬链接，路径可通过 `CARGO_HOME`、`RUSTUP_HOME`、`CARGO_TARGET_DIR` 指定。

| 任务 | PowerShell 命令 |
|---|---|
| 安装锁定依赖 | `npm ci` |
| 启动开发窗口 | `npm start` |
| 图标源文件变更后生成多尺寸 ICO | `npm run art` |
| 代码与测试 | [验证入口与测试输入](AGENTS.md#验证) |
| 构建安装包和免安装版 | `npm run dist` |
| 构建后验证升级判断 | `npm run test:upgrade` |

| 本地产物 | 校验文件 |
|---|---|
| `dist/launcher/DSH-Launcher-Setup-<版本>-win-x64.exe` | `dist/launcher/SHA256SUMS.txt` |
| `dist/launcher/portable/DSH-Launcher-<版本>-win-x64.exe` | `dist/launcher/portable/SHA256SUMS.txt` |

### 发布

[Windows Launcher 工作流](.github/workflows/release.yml)只上传一个附件 `DSH-Launcher-Setup-<版本>-win-x64.exe`。SHA-256 写入 Release 正文。免安装版和独立校验文件仅在本地构建目录生成。

| 触发方式 | 结果 |
|---|---|
| 手动运行工作流 | 构建并上传 Windows 安装包，供 Actions 下载 |
| 推送正式版标签，如 `v0.5.0` | 创建正式 Release |
| 推送预发布标签，如 `v0.5.0-rc.1` | 创建预发布 Release |

同步 `package.json`、`package-lock.json`、`src-tauri/Cargo.toml` 和 `src-tauri/Cargo.lock` 中的应用版本。提交并验证待发布代码后，在仓库根目录执行以下 PowerShell 命令。推送标签需要仓库写权限。

```powershell
$version = (Get-Content -Raw package.json | ConvertFrom-Json).version
git tag "v$version"
if ($LASTEXITCODE -eq 0) { git push origin "refs/tags/v$version" }
```

标签须与应用版本完全匹配。启动器从最近 100 条 Release 中选取带同版本安装包的最高语义版本，跳过草稿和缺少匹配文件的旧版本。

[MIT 许可证](LICENSE)
