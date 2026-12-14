#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { BATCH_STEP_ACTIONS, MAX_BATCH_STEPS } from '../lib/batch.mjs';
import { browserRequest } from '../lib/client.mjs';
import { applyStateDirectoryOption } from '../lib/paths.mjs';
import metadata from '../package.json' with { type: 'json' };

const string = description => z.string().optional().describe(description);
const number = description => z.number().optional().describe(description);
const flag = description => z.boolean().optional().describe(description);

const actionNames = [
  'browsers', 'bind', 'unbind', 'status', 'batch', 'task_end', 'task_keep', 'task_pause', 'task_cleanup', 'task_touch',
  'open_browser', ...BATCH_STEP_ACTIONS,
];

const stepShape = {
  pageId: string('list_pages 返回的精确页面 ID'),
  revision: number('最近一次观察返回的导航版本'),
  ref: string('snapshot 或 find 返回的元素引用'),
  selector: string('已观察到的 CSS 选择器'),
  index: number('兼容旧版 Chromium 动作的选择器匹配序号'),
  frameId: number('精确框架 ID'),
  frameRef: string('快照中的 iframe 元素引用'),
  frame: string('已观察到的 iframe 选择器'),
  role: string('已观察到的语义角色'),
  name: string('精确的可访问名称'),
  query: string('find 或 snapshot 的搜索词'),
  text: string('输入文字、选项、等待文本或弹窗输入'),
  url: string('新建页面或跳转的地址'),
  key: string('原生按键或组合键，如 Control+A'),
  script: string('evaluate 的 JavaScript 表达式或函数字符串'),
  world: z.enum(['isolated', 'main']).optional().describe('脚本执行环境，默认为 isolated'),
  compact: flag('返回紧凑快照'),
  includeHidden: flag('快照包含隐藏的控件'),
  offset: number('快照分页起点'),
  limit: number('快照每页控件数'),
  maxText: number('快照正文的最大字符数'),
  x: number('视口横坐标或水平滚动距离'),
  y: number('视口纵坐标或垂直滚动距离'),
  x2: number('拖动终点的横坐标'),
  y2: number('拖动终点的纵坐标'),
  dx: number('滚轮水平位移'),
  dy: number('滚轮垂直位移'),
  ctrl: flag('滚轮操作时按住 Control'),
  button: z.enum(['left', 'middle', 'right', 'back', 'forward']).optional().describe('Chromium 坐标点击的鼠标按键'),
  files: z.array(z.string()).optional().describe('上传文件的本地路径'),
  mode: z.enum(['input', 'cdp', 'drop']).optional().describe('上传方式，Firefox 和 Camoufox 仅支持 input'),
  src: string('download_url 的下载地址'),
  filename: string('浏览器下载目录内的相对文件名'),
  saveAs: string('下载或截图的本地保存路径'),
  saveTo: string('截图或下载的本地保存路径'),
  timeout: number('超时毫秒数'),
  gone: flag('等待文字或控件消失'),
  checked: flag('勾选时设为 true，取消勾选时设为 false'),
  accept: flag('接受或关闭浏览器原生弹窗'),
  fullPage: flag('截取完整页面'),
  showOverlay: flag('覆盖本次截图的覆层显隐，省略时使用扩展设置'),
  double: flag('双击目标'),
  newTab: flag('open 是否新建标签页；true 新建，false 复用指定页面；省略时优先复用任务工作页'),
  front: flag('覆盖本次新标签页的前后台位置，省略时使用扩展设置'),
  autoGroup: flag('覆盖本次调用的自动标签分组设置'),
  overlay: flag('覆盖本次调用的虚拟鼠标与操作轨迹设置'),
  spend: flag('将本次点击标为花费操作。已知会产生花费的坐标点击须设置 true'),
  costSummary: string('展示给用户的预计金额、积分或其他花费说明'),
  confirmId: string('用户明确同意后，重调相同 click 时使用的一次性确认码，有效期 60 秒'),
};

const stepSchema = z.strictObject({
  action: z.enum(BATCH_STEP_ACTIONS),
  ...stepShape,
});

const inputSchema = z.strictObject({
  action: z.enum(actionNames),
  browserId: string('browsers 返回的浏览器或身份 ID'),
  ...stepShape,
  steps: z.array(stepSchema).min(1).max(MAX_BATCH_STEPS).optional().describe(
    `batch 的连续动作，1-${MAX_BATCH_STEPS} 步。每步继承 batch 的 sessionId/clientName/taskId、当前 pageId 和已知 revision；禁止嵌套 batch、管理动作或覆盖浏览器与会话。`,
  ),
  taskId: string('任务 ID，用于关联同一任务的多次 batch 和 task_* 调用'),
  keepPageIds: z.array(z.string()).optional().describe('task_end 时要保留的 pageId，例如交付结果页'),
  waiting: flag('task_touch 设为 true 表示等待用户登录或确认，恢复后设为 false'),
  paused: flag('task_pause 设为 true 暂停任务，设为 false 恢复'),
});

export async function runMcpServer() {
  const fallbackSessionId = randomUUID();
  const configuredSessionId = typeof process.env.EMAO_AGENT_SESSION_ID === 'string'
    ? process.env.EMAO_AGENT_SESSION_ID.trim() : '';
  const defaultBrowserId = process.env.EMAO_BROWSER_DEFAULT_BROWSER || undefined;
  const bindings = new Map();
  const server = new McpServer({ name: 'emao-browser-mcp-server', version: metadata.version });
  server.server.onerror = error => console.error(error.message);

  // A single MCP process can serve several agent conversations. Bind and unbind
  // each conversation independently, while keeping the process default browser
  // for sessions that never bind one.
  function sessionIdFor(extra) {
    if (configuredSessionId) return configuredSessionId;
    const fromMeta = extra?._meta?.['ai.opencode/sessionID'];
    return typeof fromMeta === 'string' && fromMeta.trim() ? fromMeta.trim() : fallbackSessionId;
  }
  function bindingFor(sessionId) {
    if (!bindings.has(sessionId)) bindings.set(sessionId, defaultBrowserId);
    return bindings.get(sessionId);
  }

  server.registerTool('emao_browser', {
    title: 'Emao Browser',
    description: '操作已连接的浏览器。先用 browsers 发现浏览器，多个实例时指定 browserId，或用 bind/unbind 管理当前会话绑定；每个会话独立绑定，默认浏览器来自 EMAO_BROWSER_DEFAULT_BROWSER。'
      + '用 list_pages 获取精确 pageId，用 snapshot/find 获取 ref，操作时带 ref 和 revision 以校验页面版本。'
      + '连续动作优先用 batch（1-20 步）在同一工作页执行：步骤默认沿用当前 pageId 和已知 revision。默认 open 复用当前工作页；只有显式 new_page 或 newTab:true 才新建标签页。'
      + '每个任务最多 3 页，等待用户登录时调用 task_touch 并设 waiting:true。收尾用 task_end 关闭临时页，用 keepPageIds 保留交付结果页。task_keep 标记保留，task_pause 暂停或恢复，task_cleanup 手动回收。用户原有页面、固定页、已接管页和归属不明页始终保留。'
      + 'batch 遇到失败、取消或花费确认会停止后续步骤，保留已完成回执、最后观察和原始确认数据，不会重放已执行的步骤。'
      + '遇到 STALE_REF 或 STALE_TARGET 后重新读取页面。status 返回适配器能力。'
      + 'click 识别到花费操作时返回 confirmationRequired 和 60 秒有效的单次 confirmId。先向用户展示目标与花费并得到明确同意，再用相同参数和 confirmId 重调 click。已知涉及花费的坐标点击请设置 spend:true，并提供 costSummary。',
    inputSchema,
  }, async ({ action, browserId, ...params }, extra) => {
    const sessionId = sessionIdFor(extra);
    if (action === 'unbind') {
      bindings.set(sessionId, undefined);
      const result = { bound: null };
      return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
    }

    if (action === 'batch') {
      if (!Array.isArray(params.steps) || params.steps.length < 1 || params.steps.length > MAX_BATCH_STEPS) {
        throw Error(`batch 需要 steps，包含 1 至 ${MAX_BATCH_STEPS} 个动作。`);
      }
    } else if (params.steps !== undefined) {
      throw Error('steps 只能用于 batch。');
    }

    const result = await browserRequest({
      action, ...params, browserId: browserId || bindingFor(sessionId) || undefined, sessionId,
      clientName: server.server.getClientVersion()?.name,
    }, extra.signal);
    extra.signal.throwIfAborted();
    if (action === 'bind') bindings.set(sessionId, result.id);

    const content = [{ type: 'text', text: JSON.stringify(result) }];
    if (action === 'screenshot' && result.file) {
      const image = await readFile(result.file, { signal: extra.signal });
      content.push({ type: 'image', data: image.toString('base64'), mimeType: result.mimeType || 'image/png' });
    }
    return { content, structuredContent: result };
  });

  await server.connect(new StdioServerTransport());
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    applyStateDirectoryOption(process.argv.slice(2));
    await runMcpServer();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
