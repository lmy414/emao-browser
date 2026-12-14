# Third-Party Notices

## Runtime Dependencies

- `@agentclientprotocol/sdk`: Agent Client Protocol client and proxy (Apache-2.0).
- `@modelcontextprotocol/sdk`: Official Model Context Protocol server and stdio transport (MIT).
- `zod`: Schema definition and input validation for MCP tools (MIT).
- `ws`: Local WebSocket server and client for the broker (MIT).
- `marked` (MIT) and `highlight.js` (BSD-3-Clause): Markdown parsing and code highlighting in the sidebar. The extensions include both licenses in `vendor/`.
- `dom-accessibility-api`: Accessible name and description computation (MIT). Built browser extensions bundle its output together with its original license file.

## Build & Test Dependencies

- `esbuild`, `web-ext`, `playwright-core`, `react`, `react-dom`, and `draft-js` are used only during local builds, linting, or regression tests and are not shipped inside browser extension packages.

## External Local Runtimes

- Chrome, Edge, Firefox, Camoufox, Python, and `marionette-driver` are installed locally by the user and are not redistributed with this repository. Camoufox container and fingerprint integration currently targets engine version 156.

Refer to each package's bundled license file for full terms.
