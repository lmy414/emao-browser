<p align="right"><a href="en/usage.md">English</a> · <strong>简体中文</strong></p>

# Mori 使用手册

首次使用请先[安装扩展和本机服务](installation.md)。只想从外部客户端操作浏览器时，按 [MCP 连接器指南](mcp.md)复制配置，再看[标准操作流程](#标准操作流程)。

## 在侧栏和本地接续对话

已有安装请先[从旧版升级](installation.md#从旧版升级)。跨客户端接续、网页恢复和本地记录的说明见[会话与工作区](agent-sessions.md)。

### 选择 Agent

Mori 使用 ACP（Agent Client Protocol，智能体客户端协议）连接本机 Agent。先在原有工具中登录，再打开“设置 → Agent 管理”。Mori 会扫描系统路径中的常用命令，并列出你添加过的 Agent。安装新工具后，点击“重新扫描”。

打开需要的 Agent 旁边的开关。侧栏底部只列出已启用的 Agent。你可以在“Agent 管理”或“模型和默认值”中选择默认 Agent。两个页面的选择同步生效。新对话使用默认 Agent，已有对话保留原来的 Agent 和配置。

停用默认 Agent 后，Mori 会改用列表中第一个已启用的 Agent。全部停用后，浏览器会停止预连接。要开始新对话，请先启用一个 Agent。

如果本机已有 Codex、Claude Code 或 Pi，但缺少 ACP 适配器，点击“接入并启用”。你也可以在“Agent 市场”中搜索，或点击“浏览全部”翻页查看，每页显示 4 个结果。确认安装后，扩展会下载适配器并测试 ACP 连接。测试只验证协议握手。调用模型还需要登录相应账号。

你也可以在仓库根目录运行以下命令。

```powershell
node bin/emao-browser.mjs agents list
node bin/emao-browser.mjs agents registry codex
node bin/emao-browser.mjs agents install codex-acp
node bin/emao-browser.mjs agents add my-agent C:\Tools\my-agent.exe acp
node bin/emao-browser.mjs agents remove my-agent
```

`registry` 查询官方注册表。对于 npm 包，CLI 的 `install` 命令记录指定版本，首次启动时再下载。Windows 还支持带 SHA-256 校验值的 ZIP 和 EXE 安装包。其他分发格式可用 `add` 接入本机可执行文件。

添加本地 Agent 时，填写显示名称、命令、参数和环境变量。参数每行一个。环境变量按 `KEY=value` 填写，保存在本机 `~/.emaostudio/browser/agents.json` 中。点击“选择文件夹”可指定工作目录。

### 打开侧栏和切换模型

单击工具栏的 Mori 图标打开侧栏。点击底部的 Agent 名称，再点击“选择文件夹”，在 Windows 窗口中选择工作目录。取消选择会保留原目录。点击“恢复默认目录”可回到这个 Agent 的默认目录。

用 `@` 选中一个普通网页，发送“概括这个页面的主要内容”。文字会立即出现在对话里，消息下方会显示读取网页和连接 Agent 的进度。你可以继续输入下一条消息。如果连接失败，点击原消息下方的“重试”。

在输入框下方选择模型、思考等级和执行模式。第一次使用时，点击“连接并读取”获取 Agent 的选项。Mori 在发送第一条消息后才把会话列入历史。部分 Agent 会在连接时自行记录草稿。模型支持搜索和收藏。换模型后，思考等级可能恢复默认值，以 Agent 返回的选项为准。

同一 Agent 内切换模型会保留会话。点击底部的 Agent 名称切换来源或工作目录，会新建对话。需要带上旧对话时，勾选携带问答文本。发送前可以预览或移除。历史列表支持搜索、改名、置顶和归档。这些标记保存在本机 Mori 会话索引中。

### 恢复会话和网页

浏览器连接本机服务后，服务会启动默认 Agent 并完成握手。打开侧栏时，扩展尝试恢复上次使用的会话。点击左上角的“会话”，可按标题、网址、Agent 或工作目录搜索其他会话。

打开历史会话时，扩展会在同一窗口和浏览器身份下复用已打开的网页，补开缺少的网页。点击会话标题旁的页数，可以查看引用、定位原文或取消关联。关闭标签页会保留关联。要停止自动恢复某个网页，请点击“取消关联”。网页刷新后，原文、表单和滚动位置可能变化。

切换会话时，扩展会折叠自己管理的非活动标签组。多个会话可以共用同一个标签页。默认空闲 30 分钟后，扩展会尝试让符合条件的后台标签页休眠。可在“浏览器自动化”中调整时间或关闭休眠。

本机服务缓存可见的问答文本。扩展在浏览器本地保存关联网址、标题、最近的引用和定位信息。选择“从本地删除”会删除本地问答缓存和网页关联，保留 Agent 自己的会话记录。

### 分享页面和处理审批

打开侧栏并开启网页分享后，在网页正文中划选文字即可添加引用。可以在设置中关闭自动引用。点击“选元素”后，把光标移到组件上，单击选中。按住 Shift 可以连续选择，按 Esc 退出。点击引用可预览，点击旁边的叉号可移除。

点击发送时，扩展才把引用交给 Agent。组件引用包括可见文本、角色、位置和选择器。支持图片的 Agent 还会收到可用的局部截图。选区含表单控件时，扩展会跳过截图。每条消息最多可添加 12 个引用。

点击输入框上方的网页标题可以预览内容。发送消息时，侧栏重新读取所选页面的标题、网址和可见正文。每页最多读取 12,000 个字符。只分享选区时，正文仅包含选中的文字。点击输入框旁的加号可添加文本文件、图片或截图。图片需要 Agent 支持。Agent 可能按自己的配置将内容发给远程模型。

切换标签页会保留已选页面。输入 `@` 可增减页面。移除页面后，后续消息不会再附带该页的新内容。Agent 仍可按自身权限调用浏览器工具。侧栏会显示 Agent 提供的审批选项。关闭侧栏后任务继续运行，重新接续时可以处理待确认的请求。

回答支持 Markdown 表格、任务列表、引用和代码高亮。展开工具步骤可查看 Agent 返回的操作目标、参数和结果。在“工具与审批 · MCP”中选择默认展开方式。思考等级控制模型推理，思考摘要由 Agent 提供。

回答期间，可以在侧栏排队一条文字消息。关闭侧栏会清除尚未发出的文字。停止按钮取消本轮回答。“任务页”里的“接管任务”只暂停指定任务。右键单击扩展图标，选择暂停网页操作，会暂停当前浏览器的所有自动化操作。

### 连接本地客户端

把本地 ACP 客户端的启动命令设为 `node`，参数依次为仓库内 `bin/emao-browser.mjs` 的绝对路径、`acp` 和 Agent 标识，如 `opencode`。两端使用相同的工作目录，在客户端的会话列表中选择要接续的会话。

```powershell
node bin/emao-browser.mjs sessions
node bin/emao-browser.mjs sessions opencode
node bin/emao-browser.mjs acp opencode "<sessionId>"
```

`sessions` 列出已接入的对话。加上 Agent 标识后，还会查询当前目录的原生会话。只支持新建会话的客户端可在启动参数末尾指定已有的 Mori `sessionId`。代理通过标准输入输出通信。

通过代理加入同一会话时，两个入口共用一个 Agent 进程。原先由其他客户端独立启动的会话能否恢复，取决于 Agent 的能力和写入锁。只接入 MCP（Model Context Protocol，模型上下文协议）时，侧栏能显示浏览器任务，无法直接读取客户端的聊天记录。部分 Agent 忽略 ACP 传入的 MCP 服务，需要在 Agent 内单独配置浏览器工具。

## 批量操作与标签页

一次 `batch` 可以执行 1 至 20 步。用同一 `taskId` 串联多次调用。示例在同一个工作页里打开网页、等待标题并读取内容。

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

步骤沿用当前 `pageId` 和已知的 `revision`。发生错误、超时、目标失效或需要确认时，先查看 `completed`、`stopped` 和 `observation`。花费确认通过后，只重发待确认的点击，再提交剩余步骤。

每个任务最多使用 3 个工作页。收尾时调用 `task_end`，将交付页面放进 `keepPageIds`。默认情况下，未收尾的临时页空闲满 15 分钟后，服务会在下一次巡检时回收。执行中、等待确认和用户接管的任务会保留页面。用户原有页面、固定页和归属不明的页面不参与自动清理。

## 标准操作流程

通过 MCP 调用 `emao_browser` 时，建议按以下顺序执行：

1. **发现浏览器**：调用 `browsers` 获取在线浏览器和身份列表。存在多个实例时，在后续调用传入 `browserId`，或先调用 `bind` 绑定当前 MCP 会话的默认目标。
2. **定位页面**：调用 `list_pages` 获取目标标签页的精确 `pageId`。切走前台标签页后，原 `pageId` 仍然指向同一页面。
3. **观察页面**：调用 `snapshot` 或 `find` 获取控件 `ref` 和页面 `revision`。
4. **执行操作**：调用 `click`、`fill`、`select` 等动作时，带上 `pageId`、`ref` 和最近一次读取的 `revision`。
5. **核对结果**：读取动作回执与 `observation`。若遇到 `STALE_REF` 或 `STALE_TARGET`，先重新执行 `snapshot` 或 `find`，再用新引用重试。

示例请求：

```json
{
  "action": "fill",
  "browserId": "<browserId>",
  "pageId": "<pageId>",
  "revision": 1,
  "ref": "<ref>",
  "text": "待填写的内容"
}
```

## 动作总览

### 发现与会话管理

| 动作 | 说明 | 常用参数 |
| --- | --- | --- |
| `browsers` | 列出所有在线浏览器、身份、暂停状态和能力 | 无 |
| `bind` | 为当前 MCP 会话绑定默认 `browserId` | `browserId` |
| `unbind` | 清除当前 MCP 会话的默认绑定 | 无 |
| `batch` | 在同一浏览器内顺序执行多个步骤 | `taskId`、`steps` |
| `task_keep` | 保留指定页面 | `taskId`、`pageId` |
| `task_pause` | 接管或交还任务，交还后先用 `snapshot` 观察页面 | `taskId`、`paused` |
| `task_touch` | 等待用户登录时传 `waiting: true`，恢复后传 `false` | `taskId`、`waiting` |
| `task_end` | 结束任务并保留交付页面 | `taskId`、`keepPageIds` |
| `task_cleanup` | 清理当前任务的临时页 | `taskId` |
| `status` | 查看指定浏览器状态、`settings`、`features` 和 `capabilities` | `browserId` |

### 页面管理

| 动作 | 说明 | 常用参数 |
| --- | --- | --- |
| `list_pages`（别名 `tabs`） | 列出目标浏览器或身份下的全部标签页 | `browserId` |
| `open` | 默认复用任务工作页，传 `newTab: true` 可申请新页 | `url`、`taskId`、`newTab` |
| `new_page` | 新建工作页，达到上限后优先复用临时页 | `url`、`front`、`autoGroup`、`taskId` |
| `open_browser` | 聚焦或唤醒浏览器窗口（Firefox / Camoufox） | `browserId` |
| `navigate` | 在指定页面跳转地址 | `pageId`、`url` |
| `focus` | 将指定标签页切到前台并聚焦窗口 | `pageId` |
| `reload` | 刷新指定页面 | `pageId` |
| `close_page` | 关闭指定页面（关闭扩展管理的标签页前会自动移出分组） | `pageId` |

### 页面观察与检索

| 动作 | 说明 | 常用参数 |
| --- | --- | --- |
| `snapshot` | 提取页面结构、控件列表和正文摘要，返回 `revision` 与元素 `ref` | `pageId`、`compact`、`includeHidden`、`offset`、`limit`、`maxText`、`frameId`、`frameRef`、`frame` |
| `find` | 按名称、占位提示、上下文、标签类型或可见文本搜索页面元素 | `pageId`、`query`、`compact`、`includeHidden`、`frameId`、`frameRef`、`frame` |
| `screenshot` | 截取当前视口或整页，保存为本地文件并向 MCP 返回标准 `image` 内容 | `pageId`、`fullPage`、`saveAs` / `saveTo`、`showOverlay` |
| `wait` | 等待文本或元素出现、消失，或等待指定毫秒数 | `pageId`、`text`、`selector`、`ref`、`gone`、`timeout` |

### 交互与输入

| 动作 | 说明 | 常用参数 |
| --- | --- | --- |
| `click` | 点击控件或坐标（支持双击、花费门禁确认） | `pageId`、`ref` / `selector` / `role`+`name` / `x`+`y`、`revision`、`double`、`button`、`spend`、`costSummary`、`confirmId` |
| `fill` | 清空并填入文本，适配普通输入框和富文本编辑器 | `pageId`、`ref` / `selector`、`text`、`revision` |
| `type` | 逐字符键入文本 | `pageId`、`ref` / `selector`、`text`、`revision` |
| `insert_text` | 一次性插入整段文本，不改写系统剪贴板 | `pageId`、`ref` / `selector`、`text`、`revision` |
| `clear` | 清空输入框或编辑器内容 | `pageId`、`ref` / `selector`、`revision` |
| `select` | 选择下拉框选项 | `pageId`、`ref` / `selector`、`text`、`revision` |
| `check` | 勾选或取消勾选复选框、单选框 | `pageId`、`ref` / `selector`、`checked`、`revision` |
| `hover` | 将指针移动到目标控件上方 | `pageId`、`ref` / `selector`、`revision` |
| `press` | 发送按键或组合键，如 `Enter`、`Escape`、`Control+A` | `pageId`、`key`、`ref` / `selector` |
| `scroll` | 滚动页面或目标区域 | `pageId`、`x`、`y`、`ref` / `selector` |
| `wheel` | 派发滚轮位移（Chromium） | `pageId`、`x`、`y`、`dx`、`dy`、`ctrl` |
| `drag` | 从起点拖动到终点（Chromium） | `pageId`、`x`、`y`、`x2`、`y2` |

### 剪贴板、文件与脚本

| 动作 | 说明 | 常用参数 |
| --- | --- | --- |
| `clipboard_read` | 读取系统纯文本剪贴板 | `pageId` |
| `clipboard_write` | 写入系统纯文本剪贴板 | `pageId`、`text` |
| `upload` | 向文件输入框上传本地文件（`files` 为本地绝对路径数组） | `pageId`、`ref` / `selector`、`files`、`mode`（`input` / `cdp` / `drop`） |
| `download` | 点击下载控件并将结果复制到目标路径（Chromium） | `pageId`、`ref` / `selector`、`saveAs` / `saveTo` |
| `download_url` | 使用浏览器登录态下载指定地址（Chromium） | `pageId`、`src`、`filename`、`saveAs` / `saveTo` |
| `evaluate`（别名 `eval`） | 执行 JavaScript 表达式或函数 | `pageId`、`script`、`world`（`isolated` / `main`）、`frameId`、`frameRef`、`frame` |
| `handle_dialog` | 响应浏览器原生弹窗（Chromium） | `pageId`、`accept`、`text` |

## 语义快照与框架路由

### 快照字段与分页

`snapshot` 返回的 `controls` 包含 `ref`、`role`、`name`、`description`、`context`（如所属表格行或表单）、`states` 和可用 `actions`。名称和描述由 `dom-accessibility-api` 计算，密码框内容会自动脱敏。

默认情况下，单次快照返回前 150 个控件和最多 8,000 字符正文，`limit` 上限为 500，`maxText` 上限为 30,000。设 `compact: true` 可省略冗余字段并默认省略正文，适合长页面节省上下文长度。

### 精确框架定位

- 同源 iframe 或 `srcdoc` 框架：先从快照获取 iframe 的 `ref`，在后续操作传入 `frameRef`，再用 `ref` 或 `selector` 指定框架内的目标元素。
- 跨域 iframe：从快照的 `frames` 列表中取精确 `frameId` 传入操作，避免按 URL 猜测框架。

### 写入校验

`fill`、`type` 和 `insert_text` 返回 `writeVerification`，报告预期与实际写入字符数、是否匹配以及目标节点是否被框架重渲染替换。本地校验通过不代表页面已自动保存，业务状态需要通过页面提示或再次 `snapshot` 确认。

## 标签分组与可视化覆层

### 浏览器自动化设置

打开设置页的“浏览器自动化”。扩展将下列选项保存在 `storage.local` 中。

| 设置项 | 说明 | 默认值 |
| --- | --- | --- |
| 自动标签分组 | 新建页和首次操作的未分组页自动归入会话分组 | 开启 |
| 优先复用任务页 | 关闭后优先新开工作页，仍受每任务 3 页上限约束 | 开启 |
| 临时页回收时间 | 可选择空闲 5、15、30 或 60 分钟 | 15 分钟 |
| 非活动会话的网页休眠时间 | 切换会话后，尝试让符合条件的后台网页休眠，保留标签页。可选 15 分钟、30 分钟、1 小时或不自动休眠 | 30 分钟 |
| 新标签页默认打开方式 | 新建标签页默认在后台还是前台打开 | 后台 |
| 虚拟鼠标与操作轨迹 | 在前台页面绘制光标、弧线尾迹和操作高亮 | Chromium / Firefox 开启；Camoufox 关闭 |
| 截图时自动隐藏覆层 | 截图前临时隐藏覆层，保证截图画面干净 | 开启 |
| 分组名称前缀 | AI 分组标题前缀，自动拼接客户端简称 | `AI` |
| 分组配色 | 自动轮换或指定固定颜色 | 自动轮换 |
| 指针动效风格 | 流畅（280～520 ms）、敏捷（0.55x）或无动画 | 流畅 |
| 页面操作状态条与急停按钮 | 显示悬浮状态条与“暂停”按钮，靠近指针时自动避让 | 开启 |

### 单次调用覆盖

单次工具调用可以通过参数覆盖面板默认设置：

- `front: true | false`：覆盖本次 `new_page` / `open` 的前后台位置。
- `autoGroup: true | false`：覆盖本次是否自动加入分组。
- `overlay: true | false`：覆盖本次是否显示虚拟指针与覆层。
- `showOverlay: true | false`：覆盖本次 `screenshot` 是否保留覆层。

### 同步指针与急停

前台标签页开启覆层与动效时，点击、输入和悬停会先等待虚拟指针沿加减速弧线抵达目标，再同步派发真实事件。后台标签页或开启系统减弱动态效果时会立即执行，不等待动画。

在状态条或设置页暂停网页操作后，扩展会取消尚未派发的请求、中断指针移动并拒绝后续网页动作。你可以在设置页或图标右键菜单中恢复操作。

## 花费操作确认

调用 `click` 时，Broker 会先在目标浏览器的动作队列内检查控件名称。以下两种情况会触发确认拦截：

1. 目标控件的可访问名称命中花费关键词（如“生成”“提交”“购买”“充值”“支付”“generate”“submit”等）。
2. 调用方显式传入 `spend: true`（已知涉及花费的坐标点击必须传入 `spend: true` 并填写 `costSummary`）。

触发后，工具拦截本次点击，返回：

```json
{
  "confirmationRequired": true,
  "confirmId": "c_...",
  "expiresInSeconds": 60,
  "targetName": "立即生成",
  "pageUrl": "https://example.org/app",
  "costSummary": "预计消耗 10 积分"
}
```

向用户展示目标、页面和预计花费并取得明确同意后，在 60 秒内用**完全相同的目标参数**并附上 `confirmId` 再次调用 `click` 即可放行。每个 `confirmId` 只可用一次，过期返回 `CONFIRM_EXPIRED`，参数或目标变化返回 `INVALID_CONFIRM_ID`。

## 跨内核能力差异

| 能力 | Chromium（Chrome / Edge） | Firefox | Camoufox |
| --- | --- | --- | --- |
| 原生标签分组 | 支持 | Firefox 139+ 支持 | 内核支持时可用 |
| 多容器身份隔离 | 单 Profile 默认身份 | 自动发现默认身份与容器 | 多容器身份与独立固定指纹 |
| 输入方式 | CDP 可信输入 | DOM 事件派发 | Marionette 原生输入 |
| 文件上传模式 | `input`、`cdp`、`drop` | `input`（上限 16 MiB） | `input`（上限 16 MiB） |
| 坐标滚轮与拖动 | `wheel`、`drag` | 使用 `scroll` | 使用 `scroll` |
| 原生浏览器弹窗 | `handle_dialog` | 需手动处理 | 需手动处理 |
| 主世界脚本（`world: "main"`） | CDP 主世界 | `scripting.executeScript`（受严格 CSP 限制时返回 `MAIN_EVALUATION_CSP_BLOCKED`） | Marionette 主世界（不受页面 CSP 限制） |

随时可通过 `status` 动作查看当前在线实例的精确 `capabilities` 与 `features`。

## CLI 使用示例

```powershell
# 查看本机 Broker 和在线浏览器
node bin/emao-browser.mjs status

# 查看在线浏览器与身份列表
node bin/emao-browser.mjs browsers

# 直接向 Broker 发送 JSON 动作
node bin/emao-browser.mjs call '{"action":"list_pages","browserId":"<browserId>"}'

# 暂停或恢复某个浏览器的网页操作
node bin/emao-browser.mjs call '{"action":"setPaused","browserId":"<browserId>","paused":true}'

# 使用自定义状态目录启动独立 Broker
node bin/emao-browser.mjs serve --state-dir "<custom-state-dir>"
```
