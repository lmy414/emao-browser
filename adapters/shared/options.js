import { tr, localizePage, localError } from './i18n.js';
// Mori settings: agents, per-agent defaults, browser automation, tools,
// appearance and connection. Every value comes from extension storage, the
// extension background or the native host and is written as text. Management
// commands run only after an explicit click.
import { categoryOf, choices, enabledAgents } from './agent-options.js';
import { createTheme } from './theme.js';

(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const root = document.documentElement;
  const $ = id => document.getElementById(id);
  const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
  const hasApi = Boolean(api?.storage?.local && api?.runtime?.sendMessage);

  // --- helpers ---------------------------------------------------------------

  // Creates an element. `on` holds listeners; everything else becomes an attribute.
  function h(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props ?? {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'on') for (const [name, handler] of Object.entries(value)) node.addEventListener(name, handler);
      else node.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children.flat()) if (child !== null && child !== undefined && child !== false) node.append(child);
    return MoriTone.control(node);
  }

  function icon(paths) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    for (const d of paths) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
    return svg;
  }

  const CHECK = ['m5 12 4 4L19 6'];
  const ALERT = ['M10.3 4 3 17.2A2 2 0 0 0 4.7 20h14.6a2 2 0 0 0 1.7-2.8L13.7 4a2 2 0 0 0-3.4 0z', 'M12 9.5v4m0 3h.01'];

  const setText = (node, text) => { if (node && node.textContent !== text) node.textContent = text; };

  function showMessage(node, tone, text) {
    node.dataset.tone = tone;
    node.textContent = text;
    node.hidden = false;
  }

  // Moves the pill of a segmented control under its checked radio.
  function syncSegment(container) {
    if (!container) return;
    const inputs = [...container.querySelectorAll('input[type="radio"]')];
    const index = inputs.findIndex(input => input.checked);
    container.style.setProperty('--index', String(index < 0 ? 0 : index));
    const pill = container.querySelector('.segment-pill');
    if (pill) pill.hidden = index < 0;
  }

  let dismissToast;
  function toast(text, tone = 'ok') {
    dismissToast?.();
    dismissToast = MoriTone.toneToast(text, { variant: tone === 'error' ? 'destructive' : 'default',
      duration: tone === 'error' ? 4500 : 1800, dismissLabel: tr('关闭提示') });
  }

  const theme = createTheme(api);

  // --- preferences in extension storage --------------------------------------

  const PREF_KEYS = ['emaoDefaultAgent', 'emaoDisabledAgents', 'emaoDefaults', 'emaoCatalogs', 'emaoToolDisplay', 'emaoFontSize', 'emaoDensity', 'emaoSharePage'];
  const DEFAULT_FIELDS = ['model', 'thought_level', 'mode'];
  const TOOL_DISPLAY_TEXT = { auto: '完成后自动收起', expanded: '始终展开', collapsed: '始终收起' };
  let storedPrefs = {};
  const prefs = { defaultAgent: '', defaults: Object.create(null), catalogs: Object.create(null), fontSize: null, toolDisplay: 'auto', density: 'normal', sharePage: true };

  function normalizeMap(value, normalize) {
    const result = Object.create(null);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
    for (const [key, entry] of Object.entries(value)) {
      if (!key || !entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      result[key] = normalize(entry);
    }
    return result;
  }

  // The sidebar compares saved values with the option's value strictly, so keep the raw type.
  const validDefault = value => (typeof value === 'string' && value !== '') || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value));

  function normalizeDefaults(value) {
    return normalizeMap(value, entry => Object.fromEntries(
      DEFAULT_FIELDS.filter(field => validDefault(entry[field])).map(field => [field, entry[field]])));
  }

  // Catalog values are arrays of ACP config options, so they need their own shape check.
  function normalizeCatalogs(value) {
    const result = Object.create(null);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
    for (const [key, entry] of Object.entries(value)) if (key && Array.isArray(entry)) result[key] = entry;
    return result;
  }

  function readPrefs(stored) {
    prefs.defaultAgent = typeof stored.emaoDefaultAgent === 'string' ? stored.emaoDefaultAgent : '';
    prefs.disabledAgents = Array.isArray(stored.emaoDisabledAgents) ? stored.emaoDisabledAgents : [];
    prefs.defaults = normalizeDefaults(stored.emaoDefaults);
    prefs.catalogs = normalizeCatalogs(stored.emaoCatalogs);
    prefs.fontSize = Number.isInteger(stored.emaoFontSize) && stored.emaoFontSize >= 13 && stored.emaoFontSize <= 18 ? stored.emaoFontSize : null;
    prefs.toolDisplay = ['auto', 'expanded', 'collapsed'].includes(stored.emaoToolDisplay) ? stored.emaoToolDisplay : 'auto';
    prefs.density = stored.emaoDensity === 'compact' ? 'compact' : 'normal';
    prefs.sharePage = typeof stored.emaoSharePage === 'boolean' ? stored.emaoSharePage : true;
  }

  async function storageGet(keys) {
    if (!hasApi) return {};
    const result = await api.storage.local.get(keys);
    return result && typeof result === 'object' ? result : {};
  }

  async function loadPrefs() {
    try { storedPrefs = await storageGet(PREF_KEYS); }
    catch (error) { toast(tr('读取设置失败：{0}', error.message), 'error'); return; }
    readPrefs(storedPrefs);
    renderPrefs();
    renderAgents();
    renderDefaults();
    renderDiagnostics();
  }

  function onStorageChanged(changes, area) {
    if (area !== 'local') return;
    let changed = false;
    for (const [key, change] of Object.entries(changes)) {
      if (!PREF_KEYS.includes(key) || JSON.stringify(storedPrefs[key]) === JSON.stringify(change.newValue)) continue;
      if (change.newValue === undefined) delete storedPrefs[key];
      else storedPrefs[key] = change.newValue;
      changed = true;
    }
    if (!changed) return;
    readPrefs(storedPrefs);
    renderPrefs();
    renderAgents();
    renderDefaults();
    renderDiagnostics();
  }

  let prefQueue = Promise.resolve();

  function applyOwnWrite(values) {
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) delete storedPrefs[key];
      else storedPrefs[key] = value;
    }
    readPrefs(storedPrefs);
    renderPrefs();
    renderAgents();
    renderDefaults();
    renderDiagnostics();
  }

  const unsupported = () => Error(tr('此页面需要在 Mori 扩展内打开。'));

  // Writes one preference and reports the outcome. `undefined` removes the key.
  function commitPref(key, value, label) {
    const task = prefQueue.then(async () => {
      if (!hasApi) throw unsupported();
      if (value === undefined) await api.storage.local.remove(key);
      else await api.storage.local.set({ [key]: value });
    });
    prefQueue = task.catch(() => {});
    return task.then(() => {
      applyOwnWrite({ [key]: value });
      toast(tr('已保存：{0}', label));
    }, error => {
      renderPrefs();
      renderAgents();
      renderDefaults();
      toast(tr('保存失败：{0}', error.message), 'error');
    });
  }

  // Read-modify-write of the per-agent defaults, so other agents keep their values.
  function commitDefaults(agentId, changes, label) {
    if (!ID.test(agentId)) return Promise.resolve();
    const task = prefQueue.then(async () => {
      if (!hasApi) throw unsupported();
      const next = { ...normalizeDefaults((await storageGet('emaoDefaults')).emaoDefaults) };
      const entry = { ...(next[agentId] ?? {}) };
      for (const [field, value] of Object.entries(changes)) {
        if (value === undefined) delete entry[field];
        else entry[field] = value;
      }
      if (Object.keys(entry).length) next[agentId] = entry;
      else delete next[agentId];
      await api.storage.local.set({ emaoDefaults: next });
      return next;
    });
    prefQueue = task.catch(() => {});
    return task.then(next => {
      applyOwnWrite({ emaoDefaults: next });
      toast(tr('已保存：{0}', label));
    }, error => {
      renderDefaults();
      toast(tr('保存失败：{0}', error.message), 'error');
    });
  }

  // --- browser automation (extension background) ------------------------------

  // Looked up once the document is parsed.
  let settingsBox;
  let switches = [];
  let radios = [];
  let prefix;
  let pause;
  let connect;
  let copy;
  let resetDialog;
  let tabs = [];
  let sections = [];
  let status = null;
  let actionError = '';
  let pausedPending = false;
  let settingsQueue = Promise.resolve();
  let settingsRevision = 0;
  let pendingSettings = 0;
  let statusRequest = 0;
  let copyTimer = 0;
  let spinTimer = 0;
  let resetTimer = 0;

  const send = async (type, params) => {
    let response;
    try { response = await api.runtime.sendMessage({ type, ...params }); }
    catch (error) { throw Error(tr('扩展后台未响应：{0}', error.message)); }
    if (response?.error) throw Error(response.error);
    return response;
  };

  const normalizePrefix = value => Array.from(String(value ?? '').trim()).slice(0, 12).join('').trimEnd() || 'AI';

  function renderErrors() {
    const message = actionError || status?.lastError || '';
    for (const node of [$('lastError'), $('connError')]) {
      setText(node, message);
      node.hidden = !message;
    }
  }

  function renderStatus(value) {
    status = value;
    const key = value.paused ? 'paused' : value.connected ? 'connected' : 'offline';
    const text = { paused: tr('已暂停'), connected: tr('已连接'), offline: tr('未连接') }[key];
    const pill = $('status');
    pill.dataset.state = key;
    pill.title = text;
    pill.setAttribute('aria-label', text);
    setText($('statusText'), text);
    const version = value.version ? `v${value.version}` : '';
    setText($('meta'), [tr('设置'), value.browserName, version].filter(Boolean).join(' · '));
    const id = value.browserId || '';
    setText($('browserId'), id || '—');
    $('browserId').title = id;
    copy.disabled = !id;
    setText($('connBrowser'), value.browserName || '—');
    setText($('connVersion'), version || '—');
    $('identitiesRow').hidden = !['firefox', 'camoufox'].includes(value.adapter);
    setText($('identities'), String(value.identitiesCount ?? 0));
    setText($('connPaused'), value.paused ? tr('已暂停') : tr('正常'));
    const conn = $('connState');
    conn.dataset.state = key;
    setText(conn, text);
    const automation = $('automationState');
    automation.dataset.state = key;
    setText(automation, { paused: tr('网页操作已暂停'), connected: tr('网页操作正常'), offline: tr('未连接') }[key]);
    setText($('automationHintText'), {
      paused: tr('网页操作已暂停，Agent 的页面操作会等待你恢复。'),
      connected: tr('暂停后，所有 Agent 的网页操作立即停止，直到你恢复。'),
      offline: tr('未连接到本机服务，暂时无法暂停或恢复。'),
    }[key]);
    $('toConnection').hidden = key !== 'offline';
    setText(pause, value.paused ? tr('恢复网页操作') : tr('暂停网页操作'));
    pause.disabled = pausedPending || !value.settings;
    renderErrors();
    renderFeatures(value.features);
    const names = Array.isArray(value.capabilities) ? [...new Set(['browsers', 'batch', ...value.capabilities])] : [];
    $('toolList').hidden = !names.length;
    setText($('toolNames'), names.join(' · '));
    renderDiagnostics();
  }

  function renderSettings(settings) {
    $('taskIdleMinutes').value = String(settings.taskIdleMinutes ?? 15);
    MoriTone.syncSelect($('taskIdleMinutes'));
    for (const input of switches) input.checked = Boolean(settings[input.id]);
    for (const input of radios) input.checked = String(settings[input.name]) === input.value;
    if (document.activeElement !== prefix) prefix.value = settings.groupPrefix ?? '';
    for (const segments of settingsBox.querySelectorAll('.segments')) syncSegment(segments);
    settingsBox.disabled = false;
  }

  async function refresh() {
    const request = ++statusRequest;
    const revision = settingsRevision;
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
    }).finally(() => {
      pendingSettings--;
      renderErrors();
    });
    settingsQueue = write;
    return write;
  }

  const save = (key, value) => writeSettings('setSettings', { settings: { [key]: value } });

  function wireAutomation() {
    $('taskIdleMinutes').addEventListener('change', event => { void save('taskIdleMinutes', Number(event.target.value)); });
    for (const input of switches) input.addEventListener('change', () => { void save(input.id, input.checked); });
    for (const input of radios) input.addEventListener('change', () => {
      if (input.checked) void save(input.name, input.name === 'defaultNewTabFront' ? input.value === 'true' : input.value);
    });
    const savePrefix = () => {
      if (Array.from(prefix.value.trim()).length > 12) prefix.value = normalizePrefix(prefix.value);
      void save('groupPrefix', prefix.value);
    };
    prefix.addEventListener('input', event => { if (!event.isComposing) savePrefix(); });
    prefix.addEventListener('compositionend', savePrefix);
    prefix.addEventListener('blur', () => { prefix.value = normalizePrefix(prefix.value); });

    $('reset').addEventListener('click', () => { resetDialog.returnValue = ''; resetDialog.showModal(); });
    resetDialog.addEventListener('close', async () => {
      if (resetDialog.returnValue !== 'reset' || !await writeSettings('resetSettings')) return;
      clearTimeout(resetTimer);
      $('resetFeedback').textContent = tr('已还原');
      resetTimer = setTimeout(() => { $('resetFeedback').textContent = ''; }, 1800);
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
      if (!status?.browserId) return;
      try {
        await navigator.clipboard.writeText(status.browserId);
        clearTimeout(copyTimer);
        copy.classList.add('copied');
        toast(tr('已复制浏览器 ID'));
        copyTimer = setTimeout(() => copy.classList.remove('copied'), 1200);
      } catch (error) { toast(tr('复制失败：{0}', error.message), 'error'); }
    });

    $('copyDiagnostics').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(diagnosticsText());
        toast(tr('已复制诊断信息'));
      } catch { toast(tr('复制失败，请手动选择下方文本复制。'), 'error'); }
    });

    $('openAgent').addEventListener('click', async () => {
      try {
        if (api?.sidebarAction?.open) await api.sidebarAction.open();
        else if (api?.sidePanel?.open) await api.sidePanel.open({ windowId: (await api.windows.getCurrent()).id });
        else throw Error(tr('当前浏览器未提供侧栏。'));
      } catch (error) { toast(tr('无法打开侧栏：{0}', error.message), 'error'); }
    });

    $('toConnection').addEventListener('click', () => selectTab('connection', true));
  }

  // --- tools -----------------------------------------------------------------

  const FEATURES = [
    ['tabGroups', '标签分组', '把 Agent 操作的页面归入同一个标签组'],
    ['overlay', '操作轨迹', '在页面上显示虚拟鼠标与操作过程'],
    ['taskTabs', '任务页', '区分 Agent 的任务页与用户原有页面'],
  ];
  let featuresKey = '';

  function renderFeatures(features) {
    const known = features && typeof features === 'object' && !Array.isArray(features) ? features : null;
    const key = JSON.stringify(known);
    if (key === featuresKey) return;
    featuresKey = key;
    $('featureList').replaceChildren(...FEATURES.map(([name, title, sub]) => {
      title = tr(title); sub = tr(sub);
      const [label, tone] = !known ? [tr('读取中'), ''] : known[name] ? [tr('可用'), 'green'] : [tr('不可用'), ''];
      return h('li', {},
        h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, title), h('span', { class: 'row-sub' }, sub)),
        h('span', { class: `badge ${tone}` }, label));
    }));
  }

  // --- connection diagnostics ------------------------------------------------

  function diagnosticsText() {
    const agentsText = agents.loading ? tr('读取中') : agents.error ? tr('读取失败') : String(agents.list.length);
    return [
      tr('Mori 诊断'),
      tr('扩展版本：{0}', status?.version || '—'),
      tr('浏览器：{0}', status?.browserName || '—'),
      tr('适配器：{0}', status?.adapter || '—'),
      tr('连接：{0}', !status ? tr('读取中') : status.connected ? tr('已连接') : tr('未连接')),
      tr('浏览器 ID：{0}', status?.browserId || '—'),
      tr('网页操作：{0}', status?.paused ? tr('已暂停') : tr('正常')),
      tr('已接入 Agent：{0}', agentsText),
      tr('默认 Agent：{0}', resolveDefaultsAgent() || tr('无可用 Agent')),
      tr('最近错误：{0}', actionError || status?.lastError || tr('无')),
    ].join('\n');
  }

  function renderDiagnostics() {
    setText($('diagnostics'), diagnosticsText());
  }

  // --- agent management (native host) ----------------------------------------

  const agents = { list: [], loading: true, error: '', unavailable: false, tests: new Map() };
  const registry = { items: [], loading: false, error: '', searched: false, page: 0 };
  const PAGE_SIZE = 4;
  const available = () => enabledAgents(agents.list, prefs.disabledAgents);

  function setEnabled(id, enabled) {
    const task = prefQueue.then(async () => {
      const current = await storageGet(['emaoDisabledAgents', 'emaoDefaultAgent']);
      const disabled = new Set(Array.isArray(current.emaoDisabledAgents) ? current.emaoDisabledAgents : []);
      if (enabled) disabled.delete(id);
      else disabled.add(id);
      const next = { emaoDisabledAgents: [...disabled] };
      if (!enabled && current.emaoDefaultAgent === id) {
        next.emaoDefaultAgent = agents.list.find(a => !disabled.has(a.id))?.id ?? '';
      }
      await api.storage.local.set(next);
      return next;
    });
    prefQueue = task.catch(() => {});
    return task.then(next => {
      applyOwnWrite(next);
      toast(`${enabled ? tr('已启用') : tr('已停用')} ${agentLabel(id)}`);
    }, error => { renderAgents(); toast(tr('保存失败：{0}', error.message), 'error'); });
  }

  async function manage(operation, params = {}) {
    if (!hasApi) throw unsupported();
    let result;
    try { result = await api.runtime.sendNativeMessage('com.emaostudio.browser', { action: 'manage_agents', operation, ...params }); }
    catch (error) {
      const failure = Error(tr('无法连接本机服务：{0}', error.message));
      failure.unavailable = true;
      throw failure;
    }
    if (!result || typeof result !== 'object') throw Error(tr('本机服务没有返回结果。'));
    if (!result.ok) throw Error(localError(result.error) || tr('本机服务执行失败。'));
    return result;
  }

  let mcpLaunch;
  function renderMcp() {
    if (!mcpLaunch) return;
    const { command, args } = mcpLaunch;
    const format = $('mcpFormat').value;
    const json = value => JSON.stringify(value, null, 2);
    const configs = {
      json: json({ mcpServers: { 'emao-browser': { command, args } } }),
      codex: `[mcp_servers.emao-browser]\ncommand = ${JSON.stringify(command)}\nargs = ${JSON.stringify(args)}`,
      opencode: json({ mcp: { 'emao-browser': { type: 'local', command: [command, ...args] } } }),
      vscode: json({ servers: { 'emao-browser': { type: 'stdio', command, args } } }),
    };
    setText($('mcpConfig'), configs[format]);
    $('copyMcp').disabled = false;
    showMessage($('mcpHint'), 'info', tr('配置使用本机路径，只在这台电脑上生效。'));
  }

  async function detectMcp() {
    if ($('refreshMcp').disabled) return;
    $('refreshMcp').disabled = $('copyMcp').disabled = true;
    $('mcpConfig').hidden = true;
    mcpLaunch = null;
    showMessage($('mcpHint'), 'info', tr('正在读取本机服务路径…'));
    try {
      const result = await manage('mcpConfig');
      if (!result.command || !Array.isArray(result.args)) throw Error(tr('本机服务未返回启动参数。'));
      mcpLaunch = result;
      $('mcpConfig').hidden = false;
      renderMcp();
    } catch (error) {
      showMessage($('mcpHint'), 'error', tr('请安装或更新 Mori 本机服务后重新检测。{0}', error.message));
    } finally { $('refreshMcp').disabled = false; }
  }

  // Display-only quoting; the native host receives the unquoted values.
  const quote = value => (/[\s"']/.test(value) ? `"${value.replace(/"/g, '\\"')}"` : value);
  const formatCommand = (command, args = []) => [command, ...args].filter(Boolean).map(quote).join(' ');
  const cli = (...parts) => parts.filter(Boolean).map(quote).join(' ');

  function normalizeAgent(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !ID.test(raw.id)) return null;
    return {
      id: raw.id,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : raw.id,
      command: typeof raw.command === 'string' ? raw.command : '',
      args: Array.isArray(raw.args) ? raw.args.filter(arg => typeof arg === 'string') : [],
      description: typeof raw.description === 'string' ? raw.description : '',
      removable: raw.removable === true,
    };
  }

  function normalizeRegistryEntry(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !ID.test(raw.id)) return null;
    const text = value => (typeof value === 'string' ? value : '');
    return {
      id: raw.id,
      name: text(raw.name).trim() || raw.id,
      version: text(raw.version),
      description: text(raw.description),
      distribution: Array.isArray(raw.distribution) ? raw.distribution.filter(item => typeof item === 'string') : [],
      installable: raw.installable === true,
      package: text(raw.package),
      hint: text(raw.hint),
    };
  }

  async function loadAgents() {
    agents.loading = true;
    agents.error = '';
    agents.unavailable = false;
    $('refreshAgents').disabled = true;
    renderAgents();
    renderDefaults();
    try {
      const result = await manage('list');
      agents.detected = result.detected || [];
      const seen = new Set();
      agents.list = [];
      for (const raw of Array.isArray(result.agents) ? result.agents : []) {
        const agent = normalizeAgent(raw);
        if (!agent || seen.has(agent.id.toLowerCase())) continue;
        seen.add(agent.id.toLowerCase());
        agents.list.push(agent);
      }
      for (const id of [...agents.tests.keys()]) if (!agents.list.some(agent => agent.id === id)) agents.tests.delete(id);
    } catch (error) {
      agents.list = [];
      agents.detected = [];
      agents.error = error.message;
      agents.unavailable = error.unavailable === true;
    }
    agents.loading = false;
    $('refreshAgents').disabled = false;
    renderAgents();
    renderDefaults();
    renderRegistry();
    renderDiagnostics();
  }

  const CAPABILITY_LABELS = {
    loadSession: '接续会话',
    'sessionCapabilities.list': '会话列表',
    'sessionCapabilities.resume': '恢复会话',
    'promptCapabilities.image': '图片输入',
    'promptCapabilities.audio': '音频输入',
    'promptCapabilities.embeddedContext': '内嵌上下文',
    'mcpCapabilities.http': 'MCP HTTP',
    'mcpCapabilities.sse': 'MCP SSE',
  };

  function describeCapabilities(value) {
    if (Array.isArray(value)) return value.filter(item => typeof item === 'string' && item).slice(0, 12);
    if (!value || typeof value !== 'object') return [];
    const found = [];
    const walk = (node, prefix, depth) => {
      if (depth > 3) return;
      for (const [key, item] of Object.entries(node)) {
        const path = prefix ? `${prefix}.${key}` : key;
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          // An empty object marks a supported capability, such as sessionCapabilities.list.
          if (Object.keys(item).length) walk(item, path, depth + 1);
          else found.push(tr(CAPABILITY_LABELS[path]) ?? path);
        } else if (item !== false && item !== null && item !== undefined) found.push(tr(CAPABILITY_LABELS[path]) ?? path);
      }
    };
    walk(value, '', 0);
    return [...new Set(found)].slice(0, 12);
  }

  const authMethodName = method => (typeof method === 'string' ? method : method?.name || method?.id || '').trim();

  function testResult(test) {
    if (test.loading) return h('p', { class: 'result', role: 'status' }, tr('正在测试 ACP 连接…'));
    if (test.error) {
      return h('div', { class: 'result', 'data-tone': 'error', role: 'status' },
        h('div', { class: 'result-head' }, icon(ALERT), h('strong', {}, tr('连接失败'))),
        h('p', {}, test.error));
    }
    const capabilities = describeCapabilities(test.capabilities);
    const methods = (Array.isArray(test.authMethods) ? test.authMethods : []).map(authMethodName).filter(Boolean);
    return h('div', { class: 'result', 'data-tone': 'ok', role: 'status' },
      h('div', { class: 'result-head' }, icon(CHECK), h('strong', {}, tr('ACP 连接成功'))),
      capabilities.length ? h('ul', { class: 'chips' }, capabilities.map(item => h('li', { class: 'chip' }, item))) : h('p', {}, tr('Agent 没有报告额外能力。')),
      h('p', {}, methods.length ? tr('Agent 声明的登录方式：{0}。', methods.join(tr('、'))) : tr('Agent 没有声明登录方式。')),
      h('p', { class: 'result-note' }, tr('测试只验证 ACP 连接，不代表已登录。')));
  }

  function agentRow(agent) {
    const enabled = !prefs.disabledAgents?.includes(agent.id);
    const isDefault = enabled && prefs.defaultAgent === agent.id;
    const test = agents.tests.get(agent.id);
    const command = formatCommand(agent.command, agent.args);
    return h('li', { class: 'item', 'data-agent': agent.id, 'data-enabled': String(enabled) },
      h('div', { class: 'item-main' },
        h('div', { class: 'item-title' },
          h('span', { class: 'item-name' }, agent.name),
          isDefault ? h('span', { class: 'badge accent' }, tr('默认')) : null,
          agent.removable ? null : h('span', { class: 'badge', title: tr('由本机 PATH 自动发现，不在 agents.json 中') }, tr('自动发现'))),
        h('div', { class: 'item-sub', title: command }, agent.description || agent.id)),
      h('div', { class: 'actions item-actions' },
        !enabled || isDefault ? null : h('button', { class: 'button small', type: 'button', on: { click: () => { void commitPref('emaoDefaultAgent', agent.id, tr('默认 Agent')); } } }, tr('设为默认')),
        h('button', { class: 'button small', type: 'button', disabled: test?.loading === true, on: { click: () => { void testAgent(agent); } } }, test?.loading ? tr('测试中…') : tr('测试连接')),
        agent.removable ? h('button', { class: 'button small danger', type: 'button', on: { click: () => confirmRemove(agent) } }, tr('移除')) : null,
        h('label', { class: 'switch' }, h('input', { type: 'checkbox', role: 'switch', 'aria-label': tr('启用 {0}', agent.name), checked: enabled,
          on: { change: e => void setEnabled(agent.id, e.target.checked) } }), h('span', { class: 'switch-track', 'aria-hidden': 'true' }))),
      test ? testResult(test) : null);
  }

  function renderAgents() {
    const list = $('agentList');
    $('enabledCount').textContent = agents.loading ? tr('正在扫描本机…') : tr('已启用 {0} / {1} 个，停用后仍保留会话和配置。', available().length, agents.list.length);
    $('suggestAgents').replaceChildren(...[['codex-acp', 'Codex'], ['claude-acp', 'Claude Code'], ['pi-acp', 'Pi']]
      .filter(([id]) => agents.detected?.includes(id) && !installedAgent(id)).map(([id, name]) => h('li', { class: 'item' },
        h('div', { class: 'item-main' }, h('strong', {}, name), h('p', { class: 'item-desc' }, tr('已检测到 CLI，需安装 ACP 适配器'))),
        h('button', { class: 'button small', type: 'button', disabled: agents.loading || agents.unavailable, on: { click: async () => {
          try {
            const entry = (await manage('registry', { query: id })).agents.find(a => a.id === id);
            if (!entry?.installable) throw Error(registryHint(entry) || tr('暂时无法安装此适配器'));
            confirmInstall(entry, $('agentMessage'));
          } catch (error) { showMessage($('agentMessage'), 'error', error.message); }
        } } }, tr('接入并启用')))));
    const retry = () => h('button', { class: 'button small', type: 'button', on: { click: () => { void loadAgents(); } } }, tr('重试'));
    if (agents.loading) list.replaceChildren(h('li', { class: 'state' }, tr('正在读取已接入的 Agent…')));
    else if (agents.error) {
      list.replaceChildren(h('li', { class: 'state', 'data-tone': 'error' },
        h('span', {}, `${agents.error}${agents.unavailable ? tr(' 请确认本机 Mori 服务已安装并正在运行。') : ''}`), retry()));
    } else if (!agents.list.length) list.replaceChildren(h('li', { class: 'state' }, tr('还没有接入的 Agent。可以在下方添加本地 Agent，或从 ACP 注册表安装。')));
    else {
      const focused = document.activeElement;
      const switchId = focused?.matches('[role=switch]') && focused.closest('[data-agent]')?.dataset.agent;
      list.replaceChildren(...agents.list.map(agentRow));
      if (switchId) list.querySelector(`[data-agent="${CSS.escape(switchId)}"] [role=switch]`)?.focus({ preventScroll: true });
    }

    const hint = $('agentDefaultHint');
    const id = prefs.defaultAgent;
    const missing = Boolean(id) && !agents.loading && !agents.error && !available().some(agent => agent.id === id);
    hint.hidden = !missing;
    if (missing) {
      hint.replaceChildren(
        h('span', {}, tr('默认 Agent“{0}”当前不可用。', id)),
        h('button', { class: 'link-button', type: 'button', on: { click: () => { void commitPref('emaoDefaultAgent', undefined, tr('默认 Agent')); } } }, tr('清除默认设置')));
    }
  }

  async function testAgent(agent) {
    agents.tests.set(agent.id, { loading: true });
    renderAgents();
    try {
      const result = await manage('test', { id: agent.id });
      agents.tests.set(agent.id, { loading: false, capabilities: result.capabilities, authMethods: result.authMethods });
    } catch (error) {
      agents.tests.set(agent.id, { loading: false, error: error.message });
    }
    renderAgents();
  }

  // One confirmation dialog for every management command; it shows what will run.
  let pendingRun = null;
  function confirmRun({ title, description, command, note = '', confirmLabel, danger = false, run }) {
    const dialog = $('confirmDialog');
    if (dialog.open) return;
    $('confirmTitle').textContent = title;
    $('confirmDescription').textContent = description;
    $('confirmCommand').textContent = command;
    $('confirmNote').textContent = note;
    $('confirmNote').hidden = !note;
    $('confirmRun').textContent = confirmLabel;
    $('confirmRun').className = danger ? 'button danger' : 'button primary';
    MoriTone.control($('confirmRun'));
    pendingRun = run;
    dialog.returnValue = '';
    dialog.showModal();
  }

  async function runManage(operation, params, messageNode, describe) {
    showMessage(messageNode, 'info', tr('正在执行…'));
    try {
      const result = await manage(operation, params);
      showMessage(messageNode, 'ok', typeof result.note === 'string' && result.note ? result.note : describe(result));
      await loadAgents();
      if (operation === 'add' || operation === 'install') {
        if (prefs.disabledAgents?.includes(params.id)) await setEnabled(params.id, true);
      }
      await api.storage.local.set({ emaoAgentRevision: Date.now() });
      return result;
    } catch (error) {
      showMessage(messageNode, 'error', error.message);
      return null;
    }
  }

  function confirmRemove(agent) {
    confirmRun({
      title: tr('移除 Agent“{0}”？', agent.name),
      description: tr('将从本机 agents.json 中移除该 Agent。已有的对话记录不会被删除。'),
      command: cli('mori', 'agents', 'remove', agent.id),
      confirmLabel: tr('移除'),
      danger: true,
      run: async () => {
        const result = await runManage('remove', { id: agent.id }, $('agentMessage'), () => tr('已移除“{0}”。', agent.id));
        if (!result) return;
        if (prefs.defaultAgent === agent.id) await commitPref('emaoDefaultAgent', undefined, tr('默认 Agent'));
        agents.tests.delete(agent.id);
        renderAgents();
      },
    });
  }

  function readAddForm() {
    const command = $('addCommand').value.trim();
    return {
      id: $('addId').value.trim(),
      // The native host removes one matching pair of surrounding quotes, so do the same here.
      command: command.length > 1 && command.startsWith('"') && command.endsWith('"') ? command.slice(1, -1) : command,
      args: $('addArgs').value.split(/\r?\n/).map(line => line.trim()).filter(Boolean),
    };
  }

  function updateAddPreview() {
    const { id, command, args } = readAddForm();
    $('addPreview').textContent = cli('mori', 'agents', 'add', id || '<id>', command || tr('<可执行文件>'), ...args);
  }

  function requestAdd() {
    const { id, command, args } = readAddForm();
    const message = $('addMessage');
    if (!ID.test(id)) return showMessage(message, 'error', tr('Agent ID 无效：只允许字母、数字、点、下划线和短横线，最长 64 个字符。'));
    if (!command) return showMessage(message, 'error', tr('请填写可执行文件。'));
    const lines = $('addEnv').value.split(/\r?\n/).filter(line => line.trim());
    if (lines.some(line => !/^[A-Za-z_][A-Za-z_0-9]*=/.test(line))) return showMessage(message, 'error', tr('环境变量请按 KEY=value 填写。'));
    const env = Object.fromEntries(lines.map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
    const name = $('addName').value.trim(), cwd = $('addCwd').value.trim();
    message.hidden = true;
    confirmRun({
      title: tr('添加 Agent“{0}”？', id),
      description: tr('将把“{0}”写入本机 agents.json。启动命令：{1}', id, formatCommand(command, args)),
      command: cli('mori', 'agents', 'add', id, command, ...args),
      confirmLabel: tr('添加'),
      run: async () => {
        const result = await runManage('add', { id, command, args, name, cwd, env }, message, () => tr('已添加“{0}”。', id));
        if (!result) return;
        $('addId').value = '';
        $('addCommand').value = '';
        $('addArgs').value = '';
        $('addName').value = $('addEnv').value = $('addCwd').value = '';
        updateAddPreview();
      },
    });
  }

  function installedAgent(id) {
    return agents.list.some(a => a.id.toLowerCase() === id.toLowerCase() || (id === 'claude-acp' && a.id === 'claude-agent-acp'));
  }
  function registryHint(entry) {
    if (!entry?.hint) return '';
    if (entry.hint.startsWith('该条目提供 ')) return tr('该条目提供 {0} 分发，请用 agents add {1} <可执行文件> 手动接入。',
      entry.distribution.join(tr('、')) || tr('未知'), entry.id);
    return localError(entry.hint);
  }
  function registryRow(entry) {
    const installed = installedAgent(entry.id);
    return h('li', { class: 'item' },
      h('div', { class: 'item-main' },
        h('div', { class: 'item-title' },
          h('span', { class: 'item-name' }, entry.name),
          entry.version ? h('span', { class: 'badge' }, entry.version) : null,
          installed ? h('span', { class: 'badge green' }, tr('已接入')) : null),
        h('div', { class: 'item-sub' },
          h('span', { class: 'mono' }, entry.id),
          entry.package ? h('code', { class: 'command' }, entry.package) : null),
        entry.description ? h('p', { class: 'item-desc' }, entry.description) : null,
        entry.distribution.length ? h('ul', { class: 'chips' }, entry.distribution.map(item => h('li', { class: 'chip' }, item))) : null,
        !entry.installable && entry.hint ? h('p', { class: 'item-desc' }, registryHint(entry)) : null),
      entry.installable && !installed ? h('div', { class: 'actions item-actions' },
        h('button', { class: 'button small', type: 'button', disabled: agents.unavailable, on: { click: () => confirmInstall(entry) } }, tr('安装'))) : null);
  }

  function renderRegistry() {
    const stateNode = $('registryState');
    const list = $('registryList');
    $('registrySearch').disabled = registry.loading;
    $('registryPages').hidden = true;
    $('browseAgents').textContent = registry.searched ? tr('收起市场') : tr('浏览全部');
    $('browseAgents').setAttribute('aria-expanded', String(registry.searched));
    $('browseAgents').disabled = registry.loading;
    stateNode.dataset.tone = registry.error ? 'error' : '';
    if (registry.loading) { stateNode.textContent = tr('正在查询注册表…'); list.replaceChildren(); return; }
    if (registry.error) { stateNode.textContent = tr('查询失败：{0}', registry.error); list.replaceChildren(); return; }
    if (!registry.searched) { stateNode.textContent = tr('从官方 ACP 注册表查找可接入的 Agent。查询会访问网络。'); list.replaceChildren(); return; }
    if (!registry.items.length) { stateNode.textContent = tr('没有匹配的条目。'); list.replaceChildren(); return; }
    const total = Math.ceil(registry.items.length / PAGE_SIZE);
    const start = registry.page * PAGE_SIZE;
    stateNode.textContent = tr('共 {0} 个 Agent', registry.items.length);
    $('registryPages').hidden = total < 2;
    $('prevAgents').disabled = registry.page === 0;
    $('nextAgents').disabled = registry.page + 1 >= total;
    $('registryPage').textContent = `${registry.page + 1} / ${total}`;
    list.replaceChildren(...registry.items.slice(start, start + PAGE_SIZE).map(registryRow));
  }

  async function searchRegistry() {
    if (registry.loading) return;
    const query = $('registryQuery').value.trim();
    registry.loading = true;
    registry.error = '';
    registry.searched = true;
    registry.page = 0;
    $('registryMessage').hidden = true;
    renderRegistry();
    try {
      const { emaoMarket: cached } = await api.storage.local.get('emaoMarket');
      const fresh = cached && Date.now() - cached.at < 3600000;
      const entries = fresh ? cached.items : (await manage('registry')).agents.map(normalizeRegistryEntry).filter(Boolean);
      if (!fresh) await api.storage.local.set({ emaoMarket: { at: Date.now(), items: entries } });
      registry.items = entries.filter(item => [item.name, item.id, item.package, item.description].join(' ').toLowerCase().includes(query.toLowerCase()));
    } catch (error) {
      registry.items = [];
      registry.error = error.message;
    }
    registry.loading = false;
    renderRegistry();
  }

  function confirmInstall(entry, message = $('registryMessage')) {
    confirmRun({
      title: tr('安装“{0}”？', entry.name),
      description: tr('下载固定版本，写入本机 agents.json，然后启动 Agent 测试 ACP 连接。'),
      command: entry.package || `${entry.id} ${entry.version} · Windows · SHA-256`,
      note: entry.package ? tr('包：{0}', entry.package) : '',
      confirmLabel: tr('安装'),
      run: async () => {
        const result = await runManage('install', { id: entry.id, version: entry.version }, message, () => tr('已安装“{0}”，正在测试连接…', entry.name));
        if (!result) return;
        await testAgent(entry);
        const error = agents.tests.get(entry.id)?.error;
        showMessage(message, error ? 'error' : 'ok', error || tr('{0} 已接入，ACP 连接正常。', entry.name));
      },
    });
  }

  function wireAgents() {
    $('browseAgents').onclick = () => {
      $('registryQuery').value = '';
      if (!registry.searched) return void searchRegistry();
      registry.searched = false;
      registry.error = '';
      renderRegistry();
    };
    $('prevAgents').onclick = () => { registry.page--; renderRegistry(); };
    $('nextAgents').onclick = () => { registry.page++; renderRegistry(); };
    $('chooseAddCwd').onclick = async () => {
      $('chooseAddCwd').disabled = true;
      try {
        const result = await manage('selectDirectory', { cwd: $('addCwd').value });
        if (result.cwd) $('addCwd').value = result.cwd;
      } catch (error) { toast(error.message, 'error'); }
      finally { $('chooseAddCwd').disabled = false; }
    };
    $('clearAddCwd').onclick = () => { $('addCwd').value = ''; };
    if (hasApi) {
      void api.storage.local.get(['autoQuote', 'workspaceIdle']).then(values => {
        $('autoQuote').checked = values.autoQuote !== false;
        $('workspaceIdle').value = String(values.workspaceIdle ?? 30);
        MoriTone.syncSelect($('workspaceIdle'));
      });
      $('autoQuote').onchange = () => api.storage.local.set({ autoQuote: $('autoQuote').checked });
      $('workspaceIdle').onchange = () => api.storage.local.set({ workspaceIdle: Number($('workspaceIdle').value) });
    }
    $('confirmDialog').addEventListener('close', () => {
      const run = pendingRun;
      pendingRun = null;
      if ($('confirmDialog').returnValue === 'run' && run) void run();
    });
    $('refreshAgents').addEventListener('click', async () => {
      await loadAgents();
      if (!agents.error) await api.storage.local.set({ emaoAgentRevision: Date.now() });
    });
    for (const id of ['addId', 'addCommand', 'addArgs']) $(id).addEventListener('input', updateAddPreview);
    $('addAgent').addEventListener('click', requestAdd);
    $('registryForm').addEventListener('submit', event => { event.preventDefault(); void searchRegistry(); });
    updateAddPreview();
  }

  // --- per-agent defaults ----------------------------------------------------

  const FIELDS = [
    { key: 'model', label: '模型', select: 'defaultModel', sub: 'defaultModelSub', hint: '新对话开始时使用的模型。' },
    { key: 'thought_level', label: '思考等级', select: 'defaultThought', sub: 'defaultThoughtSub', hint: '新对话开始时的思考深度。' },
    { key: 'mode', label: '模式', select: 'defaultMode', sub: 'defaultModeSub', hint: '新对话开始时的执行模式。' },
  ];
  let renderedAgent = '';
  let renderedValues = {};

  function resolveDefaultsAgent() {
    const list = available();
    return list.find(agent => agent.id === prefs.defaultAgent)?.id ?? list[0]?.id ?? '';
  }

  function catalogFor(agentId) {
    const list = agentId ? prefs.catalogs[agentId] : null;
    if (!Array.isArray(list)) return null;
    const options = list.filter(option => option && typeof option === 'object' && !Array.isArray(option));
    return options.length ? options : null;
  }

  function optionValues(option) {
    return choices(option).map(({ value, name = String(value), group }) => ({
      value, label: group && group !== name ? `${group} / ${name}` : name,
    }));
  }

  function catalogFields(catalog) {
    const fields = {};
    for (const field of FIELDS) {
      const option = catalog.find(item => categoryOf(item) === field.key && optionValues(item).length);
      if (option) fields[field.key] = option;
    }
    return fields;
  }

  const agentLabel = id => agents.list.find(agent => agent.id === id)?.name ?? id;

  function renderDefaults() {
    const agentId = resolveDefaultsAgent();
    const list = available();
    for (const select of [$('primaryAgent'), $('defaultsAgent')]) {
      const options = list.map(agent => h('option', { value: agent.id }, agent.name));
      const auto = agentId ? tr('自动 · {0}', agentLabel(list[0].id)) : agents.loading ? tr('正在扫描…') : tr('暂无已启用的 Agent');
      select.replaceChildren(h('option', { value: '' }, auto), ...options);
      select.value = agentId === prefs.defaultAgent ? agentId : '';
      select.disabled = !list.length || agents.loading;
      MoriTone.syncSelect(select);
    }
    setText($('defaultsAgentSub'), agentId ? tr('切换后用于新对话，已有会话保持原 Agent。') : tr('请先在 Agent 管理中启用一个 Agent。'));

    const catalog = catalogFor(agentId);
    const fields = catalog ? catalogFields(catalog) : {};
    const saved = agentId ? prefs.defaults[agentId] ?? {} : {};
    const summary = [];
    const values = {};
    let stale = false;
    for (const field of FIELDS) {
      const node = $(field.select);
      const option = fields[field.key];
      const choices = option ? optionValues(option) : [];
      const value = saved[field.key];
      const index = choices.findIndex(item => item.value === value);
      const items = [h('option', { value: '' }, tr('跟随 Agent'))];
      if (value !== undefined && index < 0) items.push(h('option', { value: 'saved' }, tr('已保存：{0}（当前不可用）', String(value))));
      choices.forEach((item, position) => items.push(h('option', { value: String(position) }, item.label)));
      node.replaceChildren(...items);
      node.value = value === undefined ? '' : index < 0 ? 'saved' : String(index);
      node.disabled = !agentId || !option;
      MoriTone.syncSelect(node);
      values[field.key] = choices;
      if (catalog && value !== undefined && index < 0) stale = true;
      setText($(field.sub), !agentId ? tr('请先选择 Agent。') : !catalog ? tr('尚未获取模型列表。') : !option ? tr('该 Agent 没有提供这项配置。')
        : typeof option.description === 'string' && option.description ? option.description : tr(field.hint));
      summary.push(`${tr(field.label)}${tr('：')}${value === undefined ? tr('跟随 Agent') : index < 0 ? String(value) : choices[index].label}`);
    }
    renderedAgent = agentId;
    renderedValues = values;
    $('defaultsNotice').hidden = !(agentId && !catalog);
    $('defaultsWarning').hidden = !stale;
    $('defaultsReset').disabled = !agentId || !Object.keys(saved).length;
    setText($('defaultsSummary'), agentId ? `${agentLabel(agentId)} · ${summary.join(' · ')}` : tr('选择 Agent 后可以设置默认值。'));
  }

  function wireDefaults() {
    for (const id of ['primaryAgent', 'defaultsAgent']) $(id).addEventListener('change', event => {
      void commitPref('emaoDefaultAgent', event.target.value || undefined, tr('默认 Agent'));
    });
    for (const field of FIELDS) {
      $(field.select).addEventListener('change', event => {
        const agentId = resolveDefaultsAgent();
        const raw = event.target.value;
        const picked = raw === '' ? undefined : renderedValues[field.key]?.[Number(raw)]?.value;
        // A stale render or an unchanged stale value never rewrites storage.
        if (!agentId || agentId !== renderedAgent || raw === 'saved' || (raw !== '' && picked === undefined)) return renderDefaults();
        void commitDefaults(agentId, { [field.key]: picked }, tr('{0}的{1}', agentLabel(agentId), tr(field.label)));
      });
    }
    $('defaultsReset').addEventListener('click', () => {
      const agentId = resolveDefaultsAgent();
      if (agentId) void commitDefaults(agentId, { model: undefined, thought_level: undefined, mode: undefined }, tr('{0}的默认值', agentLabel(agentId)));
    });
  }

  // --- conversation and appearance -------------------------------------------

  function renderPreview() {
    const preview = $('preview');
    preview.style.setProperty('--preview-font', `${prefs.fontSize ?? 14}px`);
    preview.dataset.density = prefs.density;
    $('previewTool').open = prefs.toolDisplay === 'expanded';
    const font = prefs.fontSize === null ? tr('字号未设置（预览使用 14px）') : tr('字号 {0}px', prefs.fontSize);
    setText($('previewCaption'), tr('{0} · {1}密度 · 工具步骤{2}', font, prefs.density === 'compact' ? tr('紧凑') : tr('标准'), tr(TOOL_DISPLAY_TEXT[prefs.toolDisplay])));
  }

  function renderPrefs() {
    const values = {
      emaoFontSize: prefs.fontSize === null ? 'default' : String(prefs.fontSize),
      emaoDensity: prefs.density,
      emaoToolDisplay: prefs.toolDisplay,
    };
    for (const [name, value] of Object.entries(values)) {
      const inputs = [...document.querySelectorAll(`input[name="${name}"]`)];
      for (const input of inputs) input.checked = input.value === value;
      syncSegment(inputs[0]?.closest('.segments'));
    }
    $('sharePage').checked = prefs.sharePage;
    renderPreview();
  }

  function wirePrefs() {
    theme.bindControls($('themeSegments'), error => {
      if (error) toast(tr('保存失败：{0}', error.message), 'error');
      else toast(tr('已保存：主题'));
    });
    for (const input of document.querySelectorAll('input[name="emaoFontSize"]')) {
      input.addEventListener('change', () => {
        if (input.checked) void commitPref('emaoFontSize', input.value === 'default' ? undefined : Number(input.value), tr('对话字号'));
      });
    }
    for (const input of document.querySelectorAll('input[name="emaoDensity"]')) {
      input.addEventListener('change', () => { if (input.checked) void commitPref('emaoDensity', input.value, tr('对话密度')); });
    }
    for (const input of document.querySelectorAll('input[name="emaoToolDisplay"]')) {
      input.addEventListener('change', () => { if (input.checked) void commitPref('emaoToolDisplay', input.value, tr('工具步骤显示')); });
    }
    $('sharePage').addEventListener('change', () => { void commitPref('emaoSharePage', $('sharePage').checked, tr('网页分享')); });
  }

  // --- sections --------------------------------------------------------------

  const narrow = matchMedia('(max-width: 720px)');

  function collectElements() {
    settingsBox = $('automationSettings');
    switches = [...document.querySelectorAll('#automationSettings input[role="switch"]')];
    radios = [...document.querySelectorAll('#automationSettings input[type="radio"]')];
    prefix = $('groupPrefix');
    pause = $('pause');
    connect = $('connect');
    copy = $('copy');
    resetDialog = $('resetDialog');
    tabs = [...document.querySelectorAll('[role="tab"]')];
    sections = tabs.map(tab => tab.dataset.section);
  }

  let navigation;
  function selectTab(name, focus = false) {
    if (!sections.includes(name)) name = sections[0];
    if (name === 'tools' && !mcpLaunch) void detectMcp();
    navigation.setActiveId(name);
    for (const tab of tabs) {
      const selected = tab.dataset.section === name;
      tab.setAttribute('aria-selected', String(selected));
      const panel = $(tab.getAttribute('aria-controls'));
      if (selected && panel.hidden) {
        MoriTone.enter(panel, 0);
        window.scrollTo(0, 0);
      } else panel.hidden = !selected;
      if (selected && focus) tab.focus();
    }
    try { if (location.hash !== `#${name}`) history.replaceState(null, '', `#${name}`); } catch { /* The hash is only a convenience. */ }
  }

  function wireFinder() {
    const dialog = $('finder'), query = $('finderQuery'), results = $('finderResults');
    const open = () => {
      if (document.querySelector('dialog[open]')) return;
      query.value = '';
      draw();
      dialog.showModal();
      query.focus();
    };
    function draw() {
      const needle = query.value.trim().toLowerCase();
      const matches = [];
      for (const tab of tabs) {
        const panel = $(tab.getAttribute('aria-controls'));
        const section = tab.textContent.trim();
        const targets = needle ? panel.querySelectorAll('h2,h3,.row-title,.row > span:first-child:not(.row-text),.field') : [panel.querySelector('h2')];
        for (const target of targets) {
          const label = target.localName === 'h2' ? section : target.textContent.trim();
          if (!label.toLowerCase().includes(needle)) continue;
          const jump = () => {
            dialog.close();
            selectTab(tab.dataset.section);
            const details = target.closest('details');
            if (details) details.open = true;
            const row = target.closest('.row,.field,.card-head,summary,li') || target;
            row.tabIndex = -1;
            row.focus({ preventScroll: true });
            row.scrollIntoView({ block: 'center' });
          };
          matches.push(h('button', { class: 'tone-menu-item', type: 'button', on: { click: jump } }, label,
            label === section ? null : h('span', { class: 'secondary' }, section)));
        }
      }
      results.replaceChildren(...(matches.length ? matches : [h('p', { class: 'hint' }, tr('没有匹配的设置')) ]));
      results.scrollTop = 0;
    }
    $('searchSettings').onclick = open;
    if (/Mac/.test(navigator.platform)) $('searchSettings').querySelector('kbd').textContent = '⌘ K';
    dialog.querySelector('button').onclick = () => dialog.close();
    query.oninput = draw;
    MoriTone.createShortcut({ bindings: [{ combo: 'Mod+K', handler: open }] });
    dialog.addEventListener('keydown', event => {
      if (MoriTone.isImeComposingEvent(event)) return;
      if (event.key === 'Enter' && event.target === query) results.querySelector('button')?.click();
      if (!['ArrowDown','ArrowUp'].includes(event.key)) return;
      event.preventDefault();
      const items = [query, ...results.querySelectorAll('button')];
      const next = items.indexOf(event.target) + (event.key === 'ArrowDown' ? 1 : -1);
      items[(next + items.length) % items.length].focus();
    });
  }

  function wireTabs() {
    $('mcpFormat').addEventListener('change', renderMcp);
    $('refreshMcp').addEventListener('click', detectMcp);
    $('copyMcp').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText($('mcpConfig').textContent);
        toast(tr('已复制 MCP 配置'));
      } catch { toast(tr('无法写入剪贴板，请选中配置手动复制。'), 'error'); }
    });
    const tablist = $('tablist');
    const syncOrientation = () => {
      const orientation = narrow.matches ? 'horizontal' : 'vertical';
      tablist.setAttribute('aria-orientation', orientation);
      navigation?.destroy();
      navigation = MoriTone.createRovingFocus({ orientation, items: sections.map(id => ({ id })),
        initialActiveId: tabs.find(t => t.getAttribute('aria-selected') === 'true')?.dataset.section });
      for (const tab of tabs) navigation.registerItem(tab.dataset.section, tab);
    };
    narrow.addEventListener('change', syncOrientation);
    syncOrientation();
    for (const tab of tabs) tab.addEventListener('click', () => selectTab(tab.dataset.section));
    tablist.addEventListener('keydown', event => {
      if (navigation.handleKeyDown(event)) selectTab(navigation.getActiveId());
    });
    window.addEventListener('hashchange', () => selectTab(decodeURIComponent(location.hash.slice(1))));
    selectTab(decodeURIComponent(location.hash.slice(1)));
  }

  // --- boot ------------------------------------------------------------------

  function reveal() {
    Promise.race([theme.ready, new Promise(resolve => { setTimeout(resolve, 1200); })]).then(() => {
      root.dataset.ready = '';
    });
  }

  async function boot() {
    await localizePage(api, () => {
      theme.render();
      featuresKey = '';
      if (status) renderStatus(status);
      renderAgents();
      renderRegistry();
      renderDefaults();
      renderPreview();
      renderMcp();
      updateAddPreview();
      document.querySelectorAll('select').forEach(MoriTone.bindSelect);
    }, message => toast(message, 'error'));
    collectElements();
    document.querySelectorAll('select').forEach(MoriTone.bindSelect);
    wireTabs();
    wireFinder();
    wireAgents();
    wireDefaults();
    wirePrefs();
    wireAutomation();
    renderPrefs();
    renderDefaults();
    renderRegistry();
    renderFeatures();
    renderDiagnostics();
    if (!hasApi) {
      agents.loading = false;
      agents.error = tr('此页面需要在 Mori 扩展内打开。');
      renderStatus({ connected: false, lastError: tr('此页面需要在 Mori 扩展内打开。') });
      renderAgents();
      reveal();
      return;
    }
    renderAgents();
    void loadPrefs();
    void refresh();
    void loadAgents();
    setInterval(() => { if (!document.hidden) void refresh(); }, 2000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
    api.storage.onChanged.addListener(onStorageChanged);
    reveal();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
