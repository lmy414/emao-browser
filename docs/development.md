<p align="right"><a href="en/development.md">English</a> · <strong>简体中文</strong></p>

# 开发、测试与发布

本页面向维护者和贡献者，说明仓库结构、构建流水线、全量回归测试、打包签名以及常见排查方法。

## 仓库结构

```text
emao-browser/
├── bin/
│   ├── emao-browser.mjs        # CLI 入口（status、browsers、serve、mcp、camoufox、call）
│   ├── mcp-server.mjs          # 标准 stdio MCP 服务端（@modelcontextprotocol/sdk + zod）
│   └── native-host.mjs         # Native Messaging 宿主（端点发现与系统剪贴板）
├── lib/
│   ├── broker.mjs              # 本机 HTTP / WebSocket Broker、串行队列与路由
│   ├── client.mjs              # Broker 发现、自动拉起与 HTTP 调用封装
│   ├── connection.mjs          # /ws/client 订阅客户端与重连管理
│   ├── files.mjs               # 本地文件校验、MIME 识别与防覆盖写入
│   ├── paths.mjs               # 状态目录与环境变量解析
│   └── spend-guard.mjs         # 花费操作检测与 60 秒单次 confirmId 管理
├── adapters/
│   ├── shared/                 # 三端共享源码（设置、弹窗 UI、标签分组、页面语义、虚拟指针覆层）
│   ├── chromium/extension/     # Chromium MV3 扩展源码与构建产物
│   ├── gecko/extension/        # Firefox 与 Camoufox 共享的 Gecko MV2 核心源码
│   └── camoufox/               # Camoufox Python 伴生服务（容器指纹、Marionette 原生输入）
├── scripts/
│   ├── build.mjs               # esbuild 打包共享模块并生成 firefox / camoufox 扩展目录
│   ├── install-native.ps1      # Windows Native Messaging 注册与本机运行时记录
│   └── package.mjs             # web-ext 校验与打包、npm pack 和 SHA-256 清单生成
├── tests/                      # 单元测试、启动测试与三端真实浏览器回归测试
└── docs/                       # 项目文档
```

`adapters/firefox/extension/` 和 `adapters/camoufox/extension/` 是 `npm run build` 的构建输出目录，已在 `.gitignore` 中忽略。修改 Gecko 扩展逻辑时请编辑 `adapters/gecko/extension/`，修改跨内核共享逻辑时请编辑 `adapters/shared/`。

## 构建与校验

```powershell
npm run build      # 编译共享脚本并生成三端扩展目录
npm run lint:ext   # 使用 web-ext 校验 Firefox 与 Camoufox 扩展清单和代码
```

`lint:ext` 要求 0 个错误。由于 `manifest.json` 声明 `strict_min_version: "128.0"` 而 `tabGroups` 权限从 Firefox 139 起提供，`web-ext` 会输出两条最低版本兼容提示（Notice），属于预期现象。

## 测试套件

运行全部单元测试与真实浏览器回归：

```powershell
npm test               # Broker、连接订阅、标签分组、设置、指针曲线与真实 stdio MCP 单测
npm run test:startup   # MCP 零预热启动、Broker 重启恢复与订阅释放测试
npm run test:chromium  # 真实 Chrome / Edge 扩展全量回归（含原生弹窗布局断言）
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

- `emao-browser-chromium-<版本>.zip`
- `emao-browser-firefox-<版本>.xpi`（未签名）
- `emao-browser-camoufox-<版本>.xpi`（未签名）
- `emaostudio-browser-<版本>.tgz`
- `sha256.json`（全部产物的字节数和 SHA-256 摘要）

打包脚本会自动校验 npm 包内容，确保不含 `.state/`、`.profiles/`、令牌或私密运行时文件。

### 为正式版 Firefox 签名

若要在正式版 Firefox 中持久安装扩展，需通过 Mozilla AMO（Add-ons Mozilla）完成自托管签名：

1. 在 [AMO API 凭据页面](https://addons.mozilla.org/developers/addon/api/key/) 创建 JWT issuer 和 secret，并首次接受 AMO 分发协议。
2. 将凭据写入当前终端环境变量 `WEB_EXT_API_KEY` 和 `WEB_EXT_API_SECRET`。
3. 发布新版本前先更新 `package.json` 的 `version`，然后运行：

```powershell
npm run amo:prepare   # 生成未签名 XPI 与 AMO 可复现源码归档
npm run sign:firefox  # 默认提交到 unlisted 通道并自动上传源码归档
```

如需提交到公开商店，使用 `npm run sign:firefox -- --channel=listed`。也可以将 `apiKey` 和 `apiSecret` 写入本地忽略目录 `.state/amo.json`。

审核通过后，`web-ext` 会将签名后的 XPI 下载到 `dist/signed/`。若审核要求附带可读源码，通过 `--upload-source-code <源码归档>` 一并提交。Firefox 与 Camoufox 共用扩展 ID `browser@emaostudio.dev`，同一版本号不能重复提交。

## 常见问题排查

**（1）扩展弹窗一直显示“未连接”**

- 确认已运行 `.\scripts\install-native.ps1`，且目标浏览器（Chrome / Edge / Firefox）已重新加载扩展。
- 检查浏览器与终端是否使用了相同的 `EMAO_BROWSER_STATE_DIR`。
- 在终端运行 `node bin/emao-browser.mjs serve` 查看 Broker 是否存在端口或权限报错。

**（2）Firefox 拒绝安装未签名 XPI**

- 正式版 Firefox 默认禁止未签名扩展。开发测试请使用 Firefox Developer Edition 或 Nightly，并在 `about:config` 将 `xpinstall.signatures.required` 设为 `false`，或按上文流程完成 AMO 签名。

**（3）Camoufox 启动提示未配置 Python 路径**

- 运行 `.\scripts\install-native.ps1 -Python "<path-to-venv>/Scripts/python.exe"`，或设置环境变量 `EMAO_BROWSER_PYTHON`。

**（4）操作返回 `STALE_REF` 或 `STALE_TARGET`**

- 页面发生导航、局部重渲染或元素含义变化时，旧引用会被主动拒绝。重新调用 `snapshot` 或 `find` 获取最新 `ref` 和 `revision` 后重试即可。
