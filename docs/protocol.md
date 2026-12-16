<p align="right"><a href="en/protocol.md">English</a> · <strong>简体中文</strong></p>

# Mori 本地通信协议

侧栏和 ACP 代理通过 `/ws/agent` 连接会话服务。独立的 [MCP 服务](mcp.md)通过标准输入输出接收工具调用，再向 `/api/browser` 发起 HTTP 请求。浏览器扩展通过 `/ws/browser` 执行动作。`/ws/agent` 和 `/api/browser` 都是 Mori 内部接口。

## 连接与鉴权

### 端点发现

浏览器扩展向 Native Messaging 宿主 `com.emaostudio.browser` 发送 `{"action":"endpoint"}`。宿主调用 `ensureBroker()` 复用或启动 Broker，返回监听端口和 64 个十六进制字符组成的随机令牌。

连接信息写入 `~/.emaostudio/browser/endpoint.json`，可通过环境变量 `EMAO_BROWSER_STATE_DIR` 或命令行参数 `--state-dir` 覆盖状态目录。

设置页另用 `{"action":"manage_agents","operation":"mcpConfig"}` 获取启动配置。成功响应包含 `ok`、`command` 和 `args`。命令是当前 Node.js 的绝对路径，参数依次为 MCP 脚本的绝对路径、`--state-dir` 和状态目录。复制的配置不包含 Broker 令牌或 Agent 环境变量。

### 通道定义

Broker 只监听 `127.0.0.1`。HTTP 请求使用 `Authorization: Bearer <token>`，WebSocket 握手使用 `token` 查询参数。`Origin` 允许为空，或匹配 `chrome-extension://[a-p]{32}`、`moz-extension://[a-f0-9-]+`。

| 通道 | 方法 / 协议 | 用途 |
| --- | --- | --- |
| `/health` | `GET` | 返回 `service: "emao-browser"`、`protocolVersion: 1`、`agentProtocol: 1`、`pid`、`features`、`clients`、`pendingRequests` 和 `busy` |
| `/api/browser` | `POST` | MCP 服务端和 CLI 提交 JSON 动作，请求体上限为 24 MiB |
| `/shutdown` | `POST` | 关闭本机 Broker |
| `/ws/browser?token=<token>` | `WebSocket` | 浏览器扩展建立长连接，接收指令并返回回执 |
| `/ws/client?token=<token>` | `WebSocket` | 本机客户端订阅在线浏览器清单，实时接收 `inventory` 推送 |
| `/ws/agent?token=<token>` | `WebSocket` | 侧栏和 ACP 代理管理会话、提交消息、接收更新和处理审批 |

### 会话通道

请求包含字符串 `id`、`method` 和可选的 `params`。例如，`{"id":"s1","method":"sessions","params":{}}` 查询本地会话。响应带有相同的 `id` 和 `result` 或 `error`。主动推送的消息使用 `{"event":{...}}`，事件类型包括 `update`、`state`、`permission`、`resolved` 和 `metadata`。

`new` 或 `join` 成功后，连接订阅返回的 `sessionId`。带扩展来源的连接每次只订阅一个会话，不能通过 `mcpServers` 指定本机命令。`prompt`、`cancel`、`permission`、`config` 和 `mode` 需要先订阅会话。`detach` 只取消订阅。`preview` 可读取本地缓存，`organize` 管理标题、置顶、归档和本地删除。`pages` 查询关联页面，`task` 接受 `task_keep`、`task_pause` 和 `task_cleanup`。

### 会话与任务标识

MCP 服务优先读取 `EMAO_AGENT_SESSION_ID`，其次读取调用元数据 `_meta["ai.opencode/sessionID"]`，最后使用进程启动时生成的 UUID。`bind` 和 `unbind` 按这个标识管理默认浏览器。同一进程缺少会话元数据时，多个对话会共用默认绑定。已关联浏览器身份的 ACP 会话不能通过传入其他 `browserId` 切换身份。

任务由 `browserId`、`sessionId` 和 `taskId` 共同确定。省略 `taskId` 时使用 `default`。一次 `batch` 在同一队列内运行 1 至 20 个步骤。步骤不能嵌套批量请求或覆盖会话和浏览器。失败和确认处理见[批量操作与标签页](usage.md#批量操作与标签页)。

### 浏览器注册（`hello`）

扩展须在连接后 5 秒内发送 `hello`。注册成功后，Broker 返回 `ready`。设置 `preheat: true` 可以请求预先连接默认 Agent。更换默认 Agent 后，扩展可单独发送 `preheat` 帧。下面是简化的注册请求。

```json
{
  "type": "hello",
  "browserId": "chromium:<持久化实例UUID>",
  "name": "Edge",
  "preheat": true,
  "defaultAgent": "opencode",
  "capabilities": ["list_pages", "snapshot", "fill"],
  "state": {
    "identity": "default",
    "paused": false
  }
}
```

不同内核的 `browserId` 格式：

- Chromium：`chromium:<实例UUID>`
- Firefox：`firefox:<实例UUID>:<身份ID>`
- Camoufox：`camoufox:<扩展实例UUID>:<身份ID>`

Firefox 默认身份为 `default`（对应 `firefox-default` 存储）。开启容器后，扩展通过 `contextualIdentities.query` 自动发现每个容器（例如 `firefox-container-5`），为每个身份建立独立连接。跨身份访问其他容器的 `pageId` 会返回 `IDENTITY_MISMATCH`。

## 指令、排队与取消

Broker 为每个 `browserId` 维护独立的串行队列，保证同一浏览器身份内的动作按发送顺序执行：

```json
{
  "type": "request",
  "id": "<请求UUID>",
  "args": {
    "action": "snapshot",
    "pageId": "<精确页面ID>",
    "sessionId": "<会话UUID>",
    "clientName": "<MCP客户端名称>"
  }
}
```

扩展执行后按相同 `id` 返回回执：

```json
{
  "type": "result",
  "id": "<同一请求UUID>",
  "ok": true,
  "result": {
    "pageId": "<精确页面ID>",
    "revision": 1,
    "controls": []
  }
}
```

可靠性规则：

- Broker 只接受发给对应连接的回执，订阅通道无法伪造回执。
- 连接断开时，Broker 立即拒绝该连接所有未完成请求并清理计时器；重连建立新通道，不自动补发旧请求。
- 客户端中止请求时，Broker 发送 `{"type": "cancel", "id": "<请求UUID>"}`。尚未派发的队列项会立即移除；执行中的动作会收到 `AbortSignal` 并尽量中止，已对页面产生的修改不会自动撤销。

## 页面、版本与脚本执行

- `pageId` 包含扩展运行轮次与标签页 ID，重启浏览器或重新加载扩展后旧 ID 自动失效。
- `revision` 跟踪导航和历史记录变化，`ref` 绑定具体文档中的元素节点。页面刷新或元素语义变化后，旧引用会被拒绝并返回 `STALE_TARGET` 或 `STALE_REF`。
- `evaluate` 默认在 `isolated` 世界执行；`world: "main"` 在页面真实 JavaScript 环境执行。脚本失败后不会自动切换环境重试。
- Firefox 通过 `scripting.executeScript({ world: "MAIN" })` 执行主世界脚本；页面严格 CSP 阻止动态求值时返回 `MAIN_EVALUATION_CSP_BLOCKED`。Camoufox 伴生服务可用时通过 Marionette 执行主世界脚本。

## 标签分组与覆层参数

| 参数 | 类型 | 行为 |
| --- | --- | --- |
| `front` | boolean | 覆盖本次 `new_page` / `open` 的前后台位置，默认遵循扩展设置（后台） |
| `autoGroup` | boolean | 覆盖本次操作的自动分组开关，默认遵循扩展设置（开启） |
| `overlay` | boolean | 覆盖本次操作的覆层开关，默认遵循扩展设置（Chromium 和 Firefox 开启，Camoufox 关闭） |
| `showOverlay` | boolean | 覆盖本次 `screenshot` 的覆层显隐，默认遵循扩展设置（隐藏） |

自动分组按窗口、容器（`cookieStoreId`）和 `sessionId` 隔离。固定页、用户已有分组和纯读取动作不会触发重新分组。指定 `browserId` 调用 `status` 时，`settings` 包含 `reuseTaskPage` 和 `taskIdleMinutes` 等自动化设置，`features` 报告浏览器能力。扩展单独保存工作区休眠时间 `workspaceIdle`。

## 文件、剪贴板与花费门禁

- **上传**：客户端提交本地绝对路径，Broker 检查文件后传递数据。Firefox 和 Camoufox 仅支持 `input` 模式，大小上限 16 MiB；Chromium 额外支持 `cdp` 和 `drop`。
- **截图与下载**：Broker 以独占写入方式保存截图和下载副本，目标路径已存在时报错，避免静默覆盖。
- **剪贴板**：Firefox 通过 Native Messaging 调用宿主读写 Windows 系统剪贴板；Camoufox 由伴生服务操作；Chromium 在页面上下文或剪贴板通道完成。回执标记 `clipboardScope: "system"`。
- **花费确认**：Broker 在同一队列内先执行 `inspect_target` 获取元素名称，命中花费规则或 `spend: true` 时签发 60 秒单次 `confirmId`，绑定会话、浏览器、页面、目标参数和检查快照。

## 暂停控制

暂停状态持久化保存在浏览器扩展的 `storage.local` 中，断线重连后不会自动解除暂停。可通过以下方式触发暂停：

- 扩展图标右键菜单或设置页中的“暂停网页操作”。
- 页面悬浮状态条上的“暂停”按钮（同时取消正在进行的动作）。
- Chromium 关闭顶部调试提示条时自动触发暂停。
- 本机 CLI 调用 `setPaused` 管理动作。
