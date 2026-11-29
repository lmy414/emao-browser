#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { browserRequest } from '../lib/client.mjs';
import { applyStateDirectoryOption } from '../lib/paths.mjs';
import metadata from '../package.json' with { type: 'json' };

const string = description => z.string().optional().describe(description);
const number = description => z.number().optional().describe(description);
const flag = description => z.boolean().optional().describe(description);

const inputSchema = z.strictObject({
  action: z.enum([
    'browsers', 'bind', 'unbind', 'status', 'list_pages', 'tabs', 'open_browser', 'new_page', 'open',
    'navigate', 'focus', 'close_page', 'reload', 'snapshot', 'find', 'screenshot', 'click', 'fill',
    'type', 'insert_text', 'clear', 'clipboard_read', 'clipboard_write', 'select', 'check', 'upload',
    'hover', 'press', 'scroll', 'wheel', 'drag', 'wait', 'evaluate', 'eval', 'handle_dialog',
    'download', 'download_url',
  ]),
  browserId: string('browsers 返回的浏览器或身份 ID'),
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
  newTab: flag('open 默认打开新标签页，设为 false 时在指定页面内跳转'),
  front: flag('覆盖本次新标签页的前后台位置，省略时使用扩展设置'),
  autoGroup: flag('覆盖本次调用的自动标签分组设置'),
  overlay: flag('覆盖本次调用的虚拟鼠标与操作轨迹设置'),
  spend: flag('将本次点击标为花费操作。已知会产生花费的坐标点击须设置 true'),
  costSummary: string('展示给用户的预计金额、积分或其他花费说明'),
  confirmId: string('用户明确同意后，重调相同 click 时使用的一次性确认码，有效期 60 秒'),
});

export async function runMcpServer() {
  const sessionId = randomUUID();
  let boundBrowserId = process.env.EMAO_BROWSER_DEFAULT_BROWSER || undefined;
  const server = new McpServer({ name: 'emao-browser-mcp-server', version: metadata.version });
  server.server.onerror = error => console.error(error.message);

  server.registerTool('emao_browser', {
    title: 'Emao Browser',
    description: '操作已连接的浏览器。先用 browsers 发现浏览器，多个实例时指定 browserId，或用 bind/unbind 管理会话绑定。'
      + '用 list_pages 获取精确 pageId，用 snapshot/find 获取 ref，操作时带 ref 和 revision 以校验页面版本。'
      + '遇到 STALE_REF 或 STALE_TARGET 后重新读取页面。status 返回适配器能力。'
      + 'click 识别到花费操作时返回 confirmationRequired 和 60 秒有效的单次 confirmId。先向用户展示目标与花费并得到明确同意，再用相同参数和 confirmId 重调 click。'
      + '已知涉及花费的坐标点击请设置 spend:true，并提供 costSummary。',
    inputSchema,
  }, async ({ action, browserId, ...params }, { signal }) => {
    if (action === 'unbind') {
      boundBrowserId = undefined;
      const result = { bound: null };
      return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
    }

    const result = await browserRequest({
      action, ...params, browserId: browserId || boundBrowserId, sessionId,
      clientName: server.server.getClientVersion()?.name,
    }, signal);
    signal.throwIfAborted();
    if (action === 'bind') boundBrowserId = result.id;

    const content = [{ type: 'text', text: JSON.stringify(result) }];
    if (action === 'screenshot' && result.file) {
      const image = await readFile(result.file, { signal });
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
