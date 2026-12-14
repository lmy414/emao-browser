<p align="center">
  <img src="adapters/chromium/extension/icon.svg" width="76" height="76" alt="Emao Browser" />
</p>

<h1 align="center">Emao Browser</h1>

<p align="center">
  在浏览器侧栏与本地客户端接续同一段 Agent 对话，自动操作 Chrome、Edge、Firefox 和 Camoufox。
</p>

<p align="center">
  <a href="https://github.com/lmy414/emao-browser/releases/latest"><img src="https://img.shields.io/github/v/release/lmy414/emao-browser?color=3b5cf6&label=Release" alt="Release" /></a>
  <a href="docs/installation.md#firefox"><img src="https://img.shields.io/badge/Firefox-XPI-FF7139?logo=firefoxbrowser&logoColor=white" alt="Firefox XPI" /></a>
  <a href="docs/installation.md#chromiumchrome--edge"><img src="https://img.shields.io/badge/Chromium-Chrome%20%2F%20Edge-3b5cf6?logo=googlechrome&logoColor=white" alt="Chromium" /></a>
  <a href="docs/installation.md#camoufox"><img src="https://img.shields.io/badge/Camoufox-Multi--Identity-161823" alt="Camoufox" /></a>
  <a href="docs/installation.md#接入-mcp-客户端"><img src="https://img.shields.io/badge/MCP-Stdio%20Server-176a3c" alt="MCP Server" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.19-339933?logo=nodedotjs&logoColor=white" alt="Node.js >= 22.19" />
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

---

Emao Browser 是独立的浏览器 Agent 客户端。单击扩展图标打开侧栏，在底部选择 Agent 和工作目录。新对话默认选中当前页。你可以用 `@` 添加其他网页，也可以只分享选中的文字。

Emao 通过 ACP（Agent Client Protocol，智能体客户端协议）连接 Agent。把本地客户端接到同一个 [ACP 代理](docs/usage.md#在侧栏和本地接续对话)，两端就能接续对话。只需自动操作浏览器时，可以单独使用 MCP（Model Context Protocol，模型上下文协议）服务端。

## 主要特性

- **多内核统一接口**：一套 `emao_browser` 工具和本地协议，覆盖 Chrome、Edge、Firefox 和 Camoufox。
- **语义快照与版本校验**：基于 `dom-accessibility-api` 提取控件角色、名称、上下文和状态。操作时校验 `pageId` 和 `revision`，避免误点过期元素或错误标签页。
- **自动标签分组**：新建页和首次交互的未分组页自动归入当前会话的 `AI` 分组，保留固定页和用户原有分组。Firefox 和 Camoufox 按容器身份隔离分组。
- **可视化操作覆层**：前台标签页启用覆层时，虚拟指针沿贝塞尔弧线平滑移动到目标，落地瞬间派发点击并显示波纹。悬浮状态条自带“暂停”按钮，截图默认自动隐藏覆层。
- **花费操作确认**：点击命中花费关键词的按钮或显式传入 `spend: true` 时，Broker 先拦截并返回 60 秒有效的单次 `confirmId`，避免未经确认触发付费或提交动作。
- **会话与工具**。输入框下方可切换模型、思考等级和执行模式。回答支持 Markdown 表格、嵌套列表和代码高亮。展开工具步骤可查看参数和结果。
- **独立设置页**。点击侧栏右上角的设置按钮，管理 Agent、新对话默认值、浏览器操作和界面外观。右键单击扩展图标可暂停或恢复网页操作。

## 工作原理

```text
侧栏和本地 ACP 客户端 → 会话服务 → 用户选定的 Agent
                                        ↓
MCP 客户端 / CLI / Agent 的浏览器工具
        │  stdio (MCP) 或 HTTP POST /api/browser (Bearer Token)
        ▼
本机 Broker（127.0.0.1，随机端口与 64 位令牌）
        ▲  WebSocket /ws/browser
        │  Native Messaging（com.emaostudio.browser）发现端点
Chromium / Firefox / Camoufox 浏览器扩展
```

Broker 只监听 `127.0.0.1`，所有本地连接需要随机令牌，并校验 `chrome-extension://` 和 `moz-extension://` 来源。每个浏览器身份维护独立的串行执行队列。

## 快速上手

### 1. 环境准备

- Windows 10 或 Windows 11
- Node.js 22.19.0 或更新版本
- Python 3.11 或更新版本（仅使用 Camoufox 时需要）

### 2. 安装依赖并构建扩展

```powershell
git clone https://github.com/lmy414/emao-browser.git
cd emao-browser
npm install
npm run build
```

构建脚本会生成 Chromium 扩展资产，并从共享源码产出 `adapters/firefox/extension` 和 `adapters/camoufox/extension`。

### 3. 注册本机 Native Messaging 宿主

```powershell
.\scripts\install-native.ps1
```

脚本会为当前 Windows 用户的 Chrome、Edge、Chromium 和 Mozilla 注册 `com.emaostudio.browser`，并在本地 `.state/runtime.json` 中保存检测到的运行时路径。如需指定 Firefox 或 Camoufox 虚拟环境的 Python 路径，可追加 `-Firefox` 或 `-Python` 参数，详见[安装与配置指南](docs/installation.md)。

### 4. 加载浏览器扩展

- **Chrome / Edge**：打开 `chrome://extensions` 或 `edge://extensions`，开启“开发人员模式”，选择“加载解压缩的扩展”，指向仓库内的 `adapters/chromium/extension`（或解压 [GitHub Releases](https://github.com/lmy414/emao-browser/releases/latest) 中的 Chromium ZIP 包）。
- **Firefox** 正式版请从 [GitHub Releases](https://github.com/lmy414/emao-browser/releases) 选择带 `-signed.xpi` 的版本。未签名版本可按[开发调试步骤](docs/installation.md#firefox)临时加载。
- **Camoufox**：配置 Python 依赖后，运行 `node bin/emao-browser.mjs camoufox workspace` 启动工作区窗口，扩展会自动加载。

### 5. 验证连接与接入 MCP 客户端

检查在线浏览器：

```powershell
node bin/emao-browser.mjs status
```

在支持 `mcpServers` 配置的客户端中加入以下条目，将 `<path-to-emao-browser>` 替换为本机仓库的绝对路径：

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

客户端连接后会发现 `emao_browser` 工具。首次调用浏览器动作时，MCP 进程会自动复用或启动本机 Broker。

## 常用 CLI 命令

```powershell
node bin/emao-browser.mjs agents list           # 查看可用 Agent
node bin/emao-browser.mjs sessions              # 列出本机已接入的对话
node bin/emao-browser.mjs acp opencode          # 作为本地 ACP 客户端的启动命令
node bin/emao-browser.mjs restart               # 更新后在空闲时重启本机服务
node bin/emao-browser.mjs status                # 查看服务与在线浏览器状态
node bin/emao-browser.mjs browsers              # 列出全部在线浏览器与身份
node bin/emao-browser.mjs serve                 # 在前台启动本机 Broker
node bin/emao-browser.mjs mcp                   # 启动标准 stdio MCP 服务端
node bin/emao-browser.mjs camoufox workspace    # 启动 Camoufox 多身份工作区
node bin/emao-browser.mjs call '{"action":"browsers"}'
```

命令行和 MCP 进程都支持 `--state-dir <目录>` 或环境变量 `EMAO_BROWSER_STATE_DIR` 覆盖默认状态目录 `~/.emaostudio/browser`。

## 文档目录

| 文档 | 内容 |
| --- | --- |
| [安装与配置指南](docs/installation.md) | Windows Native Messaging 注册、Chrome/Edge/Firefox/Camoufox 安装、环境变量与 MCP 客户端接入 |
| [使用手册](docs/usage.md) | `emao_browser` 工作流、全部动作与参数说明、语义快照、标签分组、操作覆层和花费确认 |
| [本地通信协议](docs/protocol.md) | Broker HTTP 与 WebSocket 接口、Native Messaging 握手、身份隔离和取消语义 |
| [扩展界面与视觉规范](docs/ui-design-spec.md) | 工具栏弹窗尺寸、亮暗双主题变量、8 项默认设置和虚拟指针加减速曲线 |
| [开发、测试与发布](docs/development.md) | 目录结构、构建与校验、三端真实浏览器回归测试、打包签名和常见问题排查 |
| [第三方组件说明](THIRD_PARTY_NOTICES.md) | 运行时、构建与测试依赖的许可信息 |

## 许可证

Emao Browser 采用 [MIT 许可证](LICENSE)。
