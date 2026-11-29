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
  showPresenceBar: true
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
  return { supported, join, close };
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
  defaultSettings,
  groupedActions,
  settingsChanged
};
