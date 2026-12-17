import { tr } from './i18n.js';
// Pure helpers for the transcript: ACP payload reading, Mori step parsing and text
// formatting. Nothing here touches the DOM, so the sidebar stays thin and these stay testable.

const KNOWN_ACTIONS = new Set([
  'browsers', 'bind', 'unbind', 'status', 'batch', 'task_end', 'task_keep', 'task_pause',
  'task_cleanup', 'task_touch', 'open_browser', 'list_pages', 'tabs', 'new_page', 'open',
  'navigate', 'focus', 'close_page', 'reload', 'snapshot', 'find', 'screenshot', 'click',
  'fill', 'type', 'insert_text', 'clear', 'clipboard_read', 'clipboard_write', 'select',
  'check', 'upload', 'hover', 'press', 'scroll', 'wheel', 'drag', 'wait', 'evaluate', 'eval',
  'handle_dialog', 'download', 'download_url',
]);

const ACTION_LABELS = {
  browsers: '查找浏览器', bind: '绑定浏览器', unbind: '解除绑定', status: '查看状态',
  batch: '批量操作', task_end: '结束任务', task_keep: '保留页面', task_pause: '接管任务',
  task_cleanup: '清理临时页', task_touch: '等待用户', open_browser: '唤醒浏览器',
  list_pages: '列出页面', tabs: '列出页面', new_page: '新建页面', open: '打开网页',
  navigate: '跳转', focus: '切到前台', close_page: '关闭页面', reload: '刷新',
  snapshot: '读取网页', find: '查找元素', screenshot: '截图', click: '点击',
  fill: '填写', type: '输入', insert_text: '插入文字', clear: '清空',
  clipboard_read: '读取剪贴板', clipboard_write: '写入剪贴板', select: '选择', check: '勾选',
  upload: '上传文件', hover: '悬停', press: '按键', scroll: '滚动', wheel: '滚轮', drag: '拖动',
  wait: '等待', evaluate: '执行脚本', eval: '执行脚本', handle_dialog: '处理弹窗',
  download: '下载文件', download_url: '下载文件',
};

const ACTION_ICONS = {
  browsers: 'agent', bind: 'link', unbind: 'link', status: 'sliders', batch: 'tasks',
  task_end: 'close', task_keep: 'keep', task_pause: 'hand', task_cleanup: 'trash',
  task_touch: 'history', open_browser: 'agent', list_pages: 'page', tabs: 'page',
  new_page: 'page', open: 'link', navigate: 'link', focus: 'page', close_page: 'close',
  reload: 'refresh', snapshot: 'read', find: 'search', screenshot: 'image', click: 'hand',
  fill: 'edit', type: 'edit', insert_text: 'edit', clear: 'edit', clipboard_read: 'read',
  clipboard_write: 'edit', select: 'selection', check: 'check', upload: 'folder',
  hover: 'hand', press: 'terminal', scroll: 'move', wheel: 'move', drag: 'move',
  wait: 'history', evaluate: 'terminal', eval: 'terminal', handle_dialog: 'alert',
  download: 'folder', download_url: 'folder',
};

// Actions that name an element or a page: their target reads better than the page title.
const ELEMENT_FIRST = new Set([
  'click', 'fill', 'type', 'insert_text', 'clear', 'select', 'check', 'hover', 'press',
  'upload', 'download', 'drag', 'scroll', 'wheel', 'handle_dialog', 'wait', 'find',
]);

const CALL_KEYS = ['arguments', 'args', 'input', 'params', 'parameters', 'toolInput', 'request', 'body', 'data', 'options', 'payload'];
const RESULT_WRAPPERS = ['content', 'output', 'stdout', 'result', 'value', 'body', 'data'];
const RESULT_SIGNATURE = new Set([
  'ok', 'error', 'errorMessage', 'revision', 'controls', 'pages', 'file', 'savedAs',
  'observation', 'completed', 'stopped', 'confirmationRequired', 'confirmId', 'bound',
  'browsers', 'results', 'receipt', 'snapshot', 'action',
]);
const FILE_KEYS = new Set(['file', 'path', 'savedAs', 'filename', 'localPath', 'image', 'images', 'screenshot', 'download', 'files', 'uri']);
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i;
const EMAO_NAME = /emao[_-]?browser/i;
const CALL_PATTERN = /emao[_-]?browser\s*\(/gi;

export const isPlainObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);

export function clamp(value, max = 120) {
  const text = String(value ?? '');
  const characters = Array.from(text);
  return characters.length > max ? `${characters.slice(0, max).join('')}…` : text;
}

export function firstLine(value) {
  const text = String(value ?? '');
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (trimmed) return trimmed;
  }
  return '';
}

export function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

export function basename(value) {
  const text = String(value ?? '').replace(/[\\/]+$/, '');
  if (!text) return '';
  const index = Math.max(text.lastIndexOf('/'), text.lastIndexOf('\\'));
  return index >= 0 ? text.slice(index + 1) : text;
}

export function prettyUrl(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  try {
    const url = new URL(text);
    const path = url.pathname === '/' ? '' : url.pathname;
    return clamp(`${url.hostname.replace(/^www\./, '')}${path}`, 48);
  } catch { return clamp(text, 48); }
}

// Readable text for one ACP ContentBlock; images and audio become a short label.
export function blockText(block) {
  if (!block || typeof block !== 'object') return '';
  switch (block.type) {
    case 'text': return typeof block.text === 'string' ? block.text : '';
    case 'resource_link': return [block.name, block.uri].filter(Boolean).join(' ');
    case 'resource': {
      const resource = block.resource;
      if (!resource) return '';
      return typeof resource.text === 'string' ? resource.text : String(resource.uri ?? '');
    }
    case 'image': return tr('[图片]');
    case 'audio': return tr('[音频]');
    default: return '';
  }
}

export function isAttachment(block) {
  return !!block && typeof block === 'object' && ['resource', 'resource_link', 'image', 'audio'].includes(block.type);
}

// Page context is sent to the model only. Such a block must never be shown as the user's words.
export function isAssistantOnly(block) {
  const audience = block?.annotations?.audience;
  return Array.isArray(audience) && audience.length > 0 && !audience.includes('user');
}

// Order-independent fingerprint used to recognise an update that a replay already delivered.
export function stableKey(value) {
  const text = stableText(value, 0);
  return `${text.length}:${fnv(text)}:${djb2(text)}`;
}

function stableText(value, depth) {
  if (value === null || value === undefined) return 'null';
  const type = typeof value;
  if (type === 'string') {
    return value.length > 4096 ? `${value.slice(0, 2048)}\u0000${value.slice(-2048)}\u0000${value.length}` : value;
  }
  if (type === 'number' || type === 'boolean') return String(value);
  if (depth > 8) return '…';
  if (Array.isArray(value)) return `[${value.map(item => stableText(item, depth + 1)).join(',')}]`;
  return `{${Object.keys(value).sort().map(key => `${key}:${stableText(value[key], depth + 1)}`).join(',')}}`;
}

function fnv(text) {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) value = Math.imul(value ^ text.charCodeAt(index), 0x01000193) >>> 0;
  return value.toString(36);
}

function djb2(text) {
  let value = 5381;
  for (let index = 0; index < text.length; index++) value = (Math.imul(value + text.charCodeAt(index), 33)) >>> 0;
  return value.toString(36);
}

export function tryParseJson(value) {
  const text = String(value ?? '').trim();
  if (!text || (text[0] !== '{' && text[0] !== '[')) return null;
  try { return JSON.parse(text); } catch { return null; }
}

export function safeJson(value, space = 2) {
  if (typeof value === 'string') return value;
  try {
    const text = JSON.stringify(value, null, space);
    return text === undefined ? String(value) : text;
  } catch { return String(value); }
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '';
  if (ms < 1000) return tr('{0} 毫秒', Math.round(ms));
  if (ms < 60000) return tr('{0} 秒', (ms / 1000).toFixed(1).replace(/\.0$/, ''));
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.round((ms % 60000) / 1000);
  return seconds ? tr('{0} 分 {1} 秒', minutes, seconds) : tr('{0} 分', minutes);
}

const MS_KEYS = ['durationMs', 'elapsedMs', 'tookMs', 'timeMs', 'ms'];
const SECOND_KEYS = ['duration', 'elapsed', 'took', 'seconds', 'durationSeconds'];

// A duration the agent or the tool reported itself, in milliseconds.
export function pickDuration(...sources) {
  for (const source of sources) {
    if (!isPlainObject(source)) continue;
    for (const key of MS_KEYS) {
      const value = Number(source[key]);
      if (Number.isFinite(value) && value >= 0) return value;
    }
    for (const key of SECOND_KEYS) {
      const value = Number(source[key]);
      if (Number.isFinite(value) && value >= 0) return value * 1000;
    }
  }
  return null;
}

const toTime = value => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) return Date.parse(value);
  return NaN;
};

// A start and end stamp some agents attach to a tool call update.
export function pickSpan(meta) {
  if (!isPlainObject(meta)) return null;
  const start = toTime(meta.startedAt ?? meta.startTime);
  const end = toTime(meta.endedAt ?? meta.endTime);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return end - start;
}

function shortValue(value) {
  if (typeof value === 'string') return clamp(value, 24);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return `[${value.length}]`;
  if (isPlainObject(value)) return '{…}';
  return '';
}

export function describeParams(params) {
  if (!isPlainObject(params)) return '';
  return Object.entries(params)
    .filter(([, value]) => value !== null && value !== undefined)
    .slice(0, 4)
    .map(([key, value]) => `${key}=${shortValue(value)}`)
    .join(' · ');
}

export function actionLabel(action) {
  return tr(ACTION_LABELS[action]) ?? (action ? String(action) : tr('工具调用'));
}

export function actionIcon(action) {
  return ACTION_ICONS[action] ?? 'other';
}

// --- reading a call -------------------------------------------------------

function skipSpace(text, index) {
  while (index < text.length && /\s/.test(text[index])) index += 1;
  return index;
}

function readString(text, index) {
  const quote = text[index];
  let value = '';
  let cursor = index + 1;
  while (cursor < text.length) {
    const character = text[cursor];
    if (character === '\\') {
      const next = text[cursor + 1];
      if (next === undefined) break;
      value += next === 'n' ? '\n' : next === 't' ? '\t' : next === 'r' ? '\r' : next;
      cursor += 2;
      continue;
    }
    if (character === quote) return { value, end: cursor + 1 };
    value += character;
    cursor += 1;
  }
  return { value, end: cursor };
}

function readNumber(text, index) {
  const match = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(index));
  if (!match) return null;
  return { value: Number(match[0]), end: index + match[0].length };
}

// An expression we cannot evaluate keeps its source text.
function readToken(text, index) {
  let cursor = index;
  let depth = 0;
  while (cursor < text.length) {
    const character = text[cursor];
    if (character === '"' || character === "'" || character === '`') { cursor = readString(text, cursor).end; continue; }
    if (character === '(' || character === '[' || character === '{') depth += 1;
    else if (character === ')' || character === ']' || character === '}') {
      if (depth === 0) break;
      depth -= 1;
    } else if (character === ',' && depth === 0) break;
    cursor += 1;
  }
  const token = text.slice(index, cursor).trim();
  if (token === 'true') return { value: true, end: cursor };
  if (token === 'false') return { value: false, end: cursor };
  if (token === '' || token === 'null' || token === 'undefined') return { value: null, end: cursor };
  return { value: token, end: cursor };
}

function readValue(text, index, depth) {
  if (depth > 6) return null;
  const start = skipSpace(text, index);
  const character = text[start];
  if (character === undefined) return null;
  if (character === '{') return readObject(text, start, depth);
  if (character === '[') return readArray(text, start, depth);
  if (character === '"' || character === "'" || character === '`') return readString(text, start);
  if (character === '-' || (character >= '0' && character <= '9')) return readNumber(text, start) ?? readToken(text, start);
  return readToken(text, start);
}

function readObject(text, index, depth) {
  const value = {};
  let cursor = skipSpace(text, index + 1);
  while (cursor < text.length) {
    if (text[cursor] === '}') return { value, end: cursor + 1 };
    if (text[cursor] === ',') { cursor = skipSpace(text, cursor + 1); continue; }
    if (text.startsWith('...', cursor)) { cursor = readToken(text, cursor + 3).end; continue; }
    let key;
    if (text[cursor] === '"' || text[cursor] === "'" || text[cursor] === '`') {
      const read = readString(text, cursor);
      key = read.value;
      cursor = read.end;
    } else {
      const match = /^[A-Za-z_$][\w$]*/.exec(text.slice(cursor));
      if (!match) return null;
      key = match[0];
      cursor += match[0].length;
    }
    cursor = skipSpace(text, cursor);
    if (text[cursor] !== ':') {
      if (text[cursor] === ',' || text[cursor] === '}') { value[key] = null; continue; } // shorthand property
      return null;
    }
    const read = readValue(text, cursor + 1, depth + 1);
    if (!read) return null;
    value[key] = read.value;
    cursor = skipSpace(text, read.end);
  }
  return null;
}

function readArray(text, index, depth) {
  const value = [];
  let cursor = skipSpace(text, index + 1);
  while (cursor < text.length) {
    if (text[cursor] === ']') return { value, end: cursor + 1 };
    if (text[cursor] === ',') { cursor = skipSpace(text, cursor + 1); continue; }
    const read = readValue(text, cursor, depth + 1);
    if (!read) return null;
    value.push(read.value);
    cursor = skipSpace(text, read.end);
  }
  return null;
}

function extractCalls(source) {
  const calls = [];
  if (typeof source !== 'string') return calls;
  CALL_PATTERN.lastIndex = 0;
  let match;
  while ((match = CALL_PATTERN.exec(source)) && calls.length < 6) {
    const read = readValue(source, match.index + match[0].length);
    if (read && isPlainObject(read.value) && typeof read.value.action === 'string') calls.push(read.value);
  }
  return calls;
}

function normalizeStep(value) {
  if (!isPlainObject(value) || typeof value.action !== 'string' || !value.action.trim()) return null;
  const { action, ...params } = value;
  return { action: action.trim(), params };
}

function normalizeCall(value, fromSource) {
  if (!isPlainObject(value) || typeof value.action !== 'string' || !value.action.trim()) return null;
  const { action, steps, ...params } = value;
  return {
    action: action.trim(),
    params,
    steps: Array.isArray(steps) ? steps.map(normalizeStep).filter(Boolean) : [],
    more: 0,
    fromSource,
  };
}

function mergeCalls(calls) {
  const first = normalizeCall(calls[0], true);
  if (!first) return null;
  first.more = calls.length - 1;
  return first;
}

function fromText(text) {
  const calls = extractCalls(text);
  return calls.length ? mergeCalls(calls) : null;
}

function fromValue(value, depth) {
  if (depth > 4 || value === null || value === undefined) return null;
  if (typeof value === 'string') {
    const parsed = tryParseJson(value);
    if (isPlainObject(parsed)) return fromValue(parsed, depth + 1);
    return EMAO_NAME.test(value) ? fromText(value) : null;
  }
  if (!isPlainObject(value)) return null;
  const direct = normalizeCall(value, false);
  if (direct) return direct;
  for (const key of CALL_KEYS) {
    if (value[key] === undefined) continue;
    const found = fromValue(value[key], depth + 1);
    if (found) return found;
  }
  for (const text of Object.values(value)) {
    if (typeof text === 'string' && EMAO_NAME.test(text)) {
      const found = fromText(text);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Reads the Mori call a tool update carries, whether the agent called the tool
 * directly or hid it inside an execute tool's code.
 *
 * @returns {{action: string, params: object, steps: object[], more: number, fromSource: boolean} | null}
 */
export function parseCall(rawInput, hint = {}) {
  const found = fromValue(rawInput, 0);
  if (!found) return null;
  const named = EMAO_NAME.test(`${hint.name ?? ''} ${hint.title ?? ''}`);
  if (!KNOWN_ACTIONS.has(found.action) && !named && !found.fromSource) return null;
  return found;
}

// --- reading a result -----------------------------------------------------

/**
 * Unwraps the layers an agent puts around a tool result.
 *
 * @returns {{data: object | null, text: string}}
 */
export function readResult(raw) {
  let text = '';
  let value = raw;
  for (let depth = 0; depth < 6; depth++) {
    if (typeof value === 'string') {
      const parsed = tryParseJson(value);
      if (parsed !== null && typeof parsed === 'object') { value = parsed; continue; }
      if (!text) text = value;
      break;
    }
    if (Array.isArray(value)) {
      const joined = value.map(blockText).filter(Boolean).join('\n');
      if (joined) {
        const parsed = tryParseJson(joined);
        if (parsed !== null && typeof parsed === 'object') { value = parsed; continue; }
        if (!text) text = joined;
      }
      break;
    }
    if (!isPlainObject(value)) break;
    if (isPlainObject(value.structuredContent)) { value = value.structuredContent; continue; }
    if (!Object.keys(value).some(key => RESULT_SIGNATURE.has(key))) {
      const next = RESULT_WRAPPERS.map(key => value[key])
        .find(item => (typeof item === 'string' && item.trim()) || Array.isArray(item) || isPlainObject(item));
      if (next !== undefined) { value = next; continue; }
    }
    return { data: value, text };
  }
  return { data: null, text };
}

function errorText(source) {
  const error = source.error ?? source.errorMessage ?? source.failure;
  if (typeof error === 'string' && error.trim()) return error.trim();
  if (isPlainObject(error) && typeof error.message === 'string' && error.message.trim()) return error.message.trim();
  const failure = source.verificationFailure;
  if (isPlainObject(failure) && typeof failure.reason === 'string' && failure.reason.trim()) return failure.reason.trim();
  if (source.ok === false && typeof source.reason === 'string' && source.reason.trim()) return source.reason.trim();
  return '';
}

const countOf = value => (Array.isArray(value) ? value.length : null);

function actionSummary(action, source) {
  if (!source) return '';
  switch (action) {
    case 'snapshot': {
      const parts = [];
      const controls = countOf(source.controls);
      if (controls !== null) parts.push(tr('读取 {0} 个控件', controls));
      if (typeof source.text === 'string' && source.text) parts.push(tr('正文 {0} 字', source.text.length));
      if (Number.isFinite(source.revision)) parts.push(tr('版本 {0}', source.revision));
      return parts.join(' · ');
    }
    case 'find': {
      const found = countOf(source.controls) ?? (Number.isFinite(source.found) ? source.found : null);
      return found === null ? '' : tr('找到 {0} 个元素', found);
    }
    case 'list_pages':
    case 'tabs': {
      const pages = countOf(source.pages);
      return pages === null ? '' : tr('{0} 个页面', pages);
    }
    case 'browsers':
    case 'status': {
      const browsers = countOf(source.browsers);
      return browsers === null ? '' : tr('{0} 个浏览器', browsers);
    }
    case 'bind': return source.id ? tr('已绑定 {0}', source.name || source.id) : tr('已绑定');
    case 'unbind': return tr('已解除绑定');
    case 'screenshot': return source.file ? tr('已保存 {0}', basename(source.file)) : tr('已截图');
    case 'download':
    case 'download_url': {
      const file = source.savedAs || source.filename || source.file;
      return file ? tr('已保存 {0}', basename(file)) : tr('已下载');
    }
    case 'open':
    case 'new_page':
    case 'navigate': {
      const url = firstString(source.url, isPlainObject(source.observation) ? source.observation.url : '');
      return url ? tr('已打开 {0}', prettyUrl(url)) : tr('已打开');
    }
    case 'close_page': return source.closed ? tr('已关闭页面') : '';
    case 'click': return source.clicked || source.dispatched ? tr('已点击') : '';
    case 'clipboard_read': {
      const value = firstString(source.text, source.content);
      return value ? tr('剪贴板 {0} 字', value.length) : '';
    }
    case 'evaluate':
    case 'eval': {
      const value = firstString(source.result, source.value, source.text);
      return value ? clamp(firstLine(value), 60) : '';
    }
    case 'batch': {
      const total = Number.isFinite(source.total) ? source.total : null;
      const done = countOf(source.completed);
      return total !== null && done !== null ? tr('完成 {0}/{1} 步', done, total) : '';
    }
    default:
      return ACTION_LABELS[action] && source.ok !== false ? tr('已{0}', tr(ACTION_LABELS[action])) : '';
  }
}

function genericSummary(source) {
  for (const key of ['summary', 'message', 'result', 'output', 'text']) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return firstLine(value);
  }
  return '';
}

/**
 * One line describing what a tool call returned.
 *
 * @returns {{text: string, tone: 'ok' | 'info' | 'warn' | 'error'}}
 */
export function summarizeResult({ action, data, text, failed }) {
  const source = isPlainObject(data) ? data : null;
  const error = source ? errorText(source) : '';
  if (error) return { text: clamp(error, 200), tone: 'error' };
  if (source?.confirmationRequired) {
    const cost = typeof source.costSummary === 'string' && source.costSummary ? tr('：') + source.costSummary : '';
    return { text: tr('需要确认{0}', cost), tone: 'warn' };
  }
  if (isPlainObject(source?.stopped)) {
    const stopped = source.stopped;
    const index = Number.isFinite(stopped.index) ? tr('在第 {0} 步停止', stopped.index + 1) : tr('已停止');
    const reason = typeof stopped.error === 'string' && stopped.error ? tr('：') + stopped.error : '';
    return { text: clamp(`${index}${reason}`, 200), tone: stopped.reason === 'confirmation_required' ? 'warn' : 'error' };
  }
  const specific = action ? actionSummary(action, source) : '';
  if (specific) return { text: specific, tone: failed ? 'error' : 'ok' };
  const fallback = (source ? genericSummary(source) : '') || (text ? firstLine(text) : '');
  if (fallback) return { text: clamp(fallback, 200), tone: failed ? 'error' : 'info' };
  return { text: failed ? tr('执行失败') : '', tone: failed ? 'error' : 'info' };
}

const shortId = value => {
  const text = String(value ?? '');
  return text.length > 10 ? `${text.slice(0, 8)}…` : text;
};

/** The page, element or file a call acts on, in one short phrase. */
export function pickTarget(call, data) {
  const params = isPlainObject(call?.params) ? call.params : {};
  const source = isPlainObject(data) ? data : {};
  const observed = isPlainObject(source.observation) ? source.observation : source;
  const page = isPlainObject(observed.page) ? observed.page : observed;
  const url = firstString(params.url, params.src, page.url, observed.url, source.pageUrl, source.url);
  const title = firstString(page.title, observed.title, source.title, source.targetName);
  const element = () => {
    for (const key of ['name', 'text', 'query', 'key']) {
      if (typeof params[key] === 'string' && params[key].trim()) return clamp(params[key].trim(), 40);
    }
    if (typeof params.ref === 'string' && params.ref) return tr('元素 {0}', params.ref);
    if (typeof params.selector === 'string' && params.selector) return clamp(params.selector, 40);
    if (typeof params.role === 'string' && params.role) return params.role;
    if (Number.isFinite(params.x) && Number.isFinite(params.y)) return tr('坐标 {0}, {1}', params.x, params.y);
    if (typeof params.script === 'string' && params.script) return clamp(firstLine(params.script), 40);
    if (Array.isArray(params.files) && params.files.length) return tr('{0} 个文件', params.files.length);
    return '';
  };
  const place = () => (url ? prettyUrl(url) : (title ? clamp(title, 40) : ''));
  const found = ELEMENT_FIRST.has(call?.action) ? (element() || place()) : (place() || element());
  if (found) return found;
  if (typeof params.pageId === 'string' && params.pageId) return tr('页面 {0}', shortId(params.pageId));
  if (typeof params.taskId === 'string' && params.taskId) return tr('任务 {0}', shortId(params.taskId));
  if (typeof params.browserId === 'string' && params.browserId) return shortId(params.browserId);
  return '';
}

// --- files ----------------------------------------------------------------

function hrefFor(text) {
  if (/^https?:\/\//i.test(text) || /^file:\/\//i.test(text)) return text;
  const normalized = text.replace(/\\/g, '/');
  if (/^[a-zA-Z]:\//.test(normalized)) return `file:///${encodeURI(normalized)}`;
  if (normalized.startsWith('//')) return `file:${encodeURI(normalized)}`;
  if (normalized.startsWith('/')) return `file://${encodeURI(normalized)}`;
  return '';
}

function fileEntry(value, key, allowAny) {
  const text = String(value ?? '').trim();
  if (!text || text.length > 1024) return null;
  const web = /^https?:\/\//i.test(text);
  const local = /^file:\/\//i.test(text) || /^[a-zA-Z]:[\\/]/.test(text) || text.startsWith('\\\\') || text.startsWith('/') || text.startsWith('~/');
  if (!web && !local) return null;
  const imageKey = /^(image|images|screenshot)$/i.test(key);
  if (web && !allowAny && !IMAGE_EXT.test(text) && !imageKey) return null;
  return { path: text, name: basename(text) || text, href: hrefFor(text), image: IMAGE_EXT.test(text) || imageKey };
}

/** Files and image links a result points at, newest first, without duplicates. */
export function collectFiles(data) {
  const files = [];
  const seen = new Set();
  const walk = (value, key, depth) => {
    if (depth > 4 || files.length >= 8) return;
    if (typeof value === 'string') {
      if (!FILE_KEYS.has(key) && !IMAGE_EXT.test(value)) return;
      const entry = fileEntry(value, key);
      if (entry && !seen.has(entry.path)) { seen.add(entry.path); files.push(entry); }
      return;
    }
    if (Array.isArray(value)) { for (const item of value) walk(item, key, depth + 1); return; }
    if (!isPlainObject(value)) return;
    for (const [name, item] of Object.entries(value)) walk(item, name, depth + 1);
  };
  walk(data, '', 0);
  return files;
}

export function fileFromLink(block) {
  if (!block || typeof block !== 'object') return null;
  const uri = firstString(block.uri, block.url);
  if (!uri) return null;
  const entry = fileEntry(uri, 'uri', true);
  if (!entry) return null;
  if (typeof block.name === 'string' && block.name.trim()) entry.name = block.name.trim();
  entry.image = IMAGE_EXT.test(uri) || IMAGE_EXT.test(entry.name);
  return entry;
}
