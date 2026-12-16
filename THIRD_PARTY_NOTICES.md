# Mori Third-Party Notices

## Runtime Dependencies

### [Tone UI](https://github.com/realchendahuang/tonenote) 1.2.0

Copyright (c) 2026 ToneNote Contributors. Distributed under the [MIT license](https://github.com/realchendahuang/tonenote/blob/652f27266f34cb5855da3d5f0301caec8214b20f/LICENSE). Each extension contains `vendor/tone-LICENSE.txt`.

Mori imports the official web distribution from [tone.css](https://tonenote.chendahuang.com/packs/tone/tone.css), [tone-vanilla.js](https://tonenote.chendahuang.com/packs/tone/tone-vanilla.js) and [tone-sdk.js](https://tonenote.chendahuang.com/packs/tone/tone-sdk.js). All three files identify themselves as 1.2.0. The repository pins these files under `adapters/shared/tone/` with SHA-256 checksums. The extension loads only local code.

The sidebar, settings and legacy panel use Tone component styles, motion, notifications, focus management and keyboard behaviors. Mori implements the conversation, agent controls and workspace logic. The picker and automation overlay use a subset of the theme tokens in closed shadow roots.

### Other runtime libraries

- `@agentclientprotocol/sdk`: Agent Client Protocol client and proxy (Apache-2.0).
- `@modelcontextprotocol/sdk`: Official Model Context Protocol server and stdio transport (MIT).
- `zod`: Schema definition and input validation for MCP tools (MIT).
- `ws`: Local WebSocket server and client for the broker (MIT).
- `marked` (MIT) and `highlight.js` (BSD-3-Clause): Markdown parsing and code highlighting in the sidebar. The extensions include both licenses in `vendor/`.
- `dom-accessibility-api`: Accessible name and description computation (MIT). Built browser extensions bundle its output together with its original license file.
- `@medv/finder` (MIT) generates unique CSS selectors for the web element picker. Its license is in `vendor/finder-LICENSE.txt`.
- `extract-zip` (BSD-2-Clause) extracts verified Windows ACP distributions on the local host.

## Build & Test Dependencies

- `esbuild`, `web-ext`, `playwright-core`, `react`, `react-dom`, and `draft-js` are used only during local builds, linting, or regression tests and are not shipped inside browser extension packages.

## External Local Runtimes

- Chrome, Edge, Firefox, Camoufox, Python, and `marionette-driver` are installed locally by the user. The [Camoufox Python requirements](adapters/camoufox/requirements.txt) target engine version 156.
- ACP agents and adapters installed from the registry or supplied as local commands are separate downloads. Their respective licenses and service terms apply. See the [agent setup guide](docs/en/usage.md#shared-agent-conversations).

Refer to each package's bundled license file for full terms.
