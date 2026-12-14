export const groupColors = ['cyan', 'blue', 'purple', 'orange', 'green', 'pink', 'yellow', 'red', 'grey'];

const defaults = {
  autoGroup: true,
  defaultNewTabFront: false,
  overlay: true,
  hideOverlayOnScreenshot: true,
  groupPrefix: 'AI',
  groupColor: 'auto',
  pointerMotion: 'smooth',
  showPresenceBar: true,
  reuseTaskPage: true,
  taskIdleMinutes: 15,
};

export function defaultSettings(adapter) {
  return { ...defaults, overlay: adapter !== 'camoufox' };
}

export function normalizeSetting(key, value, fallback = defaults[key]) {
  switch (key) {
    case 'groupPrefix':
      return typeof value === 'string' ? Array.from(value.trim()).slice(0, 12).join('').trimEnd() || fallback : fallback;
    case 'groupColor':
      return value === 'auto' || groupColors.includes(value) ? value : fallback;
    case 'pointerMotion':
      return ['smooth', 'snappy', 'off'].includes(value) ? value : fallback;
    case 'taskIdleMinutes':
      return [5, 15, 30, 60].includes(value) ? value : fallback;
    default:
      return typeof value === 'boolean' ? value : fallback;
  }
}

export const settingsChanged = (changes, area) => area === 'local' &&
  Object.keys(defaults).some(key => changes[key] && changes[key].oldValue !== changes[key].newValue);

export function createSettingsStore(api, adapter) {
  const recommendations = defaultSettings(adapter), keys = Object.keys(recommendations), storage = api.storage.local;
  const normalize = (key, value) => normalizeSetting(key, value, recommendations[key]);
  const read = async () => {
    const stored = await storage.get(keys);
    return Object.fromEntries(keys.map(key => [key, normalize(key, stored[key])]));
  };
  let pending = Promise.resolve();

  function handleMessage(message, sender) {
    if (!['setSettings', 'resetSettings'].includes(message?.type) ||
        sender.id !== api.runtime.id || !sender.url?.startsWith(api.runtime.getURL(''))) return;

    const write = pending.then(async () => {
      if (message.type === 'resetSettings') await storage.remove(keys);
      else {
        const patch = message.settings;
        if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw Error('设置格式无效。');
        await storage.set(Object.fromEntries(keys.filter(key => Object.hasOwn(patch, key)).map(key => [key, normalize(key, patch[key])])));
      }
      return { settings: await read() };
    });
    pending = write.catch(() => {});
    return write;
  }

  return { read, handleMessage };
}
