# 第三方组件说明

## 运行时依赖

- `@modelcontextprotocol/sdk`：标准 MCP 服务端与 stdio 传输实现（MIT）。
- `zod`：MCP 工具入参模式定义与校验（MIT）。
- `ws`：本机 Broker WebSocket 服务端与客户端（MIT）。
- `dom-accessibility-api`：页面控件可访问名称与描述计算（MIT）。构建后的浏览器扩展包随附该库构建产物及原始许可证文件。

## 构建与测试依赖

- `esbuild`、`web-ext`、`playwright-core`、`react`、`react-dom` 和 `draft-js` 仅用于本地构建、校验或回归测试，不打包进浏览器扩展运行产物。

## 本机外部运行时

- Chrome、Edge、Firefox、Camoufox、Python 和 `marionette-driver` 由用户在本机自行安装，不随本仓库分发。Camoufox 容器与指纹适配当前验证版本为内核 156，升级内核后需重新验证内部接口。

各第三方组件的具体许可条款以其随附许可证为准。
