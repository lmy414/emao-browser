// adapters/shared/settings.js
var groupColors = ["cyan", "blue", "purple", "orange", "green", "pink", "yellow", "red", "grey"];
var defaults = {
  autoGroup: true,
  defaultNewTabFront: false,
  overlay: true,
  hideOverlayOnScreenshot: true,
  groupPrefix: "AI",
  groupColor: "auto",
  pointerMotion: "smooth",
  showPresenceBar: true,
  reuseTaskPage: true,
  taskIdleMinutes: 15
};
function defaultSettings(adapter) {
  return { ...defaults, overlay: adapter !== "camoufox" };
}
function normalizeSetting(key, value, fallback = defaults[key]) {
  switch (key) {
    case "groupPrefix":
      return typeof value === "string" ? Array.from(value.trim()).slice(0, 12).join("").trimEnd() || fallback : fallback;
    case "groupColor":
      return value === "auto" || groupColors.includes(value) ? value : fallback;
    case "pointerMotion":
      return ["smooth", "snappy", "off"].includes(value) ? value : fallback;
    case "taskIdleMinutes":
      return [5, 15, 30, 60].includes(value) ? value : fallback;
    default:
      return typeof value === "boolean" ? value : fallback;
  }
}
var settingsChanged = (changes, area) => area === "local" && Object.keys(defaults).some((key) => changes[key] && changes[key].oldValue !== changes[key].newValue);
function createSettingsStore(api, adapter) {
  const recommendations = defaultSettings(adapter), keys = Object.keys(recommendations), storage = api.storage.local;
  const normalize = (key, value) => normalizeSetting(key, value, recommendations[key]);
  const read = async () => {
    const stored = await storage.get(keys);
    return Object.fromEntries(keys.map((key) => [key, normalize(key, stored[key])]));
  };
  let pending = Promise.resolve();
  function handleMessage(message, sender) {
    if (!["setSettings", "resetSettings"].includes(message?.type) || sender.id !== api.runtime.id || !sender.url?.startsWith(api.runtime.getURL(""))) return;
    const write = pending.then(async () => {
      if (message.type === "resetSettings") await storage.remove(keys);
      else {
        const patch = message.settings;
        if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw Error("\u8BBE\u7F6E\u683C\u5F0F\u65E0\u6548\u3002");
        await storage.set(Object.fromEntries(keys.filter((key) => Object.hasOwn(patch, key)).map((key) => [key, normalize(key, patch[key])])));
      }
      return { settings: await read() };
    });
    pending = write.catch(() => {
    });
    return write;
  }
  return { read, handleMessage };
}

// adapters/shared/tab-groups.js
var groupedActions = /* @__PURE__ */ new Set([
  "navigate",
  "reload",
  "click",
  "fill",
  "type",
  "insert_text",
  "clear",
  "select",
  "check",
  "upload",
  "hover",
  "press",
  "scroll",
  "wheel",
  "drag",
  "evaluate",
  "download",
  "download_url",
  "focus"
]);
var storageKey = "emaoTabGroups";
var storeId = (tab) => tab.cookieStoreId ?? "";
var inGroup = (tab) => Number.isInteger(tab.groupId) && tab.groupId >= 0;
function titleFor(clientName, prefix) {
  const name = String(clientName || "").trim();
  if (!name) return prefix;
  const known = /^(claude(?:[- ]code)?|open[- ]?code|codex)(?:\b|[-_])/i.exec(name)?.[1].toLowerCase();
  const label = known ? known.startsWith("claude") ? "Claude" : known.startsWith("open") ? "OpenCode" : "Codex" : name;
  return `${prefix} \xB7 ${Array.from(label.replace(/\s+/g, " ")).slice(0, 18).join("")}`;
}
function createTabGroups(api) {
  const supported = typeof api.tabs?.group === "function" && typeof api.tabGroups?.update === "function";
  if (!supported) return { supported, join: async () => {
  }, close: (tabId) => api.tabs.remove(tabId) };
  const session = api.storage?.session, managed = /* @__PURE__ */ new Map();
  let colorIndex = 0;
  let queue = (async () => {
    const saved = (await session?.get(storageKey))?.[storageKey];
    for (const group of saved?.groups ?? []) managed.set(group.id, group);
    colorIndex = saved?.colorIndex ?? 0;
  })().catch(() => {
  });
  function serial(work) {
    const next = queue.then(work);
    queue = next.catch(() => {
    });
    return next;
  }
  async function save() {
    try {
      await session?.set({ [storageKey]: { groups: [...managed.values()], colorIndex } });
    } catch {
    }
  }
  const members = (tabs, id) => tabs.filter((tab) => tab.groupId === id);
  const owns = (tab, group, tabs) => group && tab.windowId === group.windowId && storeId(tab) === group.cookieStoreId && members(tabs, group.id).every((member) => storeId(member) === group.cookieStoreId);
  api.tabGroups.onRemoved?.addListener(({ id }) => {
    void serial(async () => {
      if (managed.delete(id)) await save();
    });
  });
  api.tabs.onRemoved?.addListener((_tabId, { windowId, isWindowClosing }) => {
    void serial(async () => {
      const candidates = [...managed.values()].filter((group) => group.windowId === windowId);
      if (!candidates.length) return;
      const tabs = isWindowClosing ? [] : await api.tabs.query({ windowId });
      let changed = false;
      for (const group of candidates) if (!members(tabs, group.id).length) changed = managed.delete(group.id) || changed;
      if (changed) await save();
    }).catch(() => {
    });
  });
  function join(tabId, { sessionId, clientName } = {}, { groupPrefix = "AI", groupColor = "auto" } = {}) {
    return serial(async () => {
      const { windowId } = await api.tabs.get(tabId);
      const tabs = await api.tabs.query({ windowId });
      const tab = tabs.find((candidate) => candidate.id === tabId);
      if (!tab || tab.pinned) return;
      const cookieStoreId = storeId(tab), title = titleFor(clientName, groupPrefix);
      const key = JSON.stringify([tab.windowId, cookieStoreId, sessionId ?? ""]);
      const owned = managed.get(tab.groupId);
      if (inGroup(tab) && owned?.key !== key) return;
      const safeToGroup = (candidate) => !candidate.pinned && !(Number.isInteger(candidate.splitViewId) && candidate.splitViewId >= 0 && tabs.some((peer) => peer.id !== candidate.id && peer.splitViewId === candidate.splitViewId && (peer.pinned || storeId(peer) !== cookieStoreId || inGroup(peer) && managed.get(peer.groupId)?.key !== key)));
      if (!safeToGroup(tab)) return;
      const eligible = [...managed.values()].filter((group2) => group2.key === key && members(tabs, group2.id).length && owns(tab, group2, tabs));
      if (inGroup(tab) && !eligible.includes(owned)) return;
      let group = eligible[0];
      if (!group) {
        const id = await api.tabs.group({ tabIds: [tabId], createProperties: { windowId: tab.windowId } });
        const color = groupColor === "auto" ? groupColors[colorIndex++ % groupColors.length] : groupColor;
        group = { id, key, title, groupPrefix, groupColor, windowId: tab.windowId, cookieStoreId };
        managed.set(id, group);
        await save();
        await api.tabGroups.update(id, { title, color });
        return;
      }
      if (eligible.length > 1) {
        const named = await Promise.all(eligible.map(async (record) => ({
          record,
          title: api.tabGroups.get ? (await api.tabGroups.get(record.id)).title : record.title
        })));
        if (owned && named.find((entry) => entry.record === owned)?.title !== named[0].title) group = owned;
        const groupTitle = named.find((entry) => entry.record === group).title;
        for (const duplicate of named.filter((entry) => entry.record !== group && entry.title === groupTitle)) {
          const duplicates = members(tabs, duplicate.record.id);
          if (!duplicates.every(safeToGroup)) continue;
          await api.tabs.group({ tabIds: duplicates.map((member) => member.id), groupId: group.id });
          managed.delete(duplicate.record.id);
          await save();
        }
      }
      if (!inGroup(tab)) await api.tabs.group({ tabIds: [tabId], groupId: group.id });
      const update = {};
      if ((group.groupPrefix ?? "AI") !== groupPrefix) update.title = title;
      if ((group.groupColor ?? "auto") !== groupColor) update.color = groupColor === "auto" ? groupColors[colorIndex % groupColors.length] : groupColor;
      if (Object.keys(update).length) {
        await api.tabGroups.update(group.id, update);
        if (update.color && groupColor === "auto") colorIndex++;
        Object.assign(group, { groupPrefix, groupColor, title: update.title ?? group.title });
        await save();
      }
    }).catch(() => {
    });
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
        if (!groupTabs.length || groupTabs.some((t) => storeId(t) !== identity || t.pinned)) continue;
        const current = group.key === JSON.stringify([windowId, identity, sessionId]);
        const shared = groupTabs.some((t) => ids.includes(t.id));
        const leaving = previous.sessionId && previous.sessionId !== sessionId && group.key === JSON.stringify([windowId, identity, previous.sessionId]);
        if (!current && !shared && !leaving) continue;
        const collapsed = !current && !shared && !groupTabs.some((t) => t.active || !previous.ids.includes(t.id));
        const update = { collapsed };
        if (current && title) update.title = title.slice(0, 28);
        await api.tabGroups.update(group.id, update).catch(() => {
        });
      }
    });
  }
  return { supported, join, close, switchWorkspace };
}

// adapters/shared/agent-options.js
async function warmupPreferences(storage) {
  const { emaoDefaultAgent, emaoDisabledAgents } = await storage.get(["emaoDefaultAgent", "emaoDisabledAgents"]);
  return { defaultAgent: emaoDefaultAgent, disabledAgents: emaoDisabledAgents };
}

// adapters/shared/workspace-tabs.js
function installWorkspaceTabs(api, groups, taskTabs) {
  const key = "emaoWorkspaceTabs";
  const store = api.storage.session;
  let live = {}, queue = store?.get(key).then((data) => {
    live = data[key] || {};
  }).catch(() => {
  }) || Promise.resolve();
  function run(fn) {
    const next = queue.then(fn);
    queue = next.catch(() => {
    });
    return next;
  }
  async function activate({ windowId, sessionId, ids, title, storeId: storeId2 }) {
    const settings = await api.storage.local.get(["autoGroup", "groupColor", "groupPrefix"]);
    const tabs = (await api.tabs.query({ windowId })).filter((t) => !t.incognito && (t.cookieStoreId || "") === storeId2);
    const scope = JSON.stringify([windowId, storeId2]);
    const previous = live[scope] || { ids: [], inactive: [] };
    const active = tabs.filter((tab) => ids.includes(tab.id));
    const inactive = previous.inactive.filter((item) => !ids.includes(item.id) && tabs.some((t) => t.id === item.id && t.url === item.url));
    if (previous.sessionId !== sessionId) {
      for (const tab of tabs) if (previous.ids.includes(tab.id) && !ids.includes(tab.id)) {
        inactive.push({ id: tab.id, url: tab.url, since: Date.now() });
      }
    }
    live[scope] = { sessionId, ids: active.map((t) => t.id), inactive };
    await store?.set({ [key]: live });
    if (settings.autoGroup === false || !groups.supported) return;
    if (sessionId) for (const tab of active) await groups.join(tab.id, { sessionId }, settings);
    await groups.switchWorkspace({ windowId, storeId: storeId2, sessionId, title, previous, ids });
  }
  api.runtime.onMessage.addListener((m, sender, reply) => {
    if (m?.type !== "emao_workspace" || sender.id !== api.runtime.id || sender.url?.split(/[?#]/)[0] !== api.runtime.getURL("sidebar.html")) return;
    run(() => activate(m)).then(() => reply({ ok: true }), (e) => reply({ error: e.message }));
    return true;
  });
  api.alarms.create(key, { periodInMinutes: 1 });
  api.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name !== key) return;
    void run(async () => {
      const { workspaceIdle = 30 } = await api.storage.local.get("workspaceIdle");
      if (!workspaceIdle || !api.tabs.discard) return;
      const active = new Set(Object.values(live).flatMap((v) => v.ids));
      for (const [scope, state] of Object.entries(live)) {
        for (const item of [...state.inactive]) {
          if (Date.now() - item.since < workspaceIdle * 6e4 || active.has(item.id)) continue;
          const t = await api.tabs.get(item.id).catch(() => null);
          if (t && !t.discarded && t.url === item.url && scope === JSON.stringify([t.windowId, t.cookieStoreId || ""])) {
            const task = taskTabs.describe(t);
            if (t.active || t.audible || t.pinned || t.autoDiscardable === false || task && (!task.keep || task.waiting || task.paused)) continue;
            const [check] = await api.scripting.executeScript({
              target: { tabId: item.id },
              func: (url) => location.href === url && !document.querySelector("iframe,textarea,input:not([type=hidden]),[contenteditable],audio,video") && document.hidden,
              args: [t.url]
            }).catch(() => []);
            if (!check?.result) continue;
            await api.tabs.discard(item.id).catch(() => {
            });
          }
          state.inactive.splice(state.inactive.indexOf(item), 1);
        }
      }
      await store?.set({ [key]: live });
    });
  });
  api.windows?.onRemoved.addListener((windowId) => {
    void run(async () => {
      for (const scope of Object.keys(live)) if (JSON.parse(scope)[0] === windowId) delete live[scope];
      await store?.set({ [key]: live });
    });
  });
}

// adapters/shared/task-tabs.js
var taskActions = /* @__PURE__ */ new Set(["task_end", "task_keep", "task_pause", "task_touch", "task_cleanup"]);
var maxWorkingPages = 3;
var idleTimeout = 15 * 60 * 1e3;
var storageKey2 = "emaoTaskTabs";
var passiveActions = /* @__PURE__ */ new Set(["status", "list_pages", "tabs", "open_browser", "snapshot", "find"]);
var identityOf = (tab) => tab?.cookieStoreId ?? "";
var groupOf = (tab) => Number.isInteger(tab?.groupId) ? tab.groupId : -1;
var text = (value) => typeof value === "string" && value.trim() ? value.trim() : void 0;
var keyOf = (identity, sessionId, taskId) => JSON.stringify([identity, sessionId, taskId]);
function createTaskTabs(api, { now = () => Date.now(), idleMs = idleTimeout, maxPages = maxWorkingPages, close } = {}) {
  const session = api.storage?.session, tabs = /* @__PURE__ */ new Map(), tasks = /* @__PURE__ */ new Map(), joining = /* @__PURE__ */ new Set();
  const opening = /* @__PURE__ */ new Map();
  const remove = close ?? ((tabId) => api.tabs.remove(tabId));
  let reuse = true, reclaimAfter = idleMs;
  const refreshPolicy = (settings) => {
    reuse = normalizeSetting("reuseTaskPage", settings.reuseTaskPage);
    reclaimAfter = normalizeSetting("taskIdleMinutes", settings.taskIdleMinutes, idleMs / 6e4) * 6e4;
  };
  api.storage?.onChanged?.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.reuseTaskPage) reuse = normalizeSetting("reuseTaskPage", changes.reuseTaskPage.newValue);
    if (changes.taskIdleMinutes) reclaimAfter = normalizeSetting("taskIdleMinutes", changes.taskIdleMinutes.newValue) * 6e4;
  });
  let queue = (async () => {
    if (api.storage?.local) refreshPolicy(await api.storage.local.get(["reuseTaskPage", "taskIdleMinutes"]).catch(() => ({})));
    const saved = (await session?.get(storageKey2))?.[storageKey2];
    for (const record of saved?.tabs ?? []) if (Number.isInteger(record?.tabId)) tabs.set(record.tabId, { ...record });
    for (const task of saved?.tasks ?? []) if (task?.key) tasks.set(task.key, { ...task });
    const live = new Set((await api.tabs.query({}).catch(() => [])).map((tab) => tab.id));
    let changed = false;
    for (const tabId of [...tabs.keys()]) if (!live.has(tabId)) changed = tabs.delete(tabId) || changed;
    if (changed) await save();
  })().catch(() => {
  });
  function serial(work) {
    const next = queue.then(work);
    queue = next.catch(() => {
    });
    return next;
  }
  async function save() {
    try {
      await session?.set({ [storageKey2]: { version: 1, tabs: [...tabs.values()], tasks: [...tasks.values()] } });
    } catch {
    }
  }
  function taskFor(a, identity) {
    const sessionId = text(a?.sessionId);
    if (!sessionId) return void 0;
    const taskId = text(a?.taskId) ?? "default";
    const key = keyOf(identity, sessionId, taskId);
    let task = tasks.get(key);
    if (!task) {
      task = { key, sessionId, taskId, identity, paused: false, waiting: false, lastActivity: now(), createdAt: now() };
      tasks.set(key, task);
    }
    return task;
  }
  async function verify(record) {
    const tab = await api.tabs.get(record.tabId).catch(() => null);
    if (!tab) {
      tabs.delete(record.tabId);
      return null;
    }
    if (identityOf(tab) !== record.identity) {
      tabs.delete(record.tabId);
      return null;
    }
    if (tab.windowId !== record.windowId || !joining.has(tab.id) && groupOf(tab) !== record.groupId) record.takenOver = true;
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
  const waiting = (task) => task?.waiting && (!task.waitUntil || now() < task.waitUntil);
  const reclaimable = (record, task) => !record.keep && !record.takenOver && !task.paused && !waiting(task);
  async function reclaim(entries, task) {
    let closed = 0, kept = 0;
    for (const { record } of entries) {
      if (!reclaimable(record, task)) {
        kept++;
        continue;
      }
      const current = await api.tabs.get(record.tabId).catch(() => null);
      if (!current || identityOf(current) !== record.identity || current.windowId !== record.windowId || current.pinned || groupOf(current) !== record.groupId) {
        kept++;
        continue;
      }
      tabs.delete(record.tabId);
      try {
        await remove(record.tabId);
        closed++;
      } catch {
        tabs.set(record.tabId, record);
        kept++;
      }
    }
    return { closed, kept };
  }
  function plan(a, { identity = "" } = {}) {
    return serial(async () => {
      const task = taskFor(a, identity);
      if (!task) return { mode: "legacy" };
      task.lastActivity = now();
      const decide = async () => {
        if (task.paused) return { mode: "blocked", reason: "TASK_PAUSED\uFF1A\u7528\u6237\u5DF2\u63A5\u7BA1\u8BE5\u4EFB\u52A1\uFF0C\u8BF7\u7B49\u5F85\u7528\u6237\u4EA4\u8FD8\u540E\u518D\u7EE7\u7EED\u3002" };
        if (a?.action === "open" && a.newTab !== true && text(a.pageId)) return { mode: "navigate" };
        const entries = await pagesOf(task);
        const available = entries.filter(({ record }) => !record.keep && !record.takenOver);
        const main = available.find(({ record }) => record.main) ?? available.at(-1);
        const forceNew = a?.action === "new_page" || a?.newTab === true || !reuse && a.newTab === void 0;
        if (!forceNew && main) return { mode: "reuse", tabId: main.record.tabId, reused: true };
        if (!forceNew && a?.action === "open" && a.newTab === false) return { mode: "navigate" };
        if (entries.length < maxPages) return { mode: "create", reused: false };
        const spare = available.filter(({ record }) => record !== main?.record).at(-1) ?? main;
        if (spare) return { mode: "reuse", tabId: spare.record.tabId, reused: true, limit: maxPages };
        return { mode: "blocked", reason: `TASK_PAGE_LIMIT\uFF1A\u4EFB\u52A1\u6700\u591A\u540C\u65F6\u4F7F\u7528 ${maxPages} \u4E2A\u5DE5\u4F5C\u9875\uFF0C\u4E14\u6CA1\u6709\u53EF\u590D\u7528\u7684\u4E34\u65F6\u9875\u3002\u8BF7\u5148\u7ED3\u675F\u4EFB\u52A1\uFF0C\u6216\u8BA9\u7528\u6237\u4EA4\u8FD8\u9875\u9762\u3002` };
      };
      const result = await decide();
      await save();
      return result;
    });
  }
  function claim(tabId, a, { identity = "", origin = "agent", openerTabId = null } = {}) {
    return serial(async () => {
      if (!text(a?.sessionId)) return void 0;
      const tab = await api.tabs.get(tabId).catch(() => null);
      if (!tab || identityOf(tab) !== identity) return void 0;
      const task = taskFor(a, identity);
      const existing = tabs.get(tabId);
      if (existing) return existing.taskKey === task.key ? existing : void 0;
      const record = {
        tabId,
        taskKey: task.key,
        sessionId: task.sessionId,
        taskId: task.taskId,
        identity,
        windowId: tab.windowId,
        groupId: groupOf(tab),
        origin,
        openerTabId,
        main: ![...tabs.values()].some((other) => other.taskKey === task.key),
        keep: false,
        takenOver: false,
        reobserve: false,
        createdAt: now(),
        lastActivity: now()
      };
      tabs.set(tabId, record);
      await save();
      return record;
    });
  }
  function touch(a, { identity = "" } = {}) {
    return serial(async () => {
      const task = taskFor(a, identity);
      if (!task) return { closed: 0, kept: 0, touched: false };
      task.lastActivity = now();
      if (a?.waiting !== void 0 || a.action && a.action !== "task_touch") {
        task.waiting = a.waiting === true;
        task.waitUntil = task.waiting && a.waitMs ? now() + a.waitMs : null;
      }
      await save();
      return { closed: 0, kept: 0, touched: true, waiting: task.waiting, lastActivity: task.lastActivity };
    });
  }
  function end(a, { identity = "", keepTabIds = [] } = {}) {
    return serial(async () => {
      const task = taskFor(a, identity);
      if (!task) throw Error("TASK_REQUIRED\uFF1A\u7F3A\u5C11 sessionId\uFF0C\u65E0\u6CD5\u7ED3\u675F\u4EFB\u52A1\u3002");
      const keep2 = new Set(keepTabIds.filter(Number.isInteger));
      const entries = await pagesOf(task);
      for (const { record } of entries) if (keep2.has(record.tabId)) record.keep = true;
      if (task.paused || waiting(task)) throw Error("TASK_WAITING\uFF1A\u7528\u6237\u63A5\u7BA1\u6216\u7B49\u5F85\u786E\u8BA4\u671F\u95F4\u4E0D\u80FD\u7ED3\u675F\u4EFB\u52A1\u3002");
      const result = await reclaim(entries, task);
      if (entries.every(({ record }) => !tabs.has(record.tabId) || record.keep || record.takenOver)) tasks.delete(task.key);
      await save();
      return { ...result, ended: true };
    });
  }
  function keep(a, { identity = "", tabId, pageId } = {}) {
    return serial(async () => {
      const task = taskFor(a, identity);
      const record = tabs.get(tabId);
      if (!task || !record || record.taskKey !== task.key) throw Error("NOT_TASK_PAGE\uFF1A\u8BE5\u9875\u9762\u4E0D\u5C5E\u4E8E\u5F53\u524D\u4EFB\u52A1\uFF0C\u65E0\u6CD5\u6807\u8BB0\u4E3A\u7528\u6237\u4FDD\u7559\u3002");
      if (!await verify(record)) throw Error("NOT_TASK_PAGE\uFF1A\u9875\u9762\u5DF2\u5173\u95ED\u6216\u5F52\u5C5E\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0 list_pages\u3002");
      record.keep = true;
      await save();
      return { closed: 0, kept: 1, pageId };
    });
  }
  function pause(a, { identity = "", paused = false } = {}) {
    return serial(async () => {
      const task = taskFor(a, identity);
      if (!task) throw Error("TASK_REQUIRED\uFF1A\u7F3A\u5C11 sessionId\uFF0C\u65E0\u6CD5\u6682\u505C\u4EFB\u52A1\u3002");
      task.paused = paused === true;
      task.lastActivity = now();
      let pages = 0;
      for (const record of tabs.values()) {
        if (record.taskKey !== task.key) continue;
        pages++;
        if (!task.paused) record.reobserve = true;
      }
      await save();
      return { closed: 0, kept: pages, paused: task.paused };
    });
  }
  function cleanup(a, { identity = "", idleOnly = false } = {}) {
    return serial(async () => {
      const targets = idleOnly ? [...tasks.values()] : [taskFor(a, identity)].filter(Boolean);
      let closed = 0, kept = 0, tasksCleaned = 0;
      for (const task of targets) {
        if (task.identity !== identity) continue;
        if (idleOnly && now() - (task.lastActivity ?? 0) < reclaimAfter) continue;
        const entries = await pagesOf(task);
        const result = await reclaim(entries, task);
        closed += result.closed;
        kept += result.kept;
        tasksCleaned++;
        if (!entries.some(({ record }) => tabs.has(record.tabId))) tasks.delete(task.key);
      }
      for (const [tabId, record] of [...tabs]) if (!tasks.has(record.taskKey) && !record.keep) tabs.delete(tabId);
      await save();
      return { closed, kept, tasks: tasksCleaned };
    });
  }
  function guard(a, { identity = "", tabId } = {}) {
    const sessionId = text(a?.sessionId);
    if (!sessionId) return;
    const key = keyOf(identity, sessionId, text(a?.taskId) ?? "default");
    const task = tasks.get(key);
    if (passiveActions.has(a?.action)) return;
    if (task?.paused) throw Error("TASK_PAUSED\uFF1A\u7528\u6237\u5DF2\u63A5\u7BA1\u8BE5\u4EFB\u52A1\uFF0C\u81EA\u52A8\u5316\u5DF2\u505C\u6B62\u6D3E\u53D1\u64CD\u4F5C\u3002");
    const record = Number.isInteger(tabId) ? tabs.get(tabId) : void 0;
    if (!record) return;
    if (tasks.get(record.taskKey)?.paused) throw Error("TASK_PAUSED\uFF1A\u7528\u6237\u5DF2\u63A5\u7BA1\u8BE5\u9875\u9762\u3002");
    if (record.taskKey !== key && !record.keep && tasks.has(record.taskKey)) throw Error("TASK_MISMATCH\uFF1A\u8BE5\u9875\u5C5E\u4E8E\u5176\u4ED6\u4EFB\u52A1\uFF0C\u8BF7\u68C0\u67E5 taskId\u3002");
    if (record.takenOver) throw Error("PAGE_TAKEN_OVER\uFF1A\u7528\u6237\u5DF2\u63A5\u7BA1\u8BE5\u9875\u9762\uFF0C\u81EA\u52A8\u5316\u5DF2\u505C\u6B62\u6D3E\u53D1\u64CD\u4F5C\u3002");
    if (record.reobserve) throw Error("TASK_RESUMED\uFF1A\u7528\u6237\u5DF2\u4EA4\u8FD8\u9875\u9762\uFF0C\u8BF7\u5148 snapshot \u91CD\u65B0\u89C2\u5BDF\u9875\u9762\u518D\u7EE7\u7EED\u3002");
  }
  function observed(tabId) {
    return serial(async () => {
      const record = tabs.get(tabId);
      if (record?.reobserve) {
        record.reobserve = false;
        await save();
      }
    });
  }
  async function grouping(tabId, work) {
    joining.add(tabId);
    try {
      await work();
      await serial(async () => {
        const record = tabs.get(tabId);
        if (!record) return;
        const tab = await api.tabs.get(tabId).catch(() => null);
        if (tab && identityOf(tab) === record.identity) {
          record.groupId = groupOf(tab);
          await save();
        }
      });
    } finally {
      joining.delete(tabId);
    }
  }
  function describe(tab) {
    const record = tabs.get(tab?.id);
    if (!record || identityOf(tab) !== record.identity) return void 0;
    const task = tasks.get(record.taskKey);
    return {
      // A pinned tab is protected even before the next verification persists it.
      sessionId: record.sessionId,
      taskId: record.taskId,
      keep: record.keep === true || tab.pinned === true,
      origin: record.origin,
      main: record.main === true,
      takenOver: record.takenOver === true || tab.windowId !== record.windowId,
      paused: task?.paused === true,
      waiting: !!waiting(task),
      reobserve: record.reobserve === true,
      lastActivity: task?.lastActivity ?? record.lastActivity
    };
  }
  async function duringAction(tabId, a, work) {
    const record = tabs.get(tabId);
    if (!record || record.keep || record.takenOver || a.sessionId !== record.sessionId || (a.taskId || "default") !== record.taskId || !["click", "press", "evaluate"].includes(a.action)) return work();
    opening.set(tabId, record.taskKey);
    try {
      return await work();
    } finally {
      opening.delete(tabId);
    }
  }
  async function adopt(tab, key) {
    const openerTabId = tab?.openerTabId;
    if (!Number.isInteger(openerTabId) || tabs.has(tab?.id)) return;
    const opener = tabs.get(openerTabId);
    if (!opener || opener.taskKey !== key || opener.takenOver || opener.keep) return;
    const source = await api.tabs.get(openerTabId).catch(() => null);
    if (!source || identityOf(source) !== opener.identity || identityOf(tab) !== opener.identity) return;
    const task = tasks.get(opener.taskKey);
    if (!task || task.paused || source.pinned || source.windowId !== opener.windowId || tab.windowId !== opener.windowId || [...tabs.values()].filter((r) => r.taskKey === key).length >= maxPages) return;
    tabs.set(tab.id, {
      tabId: tab.id,
      taskKey: task.key,
      sessionId: task.sessionId,
      taskId: task.taskId,
      identity: opener.identity,
      windowId: tab.windowId,
      groupId: groupOf(tab),
      origin: "popup",
      openerTabId,
      main: false,
      keep: false,
      takenOver: false,
      reobserve: false,
      createdAt: now(),
      lastActivity: now()
    });
    await save();
  }
  async function watch(tabId, changeInfo, tab) {
    const record = tabs.get(tabId);
    if (!record || joining.has(tabId)) return;
    let changed = false;
    if (changeInfo && "groupId" in changeInfo && changeInfo.groupId !== record.groupId) {
      record.takenOver = true;
      changed = true;
    }
    if (changeInfo?.pinned === true && !record.keep) {
      record.keep = true;
      changed = true;
    }
    if (tab && tab.windowId !== record.windowId) {
      record.takenOver = true;
      changed = true;
    }
    if (changed) await save();
  }
  api.tabs.onRemoved?.addListener((tabId) => {
    void serial(async () => {
      if (tabs.delete(tabId)) await save();
    }).catch(() => {
    });
  });
  api.tabs.onCreated?.addListener((tab) => {
    const key = opening.get(tab.openerTabId);
    if (key) void serial(() => adopt(tab, key)).catch(() => {
    });
  });
  api.tabs.onUpdated?.addListener((tabId, changeInfo, tab) => {
    void serial(() => watch(tabId, changeInfo, tab)).catch(() => {
    });
  });
  api.tabs.onAttached?.addListener((tabId) => {
    void serial(async () => {
      const record = tabs.get(tabId);
      if (record && !record.takenOver) {
        record.takenOver = true;
        await save();
      }
    }).catch(() => {
    });
  });
  return {
    ready: () => queue,
    plan,
    claim,
    touch,
    end,
    keep,
    pause,
    cleanup,
    guard,
    observed,
    grouping,
    describe,
    duringAction
  };
}

// adapters/shared/overlay-controller.js
var visualMessage = "emao_overlay_action";
var pauseMessage = "emao_overlay_pause";
function createOverlayController(api, adapter) {
  const chrome = typeof api.tabs.executeScript !== "function";
  const states = /* @__PURE__ */ new Map();
  const defaultEnabled = defaultSettings(adapter).overlay;
  async function command(tabId, frameId, message, inject = false, signal) {
    if (signal?.aborted) return;
    const send = () => api.tabs.sendMessage(tabId, { emaoOverlay: message }, { frameId });
    if (await send().catch(() => false) || !inject || signal?.aborted) return;
    try {
      if (chrome) {
        await api.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, files: ["overlay.js"] });
      } else {
        await api.tabs.executeScript(tabId, { frameId, matchAboutBlank: true, file: "overlay.js" });
      }
      if (!signal?.aborted) await send();
    } catch {
    }
  }
  function forTab(tabId) {
    if (!states.has(tabId)) states.set(tabId, { queue: Promise.resolve(), frame: 0, generation: 0 });
    return states.get(tabId);
  }
  function enqueue(state, job) {
    const next = state.queue.then(job);
    state.queue = next.catch(() => {
    });
    return next;
  }
  async function allFrames(tabId, message) {
    const frames = await api.webNavigation.getAllFrames({ tabId }).catch(() => null);
    await Promise.all((frames || [{ frameId: 0 }]).map(({ frameId }) => command(tabId, frameId, message)));
  }
  function disable(tabId) {
    const state = forTab(tabId);
    state.current = void 0;
    state.generation++;
    state.frame = 0;
    return enqueue(state, () => allFrames(tabId, { type: "destroy" }));
  }
  async function disableAll() {
    const tabs = await api.tabs.query({});
    await Promise.all(tabs.map(({ id }) => disable(id)));
  }
  api.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.overlay && changes.overlay.oldValue !== changes.overlay.newValue && !normalizeSetting("overlay", changes.overlay.newValue, defaultEnabled)) void disableAll().catch(() => {
    });
  });
  api.tabs.onRemoved.addListener((tabId) => states.delete(tabId));
  function draw(tabId, state, current, frame, visual) {
    const { action, double, dx, dy, preferences, signal, token } = current;
    const generation = state.generation;
    const drawn = enqueue(state, async () => {
      if (state.generation !== generation || signal?.aborted) return;
      if (state.frame !== frame) {
        await command(tabId, state.frame, { type: "mute" });
        state.frame = frame;
      }
      if (current.deferPresence && !current.began) {
        current.began = true;
        await command(tabId, 0, { type: "begin", token, point: frame === 0 ? visual.point : void 0, preferences }, true, signal);
        if (current.ended) await command(tabId, 0, { type: "end", token });
      }
      await command(tabId, frame, { type: "draw", ...visual, token, action, double, dx, dy, preferences }, true, signal);
    });
    if (!visual.wait || !signal) return drawn.then(() => !signal?.aborted);
    let cancel;
    const cancelled = new Promise((resolve) => {
      cancel = () => {
        void command(tabId, frame, { type: "cancel", token });
        resolve(false);
      };
      signal.addEventListener("abort", cancel, { once: true });
    });
    if (signal.aborted) cancel();
    return Promise.race([drawn.then(() => !signal.aborted), cancelled]).finally(() => signal.removeEventListener("abort", cancel));
  }
  function handleMessage(message, sender, pause) {
    if (sender.id !== api.runtime.id || !sender.tab) return;
    if (message?.type === pauseMessage) return pause(true);
    if (message?.type !== visualMessage) return;
    const tabId = sender.tab.id, state = states.get(tabId), current = state?.current;
    if (!current || current.token !== message.token || current.signal?.aborted) return Promise.resolve(false);
    const { point, box, top } = message;
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
    const ready = draw(tabId, state, current, top ? 0 : sender.frameId ?? 0, { point, box, wait: message.wait === true });
    if (message.wait) return ready;
    void ready.catch(() => {
    });
  }
  async function run(tabId, args, settings, work, signal) {
    const enabled = args.overlay ?? settings.overlay;
    if (!enabled && (args.overlay === false || args.action !== "screenshot" && states.get(tabId)?.current)) await disable(tabId);
    if (args.action === "screenshot") {
      if (args.showOverlay ?? !settings.hideOverlayOnScreenshot) {
        await states.get(tabId)?.queue;
        return work(args);
      }
      const state2 = forTab(tabId), token2 = crypto.randomUUID();
      return enqueue(state2, async () => {
        try {
          await allFrames(tabId, { type: "conceal", token: token2 });
          return await work(args);
        } finally {
          await allFrames(tabId, { type: "restore", token: token2 });
        }
      });
    }
    if (!enabled || !groupedActions.has(args.action)) return work(args);
    const state = forTab(tabId), token = crypto.randomUUID();
    const { action, ref, selector, role, x, y, x2, y2, dx, dy, double } = args;
    const deferPresence = chrome && ["click", "hover", "download", "wheel", "drag"].includes(action);
    const preferences = { pointerMotion: settings.pointerMotion, showPresenceBar: settings.showPresenceBar };
    const current = { token, action, double, dx: action === "scroll" ? x : dx, dy: action === "scroll" ? y ?? 600 : dy, deferPresence, preferences, signal };
    const generation = state.generation;
    state.current = current;
    if (!deferPresence) enqueue(state, () => state.generation === generation && command(tabId, 0, { type: "begin", token, preferences }, true));
    const drag = chrome && action === "drag" && [x, y, x2, y2].every(Number.isFinite);
    const click = chrome && action === "click" && !ref && !selector && !role && [x, y].every(Number.isFinite);
    let visual;
    if (drag || click) visual = { point: { x, y }, approach: drag };
    if (action === "wheel") visual = { point: { x: x ?? 100, y: y ?? 100 } };
    if (action === "scroll") visual = {};
    const end = () => {
      if (current.ended) return;
      current.ended = true;
      enqueue(state, () => command(tabId, 0, { type: "end", token }));
    };
    signal?.addEventListener("abort", end, { once: true });
    try {
      if (visual) {
        if ((drag || click) && settings.pointerMotion !== "off") visual.wait = (await api.tabs.get(tabId)).active;
        const ready = draw(tabId, state, current, 0, visual);
        if (visual.wait) await ready;
        else void ready.catch(() => {
        });
      }
      signal?.throwIfAborted();
      const onDragStart = drag ? (duration) => {
        void draw(tabId, state, current, 0, { from: { x, y }, point: { x: x2, y: y2 }, duration }).catch(() => {
        });
      } : void 0;
      return await work({ ...args, overlayToken: token, overlayMotion: settings.pointerMotion }, onDragStart);
    } finally {
      signal?.removeEventListener("abort", end);
      end();
    }
  }
  return { run, handleMessage, disableAll };
}
export {
  createOverlayController,
  createSettingsStore,
  createTabGroups,
  createTaskTabs,
  defaultSettings,
  groupedActions,
  idleTimeout,
  installWorkspaceTabs,
  maxWorkingPages,
  settingsChanged,
  taskActions,
  warmupPreferences
};
