import assert from 'node:assert/strict';
import test from 'node:test';
import { createTaskTabs, taskActions, maxWorkingPages, idleTimeout } from '../adapters/shared/task-tabs.js';

function event() {
  const listeners = [];
  return { addListener: listener => listeners.push(listener), emit: (...args) => listeners.forEach(listener => listener(...args)) };
}

const identity = 'firefox-default';

function fixture(tabs = [], saved) {
  let clock = 1_000_000, serial = 100, cache = saved;
  const byId = new Map(tabs.map(tab => [tab.id, { windowId: 1, cookieStoreId: identity, groupId: -1, pinned: false, url: 'about:blank', ...tab }]));
  const removed = [], created = event(), updated = event(), gone = event(), attached = event();
  const api = {
    storage: { session: {
      async get(key) { return { [key]: structuredClone(cache) }; },
      async set(value) { cache = structuredClone(value.emaoTaskTabs); },
    } },
    tabs: {
      onCreated: created, onUpdated: updated, onRemoved: gone, onAttached: attached,
      async get(id) { const tab = byId.get(id); if (!tab) throw Error('No tab with id ' + id); return { ...tab }; },
      async query({ windowId } = {}) { return [...byId.values()].filter(tab => windowId === undefined || tab.windowId === windowId).map(tab => ({ ...tab })); },
      async create({ url = 'about:blank', active = false, openerTabId } = {}) {
        const tab = { id: ++serial, windowId: 1, cookieStoreId: identity, groupId: -1, pinned: false, url, active, ...(openerTabId === undefined ? {} : { openerTabId }) };
        byId.set(tab.id, tab);
        created.emit({ ...tab });
        return { ...tab };
      },
      async remove(id) {
        const tab = byId.get(id);
        if (!tab) throw Error('No tab with id ' + id);
        byId.delete(id);
        removed.push(id);
        gone.emit(id, { windowId: tab.windowId });
      },
    },
  };
  return {
    api, byId, removed, created, updated, gone, attached,
    cache: () => cache, now: () => clock, advance: ms => { clock += ms; },
    patch: (id, values) => Object.assign(byId.get(id), values),
  };
}

// Every call names the identity it operates in, exactly like an engine adapter does.
function manager(f, options = {}) {
  const m = createTaskTabs(f.api, { now: f.now, ...options });
  return {
    ...m,
    plan: a => m.plan(a, { identity }),
    claim: (tabId, a) => m.claim(tabId, a, { identity }),
    touch: a => m.touch(a, { identity }),
    end: (a, keepTabIds = []) => m.end(a, { identity, keepTabIds }),
    keep: (a, tabId) => m.keep(a, { identity, tabId, pageId: `epoch-t${tabId}` }),
    pause: (a, paused) => m.pause(a, { identity, paused }),
    cleanup: (a, idleOnly = false) => m.cleanup(a, { identity, idleOnly }),
    guard: (a, tabId) => m.guard(a, { identity, tabId }),
  };
}

const task = (sessionId, taskId) => ({ sessionId, ...(taskId === undefined ? {} : { taskId }) });

test('live reuse and reclaim preferences still protect retained pages', async () => {
  const f = fixture(), a = task('policy');
  f.api.storage.local = { get: async () => ({ reuseTaskPage: false, taskIdleMinutes: 30 }) };
  f.api.storage.onChanged = event();
  const m = manager(f);
  const kept = await own(f, m, a);
  await m.keep(a, kept.id);
  const work = await own(f, m, a);
  assert.equal((await m.plan({ ...a, action: 'open' })).mode, 'create');
  f.api.storage.onChanged.emit({ reuseTaskPage: { newValue: true } }, 'local');
  assert.equal((await m.plan({ ...a, action: 'open' })).tabId, work.id);
  f.advance(16 * 60_000);
  assert.equal((await m.cleanup({}, true)).closed, 0);
  f.api.storage.onChanged.emit({ taskIdleMinutes: { newValue: 15 } }, 'local');
  assert.equal((await m.cleanup({}, true)).closed, 1);
  assert.deepEqual(f.removed, [work.id]);
});

async function own(f, m, a, values = {}) {
  const tab = await f.api.tabs.create(values);
  await m.claim(tab.id, a);
  return tab;
}

test('open reuses the task main working page while explicit flags still create pages', async () => {
  const f = fixture(), m = manager(f), a = task('s1');
  assert.deepEqual(await m.plan({ action: 'open', url: 'https://a', ...a }), { mode: 'create', reused: false });
  const main = await own(f, m, a, { url: 'https://a' });
  assert.deepEqual(await m.plan({ action: 'open', url: 'https://b', ...a }), { mode: 'reuse', tabId: main.id, reused: true });
  assert.equal((await m.plan({ action: 'open', url: 'https://b', newTab: true, ...a })).mode, 'create');
  assert.equal((await m.plan({ action: 'new_page', url: 'https://b', ...a })).mode, 'create');
  assert.equal((await m.plan({ action: 'open', newTab: false, pageId: 'epoch-t7', ...a })).mode, 'navigate');
  // Calls without a session keep the previous behaviour of the CLI and the live tests.
  assert.equal((await m.plan({ action: 'open', url: 'https://b' })).mode, 'legacy');
  assert.equal((await m.plan({ action: 'new_page', url: 'https://b' })).mode, 'legacy');
});

test('a task uses at most three working pages and reuses a spare page at the limit', async () => {
  const f = fixture(), m = manager(f), a = task('s1');
  const pages = [await own(f, m, a), await own(f, m, a), await own(f, m, a)];
  assert.equal(pages.length, maxWorkingPages);
  const spare = await m.plan({ action: 'new_page', url: 'https://d', ...a });
  assert.equal(spare.mode, 'reuse');
  assert.equal(spare.limit, maxWorkingPages);
  assert.ok(pages.some(page => page.id === spare.tabId));

  await m.keep(a, pages[0].id);
  await m.keep(a, pages[1].id);
  await m.keep(a, pages[2].id);
  const blocked = await m.plan({ action: 'new_page', url: 'https://e', ...a });
  assert.equal(blocked.mode, 'blocked');
  assert.match(blocked.reason, /TASK_PAGE_LIMIT/);
});

test('task_end closes only temporary pages of the current task', async () => {
  const f = fixture([{ id: 1 }]), m = manager(f), a = task('s1'), b = task('s2');
  const mine = await own(f, m, a), other = await own(f, m, b), kept = await own(f, m, a);
  const result = await m.end(a, [kept.id]);
  assert.equal(result.closed, 1);
  assert.equal(result.kept, 1);
  assert.deepEqual(f.removed, [mine.id]);
  assert.ok(f.byId.has(1) && f.byId.has(other.id) && f.byId.has(kept.id));
  // The other task still controls its own page.
  assert.equal((await m.plan({ action: 'open', url: 'https://x', ...b })).tabId, other.id);
});

test('task_keep detaches a page from reclaim and never claims an unknown page', async () => {
  const f = fixture([{ id: 1 }]), m = manager(f), a = task('s1');
  const page = await own(f, m, a);
  assert.deepEqual(await m.keep(a, page.id), { closed: 0, kept: 1, pageId: `epoch-t${page.id}` });
  assert.deepEqual(await m.end(a), { closed: 0, kept: 1, ended: true });
  assert.deepEqual(f.removed, []);
  await assert.rejects(m.keep(a, 1), /NOT_TASK_PAGE/);
});

test('takeover pause stops dispatch, protects pages and requires a new observation on handback', async () => {
  const f = fixture(), m = manager(f), a = task('s1');
  const page = await own(f, m, a);
  m.guard({ action: 'click', ...a }, page.id);
  assert.deepEqual(await m.pause(a, true), { closed: 0, kept: 1, paused: true });
  assert.throws(() => m.guard({ action: 'click', ...a }, page.id), /TASK_PAUSED/);
  m.guard({ action: 'snapshot', ...a }, page.id);
  assert.equal((await m.plan({ action: 'open', ...a })).mode, 'blocked');
  assert.deepEqual(await m.cleanup({ action: 'task_cleanup' }, true), { closed: 0, kept: 0, tasks: 0 });

  await m.pause(a, false);
  assert.throws(() => m.guard({ action: 'click', ...a }, page.id), /TASK_RESUMED/);
  await m.observed(page.id);
  m.guard({ action: 'click', ...a }, page.id);
  assert.equal((await m.plan({ action: 'open', ...a })).tabId, page.id);
});

test('idle cleanup reclaims forgotten tasks but keeps running and waiting ones', async () => {
  const f = fixture(), m = manager(f);
  const idle = task('idle'), running = task('running'), waiting = task('waiting');
  const idlePage = await own(f, m, idle), runningPage = await own(f, m, running), waitingPage = await own(f, m, waiting);
  await m.touch({ ...waiting, waiting: true });
  f.advance(idleTimeout - 1);
  assert.deepEqual(await m.cleanup({ action: 'task_cleanup' }, true), { closed: 0, kept: 0, tasks: 0 });

  await m.touch({ ...running });
  f.advance(1);
  // The forgotten task is reclaimed, the waiting task is idle but still valid.
  assert.deepEqual(await m.cleanup({ action: 'task_cleanup' }, true), { closed: 1, kept: 1, tasks: 2 });
  assert.deepEqual(f.removed, [idlePage.id]);
  assert.ok(f.byId.has(runningPage.id) && f.byId.has(waitingPage.id));

  f.advance(idleTimeout);
  assert.deepEqual(await m.cleanup({ action: 'task_cleanup' }, true), { closed: 1, kept: 1, tasks: 2 });
  assert.deepEqual(f.removed, [idlePage.id, runningPage.id]);
  assert.ok(f.byId.has(waitingPage.id));
});

test('cleanup without idleOnly only reclaims the named task', async () => {
  const f = fixture(), m = manager(f), a = task('s1'), b = task('s2');
  const mine = await own(f, m, a), other = await own(f, m, b);
  assert.deepEqual(await m.cleanup({ action: 'task_cleanup', ...a }), { closed: 1, kept: 0, tasks: 1 });
  assert.deepEqual(f.removed, [mine.id]);
  assert.ok(f.byId.has(other.id));
});

test('ownership survives a restart while stale records are dropped', async () => {
  const f = fixture(), m = manager(f), a = task('s1');
  const page = await own(f, m, a);
  assert.equal(f.cache().tabs.length, 1);
  const restarted = manager(f);
  await restarted.ready();
  assert.equal(restarted.describe(await f.api.tabs.get(page.id)).sessionId, 's1');
  assert.equal((await restarted.plan({ action: 'open', ...a })).tabId, page.id);

  await f.api.tabs.remove(page.id);
  const afterClose = manager(f);
  await afterClose.ready();
  assert.equal(afterClose.describe({ id: page.id, cookieStoreId: identity }), undefined);
  assert.equal((await afterClose.plan({ action: 'open', ...a })).mode, 'create');
});

test('popups join the task only when their opener is a live page of the same identity', async () => {
  const f = fixture(), m = manager(f), a = task('s1');
  const opener = await own(f, m, a);
  const manuallyOpened = await f.api.tabs.create({ url: 'https://manual', openerTabId: opener.id });
  const popup = await m.duringAction(opener.id, { ...a, action: 'click' }, () => f.api.tabs.create({ url: 'https://popup', openerTabId: opener.id }));
  const stranger = await f.api.tabs.create({ url: 'https://stranger' });
  const foreign = await f.api.tabs.create({ url: 'https://foreign', openerTabId: opener.id });
  f.patch(foreign.id, { cookieStoreId: 'firefox-container-2' });
  await m.ready();
  assert.equal(m.describe(await f.api.tabs.get(popup.id)).origin, 'popup');
  assert.equal(m.describe(await f.api.tabs.get(manuallyOpened.id)), undefined);
  assert.equal(m.describe(await f.api.tabs.get(stranger.id)), undefined);
  assert.equal(m.describe(await f.api.tabs.get(foreign.id)), undefined);
  assert.deepEqual(await m.end(a), { closed: 2, kept: 0, ended: true });
  assert.deepEqual(f.removed.sort(), [opener.id, popup.id].sort());
});

test('user takeover, pinned tabs and identity changes are never reclaimed', async () => {
  const f = fixture(), m = manager(f), a = task('s1');
  const grouped = await own(f, m, a), moved = await own(f, m, a), pinned = await own(f, m, a), foreign = await own(f, m, a);
  f.patch(grouped.id, { groupId: 9 });
  // The adapter's own grouping must not look like a takeover.
  await m.grouping(grouped.id, async () => {});
  f.updated.emit(grouped.id, { groupId: -1 }, { ...f.byId.get(grouped.id) });
  f.attached.emit(moved.id, { newWindowId: 2 });
  f.patch(pinned.id, { pinned: true });
  f.patch(foreign.id, { cookieStoreId: 'firefox-container-2' });
  await m.ready();

  assert.equal(m.describe(await f.api.tabs.get(grouped.id)).takenOver, true);
  assert.equal(m.describe(await f.api.tabs.get(moved.id)).takenOver, true);
  assert.equal(m.describe(await f.api.tabs.get(pinned.id)).keep, true);
  assert.equal(m.describe(await f.api.tabs.get(foreign.id)), undefined);
  assert.throws(() => m.guard({ action: 'click', ...a }, grouped.id), /PAGE_TAKEN_OVER/);

  const result = await m.end(a);
  assert.equal(result.closed, 0);
  assert.equal(result.kept, 3);
  assert.deepEqual(f.removed, []);
  assert.ok([grouped, moved, pinned, foreign].every(page => f.byId.has(page.id)));
});

test('managed pages report their task and the action set stays explicit', async () => {
  const f = fixture([{ id: 1 }]), m = manager(f), a = task('s1', 'report');
  const page = await own(f, m, a);
  assert.deepEqual(m.describe(await f.api.tabs.get(page.id)), {
    sessionId: 's1', taskId: 'report', keep: false, origin: 'agent', main: true, takenOver: false,
    paused: false, waiting: false, reobserve: false, lastActivity: f.now(),
  });
  assert.equal(m.describe(await f.api.tabs.get(1)), undefined);
  assert.deepEqual([...taskActions].sort(), ['task_cleanup', 'task_end', 'task_keep', 'task_pause', 'task_touch']);
  assert.equal(idleTimeout, 900000);
});
