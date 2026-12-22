# 构建与发布

[启动器首页](../README.md) · [构建](#构建) · [发布](#发布) · [协作规范](../AGENTS.md)

## 构建

| 平台 | 开发环境 |
|---|---|
| Windows x64 | Visual Studio C++ Build Tools、Windows SDK、WebView2、Rust stable MSVC、rustfmt、Node.js 24、npm 10。命令在仓库根目录的 PowerShell 中执行 |
| macOS Apple 芯片 | Xcode 命令行工具、Rust stable、rustfmt、Node.js 24、npm 10。命令在仓库根目录的终端中执行 |

工具链与缓存目录需支持硬链接。自定义路径使用 `CARGO_HOME`、`RUSTUP_HOME` 和 `CARGO_TARGET_DIR`。

| 任务 | 命令 |
|---|---|
| 安装依赖 | `npm ci` |
| 启动开发窗口 | `npm start` |
| 从侧栏标志 `launcher/mark.svg` 生成 Windows 的 ICO 与 macOS 的 ICNS、PNG 图标 | `npm run art` |
| 检查与测试 | [验证命令和输入](../AGENTS.md#验证) |
| 生成当前平台的安装包 | `npm run dist` |
| 验证 Windows 安装升级判断 | `npm run test:upgrade`，在打包后执行 |

| 平台 | 本地产物 | SHA-256 清单 |
|---|---|---|
| Windows | `dist/launcher/DSH-Launcher-Setup-<版本>-win-x64.exe` | `dist/launcher/SHA256SUMS.txt` |
| Windows | `dist/launcher/portable/DSH-Launcher-<版本>-win-x64.exe` | `dist/launcher/portable/SHA256SUMS.txt` |
| macOS | `dist/launcher/DSH-Launcher-<版本>-mac-arm64.dmg` | `dist/launcher/SHA256SUMS.txt` |

Windows 免安装版依赖已安装的 WebView2，与安装版共用数据目录。macOS 应用包使用临时签名，磁盘映像包含应用包和「应用程序」目录的链接。

## 发布

[Launcher 工作流](../.github/workflows/release.yml)在 Windows 和 macOS 上各自构建启动器，并下载当时的官方稳定版安装包。每次运行产出四个文件，各自保存为一个不压缩的 Actions 产物，产物名即文件名。发布任务核对四个文件的 SHA-256，并写入运行摘要。

| 文件 | 内容 | 上传前的校验 |
|---|---|---|
| `DSH-Launcher-Setup-<版本>-win-x64.exe` | 启动器 · Windows | 构建清单的 SHA-256 |
| `DSH-Launcher-<版本>-mac-arm64.dmg` | 启动器 · macOS | 构建清单的 SHA-256 |
| `deepseek-harness-<客户端版本>-win-x64.exe` | 官方安装包镜像 · Windows | 官方清单的大小与 SHA-512，`verify-windows` 复用启动器原生校验模块检查 Authenticode 签名者、产品名和版本 |
| `deepseek-harness-<客户端版本>-mac-arm64.dmg` | 官方安装包镜像 · macOS | 磁盘映像与应用包的 Developer ID 签名、团队标识和版本 |

镜像文件沿用官方文件名，内容不作修改。启动器按文件名识别镜像，使用 GitHub 为附件计算的 SHA-256。

| 触发方式 | 结果 |
|---|---|
| 手动运行 | 按源码版本构建并核对四个 Actions 产物，不创建 Release |
| 推送 `vX.Y.Z`，如 `v0.5.3` | 正式 Release。四个文件作为附件上传，SHA-256 写入正文 |
| 推送预发布标签，如 `v0.5.0-rc.1` | 预发布 Release，附件同上 |

**标签决定发布版本。** 工作流仅在 CI 工作目录内同步 npm 和 Cargo 版本。推送 `v0.5.3` 时，程序版本为 `0.5.3`，安装包为 `DSH-Launcher-Setup-0.5.3-win-x64.exe` 和 `DSH-Launcher-0.5.3-mac-arm64.dmg`。源码版本保持不变。

在已[验证](../AGENTS.md#验证)的待发布提交上，使用有仓库写权限的账户执行。

```sh
git tag v<版本>
git push origin refs/tags/v<版本>
```
