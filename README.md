# DSH Launcher

[DeepSeek Harness Desktop](https://www.deepseek.com/harness/) 的第三方 Windows x64 启动器。启动器管理客户端入口、网络代理和插件，官方客户端提供工作区、浏览器、电脑操作、内核运行时和客户端更新。

## 安装与启动

1. 从 [DeepSeek 官网](https://www.deepseek.com/harness/) 安装 Windows 桌面客户端。旧桌面壳与官方程序均名为 `DeepSeek Harness.exe`，两者使用不同的安装目录。
2. 安装 `DSH-Launcher-Setup-<版本>-win-x64.exe`。启动器按当前用户安装，快捷方式名为 **DSH Launcher**。
3. 打开启动器。选择「刷新」检测安装位置，或「选择程序」指定官方客户端的可执行文件。
4. 按需保存网络代理，点击「启动客户端」。

适配基线为官方 Desktop `0.3.0-rc.2`。启动器独立安装和升级。启动器不包含官方客户端、Node 独立发行版、pnpm 或预置插件。

## 配置中心

| 页面 | 功能 |
|---|---|
| 启动 | 客户端位置、版本、运行状态、插件目录和代理模式 |
| 精选插件 | 按客户端版本精确匹配 [dsh-toolkit](https://github.com/Onenightcarnival/dsh-toolkit) Release，校验 SHA-256 后安装插件或下载扩展 |
| 插件管理 | 安装 npm 包或本地 .tgz、链接本地目录、移除外部依赖、打开插件目录 |
| 网络代理 | 直连、系统 HTTP 代理、手动 HTTP 代理、认证、直连地址和 GitHub 连接测试 |

### 插件

首次启动官方客户端完成初始化后，从系统托盘完全退出客户端，在启动器中刷新。运行期间及进程状态未知时禁止修改插件。下次启动时加载变更。

- [官方 CLI](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.2/apps/desktop/README.md#bundled-command-runtime) 管理 `$DSH_HOME/profiles/desktop`。默认主目录为 `%USERPROFILE%\.dsh`。
- 旧桌面壳的 `profiles/web` 保持原状。所需插件在新环境中单独安装，旧版插件清单、依赖与代理设置不会自动迁移。
- 精选页每小时更新 Release 列表，手动刷新可提前检查。版本不匹配或缺少摘要时，安装入口不可用。全家桶和独立模块互斥，切换前需手动移除冲突项。
- 本地包、链接目录和精选下载缓存供后续依赖安装使用，保留对应源文件。仅安装可信插件。
- 插件目录和 pnpm 存储目录所在的文件系统需要支持目录链接。出现 `EISDIR` 且日志包含 `symlink` 时，检查这两个目录的链接支持。

### 网络

代理在启动器内监听随机回环端口。启用代理后，通过启动器启动的客户端接收 Chromium 代理参数，Host 和 CLI 接收 HTTP、HTTPS 与 npm 代理环境变量。回环连接始终直连。系统模式支持系统解析结果中的 HTTP 代理。连接测试覆盖启动器到 GitHub 的请求。

启用代理启动后，关闭启动器窗口保留托盘进程。完全退出客户端后可从托盘退出启动器。更改模式后请完全退出客户端，再经启动器启动。直接打开官方快捷方式或客户端自行重启时，启动参数可能不同。

启动器配置和精选缓存位于 `%APPDATA%\DSH Launcher`。代理密码使用 Electron safeStorage 按 Windows 用户加密。

## 开发与发布

Windows x64、Node.js 24、npm 10。仓库根目录执行。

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
