import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ROOT } from '../lib/paths.mjs';
import { MAX_BATCH_STEPS, runBatch } from '../lib/batch.mjs';

const base = (steps, extra = {}) => ({
  action: 'batch', sessionId: 'session-1', clientName: 'fixture-client', taskId: 'task-1', steps, ...extra,
});

test('batch inherits page, revision and identity while intermediate receipts stay compact', async () => {
  const calls = [];
  const execute = async step => {
    calls.push(step);
    if (step.action === 'fill') {
      return { pageId: 'page-1', revision: 8, writeVerification: { matched: true }, observation: { pageId: 'page-1', revision: 8, title: '表单' } };
    }
    if (step.action === 'click') {
      return { pageId: 'page-1', revision: 9, clicked: true, observation: { pageId: 'page-1', revision: 9, title: '完成' } };
    }
    throw Error(`unexpected ${step.action}`);
  };

  const result = await runBatch(base([
    { action: 'fill', ref: 'e1', text: '关键词' },
    { action: 'click', ref: 'e2' },
  ], { pageId: 'page-1', revision: 7 }), execute);

  assert.deepEqual(calls.map(step => step.action), ['fill', 'click']);
  assert.equal(calls[0].pageId, 'page-1');
  assert.equal(calls[0].revision, 7);
  assert.equal(calls[1].pageId, 'page-1');
  assert.equal(calls[1].revision, 8, 'the revision returned by the previous step is inherited');
  for (const call of calls) {
    assert.equal(call.sessionId, 'session-1');
    assert.equal(call.clientName, 'fixture-client');
    assert.equal(call.taskId, 'task-1');
    assert.equal(call.browserId, undefined);
  }

  assert.equal(result.status, 'completed');
  assert.equal(result.pageId, 'page-1');
  assert.equal(result.revision, 9);
  assert.equal(result.total, 2);
  assert.deepEqual(result.completed, [
    { index: 0, action: 'fill', ok: true, pageId: 'page-1', revision: 8, observed: true },
    { index: 1, action: 'click', ok: true, pageId: 'page-1', revision: 9, clicked: true, observed: true },
  ]);
  assert.equal(result.completed[0].writeVerification, undefined, 'intermediate receipts omit bulky result fields');
  assert.equal(result.result.clicked, true);
  assert.deepEqual(result.observation, { pageId: 'page-1', revision: 9, title: '完成' });
  assert.match(result.next, /task_end/);
});

test('an explicit pageId switches the working page and keeps per-page revisions', async () => {
  const calls = [];
  const execute = async step => {
    calls.push(step);
    if (step.action === 'snapshot') return { pageId: 'page-2', revision: 4, title: '页面 B', controls: [] };
    if (step.action === 'click') return { pageId: 'page-2', revision: 5, clicked: true, observation: { pageId: 'page-2', revision: 5 } };
    throw Error(`unexpected ${step.action}`);
  };

  const result = await runBatch(base([
    { action: 'snapshot', pageId: 'page-2', revision: 3 },
    { action: 'click', ref: 'e1' },
  ], { pageId: 'page-1', revision: 7 }), execute);

  assert.equal(calls[0].pageId, 'page-2');
  assert.equal(calls[0].revision, 3);
  assert.equal(calls[1].pageId, 'page-2');
  assert.equal(calls[1].revision, 4, 'the new working page uses its own observed revision');
  assert.equal(result.pageId, 'page-2');
  assert.equal(result.revision, 5);
});

test('a new page becomes the working page, waits for readiness and never leaks the old revision', async () => {
  const calls = [];
  const execute = async step => {
    calls.push(step);
    if (step.action === 'new_page') return { pageId: 'page-2', url: 'https://example.org/new' };
    if (step.action === 'wait') return { pageId: 'page-2', waited: true, revision: 0 };
    if (step.action === 'fill') return { pageId: 'page-2', revision: 1, writeVerification: { matched: true } };
    throw Error(`unexpected ${step.action}`);
  };

  const result = await runBatch(base([
    { action: 'new_page', url: 'https://example.org/new' },
    { action: 'fill', ref: 'e1', text: 'hello' },
  ], { pageId: 'page-1', revision: 4 }), execute);

  assert.deepEqual(calls.map(step => step.action), ['new_page', 'wait', 'fill']);
  assert.equal(calls[0].pageId, undefined);
  assert.equal(calls[0].revision, undefined);
  assert.equal(calls[1].pageId, 'page-2');
  assert.equal(calls[1].revision, undefined);
  assert.equal(calls[1].sessionId, 'session-1');
  assert.equal(calls[1].clientName, 'fixture-client');
  assert.equal(calls[1].taskId, 'task-1');
  assert.equal(calls[2].pageId, 'page-2');
  assert.equal(calls[2].revision, 0, 'the revision returned by the readiness wait is inherited');
  assert.equal(result.completed[0].settled, true);
  assert.equal(result.completed.length, 2, 'the readiness wait is not counted as a requested step');
  assert.equal(result.pageId, 'page-2');
  assert.equal(result.revision, 1);
});

test('batch open reuses the working page by default, while newTab:true and new_page create pages', async () => {
  const calls = [];
  const execute = async step => {
    calls.push(step);
    if (step.action === 'open' && step.newTab === false) {
      return { pageId: 'page-1', navigated: true, revision: 2, observation: { pageId: 'page-1', revision: 2 } };
    }
    if (step.action === 'open' && step.newTab === true) return { pageId: 'page-2', url: 'https://example.org/two' };
    if (step.action === 'new_page') return { pageId: 'page-3', url: 'https://example.org/three' };
    if (step.action === 'wait') return { pageId: step.pageId, waited: true };
    throw Error(`unexpected ${step.action}`);
  };

  const result = await runBatch(base([
    { action: 'open', url: 'https://example.org/one' },
    { action: 'wait', timeout: 1 },
    { action: 'open', url: 'https://example.org/two', newTab: true },
    { action: 'wait', timeout: 1 },
    { action: 'new_page', url: 'https://example.org/three' },
    { action: 'wait', timeout: 1 },
  ], { pageId: 'page-1', revision: 1 }), execute);

  assert.equal(calls[0].newTab, false);
  assert.equal(calls[0].pageId, 'page-1');
  assert.equal(calls[1].pageId, 'page-1');
  assert.equal(calls[2].newTab, true);
  assert.equal(calls[2].pageId, undefined, 'a new-tab open must not inherit the working page');
  assert.equal(calls[3].pageId, 'page-2');
  assert.equal(calls[4].pageId, undefined);
  assert.equal(calls[5].pageId, 'page-3');
  assert.equal(result.pageId, 'page-3');
  assert.deepEqual(calls.map(step => step.action), ['open', 'wait', 'open', 'wait', 'new_page', 'wait']);
});

test('a failing step stops the batch and preserves the last valid observation', async () => {
  const calls = [];
  const execute = async step => {
    calls.push(step);
    if (step.action === 'click') return { pageId: 'page-1', revision: 2, clicked: true, observation: { pageId: 'page-1', revision: 2, title: '搜索页' } };
    if (step.action === 'fill') {
      const error = Error('STALE_REF：元素引用已失效，请重新 snapshot。');
      error.code = 'STALE_REF';
      throw error;
    }
    throw Error(`must not execute ${step.action}`);
  };

  const result = await runBatch(base([
    { action: 'click', ref: 'e1' },
    { action: 'fill', ref: 'stale', text: 'x' },
    { action: 'click', ref: 'e3' },
  ], { pageId: 'page-1', revision: 1 }), execute);

  assert.equal(result.status, 'stopped');
  assert.equal(result.stopped.index, 1);
  assert.equal(result.stopped.action, 'fill');
  assert.equal(result.stopped.reason, 'step_failed');
  assert.equal(result.stopped.code, 'STALE_REF');
  assert.match(result.stopped.error, /STALE_REF/);
  assert.equal(result.stopped.step.sessionId, 'session-1');
  assert.equal(result.stopped.step.revision, 2);
  assert.equal(result.completed.length, 1);
  assert.deepEqual(result.completed[0], { index: 0, action: 'click', ok: true, pageId: 'page-1', revision: 2, clicked: true, observed: true });
  assert.deepEqual(result.observation, { pageId: 'page-1', revision: 2, title: '搜索页' });
  assert.deepEqual(calls.map(step => step.action), ['click', 'fill'], 'later steps are never dispatched');
  assert.match(result.next, /禁止重放/);
});

test('a step result that reports a soft failure stops the batch before later steps', async () => {
  const cases = [
    { step: { action: 'fill', ref: 'e1', text: 'x' }, result: { pageId: 'page-1', revision: 1, writeVerification: { matched: false } } },
    { step: { action: 'open', url: 'https://example.org/' }, result: { pageId: 'page-1', navigationError: '页面跳转超时' } },
    { step: { action: 'new_page', url: 'https://example.org/' }, result: { pageId: 'page-2', loaded: false } },
    { step: { action: 'wait', timeout: 1 }, result: { pageId: 'page-1', timeout: true } },
    { step: { action: 'click', ref: 'e1' }, result: { pageId: 'page-1', ok: false, error: 'NO_EFFECT' } },
  ];

  for (const { step, result } of cases) {
    const calls = [];
    const execute = async current => {
      calls.push(current);
      if (calls.length === 1) return result;
      throw Error(`must not execute ${current.action}`);
    };
    const reply = await runBatch(base([step, { action: 'snapshot' }], { pageId: 'page-1', revision: 1 }), execute);
    assert.equal(reply.status, 'stopped', step.action);
    assert.equal(reply.stopped.index, 0, step.action);
    assert.equal(reply.stopped.action, step.action);
    assert.equal(reply.stopped.reason, 'step_failed');
    assert.equal(calls.length, 1, `${step.action} must stop before the following step`);
  }
});

test('a confirmation stops the batch and keeps the original confirmation payload without replay', async () => {
  const confirmation = {
    confirmationRequired: true,
    confirmId: 'c_0123456789abcdef',
    expiresInSeconds: 60,
    targetName: '立即生成',
    pageUrl: 'https://example.org/app',
    costSummary: '2 积分',
    message: '请先征得用户明确同意。',
  };
  const calls = [];
  const execute = async step => {
    calls.push(step);
    if (step.action === 'click' && step.ref === 'e1') return { pageId: 'page-1', revision: 1, clicked: true };
    if (step.action === 'click' && step.ref === 'e2') return confirmation;
    throw Error(`must not execute ${step.action}`);
  };

  const result = await runBatch(base([
    { action: 'click', ref: 'e1' },
    { action: 'click', ref: 'e2', spend: true, costSummary: '2 积分' },
    { action: 'click', ref: 'e3' },
  ], { pageId: 'page-1', revision: 1 }), execute);

  assert.equal(result.status, 'confirmation_required');
  assert.equal(result.stopped.index, 1);
  assert.equal(result.stopped.reason, 'confirmation_required');
  assert.equal(result.confirmation, confirmation, 'the original confirmation object is preserved');
  assert.equal(result.pending.index, 1);
  assert.equal(result.pending.step.sessionId, 'session-1');
  assert.equal(result.pending.step.revision, 1);
  assert.equal(result.pending.confirmation, confirmation);
  assert.equal(result.completed.length, 1);
  assert.deepEqual(calls.map(step => step.action), ['click', 'click'], 'the confirming action and later steps are not replayed or continued');
  assert.match(result.next, /confirmId/);
});

test('cancellation stops immediately and reports the completed prefix without replay', async () => {
  const calls = [];
  let secondStarted;
  const reachedSecond = new Promise(resolve => { secondStarted = resolve; });
  const execute = async (step, signal) => {
    calls.push(step);
    if (step.action === 'click' && step.ref === 'e1') return { pageId: 'page-1', revision: 1, clicked: true };
    if (step.action === 'fill') {
      await new Promise((resolve, reject) => {
        if (signal.aborted) return reject(signal.reason ?? Error('aborted'));
        signal.addEventListener('abort', () => reject(signal.reason ?? Error('aborted')), { once: true });
        secondStarted();
      });
    }
    throw Error(`must not execute ${step.action}`);
  };

  const controller = new AbortController();
  const running = runBatch(base([
    { action: 'click', ref: 'e1' },
    { action: 'fill', ref: 'e2', text: 'slow' },
    { action: 'click', ref: 'e3' },
  ], { pageId: 'page-1', revision: 1 }), execute, controller.signal);
  await reachedSecond;
  controller.abort();

  await assert.rejects(running, error => {
    assert.equal(error.name, 'AbortError');
    assert.equal(error.code, 'BATCH_CANCELLED');
    assert.equal(error.completed.length, 1);
    assert.equal(error.partial.status, 'cancelled');
    return true;
  });
  assert.deepEqual(calls.map(step => step.action), ['click', 'fill'], 'steps after the cancelled step are never dispatched');

  const preAborted = new AbortController();
  preAborted.abort();
  let executed = 0;
  await assert.rejects(runBatch(base([{ action: 'click', ref: 'e1' }]), async () => { executed += 1; }, preAborted.signal), { code: 'BATCH_CANCELLED' });
  assert.equal(executed, 0);
});

test('invalid actions, overrides and invalid step counts are rejected before anything executes', async () => {
  let executed = 0;
  const execute = async () => { executed += 1; return {}; };
  const invalid = async (args, pattern) => {
    await assert.rejects(runBatch(args, execute), error => {
      assert.equal(error.code, 'INVALID_BATCH');
      if (pattern) assert.match(error.message, pattern);
      return true;
    });
  };

  await invalid(base([]), /1 至 20/);
  await invalid(base(Array.from({ length: MAX_BATCH_STEPS + 1 }, () => ({ action: 'wait', timeout: 1 }))), /1 至 20/);
  await invalid(base([{ action: 'batch', steps: [{ action: 'wait' }] }]), /嵌套 batch/);
  await invalid(base([{ action: 'bind', browserId: 'browser-1' }]), /管理动作 bind/);
  await invalid(base([{ action: 'task_end' }]), /管理动作 task_end/);
  await invalid(base([{ action: 'open_browser' }]), /管理动作 open_browser/);
  await invalid(base([{ action: 'not_an_action' }]), /action 无效/);
  await invalid(base([{ action: 'click', browserId: 'browser-1' }]), /不得覆盖 browserId/);
  await invalid(base([{ action: 'click', sessionId: 'other-session' }]), /不得覆盖 sessionId/);
  await invalid(base([{ action: 'click', clientName: 'other-client' }]), /不得覆盖 clientName/);
  await invalid(base([{ action: 'click', taskId: 'other-task' }]), /不得覆盖 taskId/);
  await invalid(base([{ action: 'click', steps: [] }]), /包含 steps/);
  await invalid(base([{ action: 'click', newTab: 'yes' }]), /newTab/);
  await invalid(base([{ action: 'click' }], { browserId: 'browser-1' }), /不接受 browserId/);
  await invalid(base([{ action: 'click' }], { action: 'click' }), /action:"batch"/);
  await invalid({ action: 'batch', steps: [{ action: 'click' }] }, /sessionId/);
  await assert.rejects(runBatch(base([{ action: 'click' }])), { code: 'INVALID_BATCH' });
  assert.equal(executed, 0, 'validation runs for the whole batch before the first step');
});

async function fakeBridge(t) {
  const stateDir = await mkdtemp(path.join(os.tmpdir(), 'emao-batch-bridge-'));
  const token = randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', '');
  const requests = [];
  const server = http.createServer(async (req, res) => {
    if (req.headers.authorization !== `Bearer ${token}`) {
      res.writeHead(403); res.end(); return;
    }
    if (req.url === '/health' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ service: 'emao-browser', protocolVersion: 1, pid: process.pid, clients: 0, pendingRequests: 0 }));
      return;
    }
    if (req.url !== '/api/browser' || req.method !== 'POST') {
      res.writeHead(404); res.end(); return;
    }
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    requests.push(body);
    let result;
    if (body.action === 'browsers') result = { browsers: [{ id: 'browser-a' }, { id: 'browser-b' }] };
    else if (body.action === 'bind') result = { id: body.browserId, adapter: 'chromium', name: body.browserId };
    else if (body.action === 'list_pages' || body.action === 'tabs') {
      result = { pages: [{ id: `page-${body.browserId || 'none'}`, url: 'https://example.org/' }], browserId: body.browserId };
    } else result = { action: body.action };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, result }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  await writeFile(path.join(stateDir, 'endpoint.json'), JSON.stringify({ port: server.address().port, token, pid: process.pid, protocolVersion: 1 }));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(stateDir, { recursive: true, force: true });
  });
  return { stateDir, requests };
}

async function connectFakeMcp(t, { stateDir, defaultBrowser = '', envSession } = {}) {
  const client = new Client({ name: 'batch-test-client', version: '1.0.0' });
  const env = { EMAO_BROWSER_STATE_DIR: stateDir, EMAO_BROWSER_DEFAULT_BROWSER: defaultBrowser };
  if (envSession !== undefined) env.EMAO_AGENT_SESSION_ID = envSession;
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(ROOT, 'bin', 'mcp-server.mjs')],
    env,
    stderr: 'pipe',
  });
  let stderr = '';
  transport.stderr.on('data', chunk => { stderr += chunk; });
  await client.connect(transport);
  t.after(async () => { await client.close(); });
  return {
    client,
    stderr: () => stderr,
    call: (args, sessionId) => client.callTool({
      name: 'emao_browser',
      arguments: args,
      ...(sessionId ? { _meta: { 'ai.opencode/sessionID': sessionId } } : {}),
    }),
  };
}

function parse(reply) {
  assert.ok(!reply.isError, reply.content?.[0]?.text);
  return JSON.parse(reply.content[0].text);
}

test('MCP schema exposes batch and task actions and pre-validates steps', { timeout: 15000 }, async t => {
  const bridge = await fakeBridge(t);
  const mcp = await connectFakeMcp(t, { stateDir: bridge.stateDir });
  const { tools } = await mcp.client.listTools();
  const properties = tools[0].inputSchema.properties;

  for (const action of ['batch', 'task_end', 'task_keep', 'task_pause', 'task_cleanup']) assert.ok(properties.action.enum.includes(action), action);
  assert.equal(properties.steps.minItems, 1);
  assert.equal(properties.steps.maxItems, MAX_BATCH_STEPS);
  assert.ok(properties.steps.items.properties.action.enum.includes('new_page'));
  assert.ok(!properties.steps.items.properties.action.enum.includes('batch'));
  assert.ok(!properties.steps.items.properties.action.enum.includes('bind'));
  for (const key of ['browserId', 'sessionId', 'clientName', 'taskId', 'steps']) assert.equal(properties.steps.items.properties[key], undefined, key);
  assert.equal(properties.taskId.type, 'string');
  assert.equal(properties.keepPageIds.type, 'array');
  assert.equal(properties.paused.type, 'boolean');

  const tooMany = await mcp.call({ action: 'batch', steps: Array.from({ length: MAX_BATCH_STEPS + 1 }, () => ({ action: 'wait', timeout: 1 })) });
  assert.equal(tooMany.isError, true);
  assert.match(tooMany.content[0].text, /20/);
  const nested = await mcp.call({ action: 'batch', steps: [{ action: 'batch', steps: [] }] });
  assert.equal(nested.isError, true);
  const override = await mcp.call({ action: 'batch', steps: [{ action: 'click', browserId: 'browser-a' }] });
  assert.equal(override.isError, true);
  const missing = await mcp.call({ action: 'batch' });
  assert.equal(missing.isError, true);
  assert.match(missing.content[0].text, /batch 需要 steps/);
  assert.equal(bridge.requests.length, 0, 'schema and handler validation run before the HTTP bridge');
  assert.equal(mcp.stderr(), '');
});

test('MCP resolves session IDs by environment, callback meta and process UUID, with independent bindings', { timeout: 20000 }, async t => {
  const bridge = await fakeBridge(t);
  const first = await connectFakeMcp(t, { stateDir: bridge.stateDir });

  assert.equal(parse(await first.call({ action: 'browsers' }, 'ses-a')).browsers.length, 2);
  assert.equal(bridge.requests.at(-1).sessionId, 'ses-a');

  assert.equal(parse(await first.call({ action: 'bind', browserId: 'browser-a' }, 'ses-a')).id, 'browser-a');
  assert.equal(parse(await first.call({ action: 'bind', browserId: 'browser-b' }, 'ses-b')).id, 'browser-b');
  assert.equal(parse(await first.call({ action: 'list_pages' }, 'ses-a')).pages[0].id, 'page-browser-a');
  assert.equal(bridge.requests.at(-1).browserId, 'browser-a');
  assert.equal(parse(await first.call({ action: 'list_pages' }, 'ses-b')).pages[0].id, 'page-browser-b');
  assert.equal(bridge.requests.at(-1).browserId, 'browser-b');

  assert.deepEqual(parse(await first.call({ action: 'unbind' }, 'ses-a')), { bound: null });
  const before = bridge.requests.length;
  await first.call({ action: 'list_pages' }, 'ses-a');
  assert.equal(bridge.requests.length, before + 1, 'unbind is handled inside the MCP session');
  assert.equal(bridge.requests.at(-1).sessionId, 'ses-a');
  assert.equal(bridge.requests.at(-1).browserId, undefined);
  assert.equal(parse(await first.call({ action: 'list_pages' }, 'ses-b')).pages[0].id, 'page-browser-b', 'unbinding one session leaves the other binding intact');

  await first.call({ action: 'list_pages' });
  assert.match(bridge.requests.at(-1).sessionId, /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/);
  assert.notEqual(bridge.requests.at(-1).sessionId, 'ses-a');
  assert.notEqual(bridge.requests.at(-1).sessionId, 'ses-b');

  const env = await connectFakeMcp(t, { stateDir: bridge.stateDir, defaultBrowser: 'browser-a', envSession: 'env-session' });
  await env.call({ action: 'list_pages' }, 'ignored-meta-session');
  assert.equal(bridge.requests.at(-1).sessionId, 'env-session', 'EMAO_AGENT_SESSION_ID takes priority over callback metadata');
  assert.equal(bridge.requests.at(-1).browserId, 'browser-a', 'EMAO_BROWSER_DEFAULT_BROWSER remains the per-session default');
  assert.equal(env.stderr(), '');
});
