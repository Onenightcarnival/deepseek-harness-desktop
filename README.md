# DSH Launcher

[DeepSeek Harness Desktop](https://www.deepseek.com/harness/) 的第三方启动器，支持 Windows x64 和 macOS Apple 芯片。管理官方客户端、插件和网络代理，支持从旧桌面壳迁移数据。

[功能](#功能) · [开始使用](#开始使用) · [安装启动器](#安装启动器) · [文档](#文档)

![启动页，默认外观「鲸歌」黑白粒子剪影](docs/images/home.png)

| 精选插件 | 实验性外观「鲸歌原画」 |
|---|---|
| ![精选插件页，显示全家桶和各子包的安装状态](docs/images/featured.png) | ![启动页，原画外观的平涂立绘和海上城堡](docs/images/home-artwork.jpg) |

## 功能

| 功能 | 内容 |
|---|---|
| [官方客户端](docs/usage.md#启动官方客户端) | 下载、校验签名并安装官方客户端，检查更新，按已保存的代理启动 |
| [安装源](docs/usage.md#安装源) | GitHub Releases 镜像优先，不可用时使用官方下载地址 |
| [客户端设置](docs/usage.md#官方客户端设置) | 登录与反馈入口、会话日志上传。Windows 另有自动跳过欢迎页和内置更新开关 |
| [插件](docs/usage.md#插件管理) | 精选目录、npm 包、本地 `.tgz` 和链接目录，维护 pnpm 插件环境 |
| [网络代理](docs/usage.md#网络代理) | 直连、系统代理或手动 HTTP 代理，经回环端口转发给客户端、Host 和 CLI |
| [外观](docs/usage.md#外观与动画)、[窗口与托盘](docs/usage.md#窗口与托盘) | 简体中文和 English，明暗主题，两种启动器外观，官方客户端鲸歌皮肤，托盘、开机自启和防止休眠 |
| [启动器更新](docs/usage.md#启动器更新) | 从 GitHub Releases 检查、下载并校验新版本 |
| [旧版迁移](docs/migration.md) | 从 `v0.3.2` 桌面壳导入插件、模型与 MCP 配置、代理和启动偏好，支持恢复 |

## 开始使用

| 当前环境 | 操作 |
|---|---|
| 仍在使用 `v0.3.2` 桌面壳 | **先备份，再卸载旧壳**。按[迁移指南](docs/migration.md)直接升级到首个 Tauri 启动器 |
| 首次使用 | [安装启动器](#安装启动器)，在「启动」页下载官方客户端 |
| 已有官方客户端 | [安装启动器](#安装启动器)，在「启动」页核对客户端版本和路径 |
| 官方客户端已初始化，旧配置待导入 | 从托盘退出官方客户端，打开[旧版迁移](docs/migration.md#导入旧版配置) |

安装官方客户端后，在「启动」页点击「启动客户端」。各状态下的操作见[启动官方客户端](docs/usage.md#启动官方客户端)。

## 安装启动器

| 平台 | 运行环境 |
|---|---|
| Windows x64 | WebView2。安装器可联网补装 |
| macOS 12 及以上，Apple 芯片 | 系统自带的 WebKit |

- **官方客户端**　单独安装，适配基线为 `0.4.0-rc.1`，兼容 `0.3.x`。插件和迁移功能使用客户端自带的 Node.js 与 CLI。
- **登录**　启动器免登录。模型服务按各自要求配置凭据。

| 平台 | 安装包 | 安装 |
|---|---|---|
| Windows x64 | `DSH-Launcher-Setup-<版本>-win-x64.exe` | 运行安装包，安装到当前 Windows 账户 |
| macOS Apple 芯片 | `DSH-Launcher-<版本>-mac-arm64.dmg` | 打开磁盘映像，将 DSH Launcher 拖入「应用程序」 |

| 来源 | SHA-256 校验依据 |
|---|---|
| [GitHub Releases](https://github.com/Onenightcarnival/deepseek-harness-desktop/releases) | 对应版本的发布说明 |
| [本地构建](docs/development.md) | 安装包同目录的 `SHA256SUMS.txt` |

**安装包未签名。** 在安装包目录运行以下命令，摘要一致后安装。

Windows · PowerShell

```powershell
$file = Read-Host '安装包文件名'
(Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash
```

macOS · 终端

```sh
shasum -a 256 DSH-Launcher-*-mac-arm64.dmg
```

**macOS 首次打开前**，在终端移除浏览器下载附加的隔离标记。

```sh
xattr -cr "/Applications/DSH Launcher.app"
```

## 文档

| 文档 | 内容 |
|---|---|
| [使用说明](docs/usage.md) | 客户端安装与设置、插件、代理、外观、窗口与托盘、更新与卸载、数据目录 |
| [迁移指南](docs/migration.md) | 旧桌面壳的备份、导入范围、冲突处理和恢复 |
| [构建与发布](docs/development.md) | 开发环境、构建命令、产物和发布流程 |
| [协作规范](AGENTS.md) | 文档与文案规范、文件地图、运行约束和验证命令 |

[MIT 许可证](LICENSE)
