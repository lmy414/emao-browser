import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { createBroker } from '../lib/broker.mjs';
import { connectMcp } from './mcp-client.mjs';

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aGfQAAAAASUVORK5CYII=';

async function fixture(t, options) {
  const stateDir = await mkdtemp(path.join(os.tmpdir(), 'emao-mcp-'));
  const broker = await createBroker({ stateDir });
  const clients = [];
  t.after(async () => {
    await Promise.all(clients.map(client => client.close()));
    await broker.close();
    await rm(stateDir, { recursive: true, force: true });
  });

  async function startClient(clientOptions) {
    const mcp = await connectMcp(stateDir, clientOptions);
    clients.push(mcp.client);
    mcp.client.onerror = error => assert.fail(error.message);
    return mcp;
  }

  async function addBrowser() {
    const id = `chromium:${randomUUID()}`;
    const ws = new WebSocket(`ws://127.0.0.1:${broker.port}/ws/browser?token=${broker.token}`);
    await once(ws, 'open');
    const ready = once(ws, 'message');
    const targets = new Map([['#generate', { name: '立即生成', ref: 'document-e1' }], ['#other', { name: '提交', ref: 'document-e2' }]]);
    const pageId = 'page-1';
    const pageUrl = 'https://example.org/fixture';
    const requests = [];
    let waiting;
    let cancelled;
    const waitStarted = new Promise(resolve => { waiting = resolve; });
    const waitCancelled = new Promise(resolve => { cancelled = resolve; });
    ws.on('message', raw => {
      const { type, id: requestId, args } = JSON.parse(raw);
      if (type === 'cancel') cancelled(requestId);
      if (type !== 'request') return;
      requests.push(args);
      if (args.action === 'wait') { waiting(requestId); return; }
      let result;
      if (args.action === 'list_pages') result = { pages: [{ id: pageId, url: pageUrl }] };
      if (args.action === 'new_page') result = { pageId, url: args.url };
      if (args.action === 'inspect_target') result = { ...targets.get(args.selector), url: pageUrl, frameId: 0 };
      if (args.action === 'click') result = { clicked: true };
      if (args.action === 'screenshot') result = { data: png, mimeType: 'image/png', width: 1, height: 1 };
      ws.send(JSON.stringify({ type: 'result', id: requestId, ok: true, result }));
    });
    ws.send(JSON.stringify({ type: 'hello', browserId: id, name: id, state: { pages: [{ id: pageId, url: pageUrl }] } }));
    assert.equal(JSON.parse((await ready)[0]).type, 'ready');
    return { id, requests, targets, pageId, pageUrl, waitStarted, waitCancelled };
  }

  return { ...await startClient(options), startClient, addBrowser };
}

function result(reply) {
  assert.ok(!reply.isError, reply.content[0]?.text);
  const value = JSON.parse(reply.content[0].text);
  assert.deepEqual(reply.structuredContent, value);
  return value;
}

function error(reply, pattern) {
  assert.equal(reply.isError, true);
  assert.match(reply.content[0].text, pattern);
}

test('two conversations on one MCP connection keep separate targets and approvals', { timeout: 15000 }, async t => {
  const { client, addBrowser } = await fixture(t);
  const a = await addBrowser(), b = await addBrowser();
  const send = (session, args) => client.callTool({ name: 'emao_browser', arguments: args, _meta: { 'ai.opencode/sessionID': session } });
  result(await send('chat-a', { action: 'bind', browserId: a.id }));
  result(await send('chat-b', { action: 'bind', browserId: b.id }));
  const click = { action: 'click', pageId: a.pageId, selector: '#generate', taskId: 'invoice' };
  const batch = result(await send('chat-a', { action: 'batch', taskId: click.taskId, pageId: click.pageId,
    steps: [{ action: 'click', selector: click.selector }, { action: 'list_pages' }] }));
  assert.equal(batch.status, 'confirmation_required');
  assert.equal(a.requests.length, 1);
  assert.equal(a.requests[0].sessionId, 'chat-a');
  const confirmId = batch.confirmation.confirmId;
  error(await send('chat-a', { ...click, taskId: 'other', confirmId }), /INVALID_CONFIRM_ID/);
  error(await send('chat-b', { ...click, browserId: a.id, confirmId }), /INVALID_CONFIRM_ID/);
  assert.ok(result(await send('chat-a', { ...click, confirmId })).clicked);
  result(await send('chat-a', { action: 'unbind' }));
  result(await send('chat-b', { action: 'list_pages' }));
  assert.equal(b.requests[0].sessionId, 'chat-b');
  assert.equal(a.requests.filter(r => r.action === 'click').length, 1);
});

test('SDK discovery, browser binding and metadata use an independent session per process', { timeout: 15000 }, async t => {
  const { client, call, stderr, addBrowser, startClient } = await fixture(t, { name: 'fixture-one' });
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name), ['emao_browser']);
  assert.ok(tools[0].inputSchema.properties.action.enum.includes('download_url'));
  assert.equal(tools[0].inputSchema.properties.confirmId.type, 'string');
  for (const option of ['front', 'autoGroup', 'overlay', 'showOverlay']) assert.equal(tools[0].inputSchema.properties[option].type, 'boolean');
  error(await call({ action: 'unknown' }), /action/);
  const a = await addBrowser();
  const b = await addBrowser();
  assert.deepEqual(result(await call({ action: 'browsers' })).browsers.map(browser => browser.id), [a.id, b.id]);
  error(await call({ action: 'list_pages' }), /多个浏览器/);
  assert.equal(result(await call({ action: 'bind', browserId: a.id })).id, a.id);
  assert.equal(result(await call({ action: 'list_pages' })).browserId, a.id);
  assert.equal(result(await call({ action: 'list_pages', browserId: b.id })).browserId, b.id);
  assert.equal(a.requests[0].clientName, 'fixture-one');
  assert.match(a.requests[0].sessionId, /^[\da-f-]{36}$/);
  assert.equal(a.requests[0].sessionId, b.requests[0].sessionId);

  const second = await startClient({ cli: true, name: 'fixture-two', defaultBrowser: b.id });
  assert.equal(result(await second.call({ action: 'list_pages' })).browserId, b.id);
  assert.equal(b.requests[1].clientName, 'fixture-two');
  assert.notEqual(b.requests[1].sessionId, a.requests[0].sessionId);
  const newPage = { action: 'new_page', front: true, autoGroup: false, overlay: false, url: a.pageUrl };
  assert.equal(result(await call(newPage)).pageId, a.pageId);
  for (const [key,value] of Object.entries(newPage)) assert.equal(a.requests.at(-1)[key], value);
  assert.deepEqual(result(await call({ action: 'unbind' })), { bound: null });
  error(await call({ action: 'list_pages' }), /多个浏览器/);
  assert.equal(result(await second.call({ action: 'list_pages' })).browserId, b.id);
  assert.equal(stderr(), '');
});

test('spend click confirms the same session, browser, page, locator and element once', { timeout: 15000 }, async t => {
  const { call, addBrowser, startClient } = await fixture(t);
  const a = await addBrowser();
  const b = await addBrowser();
  const click = { action: 'click', browserId: a.id, pageId: a.pageId, selector: '#generate', revision: 2, costSummary: '2 积分' };
  const pending = result(await call(click));
  assert.equal(pending.confirmationRequired, true);
  assert.match(pending.confirmId, /^c_[\da-f]+$/);
  assert.equal(pending.expiresInSeconds, 60);
  assert.equal(pending.targetName, '立即生成');
  assert.equal(pending.pageUrl, a.pageUrl);
  assert.equal(pending.costSummary, click.costSummary);
  assert.match(pending.message, /同意/);
  assert.deepEqual(a.requests.map(request => request.action), ['inspect_target']);
  error(await call({ ...click, confirmId: 'invalid' }), /INVALID_CONFIRM_ID/);
  for (const mismatch of [{ browserId: b.id }, { pageId: 'other-page' }, { selector: '#other' }]) {
    error(await call({ ...click, ...mismatch, confirmId: pending.confirmId }), /INVALID_CONFIRM_ID/);
  }
  const confirmed = { ...click, confirmId: pending.confirmId };
  const otherSession = await startClient();
  error(await otherSession.call(confirmed), /INVALID_CONFIRM_ID/);
  const responses = await Promise.all([call(confirmed), call(confirmed)]);
  assert.equal(result(responses.find(response => !response.isError)).clicked, true);
  error(responses.find(response => response.isError), /INVALID_CONFIRM_ID/);
  assert.deepEqual(a.requests.map(request => request.action), ['inspect_target', 'inspect_target', 'click']);
  assert.equal(a.requests.at(-1).ref, 'document-e1');
  assert.equal(a.requests.at(-1).revision, click.revision);
  assert.equal(a.requests.at(-1).confirmId, undefined);
  assert.equal(b.requests.length, 0);

  const replacement = result(await call(click));
  a.targets.set('#generate', { name: '立即生成', ref: 'replacement-e1' });
  error(await call({ ...click, confirmId: replacement.confirmId }), /INVALID_CONFIRM_ID/);
  assert.equal(a.requests.filter(request => request.action === 'click').length, 1);
});

test('MCP screenshot includes JSON file metadata and the original bytes as image content', { timeout: 15000 }, async t => {
  const { call, addBrowser } = await fixture(t, { stateDirArg: true });
  const { pageId, requests } = await addBrowser();
  const reply = await call({ action: 'screenshot', pageId, showOverlay: true });
  assert.equal(requests.at(-1).showOverlay, true);
  const metadata = result(reply);
  assert.equal(metadata.width, 1);
  assert.deepEqual(reply.content[1], { type: 'image', mimeType: 'image/png', data: png });
  assert.deepEqual(await readFile(metadata.file), Buffer.from(png, 'base64'));
});

test('MCP cancellation reaches the browser and releases its request queue', { timeout: 15000 }, async t => {
  const { call, addBrowser } = await fixture(t);
  const { pageId, waitStarted, waitCancelled } = await addBrowser();
  const controller = new AbortController();
  const rejection = assert.rejects(call({ action: 'wait', pageId }, { signal: controller.signal }));
  const requestId = await waitStarted;
  controller.abort();
  await rejection;
  assert.equal(await waitCancelled, requestId);
  assert.equal(result(await call({ action: 'list_pages' })).pages[0].id, pageId);
});
