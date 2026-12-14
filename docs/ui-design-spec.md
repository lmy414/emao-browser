<p align="right"><a href="en/ui-design-spec.md">English</a> · <strong>简体中文</strong></p>

# Emao Browser 扩展 UI 与覆层视觉设计规范

Emao Browser 的弹出面板、页面内虚拟指针和悬浮状态条沿用 Emao Studio 官网的钴蓝强调色和细线图标。Chromium、Firefox 和 Camoufox 共用弹窗样式与控件。[Emao Studio](https://emaostudio.top/)

## 1. 主题与视觉变量

亮色画布由浅冷灰渐变到冷灰。白色卡片用细边和双层投影抬离画布，输入框和分段槽使用浅灰底。暗色画布使用碳黑，卡片用深灰边框与顶部内高光勾出轮廓。

侧栏、设置页和弹出面板默认选择“跟随浏览器”。浏览器通过 `prefers-color-scheme` 通知扩展切换明暗。侧栏顶部的原生标题栏由浏览器绘制，始终使用浏览器主题。

在“设置 → 对话与外观 → 界面主题”中，你可以固定使用浅色或深色，也可以恢复“跟随浏览器”。右上角的日月按钮会切换到固定的浅色或深色。扩展将选择保存在 `storage.local` 中。

| Token | 亮色主题 | 暗色主题（`data-theme="dark"`） |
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
| `--radius-control` / `--radius-card` / `--radius-pill` | `12px` / `18px` / `999px` | 同左 |
| `--font-body` / `--font-mono` | `Inter, "Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif` / `"JetBrains Mono", "Cascadia Mono", Consolas, monospace` | 同左 |

## 2. 会话侧栏和设置页

单击图标打开原生侧栏。标题栏提供历史会话、新对话和设置入口。输入框上方显示已选网页，点击标题可预览。下方分别显示模型、思考等级和执行模式。底部可以更换 Agent、工作目录或查看任务页。

会话正文默认使用 14 px 字号，可调整为 13～18 px。表格和代码块在各自区域内横向滚动。工具步骤默认在执行时展开，完成后收起。失败或待审批的步骤保持可见。

设置页独立打开。宽屏使用左侧导航，窄屏将导航移到顶部。浏览器自动化设置包括标签分组、前后台位置、任务页复用、回收时间和操作覆层。

### 兼容面板

下面的布局用于保留的 `panel.html`，供旧入口和回归测试使用。

`html` 和 `body` 的宽度及最小宽度均为 **408 px**。扩展宿主据此为弹窗定宽。操作系统可能额外预留纵向滚动条空间。标准工具栏弹窗的外缘由浏览器绘制。面板使用本地资源，符合 MV3 和 MV2 内容安全策略。

| 元素 | 尺寸 |
| --- | --- |
| 正文与标题 | 正文 13 px、行高 1.45，主标题 16.5 px |
| 品牌图标 | 38 × 38 px，圆角 12 px |
| 面板与卡片 | 面板内边距 `16px 18px 18px`，卡片间距 12 px，卡片内边距 `14px 16px`。卡片、抽屉标题栏和确认对话框圆角 18 px |
| 设置行 | 最小高度 42 px，文字与控件间距 14 px |
| 主次按钮与主题按钮 | 高度 36 px，圆角 999 px。主题按钮宽 36 px |
| ID 栏与输入框 | ID 栏高 36 px，输入框最小高度 32 px，圆角均为 12 px |
| 分段控制器 | 两项宽 120 px，三项宽 180 px，主题选择器宽 240 px。槽高 32 px，外槽与滑块圆角均为 999 px |
| 自动轮换选项 | 最小高度 30 px，圆角 999 px |
| 开关与配色圆点 | 开关轨道 40 × 22 px，圆点 18 × 18 px |

1. **顶部品牌栏（Header）**：
   - Emao Studio 几何标志 + `Emao Browser` + 当前内核角标（`Chrome` / `Edge` / `Firefox` / `Camoufox`）；
   - 右侧：明/暗主题切换按钮（日/月图标旋转切换）+ 语义化状态胶囊（带脉动呼吸光点：`已连接` / `已暂停` / `未连接`）。
2. **连接与控制卡（Connection Card）**：
   - 等宽字体展示 `browserId` + 一键复制按钮（对勾微反馈）；Firefox / Camoufox 展示当前已连接的身份/容器数量概览；有 `lastError` 时以柔和红底条展示；
   - 主按钮「暂停 / 恢复网页操作」+ 次按钮「重新连接」（点击图标顺时针旋转反馈）。
3. **默认设置区（全部实时写入 `storage.local`，单次调用参数仍可覆盖）**：
   - **主面板直接可见（4 项）**：
     1. `autoGroup`（默认 `true`）：自动标签分组（弹簧 Switch）
     2. `defaultNewTabFront`（默认 `false`）：新标签页默认打开方式（分段滑块：`后台` / `前台`）
     3. `overlay`（默认 Chromium & Firefox `true`，Camoufox `false`）：虚拟鼠标与操作轨迹（弹簧 Switch）
     4. `hideOverlayOnScreenshot`（默认 `true`）：截图时自动隐藏覆层（弹簧 Switch）
   - **高级外观与分组抽屉**。界面主题提供“跟随浏览器”“浅色”和“深色”。以下 4 项浏览器设置可通过“恢复默认设置”与主面板设置一起还原。
     5. `groupPrefix`（默认 `"AI"`）：AI 分组名称前缀输入框（自动拼接客户端名，最大 12 字符）
      6. `groupColor`（默认 `"auto"`）：分组配色（自动轮换，或选择青、蓝、紫、橙、绿、粉、黄、红和灰）
     7. `pointerMotion`（默认 `"smooth"`）：指针动效风格（分段滑块：`流畅` 1.0x / `敏捷` 0.55x / `无动画` 0x）
      8. `showPresenceBar`（默认 `true`）：页面操作状态条与急停按钮（弹簧 Switch）
     9. 「恢复默认设置」按钮（一键还原当前内核推荐默认值，带轻量反馈提示）。

## 3. 动效曲线、微交互与覆层同步升级

控件动效主要使用 `transform` 和 `opacity`，折叠抽屉过渡使用 `grid-template-rows`。启用 `prefers-reduced-motion` 时，控件直接显示结果。

- **弹簧 Switch**：`cubic-bezier(0.34, 1.45, 0.64, 1)` · `220ms`，按住时圆钮轻微横向拉伸（`scaleX(1.12)`）；底层保持标准可访问 `<input type="checkbox" role="switch">`。
- **分段控制器滑块（Segmented Pill）**：独立背景指示胶囊 `translateX` 使用 `cubic-bezier(0.22, 1, 0.36, 1)` · `200ms`，附带 `--control-shadow`。
- **按钮微触感**：悬停 `150ms ease` 提亮边框；`:active` `90ms cubic-bezier(0.4, 0, 0.2, 1)` 轻微按压 `scale(0.975)`。
- **高级抽屉展开**：`grid-template-rows: 0fr → 1fr` + 箭头旋转 `90deg`，`240ms cubic-bezier(0.22, 1, 0.36, 1)`。
- **卡片入场微动**：首次打开错峰 `30ms` 浮入（`translateY(6px) → 0`, `opacity: 0 → 1`, `240ms cubic-bezier(0.16, 1, 0.3, 1)`）。
- **状态灯与图标反馈**。在线光点以 `2.4s ease-in-out` 呼吸两次。重连图标旋转 500 ms。复制成功后显示对勾 1.2 秒。
- **页面内覆层（`overlay.js`）视觉统一**：
  - 虚拟指针、波纹、高亮框与轨迹色同步升级为 `emaostudio.top` 钴蓝 `#3b5cf6`（暗背景自动高对比描边）；
  - 状态条可停靠页面顶部或底部，外形和暂停按钮均使用 999 px 圆角。亮色玻璃底为 `rgb(248 250 255 / 96%)`，暗色为 `rgb(24 27 34 / 96%)`。两种主题均用 14 px 背景模糊、1 px 内高光、1 px 外描边和双层投影勾出边界。
  - 严格遵守 `pointerMotion` 与 `showPresenceBar` 设置，零 `innerHTML`，保持 Closed Shadow DOM 与 Trusted Types 兼容。
- **品牌图标重绘**：按 Emao Studio 极简精密几何风格重绘 `icon.svg` 并同步生成锐利 `icon.png`（128×128）。

## 4. 虚拟指针与操作时序

前台标签页启用覆层和指针动效时，点击、悬停、输入等操作会先让虚拟指针抵达目标，再派发页面事件。点击落点时，箭头在 140 ms 内缩至 86% 后恢复，同时绘制波纹。后台标签页、关闭动效或开启系统减弱动态效果时，页面操作无需等待指针飞行。暂停或取消会中断等待。

“流畅”模式按距离和目标大小在 280～520 ms 内完成移动。轨迹在三次贝塞尔弧线上采样 57 个关键帧，使用非对称五次最小跃度曲线控制进度。起步和到达时的速度、加速度均为零，速度峰值前移，便于减速。箭头按切向速度倾斜，落地时回正。SVG 尾迹随位移逐步绘制，到达后淡出。“敏捷”模式使用相同轨迹，耗时为“流畅”的 55%。
