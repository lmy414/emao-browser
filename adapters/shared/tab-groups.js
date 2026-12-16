import { groupColors } from './settings.js';

export const groupedActions = new Set([
  'navigate', 'reload', 'click', 'fill', 'type', 'insert_text', 'clear', 'select', 'check', 'upload',
  'hover', 'press', 'scroll', 'wheel', 'drag', 'evaluate', 'download', 'download_url', 'focus',
]);

const storageKey = 'emaoTabGroups';
const storeId = tab => tab.cookieStoreId ?? '';
const inGroup = tab => Number.isInteger(tab.groupId) && tab.groupId >= 0;

function titleFor(clientName, prefix) {
  const name = String(clientName || '').trim();
  if (!name) return prefix;
  const known = /^(claude(?:[- ]code)?|open[- ]?code|codex)(?:\b|[-_])/i.exec(name)?.[1].toLowerCase();
  const label = known ? (known.startsWith('claude') ? 'Claude' : known.startsWith('open') ? 'OpenCode' : 'Codex') : name;
  return `${prefix} · ${Array.from(label.replace(/\s+/g, ' ')).slice(0, 18).join('')}`;
}

export function createTabGroups(api) {
  const supported = typeof api.tabs?.group === 'function' && typeof api.tabGroups?.update === 'function';
  if (!supported) return { supported, join: async () => {}, close: tabId => api.tabs.remove(tabId) };

  const session = api.storage?.session, managed = new Map();
  let colorIndex = 0;
  let queue = (async () => {
    const saved = (await session?.get(storageKey))?.[storageKey];
    for (const group of saved?.groups ?? []) managed.set(group.id, group);
    colorIndex = saved?.colorIndex ?? 0;
  })().catch(() => {});

  function serial(work) {
    const next = queue.then(work);
    queue = next.catch(() => {});
    return next;
  }

  async function save() {
    try { await session?.set({ [storageKey]: { groups: [...managed.values()], colorIndex } }); } catch { /* Keep the in-memory records. */ }
  }

  const members = (tabs, id) => tabs.filter(tab => tab.groupId === id);
  const owns = (tab, group, tabs) => group && tab.windowId === group.windowId && storeId(tab) === group.cookieStoreId &&
    members(tabs, group.id).every(member => storeId(member) === group.cookieStoreId);

  api.tabGroups.onRemoved?.addListener(({ id }) => {
    void serial(async () => { if (managed.delete(id)) await save(); });
  });
  api.tabs.onRemoved?.addListener((_tabId, { windowId, isWindowClosing }) => {
    void serial(async () => {
      const candidates = [...managed.values()].filter(group => group.windowId === windowId);
      if (!candidates.length) return;
      const tabs = isWindowClosing ? [] : await api.tabs.query({ windowId });
      let changed = false;
      for (const group of candidates) if (!members(tabs, group.id).length) changed = managed.delete(group.id) || changed;
      if (changed) await save();
    }).catch(() => {});
  });

  function join(tabId, { sessionId, clientName } = {}, { groupPrefix = 'AI', groupColor = 'auto' } = {}) {
    return serial(async () => {
      const { windowId } = await api.tabs.get(tabId);
      const tabs = await api.tabs.query({ windowId });
      const tab = tabs.find(candidate => candidate.id === tabId);
      if (!tab || tab.pinned) return;

      const cookieStoreId = storeId(tab), title = titleFor(clientName, groupPrefix);
      const key = JSON.stringify([tab.windowId, cookieStoreId, sessionId ?? '']);
      const owned = managed.get(tab.groupId);
      if (inGroup(tab) && owned?.key !== key) return;

      const safeToGroup = candidate => !candidate.pinned && !(Number.isInteger(candidate.splitViewId) && candidate.splitViewId >= 0 &&
        tabs.some(peer => peer.id !== candidate.id && peer.splitViewId === candidate.splitViewId &&
          (peer.pinned || storeId(peer) !== cookieStoreId || (inGroup(peer) && managed.get(peer.groupId)?.key !== key))));
      if (!safeToGroup(tab)) return;
      const eligible = [...managed.values()].filter(group => group.key === key &&
        members(tabs, group.id).length && owns(tab, group, tabs));
      if (inGroup(tab) && !eligible.includes(owned)) return;

      let group = eligible[0];
      if (!group) {
        const id = await api.tabs.group({ tabIds: [tabId], createProperties: { windowId: tab.windowId } });
        const color = groupColor === 'auto' ? groupColors[colorIndex++ % groupColors.length] : groupColor;
        group = { id, key, title, groupPrefix, groupColor, windowId: tab.windowId, cookieStoreId };
        managed.set(id, group);
        await save();
        await api.tabGroups.update(id, { title, color });
        return;
      }

      if (eligible.length > 1) {
        // Merge matching Emao groups only. A title alone never establishes ownership.
        const named = await Promise.all(eligible.map(async record => ({ record,
          title: api.tabGroups.get ? (await api.tabGroups.get(record.id)).title : record.title,
        })));
        if (owned && named.find(entry => entry.record === owned)?.title !== named[0].title) group = owned;
        const groupTitle = named.find(entry => entry.record === group).title;
        for (const duplicate of named.filter(entry => entry.record !== group && entry.title === groupTitle)) {
          const duplicates = members(tabs, duplicate.record.id);
          if (!duplicates.every(safeToGroup)) continue;
          await api.tabs.group({ tabIds: duplicates.map(member => member.id), groupId: group.id });
          managed.delete(duplicate.record.id);
          await save();
        }
      }
      if (!inGroup(tab)) await api.tabs.group({ tabIds: [tabId], groupId: group.id });
      const update = {};
      if ((group.groupPrefix ?? 'AI') !== groupPrefix) update.title = title;
      if ((group.groupColor ?? 'auto') !== groupColor) update.color = groupColor === 'auto' ? groupColors[colorIndex % groupColors.length] : groupColor;
      if (Object.keys(update).length) {
        await api.tabGroups.update(group.id, update);
        if (update.color && groupColor === 'auto') colorIndex++;
        Object.assign(group, { groupPrefix, groupColor, title: update.title ?? group.title });
        await save();
      }
    }).catch(() => {});
  }

  function close(tabId) {
    return serial(async () => {
      const tab = await api.tabs.get(tabId), group = managed.get(tab.groupId);
      if (!tab.pinned && group && tab.windowId === group.windowId && storeId(tab) === group.cookieStoreId) await api.tabs.ungroup(tabId);
      await api.tabs.remove(tabId);
    });
  }

  function switchWorkspace({ windowId, storeId: identity, sessionId, title, previous, ids }) {
    return serial(async () => {
      const tabs = await api.tabs.query({ windowId });
      for (const group of managed.values()) {
        if (group.windowId !== windowId || group.cookieStoreId !== identity) continue;
        const groupTabs = members(tabs, group.id);
        if (!groupTabs.length || groupTabs.some(t => storeId(t) !== identity || t.pinned)) continue;
        const current = group.key === JSON.stringify([windowId, identity, sessionId]);
        const shared = groupTabs.some(t => ids.includes(t.id));
        const leaving = previous.sessionId && previous.sessionId !== sessionId && group.key === JSON.stringify([windowId, identity, previous.sessionId]);
        if (!current && !shared && !leaving) continue;
        const collapsed = !current && !shared && !groupTabs.some(t => t.active || !previous.ids.includes(t.id));
        const update = { collapsed };
        if (current && title) update.title = title.slice(0, 28);
        await api.tabGroups.update(group.id, update).catch(() => {});
      }
    });
  }
  return { supported, join, close, switchWorkspace };
}
