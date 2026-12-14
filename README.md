<p align="center">
  <img src="adapters/chromium/extension/icon.svg" width="76" height="76" alt="Emao Browser" />
</p>

<h1 align="center">Emao Browser</h1>

<p align="center">
  A browser agent sidebar with shared ACP conversations and MCP automation for Chrome, Edge, Firefox, and Camoufox.
</p>

<p align="center">
  <a href="https://github.com/lmy414/emao-browser/releases/latest"><img src="https://img.shields.io/github/v/release/lmy414/emao-browser?color=3b5cf6&label=Release" alt="Release" /></a>
  <a href="docs/en/installation.md#firefox"><img src="https://img.shields.io/badge/Firefox-XPI-FF7139?logo=firefoxbrowser&logoColor=white" alt="Firefox XPI" /></a>
  <a href="docs/en/installation.md#chromium-chrome--edge"><img src="https://img.shields.io/badge/Chromium-Chrome%20%2F%20Edge-3b5cf6?logo=googlechrome&logoColor=white" alt="Chromium" /></a>
  <a href="docs/en/installation.md#camoufox"><img src="https://img.shields.io/badge/Camoufox-Multi--Identity-161823" alt="Camoufox" /></a>
  <a href="docs/en/installation.md#connect-an-mcp-client"><img src="https://img.shields.io/badge/MCP-Stdio%20Server-176a3c" alt="MCP Server" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.19-339933?logo=nodedotjs&logoColor=white" alt="Node.js >= 22.19" />
</p>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
</p>

---

Click the extension icon to open the sidebar, choose a local Agent Client Protocol (ACP) agent, and ask about the current page. Use `@` to add tabs or share only selected text. [Connect a local ACP client](docs/en/usage.md#shared-agent-conversations) to continue the same conversation. The standalone MCP (Model Context Protocol) server also works with clients that only need browser tools.

## Key Features

- **Unified multi-engine bridge**: One `emao_browser` tool and local protocol across Chromium (Chrome, Edge), Firefox, and Camoufox.
- **Semantic snapshots and version checks**: Computes accessible roles, names, context, and states with `dom-accessibility-api`. Every action validates `pageId` and `revision` to avoid clicking stale elements or the wrong tab.
- **Automatic tab grouping**: Newly opened tabs and first-interacted ungrouped tabs are grouped into the current session's `AI` group. Pinned tabs and existing user groups stay untouched. Firefox and Camoufox isolate groups per container identity.
- **Synchronized visual overlay**: On visible tabs with overlay enabled, a virtual pointer glides along an eased Bezier curve to the target before dispatching the click, paired with ripple feedback, a floating presence bar with a Pause button, and automatic hiding during screenshots.
- **Spend confirmation guard**: Clicking controls matching spend keywords or passing `spend: true` pauses execution and returns a single-use `confirmId` valid for 60 seconds, preventing accidental paid or submit actions.
- **Agent controls**. Choose the model, reasoning effort and session mode under the composer. Read Markdown tables and highlighted code, or expand tool steps to inspect arguments and results.
- **Settings**. Manage agents, defaults, automation, appearance and connection diagnostics from the sidebar settings button. Right-click the extension icon to pause, resume or reconnect.

## Architecture

```text
Sidebar and local ACP clients → Session service → Your agent
                                                    ↓
MCP clients / CLI / Agent browser tools
        │  stdio (MCP) or HTTP POST /api/browser (Bearer Token)
        ▼
Local Broker (127.0.0.1, random port + 64-hex token)
        ▲  WebSocket /ws/browser
        │  Endpoint discovery via Native Messaging (com.emaostudio.browser)
Chromium / Firefox / Camoufox Browser Extension
```

The broker binds strictly to `127.0.0.1`, authenticates every local HTTP and WebSocket request with a random token, validates `chrome-extension://` and `moz-extension://` origins, and serializes actions per browser identity.

## Quick Start

### 1. Prerequisites

- Windows 10 or Windows 11
- Node.js 22.19.0 or later
- Python 3.11 or later (only required for Camoufox)

### 2. Install and Build

```powershell
git clone https://github.com/lmy414/emao-browser.git
cd emao-browser
npm install
npm run build
```

`npm run build` bundles shared popup, page-semantics, and overlay modules into `adapters/chromium/extension` and generates `adapters/firefox/extension` and `adapters/camoufox/extension`.

### 3. Register the Native Messaging Host

```powershell
.\scripts\install-native.ps1
```

This registers `com.emaostudio.browser` under `HKCU` for Chrome, Edge, Chromium, and Mozilla, and stores detected runtime paths in `.state/runtime.json`. Pass `-Firefox` or `-Python` to specify custom paths. See the [Installation Guide](docs/en/installation.md) for details.

### 4. Load the Browser Extension

- **Chrome / Edge**: Open `chrome://extensions` or `edge://extensions`, enable **Developer mode**, click **Load unpacked**, and select `adapters/chromium/extension` (or extract the Chromium `.zip` from [GitHub Releases](https://github.com/lmy414/emao-browser/releases/latest)).
- **Firefox** release builds require a `-signed.xpi` from [GitHub Releases](https://github.com/lmy414/emao-browser/releases). See the [Installation Guide](docs/en/installation.md#firefox) for temporary development installs.
- **Camoufox**: After installing Python dependencies, launch a workspace with `node bin/emao-browser.mjs camoufox workspace`; the extension loads automatically.

### 5. Verify and Connect an MCP Client

Check connected browsers:

```powershell
node bin/emao-browser.mjs status
```

Add the following entry to any MCP client that supports `mcpServers`, replacing `<path-to-emao-browser>` with your local repository path:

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

Once connected, the client discovers the `emao_browser` tool and automatically starts or reuses the local broker on the first browser action.

## Common CLI Commands

```powershell
node bin/emao-browser.mjs status                # Inspect broker and connected browsers
node bin/emao-browser.mjs browsers              # List all connected browsers and identities
node bin/emao-browser.mjs serve                 # Run the local broker in the foreground
node bin/emao-browser.mjs mcp                   # Start the stdio MCP server
node bin/emao-browser.mjs camoufox workspace    # Launch a Camoufox multi-identity workspace
node bin/emao-browser.mjs call '{"action":"browsers"}'
```

Both the CLI and MCP server accept `--state-dir <dir>` or `EMAO_BROWSER_STATE_DIR` to override the default `~/.emaostudio/browser` state directory.

## Documentation

| Document | Description |
| --- | --- |
| [Installation & Setup](docs/en/installation.md) | Native Messaging registration, Chrome/Edge/Firefox/Camoufox setup, environment variables, and MCP client config |
| [Usage Guide](docs/en/usage.md) | `emao_browser` workflow, full action reference, semantic snapshots, tab groups, overlay settings, and spend guard |
| [Local Protocol](docs/en/protocol.md) | Broker HTTP/WebSocket endpoints, Native Messaging handshake, identity isolation, cancellation, and pause rules |
| [UI & Visual Design Spec](docs/en/ui-design-spec.md) | Sidebar, settings, theme tokens and synchronized pointer easing curves |
| [Development & Release](docs/en/development.md) | Repository layout, build & lint commands, real-browser regression tests, packaging, AMO signing, and troubleshooting |
| [Third-Party Notices](THIRD_PARTY_NOTICES.md) | Runtime, build, and test dependency licenses |

## License

Emao Browser is available under the [MIT License](LICENSE).
