import test from 'node:test';
import assert from 'node:assert/strict';
import { installWorkspaceTabs } from '../adapters/shared/workspace-tabs.js';

test('workspace idle discard skips shared, changed, pinned, audible, editing and busy tabs', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  let message, alarm, done;
  const saved = () => new Promise(resolve => { done = resolve; });
  const tabs = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, url: `https://example.org/${i}`, windowId: 1 }));
  const discarded = [];
  const api = {
    runtime: { id: 'test', getURL: file => `extension://${file}`, onMessage: { addListener(fn) { message = fn; } } },
    alarms: { create() {}, onAlarm: { addListener(fn) { alarm = fn; } } },
    storage: { local: { get: async () => ({}) }, session: { get: async () => ({}), set: async () => done?.() } },
    tabs: { query: async () => tabs, get: async id => tabs[id - 1], discard: async id => discarded.push(id) },
    scripting: { executeScript: async ({ target }) => [{ result: target.tabId !== 7 }] },
  };
  installWorkspaceTabs(api, { supported: false }, { describe: t => t.id === 8 ? { waiting: true } : undefined });
  const switchTo = (sessionId, ids) => new Promise(resolve => message({ type: 'emao_workspace', windowId: 1, storeId: '', sessionId, ids },
    { id: 'test', url: 'extension://sidebar.html' }, resolve));
  await switchTo('first', tabs.map(t => t.id));
  await switchTo('second', [2]);
  tabs[2].url += '/changed';
  tabs[3].pinned = true;
  tabs[4].audible = true;
  tabs[5].active = true;
  tabs[8].cookieStoreId = 'other';
  const tick = async () => {
    t.mock.timers.tick(15 * 60_000);
    const flushed = saved(); alarm({ name: 'emaoWorkspaceTabs' }); await flushed;
  };
  await tick(); assert.deepEqual(discarded, []);
  await tick(); assert.deepEqual(discarded, [1]);
});
