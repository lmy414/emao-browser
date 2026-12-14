<p align="right"><a href="en/installation.md">English</a> · <strong>简体中文</strong></p>

# 安装与配置指南

本页说明如何在本地安装 Emao Browser、注册 Native Messaging 宿主、加载各内核浏览器扩展，以及接入标准 MCP 客户端。

## 环境要求

- 操作系统：Windows 10 或 Windows 11
- Node.js：22.19.0 或更新版本
- 浏览器（任选其一或多个）：
  - Chrome 或 Microsoft Edge
  - Firefox 128 或更新版本（推荐 139 及以上以支持原生标签分组）
  - Camoufox 156 及配套 Python 3.11+ 环境（可选）

## 获取源码与构建

在仓库根目录安装依赖并构建扩展：

```powershell
git clone https://github.com/lmy414/emao-browser.git
cd emao-browser
npm install
npm run build
```

`npm run build` 会打包共享的弹窗、页面语义和覆层脚本，写入 `adapters/chromium/extension`，并自动生成 `adapters/firefox/extension` 和 `adapters/camoufox/extension`。

## 注册本机 Native Messaging 宿主

扩展通过本机 Native Messaging 宿主 `com.emaostudio.browser` 启动或发现 Broker。在仓库根目录运行：

```powershell
.\scripts\install-native.ps1
```

脚本会执行以下操作：

1. 在 `.state/native/` 生成宿主启动脚本与 Chromium、Firefox 清单文件。
2. 为当前用户的 `HKCU` 注册表写入 Chrome、Edge、Chromium 和 Mozilla 的 `NativeMessagingHosts\com.emaostudio.browser` 键。
3. 将检测到的 Node.js、Firefox 和 Python 路径记录到本机 `.state/runtime.json`（该目录已被 `.gitignore` 忽略，不进入仓库）。

如果需要手动指定非默认路径的 Firefox 或 Camoufox Python 环境，传入参数即可：

```powershell
.\scripts\install-native.ps1 `
  -Firefox "<path-to-firefox>/firefox.exe" `
  -Python "<path-to-venv>/Scripts/python.exe"
```

再次运行 `install-native.ps1` 时，省略 `-Firefox` 或 `-Python` 会保留 `.state/runtime.json` 中已有的有效路径，不会清空已有配置。

## 浏览器安装步骤

### Chromium（Chrome / Edge）

1. 打开 `chrome://extensions`（Chrome）或 `edge://extensions`（Edge）。
2. 开启右上角的“开发人员模式”。
3. 点击“加载解压缩的扩展”，选择仓库内的 `adapters/chromium/extension` 目录。
4. 扩展清单内置固定公钥，加载后会得到固定的扩展 ID，与 `install-native.ps1` 写入的 `allowed_origins` 自动匹配。
5. 后续拉取更新并重新执行 `npm run build` 后，在扩展列表页点击 Emao Browser 的刷新按钮即可生效。

单击工具栏的 **E.** 图标打开侧栏。点击右上角的设置按钮，在“连接与诊断”中核对连接状态和版本。

### Firefox

Firefox 扩展 ID 为 `browser@emaostudio.dev`。开启 Firefox 容器（Multi-Account Containers）后，Broker 会自动列出默认身份及每个容器，页面操作和标签分组都会隔离在所选容器内。

#### 方式一：正式版 Firefox 直接安装官方签名 XPI（推荐）

1. 前往 [GitHub Releases](https://github.com/lmy414/emao-browser/releases) 下载经 Mozilla AMO 签名的 `emao-browser-firefox-<版本>-signed.xpi`。如果最新版本只提供未签名包，请按下节临时加载，或选择之前的签名版本。
2. 在 Firefox 打开 `about:addons`，点击右上角齿轮图标，选择“从文件安装附加组件”并选中该文件（或直接将 `.xpi` 文件拖入 Firefox 窗口）。

#### 方式二：临时加载（本地开发调试）

1. 运行 `npm run build`。
2. 在 Firefox 打开 `about:debugging#/runtime/this-firefox`。
3. 点击“临时载入附加组件”，选择 `adapters/firefox/extension/manifest.json`。

临时扩展在浏览器重启后会自动移除。

#### 方式三：在 Firefox Developer Edition 或 Nightly 中持久加载未签名 XPI

1. 运行 `npm run package`，生成 `dist/emao-browser-firefox-<版本>.xpi`。
2. 如果你希望使用独立配置目录，避免影响日常浏览器配置，可按如下方式新建 Profile 并启动（将 `<path-to-firefox>` 和 `<path-to-profile>` 替换为你本机的路径）：

```powershell
$profile = "<path-to-profile>"
New-Item -ItemType Directory -Path $profile -Force | Out-Null
@'
user_pref("xpinstall.signatures.required", false);
user_pref("privacy.userContext.enabled", true);
user_pref("privacy.userContext.ui.enabled", true);
user_pref("browser.tabs.groups.enabled", true);
user_pref("browser.shell.checkDefaultBrowser", false);
'@ | Set-Content -LiteralPath (Join-Path $profile "user.js") -Encoding utf8
& "<path-to-firefox>/firefox.exe" -no-remote -profile $profile
```

3. 在浏览器中打开 `about:addons`，点击齿轮图标，选择“从文件安装附加组件”，载入 `dist/emao-browser-firefox-<版本>.xpi`（或将该文件复制到 Profile 下的 `extensions/browser@emaostudio.dev.xpi`）。

#### 方式四：自行通过 AMO 为新版本签名

正式版 Firefox 要求扩展经过 Mozilla 签名。签名命令和 AMO（Add-ons Mozilla）凭据配置见[开发、测试与发布](development.md#为正式版-firefox-签名)。

### Camoufox

Camoufox 适配器在独立窗口内提供多身份容器、固定指纹与原生输入能力。当前身份与指纹桥接面向 Camoufox 156 内核。

1. 创建 Python 虚拟环境并安装依赖：

```powershell
python -m venv "<path-to-camoufox-venv>"
& "<path-to-camoufox-venv>/Scripts/pip.exe" install -r adapters/camoufox/requirements.txt
```

2. 记录 Python 路径到本机配置（或设置环境变量 `EMAO_BROWSER_PYTHON`）：

```powershell
.\scripts\install-native.ps1 -Python "<path-to-camoufox-venv>/Scripts/python.exe"
```

3. 启动 Camoufox 工作区：

```powershell
node bin/emao-browser.mjs camoufox workspace
```

也可以传入初始打开的网址：

```powershell
node bin/emao-browser.mjs camoufox workspace https://example.org
```

在 Camoufox 窗口内，可通过原生容器菜单创建、重命名和删除身份。每个身份拥有独立的 Cookie、localStorage、IndexedDB 和浏览器指纹。

## 接入 MCP 客户端

任何支持标准 stdio 传输的 MCP 客户端都可以直接接入 Emao Browser。

在客户端配置文件中添加以下条目，并将 `<path-to-emao-browser>` 替换为仓库在本机的绝对路径：

```json
{
  "mcpServers": {
    "emao-browser": {
      "command": "node",
      "args": ["<path-to-emao-browser>/bin/mcp-server.mjs"]
    }
  }
}
```

也可以在仓库内执行 `npm link` 后，直接使用全局命令 `emao-browser-mcp`：

```json
{
  "mcpServers": {
    "emao-browser": {
      "command": "emao-browser-mcp"
    }
  }
}
```

如需指定默认绑定的浏览器或自定义状态目录，可在 `env` 中配置环境变量：

```json
{
  "mcpServers": {
    "emao-browser": {
      "command": "node",
      "args": ["<path-to-emao-browser>/bin/mcp-server.mjs"],
      "env": {
        "EMAO_BROWSER_STATE_DIR": "<custom-state-dir>",
        "EMAO_BROWSER_DEFAULT_BROWSER": "<browserId>"
      }
    }
  }
}
```

MCP 进程和浏览器扩展必须使用同一个状态目录，才能连接到同一个本机 Broker。

## 环境变量一览

| 环境变量 | 用途 | 默认值 |
| --- | --- | --- |
| `EMAO_BROWSER_STATE_DIR` | 指定 Broker 端点文件、默认截图和下载目录 | `~/.emaostudio/browser` |
| `EMAO_BROWSER_DEFAULT_BROWSER` | 设置 MCP 会话启动时默认绑定的 `browserId` | 空（未绑定） |
| `EMAO_BROWSER_PYTHON` | 指定 Camoufox 所需的 `python.exe` 路径 | 读取 `.state/runtime.json` |
| `EMAO_BROWSER_FIREFOX` | 指定 Firefox 回归测试使用的 `firefox.exe` 路径 | 读取 `.state/runtime.json` 或自动探测 |
| `EMAO_BROWSER_CHROME` | 指定 Chromium 回归测试使用的 Chrome 或 Edge 路径 | 自动探测系统安装路径 |
| `EMAO_BROWSER_HEADED` | 设为 `1` 时以可见窗口运行 Firefox 回归测试 | `0`（无头模式） |

## 验证安装结果

完成注册和扩展加载后，在终端运行：

```powershell
node bin/emao-browser.mjs browsers
```

输出 JSON 的 `browsers` 数组中出现已连接的 Chrome、Edge、Firefox 或 Camoufox 实例，即表示本地环境已就绪。
