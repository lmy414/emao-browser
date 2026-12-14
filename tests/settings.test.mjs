import assert from 'node:assert/strict';
import test from 'node:test';
import { createSettingsStore, defaultSettings, settingsChanged } from '../adapters/shared/settings.js';

const expected = {
  autoGroup: true, defaultNewTabFront: false, overlay: true, hideOverlayOnScreenshot: true,
  groupPrefix: 'AI', groupColor: 'auto', pointerMotion: 'smooth', showPresenceBar: true,
  reuseTaskPage: true, taskIdleMinutes: 15,
};

function fixture(stored = {}) {
  const runtime = { id: 'extension', getURL: () => 'extension://emao/' };
  const api = { runtime, storage: { local: {
    async get(keys) { return Object.fromEntries(keys.map(key => [key, stored[key]])); },
    async set(patch) { Object.assign(stored, patch); },
    async remove(keys) { for (const key of keys) delete stored[key]; },
  } } };
  return { api, sender: { id: runtime.id, url: 'extension://emao/panel.html' }, stored };
}

test('all settings have validated defaults, including legacy storage and the Camoufox overlay default', async () => {
  assert.deepEqual(defaultSettings('chromium'), expected);
  assert.deepEqual(defaultSettings('firefox'), expected);
  const { api } = fixture({ overlay: 'false', autoGroup: false, groupPrefix: ' ', groupColor: 'navy', pointerMotion: 5 });
  assert.deepEqual(await createSettingsStore(api, 'camoufox').read(), { ...expected, autoGroup: false, overlay: false });
  assert.equal(settingsChanged({ pointerMotion: { oldValue: 'off' } }, 'local'), true);
  assert.equal(settingsChanged({ overlay: { oldValue: false, newValue: false }, emaoPanelTheme: { newValue: 'dark' } }, 'local'), false);
});

test('settings writes validate patches, preserve unrelated data and serialize reset with edits', async () => {
  const { api, sender, stored } = fixture({ emaoPanelTheme: 'dark', paused: true });
  const store = createSettingsStore(api, 'camoufox');
  const set = settings => store.handleMessage({ type: 'setSettings', settings }, sender);
  assert.equal(store.handleMessage({ type: 'resetSettings' }, { ...sender, url: 'https://fixture.test' }), undefined);
  await assert.rejects(set(null), /设置格式/);
  assert.deepEqual((await set({ groupPrefix: '  🐈1234567890终超出  ', groupColor: 'grey', pointerMotion: 'snappy',
    defaultNewTabFront: true, hideOverlayOnScreenshot: false, showPresenceBar: false, overlay: true, paused: false })).settings, {
    ...expected, defaultNewTabFront: true, hideOverlayOnScreenshot: false,
    groupPrefix: '🐈1234567890终', groupColor: 'grey', pointerMotion: 'snappy', showPresenceBar: false,
  });
  const reset = store.handleMessage({ type: 'resetSettings' }, sender);
  const edit = set({ groupPrefix: '  Emao  ' });
  assert.deepEqual((await reset).settings, { ...expected, overlay: false });
  assert.deepEqual((await edit).settings, { ...expected, overlay: false, groupPrefix: 'Emao' });
  assert.deepEqual(stored, { emaoPanelTheme: 'dark', paused: true, groupPrefix: 'Emao' });
});
