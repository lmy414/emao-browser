<p align="right"><a href="en/mcp.md">English</a> · <strong>简体中文</strong></p>

# Mori MCP 连接器

让 Claude Code、Codex、Cursor、OpenCode 或 VS Code 操作已登录的浏览器。Mori 通过标准输入输出（stdio）提供 MCP（Model Context Protocol）服务。客户端负责启动服务进程。浏览器和扩展需要保持运行，侧栏可以关闭。

只需要在侧栏聊天时，直接[接入 ACP Agent](usage.md#选择-agent)。想在侧栏和终端接续同一段对话时，请看 [ACP 代理](agent-sessions.md)。MCP 连接本身只提供浏览器工具。

## 复制本机配置

1. [安装本机服务和扩展](installation.md)，在“设置 → 连接与诊断”中确认浏览器已连接。
2. 打开“设置 → 工具与审批 · MCP → MCP 连接器”。选择客户端格式，点击“复制配置”。
3. 把 `emao-browser` 条目合并到已有配置中，保留其他服务。若已有同名条目，更新它的启动命令和参数。
4. 在客户端重新连接 MCP 服务，确认工具列表出现 `emao_browser`。可以关闭 Mori 侧栏，继续在外部客户端操作。

| 客户端 | 常见项目配置文件 | 添加位置 |
| --- | --- | --- |
| Claude Code | `.mcp.json` | `mcpServers` |
| Cursor | `.cursor/mcp.json` | `mcpServers` |
| Codex | 受信任项目或用户主目录下的 `.codex/config.toml` | `[mcp_servers.emao-browser]` |
| OpenCode | `opencode.json` | `mcp` |
| VS Code | `.vscode/mcp.json` | `servers` |

连接器读取本机 Node.js 和 `bin/mcp-server.mjs` 的绝对路径，并用 `--state-dir` 指向当前服务的状态目录。复制的配置只适用于这台电脑。换机器或移动目录后，请重新检测并复制。

## 手动配置

下面假设 Mori 位于 `C:/Tools/mori`，客户端能在 `PATH` 中找到 `node`，并且双方都使用默认状态目录。请按实际安装位置修改路径，只选适合客户端的一段。Windows 路径可以使用正斜杠。

### Claude Code 和 Cursor

```json
{
  "mcpServers": {
    "emao-browser": { "command": "node", "args": ["C:/Tools/mori/bin/mcp-server.mjs"] }
  }
}
```

### Codex

```toml
[mcp_servers.emao-browser]
command = "node"
args = ["C:/Tools/mori/bin/mcp-server.mjs"]
```

### OpenCode

```json
{
  "mcp": {
    "emao-browser": { "type": "local", "command": ["node", "C:/Tools/mori/bin/mcp-server.mjs"] }
  }
}
```

### VS Code

```json
{
  "servers": {
    "emao-browser": { "type": "stdio", "command": "node", "args": ["C:/Tools/mori/bin/mcp-server.mjs"] }
  }
}
```

## 验证一次只读操作

在外部客户端发送下面的请求。

> 用 Mori 列出在线浏览器和容器。如果有多个，先让我选择。列出所选浏览器的标签页，读取我指定页面的标题和一级标题。不要点击或提交表单。

如果客户端允许直接调用工具，依次把以下参数传给 `emao_browser`。将 `browsers` 数组中目标项的 `id` 填入 `browserId`，将 `pages` 数组中目标项的 `id` 填入 `pageId`。

```json
{"action":"browsers"}
```

```json
{"action":"list_pages","browserId":"<browserId>"}
```

```json
{"action":"snapshot","browserId":"<browserId>","pageId":"<pageId>"}
```

多浏览器场景可用 `bind` 为当前会话设置默认 `browserId`，用 `unbind` 解除。Firefox 和 Camoufox 的不同容器各有一个 `browserId`。后续点击或输入前，先从最新快照读取 `ref` 和 `revision`。详见[动作总览](usage.md#动作总览)。

## 常见问题

| 现象 | 处理方法 |
| --- | --- |
| 连接器无法读取路径 | 在当前仓库重新运行 `.\scripts\install-native.ps1`，重新加载扩展，点击“重新检测”。旧版本机服务可能不支持 `mcpConfig`。 |
| 服务启动失败 | 检查 Node.js 版本、脚本路径和依赖。在仓库根目录运行 `node bin/emao-browser.mjs browsers`，核对安装位置。 |
| 有工具，但 `browsers` 返回空列表 | 检查浏览器是否运行、扩展是否连接。核对启动参数中的 `--state-dir`，它优先于 `EMAO_BROWSER_STATE_DIR`。 |
| 能看到网页，却找不到聊天记录 | MCP 提供浏览器操作。需要共享对话时，使用相同 Agent、工作目录和 Mori 会话 ID 连接 ACP 代理。 |
| 想停止网页操作 | 右键单击扩展图标，选择“暂停网页操作”。取消分享只影响后续消息附带的网页内容。 |
