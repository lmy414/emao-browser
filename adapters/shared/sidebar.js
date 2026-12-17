import { tr, localizePage } from './i18n.js';
// Mori sidebar: one conversation with a locally selected Agent, plus the shared page context.
import { request, subscribe, getPages, readContext } from './sidebar-api.js';
import { basename, hostOf, icon } from './sidebar-dom.js';
import { categoryOf, choices, enabledAgents } from './agent-options.js';
import { sessionOptions } from './sidebar-config.js';
import { createAttachments } from './sidebar-attachments.js';
import { createContext } from './sidebar-context.js';
import { createPanels } from './sidebar-panels.js';
import { createTranscript } from './sidebar-transcript.js';
import { createTheme } from './theme.js';
import { createPicker } from './sidebar-picker.js';
import { createWorkspace } from './sidebar-workspace.js';

const $ = id => document.getElementById(id);
const root = document.documentElement;
const extensionApi = globalThis.browser ?? globalThis.chrome;
const theme = createTheme(extensionApi);
const selectors = { model: $('configButton'), thought_level: $('effortButton'), mode: $('modeButton') };
const storage = extensionApi?.storage?.local;
const preferenceKeys = ['autoQuote', 'emaoDefaultAgent', 'emaoDisabledAgents', 'emaoAgentRevision', 'emaoDefaults', 'emaoCatalogs', 'emaoToolDisplay',
  'emaoFontSize', 'emaoDensity', 'emaoSharePage', 'emaoFavorites', 'emaoRecent', 'paused'];
let prefs = {};

const state = {
  agents: [],
  installed: [],
  defaultCwd: '',
  agentId: '',
  cwd: '',
  allSessions: [],
  session: null, // { sessionId, agentId, cwd, title }
  candidates: [],
  running: false,
  busy: false,
  configuring: false,
  favorites: [], recent: [], modelSearch: '',
  promptCapabilities: {},
  connection: 'loading',
  configOptions: [],
  modes: null,
  commands: [],
  usage: null,
  banner: null,
};

let joining = null; // { sessionId, events } while a join or reconnect replay is in flight
let panels = null;
let transcript = null;
let attachments, carriedText = '', queuedText = '', started, ticker, historyRequest = 0;
let preparing = false, cancelRequested = false;
let preparationStep = '';
const pendingApprovals = new Set();
const context = createContext({ getPages });
let picker;
const workspace = createWorkspace({ api: extensionApi, state, context, fail, preview: showPreview,
  container: $('workspace'), button: $('spaceButton') });
state.workspaces = workspace.records;
state.onUnlink = render;

function applyPreferences() {
  root.dataset.density = prefs.emaoDensity || 'normal';
  $('pauseNotice').hidden = !prefs.paused;
  root.style.setProperty('--message-size', `${Math.min(18, Math.max(13, Number(prefs.emaoFontSize) || 14))}px`);
}

function storeForAgent(key, value) {
  prefs[key] = { ...prefs[key], [state.agentId]: value };
  storage?.set({ [key]: prefs[key] }).catch(error => fail(error, tr('偏好保存失败：')));
}

function loadDraftOptions() {
  const id = state.agentId;
  const defaults = prefs.emaoDefaults?.[id];
  const cached = prefs.emaoCatalogs?.[id];
  state.configOptions = Array.isArray(cached) ? cached.map(o => ({ ...o, currentValue: defaults?.[categoryOf(o)] })) : [];
  state.favorites = Array.isArray(prefs.emaoFavorites?.[id]) ? prefs.emaoFavorites[id] : [];
  state.recent = Array.isArray(prefs.emaoRecent?.[id]) ? prefs.emaoRecent[id] : [];
}

function cacheOptions() {
  if (!state.session) return;
  const options = sessionOptions(state).filter(o => Object.hasOwn(selectors, categoryOf(o)));
  // Never cache agent metadata, commands, credentials or a conversation's current selection.
  const clean = options.map(({ id, name, type, category, options }) => ({ id, name, type, category,
    options: options?.map(({ name, value, options }) => ({ name, value, options: options?.map(({ name, value }) => ({ name, value })) })) }));
  if (JSON.stringify(clean) !== JSON.stringify(prefs.emaoCatalogs?.[state.agentId])) storeForAgent('emaoCatalogs', clean);
}

function settings() {
  extensionApi.runtime.openOptionsPage().catch(error => fail(error, tr('打开设置失败：')));
}

function showPreview(title, text, image) {
  $('previewImage').hidden = !image;
  if (image) $('previewImage').src = image;
  else $('previewImage').removeAttribute('src');
  $('previewTitle').textContent = title;
  $('previewText').textContent = text;
  $('preview').showModal();
}

async function preview(entry) {
  try {
    const [block] = await readContext([entry], context.state.selectionOnly);
    const { title, url, text } = JSON.parse(block.text.slice(block.text.indexOf('\n') + 1));
    showPreview(title || tr('网页预览'), `${url}\n\n${text || tr('没有可读文字')}`);
  } catch (error) { fail(error, tr('预览失败：')); }
}

// --- helpers ---------------------------------------------------------------

function fail(error, prefix = '') {
  const message = error?.message ?? String(error ?? tr('未知错误'));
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
  input.style.height = `${Math.min(input.scrollHeight, 148)}px`;
  updateSend();
}

function updateSend() {
  const hasText = !!$('input').value.trim();
  $('send').disabled = state.configuring || (!!joining && !preparing) || (!isRunning() && (!state.agentId || (!hasText && !attachments?.count() && !picker?.count())));
  $('queue').hidden = !isRunning() || !hasText || !!queuedText || preparing || !!attachments?.count();
}

function fill(text) {
  const input = $('input');
  input.value = text;
  autoGrow();
  input.focus();
}

function suggestions(pages, page) {
  const list = [];
  if (context.state.selectionOnly) list.push(tr('总结我选中的文字'));
  if (pages.length > 1) {
    list.push(tr('比较这些页面的异同'), tr('汇总这些页面的要点'));
  }
  const host = page ? hostOf(page.url) : '';
  const title = page?.title ?? '';
  const key = `${host} ${title}`.toLowerCase();
  if (/github|gitlab|gitee|codeberg/.test(key)) list.push(tr('这个仓库的说明文档讲了什么？'), tr('列出仓库里最近更新的内容'));
  else if (/docs|developer|readthedocs|wiki|mdn|reference/.test(key)) list.push(tr('概括这篇文档的步骤'), tr('把关键命令整理成清单'));
  else if (/shop|taobao|tmall|jd|amazon|product|item|mall/.test(key)) list.push(tr('这个商品的价格和规格是什么？'), tr('页面上有哪些优惠信息？'));
  else if (/news|article|blog|zhihu|weixin|medium/.test(key)) list.push(tr('用三句话总结这篇文章'), tr('这篇文章的核心观点是什么？'));
  else if (/youtube|bilibili|video|v\./.test(key)) list.push(tr('这个视频页面的简介和要点是什么？'));
  else if (page) list.push(tr('总结{0}的要点', host ? (root.lang === 'en' ? host : ` ${host}`) : tr('这个页面')), tr('这个页面主要讲了什么？'), tr('提取页面里的关键数据'));
  else list.push(tr('我可以让 Agent 做什么？'));
  return list.slice(0, 4);
}

// --- data loading ----------------------------------------------------------

let scanNumber = 0;
async function loadAgents() {
  const scan = ++scanNumber;
  const result = await request('agents', {});
  if (scan !== scanNumber) return;
  state.installed = Array.isArray(result?.agents) ? result.agents : [];
  state.defaultCwd = result?.defaultCwd ?? '';
  syncAgents();
}

function syncAgents(reset = false) {
  state.agents = enabledAgents(state.installed, prefs.emaoDisabledAgents);
  state.defaultAgent = state.agents.find(a => a.id === prefs.emaoDefaultAgent)?.id ?? state.agents[0]?.id;
  if (state.session || state.busy || joining) return;
  const preferred = (!reset && state.agents.find(a => a.id === state.agentId)) || state.agents.find(a => a.id === state.defaultAgent);
  if (preferred?.id !== state.agentId) state.cwd = preferred?.cwd || state.defaultCwd || '';
  state.agentId = preferred?.id ?? '';
  loadDraftOptions();
}

async function sweepSessions(discover = false, cursor) {
  const generation = ++historyRequest;
  const { agentId, cwd } = state;
  const browserId = context.state.browserId;
  state.discovering = discover;
  try {
    if (!cursor) {
      const local = await request('sessions', { localOnly: true, browserId });
      if (generation !== historyRequest) return;
      state.allSessions = local.sessions;
      state.cursor = null;
      render();
    }
    if (!discover || !state.agents.some(a => a.id === agentId)) return;
    const result = await request('sessions', { agentId, cwd, browserId, cursor });
    if (generation !== historyRequest || state.agentId !== agentId || state.cwd !== cwd) return;
    const merged = new Map(state.allSessions.map(s => [s.sessionId, s]));
    for (const s of result.sessions) merged.set(s.sessionId, s);
    state.allSessions = [...merged.values()].sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')));
    state.cursor = result.nextCursor;
    if (result.error) fail(result.error, tr('查询 Agent 历史失败：'));
  } finally {
    if (generation === historyRequest) { state.discovering = false; render(); }
  }
}

async function organize(session, changes) {
  try {
    const updated = await request('organize', { sessionId: session.sessionId, browserId: context.state.browserId, ...changes });
    updateSessionInfo(updated);
  } catch (error) { fail(error, tr('更新会话失败：')); }
}

function updateSessionInfo(updated) {
  state.allSessions = state.allSessions.map(s => s.sessionId === updated.sessionId ? { ...s, ...updated } : s);
  if (state.session?.sessionId === updated.sessionId) Object.assign(state.session, updated);
  render();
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
  if (!id) return { kind: 'none', label: tr('未关联会话，仅显示任务') };
  if (state.session?.sessionId === id) return { kind: 'current', label: tr('属于当前会话') };
  const known = state.allSessions.find(session => session.sessionId === id);
  if (known) return { kind: 'session', label: tr('属于会话「{0}」', known.title || id.slice(0, 8)), session: known };
  return { kind: 'none', label: tr('无法匹配会话，仅显示任务') };
}

// --- session lifecycle -----------------------------------------------------

function adoptSession(result, meta, carry = false) {
  const history = result?.history ?? [];
  state.commands = [];
  state.usage = null;
  state.agentId = result.agentId || meta.agentId || state.agentId;
  state.cwd = result.cwd || meta.cwd || state.cwd;
  state.session = null;
  loadDraftOptions();
  const carried = carry ? transcript.snapshotPermissions() : [];
  const fresh = !carry || history.length > 0 || !transcript.hasContent();
  if (fresh) {
    transcript.clear({ keepUnsent: carry || result.draft });
    transcript.applyHistory(history);
    transcript.restorePermissions(carried);
  } else {
    transcript.note(tr('已重新连接，等待新的消息。'));
  }
  state.session = {
    sessionId: result?.sessionId ?? meta.sessionId,
    agentId: state.agentId, cwd: state.cwd, draft: result.draft, alias: result.alias,
    title: result.title ?? meta.title ?? '',
  };
  state.running = !!result?.running;
  state.configOptions = result?.configOptions ?? [];
  state.modes = result?.modes ?? null;
  state.promptCapabilities = result.promptCapabilities ?? {};
  pendingApprovals.clear();
  for (const p of result.permissions ?? []) pendingApprovals.add(p.requestId);
  transcript.setPermissions(result?.permissions ?? []);
  cacheOptions();
  return fresh;
}

function playBuffered(buffered) {
  transcript.applyBuffered(buffered.filter(e => e.type === 'update').map(e => e.update));
  for (const event of buffered) if (event.type !== 'update') onEvent(event);
}

async function joinSession(meta) {
  if (!meta?.sessionId || joining || state.configuring || (isRunning() && meta.sessionId !== state.session?.sessionId)) return;
  const reconnect = state.session?.sessionId === meta.sessionId;
  state.banner = null;
  joining = { sessionId: meta.sessionId, events: [] };
  panels.close();
  render();
  if (!reconnect) {
    await workspace.save();
    clearDraft();
    context.state.shared = [];
    context.setSelectionOnly(false);
    transcript.clear();
    state.session = { ...meta, offline: true };
    workspace.draw();
    render();
  }
  const restore = reconnect ? Promise.resolve() : workspace.restore(meta.sessionId);
  if (!reconnect) void request('preview', { sessionId: meta.sessionId, browserId: context.state.browserId }).then(({ history }) => {
    if (state.session?.sessionId === meta.sessionId && state.session.offline && history.length) transcript.applyHistory(history);
  }).catch(() => {});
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
    await restore;
    joining = null;
    return fail(error, tr('接续会话失败：'));
  }
  await restore;
  const buffered = joining.events.filter(event => event.sessionId === result?.sessionId);
  joining = null;
  if (!reconnect) {
    if (context.state.sharing && !state.workspaces.has(meta.sessionId)) {
      for (const page of context.state.pages) if (result.pageIds?.includes(page.id)) context.togglePage(page);
    }
  }
  adoptSession(result, meta, reconnect);
  workspace.draw();
  panels.close();
  playBuffered(buffered);
  state.candidates = [];
  render();
  announce(tr('已接续会话'));
}

function clearDraft() {
  picker?.clear();
  carriedText = queuedText = '';
  attachments.clear();
  $('input').value = '';
  autoGrow();
}

async function newSession(agent, cwd, carry = false) {
  if (joining || isRunning() || state.configuring) return;
  const text = carry ? transcript.contextText() : '';
  const previous = state.session;
  joining = { events: [] };
  await workspace.save();
  await workspace.leave().catch(fail);
  panels.close();
  render();
  await context.refresh().catch(() => {});
  if (previous) await request('detach', { sessionId: previous.sessionId }).catch(() => {});
  clearDraft();
  carriedText = text;
  const preferred = agent || state.agents.find(a => a.id === state.defaultAgent);
  state.agentId = preferred?.id ?? '';
  state.cwd = cwd || preferred?.cwd || state.defaultCwd;
  context.state.shared = [];
  context.setSelectionOnly(false);
  context.setSharing(prefs.emaoSharePage !== false);
  state.banner = null;
  joining = null;
  state.session = null;
  state.running = false;
  workspace.draw();
  loadDraftOptions();
  state.modes = null;
  state.commands = [];
  state.usage = null;
  state.candidates = [];
  pendingApprovals.clear();
  transcript.clear();
  render();
  $('input').focus();
}

async function switchAgent(id, cwd, carry) {
  const agent = state.agents.find(a => a.id === id);
  if (!agent || isRunning() || state.configuring || joining) return;
  if (state.agentId === id && state.cwd === (cwd || agent.cwd)) return panels.close();
  if (!state.session) {
    state.agentId = id;
    state.cwd = cwd || agent.cwd || state.defaultCwd;
    loadDraftOptions();
    panels.close(); render();
    return;
  }
  await newSession(agent, cwd, carry);
}

async function ensureSession(override) {
  if (state.session?.offline) {
    await joinSession(state.session);
    if (state.session.offline) throw Error(tr('无法接续原会话，可切换 Agent 并携带历史问答。'));
  }
  if (state.session) return state.session;
  if (!state.agentId) throw Error(tr('没有可用的 Agent。'));
  joining = { sessionId: null, events: [] };
  let result;
  try {
    result = await request('new', {
      draft: true,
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
  playBuffered(buffered);
  const preferences = { ...prefs.emaoDefaults?.[state.agentId], ...override };
  if (override?.model !== undefined && override.model !== prefs.emaoDefaults?.[state.agentId]?.model) delete preferences.thought_level;
  for (const key of ['model', 'thought_level', 'mode']) {
    if (preferences[key] === undefined || preferences[key] === '') continue;
    const option = sessionOptions(state).find(o => categoryOf(o) === key);
    if (!choices(option).some(item => item.value === preferences[key])) {
      throw Error(tr('{0} 已不可用。请核对当前模型和会话配置。', preferences[key]));
    }
    if (option.currentValue !== preferences[key]) {
      await applyOption(option, preferences[key]);
      if (sessionOptions(state).find(o => categoryOf(o) === key)?.currentValue !== preferences[key]) {
        throw Error(tr('Agent 未应用所选配置，请核对后再发送。'));
      }
    }
  }
  render();
  return state.session;
}

// --- sending ---------------------------------------------------------------

async function send(queued = '', retry) {
  if (joining || isRunning() || state.configuring || !state.agentId) return;
  const input = $('input');
  const text = retry?.text || queued || input.value.trim() || (attachments.count() || picker.count() ? tr('请查看附件。') : '');
  if (!text) return;
  if (context.missingCount() || (context.state.selectionOnly && !context.selectedPages().length)) {
    if (queued) restoreQueued();
    return fail(context.missingCount() ? tr('有分享的网页已关闭，请先移除或重新选择。') : tr('请先选择要分享的标签页。'));
  }
  state.busy = preparing = true;
  cancelRequested = false;
  state.banner = null;
  if (queued) queuedText = '';
  else if (!retry) input.value = '';
  autoGrow();
  const echo = transcript.prepareUser(text, retry?.row);
  const step = label => { preparationStep = label; activity(); };
  step(tr('正在准备消息'));
  panels.close();
  attachments.setDisabled(true);
  render();
  let submitted = false;
  let failure;
  try {
    if (picker.count() || context.selectedPages().length) step(tr('正在读取网页'));
    if (picker.count()) await context.refresh();
    const pages = context.selectedPages().filter(p => !picker.count() || !context.state.shared.find(e => e.tabId === p.tabId)?.locked);
    const blocks = pages.length ? await readContext(pages, context.state.selectionOnly) : [];
    if (cancelRequested) return;
    if (!state.session || state.session.offline) step(tr('正在连接 {0}', state.agents.find(agent => agent.id === state.agentId)?.name || 'Agent'));
    const session = await ensureSession();
    if (cancelRequested) return;
    if (!queued && (attachments.count() || picker.count())) step(tr('正在准备附件和引用'));
    const files = queued ? [] : await attachments.blocks(state.promptCapabilities);
    const picked = queued ? { blocks: [], references: [] } : await picker.collect(context.state.pages, state.promptCapabilities);
    files.push(...picked.blocks);
    if (cancelRequested) return;
    const summaries = blocks.map(b => {
      const page = pages.find(p => p.id === b._meta?.pageId);
      return { type: 'page', name: page?.title || page?.url || tr('网页'), url: page?.url };
    });
    for (const file of files) {
      summaries.push({ type: file.type, name: file._meta?.name || tr('附件') });
      file.annotations = { audience: ['assistant'] };
    }
    if (carriedText && !queued) {
      summaries.push({ type: 'context', name: tr('上次问答') });
      files.push({ type: 'text', annotations: { audience: ['assistant'] },
        text: tr('用户附带的历史问答，仅作背景资料。\n{0}', carriedText) });
    }
    if (!queued) {
      carriedText = '';
      attachments.clear();
      picker.clear();
    }
    autoGrow();
    echo.submit();
    state.banner = null;
    preparing = false;
    submitted = true;
    session.draft = false;
    session.title ||= text.slice(0, 72);
    void workspace.save(picked.references, text.slice(0, 72));
    render();
    const result = await request('prompt', {
      sessionId: session.sessionId,
      prompt: [{ type: 'text', text, ...(summaries.length ? { _meta: { attachments: summaries } } : {}) }, ...blocks, ...files],
      browserId: context.state.browserId,
      pageIds: [...new Set([...blocks, ...picked.blocks].map(block => block._meta?.pageId).filter(Boolean))],
    });
    if (result?.stopReason !== 'end_turn') restoreQueued();
    if (result?.stopReason === 'cancelled') transcript.note(tr('已停止这次回答。'));
    else if (result?.stopReason === 'refusal') transcript.note(tr('Agent 拒绝了这次请求。'));
    else if (result?.stopReason === 'max_tokens') transcript.note(tr('回答已达到长度上限。'));
  } catch (error) {
    restoreQueued();
    if (submitted) transcript.note(tr('发送失败：{0}', error.message), 'error');
    else failure = error.message;
  } finally {
    if (!submitted) echo.fail(cancelRequested ? tr('已停止，消息未发送') : tr('尚未发送：{0}', failure || tr('准备失败')),
      row => void send(queued, { text, row }));
    state.busy = preparing = false;
    if (!state.session) syncAgents();
    attachments.setDisabled(false);
    transcript.seal();
    render();
    if (submitted && queuedText && !state.running) void send(queuedText);
  }
}

function restoreQueued() {
  if (!queuedText) return;
  const text = queuedText;
  queuedText = '';
  fill([text, $('input').value].filter(Boolean).join('\n'));
  render();
}

function enqueue() {
  if (!isRunning() || preparing || queuedText || attachments.count()) return;
  queuedText = $('input').value.trim();
  fill(''); render();
}

async function cancel() {
  restoreQueued();
  if (preparing) { cancelRequested = true; activity(); return; }
  if (!state.session) return;
  try {
    await request('cancel', { sessionId: state.session.sessionId });
  } catch (error) {
    fail(error, tr('取消失败：'));
  }
}

function answerPermission(requestId, option) {
  return request('permission', {
    sessionId: state.session?.sessionId,
    requestId,
    outcome: { outcome: 'selected', optionId: option.optionId },
  });
}

async function applyOption(option, value) {
  const sessionId = state.session.sessionId;
  if (option.legacy) await request('mode', { sessionId, modeId: value });
  else {
    const result = await request('config', { sessionId, configId: option.id, value });
    if (result.configOptions) state.configOptions = result.configOptions;
  }
  cacheOptions();
}

async function configure(option, value) {
  if (isRunning() || joining || state.configuring) return;
  state.configuring = true;
  state.banner = null;
  const key = option && categoryOf(option);
  const previous = sessionOptions(state).find(o => categoryOf(o) === 'thought_level')?.currentValue;
  render();
  try {
    if (!state.session) await ensureSession(option ? { [key]: value } : undefined);
    else if (option && option.currentValue !== value) await applyOption(option, value);
    if (option) {
      const actual = sessionOptions(state).find(o => o.id === option.id);
      if (actual?.currentValue !== value) throw Error(tr('Agent 未确认所选值，已显示当前配置。'));
      if (key === 'model') {
        state.recent = [value, ...state.recent.filter(v => v !== value)].slice(0, 5);
        storeForAgent('emaoRecent', state.recent);
        const current = sessionOptions(state).find(o => categoryOf(o) === 'thought_level')?.currentValue;
        if (previous !== undefined && current !== previous) state.banner = { tone: 'info', text: tr('新模型已生效，思考等级已随模型更新。') };
      }
      panels.close();
    }
  } catch (error) {
    panels.close(); fail(error, tr('更新配置失败：'));
  } finally {
    state.configuring = false;
    render();
    if (panels.current()) $('sheet').querySelector('input[type=search]')?.focus();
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
    state.banner = { text: tr('任务操作失败：{0}', error.message), tone: 'error' };
  }
  try { await context.refresh(); } catch { /* Keep the last known page list. */ }
  render();
}

// --- events ----------------------------------------------------------------

function onMeta(kind, payload) {
  if (kind === 'mode') {
    if (state.modes) state.modes = { ...state.modes, currentModeId: payload };
  } else if (kind === 'config') {
    state.configOptions = payload ?? [];
    cacheOptions();
  }
  else if (kind === 'commands') state.commands = payload ?? [];
  else if (kind === 'info') {
    if (state.session && !state.session.alias && payload?.title != null) state.session.title = payload.title;
  } else if (kind === 'usage') state.usage = payload;
  render();
}

function onEvent(event) {
  if (!event || typeof event !== 'object') return;
  if (event.type === 'reconnect') { void handleReconnect(); return; }
  if (event.type === 'disconnect') {
    restoreQueued();
    state.connection = 'offline';
    state.banner = { text: tr('本机 Agent 连接中断，正在重新连接。'), tone: 'error' };
    render();
    return;
  }
  const sessionId = event.sessionId;
  if (joining) {
    if (!joining.sessionId || sessionId === joining.sessionId) joining.events.push(event);
    return;
  }
  if (!state.session || sessionId !== state.session.sessionId) return;
  if (event.type === 'update') transcript.applyLive(event.update);
  else if (event.type === 'metadata') updateSessionInfo(event.session);
  else if (event.type === 'permission') {
    pendingApprovals.add(event.requestId);
    transcript.addPermission({ requestId: event.requestId, toolCall: event.toolCall, options: event.options });
    render();
  } else if (event.type === 'resolved') {
    pendingApprovals.delete(event.requestId);
    transcript.resolvePermission(event.requestId, undefined, event.choice);
    render();
  }
  else if (event.type === 'state') {
    state.running = !!event.running;
    if (event.disconnected) {
      state.session.offline = true;
      const disconnected = state.session;
      setTimeout(() => {
        if (state.session === disconnected && disconnected.offline && !joining && !isRunning()) void joinSession(disconnected);
      }, 2500);
    }
    if (event.error) { restoreQueued(); state.banner = { text: event.error, tone: 'error' }; }
    if (!event.running) {
      transcript.seal();
      void context.refresh().then(() => { render(); return workspace.save(); }).catch(() => {});
      if (queuedText && !state.busy) void send(queuedText);
    }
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
    fail(error, tr('重新连接失败：'));
  }
  render();
}

// --- rendering -------------------------------------------------------------

function activity() {
  const running = isRunning();
  if (running && !ticker) { started = Date.now(); ticker = setInterval(activity, 1000); }
  else if (!running && ticker) { clearInterval(ticker); ticker = null; }
  const parts = [];
  const progress = $('progress');
  progress.hidden = !running;
  if (running) {
    const label = pendingApprovals.size ? tr('等待确认') : preparing ? (cancelRequested ? tr('正在停止') : preparationStep) : tr('执行中');
    const status = progress.querySelector('span');
    if (status.textContent !== label) status.textContent = label;
    progress.querySelector('time').textContent = tr('{0} 秒', Math.floor((Date.now() - started) / 1000));
  } else if (joining || state.configuring) parts.push(tr('正在连接 Agent…'));
  const usage = state.usage;
  if (usage?.size) parts.push(tr('上下文 {0}%', Math.round(100 * usage.used / usage.size)));
  if (usage?.cost) parts.push(`${usage.cost.amount} ${usage.cost.currency}`);
  const node = $('activity');
  node.hidden = !parts.length && !queuedText;
  node.title = usage?.size ? `${usage.used} / ${usage.size} tokens` : '';
  node.textContent = parts.join(' · ');
  if (queuedText) {
    const undo = document.createElement('button');
    undo.textContent = tr('撤回排队消息'); undo.title = queuedText;
    undo.onclick = restoreQueued;
    node.append(undo);
  }
}

function render() {
  const title = state.session && !state.session.draft ? (state.session.title || tr('对话')) : 'Mori';
  const titleNode = $('sessionTitle');
  if (titleNode.textContent !== title) titleNode.title = titleNode.textContent = title;
  const meta = basename(state.session?.cwd || state.cwd);
  const metaNode = $('sessionMeta');
  if (metaNode.textContent !== meta) metaNode.textContent = meta;
  const running = isRunning();
  activity();
  $('carried').hidden = !carriedText;
  for (const id of ['shared','references','carried']) $(id).inert = preparing;
  $('taskCount').textContent = tr('任务页 {0}', context.state.pages.filter(p => p.task).length);
  for (const id of ['newChat', 'historyButton', 'agentButton']) $(id).disabled = running || !!joining || state.configuring;
  for (const id of ['pickElement', 'atButton', 'selectionToggle']) $(id).disabled = preparing || !!joining;
  const key = state.connection === 'offline' ? 'offline' : running ? 'running' : state.connection === 'connected' ? 'connected' : 'loading';
  const labels = { offline: '未连接', running: '执行中', connected: '已连接', loading: '连接中' };
  $('status').dataset.state = key;
  $('status').title = tr(labels[key]);
  const statusText = $('statusText');
  if (statusText.textContent !== tr(labels[key])) statusText.textContent = tr(labels[key]);
  const send = $('send');
  send.classList.toggle('is-running', running);
  send.setAttribute('aria-label', running ? tr('停止') : tr('发送'));
  send.title = running ? tr('停止') : tr('发送');
  updateSend();
  panels.render();
}

// --- wiring ----------------------------------------------------------------

function wire() {
  const input = $('input');
  input.addEventListener('input', event => {
    autoGrow();
    if (preparing || MoriTone.isImeComposingEvent(event)) return;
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
    if (event.key === 'Enter' && !event.shiftKey && !MoriTone.isImeComposingEvent(event)) {
      event.preventDefault();
      if (isRunning()) enqueue();
      else void send();
    }
  });
  $('send').addEventListener('click', () => { void (isRunning() ? cancel() : send()); });
  $('queue').addEventListener('click', enqueue);
  $('dropContext').addEventListener('click', () => { carriedText = ''; render(); });
  $('viewContext').addEventListener('click', () => showPreview(tr('上次问答'), carriedText));
  $('settings').addEventListener('click', settings);
  $('resumeBrowser').addEventListener('click', async () => {
    try {
      const result = await extensionApi.runtime.sendMessage({ type: 'setPaused', paused: false });
      if (result?.error) throw Error(result.error);
    } catch (error) { fail(error, tr('恢复网页操作失败：')); }
  });
  const refreshPages = () => context.refresh().then(render).catch(error => fail(error, tr('读取页面失败：')));
  $('atButton').addEventListener('click', () => { panels.toggle('pages'); void refreshPages(); });
  $('agentButton').addEventListener('click', () => { panels.toggle('agent'); void loadAgents().then(render).catch(fail); });
  for (const [key, button] of Object.entries(selectors)) {
    button.append(icon('down'));
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', () => panels.toggle(key));
  }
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
  document.addEventListener('pointerdown', event => {
    if (panels.current() && !$('sheet').contains(event.target) && !event.target.closest('[aria-controls=sheet]')) panels.close();
  });
  MoriTone.createShortcut({ bindings: [{ combo: 'Escape', allowInEditable: true,
    when: () => !!panels.current() && !document.querySelector('dialog[open]'), handler: panels.close }] });
  const brand = $('brand');
  brand.addEventListener('error', () => { brand.hidden = true; });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    void Promise.all([context.refresh(), loadAgents()]).then(render).catch(() => {});
  });
  if (extensionApi?.storage?.onChanged) {
    extensionApi.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !preferenceKeys.some(k => changes[k])) return;
      for (const key of preferenceKeys) if (changes[key]) prefs[key] = changes[key].newValue;
      if (changes.emaoDefaultAgent || changes.emaoDisabledAgents) syncAgents(!!changes.emaoDefaultAgent);
      if (changes.emaoAgentRevision) void loadAgents().then(render).catch(fail);
      if (!state.session) loadDraftOptions();
      if (changes.emaoToolDisplay) transcript.refreshTools();
      if (changes.autoQuote) picker.sync();
      applyPreferences(); render();
    });
  }
}

async function autoAttach() {
  const enabled = s => !s.archived && state.agents.some(a => a.id === s.agentId);
  const last = state.allSessions.find(s => s.sessionId === workspace.last() && enabled(s));
  if (last) return joinSession(last);
  const active = context.activePage();
  const related = state.allSessions.filter(s => enabled(s) && state.workspaces.get(s.sessionId)?.pages.some(p => p.url === active?.url));
  if (related.length) { state.candidates = related; return; }
  if (workspace.last() === null) return;
  const matched = (active?.sessions ?? []).filter(enabled);
  if (matched.length === 1) await joinSession(matched[0]);
  else state.candidates = matched;
}

async function boot() {
  await localizePage(extensionApi, () => {
    if (!panels) return;
    attachments.render();
    workspace.draw();
    picker.draw();
    transcript.refreshLanguage();
    panels.refreshLanguage();
    render();
  }, fail);
  if (storage) prefs = await storage.get(preferenceKeys).catch(() => ({}));
  await theme.ready;
  applyPreferences();
  context.setSharing(prefs.emaoSharePage !== false);
  attachments = createAttachments({ button: $('attach'), container: $('attachments'), input: $('input'),
    onChange: updateSend, onError: e => fail(e, tr('附件：')) });
  transcript = createTranscript({
    list: $('messages'), scroller: $('transcript'), empty: $('empty'), latest: $('latest'), outgoing: $('outgoing'),
    onPermission: answerPermission, onMeta,
    getToolDisplay: () => prefs.emaoToolDisplay || 'auto',
    onEdit: text => fill(text),
    onRetry: text => {
      if (isRunning() || $('input').value.trim() || attachments.count()) return fail(tr('请先处理当前消息。'));
      fill(text); void send();
    },
  });
  panels = createPanels({
    elements: {
      sheet: $('sheet'), shared: $('shared'), banner: $('banner'), empty: $('empty'),
      emptyTitle: $('emptyTitle'), emptyHint: $('emptyHint'), suggestions: $('suggestions'),
      candidates: $('candidates'), messages: $('messages'), outgoing: $('outgoing'),
      atButton: $('atButton'), selectionToggle: $('selectionToggle'), agentButton: $('agentButton'),
      selectors, historyButton: $('historyButton'), tasksButton: $('tasks'),
    },
    state, context,
    actions: {
      suggestions, fill, preview, settings, switchAgent, configure, organize,
      selectDirectory: async cwd => {
        const result = await extensionApi.runtime.sendNativeMessage('com.emaostudio.browser', { action: 'manage_agents', operation: 'selectDirectory', cwd });
        if (!result?.ok) throw Error(result?.error || tr('无法读取所选文件夹。'));
        return result.cwd;
      },
      favorite: value => {
        state.favorites = state.favorites.includes(value) ? state.favorites.filter(v => v !== value) : [...state.favorites, value];
        storeForAgent('emaoFavorites', state.favorites); render();
      },
      refreshPages: () => context.refresh().then(render).catch(error => fail(error, tr('读取页面失败：'))),
      setSharing: value => { context.setSharing(value); render(); void workspace.save(); },
      togglePage: page => { context.togglePage(page); render(); void workspace.save(); },
      removePage: key => { context.removePage(key); render(); void workspace.save(); },
      openWindow: session => workspace.openWindow(session.sessionId).catch(fail),
      removeSession: async session => {
        try {
          if (state.session?.sessionId === session.sessionId) await newSession();
          await request('organize', { sessionId: session.sessionId, browserId: context.state.browserId, remove: true });
          await workspace.remove(session.sessionId);
          await sweepSessions();
        } catch (e) { fail(e); }
      },
      joinSession: session => { void joinSession(session); },
      refreshSessions: cursor => sweepSessions(true, cursor).catch(error => fail(error, tr('读取会话失败：'))),
      taskGroups, taskLink, taskAction,
    },
  });
  picker = createPicker({ api: extensionApi, button: $('pickElement'), bar: $('references'), context,
    prefs: () => prefs, preview: showPreview, fail, changed: updateSend, busy: () => !!joining || preparing });
  wire();
  extensionApi.tabs.onActivated.addListener(async info => {
    if (joining || state.session || !context.state.browserId) return;
    const tab = await extensionApi.tabs.get(info.tabId).catch(() => null);
    if (!tab || joining || state.session || !context.state.pages.some(p => p.tabId === tab.id)) return;
    state.candidates = state.allSessions.filter(s => !s.archived && state.agents.some(a => a.id === s.agentId) && state.workspaces.get(s.sessionId)?.pages.some(p => p.url === tab.url));
    render();
  });
  render();

  try { subscribe(onEvent); } catch (error) { fail(error, tr('订阅更新失败：')); }

  const loading = loadAgents().then(render).catch(error => fail(error, tr('读取 Agent 失败：')));
  try {
    await context.refresh();
    state.connection = 'connected';
  } catch (error) {
    state.connection = 'offline';
    fail(error, tr('连接本机服务失败：'));
  }
  render();
  try {
    await Promise.all([loading, workspace.init(), sweepSessions()]);
    if (!state.session && !joining && !state.busy && !$('input').value) await autoAttach();
  } catch (error) {
    fail(error, tr('读取 Agent 失败：'));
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
  banner.textContent = tr('侧栏初始化失败：{0}', error?.message ?? error);
});
