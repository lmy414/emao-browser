import { normalizeSetting } from './settings.js';

// Task scoped tab ownership, reuse and reclaim shared by every engine adapter.
//
// A tab is owned by a task only when the agent created it, or when a popup's
// opener is a page of the same task. Original, pinned, taken-over and unknown
// tabs are never reclaimed, because a group, a title or a recent activity can
// never prove ownership.

export const taskActions = new Set(['task_end', 'task_keep', 'task_pause', 'task_touch', 'task_cleanup']);
export const maxWorkingPages = 3;
export const idleTimeout = 15 * 60 * 1000;

const storageKey = 'emaoTaskTabs';
// Observation stays available while the user holds a page, so a handback can be verified.
const passiveActions = new Set(['status', 'list_pages', 'tabs', 'open_browser', 'snapshot', 'find']);
const identityOf = tab => tab?.cookieStoreId ?? '';
const groupOf = tab => (Number.isInteger(tab?.groupId) ? tab.groupId : -1);
const text = value => (typeof value === 'string' && value.trim() ? value.trim() : undefined);
const keyOf = (identity, sessionId, taskId) => JSON.stringify([identity, sessionId, taskId]);

export function createTaskTabs(api, { now = () => Date.now(), idleMs = idleTimeout, maxPages = maxWorkingPages, close } = {}) {
  const session = api.storage?.session, tabs = new Map(), tasks = new Map(), joining = new Set();
  const opening = new Map();
  const remove = close ?? (tabId => api.tabs.remove(tabId));
  let reuse = true, reclaimAfter = idleMs;
  const refreshPolicy = settings => {
    reuse = normalizeSetting('reuseTaskPage', settings.reuseTaskPage);
    reclaimAfter = normalizeSetting('taskIdleMinutes', settings.taskIdleMinutes, idleMs / 60000) * 60000;
  };
  api.storage?.onChanged?.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.reuseTaskPage) reuse = normalizeSetting('reuseTaskPage', changes.reuseTaskPage.newValue);
    if (changes.taskIdleMinutes) reclaimAfter = normalizeSetting('taskIdleMinutes', changes.taskIdleMinutes.newValue) * 60000;
  });

  let queue = (async () => {
    if (api.storage?.local) refreshPolicy(await api.storage.local.get(['reuseTaskPage', 'taskIdleMinutes']).catch(() => ({})));
    const saved = (await session?.get(storageKey))?.[storageKey];
    for (const record of saved?.tabs ?? []) if (Number.isInteger(record?.tabId)) tabs.set(record.tabId, { ...record });
    for (const task of saved?.tasks ?? []) if (task?.key) tasks.set(task.key, { ...task });
    // A restart restores ownership for tabs that still exist. Anything else is dropped
    // instead of being matched again by URL or title, so a stale reference is never accepted.
    const live = new Set((await api.tabs.query({}).catch(() => [])).map(tab => tab.id));
    let changed = false;
    for (const tabId of [...tabs.keys()]) if (!live.has(tabId)) changed = tabs.delete(tabId) || changed;
    if (changed) await save();
  })().catch(() => {});

  function serial(work) {
    const next = queue.then(work);
    queue = next.catch(() => {});
    return next;
  }

  async function save() {
    try { await session?.set({ [storageKey]: { version: 1, tabs: [...tabs.values()], tasks: [...tasks.values()] } }); }
    catch { /* Session storage is optional; the in-memory records still protect tabs. */ }
  }

  function taskFor(a, identity) {
    const sessionId = text(a?.sessionId);
    if (!sessionId) return undefined;
    const taskId = text(a?.taskId) ?? 'default';
    const key = keyOf(identity, sessionId, taskId);
    let task = tasks.get(key);
    if (!task) {
      task = { key, sessionId, taskId, identity, paused: false, waiting: false, lastActivity: now(), createdAt: now() };
      tasks.set(key, task);
    }
    return task;
  }

  // Ownership is re-proved against the real tab before it is ever trusted.
  async function verify(record) {
    const tab = await api.tabs.get(record.tabId).catch(() => null);
    if (!tab) { tabs.delete(record.tabId); return null; }
    if (identityOf(tab) !== record.identity) { tabs.delete(record.tabId); return null; }
    if (tab.windowId !== record.windowId || (!joining.has(tab.id) && groupOf(tab) !== record.groupId)) record.takenOver = true;
    if (tab.pinned && !record.keep) record.keep = true;
    return tab;
  }

  async function pagesOf(task) {
    const live = [];
    for (const record of [...tabs.values()]) {
      if (record.taskKey !== task.key) continue;
      const tab = await verify(record);
      if (tab) live.push({ record, tab });
    }
    return live;
  }

  const waiting = task => task?.waiting && (!task.waitUntil || now() < task.waitUntil);
  const reclaimable = (record, task) => !record.keep && !record.takenOver && !task.paused && !waiting(task);

  async function reclaim(entries, task) {
    let closed = 0, kept = 0;
    for (const { record } of entries) {
      if (!reclaimable(record, task)) { kept++; continue; }
      // Last check against the real tab: a record that no longer matches must never close a page.
      const current = await api.tabs.get(record.tabId).catch(() => null);
      if (!current || identityOf(current) !== record.identity || current.windowId !== record.windowId || current.pinned || groupOf(current) !== record.groupId) { kept++; continue; }
      tabs.delete(record.tabId);
      try { await remove(record.tabId); closed++; }
      catch { tabs.set(record.tabId, record); kept++; }
    }
    return { closed, kept };
  }

  function plan(a, { identity = '' } = {}) {
    return serial(async () => {
      const task = taskFor(a, identity);
      if (!task) return { mode: 'legacy' };
      task.lastActivity = now();
      // Verification may drop a stale record or mark a moved page as taken over.
      const decide = async () => {
        if (task.paused) return { mode: 'blocked', reason: 'TASK_PAUSED：用户已接管该任务，请等待用户交还后再继续。' };
        if (a?.action === 'open' && a.newTab !== true && text(a.pageId)) return { mode: 'navigate' };
        const entries = await pagesOf(task);
        const available = entries.filter(({ record }) => !record.keep && !record.takenOver);
        const main = available.find(({ record }) => record.main) ?? available.at(-1);
        const forceNew = a?.action === 'new_page' || a?.newTab === true || (!reuse && a.newTab === undefined);
        if (!forceNew && main) return { mode: 'reuse', tabId: main.record.tabId, reused: true };
        if (!forceNew && a?.action === 'open' && a.newTab === false) return { mode: 'navigate' };
        if (entries.length < maxPages) return { mode: 'create', reused: false };
        const spare = available.filter(({ record }) => record !== main?.record).at(-1) ?? main;
        if (spare) return { mode: 'reuse', tabId: spare.record.tabId, reused: true, limit: maxPages };
        return { mode: 'blocked', reason: `TASK_PAGE_LIMIT：任务最多同时使用 ${maxPages} 个工作页，且没有可复用的临时页。请先结束任务，或让用户交还页面。` };
      };
      const result = await decide();
      await save();
      return result;
    });
  }

  function claim(tabId, a, { identity = '', origin = 'agent', openerTabId = null } = {}) {
    return serial(async () => {
      if (!text(a?.sessionId)) return undefined;
      const tab = await api.tabs.get(tabId).catch(() => null);
      if (!tab || identityOf(tab) !== identity) return undefined; // Never claim a tab of another identity.
      const task = taskFor(a, identity);
      const existing = tabs.get(tabId);
      if (existing) return existing.taskKey === task.key ? existing : undefined; // Another task keeps its page.
      const record = {
        tabId, taskKey: task.key, sessionId: task.sessionId, taskId: task.taskId, identity,
        windowId: tab.windowId, groupId: groupOf(tab), origin, openerTabId, main: ![...tabs.values()].some(other => other.taskKey === task.key),
        keep: false, takenOver: false, reobserve: false, createdAt: now(), lastActivity: now(),
      };
      tabs.set(tabId, record);
      await save();
      return record;
    });
  }

  function touch(a, { identity = '' } = {}) {
    return serial(async () => {
      const task = taskFor(a, identity);
      if (!task) return { closed: 0, kept: 0, touched: false };
      task.lastActivity = now();
      if (a?.waiting !== undefined || (a.action && a.action !== 'task_touch')) {
        task.waiting = a.waiting === true;
        task.waitUntil = task.waiting && a.waitMs ? now() + a.waitMs : null;
      }
      await save();
      return { closed: 0, kept: 0, touched: true, waiting: task.waiting, lastActivity: task.lastActivity };
    });
  }

  function end(a, { identity = '', keepTabIds = [] } = {}) {
    return serial(async () => {
      const task = taskFor(a, identity);
      if (!task) throw Error('TASK_REQUIRED：缺少 sessionId，无法结束任务。');
      const keep = new Set(keepTabIds.filter(Number.isInteger));
      const entries = await pagesOf(task);
      for (const { record } of entries) if (keep.has(record.tabId)) record.keep = true;
      if (task.paused || waiting(task)) throw Error('TASK_WAITING：用户接管或等待确认期间不能结束任务。');
      const result = await reclaim(entries, task);
      if (entries.every(({ record }) => !tabs.has(record.tabId) || record.keep || record.takenOver)) tasks.delete(task.key);
      await save();
      return { ...result, ended: true };
    });
  }

  function keep(a, { identity = '', tabId, pageId } = {}) {
    return serial(async () => {
      const task = taskFor(a, identity);
      const record = tabs.get(tabId);
      if (!task || !record || record.taskKey !== task.key) throw Error('NOT_TASK_PAGE：该页面不属于当前任务，无法标记为用户保留。');
      if (!await verify(record)) throw Error('NOT_TASK_PAGE：页面已关闭或归属已变化，请重新 list_pages。');
      record.keep = true;
      await save();
      return { closed: 0, kept: 1, pageId };
    });
  }

  function pause(a, { identity = '', paused = false } = {}) {
    return serial(async () => {
      const task = taskFor(a, identity);
      if (!task) throw Error('TASK_REQUIRED：缺少 sessionId，无法暂停任务。');
      task.paused = paused === true;
      task.lastActivity = now();
      let pages = 0;
      for (const record of tabs.values()) {
        if (record.taskKey !== task.key) continue;
        pages++;
        // A handback invalidates every reference the agent held before the takeover.
        if (!task.paused) record.reobserve = true;
      }
      await save();
      return { closed: 0, kept: pages, paused: task.paused };
    });
  }

  function cleanup(a, { identity = '', idleOnly = false } = {}) {
    return serial(async () => {
      const targets = idleOnly ? [...tasks.values()] : [taskFor(a, identity)].filter(Boolean);
      let closed = 0, kept = 0, tasksCleaned = 0;
      for (const task of targets) {
        if (task.identity !== identity) continue;
        if (idleOnly && now() - (task.lastActivity ?? 0) < reclaimAfter) continue;
        const entries = await pagesOf(task);
        const result = await reclaim(entries, task);
        closed += result.closed; kept += result.kept; tasksCleaned++;
        if (!entries.some(({ record }) => tabs.has(record.tabId))) tasks.delete(task.key);
      }
      // Records without a task can never be reclaimed again; dropping them keeps them protected.
      for (const [tabId, record] of [...tabs]) if (!tasks.has(record.taskKey) && !record.keep) tabs.delete(tabId);
      await save();
      return { closed, kept, tasks: tasksCleaned };
    });
  }

  // Called before an action is dispatched to a page. Legacy calls without a
  // session keep their previous behaviour.
  function guard(a, { identity = '', tabId } = {}) {
    const sessionId = text(a?.sessionId);
    if (!sessionId) return;
    const key = keyOf(identity, sessionId, text(a?.taskId) ?? 'default');
    const task = tasks.get(key);
    if (passiveActions.has(a?.action)) return;
    if (task?.paused) throw Error('TASK_PAUSED：用户已接管该任务，自动化已停止派发操作。');
    const record = Number.isInteger(tabId) ? tabs.get(tabId) : undefined;
    if (!record) return;
    if (tasks.get(record.taskKey)?.paused) throw Error('TASK_PAUSED：用户已接管该页面。');
    if (record.taskKey !== key && !record.keep && tasks.has(record.taskKey)) throw Error('TASK_MISMATCH：该页属于其他任务，请检查 taskId。');
    if (record.takenOver) throw Error('PAGE_TAKEN_OVER：用户已接管该页面，自动化已停止派发操作。');
    if (record.reobserve) throw Error('TASK_RESUMED：用户已交还页面，请先 snapshot 重新观察页面再继续。');
  }

  function observed(tabId) {
    return serial(async () => {
      const record = tabs.get(tabId);
      if (record?.reobserve) { record.reobserve = false; await save(); }
    });
  }

  // Groups the adapter itself creates must not look like a user takeover.
  async function grouping(tabId, work) {
    joining.add(tabId);
    try {
      await work();
      await serial(async () => {
        const record = tabs.get(tabId);
        if (!record) return;
        const tab = await api.tabs.get(tabId).catch(() => null);
        if (tab && identityOf(tab) === record.identity) { record.groupId = groupOf(tab); await save(); }
      });
    } finally { joining.delete(tabId); }
  }

  function describe(tab) {
    const record = tabs.get(tab?.id);
    if (!record || identityOf(tab) !== record.identity) return undefined;
    const task = tasks.get(record.taskKey);
    return {
      // A pinned tab is protected even before the next verification persists it.
      sessionId: record.sessionId, taskId: record.taskId, keep: record.keep === true || tab.pinned === true, origin: record.origin,
      main: record.main === true, takenOver: record.takenOver === true || tab.windowId !== record.windowId,
      paused: task?.paused === true, waiting: !!waiting(task), reobserve: record.reobserve === true,
      lastActivity: task?.lastActivity ?? record.lastActivity,
    };
  }

  // A user opening a link manually also sets openerTabId. Require an in-flight
  // browser action on the owned opener as well, otherwise leave the tab alone.
  async function duringAction(tabId, a, work) {
    const record = tabs.get(tabId);
    if (!record || record.keep || record.takenOver || a.sessionId !== record.sessionId ||
        (a.taskId || 'default') !== record.taskId || !['click','press','evaluate'].includes(a.action)) return work();
    opening.set(tabId, record.taskKey);
    try { return await work(); } finally { opening.delete(tabId); }
  }
  async function adopt(tab, key) {
    const openerTabId = tab?.openerTabId;
    if (!Number.isInteger(openerTabId) || tabs.has(tab?.id)) return;
    const opener = tabs.get(openerTabId);
    if (!opener || opener.taskKey !== key || opener.takenOver || opener.keep) return;
    const source = await api.tabs.get(openerTabId).catch(() => null);
    // Only a popup whose opener is still a live page of the same identity is included.
    if (!source || identityOf(source) !== opener.identity || identityOf(tab) !== opener.identity) return;
    const task = tasks.get(opener.taskKey);
    if (!task || task.paused || source.pinned || source.windowId !== opener.windowId || tab.windowId !== opener.windowId ||
        [...tabs.values()].filter(r => r.taskKey === key).length >= maxPages) return;
    tabs.set(tab.id, {
      tabId: tab.id, taskKey: task.key, sessionId: task.sessionId, taskId: task.taskId, identity: opener.identity,
      windowId: tab.windowId, groupId: groupOf(tab), origin: 'popup', openerTabId, main: false,
      keep: false, takenOver: false, reobserve: false, createdAt: now(), lastActivity: now(),
    });
    await save();
  }

  async function watch(tabId, changeInfo, tab) {
    const record = tabs.get(tabId);
    if (!record || joining.has(tabId)) return;
    let changed = false;
    if (changeInfo && 'groupId' in changeInfo && changeInfo.groupId !== record.groupId) { record.takenOver = true; changed = true; }
    if (changeInfo?.pinned === true && !record.keep) { record.keep = true; changed = true; }
    if (tab && tab.windowId !== record.windowId) { record.takenOver = true; changed = true; }
    if (changed) await save();
  }

  api.tabs.onRemoved?.addListener(tabId => { void serial(async () => { if (tabs.delete(tabId)) await save(); }).catch(() => {}); });
  api.tabs.onCreated?.addListener(tab => {
    const key = opening.get(tab.openerTabId);
    if (key) void serial(() => adopt(tab, key)).catch(() => {});
  });
  api.tabs.onUpdated?.addListener((tabId, changeInfo, tab) => { void serial(() => watch(tabId, changeInfo, tab)).catch(() => {}); });
  api.tabs.onAttached?.addListener(tabId => { void serial(async () => { const record = tabs.get(tabId); if (record && !record.takenOver) { record.takenOver = true; await save(); } }).catch(() => {}); });

  return {
    ready: () => queue,
    plan, claim, touch, end, keep, pause, cleanup, guard, observed, grouping, describe, duringAction,
  };
}
