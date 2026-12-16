# Mori for Camoufox

Mori connects the sidebar and external MCP clients to Camoufox 156. Each container registers a separate `browserId`. After [installing the host, Python packages and engine](../../docs/en/installation.md#camoufox), run these commands from the repository root in separate terminals. Keep the workspace open while checking the browser list.

```powershell
node bin/emao-browser.mjs camoufox workspace https://example.org
```

```powershell
node bin/emao-browser.mjs browsers
```

Use the selected entry’s `id` for `browserId` in [MCP calls](../../docs/en/mcp.md). `workspace_browser.py` launches the profile and companion service, `container-bootstrap.js` initializes container fingerprints, and `native_actions.py` dispatches Marionette input. Edit `../gecko/extension` and `../shared` for extension changes. Run `npm run build` to regenerate `extension/`.

## 中文说明

按[安装指南](../../docs/installation.md#camoufox)配置本机服务、Python 环境和 Camoufox 156。在仓库根目录运行第一条命令，保持工作区窗口打开。在另一个终端运行第二条命令，查看在线身份。调用 [MCP 工具](../../docs/mcp.md)时，把目标身份的 `id` 作为 `browserId`。

默认浏览器配置保存在 `adapters/camoufox/.profiles/`，伴生服务在 `adapters/camoufox/.state/` 保存身份数据。修改扩展请编辑 `../gecko/extension` 和 `../shared`，再运行 `npm run build`。测试方法见[开发指南](../../docs/development.md#测试套件)。
