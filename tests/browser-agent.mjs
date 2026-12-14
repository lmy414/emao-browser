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
  await fs.writeFile(path.join(stateDir, 'agents.json'), JSON.stringify({ agents: [{ id: agentId, name: 'Fixture', cwd: stateDir,
    command: process.execPath, args: [path.join(ROOT, 'tests/fixtures/session-agent.mjs')] }] }));
  const errors = [];
  const sidebar = await context.newPage();
  const peer = agentChannel(async () => endpoint);
  sidebar.on('pageerror', error => errors.push(error.message));
  sidebar.setDefaultTimeout(8000);
  try {
    await sidebar.setViewportSize({ width: 320, height: 640 });
    await sidebar.addInitScript(() => localStorage.setItem('emaoSidebarAgent', 'fixture'));
    await page.evaluate(() => document.title = 'Article A');
    await second.evaluate(() => document.title = 'Article B');
    await page.bringToFront();
    await sidebar.goto(`chrome-extension://${worker.url().split('/')[2]}/sidebar.html`);
    const ready = () => sidebar.locator('html[data-ready]').waitFor();
    await ready();
    assert.equal(await sidebar.locator('#banner').textContent(), '');
    assert.equal(await sidebar.locator('#shared .chip-text').textContent(), 'Article A');
    assert.equal(await sidebar.locator('#agentButton .label').textContent(), 'Fixture');
    for (const mode of ['light', 'dark']) {
      await sidebar.emulateMedia({ colorScheme: mode });
      await sidebar.screenshot({ path: path.join(runDir, `sidebar-${mode}.png`) });
      assert.ok(await sidebar.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        document.getElementById('send').getBoundingClientRect().right <= innerWidth));
    }
    await second.bringToFront();
    const send = async text => {
      await sidebar.locator('#input').fill(text);
      await sidebar.locator('#input').press('Enter');
    };
    await send('one');
    await sidebar.getByText('reply 1: one (2 blocks)', { exact: true }).waitFor();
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
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error('Sidebar diagnostics', errors, (await sidebar.locator('body').innerText()).slice(0, 500));
    throw e;
  } finally { peer.close(); await sidebar.close(); }
}
