<p align="right"><strong>English</strong> · <a href="../mcp.md">简体中文</a></p>

# Mori MCP Connector

Use Claude Code, Codex, Cursor, OpenCode or VS Code with tabs in your signed-in browser. The client starts Mori’s Model Context Protocol (MCP) server over stdio. Keep the browser and extension running. You can close the sidebar.

For sidebar chat, [choose an ACP agent](usage.md#shared-agent-conversations). To continue a conversation in another client, use the [ACP proxy](agent-sessions.md). MCP alone provides browser tools.

## Copy the local configuration

1. [Install the host and extension](installation.md). Check the connection in **Settings → Connection**.
2. Open **Settings → Tools & MCP → MCP connector**. Choose the client format and click **Copy config**.
3. Merge the `emao-browser` entry into your existing settings. Keep other servers. Update an existing entry with that name instead of adding it twice.
4. Reconnect the MCP server in the client and look for `emao_browser` in its tool list. Try a request with the sidebar closed.

| Client | Typical configuration file | Section |
| --- | --- | --- |
| Claude Code | `.mcp.json` | `mcpServers` |
| Cursor | `.cursor/mcp.json` | `mcpServers` |
| Codex | `.codex/config.toml` in a trusted project or your home directory | `[mcp_servers.emao-browser]` |
| OpenCode | `opencode.json` | `mcp` |
| VS Code | `.vscode/mcp.json` | `servers` |

The connector uses absolute paths to Node.js and `bin/mcp-server.mjs` and passes the local state directory via `--state-dir`. These paths are machine-specific. After moving the installation, click **Detect again** and copy the updated configuration.

## Manual configuration

The examples assume a checkout at `C:/Tools/mori`, `node` on the client’s `PATH`, and the default state directory on both sides. Replace the path and choose one format. Forward slashes work on Windows.

### Claude Code and Cursor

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

## Try a read-only request

Send this prompt in the external client.

> Use Mori to list connected browsers and containers. Ask me which one to use if there are several. List its tabs and read the title and first heading on the page I choose. Do not click or submit forms.

If the client supports direct tool calls, pass each object to `emao_browser` in sequence. Use the selected `browsers` entry’s `id` for `browserId` and the selected `pages` entry’s `id` for `pageId`.

```json
{"action":"browsers"}
```

```json
{"action":"list_pages","browserId":"<browserId>"}
```

```json
{"action":"snapshot","browserId":"<browserId>","pageId":"<pageId>"}
```

Use `bind` to select a default `browserId` for the current session and `unbind` to clear it. Each Firefox or Camoufox container has a separate ID. Before clicking or typing, obtain a fresh `ref` and `revision` from the snapshot. See the [action reference](usage.md#action-reference).

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| The connector cannot find the host | Run `.\scripts\install-native.ps1` in the current checkout, reload the extension and click **Detect again**. Older hosts may lack `mcpConfig`. |
| The server fails to start | Check Node.js, the script path and dependencies. Run `node bin/emao-browser.mjs browsers` in the repository root. |
| The tool exists but `browsers` is empty | Check the browser and extension connection. Verify that both sides use the same state directory. `--state-dir` overrides `EMAO_BROWSER_STATE_DIR`. |
| Browser access works but chat history is missing | Connect through the ACP proxy with the same agent, working directory and Mori session ID to share a conversation. |
| You want to stop browser actions | Right-click the extension icon and choose **Pause page actions in this browser**. Removing shared pages only changes what accompanies future prompts. |
