<p align="right"><strong>English</strong> · <a href="../ui-design-spec.md">简体中文</a></p>

# Extension UI & Visual Design Spec

The Emao Browser toolbar popup, in-page virtual pointer, and floating presence bar share one visual system across Chromium, Firefox, and Camoufox, built around high-contrast neutral surfaces and cobalt blue (`#3b5cf6` / `#98aaff`) accents.

## 1. Theme & Design Tokens

The light theme pairs a cool-gray canvas with elevated pure-white cards and recessed light-gray controls. The dark theme uses a deep charcoal canvas with lifted dark cards and a subtle top hairline highlight.

The sidebar, settings page and popup default to **Follow browser**. They track the color scheme the browser reports through `prefers-color-scheme`. The browser draws the native sidebar header and always controls its appearance.

Under **Settings → Conversation and appearance → Theme**, you can select **Light** or **Dark** or return to **Follow browser**. The sun/moon button switches to a fixed light or dark theme. The extension saves the selection in `storage.local`.

| Token | Light Theme | Dark Theme (`data-theme="dark"`) |
| --- | --- | --- |
| `--bg` | `linear-gradient(180deg, #f2f4f8 0%, #eaedf3 100%)` | `#0c0d10` |
| `--surface` / `--panel` | `#ffffff` / `#f3f5f8` | `#16181d` / `#1e2128` |
| `--line` / `--line-strong` | `rgb(22 24 35 / 8%)` / `#ccd2de` | `#282c35` / `#454c5b` |
| `--ink` / `--muted` / `--tert` | `#161823` / `#515766` / `#5f6778` | `#edf0f5` / `#b8bfcd` / `#a4adbf` |
| `--hover` / `--active` | `#f1f4f8` / `#e8edf4` | `#252932` / `#2e3440` |
| `--accent` / `--accent-dark` | `#3b5cf6` / `#2947d3` | `#98aaff` / `#adbdff` |
| `--accent-contrast` / `--switch-off` | `#fff` / `#686868` | `#161616` / `#717171` |
| `--green-bg` / `--green-fg` | `#e8f4ed` / `#176a3c` | `#19362a` / `#91d4ab` |
| `--amber-bg` / `--amber-fg` | `#fff3db` / `#785416` | `#3b2e19` / `#e9c480` |
| `--red-bg` / `--red-fg` | `#fbebec` / `#9b2a35` | `#392328` / `#ffa5af` |
| `--control-shadow` | `0 1px 1.5px rgb(0 0 0 / 10%), 0 0 0 .5px rgb(0 0 0 / 14%)` | `0 1px 1.5px #0006, 0 0 0 .5px #ffffff45` |
| `--control-primary-shadow` | `0 1px 2px #0003, 0 0 0 .5px #383838, inset 0 1px 2px #ffffff20` | `0 1px 2px #0005, 0 0 0 .5px #ffffff44` |
| `--card-shadow` | `0 1px 2px rgb(16 24 40 / 5%), 0 4px 12px rgb(16 24 40 / 4%)` | `inset 0 1px 0 rgb(255 255 255 / 4.5%), 0 2px 4px #0006, 0 8px 20px #0005` |
| `--radius-control` / `--radius-card` / `--radius-pill` | `12px` / `18px` / `999px` | Same |

## 2. Sidebar and Settings

The toolbar icon opens the native sidebar. History, new chat and settings are in the header. Selected pages appear above the input. The controls below it show model, reasoning effort and session mode. The footer links to the agent, directory and browser tasks.

Messages default to 14 px, adjustable from 13 to 18 px. Tables and code blocks scroll independently. Tool groups expand during execution and collapse when complete. Failed and pending approval steps stay visible.

Settings opens in a new tab with six sections. Navigation shifts from the left to the top on narrow screens. Browser automation includes task page reuse and idle cleanup preferences.

### Legacy panel

The following layout applies to the compatibility and regression fixture `panel.html`.

Both `html` and `body` lock `width` and `min-width` to **408 px** so browser popup hosts never collapse the layout on narrow initial viewports. All assets are local and compliant with MV3 and MV2 CSP.

| Element | Dimensions |
| --- | --- |
| Typography | Body `13 px / 1.45`, title `16.5 px` |
| Brand mark | `38 × 38 px`, radius `12 px` |
| Panel & cards | Outer padding `16px 18px 18px`, card gap `12 px`, card padding `14px 16px`, radius `18 px` |
| Setting rows | Min height `42 px`, gap `14 px` |
| Buttons & theme toggle | Height `36 px`, radius `999 px`; theme toggle `36 × 36 px` circle |
| ID bar & text inputs | ID bar height `36 px`, input min height `32 px`, radius `12 px` |
| Segmented controls | 2-way `120 px`, 3-way `180 px`, theme selector `240 px`, height `32 px`, pill radius `999 px` |
| Switches & color dots | Switch track `40 × 22 px`, color dot `18 × 18 px` |

### Configurable Settings (`storage.local`)

- **Primary view (4 settings)**:
  1. `autoGroup` (default `true`)
  2. `defaultNewTabFront` (default `false`)
  3. `overlay` (default `true` on Chromium/Firefox, `false` on Camoufox)
  4. `hideOverlayOnScreenshot` (default `true`)
- **Advanced drawer (4 browser settings + theme selector + Reset Defaults)**:
  5. `groupPrefix` (default `"AI"`, max 12 characters)
  6. `groupColor` (default `"auto"`, or cyan, blue, purple, orange, green, pink, yellow, red, grey)
  7. `pointerMotion` (default `"smooth"`, or `"snappy"` / `"off"`)
  8. `showPresenceBar` (default `true`)

## 3. Micro-Interactions & Overlay Styling

- **Spring switch**: `cubic-bezier(0.34, 1.45, 0.64, 1)` over `220 ms` with subtle horizontal stretch on press, backed by native `<input type="checkbox" role="switch">`.
- **Segmented indicator**: Slides with `cubic-bezier(0.22, 1, 0.36, 1)` over `200 ms`.
- **Expandable drawer**: Smooth `grid-template-rows: 0fr → 1fr` over `240 ms`.
- **In-page overlay (`overlay.js`)**: Uses Closed Shadow DOM, `CSSStyleSheet`, zero `innerHTML`, and Trusted Types compatibility. The frosted presence bar (`backdrop-filter: blur(14px)`) docks top or bottom and dodges automatically when the pointer approaches.

## 4. Synchronized Virtual Pointer & Easing

When a visible tab has overlay and pointer motion enabled, pointer actions wait for the virtual pointer to reach the target before dispatching the real browser event. On click arrival, the pointer plays a `140 ms` press rebound (`scale(0.86) → 1`) synchronized with the ripple ring. Background tabs, `pointerMotion: "off"`, and `prefers-reduced-motion: reduce` skip waiting immediately; pausing or aborting interrupts flight before dispatch.

In **Smooth** mode, movement duration scales with distance and target size between **280 ms and 520 ms**, sampled at 57 keyframes along a cubic Bezier arc driven by an asymmetric quintic minimum-jerk curve (zero velocity and zero acceleration at start and arrival, with an extended deceleration tail). The SVG trail reveals progressively along the pointer path and fades on arrival. **Snappy** mode uses the same trajectory at 55% duration.
