<p align="right"><a href="en/usage.md">English</a> · <strong>简体中文</strong></p>

# 使用手册

本页介绍 `emao_browser` MCP 工具和 `emao-browser` CLI 的推荐用法、动作参数、语义快照机制、标签分组、可视化覆层及花费确认规则。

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
| `bind` | 为当前 MCP 进程绑定默认 `browserId` | `browserId` |
| `unbind` | 清除当前 MCP 进程的默认绑定 | 无 |
| `status` | 查看指定浏览器状态、`settings`、`features` 和 `capabilities` | `browserId` |

### 页面管理

| 动作 | 说明 | 常用参数 |
| --- | --- | --- |
| `list_pages`（别名 `tabs`） | 列出目标浏览器或身份下的全部标签页 | `browserId` |
| `new_page`（别名 `open`） | 新建标签页并访问地址（`open` 传 `newTab: false` 可在当前页跳转） | `url`、`front`、`autoGroup` |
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

### 扩展面板默认设置

点击浏览器工具栏的 **E.** 图标打开面板，可实时调整以下 8 项设置（即时写入 `storage.local`）：

| 设置项 | 说明 | 默认值 |
| --- | --- | --- |
| 自动标签分组 | 新建页和首次操作的未分组页自动归入会话分组 | 开启 |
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

点击状态条上的“暂停”按钮，或在扩展面板暂停操作，会取消当前未派发的请求、中断指针飞行并拒绝后续网页动作，直到你在扩展面板手动恢复。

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
