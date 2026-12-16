# Mori Third-Party Notices

## Runtime Dependencies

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
