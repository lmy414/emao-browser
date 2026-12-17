<p align="right"><strong>English</strong> · <a href="../installation.md">简体中文</a></p>

# Mori Installation & Setup

This guide covers Mori 0.5.0. For earlier versions, see the guides for [0.4.0](https://github.com/lmy414/mori/blob/v0.4.0/docs/en/installation.md) or [0.3.1](https://github.com/lmy414/mori/blob/v0.3.1/docs/en/installation.md).

Mori needs a local host and a browser extension. Once installed, you can [connect a sidebar agent](usage.md#shared-agent-conversations), [automate the browser from an external MCP client](mcp.md), or use both.

## Upgrade an existing installation

Update the source in your existing checkout and keep the installed extension and profile. If `origin` still points to the old repository, run `git remote set-url origin https://github.com/lmy414/mori.git`. Let browser tasks finish, then run these commands from the updated checkout.

```powershell
npm ci
npm run build
.\scripts\install-native.ps1
node bin/emao-browser.mjs restart
```

Reload the extension and reconnect MCP clients. For a signed Firefox installation, update to the corresponding signed build. Copy the connector configuration again if Node.js or the checkout moved. Mori retains the extension IDs, native host name, state directory and `emao_browser` tool name.

## Prerequisites

- **OS**: Windows 10 or Windows 11
- **Node.js**: 22.19.0 or later
- **Browser** (one or more):
  - Google Chrome or Microsoft Edge
  - Firefox 128 or later (139+ recommended for native tab groups)
  - Camoufox 156 with Python 3.11+ (optional)

## Use the host package

If you have `mori-host-0.5.0.tgz`, it includes all three built extensions. Open PowerShell in the download directory, extract the archive to a new permanent folder and install runtime dependencies. Continue with [host registration](#register-the-native-messaging-host). Run subsequent commands in the extracted directory.

```powershell
New-Item -ItemType Directory -Path mori-host
tar -xzf mori-host-0.5.0.tgz -C mori-host --strip-components 1
Set-Location mori-host
npm install --omit=dev
```

## Clone and Build

For a source installation, clone and build the repository. Use the host and extension from the same version. The source checkout may include features ahead of the latest GitHub release.

```powershell
git clone https://github.com/lmy414/mori.git
cd mori
npm ci
npm run build
```

`npm run build` bundles the sidebar, settings, picker and browser scripts into `adapters/chromium/extension`, `adapters/firefox/extension` and `adapters/camoufox/extension`.

## Register the Native Messaging Host

Browser extensions locate or launch the local broker through the Native Messaging host `com.emaostudio.browser`. Run from the repository root:

```powershell
.\scripts\install-native.ps1
```

The script performs three steps:

1. Generates the host launcher and Chromium/Firefox native manifests under `.state/native/`.
2. Writes `HKCU\Software\<Vendor>\NativeMessagingHosts\com.emaostudio.browser` for Chrome, Edge, Chromium, and Mozilla.
3. Saves detected Node.js, Firefox, and Python paths in `.state/runtime.json` (git-ignored).

To specify non-default paths for Firefox or a Camoufox Python virtual environment:

```powershell
.\scripts\install-native.ps1 `
  -Firefox "<path-to-firefox>/firefox.exe" `
  -Python "<path-to-venv>/Scripts/python.exe"
```

Re-running `install-native.ps1` without `-Firefox` or `-Python` preserves existing valid paths stored in `.state/runtime.json`.

## Browser Setup

The first time you open the sidebar after installing or upgrading to 0.5.0, select **English** or **简体中文**, or click **OK** to keep **Browser default**. Mori uses Simplified Chinese for Chinese browser interfaces and English for other languages.

Change the language anytime under **Settings → Chat & appearance → Language**. Each browser profile remembers its own choice. Your conversation and draft stay open when you switch.

### Chromium (Chrome / Edge)

1. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `adapters/chromium/extension`.
4. The manifest includes a fixed public key so the extension ID matches the `allowed_origins` registered by `install-native.ps1`.
5. After pulling updates and running `npm run build`, click **Reload** on Mori in the extensions list.

Click the Mori toolbar icon (a white M on black) to open the sidebar. Check the version and connection under **Settings → Connection**.

### Firefox

The Gecko extension ID is `browser@emaostudio.dev`. When Firefox Multi-Account Containers are enabled, the broker automatically exposes the default identity and every container, isolating tabs and automatic tab groups per container.

#### Option 1: Install a Mozilla-signed XPI

1. Choose the Mozilla-signed file matching your host version, such as `mori-firefox-0.5.0-signed.xpi`. Published builds are available on [GitHub Releases](https://github.com/lmy414/mori/releases).
2. Open `about:addons` in Firefox, click the gear icon, and select **Install Add-on From File** (or drag the `.xpi` file into Firefox).

#### Option 2: Temporary Loading (Local Development)

1. Check for `adapters/firefox/extension/manifest.json` in the installation directory. In a source checkout, run `npm run build` to generate it.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and select `adapters/firefox/extension/manifest.json`.

Temporary add-ons are unloaded when Firefox closes.

#### Option 3: Persistent Unsigned XPI in Firefox Developer Edition / Nightly

1. Run `npm run package` to produce `dist/mori-firefox-<version>.xpi`.
2. To keep an isolated profile separate from your daily browser profile, create a profile directory and launch Firefox (replace `<path-to-firefox>` and `<path-to-profile>` with your local paths):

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

3. Open `about:addons`, click the gear icon, choose **Install Add-on From File**, and select `dist/mori-firefox-<version>.xpi` (or copy it to `<path-to-profile>/extensions/browser@emaostudio.dev.xpi`).

#### Option 4: Sign Custom Builds via AMO

Standard Firefox release builds require signed add-ons. See [Signing for Release Firefox](development.md#signing-for-release-firefox).

### Camoufox

The Camoufox adapter runs a persistent multi-identity window with isolated per-container fingerprints and Marionette native input. The current bridge targets Camoufox engine 156.

1. Create a Python virtual environment and install dependencies:

```powershell
python -m venv "<path-to-camoufox-venv>"
& "<path-to-camoufox-venv>/Scripts/pip.exe" install -r adapters/camoufox/requirements.txt
```

2. The requirements file pins Python packages. Check the active engine before downloading it. If the major version differs from 156, first run `python -m camoufox set` in the virtual environment to select a 156 build.

```powershell
& "<path-to-camoufox-venv>/Scripts/python.exe" -m camoufox active
& "<path-to-camoufox-venv>/Scripts/python.exe" -m camoufox fetch
```

3. Register the Python path or set `EMAO_BROWSER_PYTHON`.

```powershell
.\scripts\install-native.ps1 -Python "<path-to-camoufox-venv>/Scripts/python.exe"
```

4. Launch a workspace window.

```powershell
node bin/emao-browser.mjs camoufox workspace
```

You can also pass an initial URL:

```powershell
node bin/emao-browser.mjs camoufox workspace https://example.org
```

Use the native container menu inside Camoufox to create, rename, and delete identities. Each identity keeps separate cookies, localStorage, IndexedDB, and fingerprint presets.

## Connect an MCP Client

Open **Settings → Tools & MCP → MCP connector** and copy the configuration for your client. See [all four formats and a first call](mcp.md). The following manual examples apply to clients using `mcpServers`.

Add this entry to your client configuration and replace `<path-to-mori>` with your absolute repository path:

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

If you run `npm link` inside the repository, you can invoke the global command directly:

```json
{
  "mcpServers": {
    "emao-browser": {
      "command": "mori-mcp"
    }
  }
}
```

Optional environment variables can set a default bound browser or custom state directory:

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

The MCP server and browser extensions must share the same state directory to reach the same local broker.

## Environment Variables

| Variable | Purpose | Default |
| --- | --- | --- |
| `EMAO_BROWSER_STATE_DIR` | Broker endpoint, agent configuration, session index, text cache and default screenshots | `~/.emaostudio/browser` |
| `EMAO_BROWSER_AGENT_REGISTRY_URL` | Override the ACP registry URL | Official ACP Registry |
| `EMAO_BROWSER_NPX_CLI` | Path to npm’s `npx-cli.js` | Auto-detected |
| `EMAO_BROWSER_DEFAULT_BROWSER` | Initial `browserId` bound by a new MCP session | Unset |
| `EMAO_BROWSER_PYTHON` | Path to `python.exe` for Camoufox | `.state/runtime.json` |
| `EMAO_BROWSER_FIREFOX` | Path to `firefox.exe` for Firefox tests | `.state/runtime.json` or auto-detected |
| `EMAO_BROWSER_CHROME` | Path to Chrome or Edge executable for Chromium tests | Auto-detected |
| `EMAO_BROWSER_HEADED` | Set to `1` to run Firefox regression tests with a visible window | `0` (headless) |

## Verify Installation

Run:

```powershell
node bin/emao-browser.mjs browsers
```

When your loaded Chrome, Edge, Firefox, or Camoufox instances appear in the returned `browsers` array, the setup is complete.

This verifies the browser connection. For the sidebar, click **Test connection** under **Agents** to verify an ACP handshake. For external clients, [try a read-only request](mcp.md#try-a-read-only-request) to verify that the client sees the same browser.
