<p align="right"><strong>English</strong> · <a href="../protocol.md">简体中文</a></p>

# Mori Local Protocol

The sidebar and ACP proxy connect to the session service over `/ws/agent`. The independent [MCP server](mcp.md) receives tool calls over stdio and submits HTTP requests to `/api/browser`. Browser extensions execute actions over `/ws/browser`. Both `/ws/agent` and `/api/browser` are internal Mori interfaces.

## Connection & Authentication

### Endpoint Discovery

Browser extensions send `{"action": "endpoint"}` to the Native Messaging host `com.emaostudio.browser`. The host calls `ensureBroker()` to reuse or spawn the local broker and returns the TCP port and 64-character hex token.

Endpoint metadata is stored in `~/.emaostudio/browser/endpoint.json`. Override the state directory with `EMAO_BROWSER_STATE_DIR` or `--state-dir`.

Settings sends `{"action":"manage_agents","operation":"mcpConfig"}` to obtain launch information. A successful reply includes `ok`, `command` and `args`. The command is the absolute path to the running Node.js executable. Arguments are the absolute MCP script path, `--state-dir` and the state directory. The copied configuration excludes the broker token and agent environment variables.

### Endpoints

The broker listens only on `127.0.0.1`. HTTP requires `Authorization: Bearer <token>`. WebSocket handshakes use the `token` query parameter. `Origin` must be empty or match `chrome-extension://[a-p]{32}` or `moz-extension://[a-f0-9-]+`.

| Path | Method / Protocol | Purpose |
| --- | --- | --- |
| `/health` | `GET` | Returns `service: "emao-browser"`, `protocolVersion: 1`, `agentProtocol: 1`, `pid`, `features`, `clients`, `pendingRequests` and `busy` |
| `/api/browser` | `POST` | Accepts JSON browser actions from MCP and CLI clients, up to 24 MiB per request |
| `/shutdown` | `POST` | Gracefully shuts down the local broker |
| `/ws/browser?token=<token>` | `WebSocket` | Persistent browser extension channel receiving commands and sending results |
| `/ws/client?token=<token>` | `WebSocket` | Inventory subscription channel pushing `inventory` updates on connect, disconnect, pause, or rename |
| `/ws/agent?token=<token>` | `WebSocket` | Sidebar and ACP proxy channel for sessions, prompts, updates and permissions |

### Session channel

Requests carry a string `id`, a string `method` and optional `params`. For example, `{"id":"s1","method":"sessions","params":{}}` lists local sessions. A reply contains the same `id` and either `result` or `error`. Push messages wrap an `event` whose type is `update`, `state`, `permission`, `resolved` or `metadata`.

Successful `new` and `join` requests subscribe the connection to the returned `sessionId`. Extension connections subscribe to one session at a time and cannot supply local commands through `mcpServers`. The methods `prompt`, `cancel`, `permission`, `config` and `mode` require a subscription. `detach` removes the subscription. Use `preview` for cached history and `organize` for titles, pins, archives and local removal. `pages` lists associated pages. `task` accepts `task_keep`, `task_pause` and `task_cleanup`.

### Session and task identifiers

The MCP server uses `EMAO_AGENT_SESSION_ID` first, then `_meta["ai.opencode/sessionID"]`, then a UUID generated at process startup. `bind` and `unbind` use this ID to manage the default browser. Conversations sharing one process without session metadata share a binding. An ACP session tied to one browser identity cannot switch identities by passing another `browserId`.

Tasks are scoped by `browserId`, `sessionId` and `taskId`. An omitted `taskId` defaults to `default`. A `batch` runs 1 to 20 steps in the same queue. Steps cannot nest batches or override the session or browser. See [Batches and working tabs](usage.md#batches-and-working-tabs) for failures and confirmations.

### Browser Registration (`hello`)

The extension sends `hello` within five seconds of connecting. The broker replies with `ready` on registration. Setting `preheat: true` requests a connection to the default agent. The extension can send a separate `preheat` frame when the default changes. This is a shortened registration example.

```json
{
  "type": "hello",
  "browserId": "chromium:<persistent-instance-uuid>",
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

`browserId` formats by adapter:

- Chromium: `chromium:<instance-uuid>`
- Firefox: `firefox:<instance-uuid>:<identity-id>`
- Camoufox: `camoufox:<extension-instance-uuid>:<identity-id>`

Firefox registers a `default` identity (`firefox-default`) plus every container discovered via `contextualIdentities.query` (such as `firefox-container-5`). Each identity maintains its own WebSocket connection; accessing a `pageId` from another container returns `IDENTITY_MISMATCH`.

## Requests, Queuing & Cancellation

The broker maintains one FIFO execution queue per `browserId`:

```json
{
  "type": "request",
  "id": "<request-uuid>",
  "args": {
    "action": "snapshot",
    "pageId": "<exact-page-id>",
    "sessionId": "<session-uuid>",
    "clientName": "<mcp-client-name>"
  }
}
```

The extension replies with the matching `id`:

```json
{
  "type": "result",
  "id": "<same-request-uuid>",
  "ok": true,
  "result": {
    "pageId": "<exact-page-id>",
    "revision": 1,
    "controls": []
  }
}
```

Reliability guarantees:

- Only the target browser connection can settle its own request IDs; client subscription sockets cannot forge results.
- On disconnect, all in-flight and queued requests for that connection are rejected immediately and timers are cleared. Reconnecting opens a fresh channel without replaying prior requests.
- When a caller aborts, the broker sends `{"type": "cancel", "id": "<request-uuid>"}`. Queued items are removed before dispatch; active actions receive an `AbortSignal`, though side effects already applied to the page are not rolled back.

## Pages, Revisions & Script Worlds

- `pageId` encodes the extension runtime epoch and tab ID, invalidating old IDs after browser or extension restarts.
- `revision` tracks navigation and history updates; `ref` binds to a specific DOM element in the current document. Stale references fail with `STALE_TARGET` or `STALE_REF`.
- `evaluate` defaults to `world: "isolated"`. `world: "main"` runs inside the page's JavaScript realm and never falls back to `isolated` on error.
- Firefox runs `world: "main"` via `scripting.executeScript({ world: "MAIN" })` and returns `MAIN_EVALUATION_CSP_BLOCKED` when strict page CSP blocks dynamic evaluation. Camoufox uses Marionette for main-world execution when its companion runtime is active.

## Tab Group & Overlay Parameters

| Parameter | Type | Behavior |
| --- | --- | --- |
| `front` | boolean | Overrides foreground/background tab creation for `new_page` / `open` (default follows extension setting: background) |
| `autoGroup` | boolean | Overrides automatic tab grouping for the call (default: enabled) |
| `overlay` | boolean | Overrides visual overlay for the call (default: enabled on Chromium/Firefox, disabled on Camoufox) |
| `showOverlay` | boolean | Overrides overlay hiding during `screenshot` (default: hidden) |

Automatic tab groups are scoped by window, `cookieStoreId` and `sessionId`. Pinned tabs, existing user groups and read-only actions do not trigger regrouping. With a `browserId`, `status` returns automation settings including `reuseTaskPage` and `taskIdleMinutes`, plus browser capabilities in `features`. The extension stores the workspace discard interval `workspaceIdle` separately.

## Files, Clipboard & Spend Guard

- **Uploads**: Callers pass absolute local paths. The broker validates files and sends payload data. Firefox and Camoufox support `input` mode up to 16 MiB; Chromium also supports `cdp` and `drop`.
- **Screenshots & downloads**: Saved with exclusive file creation so existing files are never silently overwritten.
- **Clipboard**: Firefox accesses the Windows clipboard through Native Messaging; Camoufox uses its companion runtime; Chromium uses its clipboard bridge. Responses report `clipboardScope: "system"`.
- **Spend guard**: The broker runs `inspect_target` in the same queue before `click`, issuing a 60-second single-use `confirmId` bound to session, browser, page, target parameters, and inspected element metadata.

## Pause Control

Pause state persists in `storage.local` and is not cleared on reconnect. Pause can be triggered by:

- Choosing **Pause page actions in this browser** from the extension context menu or Settings.
- Clicking **Pause** on the in-page presence bar (also cancels the active action).
- Dismissing Chromium's debugger info bar.
- Calling `setPaused` via the local CLI.
