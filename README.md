# DSH Launcher

[DeepSeek Harness Desktop](https://www.deepseek.com/harness/) 的第三方 Windows x64 启动器。启动器管理客户端入口、网络代理和插件，官方客户端提供工作区、浏览器、电脑操作、内核运行时和客户端更新。

## 安装与启动

1. 从 [DeepSeek 官网](https://www.deepseek.com/harness/) 安装 Windows 桌面客户端。旧桌面壳与官方程序均名为 `DeepSeek Harness.exe`，两者使用不同的安装目录。
2. 安装 `DSH-Launcher-Setup-<版本>-win-x64.exe`。启动器按当前用户安装，快捷方式名为 **DSH Launcher**。Windows「已安装的应用」显示发布者 `onenightcarnival`，图标路径包含启动器版本号。
3. 打开启动器。选择「刷新」检测安装位置，或「选择程序」指定官方客户端的可执行文件。
4. 按需保存网络代理，点击「启动客户端」。

适配基线为官方 Desktop `0.3.0-rc.2`。启动器独立安装和升级。启动器不包含官方客户端、Node 独立发行版、pnpm 或预置插件。

## 启动器页面

右上角 GitHub 图标在系统浏览器中打开[启动器仓库](https://github.com/Onenightcarnival/deepseek-harness-desktop)。左下角显示当前启动器版本。

启动页显示客户端版本和运行状态，下方列表展示代理模式、已安装插件数、客户端位置和插件目录。通过左侧导航管理插件和网络代理。悬停在截断的路径上查看完整内容，点击右侧复制按钮复制完整路径。系统启用减少动态效果时，启动页光效保持静止。

| 页面 | 功能 |
|---|---|
| 启动 | 客户端位置、版本、运行状态、插件目录和代理模式 |
| 精选插件 | 按客户端版本精确匹配 [dsh-toolkit](https://github.com/Onenightcarnival/dsh-toolkit) Release，校验 SHA-256 后安装插件或下载扩展 |
| 插件管理 | 安装 npm 包或本地 .tgz、链接本地目录、移除外部依赖、打开插件目录 |
| 插件环境 | Desktop 运行时版本、pnpm 工作区配置、构建开关、依赖重装和备份恢复 |
| 网络代理 | 直连、系统 HTTP 代理、手动 HTTP 代理、认证、直连地址和 GitHub 连接测试 |
| 设置 | 官方客户端菜单与日志上传、启动器语言、主题、开机启动、托盘行为、保持唤醒和检查更新 |
| 旧版迁移 | 工作区会话诊断、差异预览、选择性导入和备份恢复 |

### 设置

#### 官方客户端

「登录」和「意见反馈」菜单、官方模型 API 的 Session Log 上传默认关闭。首次通过启动器启动客户端或升级后，启动器在启动前将缺失的选项写入 `$DSH_HOME/profiles/desktop/cordis.patch.yml`，保留已有明确选择。直接使用官方快捷方式启动不会触发默认值写入。

从托盘完全退出官方客户端，刷新启动器，进入「设置 → 官方客户端」调整选项。下次打开官方客户端时生效。主目录存在同项覆盖或条目冲突时，对应选项只读。默认值写入失败时，启动器提示检查配置和写入权限。

- **显示「登录」和「意见反馈」菜单**控制左下角「更多」中的[账号菜单](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/client/ui-settings-account/src/client/AccountMenu.tsx)。关闭后保留「设置」，同时隐藏账号设置、账号通知和退出登录入口。已有登录状态和凭据保留。独立的消息反馈、首次启动欢迎页与服务端认证不受此开关控制。
- **使用官方模型 API 时上传 Session Log**与官方客户端「设置 → 数据管理」使用相同的[会话日志配置](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/session/session-log-deepseek/README.md)。关闭后，后续官方模型请求不再附带 `dsh_session_log`。模型请求正文与子智能体归属请求头仍按官方逻辑发送。重新开启需要确认，可能补传关闭期间产生的记录。

#### 启动器

- 语言支持跟随系统、简体中文和 English。主题支持跟随系统、浅色和深色。更改立即生效，仅应用于启动器及其托盘菜单。
- 开机自动启动在当前用户登录 Windows 时打开启动器。官方客户端由启动页单独启动。
- 显示托盘图标时，可分别设置启动时隐藏、最小化时隐藏和关闭时隐藏。关闭托盘图标会一并关闭这三个选项。单击托盘图标或再次打开启动器可恢复窗口。
- 保持系统唤醒默认关闭。开启后，启动器在由它启动的官方客户端进程存活期间阻止系统自动睡眠，包括客户端空闲期间。退出客户端或启动器时释放请求。
- 检查更新使用当前代理请求本仓库最新 100 条 GitHub Releases，仅识别带 Windows x64 安装包的 `launcher-v<版本>` 标签，包含预发布版。发现新版后可打开对应发布页下载。

### 旧版迁移

检测到 web 配置或旧壳数据时，左侧「设置」下方显示「旧版迁移」。首次迁移完成后提示点消失。可在「设置」中手动显示或隐藏页签。

1. 打开「旧版迁移」查看只读扫描结果。首次使用官方客户端时，先启动一次以初始化 desktop 环境。
2. 保存工作，从系统托盘完全退出官方客户端。点击「重新扫描」，勾选需要的项目。
3. 点击「预览迁移」。核对插件来源、服务商、MCP 命令和权限。默认不勾选任何项目。勾选有差异的项目会使用对应的旧值。
4. 点击「备份并迁移」。完成前保持客户端关闭。重新启动后检查插件、模型和 MCP。

同一 `DSH_HOME` 下的会话文件、工作区索引、附件和用户级技能由两个客户端共享。插件数据是否可用还取决于对应插件及其配置。

| 位置 | 迁移范围 |
|---|---|
| 工作区会话 | 检查未归档工作区会话的文件、记录格式、v4 序号及 Auto Review 依赖。会话内容留在原目录 |
| 插件 | 通过官方 CLI 安装缺失包。普通 npm 插件使用原固定版本，官方插件使用客户端版本，Toolkit 按精选目录匹配并校验。普通本地离线包和目录通过校验后可勾选，Git 和非固定 npm 版本需手动处理。保留目标已有插件 |
| 模型与 Agent | 合并默认模型、DeepSeek、Pi AI、OpenAI、Anthropic、智能体预设、目标模式和上下文压缩的配置。模型列表按 id 合并。含动态表达式的条目需手动处理 |
| MCP | 按服务名核对顶层 insert 中的服务。选中冲突项时替换服务配置，保留目标条目 id。重复或冲突的标识需手动处理 |
| Toolkit 与技能 | 导入隐藏面板偏好。将旧壳停用技能复制到 `config-center/disabled-skills`，跳过同名已有技能、链接和超限目录 |
| 代理与启动偏好 | 导入旧壳的代理设置、开机启动、托盘行为与保持唤醒。自定义证书、关闭 TLS 校验及未保存的密码不导入 |

#### 本地插件

- **离线包**按 `profiles/web/package.json` 中的 `file:` 路径定位。旧缓存 `.desktop-archives/` 和原始路径通过 `sources.json` 对应。使用 SHA-256 命名的缓存包须与摘要匹配。扫描只读取包清单，检查包名和版本，不执行脚本。确认后将包复制到启动器的 `packages/<SHA-256>/` 缓存，通过官方 CLI 安装。包的其他依赖仍可能需要联网。
- **本地目录**检查原目录的 `package.json`，确认后链接到该目录。保留插件源目录，后续编辑会影响链接的插件。
- **需手动处理**表示来源缺失、无法验证或不支持自动迁移。可在「插件管理」使用「从 .tgz 安装」或「链接本地目录」重新指定。也可从旧设备找回原包或对应的缓存文件，放回原位置后重新扫描。

旧版界面语言、主题、账号状态、浏览器缓存、依赖布局及未列出的覆盖项留在原环境。模型和 MCP 配置可能包含凭据，预览隐藏密钥与命令参数。请保留原始会话和本地包源文件，避免将含凭据的覆盖文件提交到仓库。

#### 备份与恢复

备份位于 `%APPDATA%\DSH Launcher\migrations`，按 `DSH_HOME` 分区，使用当前 Windows 用户的 safeStorage 加密。每次写入前保存涉及的配置原文、启动器设置和变更记录。只读扫描不创建备份。

迁移失败会尝试自动回退。中断后，从「旧版迁移」选择「恢复备份」继续恢复。恢复按最近一次操作逆序执行，撤销新增的插件和停用技能，恢复所选配置。插件撤销走官方 CLI，包管理器缓存与锁文件可能保留变动。检测到后续配置修改时停止恢复，避免覆盖新数据。

插件迁移失败时，页面显示失败的包名、错误类别以及可用的 pnpm 错误码、依赖名称和诊断编号。官方日志位于 `profiles/desktop/.plugin-manager/logs/<诊断编号>/pnpm.log`。

### 插件环境

页面读取 `$DSH_HOME/profiles/desktop/pnpm-workspace.yaml`，分别显示配置布局和实际安装布局。修改前从托盘完全退出官方客户端。工作区或插件清单发生变化后需要刷新。

- **编辑配置**校验 YAML。支持 `hoisted` 和 `isolated`。更改布局时重装依赖。自定义安装根目录和跨目录工作区需要手动维护。
- **恢复默认**使用当前目录、`nodeLinker: hoisted` 和 `autoInstallPeers: false`。可通过「切换到 hoisted」保留其他工作区选项。
- **允许所有依赖执行构建脚本**写入 `dangerouslyAllowAllBuilds`。未配置时默认关闭。开启前需要确认，当前和将来的直接及间接依赖可在安装时运行本机代码。切换开关只备份和保存配置。仅信任部分依赖时使用 [pnpm 的 allowBuilds](https://pnpm.io/settings/build#allowbuilds) 逐项设置。此开关不会从 web 环境自动导入。
- **重装依赖**使用官方 CLI，默认离线，冻结已有锁文件，强制跳过安装脚本和 pnpmfile。可勾选联网补齐依赖。重装失败会尝试恢复原环境。
- **环境备份**位于 `$DSH_HOME/backups/desktop-plugin-environment`，与旧壳和迁移助手的备份独立。仅配置备份要求插件清单和实际布局匹配。完整备份包含依赖目录与锁文件。备份可能含有私有源配置，请勿公开。维护中断后在本页恢复。

安装或迁移 `@linxin666/dsh-ssh@0.4.26` 时，未授权构建的默认工作区仅对该次安装使用 `--ignore-scripts`。SSH 使用 ssh2 的 JavaScript 实现，跳过可选原生加速构建。开启全部构建或显式允许 ssh2、cpu-features 构建后，该次安装遵循工作区策略。

#### Auto Review 会话

保存为 `auto` 权限模式的会话需要加载 [Auto Review](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/packages/experimental/auto-review/README.md#headless-supervision) 才能恢复。缺少该集成时，历史消息仍可能可读，输入框显示「会话不可用」。

Auto Review 使用完整主机访问权限。确认需要恢复该模式后，完全退出官方客户端，在「插件管理」中安装与内核版本一致的包。Desktop `0.3.0-rc.2` 对应 `@deepseek-ai/dsh-experimental-auto-review@0.3.0-rc.2`。重新启动客户端并打开会话。需要停用 Auto Review 时，先将相关会话切换为工作区写入等受限模式，再退出客户端并移除插件。

### 插件

首次启动官方客户端完成初始化后，从系统托盘完全退出客户端，在启动器中刷新。运行期间及进程状态未知时禁止修改插件。下次启动时加载变更。

- [官方 CLI](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/apps/desktop/README.md#bundled-command-runtime) 管理 `$DSH_HOME/profiles/desktop`。默认主目录为 `%USERPROFILE%\.dsh`。
- 旧桌面壳的 `profiles/web` 保持原状。所需插件在新环境中单独安装，旧版插件清单、依赖与代理设置不会自动迁移。
- 精选卡片按页面宽度排列，全家桶独占一行。每小时更新 Release 列表，手动刷新可提前检查。版本不匹配或缺少摘要时，安装入口不可用。全家桶和独立模块互斥，切换前需手动移除冲突项。扩展下载独立可用。
- 本地包、链接目录和精选下载缓存供后续依赖安装使用，保留对应源文件。仅安装可信插件。
- 插件目录和 pnpm 存储目录所在的文件系统需要支持目录链接。出现 `EISDIR` 且日志包含 `symlink` 时，检查这两个目录的链接支持。

### 网络

代理在启动器内监听随机回环端口。启用代理后，通过启动器启动的客户端接收 Chromium 代理参数，Host 和 CLI 接收 HTTP、HTTPS 与 npm 代理环境变量。回环连接始终直连。系统模式支持系统解析结果中的 HTTP 代理。连接测试覆盖启动器到 GitHub 的请求。

托盘图标开启时，代理转发或保持唤醒期间关闭窗口会保留托盘进程。托盘图标关闭时，退出启动器前会提示正在使用的代理将断开。更改模式后请完全退出客户端，再经启动器启动。直接打开官方快捷方式或客户端自行重启时，启动参数可能不同。

启动器配置和精选缓存位于 `%APPDATA%\DSH Launcher`。代理密码使用 Electron safeStorage 按 Windows 用户加密。

## 开发与发布

Windows x64、Node.js 24、npm 10。仓库根目录执行。

图标与启动页资源随仓库分发。调整 `launcher/mark.svg` 或 `build/launcher-art.cjs` 后，执行 `npm run art` 生成多尺寸 ICO 和 WebP。脚本使用本地 Electron 隐藏窗口。

```powershell
npm ci
npm start
npm test
npm run test:ui
npm run lint
npm run dist
```

界面测试使用 `staging/` 下的临时目录和模拟客户端，短暂显示窗口。`LAUNCHER_TEST_EXE` 可指定官方程序验证真实安装结构，测试仍模拟启动操作。

构建输出位于 `dist/launcher/`。手动运行 Windows Launcher 工作流生成安装包与 SHA256SUMS.txt。推送与 package.json 版本一致的 `launcher-v<版本>` 标签发布 GitHub Release。旧版 `latest.yml` 和 `full.yml` 更新渠道保持独立。
