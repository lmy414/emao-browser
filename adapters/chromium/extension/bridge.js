import { run as legacy, cdp, mouseClick, pressKey, setSignal, setPaused, isPaused } from './legacy.js';
import { tr, watchLanguage, createTabGroups, groupedActions, createOverlayController, createSettingsStore, settingsChanged, createTaskTabs, taskActions, installWorkspaceTabs, warmupPreferences } from './extension-tools.js';

const epoch = crypto.randomUUID(), revisions = new Map(), contexts = new Map(), running = new Map();
const adapter = 'chromium', browserName = navigator.userAgent.includes('Edg/') ? 'Edge' : 'Chrome';
const metadata = { adapter, browserName, identitiesCount: 0, version: chrome.runtime.getManifest().version };
const groups = createTabGroups(chrome), overlay = createOverlayController(chrome, adapter);
const settingsStore = createSettingsStore(chrome, adapter);
// Chromium exposes a single identity, so every page belongs to the same scope.
const taskTabs = createTaskTabs(chrome, { close: tabId => groups.close(tabId) });
installWorkspaceTabs(chrome, groups, taskTabs);
const features = { tabGroups: groups.supported, overlay: true, taskTabs: true };
const menuIds = { settings: 'emao-settings', pause: 'emao-pause', reconnect: 'emao-reconnect' };
let socket, connecting = false, lastError = '', actionError = '', actionErrorTimer, browserId, queue = Promise.resolve(), activeSignal;
export const capabilities = ['status','list_pages','new_page','open','navigate','focus','close_page','reload','snapshot','find','screenshot','click','fill','type','insert_text','clear','clipboard_read','clipboard_write','select','check','upload','hover','press','scroll','wheel','drag','wait','evaluate','handle_dialog','download','download_url','task_end','task_keep','task_pause','task_touch','task_cleanup'];
const pageId = id => `${epoch}:t${id}`;
async function state() {
  await taskTabs.ready();
  const tabs = (await chrome.tabs.query({})).filter(t => !t.url?.startsWith(chrome.runtime.getURL('')));
  return { ...metadata, online: true, paused: isPaused(), identity: 'default', settings: await settingsStore.read(), features, pages: tabs.map(t => { const task = taskTabs.describe(t); return { id: pageId(t.id), tabId: t.id, windowId: t.windowId, title: t.title, url: t.url, revision: revisions.get(t.id) || 0, ...(task && { task }) }; }), activePageId: tabs.find(t => t.active)?.id ? pageId(tabs.find(t => t.active).id) : null };
}
function actionTitle() {
  const detail = actionError || lastError;
  if (detail) return `Mori：${Array.from(detail).slice(0, 160).join('')}`;
  if (isPaused()) return tr('Mori — 网页操作已暂停');
  return tr('Mori — 打开 Agent 侧栏');
}
function badge() {
  const online = socket?.readyState === 1;
  chrome.action.setBadgeText({ text: isPaused() ? tr('停') : online && !actionError ? '' : '!' });
  chrome.action.setBadgeBackgroundColor({ color: isPaused() ? '#6e7781' : actionError || !online ? '#cf222e' : '#6e7781' });
  chrome.action.setTitle({ title: actionTitle() });
}
function reportError(message) {
  actionError = String(message || tr('操作失败'));
  clearTimeout(actionErrorTimer);
  actionErrorTimer = setTimeout(() => { actionError = ''; badge(); }, 8000);
  console.warn('Mori：' + actionError);
  badge();
}
function syncMenus(value = isPaused()) {
  chrome.contextMenus.update(menuIds.pause, { title: value ? tr('恢复此浏览器的网页操作') : tr('暂停此浏览器的网页操作') }, () => void chrome.runtime.lastError);
}
function createMenus() {
  chrome.contextMenus.removeAll(() => {
    void chrome.runtime.lastError;
    const items = [
      { id: menuIds.settings, title: tr('设置'), contexts: ['action'] },
      { id: 'emao-sep', type: 'separator', contexts: ['action'] },
      { id: menuIds.pause, title: isPaused() ? tr('恢复此浏览器的网页操作') : tr('暂停此浏览器的网页操作'), contexts: ['action'] },
      { id: menuIds.reconnect, title: tr('重新连接'), contexts: ['action'] },
    ];
    for (const item of items) chrome.contextMenus.create(item, () => void chrome.runtime.lastError);
    chrome.storage.local.get({ paused: false }).then(({ paused }) => syncMenus(paused), () => {});
  });
}
function openAgentSidebar(tab) {
  try {
    if (!chrome.sidePanel?.open) throw Error(tr('当前浏览器不支持原生侧栏，请更新到新版 Chrome 或 Edge。'));
    if (!Number.isInteger(tab?.windowId)) throw Error(tr('无法确定当前浏览器窗口。'));
    actionError = '';
    const opening = chrome.sidePanel.open({ windowId: tab.windowId });
    if (opening?.catch) opening.catch(error => reportError(tr('无法打开 Agent 侧栏：{0}', error.message)));
    badge();
  } catch (error) { reportError(tr('无法打开 Agent 侧栏：{0}', error.message)); }
}
async function openOptions() {
  try { await chrome.runtime.openOptionsPage(); actionError = ''; badge(); }
  catch (error) { reportError(tr('无法打开设置：{0}', error.message)); }
}
async function togglePaused() {
  try { await setPaused(!isPaused()); syncMenus(); badge(); }
  catch (error) { reportError(tr('切换暂停失败：{0}', error.message)); }
}
function reconnect() { socket?.close(); setTimeout(connect, 100); }
function reconnectFromMenu() {
  actionError = '';
  badge();
  reconnect();
}
globalThis.emaoBrowserStateChanged = () => {
  syncMenus();
  badge();
  if (isPaused()) {
    for (const c of running.values()) c.abort();
    void overlay.disableAll().catch(() => {});
  }
  const ws = socket;
  if (ws?.readyState === 1) void state().then(s => { if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'state', state: s })); }).catch(() => {});
};
async function connect() {
  if (connecting || socket?.readyState <= 1) return;
  connecting = true;
  try {
    const stored = await chrome.storage.local.get(['endpoint', 'browserId']);
    browserId = stored.browserId || `chromium:${crypto.randomUUID()}`;
    await chrome.storage.local.set({ browserId });
    let endpoint;
    try { const r = await chrome.runtime.sendNativeMessage('com.emaostudio.browser', { action: 'endpoint' }); if (!r.ok) throw Error(r.error); endpoint = r; }
    catch (e) { if (!stored.endpoint) throw Error(tr('本地连接未安装：{0}。请运行 scripts/install-native.ps1。', e.message)); endpoint = stored.endpoint; }
    if (!Number.isInteger(endpoint.port) || !/^[a-f0-9]{64}$/.test(endpoint.token)) throw Error(tr('无效连接配置'));
    const ws = new WebSocket(`ws://127.0.0.1:${endpoint.port}/ws/browser?token=${endpoint.token}`); socket = ws;
    const timeout = setTimeout(() => { if (ws.readyState === 0) ws.close(); }, 8000);
    ws.onopen = async () => { clearTimeout(timeout); connecting = false; lastError = ''; badge(); ws.send(JSON.stringify({ type: 'hello', browserId, name: browserName, state: await state(), capabilities,
      preheat: true, ...await warmupPreferences(chrome.storage.local) })); };
    ws.onmessage = event => {
      let m; try { m = JSON.parse(event.data); } catch { return; }
      if (m.type === 'cancel') { running.get(m.id)?.abort(); return; }
      if (m.type !== 'request') return;
      const controller = new AbortController(); running.set(m.id, controller);
      const task = queue.catch(() => {}).then(async () => {
        try { controller.signal.throwIfAborted(); activeSignal=controller.signal; setSignal(controller.signal); const result = await execute(m.args, controller.signal); if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'result', id: m.id, ok: true, result })); }
        catch (e) { if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'result', id: m.id, ok: false, error: e.message })); }
        finally { running.delete(m.id); setSignal(undefined); activeSignal=undefined; }
      }); queue = task;
    };
    ws.onclose = () => { clearTimeout(timeout); connecting = false; if (socket === ws) socket = undefined; for (const c of running.values()) c.abort(); badge(); setTimeout(connect, 1500); };
    ws.onerror = () => { lastError = tr('浏览器服务连接中断'); };
  } catch (e) { connecting = false; socket = undefined; lastError = e.message; badge(); setTimeout(connect, 3000); }
}
chrome.alarms.create('emao-browser-keepalive', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(() => { if (socket?.readyState === 1) socket.send(JSON.stringify({ type: 'ping' })); else connect(); });
chrome.runtime.onStartup.addListener(connect);
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local' || !(changes.emaoDefaultAgent || changes.emaoDisabledAgents || changes.emaoAgentRevision)) return;
  const prefs = await warmupPreferences(chrome.storage.local);
  if (socket?.readyState === 1) socket.send(JSON.stringify({ type: 'preheat', ...prefs }));
});
void watchLanguage(chrome, () => { createMenus(); badge(); });
chrome.action.onClicked.addListener(openAgentSidebar);
chrome.contextMenus.onClicked.addListener(info => {
  if (info.menuItemId === menuIds.settings) void openOptions();
  else if (info.menuItemId === menuIds.pause) void togglePaused();
  else if (info.menuItemId === menuIds.reconnect) reconnectFromMenu();
});
chrome.storage.local.get({ paused: false }).then(({ paused }) => syncMenus(paused), () => {});
// The sidebar asks which browser it runs in. Only extension pages may ask.
async function sidebarIdentity(m) {
  const stored = await chrome.storage.local.get('browserId');
  const id = browserId || stored.browserId;
  if (!id) return { error: tr('浏览器标识尚未就绪，请稍后重试。') };
  if (m.tabId !== undefined && !Number.isInteger(m.tabId)) return { error: tr('TAB_NOT_FOUND：无法确认侧栏所在的标签页。') };
  if (Number.isInteger(m.tabId) && !await chrome.tabs.get(m.tabId).catch(() => null)) return { error: tr('TAB_NOT_FOUND：无法确认侧栏所在的标签页。') };
  return { browserId: id };
}
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (m?.type?.startsWith('emao_overlay_')) {
    const task = overlay.handleMessage(m, sender, setPaused);
    if (task) { task.then(result => reply(result ?? { ok: true }), error => reply({ error: error.message })); return true; }
    return;
  }
  if (m?.type === 'emao_sidebar_identity') {
    if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return;
    sidebarIdentity(m).then(reply, error => reply({ error: error.message }));
    return true;
  }
  let task = settingsStore.handleMessage(m, sender);
  if (m?.type === 'status') task = settingsStore.read().then(settings => ({
    ...metadata, connected: socket?.readyState === 1, paused: isPaused(), browserId, lastError, settings, features, capabilities,
  }));
  if (m?.type === 'setPaused') task = setPaused(m.paused).then(() => { syncMenus(); badge(); return { ok: true }; });
  if (m?.type === 'reconnect') { reconnect(); reply({ ok: true }); }
  if (task) { task.then(reply, error => reply({ error: error.message })); return true; }
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (settingsChanged(changes, area)) globalThis.emaoBrowserStateChanged();
});
for (const e of [chrome.webNavigation.onCommitted, chrome.webNavigation.onHistoryStateUpdated, chrome.webNavigation.onReferenceFragmentUpdated]) e.addListener(d => { if (d.frameId === 0) revisions.set(d.tabId, (revisions.get(d.tabId) || 0) + 1); });
chrome.tabs.onRemoved.addListener(id => { revisions.delete(id); contexts.delete(id); });
chrome.debugger.onEvent.addListener((source, method, params) => {
  if (method === 'Runtime.executionContextCreated') { const list = contexts.get(source.tabId) || new Map(); list.set(params.context.id, params.context); contexts.set(source.tabId, list); }
  if (method === 'Runtime.executionContextDestroyed') contexts.get(source.tabId)?.delete(params.executionContextId);
  if (method === 'Runtime.executionContextsCleared') contexts.delete(source.tabId);
});
chrome.debugger.onDetach.addListener(source => contexts.delete(source.tabId));
async function target(a) {
  if (!a.pageId) throw Error('EXPLICIT_TARGET_REQUIRED：请先 list_pages 并指定 pageId。');
  const p = (await state()).pages.find(p => p.id === a.pageId);
  if (!p) throw Error('STALE_TARGET：页面已关闭或浏览器已重启，请重新 list_pages。');
  if (a.revision !== undefined && a.revision !== p.revision) throw Error('STALE_TARGET：页面已跳转，请重新 snapshot。');
  return p;
}
async function script(p, frameId, func, args = [], world = 'ISOLATED', cleanup = false) {
  if(!cleanup)activeSignal?.throwIfAborted();
  const results = await chrome.scripting.executeScript({ target: { tabId: p.tabId, frameIds: [frameId] }, world, func, args });
  if (!results.length || !results[0].result?.ok) throw Error(results[0]?.result?.error || '页面脚本没有返回结果。');
  return results[0].result.value;
}
async function frame(p, a) {
  const parent = a.frameId ?? 0; if (!a.frameRef && !a.frame) return parent;
  const proof = await runPage(p, parent, { action: 'frame_prepare', ref: a.frameRef, selector: a.frame });
  try {
    const result = await chrome.scripting.executeScript({ target: { tabId: p.tabId, allFrames: true }, func: (attribute, token) => document.documentElement?.getAttribute(attribute) === token, args: [proof.attribute, proof.token] });
    const matches = result.filter(r => r.result); if (matches.length !== 1) throw Error('FRAME_NOT_FOUND：请重新 snapshot 获取框架引用。'); return matches[0].frameId;
  } finally { await runPage(p, parent, { action: 'frame_release', operationId: proof.token }).catch(() => {}); }
}
async function runPage(p, frameId, args) {
  await chrome.scripting.executeScript({ target: { tabId: p.tabId, frameIds: [frameId] }, files: ['vendor/accessibility.js', 'page-tools.js'] });
  return script(p, frameId, async a => { try { return { ok: true, value: await globalThis.__EMAO_PAGE_TOOLS__.run(a) }; } catch (e) { return { ok: false, error: e.message }; } }, [args], 'ISOLATED', /_release$/.test(args.action));
}
async function observe(p, a = {}) {
  const frameId = await frame(p, a), value = await runPage(p, frameId, { ...a, action: 'snapshot', frameRef: undefined, frame: undefined, compact: a.compact ?? true });
  return { ...value, pageId: p.id, frameId, revision: revisions.get(p.tabId) || 0, frames: (await chrome.webNavigation.getAllFrames({ tabId: p.tabId })).filter(f => f.frameId !== 0).map(f => ({ frameId: f.frameId, url: f.url })) };
}
async function feedback(p, a, result) {
  try { return { ...result, observation: await observe(p, { ...a, ref: undefined, selector: undefined, role: undefined, name: undefined, limit: 80, maxText: 1600 }) }; }
  catch (e) { return { ...result, observation: null, observationError: e.message, next: '动作可能已经发生，请重读页面，禁止盲目重试。' }; }
}
async function prepare(p, a, action = a.action) {
  const frameId = await frame(p, a), prepared = await runPage(p, frameId, { ...a, action: 'native_prepare', nativeAction: action });
  return { frameId, ...prepared };
}
async function marked(p, frameId, proof, pointer = false, visual = {}) {
  const value = await script(p, frameId, async (proof, pointer, visual) => {
    try {
      const selector=`[${proof.attribute}="${proof.operationId}"]`;
      const find=root=>root.querySelector(selector)||[...root.querySelectorAll('*')].map(e=>e.shadowRoot&&find(e.shadowRoot)).find(Boolean);
      const el=find(document);
      if (!el || document.documentElement.getAttribute(proof.attribute) !== proof.documentId) throw Error('STALE_REF');
      el.scrollIntoView({ block: 'center', inline: 'nearest' });
      if (!visual.action) el.focus();
      const tools = globalThis.__EMAO_PAGE_TOOLS__;
      function pointerPosition() {
        const r = el.getBoundingClientRect(); let x = r.x + r.width / 2, y = r.y + r.height / 2, w = window;
        const hit = tools.hit(x, y); if (hit !== el && !el.contains(hit) && el.getRootNode()?.host !== hit) throw Error('TARGET_OCCLUDED：目标被遮挡。');
        while (w !== w.top) {
          const owner = w.frameElement;
          if (!owner) throw Error('跨域框架的原生坐标操作尚不支持；请使用框架内语义动作。');
          const b = owner.getBoundingClientRect();
          x = b.x + (x + owner.clientLeft) * (b.width / (owner.offsetWidth || b.width || 1));
          y = b.y + (y + owner.clientTop) * (b.height / (owner.offsetHeight || b.height || 1));
          w = w.parent;
        }
        return { x, y, w };
      }
      const point = pointer && pointerPosition();
      const approach = tools.notifyVisual(visual, el);
      if (approach) {
        await approach;
        if (!el.isConnected || el.getAttribute(proof.attribute) !== proof.operationId || el.matches(':disabled,[aria-disabled="true"]')) throw Error('STALE_REF');
        if (pointer) {
          const landed = pointerPosition();
          if (Math.hypot(landed.x - point.x, landed.y - point.y) > 3) throw Error('STALE_TARGET：指针移动期间目标位置已变化，请重新观察。');
        }
      }
      if (visual.action) el.focus({ preventScroll: true });
      if (!pointer) return { ok: true, value: true };
      if (visual.overlayToken) point.w.__EMAO_OVERLAY__?.avoid({ x: point.x, y: point.y });
      return { ok: true, value: { x: point.x, y: point.y } };
    } catch (e) { return { ok: false, error: e.message }; }
  }, [proof, pointer, visual]);
  activeSignal?.throwIfAborted();
  return value;
}
async function native(p, a) {
  const prep = await prepare(p, a);
  if (!prep.needsNative) return runPage(p, prep.frameId, a);
  try {
    await marked(p, prep.frameId, prep.proof, false, { action: a.action, overlayToken: a.overlayToken, overlayMotion: a.overlayMotion });
    if (['clear', 'fill'].includes(a.action)) { await pressKey(p.tabId, 'Control+A'); if (a.action === 'clear' || !a.text) await pressKey(p.tabId, 'Backspace'); }
    if (['fill','type','insert_text'].includes(a.action)&&a.text) await cdp(p.tabId, 'Input.insertText', { text: a.text });
    if (a.action === 'press') await pressKey(p.tabId, a.key || 'Enter');
    const receipt = await runPage(p, prep.frameId, { action: 'native_finish', operationId: prep.proof.operationId, text: a.text });
    return { ...receipt, inputSource: 'chromium-cdp' };
  } finally { await runPage(p, prep.frameId, { action: 'native_release', operationId: prep.proof.operationId }).catch(() => {}); }
}
async function evaluate(p, a) {
  const frameId = await frame(p, a), attribute = 'data-emao-context-' + crypto.randomUUID(), nonce = crypto.randomUUID();
  await script(p, frameId, (attr, nonce) => { document.documentElement.setAttribute(attr, nonce); return { ok: true, value: true }; }, [attribute, nonce]);
  try {
    await cdp(p.tabId, 'Runtime.enable');
    let context;
    for (const c of contexts.get(p.tabId)?.values() || []) {
      if (!c.auxData?.isDefault) continue;
      const r = await cdp(p.tabId, 'Runtime.evaluate', { contextId: c.id, expression: `document.documentElement?.getAttribute(${JSON.stringify(attribute)})`, returnByValue: true });
      if (r.result?.value === nonce) { context = c; break; }
    }
    if (!context) throw Error('FRAME_NOT_FOUND：无法证明脚本目标框架，请重新 snapshot。');
    const world = a.world || 'isolated';
    if (!['isolated','main'].includes(world)) throw Error('INVALID_WORLD');
    const id = world === 'main' ? context.id : (await cdp(p.tabId, 'Page.createIsolatedWorld', { frameId: context.auxData.frameId, worldName: 'Mori automation' })).executionContextId;
    const r = await cdp(p.tabId, 'Runtime.evaluate', { contextId: id, expression: `(async()=>{const v=(${a.script});return typeof v==='function'?await v():await v;})()`, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) throw Error(`EVALUATION_FAILED：${r.exceptionDetails.exception?.description || r.exceptionDetails.text}；脚本可能已有副作用，禁止自动重放。`);
    return { result: r.result?.value ?? null, world, frameId };
  } finally { await script(p, frameId, attr => { document.documentElement.removeAttribute(attr); return { ok: true, value: true }; }, [attribute], 'ISOLATED', true).catch(() => {}); }
}
async function navigate(p, url, signal) {
  await new Promise((resolve, reject) => {
    const events = [chrome.webNavigation.onCommitted, chrome.webNavigation.onReferenceFragmentUpdated];
    const done = d => { if (d.tabId === p.tabId && d.frameId === 0) finish(); };
    const abort = () => finish(Error('操作已取消。'));
    const timer = setTimeout(() => finish(Error('页面跳转超时，请重新读取页面。')), 25000);
    function finish(e) { clearTimeout(timer); for (const event of events) event.removeListener(done); signal.removeEventListener('abort', abort); e ? reject(e) : resolve(); }
    for (const event of events) event.addListener(done); signal.addEventListener('abort', abort, { once: true });
    (url === undefined ? chrome.tabs.reload(p.tabId) : chrome.tabs.update(p.tabId, { url })).catch(finish);
  });
  const until = Date.now() + 25000;
  while (Date.now() < until) { signal.throwIfAborted(); if ((await chrome.tabs.get(p.tabId)).status === 'complete') return; await new Promise(r => setTimeout(r, 100)); }
  throw Error('页面仍在加载，请重新读取。');
}
async function settle(tabId, signal, url) {
  // A freshly created tab can still report the initial blank document.
  const until = Date.now() + 25000;
  while (Date.now() < until) {
    signal?.throwIfAborted?.();
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (!tab) throw Error('STALE_TARGET：页面已关闭，请重新 list_pages。');
    if (tab.status === 'complete' && (!/^https?:/i.test(url) || /^https?:/i.test(tab.url))) return tab;
    await new Promise(r => setTimeout(r, 100));
  }
  return null;
}
async function taskAction(a) {
  const identity = '';
  const pages = (await state()).pages;
  const resolve = ids => (Array.isArray(ids) ? ids : []).map(id => pages.find(page => page.id === id)?.tabId);
  if (a.action === 'task_touch') return taskTabs.touch(a, { identity });
  if (a.action === 'task_pause') return taskTabs.pause(a, { identity, paused: a.paused === true });
  if (a.action === 'task_cleanup') return taskTabs.cleanup(a, { identity, idleOnly: a.idleOnly === true });
  if (a.action === 'task_keep') {
    const [tabId] = resolve([a.pageId]);
    if (!Number.isInteger(tabId)) throw Error('STALE_TARGET：页面不存在或浏览器已重启，请重新 list_pages。');
    return taskTabs.keep(a, { identity, tabId, pageId: a.pageId });
  }
  const requested = resolve(a.keepPageIds), keepTabIds = requested.filter(Number.isInteger);
  if (requested.length !== keepTabIds.length) throw Error('STALE_TARGET：保留列表已失效，请重新 list_pages 后再结束任务。');
  return { ...await taskTabs.end(a, { identity, keepTabIds }), unresolved: requested.length - keepTabIds.length };
}
async function reusePage(plan, a, settings, autoGroup, signal) {
  const tabId = plan.tabId, p = { id: pageId(tabId), tabId };
  signal?.throwIfAborted?.();
  taskTabs.guard(a, { identity: '', tabId });
  if (autoGroup) await taskTabs.grouping(tabId, () => groups.join(tabId, a, settings));
  // Reuse never moves the user's focus unless the call explicitly asks for it.
  if (a.front === true) await chrome.tabs.update(tabId, { active: true });
  let navigated = false, navigationError;
  if (a.url) {
    try { await navigate(p, a.url, signal); navigated = true; }
    catch (e) { if (signal?.aborted) throw e; navigationError = e.message; }
  }
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab) throw Error('STALE_TARGET：任务工作页已关闭，请重新 list_pages。');
  return { pageId: p.id, url: tab.url || a.url || '', revision: revisions.get(tabId) || 0, reused: true, navigated,
    loaded: tab.status === 'complete', ...(navigationError && { navigationError, next: '导航未完成，请重新 snapshot 确认页面状态，不要直接重复操作。' }) };
}
async function execute(input, signal) {
  const a = { ...input };
  if (a.action === 'status') return { ...await state(), capabilities };
  if (a.action === 'setPaused') { await setPaused(a.paused); return { paused: isPaused() }; }
  if (a.action === 'reload_extension') return legacy('reload_extension', {});
  if (taskActions.has(a.action) && (!isPaused() || !['task_end', 'task_cleanup'].includes(a.action))) return taskAction(a);
  if (isPaused()) throw Error('网页操作已被用户暂停，请等待用户恢复。');
  if (['list_pages','tabs','open_browser'].includes(a.action)) return state();
  if (a.action === 'eval') { a.action = 'evaluate'; a.world = 'main'; }
  const settings = await settingsStore.read();
  const autoGroup = a.autoGroup ?? settings.autoGroup;
  const managed = Boolean(a.sessionId);
  if (managed) await taskTabs.touch(a, { identity: '' });
  if (a.action === 'open' || a.action === 'new_page') {
    const plan = await taskTabs.plan(a, { identity: '' });
    if (plan.mode === 'blocked') throw Error(plan.reason);
    if (plan.mode === 'reuse') return reusePage(plan, a, settings, autoGroup, signal);
    a.action = plan.mode === 'navigate' ? 'navigate' : plan.mode === 'legacy' && a.action === 'open' && a.newTab === false ? 'navigate' : 'new_page';
  }
  if (a.action === 'new_page') {
    const t = await chrome.tabs.create({ url: a.url || 'about:blank', active: a.front ?? settings.defaultNewTabFront });
    if (managed) await taskTabs.claim(t.id, a, { identity: '' });
    if (autoGroup) await taskTabs.grouping(t.id, () => groups.join(t.id, a, settings));
    if (!managed) return { pageId: pageId(t.id), url: a.url };
    const loaded = await settle(t.id, signal, a.url);
    return { pageId: pageId(t.id), url: loaded?.url || a.url || '', revision: revisions.get(t.id) || 0, reused: false,
      loaded: Boolean(loaded), ...(!loaded && { next: '页面仍在加载，请稍后 snapshot 确认内容。' }) };
  }
  const p = await target(a);
  taskTabs.guard(a, { identity: '', tabId: p.tabId });
  if (a.action === 'close_page') { await groups.close(p.tabId); return { pageId: p.id, closed: true }; }
  if (autoGroup && groupedActions.has(a.action)) await taskTabs.grouping(p.tabId, () => groups.join(p.tabId, a, settings));
  signal.throwIfAborted();
  const result = await overlay.run(p.tabId, a, settings, (args, onDragStart) => taskTabs.duringAction(p.tabId, a, () => executePage(p, args, signal, onDragStart)), signal);
  if (['snapshot', 'find'].includes(a.action)) await taskTabs.observed(p.tabId);
  return result;
}

async function executePage(p, a, signal, onDragStart) {
  signal.throwIfAborted();
  const f = await frame(p, a);
  let result;
  if (a.action === 'snapshot') return observe(p, a);
  if (a.action === 'find') return { ...await runPage(p, f, a), pageId: p.id, frameId: f, revision: p.revision };
  if (a.action === 'inspect_target') return { ...await runPage(p, f, a), frameId: f };
  if (a.action === 'evaluate') result = await evaluate(p, a);
  else if (['fill','type','insert_text','clear','press'].includes(a.action)) result = await native(p, a);
  else if (['select','check'].includes(a.action)) result = await runPage(p, f, a);
  else if (a.action === 'navigate' || a.action === 'reload') { await navigate(p, a.action === 'reload' ? undefined : a.url, signal); result = { navigated: true }; }
  else if (a.action === 'handle_dialog') { await cdp(p.tabId, 'Page.handleJavaScriptDialog', { accept: a.accept ?? true, promptText: a.text }); return { handled: true, pageId: p.id }; }
  else if (['clipboard_read','clipboard_write'].includes(a.action)) {
    const r = await chrome.runtime.sendNativeMessage('com.emaostudio.browser', { action: a.action, text: a.text }); if (!r.ok) throw Error(r.error); return { ...r, clipboardScope: 'system', pageId: p.id };
  } else if (a.action === 'wait') {
    const end = Date.now() + Math.min(a.timeout ?? 1000, 600000), targeted=a.ref||a.selector||a.role||a.text; let found;
    while (Date.now() < end) {
      signal.throwIfAborted();
      if(targeted){found=a.text?await script(p,f,text=>({ok:true,value:(document.body.innerText||'').includes(text)}),[a.text]):await runPage(p, f, { ...a, action: 'exists' });if(found===!a.gone)return {found,pageId:p.id};}
      await new Promise(r=>setTimeout(r,100));
    }
    signal.throwIfAborted();return {found,waited:!targeted,timeout:!!targeted,pageId:p.id};
  } else if (['click','hover','upload','download','screenshot'].includes(a.action) && (a.ref || a.selector || a.role)) {
    const prep = await prepare(p, a, a.action === 'upload' && a.mode !== 'drop' ? 'upload' : 'click');
    try {
      if (a.action === 'click' || a.action === 'hover' || a.action === 'download') {
        if (a.action === 'download' && f !== 0) throw Error('框架内下载请使用 download_url。');
        const point = await marked(p, f, prep.proof, true, { action: a.action, overlayToken: a.overlayToken, overlayMotion: a.overlayMotion });
        if (a.action === 'download') {
          result = await legacy('download', { tab: p.tabId, timeout: a.timeout }, { downloadPoint: point });
        } else if (a.action === 'click') { await mouseClick(p.tabId, point.x, point.y, { count: a.double ? 2 : 1 }); result = { dispatched: true }; }
        else { await cdp(p.tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', ...point }); result = { hovered: true }; }
      } else if (a.action === 'upload') {
        if (a.overlayToken) await script(p, f, (proof, overlayToken) => {
          const el = document.querySelector(`[${proof.attribute}="${proof.operationId}"]`);
          if (el) globalThis.__EMAO_PAGE_TOOLS__.notifyVisual({ overlayToken }, el);
          return { ok: true, value: true };
        }, [prep.proof, a.overlayToken]);
        if (a.mode === 'cdp') {
          const d = await cdp(p.tabId, 'DOM.getDocument', { depth: -1, pierce: true });
          const n = await cdp(p.tabId, 'DOM.querySelector', { nodeId: d.root.nodeId, selector: `[${prep.proof.attribute}="${prep.proof.operationId}"]` });
          if (!n.nodeId) throw Error('未找到 CDP 上传框，请使用 input 模式。');
          await cdp(p.tabId, 'DOM.setFileInputFiles', { nodeId: n.nodeId, files: a.paths }); result = { uploaded: a.paths.length, via: 'cdp' };
        } else if (a.mode === 'drop') {
          result = await script(p, f, (proof, files) => { const el = document.querySelector(`[${proof.attribute}="${proof.operationId}"]`); const dt = new DataTransfer(); for (const file of files) dt.items.add(new File([Uint8Array.from(atob(file.data), c => c.charCodeAt(0))], file.name, { type: file.type })); for (const type of ['dragenter','dragover','drop']) el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt })); return { ok: true, value: { uploaded: files.length, via: 'drop' } }; }, [prep.proof, a.files]);
        } else result = await runPage(p, f, { ...a, action: 'upload', filesData: a.files.map(v => ({ ...v, mimeType: v.type })) });
      } else {
        const point = await marked(p, f, prep.proof, true);
        const box = await script(p, f, proof => { const r = document.querySelector(`[${proof.attribute}="${proof.operationId}"]`).getBoundingClientRect(); return { ok: true, value: { width: r.width, height: r.height } }; }, [prep.proof]);
        const clip = { x: point.x - box.width / 2, y: point.y - box.height / 2, ...box, scale: 1 };
        const r = await cdp(p.tabId, 'Page.captureScreenshot', { format: 'png', clip }); result = { data: r.data, ...box, url: p.url };
      }
    } finally { await runPage(p, f, { action: 'native_release', operationId: prep.proof.operationId }).catch(() => {}); }
  } else if (a.action === 'screenshot' && a.fullPage) {
    const m = await cdp(p.tabId, 'Page.getLayoutMetrics'); const box = m.cssContentSize;
    const r = await cdp(p.tabId, 'Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...box, scale: 1 } }); result = { data: r.data, width: box.width, height: box.height, url: p.url };
  } else {
    if (a.overlayToken && ['click', 'wheel', 'drag'].includes(a.action)) {
      await script(p, 0, ({ action, x, y, x2, y2 }) => {
        const overlay = globalThis.__EMAO_OVERLAY__;
        if (action === 'wheel') overlay?.avoid({ x: x ?? 100, y: y ?? 100 });
        else if (Number.isFinite(x) && Number.isFinite(y)) overlay?.avoid({ x, y });
        if (action === 'drag' && Number.isFinite(x2) && Number.isFinite(y2)) overlay?.avoid({ x: x2, y: y2 });
        return { ok: true, value: true };
      }, [a]).catch(() => {});
    }
    result = await legacy(a.action, { ...a, tab: p.tabId }, { onDragStart });
  }
  signal.throwIfAborted();
  const value = { ...result, pageId: p.id, revision: revisions.get(p.tabId) || 0 };
  return ['evaluate','screenshot','download','download_url'].includes(a.action) ? value : feedback(p, { ...a, frameId: f, frame: undefined, frameRef: undefined }, value);
}
connect();
