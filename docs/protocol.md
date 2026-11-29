<p align="right"><a href="en/protocol.md">English</a> · <strong>简体中文</strong></p>

# 本地通信协议

本页描述 Emao Browser 本机 Broker、浏览器扩展、Native Messaging 宿主和客户端之间的通信协议与安全边界。

## 连接与鉴权

### 端点发现

浏览器扩展通过 Native Messaging 宿主 `com.emaostudio.browser` 发送 `{"action": "endpoint"}`。宿主调用 `ensureBroker()` 复用或启动 Broker，并返回监听端口和 64 位十六进制随机令牌。

连接信息写入 `~/.emaostudio/browser/endpoint.json`，可通过环境变量 `EMAO_BROWSER_STATE_DIR` 或命令行参数 `--state-dir` 覆盖状态目录。

### 通道定义

Broker 只监听 `127.0.0.1`，所有 HTTP 与 WebSocket 通道都需要 Bearer 令牌或查询参数令牌校验，并限制 Origin 只能为空、`chrome-extension://[a-p]{32}` 或 `moz-extension://[a-f0-9-]+`：

| 通道 | 方法 / 协议 | 用途 |
| --- | --- | --- |
| `/health` | `GET` | 返回 `service: "emao-browser"`、`protocolVersion: 1`、`pid`、`features`、`clients` 和 `pendingRequests` |
| `/api/browser` | `POST` | MCP 服务端和 CLI 提交浏览器动作 |
| `/shutdown` | `POST` | 优雅关闭本机 Broker |
| `/ws/browser?token=<token>` | `WebSocket` | 浏览器扩展建立长连接，接收指令并返回回执 |
| `/ws/client?token=<token>` | `WebSocket` | 本机客户端订阅在线浏览器清单，实时接收 `inventory` 推送 |

### 浏览器注册（`hello`）

扩展连上 `/ws/browser` 后先发送 `hello` 帧：

```json
{
  "type": "hello",
  "browserId": "chromium:<持久化实例UUID>",
  "name": "Edge",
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
- Camoufox：`camoufox:<工作区ID>:<身份ID>`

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

自动分组按窗口、容器（`cookieStoreId`）和 `sessionId` 隔离。固定页、用户已有分组和纯读取动作不会被重新分组。`status.settings` 返回全部 8 项扩展设置，`status.features` 返回 `tabGroups`、`overlay` 和 `nativeInput` 能力标识。

## 文件、剪贴板与花费门禁

- **上传**：客户端提交本地绝对路径，Broker 检查文件后传递数据。Firefox 和 Camoufox 仅支持 `input` 模式，大小上限 16 MiB；Chromium 额外支持 `cdp` 和 `drop`。
- **截图与下载**：Broker 以独占写入方式保存截图和下载副本，目标路径已存在时报错，避免静默覆盖。
- **剪贴板**：Firefox 通过 Native Messaging 调用宿主读写 Windows 系统剪贴板；Camoufox 由伴生服务操作；Chromium 在页面上下文或剪贴板通道完成。回执标记 `clipboardScope: "system"`。
- **花费确认**：Broker 在同一队列内先执行 `inspect_target` 获取元素名称，命中花费规则或 `spend: true` 时签发 60 秒单次 `confirmId`，绑定会话、浏览器、页面、目标参数和检查快照。

## 暂停控制

暂停状态持久化保存在浏览器扩展的 `storage.local` 中，断线重连后不会自动解除暂停。可通过以下方式触发暂停：

- 扩展工具栏弹窗的“暂停网页操作”按钮。
- 页面悬浮状态条上的“暂停”按钮（同时取消正在进行的动作）。
- Chromium 关闭顶部调试提示条时自动触发暂停。
- 本机 CLI 调用 `setPaused` 管理动作。
