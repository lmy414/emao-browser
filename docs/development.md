<p align="right"><a href="en/development.md">English</a> · <strong>简体中文</strong></p>

# Mori 开发、测试与发布

首次开发请按[安装指南](installation.md)准备 Windows、Node.js 22.19.0 或更新版本及浏览器。命令默认在仓库根目录运行。侧栏通过 ACP 连接本机 Agent，外部客户端通过独立 MCP 服务调用浏览器。两条路径共用[本机 Broker](protocol.md)。

## 仓库结构

```text
mori/
├── bin/
│   ├── emao-browser.mjs        # mori 命令行入口，含 agents、sessions、acp、mcp 和 restart
│   ├── mcp-server.mjs          # 标准 stdio MCP 服务端（@modelcontextprotocol/sdk + zod）
│   └── native-host.mjs         # 端点发现、Agent 管理、MCP 启动配置与剪贴板
├── lib/
│   ├── broker.mjs              # 本机 HTTP / WebSocket Broker、串行队列与路由
│   ├── acp-agent.mjs           # 通过 ACP SDK 连接本机 Agent
│   ├── acp-proxy.mjs           # 为本地客户端提供 stdio ACP 代理
│   ├── agent-channel.mjs       # 侧栏与代理共用的会话通道
│   ├── agent-sessions.mjs      # 会话索引、问答缓存、消息队列与审批
│   ├── agent-warmup.mjs        # 默认 Agent 预连接与重试
│   ├── agent-registry.mjs      # 本地发现、注册表查询与安装
│   ├── manage-agents.mjs       # 设置页本机管理请求和 mcpConfig
│   ├── batch.mjs               # 批量动作与停止条件
│   ├── client.mjs              # Broker 发现、自动拉起与 HTTP 调用封装
│   ├── connection.mjs          # /ws/client 订阅客户端与重连管理
│   ├── files.mjs               # 本地文件校验、MIME 识别与防覆盖写入
│   ├── paths.mjs               # 状态目录与环境变量解析
│   └── spend-guard.mjs         # 花费操作检测与 60 秒单次 confirmId 管理
├── adapters/
│   ├── shared/                 # 侧栏、设置、元素选择、工作区、任务页与操作覆层
│   ├── chromium/extension/     # Chromium MV3 扩展源码与构建产物
│   ├── gecko/extension/        # Firefox 与 Camoufox 共享的 Gecko MV2 核心源码
│   └── camoufox/               # Camoufox Python 伴生服务（容器指纹、Marionette 原生输入）
├── scripts/
│   ├── build.mjs               # esbuild 打包共享模块并生成 firefox / camoufox 扩展目录
│   ├── install-native.ps1      # Windows Native Messaging 注册与本机运行时记录
│   ├── sign-firefox.mjs        # AMO 源码归档、审核说明与签名提交
│   └── package.mjs             # web-ext 校验与打包、npm pack 和 SHA-256 清单生成
├── tests/                      # 单元测试、启动测试与三端真实浏览器回归测试
└── docs/                       # 项目文档
```

`adapters/firefox/extension/` 和 `adapters/camoufox/extension/` 是 `npm run build` 的构建输出目录，已在 `.gitignore` 中忽略。修改 Gecko 扩展逻辑时请编辑 `adapters/gecko/extension/`，修改跨内核共享逻辑时请编辑 `adapters/shared/`。

## 构建与校验

扩展使用 [Tone UI](https://github.com/realchendahuang/tonenote) 1.2.0 的官方 Web 发行文件。`adapters/shared/tone-ui.js` 导入 Vanilla 和 Headless SDK。`mori.css` 将扩展的主题变量映射到 Tone。上游文件和 MIT 许可证在 `adapters/shared/tone/`，来源见[第三方组件说明](../THIRD_PARTY_NOTICES.md)。

构建时，脚本会核对 `sha256.json`，打包本地脚本，并为网页选择器和覆层提取颜色、阴影和动效参数。升级 Tone 时，请核对发行文件的版本、许可证和差异，再更新摘要。扩展运行时从本地加载这些资源。

```powershell
npm ci             # 首次安装或锁文件更新后运行
npm run build      # 编译共享脚本并生成三端扩展目录
npm run lint:ext   # 使用 web-ext 校验 Firefox 与 Camoufox 扩展清单和代码
```

修改 `sidebar-picker.js` 或 `picker.js` 后请重新构建并加载扩展。`sidebar-workspace.js` 负责保存和恢复网页，`workspace-tabs.js` 管理分组和休眠，`task-tabs.js` 管理临时页回收。更改本机服务后，等任务结束再运行 `node bin/emao-browser.mjs restart`，然后重新连接客户端。

`lint:ext` 要求两个 Gecko 目标均为 0 个错误。0.4.0 的检查还会提示 `tabGroups` 的最低版本，并报告 `data_collection_permissions` 兼容性和动态 `innerHTML` 赋值警告。排查时请核对警告对应的源文件和调用位置。

## 测试套件

运行全部单元测试与真实浏览器回归：

```powershell
npm test               # ACP 代理与会话、注册表、MCP、批量动作、任务页和工作区
npm run test:startup   # MCP 零预热启动、Broker 重启恢复与订阅释放测试
npm run test:opencode  # 需要 PATH 中的 OpenCode，使用本地模拟模型测试 ACP 会话
npm run test:chromium  # Chrome 或 Edge 的侧栏、引用、设置页、工作区和网页操作
npm run test:firefox   # 真实 Firefox 多容器、分组、覆层与剪贴板回归
npm run test:camoufox  # 真实 Camoufox 多身份指纹、Draft.js / React 富文本与持久化回归
```

所有真实浏览器测试都会创建隔离的临时状态目录、独立 Profile 和本地测试服务，不会修改你的日常浏览器会话。

测试可选环境变量：

- `EMAO_BROWSER_CHROME`：指定 Chromium 回归使用的 Chrome 或 Edge 路径（未设置时自动探测常见系统安装目录）。
- `EMAO_BROWSER_FIREFOX`：指定 Firefox 回归使用的 `firefox.exe` 路径（未设置时依次读取 `.state/runtime.json` 和常见系统安装目录）。
- `EMAO_BROWSER_HEADED=1`：以可见窗口运行 `test:firefox`，方便现场观察动画和分组。
- `EMAO_BROWSER_PYTHON`：指定 `test:camoufox` 使用的 Python 虚拟环境路径（未设置时读取 `.state/runtime.json`）。

## 打包发布产物

```powershell
npm run package
```

`scripts/package.mjs` 会依次执行构建、`web-ext lint`、打包扩展与 `npm pack`，并在 `dist/` 生成：

- `mori-chromium-<版本>.zip`
- `mori-firefox-<版本>.xpi`（未签名）
- `mori-camoufox-<版本>.xpi`（未签名）
- `mori-host-<版本>.tgz`
- `sha256.json`（全部产物的字节数和 SHA-256 摘要）

打包脚本检查三个扩展清单是否齐全，并拒绝含 `.state/`、`.profiles/`、`native-runtime.json` 或 `node_modules/` 的 npm 包。本机服务包内含中英文 README 和 `docs/`。发布前可用 `tar -tf dist/mori-host-0.4.0.tgz` 核对文件列表。

### 为正式版 Firefox 签名

若要在正式版 Firefox 中持久安装扩展，需通过 Mozilla AMO（Add-ons Mozilla）完成自托管签名：

1. 在 [AMO API 凭据页面](https://addons.mozilla.org/developers/addon/api/key/) 创建 JWT issuer 和 secret，并首次接受 AMO 分发协议。
2. 将凭据写入当前终端环境变量 `WEB_EXT_API_KEY` 和 `WEB_EXT_API_SECRET`。
3. 发布新版本前同步更新 `package.json`、锁文件和 Chromium、Gecko 源清单的版本。先运行 `amo:prepare` 核对本地文件。准备提交审核时再运行 `sign:firefox`。

```powershell
npm run amo:prepare   # 生成未签名 XPI 与 AMO 可复现源码归档
npm run sign:firefox  # 默认提交到 unlisted 通道并自动上传源码归档
```

如需提交到公开商店，使用 `npm run sign:firefox -- --channel=listed`。也可以将 `apiKey` 和 `apiSecret` 写入本地忽略目录 `.state/amo.json`。

`amo:prepare` 将构建说明 `AMO_BUILD.md` 写入 `dist/mori-firefox-source-<版本>.zip`。`sign:firefox` 默认上传这份源码。审核通过后，`web-ext` 会将签名后的 XPI 下载到 `dist/signed/`。Firefox 与 Camoufox 共用扩展 ID `browser@emaostudio.dev`，同一版本号不能重复提交。

## 常见问题排查

**（1）“连接与诊断”一直显示“未连接”**

- 确认已运行 `.\scripts\install-native.ps1`，且目标浏览器（Chrome / Edge / Firefox）已重新加载扩展。
- 检查浏览器与终端是否使用了相同的 `EMAO_BROWSER_STATE_DIR`。
- 在终端运行 `node bin/emao-browser.mjs serve` 查看 Broker 是否存在端口或权限报错。

**（2）Firefox 拒绝安装未签名 XPI**

- 正式版 Firefox 默认禁止未签名扩展。开发测试请使用 Firefox Developer Edition 或 Nightly，并在 `about:config` 将 `xpinstall.signatures.required` 设为 `false`，或按上文流程完成 AMO 签名。

**（3）Camoufox 启动提示未配置 Python 路径**

- 运行 `.\scripts\install-native.ps1 -Python "<path-to-venv>/Scripts/python.exe"`，或设置环境变量 `EMAO_BROWSER_PYTHON`。

**（4）操作返回 `STALE_REF` 或 `STALE_TARGET`**

- 页面发生导航、局部重渲染或元素含义变化时，旧引用会被主动拒绝。重新调用 `snapshot` 或 `find` 获取最新 `ref` 和 `revision` 后重试即可。
