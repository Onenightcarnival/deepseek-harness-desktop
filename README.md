# DeepSeek Harness Desktop

[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的非官方桌面安装包，支持 Windows 与 macOS。当前内置内核：`0.3.0-rc.2`。

应用在本机随机端口运行 dsh Web UI。数据与配置位于 `~/.dsh`，与命令行版共享。默认关窗退出；开启托盘模式后，关窗保留服务与任务。

## 安装包

| 版本 | 内容 |
|---|---|
| 常规版 | 官方 dsh 与桌面壳 |
| full 版（文件名含 `-full`） | 常规版 + 任务看板、SSH、better-sidebar |

任务看板与 SSH 来自 [dsh-web](https://github.com/zhu1090093659/dsh-web)。SSH 支持终端会话分离与重连。[better-sidebar](https://www.npmjs.com/package/dsh-better-sidebar) 提供文件管理、编辑预览、内嵌浏览器、终端、Git 与后台任务。

两种版本共享数据，可互相覆盖安装。full 预置插件每次启动同步，手动移除后会恢复；常规版不启用这些预置。

| 平台 | 安装说明 |
|---|---|
| Windows | 未签名，可能显示 SmartScreen 提示；支持长路径与复制重试，错误日志为 `%TEMP%\\dsh-install-copy.log` |
| macOS | 未签名，使用右键打开或 `xattr -cr "/Applications/DeepSeek Harness.app"` |

Windows 桌面程序默认请求管理员权限，由系统 UAC 确认。内核和本地工具继承启动权限。

## 窗口与菜单

主窗口与配置中心使用一体化标题栏，并同步深浅主题；启动前跟随系统主题。菜单和配置窗口跟随主界面的中英文选择，首次启动使用系统语言。

左侧栏底部仅显示「设置」入口。

主窗口与配置中心的右键菜单：输入区域提供撤销、重做、剪切、复制、粘贴、全选；选中文本提供复制。浏览器标签页不提供右键菜单。

| 平台 | 标题栏与入口 |
|---|---|
| Windows | 原生窗口按钮；「应用 / 编辑」菜单；「应用 → 设置…」打开内核设置，「应用 → 配置中心…」打开配置中心 |
| macOS | 原生红黄绿按钮、系统菜单；主内容延伸至顶部，窗口按钮融入侧栏；侧栏收起后保留切换与新建入口；「DeepSeek Harness → 设置…」打开内核设置，「插件 → 配置中心…」打开配置中心 |
| Linux 开发环境 | 「插件 → 配置中心…」 |

## 启动

启动页显示应用标识与等待状态，覆盖在主界面之上；内核启动与重启期间显示，界面就绪后移除。鼠标侧键与键盘的后退、前进不离开主界面。

## 浏览器

右侧栏「开始 → 浏览器」打开独立网页标签；Windows / Linux 使用 `Ctrl+T`，macOS 使用 `Cmd+T`。地址栏支持 HTTP(S)，包括本机开发服务；提供后退、前进、刷新和在系统浏览器中打开。快捷键可在内核的快捷键设置中修改。

- 网页由 Electron webview 加载。切换标签、会话、收起侧栏与浮动页面时保留页面状态。
- 同一工作区共享内存中的 Cookie 与网页存储；不同工作区隔离，应用退出后清除。
- 重启后保留标签标题和地址，点击恢复或刷新后加载；页面内存、未提交表单和历史栈不恢复。
- 网页没有 Node / Electron 权限，不能访问当前 dsh 服务；设备权限与下载关闭，允许的网页弹窗在侧栏新标签打开。
- 浏览器沿用配置中心的代理设置。本地文件使用文件预览。
- 浏览页面不会自动进入模型上下文；浏览器标签不提供 Agent 操作工具。

界面与导航使用内核自带的官方浏览器插件。桌面桥、网页实例管理与原生快捷键复用官方源码，来源及同步方式见 [vendor/deepseek-desktop](vendor/deepseek-desktop/README.md)。

## 自动电脑操作

内核内置自动电脑操作，支持 macOS 与 Windows，默认关闭。

- 在主界面「插件 → 内置插件配置 → 自动电脑操作」中开启和管理应用授权。
- macOS 的辅助功能与屏幕录制权限授予内核自带的 `DSH Computer Use.app`。
- 不提供操作窗口的实时预览。

## 更新

应用更新由「帮助」菜单手动触发，来源为 GitHub Release：Windows 后台下载整包，立即重启或下次退出时安装；macOS 打开下载页。菜单第一项显示内置内核版本。

内核随安装包固定，不单独更新；新内核版本通过新版安装包提供。

## 配置中心

| 页面 | 功能 |
|---|---|
| 插件 | 按 npm 包名、Git 来源、本地目录或 .tgz 安装，移除插件，自动热加载 |
| 精选 | dsh-toolkit 全家桶与各子包：按内核版本匹配 GitHub Release，下载校验后安装、更新或移除 |
| 插件环境 | 检测 pnpm 依赖布局，编辑工作区配置，迁移、重装或恢复依赖 |
| 通用 | 启动、托盘与系统唤醒设置 |
| 代理 | 无代理、系统代理或手动代理；测试连接与 TLS 配置 |

目录安装采用软链。构建脚本审批在「插件 → 打开命令行窗口」中完成。

本地 `.tgz` 按内容的 SHA-256 保存在 `~/.dsh/profiles/web/.desktop-archives/`。相同内容共用一份，文件名和版本号不变的重新构建也能区分。依赖重装和备份恢复会用到这些文件。插件列表显示安装时选择的路径；没有路径记录的包显示版本号。

「插件」和「精选」共用内核热加载。安装、更新或移除成功后，运行中的内核刷新配置，并核对插件注册项和界面修订号。显示「已热加载」时，应用和内核均保持运行。内核要求重启或未能确认生效时，可手动选择「重启内核」。命令输出和热加载诊断位于「诊断详情」。

技能管理由 toolkit 配置中心插件提供，入口为主侧栏「技能」。桌面壳向插件传递旧停用目录，原有技能继续可用。

### 插件环境

进入配置中心时自动检测 `~/.dsh/profiles/web/`。橙色提示点表示需要检查。页面分别显示 `pnpm-workspace.yaml` 的配置布局和 `node_modules/.modules.yaml` 的实际布局，检测不修改文件。

- **一键迁移**将旧工作区切换到 `hoisted`，保留其他设置和注释。同名插件切换版本时，固定路径有利于热加载。配置与实际布局不一致时，先修复布局再安装或移除插件。
- **编辑配置**校验 YAML，确认后应用并重建依赖。**恢复默认**以当前内核的工作区模板替换配置。自定义安装目录、跨目录工作区需手动维护。
- **重新安装**使用内置 pnpm，默认离线安装，已有锁文件保持冻结。可勾选允许联网补齐依赖。重建时跳过安装脚本，需要构建的插件仍需按其要求完成构建。
- **管理备份**可查看并恢复插件清单一致的备份。备份位于 `~/.dsh/backups/plugin-environment/`。恢复会另行备份当前环境，保留当前的用户覆盖层。

维护前请保存工作。存在运行或排队的任务时无法开始维护。确认后桌面窗口保持打开，内核暂停，原依赖目录和配置备份后再安装和验证。安装或启动失败时自动回退，意外中断时下次启动先恢复。普通插件热加载不执行整套环境迁移。

### 精选

列出 [dsh-toolkit](https://github.com/Onenightcarnival/dsh-toolkit) 的全家桶、各子包与浏览器扩展。

| 项目 | 行为 |
|---|---|
| 版本匹配 | toolkit 每个 Release 固定一个内核版本；页面选取与内置内核版本相同的最新 Release，没有时显示最新 Release 对应的内核版本 |
| 目录 | 插件列表与中英文介绍取自所选 Release 标签下的 `featured.json`，随 toolkit 发版更新 |
| 安装与更新 | 下载 Release 中的 .tgz 到用户数据目录的 `featured-downloads/`，按 SHA256SUMS.txt 校验后安装；同一包的旧下载在安装成功后删除 |
| 互斥 | 全家桶与子包二选一：安装全家桶时先移除已装子包；已装全家桶时子包不可安装 |
| 浏览器扩展 | 下载 zip 到所选位置并在文件管理器中显示 |
| 缓存 | Release 列表缓存一小时；网络失败时显示缓存并提示错误 |

Release 请求经过代理设置。

### 通用

所有选项默认关闭，切换即时生效。

| 选项 | 行为 |
|---|---|
| 开机自动启动 | 注册系统登录项 |
| 显示托盘图标 | 提供主窗口、配置中心与退出入口；macOS 显示菜单栏图标 |
| 启动时最小化到托盘 | 隐藏启动窗口 |
| 关闭时最小化到托盘 | 保留服务与任务；通过菜单退出，双击应用或托盘图标恢复窗口 |
| 运行任务时保持系统唤醒 | Agent 运行、输入排队或作业执行期间阻止系统休眠 |

Windows / Linux 的隐藏窗口选项依赖托盘图标。

### 代理

系统代理按目标地址读取 PAC 与例外列表。手动代理支持主机、端口、认证和例外列表（`corp.com`、`*.corp.com`、`10.*`、`<local>`）。

TLS 选项包含系统证书库、自定义 CA 和关闭证书校验。密码可选择记住，勾选后以明文保存在本机。模型、插件安装、内核升级与 MCP 共用代理，本机地址直连。保存后重启服务。

### 插件菜单

| 操作 | 行为 |
|---|---|
| 打开命令行窗口 | 打开终端，PATH 包含应用的 dsh / pnpm / node / npx；沿用代理设置 |

长期使用 CLI 可将用户数据目录的 `bin/` 加入 PATH。

### Python MCP 环境

安装 `@onenightcarnival/dsh-toolkit` 或 `@onenightcarnival/dsh-config-center` 后，在「设置 → 环境依赖」安装专属 uv 环境。桌面安装包不捆绑 uv/uvx。

安装完成后，当前 profile 中的裸 `uv` / `uvx` 命令转为专属路径；显式自定义路径保持不变。首次使用需联网下载 Python 与依赖。

## 本地构建

构建使用精确版本 Electron `44.11.5`，产物位于 `dist/`。

```sh
node stage-dsh.mjs
npm install
npx electron-builder --win --x64
npx electron-builder --mac --arm64
```

设置 `DSH_FLAVOR=full` 选择 full 清单。开发调试在 staging 后运行 `npm start`。架构、文件职责和验证入口见 [AGENTS.md](AGENTS.md)。

### 代码检查与格式

```sh
npm run lint          # 规则检查，含格式规则
npm run format        # 按格式规则改写
npm run format:check  # 只检查格式，不改写
node build/test-profile-environment.cjs  # 工作区迁移、备份和中断恢复
node build/test-plugin-hmr.cjs            # staging 后验证真实内核的安装、更新和卸载
```

依赖由 `npm install` 安装。规则来源、范围与忽略路径见 [AGENTS.md](AGENTS.md#代码检查与格式)。

### 预置插件

| 文件 | 内容 |
|---|---|
| `plugins.json` / `plugins-<flavor>.json` | 预置包与版本；stage 按 DSH_FLAVOR 选择 |
| `desktop-patch.yml` | 禁用、覆盖或挂载组合条目；通过 `--patch` 在用户 profile 层之后应用 |
| `locks/` | 各 flavor 的完整安装锁 |

带 `dsh.bundle` 的包可直接登记到清单。其他插件通过 patch 的 insert 挂载；带界面的插件须成对挂载 host 与 client-ui。插件版本必须匹配内核版本线。

用户插件通过 `dsh plugin` 管理；用户覆盖层为 `~/.dsh/profiles/web/cordis.patch.yml`。

## 发版

1. 修改预置或内核后，运行 `node update-locks.mjs <dsh版本> ["插件@版本"...]` 更新锁。
2. 运行 staging 与相应验证，提交改动。
3. 推送与发布版本对应的 `vX.Y.Z` 标签。

`.github/workflows/release.yml` 在 Windows 与 macOS runner 原生构建。版本号取自标签，产物与 SHA256SUMS.txt 发布到 GitHub Release。应用更新元数据为常规版的 `latest.yml` 与 full 版的 `full.yml`。

## 协议

MIT。应用图标改自上游 favicon。
