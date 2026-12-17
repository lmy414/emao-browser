<p align="center">
  <img src="docs/assets/mori.svg" width="76" height="76" alt="Mori" />
</p>

<h1 align="center">Mori</h1>

<p align="center">
  <strong>AI Browser Workspace &amp; Automation Bridge</strong><br>
  Work with a local agent in the sidebar, or let an external MCP client operate the browser you already use.
</p>

<p align="center">
  <a href="https://github.com/lmy414/mori/releases/latest"><img src="https://img.shields.io/github/v/release/lmy414/mori?color=3b5cf6&label=Release" alt="Release" /></a>
  <a href="docs/en/installation.md#firefox"><img src="https://img.shields.io/badge/Firefox-XPI-FF7139?logo=firefoxbrowser&logoColor=white" alt="Firefox XPI" /></a>
  <a href="docs/en/installation.md#chromium-chrome--edge"><img src="https://img.shields.io/badge/Chromium-Chrome%20%2F%20Edge-3b5cf6?logo=googlechrome&logoColor=white" alt="Chromium" /></a>
  <a href="docs/en/installation.md#camoufox"><img src="https://img.shields.io/badge/Camoufox-Multi--Identity-161823" alt="Camoufox" /></a>
  <a href="docs/en/mcp.md"><img src="https://img.shields.io/badge/MCP-Stdio%20Server-176a3c" alt="MCP Server" /></a>
  <a href="https://tonenote.chendahuang.com/"><img src="https://img.shields.io/badge/Built%20with-Tone%20UI-1a1a17" alt="Built with Tone UI" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.19-339933?logo=nodedotjs&logoColor=white" alt="Node.js >= 22.19" />
</p>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
</p>

---

Mori works with Chrome, Edge, Firefox, and Camoufox on Windows. Existing Emao Browser installations keep their extension IDs, settings and conversations.

**[Download v0.4.0](https://github.com/lmy414/mori/releases/tag/v0.4.0)** · [Install](docs/en/installation.md) · [Upgrade](docs/en/installation.md#upgrade-an-existing-installation) · [Configure MCP](docs/en/mcp.md) · [Resume a session](docs/en/agent-sessions.md)

Mori’s sidebar and settings are built with [Tone UI](https://github.com/realchendahuang/tonenote). The official component styles, Vanilla runtime and Headless SDK ship with the extension. [How the UI works](docs/en/ui-design-spec.md) · [Settings screenshot](docs/assets/mori-settings.png)

<p align="center"><img src="docs/assets/mori-sidebar.png" width="760" alt="Mori in Chromium, showing a new chat in light mode and a demo conversation with tool steps in dark mode" /></p>

| Goal | How to get started |
| --- | --- |
| Ask an agent about a page | Connect a local agent via the Agent Client Protocol (ACP) in the sidebar. Highlight text, pick an element, or add tabs with `@`. Reopen a conversation to restore linked tabs. |
| Control the browser from an external agent | [Connect an MCP client](docs/en/mcp.md) to inspect signed-in pages, fill forms, and capture screenshots even when the sidebar is closed. |
| Continue the same chat in a terminal and the sidebar | Connect a local ACP client to [Mori’s ACP proxy](docs/en/agent-sessions.md) and join the same session in the same working directory. MCP alone provides browser tools. |

## Key Features

- **Page references**. Highlight a passage or pick an element. Hold Shift to select several. Preview references before sending. Agents with image support can also receive cropped screenshots when available.
- **Conversation workspaces**. Search history by page title or URL. Reopening a conversation reuses matching tabs and opens missing pages. Mori attempts to discard eligible inactive tabs after 30 idle minutes.
- **Local agents**. Connect Codex, Claude Code, OpenCode, or a custom ACP command in Settings. Mori starts the default agent and negotiates its capabilities when the browser connects to the local service.
- **Unified multi-engine bridge**: One `emao_browser` tool and local protocol across Chromium (Chrome, Edge), Firefox, and Camoufox.
- **Semantic snapshots and version checks**: Computes accessible roles, names, context, and states with `dom-accessibility-api`. Every action validates `pageId` and `revision` to avoid clicking stale elements or the wrong tab.
- **Automatic tab grouping**: Newly opened tabs and first-interacted ungrouped tabs are grouped into the current session's `AI` group. Pinned tabs and existing user groups stay untouched. Firefox and Camoufox isolate groups per container identity.
- **Synchronized visual overlay**: On visible tabs with overlay enabled, a virtual pointer glides along an eased Bezier curve to the target before dispatching the click, paired with ripple feedback, a floating presence bar with a Pause button, and automatic hiding during screenshots.
- **Spend confirmation guard**: Clicking controls matching spend keywords or passing `spend: true` pauses execution and returns a single-use `confirmId` valid for 60 seconds, preventing accidental paid or submit actions.
- **Agent controls**. Choose the model, reasoning effort and session mode under the composer. Read Markdown tables and highlighted code, or expand tool steps to inspect arguments and results.
- **Settings**. Open settings from the sidebar and press Ctrl + K to find a model, tab discard timer or MCP connector. Right-click the extension icon to pause, resume or reconnect.

## Architecture

```text
Sidebar ─────────────────────┐
Local ACP client → ACP proxy ┴→ Session service → Local agent

External client or local agent → MCP server (stdio) ┐
CLI ────────────────────────────────────────────────┴→ Local broker → Browser extension
```

The broker binds strictly to `127.0.0.1`, authenticates every local HTTP and WebSocket request with a random token, validates `chrome-extension://` and `moz-extension://` origins, and serializes actions per browser identity.

## Quick Start

### 1. Prerequisites

- Windows 10 or Windows 11
- Node.js 22.19.0 or later
- Python 3.11 or later (only required for Camoufox)

### 2. Install and Build

These steps use the source checkout. If you already have `mori-host-0.5.0.tgz`, [install the host package](docs/en/installation.md#use-the-host-package) to skip the build.

```powershell
git clone https://github.com/lmy414/mori.git
cd mori
npm ci
npm run build
```

`npm run build` bundles the sidebar, settings, picker and page scripts in `adapters/chromium/extension` and generates `adapters/firefox/extension` and `adapters/camoufox/extension`.

### 3. Register the Native Messaging Host

```powershell
.\scripts\install-native.ps1
```

This registers `com.emaostudio.browser` under `HKCU` for Chrome, Edge, Chromium, and Mozilla, and stores detected runtime paths in `.state/runtime.json`. Pass `-Firefox` or `-Python` to specify custom paths. See the [Installation Guide](docs/en/installation.md) for details.

### 4. Load the Browser Extension

- For **Chrome or Edge**, open `chrome://extensions` or `edge://extensions`, enable **Developer mode**, click **Load unpacked** and select `adapters/chromium/extension` from the same installation.
- **Firefox** requires a Mozilla-signed XPI for persistent installation on the release channel. Check [Releases](https://github.com/lmy414/mori/releases) for a matching signed build or [temporarily load the source build](docs/en/installation.md#firefox).
- **Camoufox** loads the extension automatically when you launch `node bin/emao-browser.mjs camoufox workspace` after [setting up Python and the engine](docs/en/installation.md#camoufox).

### 5. Verify and Connect an MCP Client

Check connected browsers:

```powershell
node bin/emao-browser.mjs status
```

In Mori 0.5.0, choose **English**, **简体中文** or **Browser default** the first time you open the sidebar. You can switch later in **Settings → Chat & appearance → Language**.

For sidebar chat, choose an agent under **Settings → Agents**. To control the browser from an external client, open **Settings → Tools & MCP → MCP connector**. Choose your client's format, merge the configuration into its existing settings, and reconnect.

For manual setup, replace `<path-to-mori>` with the absolute path to your checkout in this `mcpServers` example.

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

The client discovers the `emao_browser` tool. Keep the browser running with the extension enabled, close the sidebar, and try this prompt in your external agent.

> Use Mori to list connected browsers. If there are several, ask me to choose one. Then list its open tabs with titles and URLs.

## Common CLI Commands

```powershell
node bin/emao-browser.mjs agents list           # List ACP agents
node bin/emao-browser.mjs sessions              # List known conversations
node bin/emao-browser.mjs acp opencode          # Launch the ACP proxy for a local client
node bin/emao-browser.mjs restart               # Restart the broker when idle
node bin/emao-browser.mjs status                # Inspect broker and connected browsers
node bin/emao-browser.mjs browsers              # List all connected browsers and identities
node bin/emao-browser.mjs serve                 # Run the local broker in the foreground
node bin/emao-browser.mjs mcp                   # Start the stdio MCP server
node bin/emao-browser.mjs camoufox workspace    # Launch a Camoufox multi-identity workspace
node bin/emao-browser.mjs call '{"action":"browsers"}'
```

After `npm link`, use `mori` in place of `node bin/emao-browser.mjs` and `mori-mcp` for the MCP server. The original `emao-browser` and `emao-browser-mcp` commands still work. Both the CLI and MCP server accept `--state-dir <dir>` or `EMAO_BROWSER_STATE_DIR` to override the default `~/.emaostudio/browser` state directory.

## Documentation

| Document | Description |
| --- | --- |
| [Installation & Setup](docs/en/installation.md) | Native Messaging registration, Chrome/Edge/Firefox/Camoufox setup, environment variables, and MCP client config |
| [MCP Connector](docs/en/mcp.md) | Claude Code, Cursor, Codex, OpenCode and VS Code setup, first call and troubleshooting |
| [Sessions & Workspaces](docs/en/agent-sessions.md) | ACP proxy, session continuity, linked pages, idle tabs and task cleanup |
| [Usage Guide](docs/en/usage.md) | `emao_browser` workflow, full action reference, semantic snapshots, tab groups, overlay settings, and spend guard |
| [Local Protocol](docs/en/protocol.md) | Broker HTTP/WebSocket endpoints, Native Messaging handshake, identity isolation, cancellation, and pause rules |
| [UI & Visual Design Spec](docs/en/ui-design-spec.md) | Sidebar, settings, theme tokens and synchronized pointer easing curves |
| [Development & Release](docs/en/development.md) | Repository layout, build & lint commands, real-browser regression tests, packaging, AMO signing, and troubleshooting |
| [Third-Party Notices](THIRD_PARTY_NOTICES.md) | Runtime, build, and test dependency licenses |

## License

Mori is available under the [MIT License](LICENSE).
