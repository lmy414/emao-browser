// Only tabs explicitly associated by the extension are candidates for discard.
// Live tab IDs are session-scoped, never restored from the disk snapshot.
export function installWorkspaceTabs(api, groups, taskTabs) {
  const key = 'emaoWorkspaceTabs';
  const store = api.storage.session;
  let live = {}, queue = store?.get(key).then(data => { live = data[key] || {}; }).catch(() => {}) || Promise.resolve();
  function run(fn) {
    const next = queue.then(fn);
    queue = next.catch(() => {});
    return next;
  }
  async function activate({ windowId, sessionId, ids, title, storeId }) {
    const settings = await api.storage.local.get(['autoGroup', 'groupColor', 'groupPrefix']);
    const tabs = (await api.tabs.query({ windowId })).filter(t => !t.incognito && (t.cookieStoreId || '') === storeId);
    const scope = JSON.stringify([windowId, storeId]);
    const previous = live[scope] || { ids: [], inactive: [] };
    const active = tabs.filter(tab => ids.includes(tab.id));
    const inactive = previous.inactive.filter(item => !ids.includes(item.id) && tabs.some(t => t.id === item.id && t.url === item.url));
    if (previous.sessionId !== sessionId) {
      for (const tab of tabs) if (previous.ids.includes(tab.id) && !ids.includes(tab.id)) {
        inactive.push({ id: tab.id, url: tab.url, since: Date.now() });
      }
    }
    live[scope] = { sessionId, ids: active.map(t => t.id), inactive };
    await store?.set({ [key]: live });
    if (settings.autoGroup === false || !groups.supported) return;
    if (sessionId) for (const tab of active) await groups.join(tab.id, { sessionId }, settings);
    await groups.switchWorkspace({ windowId, storeId, sessionId, title, previous, ids });
  }
  api.runtime.onMessage.addListener((m, sender, reply) => {
    if (m?.type !== 'emao_workspace' || sender.id !== api.runtime.id || sender.url?.split(/[?#]/)[0] !== api.runtime.getURL('sidebar.html')) return;
    run(() => activate(m)).then(() => reply({ ok: true }), e => reply({ error: e.message }));
    return true;
  });
  api.alarms.create(key, { periodInMinutes: 1 });
  api.alarms.onAlarm.addListener(alarm => {
    if (alarm.name !== key) return;
    void run(async () => {
      const { workspaceIdle = 30 } = await api.storage.local.get('workspaceIdle');
      if (!workspaceIdle || !api.tabs.discard) return;
      const active = new Set(Object.values(live).flatMap(v => v.ids));
      for (const [scope, state] of Object.entries(live)) {
        for (const item of [...state.inactive]) {
          if (Date.now() - item.since < workspaceIdle * 60000 || active.has(item.id)) continue;
          const t = await api.tabs.get(item.id).catch(() => null);
          if (t && !t.discarded && t.url === item.url && scope === JSON.stringify([t.windowId, t.cookieStoreId || ''])) {
            const task = taskTabs.describe(t);
            if (t.active || t.audible || t.pinned || t.autoDiscardable === false || (task && (!task.keep || task.waiting || task.paused))) continue;
            const [check] = await api.scripting.executeScript({ target: { tabId: item.id }, func: url =>
              location.href === url && !document.querySelector('iframe,textarea,input:not([type=hidden]),[contenteditable],audio,video') && document.hidden,
              args: [t.url] }).catch(() => []);
            if (!check?.result) continue;
            await api.tabs.discard(item.id).catch(() => {});
          }
          state.inactive.splice(state.inactive.indexOf(item), 1);
        }
      }
      await store?.set({ [key]: live });
    });
  });
  api.windows?.onRemoved.addListener(windowId => { void run(async () => {
    for (const scope of Object.keys(live)) if (JSON.parse(scope)[0] === windowId) delete live[scope];
    await store?.set({ [key]: live });
  }); });
}
