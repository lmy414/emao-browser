import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { mock } from 'node:test';
import { ROOT } from '../lib/paths.mjs';
import { createBroker } from '../lib/broker.mjs';
import { requestAt } from '../lib/client.mjs';
import { verifyMcpPage } from './mcp-client.mjs';
import { launchFirefox, until } from './firefox-driver.mjs';
import { defaultSettings } from '../adapters/shared/settings.js';
import { verifyTaskTabs } from './browser-agent.mjs';

const headed = process.env.EMAO_BROWSER_HEADED === '1';
const runDir = await fs.mkdtemp(path.join(os.tmpdir(), 'emao-firefox-'));
const stateDir = path.join(runDir, 'bridge');
const report = { mode: headed ? 'headed' : 'headless', checks: [] };
const pass = name => { report.checks.push(name); console.log(`PASS ${name}`); };
const fixture = `<!doctype html><meta charset="utf-8"><title>Firefox local fixture</title>
<h1>Firefox test fixture</h1><label>标题<input id="title"></label>
<button id="save">保存草稿</button><output id="result"></output>
<button id="generate" aria-label="立即生成">开始</button>
<label>选择<select id="select"><option value="a">第一项</option><option value="b">第二项</option></select></label>
<label><input type="checkbox" id="check">同意</label>
<div id="rich" contenteditable="true" aria-label="正文">初稿</div>
<input type="file" id="upload" aria-label="附件"><button id="hover">移入</button>
<button id="overlap" hidden>重叠目标</button>
<div style="height: 1800px; background: linear-gradient(white, #eef)"></div><script src="/fixture.js"></script>`;
const script = `window.pageOnly = 42;
const el = selector => document.querySelector(selector);
el('#save').onclick = () => { el('#result').textContent = el('#title').value; };
el('#generate').onclick = () => { el('#generate').dataset.clicked = 'yes'; };
el('#hover').onpointerenter = event => { el('#hover').dataset.pointer = event.pointerType; };
el('#overlap').onclick = () => { el('#overlap').dataset.clicked = 'yes'; };
el('#title').addEventListener('input', event => { el('#title').dataset.inputTrusted = String(event.isTrusted); });
setTimeout(() => { const node = document.createElement('span'); node.id = 'ready'; node.textContent = 'Ready'; document.body.append(node); }, 250);`;
const server = http.createServer((req, res) => {
  if (req.url === '/fixture.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript' });
    return res.end(script);
  }
  if (req.url.startsWith('/csp')) res.setHeader('Content-Security-Policy', "script-src 'self'; style-src 'none'");
  res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' });
  res.end(fixture);
});
let broker, firefox;
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const runtime = await fs.readFile(path.join(ROOT, '.state/runtime.json'), 'utf8').then(JSON.parse).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return {};
  });
  const candidates = [
    process.env.EMAO_BROWSER_FIREFOX,
    runtime.firefox,
    process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Firefox Developer Edition', 'firefox.exe'),
    process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Mozilla Firefox', 'firefox.exe'),
    process.env['PROGRAMFILES(X86)'] && path.join(process.env['PROGRAMFILES(X86)'], 'Mozilla Firefox', 'firefox.exe'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Firefox Developer Edition', 'firefox.exe'),
  ].filter(Boolean);
  let executable;
  for (const candidate of candidates) {
    if (await fs.access(candidate).then(() => true, () => false)) { executable = candidate; break; }
  }
  if (!executable) throw Error('未找到 Firefox 可执行文件。请设置 EMAO_BROWSER_FIREFOX 或运行 install-native.ps1 -Firefox <路径>。');
  broker = await createBroker({ stateDir });
  firefox = await launchFirefox({ executable, runDir, stateDir, headed,
    extension: path.join(ROOT, 'adapters/firefox/extension') });
  report.version = firefox.version;
  assert.ok(parseInt(firefox.version, 10) >= 139, `Firefox ${firefox.version} needs tab grouping APIs`);

  const inventory = async () => (await requestAt(broker, { action: 'browsers' })).browsers;
  const registered = identity => until(async () => (await inventory()).find(value => value.identity === identity), `identity ${identity}`);
  const main = await registered('default');
  assert.match(main.id, /^firefox:[a-f0-9-]{36}:default$/);
  assert.equal(main.adapter, 'firefox');
  const forIdentity = browserId => (action, params = {}) => requestAt(broker, { action, browserId, ...params });
  const call = forIdentity(main.id);
  const status = await call('status');
  assert.deepEqual(status.features, { tabGroups: true, overlay: true, nativeInput: false, taskTabs: true });
  assert.deepEqual(status.settings, defaultSettings('firefox'));
  assert.equal(status.identityName, 'Firefox');
  pass('real Firefox default identity and feature flags');

  const session = { sessionId: 'firefox-test', clientName: 'codex' };
  const open = async (route, params = {}, identity = call) => {
    const url = origin + route;
    const result = await identity('new_page', { url, ...session, taskId: route, ...params });
    assert.equal(result.url, url);
    return result;
  };
  const tab = page => firefox.chrome(`
    const t = gBrowser.tabs.find(t => t.linkedBrowser.currentURI.spec === arguments[0]);
    return t && { active: t.selected, container: t.userContextId, pinned: t.pinned, group: t.group?.id ?? null, label: t.group?.label ?? null };
  `, page.url);
  const local = (
    `const { ContextualIdentityService: containers } = ChromeUtils.importESModule('moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs');`
  );
  const ids = await firefox.chrome(`${local}
    return [containers.create('Firefox account α', 'fingerprint', 'green').userContextId,
      containers.create('Firefox account β', 'fingerprint', 'blue').userContextId];`);
  const [alpha, beta] = await Promise.all(ids.map(id => registered(`firefox-container-${id}`)));
  assert.equal(alpha.name, 'Firefox / Firefox account α');
  assert.equal(beta.name, 'Firefox / Firefox account β');
  const a = forIdentity(alpha.id), b = forIdentity(beta.id);
  const groupA = await open('/fixture?a', {}, a), groupB = await open('/fixture?b', {}, b);
  const [ta, tb] = await until(async () => {
    const tabs = [await tab(groupA), await tab(groupB)];
    return tabs.every(Boolean) && tabs;
  }, 'the container tabs');
  assert.equal(ta.active, false);
  assert.equal(tb.active, false);
  assert.equal(ta.container, ids[0]);
  assert.equal(tb.container, ids[1]);
  assert.equal(ta.label, 'AI · Codex');
  assert.equal(tb.label, 'AI · Codex');
  assert.notEqual(ta.group, tb.group);
  await assert.rejects(a('fill', { pageId: groupB.pageId, selector: '#title', text: 'FOREIGN' }), /IDENTITY_MISMATCH/);
  assert.ok(!(await a('list_pages')).pages.some(page => page.id === groupB.pageId));
  await firefox.chrome(`${local} return containers.update(arguments[0], 'Renamed account', 'fingerprint', 'blue');`, ids[1]);
  await until(async () => (await inventory()).find(browser => browser.id === beta.id && browser.name.endsWith('Renamed account')), 'container rename');
  pass('container discovery, rename, cross-identity rejection and group isolation');

  const front = await open('/fixture?front', { front: true }, a);
  const frontTab = await until(() => tab(front), 'front group tab');
  assert.equal(frontTab.active, true);
  assert.equal(frontTab.group, ta.group);
  const pinned = await open('/fixture?pinned', { autoGroup: false, sessionId: undefined });
  const user = await open('/fixture?user', { autoGroup: false, sessionId: undefined });
  await until(() => tab(user), 'unmanaged tab');
  assert.equal((await tab(user)).group, null);
  const userGroup = await firefox.chrome(`
    const byUrl = url => gBrowser.tabs.find(t => t.linkedBrowser.currentURI.spec === url);
    gBrowser.pinTab(byUrl(arguments[0]));
    return gBrowser.addTabGroup([byUrl(arguments[1])], { label: 'AI · Codex', color: 'blue' }).id;
  `, pinned.url, user.url);
  await call('focus', { ...session, pageId: pinned.pageId });
  await call('focus', { ...session, pageId: user.pageId });
  assert.deepEqual(await tab(pinned), { active: false, container: 0, pinned: true, group: null, label: null });
  assert.equal((await tab(user)).group, userGroup);
  pass('background and front tabs, group reuse, opt-out, pinned and user group protection');

  await firefox.chrome(`
    window.emaoCloseEvents = [];
    const tabs = new Map(Array.from(arguments, url => [gBrowser.tabs.find(t => t.linkedBrowser.currentURI.spec === url), url]));
    for (const type of ['TabUngrouped', 'TabClose']) {
      gBrowser.tabContainer.addEventListener(type, event => {
        const tab = type === 'TabUngrouped' ? event.detail : event.target;
        const url = tabs.get(tab);
        if (url) window.emaoCloseEvents.push([url, type, tab.group?.id ?? null]);
      });
    }
  `, groupA.url, user.url);
  await a('close_page', { pageId: groupA.pageId });
  await call('close_page', { pageId: user.pageId });
  const closeEvents = await firefox.chrome('return window.emaoCloseEvents;');
  assert.deepEqual(closeEvents.filter(([url]) => url === groupA.url).map(([, type]) => type), ['TabUngrouped', 'TabClose']);
  assert.deepEqual(closeEvents.find(([url, type]) => url === user.url && type === 'TabClose'), [user.url, 'TabClose', userGroup]);
  pass('managed tab ungrouped before close and user group retained through close');

  const page = await open('/fixture', { front: true, sessionId: undefined });
  await verifyTaskTabs({ call: ({ action, ...args }) => call(action, args), url: origin + '/fixture', userPageId: page.pageId });
  pass('real Firefox task reuse, batch timeout, handback and safe reclaim');
  await firefox.selectTab(page.url);
  const act = (action, params) => call(action, { pageId: page.pageId, ...params });
  const evaluate = async (script, world) => (await act('evaluate', { script, world, overlay: false, autoGroup: false })).result;
  const snap = await act('snapshot');
  const title = snap.controls.find(control => control.name === '标题');
  assert.ok(title?.ref);
  assert.equal((await act('find', { query: '标题' })).controls[0].ref, title.ref);
  await act('fill', { ref: title.ref, revision: snap.revision, text: 'Firefox', overlay: false });
  assert.equal(await firefox.content("return document.querySelector('emao-overlay') === null;"), true);
  await act('type', { selector: '#title', text: ' 开发版' });
  assert.ok((await act('insert_text', { selector: '#title', text: ' 🙂' })).writeVerification.matched);
  assert.deepEqual(await evaluate("[document.querySelector('#title').value, document.querySelector('#title').dataset.inputTrusted]"), ['Firefox 开发版 🙂', 'false']);
  await act('clear', { selector: '#title' });
  assert.equal(await evaluate("document.querySelector('#title').value"), '');
  await act('fill', { selector: '#rich', text: '正文\n第二行' });
  await act('insert_text', { selector: '#rich', text: ' 🙂' });
  assert.equal(await evaluate("document.querySelector('#rich').textContent"), '正文\n第二行 🙂');
  await act('fill', { selector: '#title', text: '草稿' });
  await act('select', { selector: '#select', text: '第二项' });
  await act('check', { selector: '#check', checked: true });
  await act('click', { selector: '#save' });
  await act('hover', { selector: '#hover' });
  assert.deepEqual(await evaluate("[document.querySelector('#select').value, document.querySelector('#check').checked, document.querySelector('#result').value, document.querySelector('#hover').dataset.pointer]"), ['b', true, '草稿', 'mouse']);
  await act('scroll', { y: 300 });
  assert.ok(await evaluate('scrollY') >= 200);
  assert.equal((await act('wait', { selector: '#ready', timeout: 2000 })).outcome, 'element_visible');
  const upload = path.join(runDir, '附件.txt');
  await fs.writeFile(upload, 'Firefox fixture');
  await act('upload', { selector: '#upload', files: [upload], mode: 'input' });
  assert.deepEqual(await evaluate("async () => { const [file] = document.querySelector('#upload').files; return [file.name, file.type, await file.text()]; }"), ['附件.txt', 'text/plain', 'Firefox fixture']);
  await assert.rejects(act('handle_dialog'), /请在浏览器中处理弹窗/);
  pass('snapshot, find, DOM input and upload, click, hover, scroll, wait and dialog guidance');

  assert.equal(await evaluate('typeof window.pageOnly', 'isolated'), 'undefined');
  assert.equal(await evaluate('async () => window.pageOnly', 'main'), 42);
  const csp = await open('/csp', { autoGroup: false });
  await assert.rejects(call('evaluate', { pageId: csp.pageId, world: 'main', script: 'window.pageOnly' }), /MAIN_EVALUATION_CSP_BLOCKED.*script-src CSP/);
  assert.equal((await call('evaluate', { pageId: csp.pageId, world: 'isolated', script: 'document.title' })).result, 'Firefox local fixture');
  pass('separate evaluation worlds and strict CSP error');

  const clipboardText = '原生消息剪贴板 🦊\nFirefox';
  assert.equal((await act('clipboard_write', { text: clipboardText })).characters, clipboardText.length);
  assert.equal(await fs.readFile(firefox.clipboard, 'utf8'), clipboardText);
  const clipboard = await act('clipboard_read');
  assert.equal(clipboard.clipboardScope, 'system');
  assert.equal(clipboard.text, clipboardText);
  pass('actual Gecko Native Messaging and native host with isolated clipboard backend');

  // Inspect the closed root from Marionette. Use a real pointer action for pause.
  const overlay = async () => firefox.inspectContent(`
    const host = document.querySelector('emao-overlay');
    const root = host?.openOrClosedShadowRoot;
    if (!root) return null;
    const button = root.querySelector('button'), rect = button.getBoundingClientRect();
    const badge = button.parentElement.getBoundingClientRect();
    return { closed: host.shadowRoot === null, pointerEvents: getComputedStyle(host).pointerEvents,
      marker: host.dataset.emaoOverlay, visible: !!rect.width, button: [rect.x + rect.width / 2, rect.y + rect.height / 2],
      pixel: [Math.round(badge.x + 40), Math.round(badge.y + 5)] };
  `);
  await act('focus');
  await act('hover', { selector: '#save' });
  const shown = await until(async () => { const value = await overlay(); return value?.visible && value; }, 'the overlay');
  assert.equal(shown.closed, true);
  assert.equal(shown.pointerEvents, 'none');
  assert.equal(shown.marker, '1');
  assert.ok(!JSON.stringify(await act('snapshot', { includeHidden: true })).includes('Mori 正在操作'));
  assert.equal((await act('find', { query: 'Mori 正在操作' })).controls.length, 0);
  await assert.rejects(act('click', { selector: 'emao-overlay' }), /TARGET_NOT_FOUND/);
  await firefox.content(`
    const target = document.querySelector('#overlap'); target.hidden = false;
    const [x, y] = arguments[0];
    Object.assign(target.style, { position: 'fixed', left: x - 9 + 'px', top: y - 9 + 'px', width: '18px', height: '18px' });
  `, shown.button);
  await act('click', { selector: '#overlap' });
  assert.equal(await firefox.content("return document.querySelector('#overlap').dataset.clicked;"), 'yes');
  pass('closed shadow root, clean snapshot and click through the overlay');

  await firefox.chrome("Services.prefs.setIntPref('ui.prefersReducedMotion', 0);");
  await firefox.inspectContent(`
    const target = document.querySelector('#save');
    target.addEventListener('click', () => {
      const pointer = document.querySelector('emao-overlay').openOrClosedShadowRoot.querySelector('.pointer');
      const [x, y] = getComputedStyle(pointer).translate.split(' ').map(parseFloat);
      const rect = target.getBoundingClientRect();
      target.dataset.pointerAtClick = JSON.stringify({ distance: Math.hypot(x - rect.x - rect.width / 2, y - rect.y - rect.height / 2),
        flying: pointer.getAnimations().length, pressed: pointer.querySelector('svg').getAnimations().length });
    }, { once: true });
  `);
  await act('click', { selector: '#save' });
  const landed = JSON.parse(await firefox.content("return document.querySelector('#save').dataset.pointerAtClick;"));
  assert.ok(landed.distance < 2 && landed.flying === 0 && landed.pressed === 1, JSON.stringify(landed));
  await firefox.chrome("Services.prefs.clearUserPref('ui.prefersReducedMotion');");
  pass('Firefox DOM click observes the pointer already at the target');

  await act('hover', { selector: '#save' });
  const screenshotOverlay = await until(async () => { const value = await overlay(); return value?.visible && value; }, 'the overlay before screenshot');
  const shownShot = await act('screenshot', { showOverlay: true });
  const hiddenShot = await act('screenshot');
  const pixel = async file => firefox.content(`
    const data = Uint8Array.from(atob(arguments[0]), c => c.charCodeAt(0));
    const [x, y] = arguments[1];
    return createImageBitmap(new Blob([data])).then(image => {
      const ctx = new OffscreenCanvas(1, 1).getContext('2d');
      ctx.drawImage(image, x, y, 1, 1, 0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    });
  `, await fs.readFile(file, 'base64'), screenshotOverlay.pixel);
  assert.notDeepEqual(await pixel(shownShot.file), await pixel(hiddenShot.file));
  assert.ok((await overlay())?.visible);
  pass('screenshot hides overlay by default, restores it, and honors showOverlay');

  const start = Date.now();
  const pending = act('evaluate', { script: 'new Promise(resolve => setTimeout(() => resolve("late"), 8000))' });
  const cancelled = assert.rejects(pending, /取消|暂停/);
  const pause = await until(async () => { const value = await overlay(); return value?.visible && value; }, 'the pause button');
  const [x, y] = pause.button.map(Math.round);
  await firefox.command('WebDriver:PerformActions', { actions: [{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' },
    actions: [{ type: 'pointerMove', origin: 'viewport', x, y, duration: 0 }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }] }] });
  await cancelled;
  assert.ok(Date.now() - start < 5000, 'pause releases the request before the script settles');
  assert.equal((await call('status')).paused, true);
  await assert.rejects(act('fill', { selector: '#title', text: 'rejected while paused' }), /暂停/);
  pass('trusted click on overlay pause cancels active work');

  const panelUrl = await firefox.chrome(`
    const url = WebExtensionPolicy.getByID('browser@emaostudio.dev').getURL('panel.html');
    gBrowser.selectedTab = gBrowser.addTab(url, { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
    return url;
  `);
  await firefox.selectTab(panelUrl);
  await until(() => firefox.content("return document.querySelector('#status')?.dataset.state === 'paused';"), 'the paused extension panel');
  const english = await firefox.content("return document.documentElement.lang === 'en';");
  assert.deepEqual(await firefox.content(`
    const text=id=>document.querySelector('#'+id).textContent;
    return [text('pause'),text('browserName'),text('browserId'),text('version'),text('identities'),document.body.getBoundingClientRect().width];
  `), [english ? 'Resume page actions' : '恢复网页操作','Firefox',main.id,`v${status.version}`,
    english ? `Connected identities: ${(await inventory()).length}` : `已连接 ${(await inventory()).length} 个身份`,408]);
  await firefox.content(`
    window.emaoPanelErrors = [];
    for (const type of ['error', 'unhandledrejection', 'securitypolicyviolation']) addEventListener(type, event => window.emaoPanelErrors.push(type + ': ' + (event.message ?? event.violatedDirective ?? event.reason)));
  `);
  await firefox.content("document.querySelector('#pause').click(); document.querySelector('#overlay').click(); document.querySelector('#autoGroup').click();");
  await until(async () => { const value = await call('status'); return !value.paused && !value.settings.overlay && !value.settings.autoGroup; }, 'panel settings');
  const ungrouped = await open('/fixture?panel');
  assert.equal((await until(() => tab(ungrouped), 'the ungrouped tab')).group, null);
  await act('fill', { selector: '#title', text: 'plain', overlay: false });
  assert.equal(await evaluate("document.querySelector('emao-overlay') === null"), true);
  pass('panel connection status, resume and both settings switches');
  await firefox.content(`
    const click = selector => document.querySelector(selector).click();
    click('#theme');
    click('#advancedToggle');
    click('#defaultNewTabFront input[value=true]');
    click('#hideOverlayOnScreenshot');
    const prefix = document.querySelector('#groupPrefix');
    prefix.value = '  Emao  ';
    prefix.dispatchEvent(new Event('input', { bubbles: true }));
    click('#groupColor input[value=green]');
    click('#pointerMotion input[value=off]');
    click('#showPresenceBar');
  `);
  const custom = { autoGroup: false, overlay: false, defaultNewTabFront: true, hideOverlayOnScreenshot: false,
    groupPrefix: 'Emao', groupColor: 'green', pointerMotion: 'off', showPresenceBar: false };
  await until(async () => {
    const { settings } = await call('status');
    return Object.entries(custom).every(([key,value]) => settings[key] === value);
  }, 'all custom panel settings');
  const preferred = await open('/fixture?preferred', { autoGroup: true, clientName: 'Claude', sessionId: 'panel-brand' });
  assert.equal((await until(() => tab(preferred), 'preferred front tab')).active, true);
  assert.deepEqual(await firefox.chrome(`
    const group = gBrowser.tabs.find(tab=>tab.linkedBrowser.currentURI.spec === arguments[0]).group;
    return [group.label, group.color];
  `, preferred.url), ['Emao · Claude', 'green']);
  const background = await open('/fixture?forced-back', { front: false });
  assert.equal((await until(() => tab(background), 'explicit background tab')).active, false);
  await firefox.selectTab(panelUrl);
  await firefox.content("document.querySelector('#reset').click(); document.querySelector('#confirmReset').click();");
  await until(() => firefox.content("return document.querySelector('#resetFeedback').textContent === arguments[0];", english ? 'Defaults restored' : '已还原'), 'reset feedback');
  assert.deepEqual((await call('status')).settings,defaultSettings('firefox'));
  assert.deepEqual(await firefox.content('return window.emaoPanelErrors;'), []);
  assert.deepEqual(await firefox.chrome(`
    return Services.console.getMessageArray().filter(message =>
      message.sourceName?.startsWith(arguments[0]) && (message.flags & Ci.nsIScriptError.warningFlag) === 0
    ).map(message => message.errorMessage);
  `, panelUrl.slice(0,panelUrl.lastIndexOf('/')+1)), []);
  pass('Firefox panel applies all settings, resets defaults and renders without CSP errors');

  const optionsUrl = await firefox.chrome(`
    const url = WebExtensionPolicy.getByID('browser@emaostudio.dev').getURL('options.html') + '#automation';
    gBrowser.selectedTab = gBrowser.addTab(url, { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
    return url;
  `);
  await firefox.selectTab(optionsUrl);
  await until(() => firefox.content("return document.documentElement.hasAttribute('data-ready') && !document.querySelector('#pause').disabled;"), 'the settings page');
  for (const lang of ['zh-CN', 'en']) {
    await firefox.content(`const field = document.querySelector('#language'); field.value = arguments[0];
      field.dispatchEvent(new Event('change', { bubbles: true }));`, lang);
    await until(() => firefox.content('return document.documentElement.lang === arguments[0];', lang), 'settings language');
    assert.equal(await firefox.content("return document.querySelector('#pause').textContent;"), lang === 'en' ? 'Pause page actions' : '暂停网页操作');
  }
  pass('Firefox settings switch between Chinese and English');
  assert.deepEqual(await firefox.content(`
    document.querySelector('#tab-automation').click();
    return [document.querySelectorAll('[role=tab]').length, document.querySelector('#panel-automation').hidden,
      document.querySelector('#reuseTaskPage').checked, document.querySelector('#taskIdleMinutes').value];
  `), [6, false, true, '15']);
  await firefox.content("document.querySelector('#reuseTaskPage').click();");
  await until(async () => (await call('status')).settings.reuseTaskPage === false, 'task reuse preference');
  await firefox.content("document.querySelector('#reuseTaskPage').click();");
  await until(async () => (await call('status')).settings.reuseTaskPage === true, 'restored task reuse');
  pass('Firefox standalone settings page updates the task tab preference');

  await verifyMcpPage({ stateDir, browserId: main.id, pageId: page.pageId });
  assert.equal(await evaluate("document.querySelector('#result').value"), 'Mori MCP');
  const spend = { selector: '#generate', costSummary: '0 for this local fixture', sessionId: 'spend-test' };
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  try {
    const confirmation = await act('click', spend);
    assert.equal(confirmation.targetName, '立即生成');
    assert.equal(confirmation.expiresInSeconds, 60);
    mock.timers.tick(60000);
    await assert.rejects(act('click', { ...spend, confirmId: confirmation.confirmId }), { code: 'CONFIRM_EXPIRED' });
    assert.equal(await evaluate("document.querySelector('#generate').dataset.clicked ?? null"), null);
    const fresh = await act('click', spend);
    await act('click', { ...spend, confirmId: fresh.confirmId });
    await assert.rejects(act('click', { ...spend, confirmId: fresh.confirmId }), { code: 'INVALID_CONFIRM_ID' });
  } finally { mock.timers.reset(); }
  assert.equal(await evaluate("document.querySelector('#generate').dataset.clicked"), 'yes');
  pass('stdio MCP and the 60-second one-use spend confirmation');

  await firefox.chrome(`${local} containers.closeContainerTabs(arguments[0]); return containers.remove(arguments[0]);`, ids[1]);
  await until(async () => !(await inventory()).some(browser => browser.id === beta.id), 'deleted container disconnect');
  pass('deleting a container removes its broker route');
  await firefox.chrome(`Services.prefs.setBoolPref('privacy.userContext.enabled', false);`);
  await until(async () => (await inventory()).length === 1, 'only the default identity after containers are disabled');
  assert.equal((await inventory())[0].id, main.id);
  assert.ok(await open('/fixture?disabled', { autoGroup: false }));
  pass('disabled containers fall back to the default identity');
  report.pass = true;
} catch (error) {
  report.pass = false;
  report.error = error.stack;
  report.browserLogs = firefox?.logs();
  console.error(error, report.browserLogs || '');
  process.exitCode = 1;
} finally {
  await firefox?.close();
  await broker?.close();
  if (server.listening) await new Promise(resolve => server.close(resolve));
  const file = path.join(runDir, 'report.json');
  await fs.writeFile(file, JSON.stringify(report, null, 2));
  console.log(`Report: ${file}`);
}
