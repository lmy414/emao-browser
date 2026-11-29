import assert from 'node:assert/strict';
import test from 'node:test';
import { createTabGroups, groupedActions } from '../adapters/shared/tab-groups.js';

function event() {
  const listeners = [];
  return { addListener: listener => listeners.push(listener), emit: (...args) => listeners.forEach(listener => listener(...args)) };
}

function fixture(tabs, saved) {
  let serial = 20, cache = saved;
  const byId = new Map(tabs.map(tab => [tab.id, { windowId: 1, cookieStoreId: 'alpha', groupId: -1, ...tab }]));
  const groups = new Map([...byId.values()].filter(tab => tab.groupId >= 0).map(tab => [tab.groupId, { title: 'AI · Codex' }]));
  const mutations = [], tabRemoved = event(), groupRemoved = event();
  function cleanup(groupId) {
    if (groupId >= 0 && ![...byId.values()].some(tab => tab.groupId === groupId) && groups.delete(groupId)) groupRemoved.emit({ id: groupId });
  }
  const api = {
    storage: { session: { async get(key) { return { [key]: structuredClone(cache) }; }, async set(value) { cache = structuredClone(value.emaoTabGroups); } } },
    tabs: {
      onRemoved: tabRemoved,
      async get(id) { return { ...byId.get(id) }; },
      async query({ windowId }) { return [...byId.values()].filter(tab => tab.windowId === windowId).map(tab => ({ ...tab })); },
      async group({ tabIds, groupId = ++serial, createProperties }) {
        const previous = tabIds.map(id => byId.get(id).groupId);
        mutations.push(['group', groupId, tabIds]);
        if (createProperties) assert.equal(createProperties.windowId, byId.get(tabIds[0]).windowId);
        await new Promise(resolve => setTimeout(resolve, 1));
        if (!groups.has(groupId)) groups.set(groupId, {});
        for (const id of tabIds) byId.get(id).groupId = groupId;
        previous.forEach(cleanup);
        return groupId;
      },
      async ungroup(id) {
        const tab = byId.get(id), groupId = tab.groupId;
        mutations.push(['ungroup', id]);
        tab.groupId = -1;
        cleanup(groupId);
      },
      async remove(id) {
        const tab = byId.get(id);
        mutations.push(['remove', id]);
        byId.delete(id);
        tabRemoved.emit(id, { windowId: tab.windowId });
        cleanup(tab.groupId);
      },
    },
    tabGroups: {
      onRemoved: groupRemoved,
      async get(id) { return groups.get(id); },
      async update(id, update) { groups.set(id, { ...groups.get(id), ...update }); },
    },
  };
  return { api, groups, mutations, cache: () => cache };
}

test('concurrent joins reuse one group per window, identity and session', async () => {
  const { api, groups } = fixture([{ id: 1 }, { id: 2 }, { id: 3, cookieStoreId: 'beta' }, { id: 4, windowId: 2 }, { id: 5 }]);
  const manager = createTabGroups(api), a = { sessionId: 'one', clientName: 'claude-code' };
  await Promise.all([1, 2, 3, 4].map(id => manager.join(id, a)).concat(manager.join(5, { ...a, sessionId: 'two' })));
  const ids = (await Promise.all([1, 2, 3, 4, 5].map(id => api.tabs.get(id)))).map(tab => tab.groupId);
  assert.equal(ids[0], ids[1]);
  assert.equal(new Set(ids).size, 4);
  assert.deepEqual([...groups.values()].map(g => g.color), ['cyan', 'blue', 'purple', 'orange']);
  assert.ok([...groups.values()].every(g => g.title === 'AI · Claude'));
});

test('pinned, foreign split-view partners and same-named user groups are protected', async () => {
  const { api, mutations } = fixture([{ id: 1, pinned: true }, { id: 2, groupId: 2 }, { id: 3, splitViewId: 5 }, { id: 4, splitViewId: 5, cookieStoreId: 'beta' }]);
  const manager = createTabGroups(api);
  await Promise.all([1, 2, 3].map(id => manager.join(id, { clientName: 'codex' })));
  await manager.close(2);
  assert.deepEqual(mutations, [['remove', 2]]);
  assert.ok((await api.tabs.get(1)).pinned);
});

test('configured prefix and fixed color apply to owned groups, and auto resumes rotation', async () => {
  const { api, groups } = fixture([{ id: 1 }, { id: 2 }, { id: 3 }]);
  const manager = createTabGroups(api);
  const session = { sessionId: 'one', clientName: 'Claude Code' };
  await manager.join(1, session);
  const id = (await api.tabs.get(1)).groupId;
  const custom = { groupPrefix: 'Emao', groupColor: 'red' };
  await manager.join(2, session, custom);
  assert.equal((await api.tabs.get(2)).groupId, id);
  assert.deepEqual(groups.get(id), { title: 'Emao · Claude', color: 'red' });
  await manager.join(3, { sessionId: 'two' }, custom);
  assert.deepEqual(groups.get((await api.tabs.get(3)).groupId), { title: 'Emao', color: 'red' });
  await manager.join(1, session);
  assert.deepEqual(groups.get(id), { title: 'AI · Claude', color: 'blue' });
});

test('session ownership survives restart, merges managed duplicates and ungroups before closing', async () => {
  const key = '[1,"alpha","a"]';
  const records = [3, 4].map(id => ({ id, key, title: 'AI · Codex', windowId: 1, cookieStoreId: 'alpha' }));
  const { api, mutations, cache } = fixture([{ id: 1, groupId: 3 }, { id: 2, groupId: 4 }, { id: 3, groupId: 7 }, { id: 4 }], { groups: records, colorIndex: 2 });
  const afterRestart = createTabGroups(api);
  await afterRestart.join(4, { sessionId: 'a', clientName: 'Codex' });
  assert.equal((await api.tabs.get(2)).groupId, 3);
  assert.equal((await api.tabs.get(3)).groupId, 7);
  assert.deepEqual(cache().groups.map(group => group.id), [3]);
  await afterRestart.close(4);
  assert.deepEqual(mutations.slice(-2), [['ungroup', 4], ['remove', 4]]);
  await afterRestart.close(2);
  await afterRestart.close(1);
  await afterRestart.join(3); // Allow removal events to flush in the same queue.
  assert.deepEqual(cache().groups, []);
});

test('unsupported browsers skip grouping and still close tabs', async () => {
  let removed;
  const manager = createTabGroups({ tabs: { remove: id => { removed = id; } } });
  assert.equal(manager.supported, false);
  await manager.join(1);
  await manager.close(1);
  assert.equal(removed, 1);
  for (const action of ['status', 'list_pages', 'tabs', 'open_browser', 'snapshot', 'find', 'screenshot', 'wait', 'inspect_target']) {
    assert.ok(!groupedActions.has(action), action);
  }
});
