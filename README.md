# DSH Launcher

[DeepSeek Harness Desktop](https://www.deepseek.com/harness/) 的第三方 Windows x64 启动器。启动器管理客户端入口、网络代理和插件，官方客户端提供工作区、浏览器、电脑操作、内核运行时和客户端更新。

## 安装与启动

1. 从 [DeepSeek 官网](https://www.deepseek.com/harness/) 安装 Windows 桌面客户端。旧桌面壳与官方程序均名为 `DeepSeek Harness.exe`，两者使用不同的安装目录。
2. 安装 `DSH-Launcher-Setup-<版本>-win-x64.exe`。启动器按当前用户安装，快捷方式名为 **DSH Launcher**。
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
| 网络代理 | 直连、系统 HTTP 代理、手动 HTTP 代理、认证、直连地址和 GitHub 连接测试 |
| 设置 | 启动器语言、主题、开机启动、托盘行为、保持唤醒和检查更新 |

### 设置

- 语言支持跟随系统、简体中文和 English。主题支持跟随系统、浅色和深色。更改立即生效，仅应用于启动器及其托盘菜单。
- 开机自动启动在当前用户登录 Windows 时打开启动器。官方客户端由启动页单独启动。
- 显示托盘图标时，可分别设置启动时隐藏、最小化时隐藏和关闭时隐藏。关闭托盘图标会一并关闭这三个选项。单击托盘图标或再次打开启动器可恢复窗口。
- 保持系统唤醒默认关闭。开启后，启动器在由它启动的官方客户端进程存活期间阻止系统自动睡眠，包括客户端空闲期间。退出客户端或启动器时释放请求。
- 检查更新使用当前代理请求本仓库最新 100 条 GitHub Releases，仅识别带 Windows x64 安装包的 `launcher-v<版本>` 标签，包含预发布版。发现新版后可打开对应发布页下载。

### 旧桌面壳数据

同一 `DSH_HOME` 下的会话文件、工作区索引、附件和用户级技能由两个客户端共享。插件数据是否可用还取决于对应插件及其配置。

| 位置 | 迁移范围 |
|---|---|
| `profiles/web/cordis.patch.yml` | 模型服务、默认模型、MCP、预设、语言和主题等覆盖项留在 web 环境。按需在官方客户端重新配置 |
| `profiles/web` | 外部依赖、预置插件、激活清单、工具包偏好、本地插件源码与依赖布局独立保留 |
| `%APPDATA%\DeepSeek Harness` | 旧壳代理、启动偏好、网页本地存储、手动下载缓存和旧停用技能目录由旧壳管理 |

保留原始会话和本地包源文件。避免整目录覆盖 `profiles/desktop`，避免将含凭据的覆盖文件提交到仓库。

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
