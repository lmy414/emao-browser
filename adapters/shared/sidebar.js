// Emao Browser sidebar: one conversation with a locally selected Agent, plus the shared page context.
import { request, subscribe, getPages, readContext } from './sidebar-api.js';
import { basename, hostOf } from './sidebar-dom.js';
import { createContext } from './sidebar-context.js';
import { createPanels } from './sidebar-panels.js';
import { createTranscript } from './sidebar-transcript.js';

const $ = id => document.getElementById(id);
const root = document.documentElement;
const extensionApi = globalThis.browser ?? globalThis.chrome;
const themeKey = 'emaoPanelTheme';
const agentKey = 'emaoSidebarAgent';
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const themeNames = { light: '浅色', dark: '深色' };
const readTheme = value => (value === 'light' || value === 'dark' ? value : 'system');

const state = {
  agents: [],
  defaultCwd: '',
  agentId: '',
  cwd: '',
  allSessions: [],
  session: null, // { sessionId, agentId, cwd, title }
  candidates: [],
  running: false,
  busy: false,
  connection: 'loading',
  configOptions: [],
  modes: null,
  commands: [],
  usage: null,
  banner: null,
};

let theme = 'system';
let joining = null; // { sessionId, events } while a join or reconnect replay is in flight
let panels = null;
let transcript = null;
const context = createContext({ getPages });

// --- theme -----------------------------------------------------------------

function applyTheme(value) {
  theme = readTheme(value);
  const mode = theme === 'system' ? (systemDark.matches ? 'dark' : 'light') : theme;
  root.dataset.theme = mode;
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', mode);
  const label = `当前${themeNames[mode]}，切换至${themeNames[mode === 'dark' ? 'light' : 'dark']}`;
  const button = $('theme');
  button.setAttribute('aria-label', label);
  button.title = label;
}

function saveTheme(value) {
  applyTheme(value);
  try { localStorage.setItem(themeKey, theme); } catch { /* Extension storage stays authoritative. */ }
  Promise.resolve(extensionApi?.storage?.local?.set?.({ [themeKey]: theme })).catch(() => {});
}

function toggleTheme() {
  const mode = theme === 'system' ? (systemDark.matches ? 'dark' : 'light') : theme;
  saveTheme(mode === 'dark' ? 'light' : 'dark');
}

// --- helpers ---------------------------------------------------------------

function fail(error, prefix = '') {
  const message = error?.message ?? String(error ?? '未知错误');
  state.banner = { text: `${prefix}${message}`, tone: 'error' };
  render();
}

function announce(text) {
  const node = $('announcement');
  node.textContent = '';
  setTimeout(() => { node.textContent = text; }, 0);
}

function isRunning() {
  return state.running || state.busy;
}

function autoGrow() {
  const input = $('input');
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 168)}px`;
  $('send').disabled = !isRunning() && !input.value.trim();
}

function fill(text) {
  const input = $('input');
  input.value = text;
  autoGrow();
  input.focus();
}

function suggestions(pages, page) {
  const list = [];
  if (context.state.selectionOnly) list.push('总结我选中的文字');
  if (pages.length > 1) {
    list.push('比较这些页面的异同', '汇总这些页面的要点');
  }
  const host = page ? hostOf(page.url) : '';
  const title = page?.title ?? '';
  const key = `${host} ${title}`.toLowerCase();
  if (/github|gitlab|gitee|codeberg/.test(key)) list.push('这个仓库的说明文档讲了什么？', '列出仓库里最近更新的内容');
  else if (/docs|developer|readthedocs|wiki|mdn|reference/.test(key)) list.push('概括这篇文档的步骤', '把关键命令整理成清单');
  else if (/shop|taobao|tmall|jd|amazon|product|item|mall/.test(key)) list.push('这个商品的价格和规格是什么？', '页面上有哪些优惠信息？');
  else if (/news|article|blog|zhihu|weixin|medium/.test(key)) list.push('用三句话总结这篇文章', '这篇文章的核心观点是什么？');
  else if (/youtube|bilibili|video|v\./.test(key)) list.push('这个视频页面的简介和要点是什么？');
  else if (page) list.push(`总结${host ? ` ${host}` : '这个页面'}的要点`, '这个页面主要讲了什么？', '提取页面里的关键数据');
  else list.push('我可以让 Agent 做什么？');
  return list.slice(0, 4);
}

// --- data loading ----------------------------------------------------------

async function loadAgents() {
  const result = await request('agents', {});
  state.agents = Array.isArray(result?.agents) ? result.agents : [];
  state.defaultCwd = result?.defaultCwd ?? '';
  let saved = null;
  try { saved = localStorage.getItem(agentKey); } catch { /* No saved choice. */ }
  const preferred = state.agents.find(agent => agent.id === saved) ?? state.agents.find(agent => agent.id === state.agentId) ?? state.agents[0];
  state.agentId = preferred?.id ?? '';
  if (!state.cwd || !state.agents.some(agent => agent.id === state.agentId)) state.cwd = preferred?.cwd || state.defaultCwd || '';
}

async function sweepSessions(discover = false) {
  const { agentId, cwd } = state;
  const browserId = context.state.browserId;
  const local = await request('sessions', { localOnly: true, browserId });
  state.allSessions = local.sessions;
  // Opening the sidebar must not spawn unrelated agents or download npx packages.
  if (!discover || !agentId) return;
  const result = await request('sessions', { agentId, cwd, browserId });
  if (state.agentId !== agentId || state.cwd !== cwd) return;
  const merged = new Map(state.allSessions.map(s => [s.sessionId, s]));
  for (const s of result.sessions) merged.set(s.sessionId, s);
  state.allSessions = [...merged.values()].sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')));
  if (result.error) fail(result.error, '查询 Agent 历史失败：');
}

function sessionsForCurrent() {
  return state.allSessions.filter(session =>
    (!state.agentId || session.agentId === state.agentId)
    && (!state.cwd || !session.cwd || session.cwd === state.cwd));
}

function taskGroups() {
  const groups = new Map();
  for (const page of context.state.pages) {
    const task = page.task;
    if (!task) continue;
    const key = JSON.stringify([task.sessionId, task.taskId]);
    if (!groups.has(key)) groups.set(key, { taskId: task.taskId, sessionId: task.sessionId, pages: [] });
    groups.get(key).pages.push(page);
  }
  return [...groups.values()];
}

function taskLink(group) {
  const id = group.sessionId;
  if (!id) return { kind: 'none', label: '未关联会话，仅显示任务' };
  if (state.session?.sessionId === id) return { kind: 'current', label: '属于当前会话' };
  const known = state.allSessions.find(session => session.sessionId === id);
  if (known) return { kind: 'session', label: `属于会话「${known.title || id.slice(0, 8)}」`, session: known };
  return { kind: 'none', label: '无法匹配会话，仅显示任务' };
}

// --- session lifecycle -----------------------------------------------------

function adoptSession(result, meta, carry = false) {
  const history = result?.history ?? [];
  const carried = carry ? transcript.snapshotPermissions() : [];
  const fresh = !carry || history.length > 0 || !transcript.hasContent();
  if (fresh) {
    transcript.clear();
    transcript.applyHistory(history);
    transcript.restorePermissions(carried);
  } else {
    transcript.note('已重新连接，等待新的消息。');
  }
  state.session = {
    sessionId: result?.sessionId ?? meta.sessionId,
    agentId: meta.agentId ?? state.agentId,
    cwd: meta.cwd ?? state.cwd,
    title: result.title ?? meta.title ?? '',
  };
  state.running = !!result?.running;
  state.configOptions = result?.configOptions ?? [];
  state.modes = result?.modes ?? null;
  transcript.setPermissions(result?.permissions ?? []);
  return fresh;
}

async function joinSession(meta) {
  if (!meta?.sessionId || joining || (state.busy && meta.sessionId !== state.session?.sessionId)) return;
  state.banner = null;
  joining = { sessionId: meta.sessionId, events: [] };
  let result;
  try {
    result = await request('join', {
      agentId: meta.agentId ?? state.agentId,
      cwd: meta.cwd ?? state.cwd,
      browserId: context.state.browserId,
      sessionId: meta.sessionId,
      replay: true,
    });
  } catch (error) {
    joining = null;
    return fail(error, '接续会话失败：');
  }
  const buffered = joining.events.filter(event => event.sessionId === result?.sessionId);
  joining = null;
  adoptSession(result, meta, state.session?.sessionId === result?.sessionId);
  state.agentId = state.session.agentId;
  state.cwd = state.session.cwd;
  panels.close();
  transcript.applyBuffered(buffered.map(event => event.update));
  state.candidates = [];
  render();
  announce('已接续会话');
}

async function newSession() {
  if (joining || state.busy) return;
  await context.refresh().catch(() => {});
  context.state.shared = [];
  if (context.state.sharing) context.lockActive();
  state.banner = null;
  joining = null;
  state.session = null;
  state.running = false;
  state.configOptions = [];
  state.modes = null;
  state.commands = [];
  state.usage = null;
  state.candidates = [];
  transcript.clear();
  panels.close();
  render();
  $('input').focus();
}

async function ensureSession() {
  if (state.session) return state.session;
  if (!state.agentId) throw Error('没有可用的 Agent。');
  joining = { sessionId: null, events: [] };
  let result;
  try {
    result = await request('new', {
      agentId: state.agentId,
      cwd: state.cwd || state.defaultCwd || undefined,
      browserId: context.state.browserId,
    });
  } catch (error) {
    joining = null;
    throw error;
  }
  const sessionId = result?.sessionId;
  const buffered = joining.events.filter(event => event.sessionId === sessionId);
  joining = null;
  adoptSession(result, { agentId: state.agentId, cwd: state.cwd });
  transcript.applyBuffered(buffered.map(event => event.update));
  render();
  return state.session;
}

// --- sending ---------------------------------------------------------------

async function send() {
  if (joining || isRunning()) return;
  const input = $('input');
  const text = input.value.trim();
  if (!text) return;
  if (context.missingCount()) return fail('有分享的网页已关闭，请先移除或重新选择。');
  if (context.state.selectionOnly && !context.selectedPages().length) return fail('请先选择要分享的标签页。');
  state.busy = true;
  render();
  let session;
  try {
    session = await ensureSession();
  } catch (error) {
    state.busy = false;
    return fail(error, '无法开始会话：');
  }
  const pages = context.selectedPages();
  let blocks = [];
  if (pages.length) {
    try {
      blocks = (await readContext(pages, context.state.selectionOnly)) ?? [];
    } catch (error) {
      state.busy = false;
      return fail(error, '读取网页内容失败：');
    }
  }
  if (input.value.trim() === text) input.value = '';
  autoGrow();
  transcript.addPendingUser(text);
  state.banner = null;
  render();
  try {
    const result = await request('prompt', {
      sessionId: session.sessionId,
      prompt: [{ type: 'text', text }, ...blocks],
      browserId: context.state.browserId,
      pageIds: blocks.map(block => block._meta?.pageId).filter(Boolean),
    });
    if (result?.stopReason === 'cancelled') transcript.note('已停止这次回答。');
    else if (result?.stopReason === 'refusal') transcript.note('Agent 拒绝了这次请求。');
    else if (result?.stopReason === 'max_tokens') transcript.note('回答已达到长度上限。');
  } catch (error) {
    transcript.note(`发送失败：${error.message}`, 'error');
  } finally {
    state.busy = false;
    transcript.seal();
    render();
  }
}

async function cancel() {
  if (!state.session) return;
  try {
    await request('cancel', { sessionId: state.session.sessionId });
  } catch (error) {
    fail(error, '取消失败：');
  }
}

function answerPermission(requestId, option) {
  return request('permission', {
    sessionId: state.session?.sessionId,
    requestId,
    outcome: { outcome: 'selected', optionId: option.optionId },
  });
}

async function setConfig(configId, value) {
  const sessionId = state.session?.sessionId;
  if (!sessionId) return;
  const options = state.configOptions ?? [];
  const target = options.find(option => option.id === configId);
  const previous = target?.currentValue;
  if (target) target.currentValue = value;
  render();
  try {
    await request('config', { sessionId, configId, value });
  } catch (error) {
    if (target) target.currentValue = previous;
    fail(error, '更新配置失败：');
  }
}

async function setMode(modeId) {
  const sessionId = state.session?.sessionId;
  if (!sessionId || !state.modes) return;
  const previous = state.modes.currentModeId;
  state.modes = { ...state.modes, currentModeId: modeId };
  render();
  try {
    await request('mode', { sessionId, modeId });
  } catch (error) {
    state.modes = { ...state.modes, currentModeId: previous };
    fail(error, '切换模式失败：');
  }
}

async function taskAction({ taskId, sessionId, action, paused, pageId }) {
  const payload = {
    browserId: context.state.browserId,
    sessionId: sessionId || state.session?.sessionId || '',
    taskId,
    action,
  };
  if (paused !== undefined) payload.paused = paused;
  if (pageId) payload.pageId = pageId;
  try {
    await request('task', payload);
    state.banner = null;
  } catch (error) {
    state.banner = { text: `任务操作失败：${error.message}`, tone: 'error' };
  }
  try { await context.refresh(); } catch { /* Keep the last known page list. */ }
  render();
}

// --- events ----------------------------------------------------------------

function onMeta(kind, payload) {
  if (kind === 'mode') {
    if (state.modes) state.modes = { ...state.modes, currentModeId: payload };
  } else if (kind === 'config') state.configOptions = payload ?? [];
  else if (kind === 'commands') state.commands = payload ?? [];
  else if (kind === 'info') {
    if (state.session && payload?.title != null) state.session.title = payload.title;
  } else if (kind === 'usage') state.usage = payload;
  render();
}

function onEvent(event) {
  if (!event || typeof event !== 'object') return;
  if (event.type === 'reconnect') { void handleReconnect(); return; }
  if (event.type === 'disconnect') {
    state.connection = 'offline';
    state.banner = { text: '本机 Agent 连接中断，正在重新连接。', tone: 'error' };
    render();
    return;
  }
  const sessionId = event.sessionId;
  if (joining) {
    if (event.type === 'update' && (!joining.sessionId || sessionId === joining.sessionId)) joining.events.push(event);
    return;
  }
  if (!state.session || sessionId !== state.session.sessionId) return;
  if (event.type === 'update') transcript.applyLive(event.update);
  else if (event.type === 'permission') transcript.addPermission({ requestId: event.requestId, toolCall: event.toolCall, options: event.options });
  else if (event.type === 'resolved') transcript.resolvePermission(event.requestId);
  else if (event.type === 'state') {
    state.running = !!event.running;
    if (event.error) state.banner = { text: event.error, tone: 'error' };
    if (!event.running) transcript.seal();
    render();
  }
}

async function handleReconnect() {
  state.connection = 'connected';
  state.banner = null;
  render();
  try {
    await context.refresh();
    await loadAgents();
    await sweepSessions();
    if (state.session) await joinSession({ ...state.session });
  } catch (error) {
    state.connection = 'offline';
    fail(error, '重新连接失败：');
  }
  render();
}

// --- rendering -------------------------------------------------------------

function render() {
  const title = state.session ? (state.session.title || '对话') : '新对话';
  const titleNode = $('sessionTitle');
  if (titleNode.textContent !== title) titleNode.textContent = title;
  const agentId = state.session?.agentId ?? state.agentId;
  const agent = state.agents.find(item => item.id === agentId);
  const meta = [agent?.name, basename(state.session?.cwd || state.cwd)].filter(Boolean).join(' · ');
  const metaNode = $('sessionMeta');
  if (metaNode.textContent !== meta) metaNode.textContent = meta;
  const running = isRunning();
  const key = state.connection === 'offline' ? 'offline' : running ? 'running' : state.connection === 'connected' ? 'connected' : 'loading';
  const labels = { offline: '未连接', running: '执行中', connected: '已连接', loading: '连接中' };
  $('status').dataset.state = key;
  const statusText = $('statusText');
  if (statusText.textContent !== labels[key]) statusText.textContent = labels[key];
  const send = $('send');
  send.classList.toggle('is-running', running);
  send.setAttribute('aria-label', running ? '停止' : '发送');
  send.title = running ? '停止' : '发送';
  send.disabled = running ? false : !$('input').value.trim();
  panels.render();
}

// --- wiring ----------------------------------------------------------------

function wire() {
  const input = $('input');
  input.addEventListener('input', () => {
    autoGrow();
    const caret = input.selectionStart ?? input.value.length;
    if (/(?:^|\s)@$/.test(input.value.slice(0, caret))) {
      input.setRangeText('', caret - 1, caret);
      input.dispatchEvent(new Event('input'));
      panels.open('pages');
      void refreshPages();
    } else if (/^\/\S*$/.test(input.value) && state.commands.length) {
      panels.open('commands');
    } else if (panels.current() === 'commands') {
      panels.close();
    }
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
      event.preventDefault();
      void send();
    }
  });
  $('send').addEventListener('click', () => { void (isRunning() ? cancel() : send()); });
  const refreshPages = () => context.refresh().then(render).catch(error => fail(error, '读取页面失败：'));
  $('atButton').addEventListener('click', () => { panels.toggle('pages'); void refreshPages(); });
  $('agentButton').addEventListener('click', () => panels.toggle('agent'));
  $('configButton').addEventListener('click', async () => {
    if (joining) return;
    try { await ensureSession(); panels.toggle('config'); }
    catch (error) { fail(error, '读取模型失败：'); }
  });
  $('historyButton').addEventListener('click', () => {
    panels.toggle('history');
    if (panels.current() === 'history') void sweepSessions(true).then(render).catch(fail);
  });
  $('tasks').addEventListener('click', () => { panels.toggle('tasks'); void refreshPages(); });
  $('newChat').addEventListener('click', () => { void newSession(); });
  $('selectionToggle').addEventListener('click', () => {
    context.setSelectionOnly(!context.state.selectionOnly);
    render();
  });
  $('theme').addEventListener('click', toggleTheme);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panels.current()) panels.close();
  });
  const brand = $('brand');
  brand.addEventListener('error', () => { brand.hidden = true; });
  systemDark.addEventListener('change', () => applyTheme(theme));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    void context.refresh().then(render).catch(() => {});
  });
  if (extensionApi?.storage?.onChanged) {
    extensionApi.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[themeKey]?.newValue) applyTheme(changes[themeKey].newValue);
    });
  }
}

async function autoAttach() {
  const active = context.activePage();
  const matched = active?.sessions ?? [];
  if (matched.length === 1) await joinSession(matched[0]);
  else state.candidates = matched;
}

async function boot() {
  try { applyTheme(localStorage.getItem(themeKey)); } catch { applyTheme('system'); }
  transcript = createTranscript({
    list: $('messages'), scroller: $('transcript'), empty: $('empty'),
    onPermission: answerPermission, onMeta,
  });
  panels = createPanels({
    elements: {
      sheet: $('sheet'), shared: $('shared'), banner: $('banner'), empty: $('empty'),
      emptyTitle: $('emptyTitle'), emptyHint: $('emptyHint'), suggestions: $('suggestions'),
      candidates: $('candidates'), messages: $('messages'),
      atButton: $('atButton'), selectionToggle: $('selectionToggle'), agentButton: $('agentButton'),
      configButton: $('configButton'), historyButton: $('historyButton'), tasksButton: $('tasks'),
    },
    state, context,
    actions: {
      suggestions, fill,
      refreshPages: () => context.refresh().then(render).catch(error => fail(error, '读取页面失败：')),
      setSharing: value => { context.setSharing(value); render(); },
      togglePage: page => { context.togglePage(page); render(); },
      removePage: key => { context.removePage(key); render(); },
      setAgent: id => {
        const agent = state.agents.find(item => item.id === id);
        if (!agent) return;
        state.agentId = id;
        state.cwd = agent.cwd || state.defaultCwd || '';
        try { localStorage.setItem(agentKey, id); } catch { /* Choice is optional. */ }
        render();
      },
      setCwd: value => { state.cwd = value.trim(); render(); },
      newSession: () => { void newSession(); },
      joinSession: session => { void joinSession(session); },
      refreshSessions: () => sweepSessions(true).then(render).catch(error => fail(error, '读取会话失败：')),
      sessionsForCurrent,
      setConfig: (configId, value) => { void setConfig(configId, value); },
      setMode: modeId => { void setMode(modeId); },
      taskGroups, taskLink, taskAction,
    },
  });
  wire();
  render();

  try { subscribe(onEvent); } catch (error) { fail(error, '订阅更新失败：'); }

  try {
    await context.refresh();
    state.connection = 'connected';
  } catch (error) {
    state.connection = 'offline';
    fail(error, '连接本机服务失败：');
  }
  render();
  try {
    await loadAgents();
    await sweepSessions();
    await autoAttach();
  } catch (error) {
    fail(error, '读取 Agent 失败：');
  }
  if (extensionApi?.storage?.local?.get) {
    Promise.resolve(extensionApi.storage.local.get(themeKey)).then(saved => applyTheme(saved?.[themeKey])).catch(() => {});
  }
  render();
  autoGrow();
  root.dataset.ready = '';
}

void boot().catch(error => {
  const banner = $('banner');
  if (!banner) return;
  banner.hidden = false;
  banner.dataset.tone = 'error';
  banner.textContent = `侧栏初始化失败：${error?.message ?? error}`;
});
