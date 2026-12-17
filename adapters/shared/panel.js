import { tr, localizePage } from './i18n.js';
import { normalizeSetting } from './settings.js';
import { createTheme } from './theme.js';

const api = globalThis.browser ?? globalThis.chrome;
const root = document.documentElement;
const node = id => document.getElementById(id);
const theme = createTheme(api);

document.addEventListener('DOMContentLoaded', async () => {
  const basic = node('basicSettings'), advanced = node('advancedSettings'), prefix = node('groupPrefix');
  const switches = [...document.querySelectorAll('input[role="switch"]')];
  const radios = [...document.querySelectorAll('input[type="radio"]:not([name="panelTheme"])')];
  const statusText = node('statusText'), error = node('lastError');
  const pause = node('pause'), connect = node('connect'), copy = node('copy');
  const disclosure = node('advancedToggle'), resetDialog = node('resetDialog'), feedback = node('resetFeedback');
  let status, actionError = '', pausedPending = false, copyTimer, spinTimer, resetTimer;
  let settingsQueue = Promise.resolve(), settingsRevision = 0, pendingSettings = 0, statusRequest = 0;
  await localizePage(api, () => { theme.render(); if (status) renderStatus(status); });
  const currentWindow = await api.windows.getCurrent();
  node('openAgent').addEventListener('click', async () => {
    try {
      if (api.sidebarAction?.open) await api.sidebarAction.open();
      else if (api.sidePanel?.open) await api.sidePanel.open({ windowId: currentWindow.id });
      else throw Error(tr('当前浏览器未提供侧栏，请更新浏览器。'));
      window.close();
    } catch (e) { actionError = e.message; renderError(); }
  });

  const send = async (type, params) => {
    const response = await api.runtime.sendMessage({ type, ...params });
    if (response?.error) throw Error(response.error);
    return response;
  };

  function renderError() {
    const message = actionError || status?.lastError || '';
    if (error.textContent !== message) error.textContent = message;
    error.hidden = !message;
  }

  function renderStatus(value) {
    status = value;
    const state = value.paused ? 'paused' : value.connected ? 'connected' : 'offline';
    const text = { paused: tr('已暂停'), connected: tr('已连接'), offline: tr('未连接') }[state];
    node('status').dataset.state = state;
    if (statusText.textContent !== text) statusText.textContent = text;
    node('browserName').textContent = value.browserName || '';
    node('browserName').hidden = !value.browserName;
    node('version').textContent = value.version ? `v${value.version}` : '';
    const id = node('browserId');
    if (id.textContent !== (value.browserId || '—')) id.textContent = value.browserId || '—';
    id.title = value.browserId || '';
    node('identities').hidden = !['firefox', 'camoufox'].includes(value.adapter);
    node('identities').textContent = tr('已连接 {0} 个身份', value.identitiesCount ?? 0);
    copy.disabled = !value.browserId;
    pause.textContent = value.paused ? tr('恢复网页操作') : tr('暂停网页操作');
    pause.disabled = pausedPending || !value.settings;
    renderError();
  }

  function renderSettings(settings) {
    for (const input of switches) input.checked = settings[input.id];
    for (const input of radios) input.checked = String(settings[input.name]) === input.value;
    if (document.activeElement !== prefix) prefix.value = settings.groupPrefix;
    basic.inert = false;
    advanced.inert = !advanced.classList.contains('is-open');
  }

  async function refresh() {
    const request = ++statusRequest, revision = settingsRevision;
    try {
      const value = await send('status');
      if (!value?.settings) throw Error(tr('扩展后台未返回设置。'));
      if (request !== statusRequest) return;
      renderStatus(value);
      if (!pendingSettings && revision === settingsRevision) renderSettings(value.settings);
    } catch (error) {
      if (request === statusRequest) renderStatus({ ...status, connected: false, lastError: error.message });
    }
  }

  function writeSettings(type, params) {
    const revision = ++settingsRevision;
    pendingSettings++;
    const write = settingsQueue.then(async () => {
      const result = await send(type, params);
      if (!result?.settings) throw Error(tr('扩展后台未保存设置。'));
      if (revision === settingsRevision) renderSettings(result.settings);
      actionError = '';
      return true;
    }).catch(error => {
      actionError = error.message;
      return false;
    }).finally(() => { pendingSettings--; renderError(); });
    settingsQueue = write;
    return write;
  }

  const save = (key, value) => writeSettings('setSettings', { settings: { [key]: value } });
  for (const input of switches) input.addEventListener('change', () => save(input.id, input.checked));
  for (const input of radios) input.addEventListener('change', () => {
    if (input.checked) void save(input.name, input.name === 'defaultNewTabFront' ? input.value === 'true' : input.value);
  });
  function savePrefix() {
    if (Array.from(prefix.value.trim()).length > 12) prefix.value = normalizeSetting('groupPrefix', prefix.value);
    void save('groupPrefix', prefix.value);
  }
  prefix.addEventListener('input', event => { if (!event.isComposing) savePrefix(); });
  prefix.addEventListener('compositionend', savePrefix);
  prefix.addEventListener('blur', () => { prefix.value = normalizeSetting('groupPrefix', prefix.value); });

  disclosure.addEventListener('click', () => {
    const open = disclosure.getAttribute('aria-expanded') !== 'true';
    disclosure.setAttribute('aria-expanded', String(open));
    advanced.classList.toggle('is-open', open);
    advanced.inert = !open || basic.inert;
  });
  node('reset').addEventListener('click', () => { resetDialog.returnValue = ''; resetDialog.showModal(); });
  resetDialog.addEventListener('close', async () => {
    if (resetDialog.returnValue !== 'reset' || !await writeSettings('resetSettings')) return;
    clearTimeout(resetTimer);
    feedback.textContent = tr('已还原');
    resetTimer = setTimeout(() => { feedback.textContent = ''; }, 1800);
  });

  pause.addEventListener('click', async () => {
    pausedPending = pause.disabled = true;
    try { await send('setPaused', { paused: !status?.paused }); actionError = ''; }
    catch (error) { actionError = error.message; }
    finally { pausedPending = false; await refresh(); }
  });
  connect.addEventListener('click', async () => {
    clearTimeout(spinTimer);
    connect.classList.add('spinning');
    spinTimer = setTimeout(() => connect.classList.remove('spinning'), 500);
    try { await send('reconnect'); actionError = ''; }
    catch (error) { actionError = error.message; }
    await refresh();
  });

  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(status.browserId);
      clearTimeout(copyTimer);
      copy.classList.add('copied');
      node('announcement').textContent = tr('已复制浏览器 ID');
      copyTimer = setTimeout(() => { copy.classList.remove('copied'); node('announcement').textContent = ''; }, 1200);
    } catch (error) { actionError = error.message; renderError(); }
  });

  theme.bindControls(node('panelTheme'), error => {
    actionError = error?.message || '';
    renderError();
  });

  await theme.ready;
  root.dataset.ready = '';
  await refresh();
  setInterval(refresh, 1000);
});
