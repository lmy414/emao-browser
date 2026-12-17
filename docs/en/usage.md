<p align="right"><strong>English</strong> · <a href="../usage.md">简体中文</a></p>

# Mori Usage Guide

Start with [installation](installation.md) or [upgrade an existing checkout](installation.md#upgrade-an-existing-installation). For sidebar chat, [choose an agent](#shared-agent-conversations). For browser control from an external client, [copy the MCP configuration](mcp.md) and follow the workflow below.

## Recommended Workflow

1. **Discover browsers**: Call `browsers` to list online browsers and identities. When multiple instances are online, pass `browserId` on each call or call `bind` to bind a default target for the current MCP session.
2. **Locate a page**: Call `list_pages` to get exact `pageId` values. Switching the foreground tab does not retarget an existing `pageId`.
3. **Observe**: Call `snapshot` or `find` to obtain control `ref` values and the current page `revision`.
4. **Act**: Pass `pageId`, `ref`, and the latest `revision` when calling `click`, `fill`, `select`, and other actions.
5. **Verify**: Inspect the action receipt and `observation`. If you receive `STALE_REF` or `STALE_TARGET`, run `snapshot` or `find` again before retrying.

Example tool call:

```json
{
  "action": "fill",
  "browserId": "<browserId>",
  "pageId": "<pageId>",
  "revision": 1,
  "ref": "<ref>",
  "text": "Hello from Mori"
}
```

## Shared Agent Conversations

Sign in with your agent first. Open **Settings → Agents** to scan for supported commands on your PATH and review configured agents. Choose **Scan again** after installing a new command. If Mori finds the Codex, Claude Code or Pi CLI without its ACP adapter, click **Connect and enable**. You can also search **Agent marketplace** or browse four entries at a time. Confirming an installation downloads the adapter and tests the ACP handshake. Model authentication is a separate step.

Enable the agents you want in the sidebar. Choose a default for new conversations under **Agents** or **Models & defaults**. Both pages show the same setting. Existing conversations keep their agent and model settings. Disabling the default selects the first enabled agent. Disabling all agents turns off preconnection for this browser.

Click the agent name at the bottom of the sidebar and choose **Choose folder** to pick a working directory in Windows. Cancel to keep the current folder or click **Reset directory** to restore the agent's default. When you send a message, Mori displays it immediately with progress underneath. You can draft the next message while Mori reads the page and connects. If the connection fails, click **Retry** under the message.

You can also use the CLI from the repository root.

```powershell
node bin/emao-browser.mjs agents list
node bin/emao-browser.mjs agents registry codex
node bin/emao-browser.mjs agents install codex-acp
node bin/emao-browser.mjs agents add my-agent C:\Tools\my-agent.exe acp
node bin/emao-browser.mjs agents remove my-agent
node bin/emao-browser.mjs sessions
node bin/emao-browser.mjs sessions opencode
node bin/emao-browser.mjs acp opencode
```

For npm distributions, CLI installation records a pinned npx command in `~/.emaostudio/browser/agents.json`. The first launch downloads the package. Windows also supports ZIP and EXE distributions with a SHA-256 checksum. Use `agents add` for other local executables. Custom agent settings accept one argument per line and environment variables in `KEY=value` format.

### Models and workspaces

When the extension connects, Mori tries to start the default agent and negotiate its capabilities. Select the agent and working directory in the footer. Use `@` to add a page and ask for a summary to check the first turn.

Choose the model, reasoning effort and mode below the composer. The first explicit connection loads available choices. Mori hides drafts until the first prompt, though the agent may record them earlier. Changes to the model keep the conversation and can reset the effort level. Switching agents or directories creates a new conversation with an optional copy of the previous questions and answers. Search, rename, pin and archive conversations in History. These labels are local to Mori.

Search **Chat history** by title, URL, agent or working directory. Opening a conversation reuses matching tabs in the same window and container and opens missing pages. Click the page count to locate a reference or choose **Unlink** to unlink a page. See [Sessions and Workspaces](agent-sessions.md) for local history, removal and tab recovery.

### References and approvals

With the sidebar open and sharing enabled, highlight a passage to quote it. Disable automatic quotes under **Chat & appearance**. Click **Pick** to pick a component. Hold Shift for multiple selections and press Esc to exit. Preview or remove references before sending. Each message accepts up to 12 references.

An element reference includes text, role, position and a selector. Agents with image support can receive a crop of the visible element. Mori skips the crop for sensitive selections. A tab switch, scroll or resize during capture can also prevent a crop.

Use `@` to change the selected tabs and click their titles for a preview. Sending a message reads each selected page's title, URL and up to 12,000 characters of visible text or selected text. The plus button adds text files, images and screenshots. Image input requires agent support. Your agent may forward content to its model provider.

Expand tool steps to inspect arguments and results. You can copy Markdown replies or individual code blocks. Queue one follow-up while a turn runs. Closing the sidebar discards unsent drafts and queued text. Stop cancels the current turn. Taking over a task suspends its browser actions. Right-click the extension icon to pause all automation in this browser.

### Connect a local ACP client

Configure your local ACP client to launch `node` with the absolute path to `bin/emao-browser.mjs`, `acp` and the agent ID. Use the same working directory and select the same conversation in both clients. Append a session ID from `sessions` to attach clients that only support creating a session. Closing the sidebar leaves the agent running. Pending approvals can be handled from either entry point.

Independent agents may require releasing a writer lock before resuming. MCP alone provides browser tasks without chat history. Agents that ignore ACP-supplied MCP servers need their own browser tool configuration.

## Batches and working tabs

Use `batch` for 1 to 20 steps on one browser. A stable `taskId` links multiple calls. This example opens a working page, waits for a heading and reads the result.

```json
{
  "action": "batch",
  "taskId": "read",
  "steps": [
    {"action":"open", "url":"https://example.org/"},
    {"action":"wait", "selector":"h1", "timeout":5000},
    {"action":"snapshot"}
  ]
}
```

Steps inherit the current `pageId` and known `revision`. On failure or confirmation, inspect `completed`, `stopped` and `observation`. After approval, retry only the pending click and submit the remaining steps separately. Finish with `task_end` and list result pages in `keepPageIds`.

## Action Reference

### Discovery & Session Binding

| Action | Description | Key Parameters |
| --- | --- | --- |
| `browsers` | List all connected browsers, identities, pause state, and capabilities | None |
| `bind` | Bind a default `browserId` for this conversation | `browserId` |
| `unbind` | Clear the conversation's default binding | None |
| `batch` | Run 1–20 sequential steps on one browser, inheriting the last page and revision. On failure or confirmation, inspect `completed` and `stopped` before continuing | `taskId`, `steps` |
| `task_keep` | Protect a working page from cleanup | `taskId`, `pageId` |
| `task_pause` | Take over or hand back a task. Take a fresh snapshot before continuing | `taskId`, `paused` |
| `task_touch` | Set `waiting: true` while waiting for manual login, then `false` to resume | `taskId`, `waiting` |
| `task_end` | Finish and close temporary pages while keeping results | `taskId`, `keepPageIds` |
| `task_cleanup` | Reclaim temporary pages for one task. Abandoned tasks are swept after 15 idle minutes | `taskId` |
| `status` | Inspect browser status, `settings`, `features`, and `capabilities` | `browserId` |

### Page Lifecycle

| Action | Description | Key Parameters |
| --- | --- | --- |
| `list_pages` (alias `tabs`) | List all tabs in the target browser or container identity | `browserId` |
| `open` | Reuse the task's working tab by default. Use `newTab: true` for an additional page | `url`, `taskId`, `newTab` |
| `new_page` | Request an additional tab. Up to three working tabs per task | `url`, `front`, `autoGroup`, `taskId` |
| `open_browser` | Focus or surface the browser window (Firefox / Camoufox) | `browserId` |
| `navigate` | Navigate an existing page to a URL | `pageId`, `url` |
| `focus` | Bring the specified tab and window to the front | `pageId` |
| `reload` | Reload the specified page | `pageId` |
| `close_page` | Close a tab (extension-managed tabs are ungrouped before closing) | `pageId` |

### Observation & Search

| Action | Description | Key Parameters |
| --- | --- | --- |
| `snapshot` | Extract page structure, controls, and text excerpt with `revision` and `ref` | `pageId`, `compact`, `includeHidden`, `offset`, `limit`, `maxText`, `frameId`, `frameRef`, `frame` |
| `find` | Search controls by accessible name, placeholder, context, tag/type, or visible text | `pageId`, `query`, `compact`, `includeHidden`, `frameId`, `frameRef`, `frame` |
| `screenshot` | Capture viewport or full page; saves locally and returns an MCP `image` block | `pageId`, `fullPage`, `saveAs` / `saveTo`, `showOverlay` |
| `wait` | Wait for text or a control to appear/disappear, or wait a fixed timeout | `pageId`, `text`, `selector`, `ref`, `gone`, `timeout` |

### Interaction & Input

| Action | Description | Key Parameters |
| --- | --- | --- |
| `click` | Click a control or coordinates (supports double click and spend guard) | `pageId`, `ref` / `selector` / `role`+`name` / `x`+`y`, `revision`, `double`, `button`, `spend`, `costSummary`, `confirmId` |
| `fill` | Clear and enter text across standard inputs and rich-text editors | `pageId`, `ref` / `selector`, `text`, `revision` |
| `type` | Type text character by character | `pageId`, `ref` / `selector`, `text`, `revision` |
| `insert_text` | Insert a block of text in one transaction without modifying the system clipboard | `pageId`, `ref` / `selector`, `text`, `revision` |
| `clear` | Clear an input or editor | `pageId`, `ref` / `selector`, `revision` |
| `select` | Choose an option in a `<select>` element | `pageId`, `ref` / `selector`, `text`, `revision` |
| `check` | Check or uncheck a checkbox or radio button | `pageId`, `ref` / `selector`, `checked`, `revision` |
| `hover` | Hover over a control | `pageId`, `ref` / `selector`, `revision` |
| `press` | Send a key or shortcut such as `Enter`, `Escape`, or `Control+A` | `pageId`, `key`, `ref` / `selector` |
| `scroll` | Scroll the page or a scrollable container | `pageId`, `x`, `y`, `ref` / `selector` |
| `wheel` | Dispatch a wheel event (Chromium) | `pageId`, `x`, `y`, `dx`, `dy`, `ctrl` |
| `drag` | Drag from `(x, y)` to `(x2, y2)` (Chromium) | `pageId`, `x`, `y`, `x2`, `y2` |

### Clipboard, Files, Scripts & Dialogs

| Action | Description | Key Parameters |
| --- | --- | --- |
| `clipboard_read` | Read plain text from the system clipboard | `pageId` |
| `clipboard_write` | Write plain text to the system clipboard | `pageId`, `text` |
| `upload` | Upload local files (`files` takes absolute local file paths) | `pageId`, `ref` / `selector`, `files`, `mode` (`input` / `cdp` / `drop`) |
| `download` | Click a download control and copy the downloaded file to a target path (Chromium) | `pageId`, `ref` / `selector`, `saveAs` / `saveTo` |
| `download_url` | Download a URL using browser cookies (Chromium) | `pageId`, `src`, `filename`, `saveAs` / `saveTo` |
| `evaluate` (alias `eval`) | Evaluate a JavaScript expression or function string | `pageId`, `script`, `world` (`isolated` / `main`), `frameId`, `frameRef`, `frame` |
| `handle_dialog` | Accept or dismiss a native browser dialog (Chromium) | `pageId`, `accept`, `text` |

## Semantic Snapshots & Frame Routing

### Snapshot Structure & Pagination

Each control in `snapshot.controls` includes `ref`, `role`, `name`, `description`, `context` (such as table row or form label), `states`, and valid `actions`. Names and descriptions are computed with `dom-accessibility-api`, and password values are masked.

By default, a snapshot returns up to 150 controls and 8,000 text characters (`limit` max 500, `maxText` max 30,000). Pass `compact: true` to strip redundant fields and omit body text by default.

### Exact Frame Targeting

- **Same-origin `iframe` or `srcdoc`**: Take the iframe's `ref` from `snapshot`, pass it as `frameRef`, and target elements inside the frame with `ref` or `selector`.
- **Cross-origin `iframe`**: Use the exact `frameId` reported in `snapshot.frames`.

### Write Verification

`fill`, `type`, and `insert_text` return `writeVerification`, reporting expected vs. actual character counts, whether they matched, and whether the target node was replaced by a framework re-render. Local match confirms input values in the DOM; verify application-level persistence from page feedback or another `snapshot`.

## Tab Grouping & Visual Overlay

### Browser Automation Settings

Open Settings from the sidebar, then choose Browser Automation. The extension saves these defaults in `storage.local`.

| Setting | Description | Default |
| --- | --- | --- |
| Auto tab grouping | Group new tabs and first-interacted ungrouped tabs into a session group | On |
| Prefer reusing task pages | Turn off to open fresh working pages up to the three-page task limit | On |
| Idle cleanup | Reclaim abandoned temporary pages after 5, 15, 30 or 60 idle minutes | 15 minutes |
| Inactive workspace tabs | Discard eligible background pages while keeping tabs. Choose 15, 30 or 60 minutes, or disable | 30 minutes |
| Default new tab mode | Open new tabs in the background or foreground | Background |
| Virtual pointer & trail | Render the pointer, motion trail, and target highlight on active tabs | On (Chromium / Firefox), Off (Camoufox) |
| Hide overlay on screenshot | Temporarily hide the overlay while taking screenshots | On |
| Group name prefix | Prefix for AI tab group titles (client name is appended automatically) | `AI` |
| Group color | Auto-rotate or pick a fixed tab group color | Auto |
| Pointer motion style | Smooth (280–520 ms), Snappy (0.55x), or Off | Smooth |
| Presence bar & pause button | Floating status bar with an instant Pause button that dodges the pointer | On |

### Per-Call Overrides

Any single tool call can override the automation defaults.

- `front: true | false` — override tab foreground/background placement for `new_page` / `open`.
- `autoGroup: true | false` — override automatic tab grouping for this call.
- `overlay: true | false` — override overlay visibility for this call.
- `showOverlay: true | false` — keep or hide the overlay during `screenshot`.

### Synchronized Pointer & Pause

When a visible tab has both overlay and pointer motion enabled, interactive actions wait for the virtual pointer to reach the target along its eased Bezier curve, then dispatch the real action on arrival. Background tabs and `prefers-reduced-motion: reduce` skip waiting immediately.

Clicking **Pause** on the floating presence bar or in Settings cancels pending work, stops pointer movement and blocks further web actions until you resume in Settings or the extension context menu.

## Spend Confirmation Guard

Before executing `click`, the broker inspects the target inside the same browser queue. Confirmation is required when either:

1. The target's accessible name matches a spend keyword (such as generate, create, submit, purchase, recharge, or pay, in English or Chinese).
2. The caller sets `spend: true` (required for coordinate clicks known to incur cost, along with `costSummary`).

When triggered, the click is blocked and returns:

```json
{
  "confirmationRequired": true,
  "confirmId": "c_...",
  "expiresInSeconds": 60,
  "targetName": "Generate now",
  "pageUrl": "https://example.org/app",
  "costSummary": "Estimated cost: 10 credits"
}
```

Present the target, page URL, and estimated cost to the user. After explicit approval, retry `click` within 60 seconds using the **exact same target parameters** plus `confirmId`. Each confirmation ID is single-use. Expired IDs return `CONFIRM_EXPIRED`; mismatched parameters or targets return `INVALID_CONFIRM_ID`.

## Engine Capability Matrix

| Capability | Chromium (Chrome / Edge) | Firefox | Camoufox |
| --- | --- | --- | --- |
| Native tab groups | Supported | Firefox 139+ | When exposed by engine |
| Multi-container identities | Default profile identity | Default + Firefox containers | Multi-container + isolated fingerprints |
| Input dispatch | CDP trusted input | DOM event dispatch | Marionette native input |
| File upload modes | `input`, `cdp`, `drop` | `input` (up to 16 MiB) | `input` (up to 16 MiB) |
| Coordinate wheel & drag | `wheel`, `drag` | Use `scroll` | Use `scroll` |
| Native browser dialogs | `handle_dialog` | Manual handling | Manual handling |
| Main-world script (`world: "main"`) | CDP main world | `scripting.executeScript` (strict CSP returns `MAIN_EVALUATION_CSP_BLOCKED`) | Marionette main world (independent of page CSP) |

Call `status` at any time to inspect exact `capabilities` and `features` for a connected instance.

## CLI Examples

```powershell
# Inspect broker and connected browsers
node bin/emao-browser.mjs status

# List connected browsers and identities
node bin/emao-browser.mjs browsers

# Send a raw JSON action to the broker
node bin/emao-browser.mjs call '{"action":"list_pages","browserId":"<browserId>"}'

# Pause or resume a browser
node bin/emao-browser.mjs call '{"action":"setPaused","browserId":"<browserId>","paused":true}'

# Run a dedicated broker with a custom state directory
node bin/emao-browser.mjs serve --state-dir "<custom-state-dir>"
```
