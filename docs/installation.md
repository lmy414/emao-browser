<p align="right"><a href="en/installation.md">English</a> · <strong>简体中文</strong></p>

# Mori 安装与配置指南

本页适用于 Mori 0.5.0。使用旧版时，请查看 [0.4.0 安装指南](https://github.com/lmy414/mori/blob/v0.4.0/docs/installation.md)或 [0.3.1 安装指南](https://github.com/lmy414/mori/blob/v0.3.1/docs/installation.md)。

Mori 需要本机服务和浏览器扩展。两者装好后，就可以[连接侧栏 Agent](usage.md#选择-agent)或[让外部 MCP 客户端操作浏览器](mcp.md)。可以只用其中一种方式。

## 从旧版升级

在原仓库目录中更新源码，保留浏览器中已安装的扩展和原配置。若 `origin` 仍指向旧仓库，可运行 `git remote set-url origin https://github.com/lmy414/mori.git`。待浏览器任务结束后，在新版源码目录运行以下命令。

```powershell
npm ci
npm run build
.\scripts\install-native.ps1
node bin/emao-browser.mjs restart
```

重新加载扩展，再重连 MCP 客户端。已安装的 Firefox 签名版需更新到对应的签名包。如果移动了仓库或更换了 Node.js 路径，请在 MCP 连接器中重新复制配置。Mori 保留原扩展 ID、本机宿主名称、状态目录和 `emao_browser` 工具名。

## 环境要求

- 操作系统：Windows 10 或 Windows 11
- Node.js：22.19.0 或更新版本
- 浏览器（任选其一或多个）：
  - Chrome 或 Microsoft Edge
  - Firefox 128 或更新版本（推荐 139 及以上以支持原生标签分组）
  - Camoufox 156 及配套 Python 3.11+ 环境（可选）

## 使用本机服务包

`mori-host-0.5.0.tgz` 包含三个扩展目录。在安装包所在目录打开 PowerShell，解压到新的固定目录并安装运行依赖。以下命令以 `mori-host` 为例。完成后直接[注册本机宿主](#注册本机-native-messaging-宿主)，后续命令都在解压后的目录运行。

```powershell
New-Item -ItemType Directory -Path mori-host
tar -xzf mori-host-0.5.0.tgz -C mori-host --strip-components 1
Set-Location mori-host
npm install --omit=dev
```

## 获取源码与构建

从源码安装时，克隆仓库并构建扩展。请使用同一版本的本机服务和扩展。当前源码中的功能可能早于 GitHub 发布版提供。

```powershell
git clone https://github.com/lmy414/mori.git
cd mori
npm ci
npm run build
```

`npm run build` 会打包侧栏、设置页、元素选择器和网页操作脚本。三个扩展目录分别是 `adapters/chromium/extension`、`adapters/firefox/extension` 和 `adapters/camoufox/extension`。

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

安装或升级到 0.5.0 后，首次打开 Mori 侧栏时，可选择“跟随浏览器语言”、“简体中文”或“English”。保留默认选项时，点击“确定”。浏览器界面使用中文时，Mori 显示简体中文，其他语言默认显示英文。

以后可在“设置 → 对话与外观 → 界面语言”中切换。英文界面的入口是 **Settings → Chat & appearance → Language**。每个浏览器配置文件单独保存选择。切换语言会保留当前对话和草稿。

### Chromium（Chrome / Edge）

1. 打开 `chrome://extensions`（Chrome）或 `edge://extensions`（Edge）。
2. 开启右上角的“开发人员模式”。
3. 点击“加载解压缩的扩展”，选择仓库内的 `adapters/chromium/extension` 目录。
4. 扩展清单内置固定公钥，加载后会得到固定的扩展 ID，与 `install-native.ps1` 写入的 `allowed_origins` 自动匹配。
5. 后续拉取更新并重新执行 `npm run build` 后，在扩展列表页点击 Mori 的刷新按钮即可生效。

单击工具栏的 Mori 图标（黑底白色 M）打开侧栏。点击右上角的设置按钮，在“连接与诊断”中核对连接状态和版本。

### Firefox

Firefox 扩展 ID 为 `browser@emaostudio.dev`。开启 Firefox 容器（Multi-Account Containers）后，Broker 会自动列出默认身份及每个容器，页面操作和标签分组都会隔离在所选容器内。

#### 方式一：安装已签名的 XPI

1. 选择与本机服务版本匹配的 Mozilla 签名包，例如 `mori-firefox-0.5.0-signed.xpi`。已发布的版本可从 [GitHub Releases](https://github.com/lmy414/mori/releases) 下载。
2. 在 Firefox 打开 `about:addons`，点击右上角齿轮图标，选择“从文件安装附加组件”并选中该文件（或直接将 `.xpi` 文件拖入 Firefox 窗口）。

#### 方式二：临时加载（本地开发调试）

1. 确认安装目录下已有 `adapters/firefox/extension/manifest.json`。从源码安装时可运行 `npm run build` 生成该文件。
2. 在 Firefox 打开 `about:debugging#/runtime/this-firefox`。
3. 点击“临时载入附加组件”，选择 `adapters/firefox/extension/manifest.json`。

临时扩展在浏览器重启后会自动移除。

#### 方式三：在 Firefox Developer Edition 或 Nightly 中持久加载未签名 XPI

1. 运行 `npm run package`，生成 `dist/mori-firefox-<版本>.xpi`。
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

3. 在浏览器中打开 `about:addons`，点击齿轮图标，选择“从文件安装附加组件”，载入 `dist/mori-firefox-<版本>.xpi`（或将该文件复制到 Profile 下的 `extensions/browser@emaostudio.dev.xpi`）。

#### 方式四：自行通过 AMO 为新版本签名

正式版 Firefox 要求扩展经过 Mozilla 签名。签名命令和 AMO（Add-ons Mozilla）凭据配置见[开发、测试与发布](development.md#为正式版-firefox-签名)。

### Camoufox

Camoufox 适配器在独立窗口内提供多身份容器、固定指纹与原生输入能力。当前身份与指纹桥接面向 Camoufox 156 内核。

1. 创建 Python 虚拟环境并安装依赖：

```powershell
python -m venv "<path-to-camoufox-venv>"
& "<path-to-camoufox-venv>/Scripts/pip.exe" install -r adapters/camoufox/requirements.txt
```

2. `requirements.txt` 固定的是 Python 包版本。检查当前选择的内核，确认主版本为 156 后再下载。若版本不同，先在虚拟环境中运行 `python -m camoufox set` 选择 156 系列。

```powershell
& "<path-to-camoufox-venv>/Scripts/python.exe" -m camoufox active
& "<path-to-camoufox-venv>/Scripts/python.exe" -m camoufox fetch
```

3. 记录 Python 路径，也可以设置 `EMAO_BROWSER_PYTHON`。

```powershell
.\scripts\install-native.ps1 -Python "<path-to-camoufox-venv>/Scripts/python.exe"
```

4. 启动 Camoufox 工作区。

```powershell
node bin/emao-browser.mjs camoufox workspace
```

也可以传入初始打开的网址：

```powershell
node bin/emao-browser.mjs camoufox workspace https://example.org
```

在 Camoufox 窗口内，可通过原生容器菜单创建、重命名和删除身份。每个身份拥有独立的 Cookie、localStorage、IndexedDB 和浏览器指纹。

## 接入 MCP 客户端

打开“设置 → 工具与审批 · MCP → MCP 连接器”，选择客户端并复制本机配置。详见[四种配置格式与首次调用](mcp.md)。下面的手动示例适用于读取 `mcpServers` 的客户端。

在客户端配置文件中添加以下条目，并将 `<path-to-mori>` 替换为仓库在本机的绝对路径：

```json
{
  "mcpServers": {
    "emao-browser": {
      "command": "node",
      "args": ["<path-to-mori>/bin/mcp-server.mjs"]
    }
  }
}
```

也可以在仓库内执行 `npm link` 后，直接使用全局命令 `mori-mcp`：

```json
{
  "mcpServers": {
    "emao-browser": {
      "command": "mori-mcp"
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
      "args": ["<path-to-mori>/bin/mcp-server.mjs"],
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
| `EMAO_BROWSER_STATE_DIR` | 保存 Broker 端点、Agent 配置、会话索引、文本缓存和默认截图 | `~/.emaostudio/browser` |
| `EMAO_BROWSER_AGENT_REGISTRY_URL` | 覆盖 ACP 注册表地址 | 官方 ACP Registry |
| `EMAO_BROWSER_NPX_CLI` | 指定 npm 安装目录中的 `npx-cli.js` | 自动查找 |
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

这一步验证浏览器连接。侧栏用户还可以在“Agent 管理”中点击“测试连接”，验证 ACP 握手。外部客户端用户可以[执行一次只读调用](mcp.md#验证一次只读操作)，验证客户端实际连接到了同一个浏览器。
