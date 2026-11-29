import { groupedActions } from './tab-groups.js';
import { defaultSettings, normalizeSetting } from './settings.js';

const visualMessage = 'emao_overlay_action';
const pauseMessage = 'emao_overlay_pause';
const synchronizedActions = new Set(['click', 'hover', 'fill', 'type', 'insert_text', 'clear', 'select', 'check', 'download']);

// Call from the isolated world at the point where the action resolves its target.
export function notifyVisual(a, element) {
  if (!a.overlayToken) return;
  const rect = element?.getBoundingClientRect();
  if (!rect?.width || !rect.height) return;
  let box = { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, w = window;
  while (w !== w.top) {
    const owner = w.frameElement;
    if (!owner) break;
    const b = owner.getBoundingClientRect();
    const sx = b.width / (owner.offsetWidth || b.width || 1), sy = b.height / (owner.offsetHeight || b.height || 1);
    box = { x: b.x + (box.x + owner.clientLeft) * sx, y: b.y + (box.y + owner.clientTop) * sy,
      width: box.width * sx, height: box.height * sy };
    w = w.parent;
  }
  const top = w === w.top;
  if (!top) box = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const wait = synchronizedActions.has(a.action) && a.overlayMotion !== 'off' && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const api = globalThis.browser ?? globalThis.chrome;
  const sent = api.runtime.sendMessage({ type: visualMessage, token: a.overlayToken, top, point, box, wait });
  if (!wait) { void sent.catch(() => {}); return; }
  return sent.catch(() => false).then(ready => {
    if (ready !== true) throw Error('操作已取消。');
    const current = element.getBoundingClientRect();
    if (!element.isConnected || Math.hypot(current.x + current.width / 2 - rect.x - rect.width / 2,
      current.y + current.height / 2 - rect.y - rect.height / 2) > 3) throw Error('STALE_TARGET：指针移动期间目标位置已变化，请重新观察。');
  });
}

export function createOverlayController(api, adapter) {
  const chrome = typeof api.tabs.executeScript !== 'function';
  const states = new Map();
  const defaultEnabled = defaultSettings(adapter).overlay;

  async function command(tabId, frameId, message, inject = false, signal) {
    if (signal?.aborted) return;
    const send = () => api.tabs.sendMessage(tabId, { emaoOverlay: message }, { frameId });
    if (await send().catch(() => false) || !inject || signal?.aborted) return;
    try {
      if (chrome) {
        await api.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, files: ['overlay.js'] });
      } else {
        await api.tabs.executeScript(tabId, { frameId, matchAboutBlank: true, file: 'overlay.js' });
      }
      if (!signal?.aborted) await send();
    } catch { /* A tab may navigate, close, or reject extension scripts. */ }
  }

  function forTab(tabId) {
    if (!states.has(tabId)) states.set(tabId, { queue: Promise.resolve(), frame: 0, generation: 0 });
    return states.get(tabId);
  }

  function enqueue(state, job) {
    const next = state.queue.then(job);
    state.queue = next.catch(() => {});
    return next;
  }

  async function allFrames(tabId, message) {
    const frames = await api.webNavigation.getAllFrames({ tabId }).catch(() => null);
    await Promise.all((frames || [{ frameId: 0 }]).map(({ frameId }) => command(tabId, frameId, message)));
  }

  function disable(tabId) {
    const state = forTab(tabId);
    state.current = undefined;
    state.generation++;
    state.frame = 0;
    return enqueue(state, () => allFrames(tabId, { type: 'destroy' }));
  }

  async function disableAll() {
    const tabs = await api.tabs.query({});
    await Promise.all(tabs.map(({ id }) => disable(id)));
  }

  api.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.overlay && changes.overlay.oldValue !== changes.overlay.newValue &&
        !normalizeSetting('overlay', changes.overlay.newValue, defaultEnabled)) void disableAll().catch(() => {});
  });
  api.tabs.onRemoved.addListener(tabId => states.delete(tabId));

  function draw(tabId, state, current, frame, visual) {
    const { action, double, dx, dy, preferences, signal, token } = current;
    const generation = state.generation;
    const drawn = enqueue(state, async () => {
      if (state.generation !== generation || signal?.aborted) return;
      if (state.frame !== frame) {
        await command(tabId, state.frame, { type: 'mute' });
        state.frame = frame;
      }
      if (current.deferPresence && !current.began) {
        current.began = true;
        await command(tabId, 0, { type: 'begin', token, point: frame === 0 ? visual.point : undefined, preferences }, true, signal);
        if (current.ended) await command(tabId, 0, { type: 'end', token });
      }
      await command(tabId, frame, { type: 'draw', ...visual, token, action, double, dx, dy, preferences }, true, signal);
    });
    if (!visual.wait || !signal) return drawn.then(() => !signal?.aborted);
    let cancel;
    const cancelled = new Promise(resolve => {
      cancel = () => { void command(tabId, frame, { type: 'cancel', token }); resolve(false); };
      signal.addEventListener('abort', cancel, { once: true });
    });
    if (signal.aborted) cancel();
    return Promise.race([drawn.then(() => !signal.aborted), cancelled]).finally(() => signal.removeEventListener('abort', cancel));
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
    void ready.catch(() => {});
  }

  async function run(tabId, args, settings, work, signal) {
    const enabled = args.overlay ?? settings.overlay;
    if (!enabled && (args.overlay === false || (args.action !== 'screenshot' && states.get(tabId)?.current))) await disable(tabId);
    if (args.action === 'screenshot') {
      if (args.showOverlay ?? !settings.hideOverlayOnScreenshot) {
        await states.get(tabId)?.queue;
        return work(args);
      }
      const state = forTab(tabId), token = crypto.randomUUID();
      return enqueue(state, async () => {
        try {
          await allFrames(tabId, { type: 'conceal', token });
          return await work(args);
        } finally { await allFrames(tabId, { type: 'restore', token }); }
      });
    }
    if (!enabled || !groupedActions.has(args.action)) return work(args);

    const state = forTab(tabId), token = crypto.randomUUID();
    const { action, ref, selector, role, x, y, x2, y2, dx, dy, double } = args;
    const deferPresence = chrome && ['click', 'hover', 'download', 'wheel', 'drag'].includes(action);
    const preferences = { pointerMotion: settings.pointerMotion, showPresenceBar: settings.showPresenceBar };
    const current = { token, action, double, dx: action === 'scroll' ? x : dx, dy: action === 'scroll' ? y ?? 600 : dy, deferPresence, preferences, signal };
    const generation = state.generation;
    state.current = current;
    if (!deferPresence) enqueue(state, () => state.generation === generation && command(tabId, 0, { type: 'begin', token, preferences }, true));
    const drag = chrome && action === 'drag' && [x, y, x2, y2].every(Number.isFinite);
    const click = chrome && action === 'click' && !ref && !selector && !role && [x, y].every(Number.isFinite);
    let visual;
    if (drag || click) visual = { point: { x, y }, approach: drag };
    if (action === 'wheel') visual = { point: { x: x ?? 100, y: y ?? 100 } };
    if (action === 'scroll') visual = {};
    const end = () => {
      if (current.ended) return;
      current.ended = true;
      enqueue(state, () => command(tabId, 0, { type: 'end', token }));
    };
    signal?.addEventListener('abort', end, { once: true });
    try {
      if (visual) {
        if ((drag || click) && settings.pointerMotion !== 'off') visual.wait = (await api.tabs.get(tabId)).active;
        const ready = draw(tabId, state, current, 0, visual);
        if (visual.wait) await ready;
        else void ready.catch(() => {});
      }
      signal?.throwIfAborted();
      const onDragStart = drag ? duration => {
        void draw(tabId, state, current, 0, { from: { x, y }, point: { x: x2, y: y2 }, duration }).catch(() => {});
      } : undefined;
      return await work({ ...args, overlayToken: token, overlayMotion: settings.pointerMotion }, onDragStart);
    }
    finally { signal?.removeEventListener('abort', end); end(); }
  }

  return { run, handleMessage, disableAll };
}
