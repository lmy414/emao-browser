<p align="center">
  <img src="docs/assets/mori.svg" width="76" height="76" alt="Mori" />
</p>

<h1 align="center">Mori</h1>

<p align="center">
  <strong>AI 浏览器工作区与自动化桥梁</strong><br>
  在侧栏和本地 Agent 一起浏览网页，也可以让外部 Agent 通过 MCP 操作你正在使用的浏览器。
</p>

<p align="center">
  <a href="https://github.com/lmy414/mori/releases/latest"><img src="https://img.shields.io/github/v/release/lmy414/mori?color=3b5cf6&label=Release" alt="Release" /></a>
  <a href="docs/installation.md#firefox"><img src="https://img.shields.io/badge/Firefox-XPI-FF7139?logo=firefoxbrowser&logoColor=white" alt="Firefox XPI" /></a>
  <a href="docs/installation.md#chromiumchrome--edge"><img src="https://img.shields.io/badge/Chromium-Chrome%20%2F%20Edge-3b5cf6?logo=googlechrome&logoColor=white" alt="Chromium" /></a>
  <a href="docs/installation.md#camoufox"><img src="https://img.shields.io/badge/Camoufox-Multi--Identity-161823" alt="Camoufox" /></a>
  <a href="docs/mcp.md"><img src="https://img.shields.io/badge/MCP-Stdio%20Server-176a3c" alt="MCP Server" /></a>
  <a href="https://tonenote.chendahuang.com/"><img src="https://img.shields.io/badge/Built%20with-Tone%20UI-1a1a17" alt="Built with Tone UI" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.19-339933?logo=nodedotjs&logoColor=white" alt="Node.js >= 22.19" />
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

---

Mori 支持 Windows 上的 Chrome、Edge、Firefox 和 Camoufox。从 Emao Browser 升级时，原有扩展 ID、设置和会话都会保留。

**[下载 v0.5.0](https://github.com/lmy414/mori/releases/tag/v0.5.0)** · [首次安装](docs/installation.md) · [从旧版升级](docs/installation.md#从旧版升级) · [配置 MCP](docs/mcp.md) · [接续会话](docs/agent-sessions.md)

Mori 的侧栏和设置页基于 [Tone UI](https://github.com/realchendahuang/tonenote) 构建。官方组件样式、Vanilla 运行时和 Headless SDK 随扩展一起安装。[查看界面实现](docs/ui-design-spec.md) · [设置页截图](docs/assets/mori-settings.png)

<p align="center"><img src="docs/assets/mori-sidebar.png" width="760" alt="Mori 侧栏实拍，左侧为浅色新对话，右侧为深色演示会话和工具步骤" /></p>

| 你想做什么 | 从哪里开始 |
| --- | --- |
| 在浏览器里向 Agent 提问 | 打开侧栏，通过 ACP（Agent Client Protocol）连接本地 Agent。划选文字、点击“选元素”或用 `@` 添加网页。打开历史会话时，Mori 会恢复关联的标签页。 |
| 让外部 Agent 操作浏览器 | 在[支持 MCP 的客户端](docs/mcp.md)中添加 Mori。即使侧栏关闭，Agent 也可以读取已登录的页面、填写表单和截图。 |
| 在终端和侧栏继续同一段对话 | 将本地 ACP 客户端接到 [Mori 的 ACP 代理](docs/agent-sessions.md)，选中同一工作目录下的会话。仅连接 MCP 时，客户端只获得浏览器工具。 |

## 主要特性

- **选择网页内容**。划选正文或点击“选元素”。按住 Shift 可连续选择。发送前可预览引用，支持图片的 Agent 还能收到可用的局部截图。
- **会话工作区**。按网页标题或网址查找历史会话。重新打开时，Mori 会复用已有标签页，补开缺少的网页。非活动工作区的网页默认空闲 30 分钟后尝试休眠。
- **本地 Agent**。在设置中接入 Codex、Claude Code、OpenCode 或自定义 ACP 命令。浏览器连接本机服务后，Mori 会预先启动默认 Agent 并完成握手。
- **多内核统一接口**：一套 `emao_browser` 工具和本地协议，覆盖 Chrome、Edge、Firefox 和 Camoufox。
- **语义快照与版本校验**：基于 `dom-accessibility-api` 提取控件角色、名称、上下文和状态。操作时校验 `pageId` 和 `revision`，避免误点过期元素或错误标签页。
- **自动标签分组**：新建页和首次交互的未分组页自动归入当前会话的 `AI` 分组，保留固定页和用户原有分组。Firefox 和 Camoufox 按容器身份隔离分组。
- **可视化操作覆层**：前台标签页启用覆层时，虚拟指针沿贝塞尔弧线平滑移动到目标，落地瞬间派发点击并显示波纹。悬浮状态条自带“暂停”按钮，截图默认自动隐藏覆层。
- **花费操作确认**：点击命中花费关键词的按钮或显式传入 `spend: true` 时，Broker 先拦截并返回 60 秒有效的单次 `confirmId`，避免未经确认触发付费或提交动作。
- **会话与工具**。输入框下方可切换模型、思考等级和执行模式。回答支持 Markdown 表格、嵌套列表和代码高亮。展开工具步骤可查看参数和结果。
- **独立设置页**。点击侧栏右上角的设置按钮，按 Ctrl + K 搜索模型、休眠时间或 MCP 连接器。右键单击扩展图标可暂停或恢复网页操作。

## 工作原理

```text
侧栏 ─────────────────┐
本地 ACP 客户端 → ACP 代理 ─┴→ 会话服务 → 本地 Agent

外部客户端或本地 Agent → MCP 服务（stdio）─┐
命令行 ────────────────────────────────┴→ 本机 Broker → 浏览器扩展
```

Broker 只监听 `127.0.0.1`，所有本地连接需要随机令牌，并校验 `chrome-extension://` 和 `moz-extension://` 来源。每个浏览器身份维护独立的串行执行队列。

## 快速上手

### 1. 环境准备

- Windows 10 或 Windows 11
- Node.js 22.19.0 或更新版本
- Python 3.11 或更新版本（仅使用 Camoufox 时需要）

### 2. 安装依赖并构建扩展

以下步骤适用于源码。已有 `mori-host-0.5.0.tgz` 时，可按[本机服务包安装步骤](docs/installation.md#使用本机服务包)跳过构建。

```powershell
git clone https://github.com/lmy414/mori.git
cd mori
npm ci
npm run build
```

构建脚本会生成 Chromium 扩展资产，并从共享源码产出 `adapters/firefox/extension` 和 `adapters/camoufox/extension`。

### 3. 注册本机 Native Messaging 宿主

```powershell
.\scripts\install-native.ps1
```

脚本会为当前 Windows 用户的 Chrome、Edge、Chromium 和 Mozilla 注册 `com.emaostudio.browser`，并在本地 `.state/runtime.json` 中保存检测到的运行时路径。如需指定 Firefox 或 Camoufox 虚拟环境的 Python 路径，可追加 `-Firefox` 或 `-Python` 参数，详见[安装与配置指南](docs/installation.md)。

### 4. 加载浏览器扩展

- **Chrome / Edge** 打开 `chrome://extensions` 或 `edge://extensions`，开启“开发人员模式”。点击“加载解压缩的扩展”，选择当前安装目录下的 `adapters/chromium/extension`。
- **Firefox** 正式版持久安装需要 Mozilla 签名。请在 [GitHub Releases](https://github.com/lmy414/mori/releases) 查找对应版本的签名包，或[临时加载源码构建的扩展](docs/installation.md#firefox)。
- **Camoufox** 在[配置 Python 和浏览器内核](docs/installation.md#camoufox)后，运行 `node bin/emao-browser.mjs camoufox workspace` 启动工作区窗口，扩展会自动加载。

### 5. 验证连接与接入 MCP 客户端

检查在线浏览器：

```powershell
node bin/emao-browser.mjs status
```

首次打开 Mori 0.5.0 侧栏时，可选择“跟随浏览器语言”、“简体中文”或“English”。以后可在“设置 → 对话与外观 → 界面语言”中切换。

只用侧栏时，可以直接在“设置 → Agent 管理”中选择 Agent。要从外部调用浏览器，请打开“设置 → 工具与审批 · MCP → MCP 连接器”，选择客户端格式并复制配置。把配置合并到客户端已有设置中，然后重新连接。

也可以手动配置支持 `mcpServers` 的客户端。把 `<path-to-mori>` 换成本机仓库的绝对路径。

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

客户端连接后会发现 `emao_browser` 工具。保持浏览器和扩展运行，关闭侧栏，在外部 Agent 中试试这条指令。

> 用 Mori 列出在线浏览器。如果有多个，先让我选一个。然后列出标签页，告诉我每页的标题和网址。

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

运行 `npm link` 后，可用 `mori` 代替 `node bin/emao-browser.mjs`，用 `mori-mcp` 启动 MCP 服务。原命令 `emao-browser` 和 `emao-browser-mcp` 仍可使用。命令行和 MCP 进程均支持 `--state-dir <目录>` 或 `EMAO_BROWSER_STATE_DIR`，默认使用 `~/.emaostudio/browser`。

## 文档目录

| 文档 | 内容 |
| --- | --- |
| [安装与配置指南](docs/installation.md) | Windows Native Messaging 注册、Chrome/Edge/Firefox/Camoufox 安装、环境变量与 MCP 客户端接入 |
| [MCP 连接器](docs/mcp.md) | Claude Code、Cursor、Codex、OpenCode 和 VS Code 配置，首次调用与排错 |
| [会话与工作区](docs/agent-sessions.md) | ACP 代理、会话接续、网页关联、休眠与临时页回收 |
| [使用手册](docs/usage.md) | `emao_browser` 工作流、全部动作与参数说明、语义快照、标签分组、操作覆层和花费确认 |
| [本地通信协议](docs/protocol.md) | Broker HTTP 与 WebSocket 接口、Native Messaging 握手、身份隔离和取消语义 |
| [扩展界面与视觉规范](docs/ui-design-spec.md) | 侧栏、设置页、选择模式、明暗主题和网页覆层 |
| [开发、测试与发布](docs/development.md) | 目录结构、构建与校验、三端真实浏览器回归测试、打包签名和常见问题排查 |
| [第三方组件说明](THIRD_PARTY_NOTICES.md) | 运行时、构建与测试依赖的许可信息 |

## 许可证

Mori 采用 [MIT 许可证](LICENSE)。
