import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { agentChannel } from '../lib/agent-channel.mjs';
import { ROOT } from '../lib/paths.mjs';

export async function verifyTaskTabs({ call, url, userPageId }) {
  const task = args => call({ sessionId: 'reading', taskId: 'articles', ...args });
  const read = async i => task({ action: 'open', url: `${url}?article=${i}` });
  const { pageId } = await read(0);
  for (let i = 1; i < 20; i++) {
    const next = await read(i);
    assert.equal(next.pageId, pageId);
    assert.ok(next.reused);
    const snapshot = await task({ action: 'snapshot', pageId });
    assert.ok(snapshot.controls.some(c => c.name === '标题'));
  }
  const steps = [{ action: 'open', url: `${url}?batch` }, { action: 'wait', selector: '#title', timeout: 5000 },
    { action: 'fill', selector: '#title', text: 'batch' }, { action: 'click', selector: '#save' }, { action: 'snapshot' }];
  const batch = await task({ action: 'batch', steps });
  assert.equal(batch.status, 'completed', JSON.stringify(batch.stopped));
  assert.equal(batch.pageId, pageId);
  const timeout = await task({ action: 'batch', pageId, steps: [
    { action: 'wait', selector: '#nonexistent', timeout: 200 }, { action: 'close_page' },
  ] });
  assert.equal(timeout.status, 'stopped');
  assert.equal(timeout.stopped.index, 0);
  const result = await task({ action: 'new_page', url: `${url}?report` });
  const held = await task({ action: 'new_page', url: `${url}?retained` });
  assert.equal(new Set([pageId, result.pageId, held.pageId]).size, 3);
  await assert.rejects(task({ action: 'task_end', keepPageIds: ['stale-epoch:t1'] }), /STALE_TARGET/);
  await assert.rejects(task({ action: 'click', taskId: 'another', pageId, selector: '#save' }), /TASK_MISMATCH/);
  await task({ action: 'task_keep', pageId: held.pageId });
  await task({ action: 'task_pause', paused: true });
  await assert.rejects(task({ action: 'click', pageId, selector: '#save' }), /TASK_PAUSED/);
  await task({ action: 'task_pause', paused: false });
  await assert.rejects(task({ action: 'click', pageId, selector: '#save' }), /TASK_RESUMED|观察/);
  await task({ action: 'snapshot', pageId });
  await task({ action: 'click', pageId, selector: '#save' });
  const ended = await task({ action: 'task_end', keepPageIds: [result.pageId] });
  assert.equal(ended.closed, 1);
  const ids = (await call({ action: 'list_pages' })).pages.map(p => p.id);
  assert.ok(ids.includes(userPageId) && !ids.includes(pageId));
  for (const id of [result.pageId, held.pageId]) {
    assert.ok(ids.includes(id));
    await call({ action: 'close_page', pageId: id });
  }
}

export async function verifySidebar({ context, worker, page, second, stateDir, runDir, endpoint }) {
  const agentId = 'fixture';
  const fixture = { cwd: stateDir, command: process.execPath, args: [path.join(ROOT, 'tests/fixtures/session-agent.mjs')] };
  await fs.writeFile(path.join(stateDir, 'agents.json'), JSON.stringify({ agents: [
    { ...fixture, id: agentId, name: 'Fixture' }, { ...fixture, id: 'second', name: 'Other agent' }] }));
  const errors = [];
  const sidebar = await context.newPage();
  const peer = agentChannel(async () => endpoint);
  sidebar.on('pageerror', error => errors.push(error.message));
  sidebar.setDefaultTimeout(8000);
  try {
    await sidebar.setViewportSize({ width: 320, height: 640 });
    // A manual switch from an earlier version must not override the displayed default.
    await sidebar.addInitScript(() => localStorage.setItem('emaoSidebarAgent', 'second'));
    await page.evaluate(() => document.title = 'Article A');
    await second.evaluate(() => document.title = 'Article B');
    await page.bringToFront();
    await worker.evaluate(() => chrome.storage.local.remove('emaoLanguage'));
    await sidebar.goto(`chrome-extension://${worker.url().split('/')[2]}/sidebar.html`);
    const ready = () => sidebar.locator('html[data-ready]').waitFor();
    await ready();
    assert.ok(await sidebar.locator('#languageWelcome').isVisible());
    assert.equal(await sidebar.evaluate(() => document.documentElement.lang),
      await worker.evaluate(() => /^zh/i.test(chrome.i18n.getUILanguage()) ? 'zh-CN' : 'en'));
    await sidebar.locator('#input').fill('设置 {0} $&');
    await sidebar.locator('#language').selectOption('en');
    await sidebar.locator('#languageWelcome').waitFor({ state: 'hidden' });
    await sidebar.locator('html[lang=en] #send[aria-label=Send]').waitFor();
    assert.equal(await sidebar.locator('#input').inputValue(), '设置 {0} $&');
    await sidebar.locator('#input').fill('');
    await sidebar.reload();
    await ready();
    assert.ok(await sidebar.locator('#languageWelcome').isHidden());
    assert.equal(await sidebar.title(), 'Mori Chat');
    for (const colorScheme of ['light', 'dark']) {
      await sidebar.emulateMedia({ colorScheme });
      await sidebar.screenshot({ path: path.join(runDir, `sidebar-en-${colorScheme}.png`) });
      assert.ok(await sidebar.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        document.querySelector('#send').getBoundingClientRect().right <= innerWidth));
    }
    await worker.evaluate(() => chrome.storage.local.set({ emaoLanguage: 'zh-CN' }));
    await sidebar.locator('html[lang=zh-CN] #send[aria-label=发送]').waitFor();
    assert.equal(await sidebar.locator('#banner').textContent(), '');
    assert.equal(await sidebar.evaluate(() => window.ToneUI.version), '1.2.0');
    assert.equal(await sidebar.locator('#shared .chip-text').textContent(), 'Article A');
    assert.equal(await sidebar.locator('#agentButton .label').textContent(), 'Fixture');
    assert.equal(await worker.evaluate(() => chrome.runtime.getManifest().action.default_popup), undefined);
    for (const mode of ['light', 'dark']) {
      await sidebar.emulateMedia({ colorScheme: mode });
      await sidebar.locator(`html[data-theme="${mode}"]`).waitFor();
      assert.equal(await sidebar.evaluate(() => getComputedStyle(document.documentElement).colorScheme), mode);
      await sidebar.screenshot({ path: path.join(runDir, `sidebar-${mode}.png`) });
      assert.ok(await sidebar.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        document.getElementById('send').getBoundingClientRect().right <= innerWidth));
    }
    await sidebar.locator('.chip-text').click();
    await sidebar.locator('#preview[open]').waitFor();
    assert.ok(!(await sidebar.locator('#previewText').innerText()).includes('PRIVATE_SECRET'));
    await sidebar.locator('#preview button').click();
    await sidebar.locator('#configButton').click();
    assert.equal((await peer.request('sessions', { agentId, localOnly: true })).sessions.length, 0);
    await sidebar.getByRole('button', { name: '连接并读取' }).click();
    await sidebar.locator('#sheet input[type=search]').fill('alternate');
    const search = await sidebar.locator('#sheet input[type=search]').elementHandle();
    await sidebar.locator('#sheet .favorite').click();
    assert.equal(await search.evaluate(node => node.isConnected && node.value === 'alternate'), true);
    assert.equal((await peer.request('sessions', { agentId, localOnly: true })).sessions.length, 0);
    await sidebar.locator('#effortButton').click();
    await sidebar.locator('#sheet .row-button').filter({ hasText: '高' }).click();
    await sidebar.locator('#effortButton').filter({ hasText: '高' }).waitFor();
    await sidebar.locator('#configButton').click();
    await sidebar.locator('#sheet .row-button').filter({ hasText: 'alternate' }).click();
    await sidebar.locator('#effortButton').filter({ hasText: '默认' }).waitFor();
    await sidebar.locator('#effortButton').click();
    assert.equal(await sidebar.locator('#sheet .row-button').filter({ hasText: '高' }).count(), 0);
    await sidebar.locator('#sheet .row-button').filter({ hasText: '中' }).click();
    await sidebar.locator('#modeButton').click();
    await sidebar.locator('#sheet .row-button').filter({ hasText: '计划' }).click();
    await sidebar.locator('#modeButton').filter({ hasText: '计划' }).waitFor();
    await second.bringToFront();
    const send = async text => {
      await sidebar.locator('#input').fill(text);
      await sidebar.locator('#input').press('Enter');
    };
    // Stall the context read, then check that sending has already updated the UI.
    await sidebar.evaluate(() => {
      const original = chrome.scripting.executeScript.bind(chrome.scripting);
      chrome.scripting.executeScript = args => new Promise((resolve, reject) => {
        chrome.scripting.executeScript = original;
        window.finishRead = () => original(args).then(resolve, reject);
      });
    });
    await send('one');
    await sidebar.locator('#outgoing .tx-user-text').filter({ hasText: 'one' }).waitFor();
    assert.equal(await sidebar.locator('#input').inputValue(), '');
    assert.match(await sidebar.locator('#progress').innerText(), /读取网页/);
    await sidebar.locator('#input').fill('下一条草稿');
    await sidebar.waitForFunction(() => !!window.finishRead);
    await sidebar.evaluate(() => window.finishRead());
    await sidebar.getByText('reply 1: one (2 blocks)', { exact: true }).waitFor();
    assert.equal(await sidebar.locator('#input').inputValue(), '下一条草稿');
    assert.equal(await sidebar.locator('.tx-user-text').filter({ hasText: /^one$/ }).count(), 1);
    assert.equal(await sidebar.locator('#shared .chip-text').textContent(), 'Article A');
    await sidebar.locator('#input').fill('@');
    await sidebar.locator('#sheet .row-button').filter({ hasText: 'Article B' }).click();
    await sidebar.keyboard.press('Escape');
    assert.equal(await sidebar.locator('#shared .chip').count(), 2);
    await send('both');
    await sidebar.getByText('reply 3: both (3 blocks)', { exact: true }).waitFor();
    const { sessions } = await peer.request('sessions', { agentId, localOnly: true });
    assert.equal(sessions.length, 1);
    const { sessionId, cwd } = sessions[0];
    await peer.request('join', { sessionId, cwd, agentId });
    const changed = await peer.request('config', { sessionId, configId: 'mode', value: 'build' });
    assert.equal(changed.configOptions[1].currentValue, 'medium');
    await sidebar.locator('#modeButton').filter({ hasText: '执行' }).waitFor();
    await peer.request('prompt', { sessionId, prompt: [{ type: 'text', text: 'local' }] });
    await sidebar.getByText('reply 5: local (1 blocks)', { exact: true }).waitFor();
    await send('permission');
    await sidebar.getByText('Reject', { exact: true }).waitFor();
    await second.bringToFront();
    await sidebar.reload();
    await ready();
    await sidebar.getByText('Reject', { exact: true }).click();
    await sidebar.getByText('choice: deny', { exact: true }).waitFor();
    assert.equal(await sidebar.getByText('permission', { exact: true }).count(), 1);
    await send('render');
    await sidebar.locator('.md table td').first().waitFor();
    await sidebar.locator('#send:not(.is-running)').waitFor();
    assert.ok(await sidebar.locator('.md li ul').count());
    assert.ok(await sidebar.locator('.md input[type=checkbox]:checked').count());
    assert.ok(await sidebar.locator('.md del').count());
    assert.equal(await sidebar.locator('.md a[href^="javascript:"], .md img[src=x]').count(), 0);
    assert.match(await sidebar.locator('.tx-steps-title').innerText(), /读取网页/);
    assert.equal(await sidebar.locator('.tx-steps-box').evaluate(node => node.open), false);
    await sidebar.evaluate(() => chrome.storage.local.set({ emaoToolDisplay: 'expanded' }));
    await sidebar.locator('.tx-step-head').click();
    await sidebar.locator('.tx-step-body').filter({ hasText: 'fixture-receipt' }).waitFor();
    await sidebar.evaluate(() => chrome.storage.local.set({ emaoFontSize: 18 }));
    await sidebar.waitForFunction(() => getComputedStyle(document.querySelector('.md')).fontSize === '18px');
    assert.ok(await sidebar.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await sidebar.evaluate(() => chrome.storage.local.set({ emaoFontSize: 14 }));
    await sidebar.screenshot({ path: path.join(runDir, 'sidebar-rich.png') });
    await send('long');
    await sidebar.getByText('END_OF_ANSWER', { exact: true }).waitFor();
    await sidebar.locator('#transcript').evaluate(node => { node.scrollTop = 0; });
    await sidebar.locator('#latest').click();
    await sidebar.locator('#latest').waitFor({ state: 'hidden' });
    assert.equal(await sidebar.getByText('BEGIN_OF_ANSWER', { exact: true }).count(), 1);
    await sidebar.locator('input[type=file]').setInputFiles({ name: 'fixture.md', mimeType: 'text/markdown', buffer: Buffer.from('hello') });
    await sidebar.locator('#attachments').filter({ hasText: 'fixture.md' }).waitFor();
    await send('attachment');
    await sidebar.getByText(/attachment \(4 blocks\)/).waitFor();
    await second.bringToFront();
    await sidebar.locator('#attach').click();
    await sidebar.getByRole('menuitem', { name: '截取当前网页' }).click();
    await sidebar.locator('#attachments .attach-thumb img').waitFor();
    await send('image');
    await sidebar.getByText(/image \(4 blocks\)/).waitFor();
    await send('permission');
    const pendingReject = sidebar.getByRole('button', { name: 'Reject', exact: true });
    await pendingReject.waitFor();
    await send('queued');
    await sidebar.getByText('撤回排队消息').waitFor();
    await pendingReject.click();
    await sidebar.getByText(/queued \(3 blocks\)/).waitFor();
    assert.equal(await sidebar.getByText('queued', { exact: true }).count(), 1);
    await sidebar.locator('#agentButton').click();
    const carry = sidebar.locator('#sheet .check-line input');
    await carry.check();
    await sidebar.keyboard.press('Escape');
    await sidebar.locator('#agentButton').click();
    assert.equal(await carry.isChecked(), false);
    await carry.check();
    await sidebar.evaluate(() => chrome.storage.local.set({ emaoDensity: 'compact' }));
    await sidebar.locator('html[data-density="compact"]').waitFor();
    assert.ok(await carry.isChecked());
    await sidebar.locator('#sheet .row-button').filter({ hasText: 'Other agent' }).click();
    await sidebar.evaluate(() => chrome.storage.local.remove('emaoDensity'));
    await sidebar.locator('#carried').waitFor();
    await sidebar.locator('#viewContext').click();
    assert.match(await sidebar.locator('#previewText').textContent(), /END_OF_ANSWER/);
    assert.doesNotMatch(await sidebar.locator('#previewText').textContent(), /fixture-receipt/);
    await sidebar.locator('#preview button').click();
    await sidebar.locator('#dropContext').click();
    assert.equal(await sidebar.locator('#messages').textContent(), '');
    assert.equal(await sidebar.locator('#agentButton .label').textContent(), 'Other agent');
    // The test sidebar is an extension tab. Native side panels remain visible
    // while the user interacts with an ordinary web tab.
    await sidebar.evaluate(() => Object.defineProperty(document, 'hidden', { get: () => false }));
    const article = await context.newPage();
    const articleUrl = new URL('/workspace-article', page.url()).href;
    await article.goto(articleUrl);
    await article.bringToFront();
    await sidebar.locator('#newChat').click();
    await sidebar.locator('#pickElement').click();
    await sidebar.locator('#pickElement[aria-pressed=true]').waitFor();
    await article.locator('#generate').click({ modifiers: ['Shift'] });
    await sidebar.locator('#references img').waitFor();
    assert.equal(await article.locator('#generate').getAttribute('data-clicked'), null);
    assert.equal(await sidebar.locator('#pickElement').getAttribute('aria-pressed'), 'true');
    await article.keyboard.press('Escape');
    await sidebar.locator('#pickElement[aria-pressed=false]').waitFor();
    await article.locator('h1').click({ clickCount: 3 });
    await sidebar.locator('#references .chip').filter({ hasText: '浏览器扩展测试' }).waitFor();
    await send('workspace-example');
    await sidebar.getByText(/workspace-example \(4 blocks\)/).waitFor();
    await sidebar.locator('#spaceButton').click();
    await sidebar.getByText('↳ 立即生成', { exact: true }).waitFor();
    await sidebar.screenshot({ path: path.join(runDir, 'workspace.png') });
    await page.bringToFront();
    await sidebar.locator('#newChat').click();
    await sidebar.locator('#newChat:enabled').waitFor();
    await article.close();
    await sidebar.locator('#historyButton').click();
    await sidebar.locator('#sheet input[type=search]').fill('workspace-article');
    const history = sidebar.locator('#sheet .row-button').filter({ hasText: 'workspace-example' });
    await history.waitFor();
    await sidebar.screenshot({ path: path.join(runDir, 'workspace-history.png') });
    await history.click();
    await sidebar.getByText(/workspace-example \(4 blocks\)/).waitFor();
    await sidebar.locator('#newChat:enabled').waitFor();
    await sidebar.waitForFunction(async url => (await chrome.tabs.query({ active: true })).some(t => t.url === url), articleUrl);
    await sidebar.reload();
    await ready();
    await sidebar.getByText(/workspace-example \(4 blocks\)/).waitFor();
    assert.equal(context.pages().filter(p => p.url() === articleUrl).length, 1);
    console.log('PASS element crop, click suppression, quote, workspace history search and deduplicated restore');
    const optionsReady = context.waitForEvent('page', { timeout: 6000 });
    await sidebar.locator('#settings').click();
    const options = await optionsReady;
    try {
      options.on('pageerror', e => errors.push(e.message));
      await options.locator('#tab-appearance').click({ timeout: 6000 });
      const languagePicker = options.locator('[data-select=language] [role=combobox]');
      await languagePicker.click();
      await options.getByRole('option', { name: 'English', exact: true }).click();
      await sidebar.locator('html[lang=en] #settings[aria-label=Settings]').waitFor();
      await options.getByRole('tab', { name: 'Chat & appearance' }).waitFor();
      assert.equal(await options.title(), 'Mori Settings');
      assert.equal(await options.locator('[data-select=language]').count(), 1);
      await options.screenshot({ path: path.join(runDir, 'settings-en.png') });
      await languagePicker.click();
      await options.getByRole('option', { name: '简体中文', exact: true }).click();
      await sidebar.locator('html[lang=zh-CN]').waitFor();
      await options.locator('#tab-appearance').click();
      await options.keyboard.press('ArrowDown');
      await options.locator('#panel-connection').waitFor({ timeout: 3000 });
      await options.keyboard.press('Control+k');
      await options.locator('#finderQuery').fill('休眠时间', { timeout: 3000 });
      await options.keyboard.press('Enter');
      await options.locator('#panel-automation').waitFor({ timeout: 3000 });
      await options.locator('#tab-appearance').click();
      assert.equal(await options.getByRole('tab').count(), 6);
      const follow = options.getByRole('radio', { name: '跟随浏览器' });
      assert.ok(await follow.isChecked());
      await options.emulateMedia({ colorScheme: 'dark' });
      await options.locator('html[data-theme="dark"]').waitFor();
      await options.getByRole('radio', { name: '浅色', exact: true }).check();
      await sidebar.locator('html[data-theme="light"]').waitFor();
      await options.reload();
      await options.locator('html[data-theme="light"][data-ready]').waitFor();
      await follow.check();
      await sidebar.locator('html[data-theme="dark"]').waitFor();
      await sidebar.emulateMedia({ colorScheme: 'light' });
      await sidebar.locator('html[data-theme="light"]').waitFor();
      await options.emulateMedia({ colorScheme: 'light' });
      await options.locator('html[data-theme="light"]').waitFor();
      assert.ok(await follow.isChecked());
      await options.locator('#sharePage').uncheck();
      await options.waitForFunction(async () => (await chrome.storage.local.get('emaoSharePage')).emaoSharePage === false);
      await options.screenshot({ path: path.join(runDir, 'settings-appearance.png') });
      await options.locator('#tab-automation').click();
      await options.locator('#pause:enabled').waitFor();
      const choose = async (id, label) => {
        await options.locator(`[data-select="${id}"] [role=combobox]`).click({ timeout: 6000 });
        await options.getByRole('option', { name: label, exact: true }).click({ timeout: 4000 });
      };
      await choose('taskIdleMinutes', '30 分钟');
      await options.waitForFunction(async () => (await chrome.runtime.sendMessage({type:'status'})).settings.taskIdleMinutes === 30);
      await choose('taskIdleMinutes', '15 分钟');
      await options.locator('#tab-tools').click();
      await options.locator('#toolList summary').click();
      assert.match(await options.locator('#toolNames').innerText(), /snapshot/);
      await options.locator('#tab-agents').click();
      await options.evaluate(() => chrome.storage.local.set({ emaoMarket: { at: Date.now(), items: Array.from({ length: 13 }, (_, i) => ({
        name: `Sample ${i}`, id: `sample-${i}`, description: 'Sample agent', distribution: ['binary'], installable: false,
      })) } }));
      await options.locator('#browseAgents').click();
      await options.getByText('Sample 0', { exact: true }).waitFor({ timeout: 3000 });
      assert.equal(await options.locator('#registryList .item').count(), 4);
      await options.locator('#nextAgents').click();
      assert.equal(await options.getByText('Sample 4', { exact: true }).count(), 1);
      await options.locator('#browseAgents').click();
      assert.equal(await options.locator('#registryList .item').count(), 0);
      await options.waitForFunction(() => !document.querySelector('#agentList').textContent.includes('正在读取'));
      const fixtureRow = options.locator('#agentList .item').filter({ has: options.getByText('Fixture', { exact: true }) });
      // Browser environments without a native host can still use the test broker via storage.
      if (await fixtureRow.count()) {
        await fixtureRow.getByRole('button', { name: '测试连接' }).click();
        await fixtureRow.getByText('ACP 连接成功').waitFor({ timeout: 8000 });
        await fixtureRow.getByRole('button', { name: '设为默认' }).click();
        await options.waitForFunction(async () => (await chrome.storage.local.get('emaoDefaultAgent')).emaoDefaultAgent === 'fixture');
        await choose('primaryAgent', 'Other agent');
        await options.waitForFunction(async () => (await chrome.storage.local.get('emaoDefaultAgent')).emaoDefaultAgent === 'second');
        const toggle = options.getByRole('switch', { name: '启用 Other agent' });
        await toggle.uncheck();
        await options.waitForFunction(async () => (await chrome.storage.local.get('emaoDefaultAgent')).emaoDefaultAgent === 'fixture');
        await sidebar.locator('#agentButton').click();
        await sidebar.locator('#chooseDirectory').waitFor();
        assert.equal(await sidebar.locator('#sheet [role=radio]').filter({ hasText: 'Other agent' }).count(), 0);
        await toggle.check();
        await sidebar.locator('#sheet [role=radio]').filter({ hasText: 'Other agent' }).waitFor();
        await sidebar.keyboard.press('Escape');
        await choose('primaryAgent', 'Other agent');
        await options.locator('#tab-models').click();
        await choose('defaultsAgent', 'Fixture');
        await choose('defaultModel', 'Fixture / alternate');
        await options.waitForFunction(async () => (await chrome.storage.local.get('emaoDefaults')).emaoDefaults?.fixture?.model === 'alternate');
        await options.locator('#tab-agents').click();
        console.log('PASS native Agent connection test and saved model default');
      }
      await options.screenshot({ path: path.join(runDir, 'settings-agents.png') });
    } finally { await options.close(); }
    await sidebar.locator('#newChat').click();
    await sidebar.locator('#shared').waitFor({ state: 'hidden' });
    await sidebar.locator('#agentButton').click();
    const directory = sidebar.locator('#chooseDirectory');
    const initial = await directory.getAttribute('title');
    await sidebar.evaluate(folder => {
      const original = chrome.runtime.sendNativeMessage.bind(chrome.runtime);
      let cancelled = false;
      chrome.runtime.sendNativeMessage = async (host, message) => {
        if (message.operation !== 'selectDirectory') return original(host, message);
        if (!cancelled) { cancelled = true; return { ok: true, cancelled }; }
        chrome.runtime.sendNativeMessage = original;
        return { ok: true, cwd: folder };
      };
    }, runDir);
    await directory.click();
    await sidebar.locator('#chooseDirectory:enabled').waitFor();
    assert.equal(await directory.getAttribute('title'), initial);
    await directory.click();
    await sidebar.locator('#sheet').waitFor({ state: 'hidden' });
    await sidebar.locator('#agentButton').click();
    assert.equal(await directory.getAttribute('title'), runDir);
    await sidebar.getByRole('button', { name: '恢复默认目录' }).click();
    await sidebar.locator('#sheet').waitFor({ state: 'hidden' });
    assert.ok((await sidebar.locator('#agentButton').getAttribute('title')).includes(initial));
    // Fail only the first connection, leaving the actual retry and ACP echo intact.
    await sidebar.evaluate(() => {
      const original = WebSocket.prototype.send;
      WebSocket.prototype.send = function (data) {
        const { method, id } = JSON.parse(data);
        if (method !== 'new') return original.call(this, data);
        WebSocket.prototype.send = original;
        window.failConnection = () => this.dispatchEvent(new MessageEvent('message', {
          data: JSON.stringify({ id, error: '模拟连接失败' }),
        }));
      };
    });
    await send('configured');
    await sidebar.locator('#outgoing .tx-user-text').filter({ hasText: 'configured' }).waitFor();
    await sidebar.locator('#progress').filter({ hasText: '正在连接 Fixture' }).waitFor();
    assert.equal(await sidebar.locator('#input').inputValue(), '');
    await sidebar.locator('#input').fill('保留这条草稿');
    await sidebar.screenshot({ path: path.join(runDir, 'connecting.png') });
    await sidebar.evaluate(() => window.failConnection());
    await sidebar.locator('.tx-failed').filter({ hasText: '模拟连接失败' }).waitFor();
    await sidebar.getByRole('button', { name: '重试', exact: true }).click();
    await sidebar.getByText(/configured \(1 blocks\)/).waitFor();
    assert.equal(await sidebar.locator('.tx-user-text').count(), 1);
    assert.equal(await sidebar.locator('#input').inputValue(), '保留这条草稿');
    await sidebar.locator('#progress').waitFor({ state: 'hidden' });
    if (await worker.evaluate(async () => (await chrome.storage.local.get('emaoDefaults')).emaoDefaults?.fixture?.model)) {
      assert.equal(await sidebar.locator('#configButton .label').textContent(), 'alternate');
    }
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error('Sidebar diagnostics', errors, (await sidebar.locator('body').innerText()).slice(0, 500));
    throw e;
  } finally { peer.close(); await sidebar.close(); }
}
