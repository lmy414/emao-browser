<p align="right"><strong>English</strong> · <a href="../installation.md">简体中文</a></p>

# Installation & Setup

This guide explains how to install Emao Browser locally, register the Native Messaging host, load extensions in each supported browser, and connect any standard MCP client.

## Prerequisites

- **OS**: Windows 10 or Windows 11
- **Node.js**: 22.19.0 or later
- **Browser** (one or more):
  - Google Chrome or Microsoft Edge
  - Firefox 128 or later (139+ recommended for native tab groups)
  - Camoufox 156 with Python 3.11+ (optional)

## Clone and Build

```powershell
git clone https://github.com/lmy414/emao-browser.git
cd emao-browser
npm install
npm run build
```

`npm run build` bundles shared popup, page-semantics, and overlay code into `adapters/chromium/extension`, and generates `adapters/firefox/extension` and `adapters/camoufox/extension`.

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

### Chromium (Chrome / Edge)

1. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `adapters/chromium/extension`.
4. The manifest includes a fixed public key so the extension ID matches the `allowed_origins` registered by `install-native.ps1`.
5. After pulling updates and running `npm run build`, click **Reload** on Emao Browser in the extensions list.

Click the **E.** toolbar icon to open the sidebar. Open Settings and check the version and connection in the diagnostics section.

### Firefox

The Gecko extension ID is `browser@emaostudio.dev`. When Firefox Multi-Account Containers are enabled, the broker automatically exposes the default identity and every container, isolating tabs and automatic tab groups per container.

#### Option 1: Install the Mozilla-Signed XPI on Release Firefox (Recommended)

1. Download `emao-browser-firefox-<version>-signed.xpi` from [GitHub Releases](https://github.com/lmy414/emao-browser/releases). If the latest release is unsigned, use a temporary install or an earlier signed build.
2. Open `about:addons` in Firefox, click the gear icon, and select **Install Add-on From File** (or drag the `.xpi` file into Firefox).

#### Option 2: Temporary Loading (Local Development)

1. Run `npm run build`.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and select `adapters/firefox/extension/manifest.json`.

Temporary add-ons are unloaded when Firefox closes.

#### Option 3: Persistent Unsigned XPI in Firefox Developer Edition / Nightly

1. Run `npm run package` to produce `dist/emao-browser-firefox-<version>.xpi`.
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

3. Open `about:addons`, click the gear icon, choose **Install Add-on From File**, and select `dist/emao-browser-firefox-<version>.xpi` (or copy it to `<path-to-profile>/extensions/browser@emaostudio.dev.xpi`).

#### Option 4: Sign Custom Builds via AMO

Standard Firefox release builds require signed add-ons. See [Signing for Release Firefox](development.md#signing-for-release-firefox).

### Camoufox

The Camoufox adapter runs a persistent multi-identity window with isolated per-container fingerprints and Marionette native input. The current bridge targets Camoufox engine 156.

1. Create a Python virtual environment and install dependencies:

```powershell
python -m venv "<path-to-camoufox-venv>"
& "<path-to-camoufox-venv>/Scripts/pip.exe" install -r adapters/camoufox/requirements.txt
```

2. Record the Python path locally (or set `EMAO_BROWSER_PYTHON`):

```powershell
.\scripts\install-native.ps1 -Python "<path-to-camoufox-venv>/Scripts/python.exe"
```

3. Launch a workspace window:

```powershell
node bin/emao-browser.mjs camoufox workspace
```

You can also pass an initial URL:

```powershell
node bin/emao-browser.mjs camoufox workspace https://example.org
```

Use the native container menu inside Camoufox to create, rename, and delete identities. Each identity keeps separate cookies, localStorage, IndexedDB, and fingerprint presets.

## Connect an MCP Client

Any client supporting standard stdio MCP servers can connect directly.

Add this entry to your client configuration and replace `<path-to-emao-browser>` with your absolute repository path:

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

If you run `npm link` inside the repository, you can invoke the global command directly:

```json
{
  "mcpServers": {
    "emao-browser": {
      "command": "emao-browser-mcp"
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
      "args": ["<path-to-emao-browser>/bin/mcp-server.mjs"],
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
| `EMAO_BROWSER_STATE_DIR` | Directory for `endpoint.json`, default screenshots, and downloads | `~/.emaostudio/browser` |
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
