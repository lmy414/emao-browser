<p align="right"><strong>English</strong> · <a href="../ui-design-spec.md">简体中文</a></p>

# Mori extension interface and interactions

Chrome, Edge, Firefox and Camoufox share one interface built with [Tone UI](https://tonenote.chendahuang.com/) 1.2.0. The extension bundles the official CSS, Vanilla runtime and Headless SDK locally. Opening a sidebar or settings page requires no request to the component library.

## Implementation

| Area | Tone UI | Mori |
| --- | --- | --- |
| Controls | Button, card, badge, switch, segmented control, input and menu styles | Native form controls, storage, validation and state updates |
| Settings menus | `mountTonePicker`, keyboard navigation and popup positioning | Form value synchronization, selection marks and search for long lists |
| Popovers | `toneEnter`, `toneExit`, `createFocusTrap` | History, page, agent, model and task selection |
| Keyboard | `createRovingFocus`, `createShortcut`, `isImeComposingEvent` | Settings navigation, search and message composition |
| Feedback | `tonePress`, `toneToast`, motion tokens | Sending, pausing, copying, saving and reporting failures |
| Conversations | Theme, typography, cards, menus and buttons | Streaming Markdown, tool steps, permissions and workspace restoration |
| Page overlays | Color, radius, shadow and easing tokens | Element highlighting, virtual pointer, trail and pause button |

`adapters/shared/tone-ui.js` imports the official web distributions. See the [upstream files and MIT license](../../THIRD_PARTY_NOTICES.md) and [build instructions](development.md).

## Sidebar

Click the extension icon to open the native sidebar. The header contains the session title, connection status, history, new chat and settings. The conversation scrolls independently. The composer holds pages, attachments, references and model controls. Use the footer to select the agent, working directory and browser tasks. Hover over icons for labels at narrow widths.

### Compose and reference pages

- Type `@` to select pages. Click a page title to preview the content or remove a page before sending.
- Click **Pick** to pick an element. Hold Shift to pick several or press Escape to leave. A local crop replaces the reference icon when available.
- Filter models and history by typing. Use the up and down arrows and press Enter to select. Escape closes the popover. The search field stays mounted during result refreshes to preserve input method composition.
- Enter sends a message. Shift + Enter inserts a newline. During an active run, Enter queues a text message.
- Sending clears the composer immediately and displays the message in the conversation. Page reads, connection progress and pending approvals appear in the conversation. Retrying a failed connection keeps the next draft intact.

### Read and resume

The default message size is 14 px, adjustable from 13 to 18 px. Tables and code scroll independently. Streaming preserves completed Markdown blocks. Scroll at least 64 px away from the bottom to pause automatic following. Click the down arrow to return to the latest message.

Tool steps expand during execution and collapse on success by default. Failures and approvals stay visible. Approval buttons display the agent's options and disable during submission.

Click the page count by the title to restore linked pages, open one page, locate a reference or remove a link. Mori shows the original reference if its location has changed. See [sessions and workspaces](agent-sessions.md).

## Settings and legacy panel

Settings open in a separate tab. Press Ctrl + K or click **Search settings** to locate a setting. At 720 px or below, the navigation moves to the top. Arrow keys follow its orientation. Home and End select the first and last sections.

| Navigation | Controls |
| --- | --- |
| Agents | Local discovery, enable switches, default agent, connection tests, paginated marketplace and local command form |
| Models & defaults | Default agent for new chats, model, reasoning effort and mode |
| Automation | Pause, tab reuse, cleanup, discard, grouping and overlay |
| Tools & MCP | [MCP connector](mcp.md), tool display, approvals and browser capabilities |
| Chat & appearance | Sharing, automatic quotes, theme, text size, density and live preview |
| Connection | Browser ID, version, connection and diagnostics |

The legacy `panel.html` remains 408 px wide. It provides ID copying, pause and resume, reconnect, tab grouping and pointer settings. `adapters/shared/settings.js` defines browser defaults.

## Theme and motion

The interface follows the browser by default. The sun and moon button in settings selects a fixed theme. Restore browser tracking in **Chat & appearance**. The extension stores the choice in `storage.local`. The browser draws the native sidebar header.

`mori.css` maps `--bg`, `--surface` and `--ink` to Tone tokens. The canvas is `#f7f7f5` in light mode and `#111110` in dark mode. The send button, focus rings and selection indicators use Mori’s cobalt accent. The extension icon retains the white M on black.

Settings transitions and popover entry take 180 ms. Exit takes 120 ms and disables input immediately. Reduced motion skips these transitions and smooth scrolling.

## Page overlays and pointer timing

The build extracts scoped tokens from Tone CSS for the element picker and operation overlay. Each uses a closed shadow root to isolate styles. The status bar docks at the top or bottom and moves away from the pointer. Pause interrupts active work. Screenshots hide overlays by default.

With motion enabled on a foreground tab, the virtual pointer reaches the target before the browser dispatches the event. On click, the pointer scales to 86% and back over 140 ms while the ripple appears. Background tabs, disabled motion and system reduced motion skip the flight delay.

Smooth motion lasts 280 to 520 ms depending on distance and target size. It samples a cubic Bézier arc at 57 keyframes with zero initial and final velocity and acceleration. The arrow tilts during travel and straightens at rest. The SVG trail fades on arrival. Snappy motion takes 55% of the same duration.
