import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectAgent, AcpAgentError } from '../lib/acp-agent.mjs';

const FIXTURE = fileURLToPath(new URL('./fixtures/acp-fake-agent.mjs', import.meta.url));
const until = async (fn, ms = 4000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { const value = await fn(); if (value) return value; await new Promise(r => setTimeout(r, 10)); }
  throw Error('condition did not settle');
};
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
const delay = ms => new Promise(r => setTimeout(r, ms));

async function workspace(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'acp-agent-'));
  if (t) t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  return { dir, logPath: path.join(dir, 'agent.log') };
}
async function entries(logPath) {
  return (await readFile(logPath, 'utf8')).split('\n').filter(Boolean).map(line => JSON.parse(line));
}
async function start(t, config = {}, overrides = {}) {
  const { dir, logPath } = await workspace();
  const stderr = [], exits = [], updates = [];
  const { env: extraEnv, ...rest } = overrides;
  const handle = await connectAgent({
    command: process.execPath, args: [FIXTURE], cwd: dir,
    env: { FAKE_AGENT_CONFIG: JSON.stringify(config), FAKE_AGENT_LOG: logPath, ...(extraEnv ?? {}) },
    onStderr: line => stderr.push(line),
    onExit: error => exits.push(error),
    onUpdate: params => updates.push(params),
    ...rest,
  });
  t.after(async () => {
    await handle.close();
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  return { agent: handle, dir, logPath, stderr, exits, updates, entries: () => entries(logPath) };
}
const rejected = (code) => error => error instanceof AcpAgentError && error.code === code;
const echoed = (updates, kind) => JSON.parse(updates.find(u => u.update.sessionUpdate === kind).update.content[0].content.text);

test('handshake reports agent capabilities and every call returns the native ACP result', async t => {
  const { agent, dir, entries: log } = await start(t);
  assert.deepEqual(agent.capabilities, { loadSession: true, sessionCapabilities: { list: {}, resume: {} } });
  assert.deepEqual(agent.info, { name: 'fake-agent', version: '1.0.0' });
  assert.deepEqual(agent.authMethods, [{ id: 'oauth', name: 'OAuth' }]);

  const session = await agent.newSession({ cwd: dir, mcpServers: [] });
  assert.deepEqual(session, {
    sessionId: 'sess-1',
    modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Default' }] },
    models: null,
  });
  assert.deepEqual(await agent.listSessions({ cwd: dir }), { sessions: [{ sessionId: 'sess-1', cwd: dir }], nextCursor: null });
  assert.deepEqual(await agent.listSessions({ cursor: 'page-2' }), { sessions: [{ sessionId: 'sess-1', cwd: dir }], nextCursor: 'next-page' });
  assert.deepEqual(await agent.loadSession({ sessionId: 'sess-1', cwd: dir, mcpServers: [] }), { modes: null });
  assert.deepEqual(await agent.resumeSession({ sessionId: 'sess-1', cwd: dir }), { modes: null });
  assert.deepEqual(await agent.setMode({ sessionId: 'sess-1', modeId: 'default' }), {});
  assert.deepEqual(await agent.setConfigOption({ sessionId: 'sess-1', configId: 'verbosity', value: 'high' }), {
    configOptions: [{ id: 'verbosity', name: 'Option', type: 'select', currentValue: 'high', options: [] }],
  });

  const sent = await log();
  const initialize = sent.find(e => e.method === 'initialize');
  assert.equal(initialize.params.protocolVersion, 1);
  assert.deepEqual(initialize.params.clientCapabilities, { fs: { readTextFile: false, writeTextFile: false }, terminal: false });
  assert.equal(initialize.params.clientInfo.name, 'emao-browser');
  assert.deepEqual(sent.find(e => e.method === 'session/new').params, { cwd: dir, mcpServers: [] });
  assert.deepEqual(sent.find(e => e.method === 'session/set_config_option').params, { sessionId: 'sess-1', configId: 'verbosity', value: 'high' });
});

test('boolean config options are sent with their ACP type', async t => {
  const { agent, entries: log } = await start(t);
  await agent.setConfigOption({ sessionId: 'sess-1', configId: 'flag', value: true });
  const sent = await log();
  assert.deepEqual(sent.find(e => e.method === 'session/set_config_option').params, { sessionId: 'sess-1', configId: 'flag', value: true, type: 'boolean' });
});

test('session updates arrive complete, raw and in arrival order', async t => {
  const seen = [];
  const { agent, dir } = await start(t, { unknownVariant: true }, {
    onUpdate: async params => { if (seen.length === 0) await delay(30); seen.push(params); },
  });
  const session = await agent.newSession({ cwd: dir });
  assert.deepEqual(await agent.prompt({ sessionId: session.sessionId, prompt: 'hi' }), { stopReason: 'end_turn' });
  await until(() => seen.length === 2);
  assert.deepEqual(seen[0], {
    sessionId: 'sess-1',
    update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'hello' }, vendorExtra: 'kept' },
  });
  assert.deepEqual(seen[1], { sessionId: 'sess-1', update: { sessionUpdate: 'future_variant', payload: { n: 1 } } });
});

test('a failing onUpdate never breaks the stream', async t => {
  const seen = [];
  const { agent, dir } = await start(t, { unknownVariant: true }, {
    onUpdate: params => { seen.push(params.update.sessionUpdate); throw Error('consumer failed'); },
  });
  const session = await agent.newSession({ cwd: dir });
  assert.deepEqual(await agent.prompt({ sessionId: session.sessionId, prompt: 'hi' }), { stopReason: 'end_turn' });
  await until(() => seen.length === 2);
  assert.deepEqual(seen, ['agent_message_chunk', 'future_variant']);
});

test('permission requests reach onPermission and the answer is returned unchanged', async t => {
  const asked = [];
  const { agent, dir, updates } = await start(t, { requestPermission: true }, {
    onPermission: async params => {
      asked.push(params);
      return { outcome: { outcome: 'selected', optionId: 'allow' }, _meta: { ticket: 'kept' } };
    },
  });
  const session = await agent.newSession({ cwd: dir });
  await agent.prompt({ sessionId: session.sessionId, prompt: 'hi' });
  await until(() => updates.some(u => u.update.sessionUpdate === 'tool_call_update'));
  assert.equal(asked.length, 1);
  assert.equal(asked[0].sessionId, 'sess-1');
  assert.equal(asked[0].toolCall.toolCallId, 'tool-1');
  assert.equal(asked[0].vendorExtra, 'kept');
  assert.deepEqual(asked[0].options.map(o => o.optionId), ['allow', 'reject']);
  assert.deepEqual(echoed(updates, 'tool_call_update').result, {
    outcome: { outcome: 'selected', optionId: 'allow' },
    _meta: { ticket: 'kept' },
  });
});

test('a rejected permission answer reaches the agent as the client sent it', async t => {
  const { agent, dir, updates } = await start(t, { requestPermission: true }, {
    onPermission: () => ({ outcome: { outcome: 'selected', optionId: 'reject' } }),
  });
  const session = await agent.newSession({ cwd: dir });
  await agent.prompt({ sessionId: session.sessionId, prompt: 'hi' });
  await until(() => updates.some(u => u.update.sessionUpdate === 'tool_call_update'));
  assert.deepEqual(echoed(updates, 'tool_call_update').result, { outcome: { outcome: 'selected', optionId: 'reject' } });
});

test('a missing, failing or malformed permission handler denies the request', async t => {
  for (const [label, onPermission] of [
    ['missing', undefined],
    ['throwing', () => { throw Error('no decision'); }],
    ['malformed', () => 'allow'],
  ]) {
    const { agent, dir, updates } = await start(t, { requestPermission: true }, { onPermission });
    const session = await agent.newSession({ cwd: dir });
    await agent.prompt({ sessionId: session.sessionId, prompt: 'hi' });
    await until(() => updates.some(u => u.update.sessionUpdate === 'tool_call_update'));
    assert.deepEqual(echoed(updates, 'tool_call_update').result, { outcome: { outcome: 'cancelled' } }, label);
    await agent.close();
  }
});

test('a permission request cancelled by the agent answers cancelled without waiting for the handler', async t => {
  let asked = 0;
  const { agent, dir, updates } = await start(t, { requestPermission: true, cancelPermission: true }, {
    onPermission: () => { asked++; return new Promise(() => {}); },
  });
  const session = await agent.newSession({ cwd: dir });
  await agent.prompt({ sessionId: session.sessionId, prompt: 'hi' });
  await until(() => updates.some(u => u.update.sessionUpdate === 'tool_call_update'));
  assert.equal(asked, 1);
  assert.deepEqual(echoed(updates, 'tool_call_update').result, { outcome: { outcome: 'cancelled' } });
});

test('file and terminal requests from the agent are refused', async t => {
  const { agent, dir, updates } = await start(t, { probeClientMethods: true });
  const session = await agent.newSession({ cwd: dir });
  await agent.prompt({ sessionId: session.sessionId, prompt: 'hi' });
  await until(() => updates.length === 2);
  const probe = JSON.parse(updates[1].update.content.text);
  assert.equal(probe.read.error.code, -32601);
  assert.equal(probe.terminal.error.code, -32601);
  assert.equal(probe.read.result, undefined);
  assert.equal(probe.terminal.result, undefined);
});

test('methods the agent does not advertise fail locally without a request', async t => {
  const { agent, dir, entries: log } = await start(t, { capabilities: {} });
  assert.deepEqual(agent.capabilities, {});
  await assert.rejects(agent.listSessions({ cwd: dir }), rejected('ACP_UNSUPPORTED'));
  await assert.rejects(agent.loadSession({ sessionId: 'sess-1', cwd: dir }), rejected('ACP_UNSUPPORTED'));
  await assert.rejects(agent.resumeSession({ sessionId: 'sess-1', cwd: dir }), rejected('ACP_UNSUPPORTED'));
  const sent = await log();
  assert.deepEqual(sent.filter(e => e.method?.startsWith('session/')).map(e => e.method), []);
});

test('invalid arguments are rejected before anything is sent', async t => {
  const { agent, dir, entries: log } = await start(t);
  await assert.rejects(agent.newSession({ cwd: 'relative/path' }), rejected('ACP_INVALID_ARGUMENT'));
  await assert.rejects(agent.newSession({ cwd: dir, mcpServers: 'nope' }), rejected('ACP_INVALID_ARGUMENT'));
  await assert.rejects(agent.prompt({ sessionId: 'sess-1' }), rejected('ACP_INVALID_ARGUMENT'));
  await assert.rejects(agent.prompt({ sessionId: '', prompt: 'hi' }), rejected('ACP_INVALID_ARGUMENT'));
  await assert.rejects(agent.setMode({ sessionId: 'sess-1', modeId: '' }), rejected('ACP_INVALID_ARGUMENT'));
  await assert.rejects(agent.setConfigOption({ sessionId: 'sess-1', configId: '', value: 'x' }), rejected('ACP_INVALID_ARGUMENT'));
  const sent = await log();
  assert.deepEqual(sent.filter(e => e.method?.startsWith('session/')).map(e => e.method), []);
});

test('cancelling a prompt turn returns the native cancelled stop reason', async t => {
  const { agent, dir, updates } = await start(t, { promptWaitForCancel: true });
  const session = await agent.newSession({ cwd: dir });
  const turn = agent.prompt({ sessionId: session.sessionId, prompt: 'hi' });
  await until(() => updates.length === 1);
  assert.equal(await agent.cancel({ sessionId: session.sessionId }), undefined);
  assert.deepEqual(await turn, { stopReason: 'cancelled' });
  await assert.rejects(agent.cancel({ sessionId: '' }), rejected('ACP_INVALID_ARGUMENT'));
});

test('close stops the agent process and never reports an exit', async t => {
  const { agent, dir, logPath, exits } = await start(t);
  const pid = (await entries(logPath)).find(e => e.event === 'start').pid;
  await agent.close();
  assert.deepEqual(exits, []);
  await until(() => !alive(pid));
  await agent.close();
  await assert.rejects(agent.newSession({ cwd: dir }), rejected('ACP_CLOSED'));
  await assert.rejects(agent.prompt({ sessionId: 'sess-1', prompt: 'hi' }), rejected('ACP_CLOSED'));
  await assert.rejects(agent.cancel({ sessionId: 'sess-1' }), rejected('ACP_CLOSED'));
});

test('an agent that exits reports one disconnect and fails pending work', async t => {
  const { agent, dir, logPath, exits } = await start(t, { exitOnMethod: 'session/prompt', exitCode: 3 });
  const session = await agent.newSession({ cwd: dir });
  const pid = (await entries(logPath)).find(e => e.event === 'start').pid;
  await assert.rejects(agent.prompt({ sessionId: session.sessionId, prompt: 'hi' }));
  await until(() => exits.length === 1);
  assert.equal(exits[0].code, 'ACP_AGENT_EXITED');
  assert.match(exits[0].message, /code 3/);
  await until(() => !alive(pid));
  assert.deepEqual(exits.length, 1);
  await assert.rejects(agent.listSessions({ cwd: dir }), rejected('ACP_CLOSED'));
});

test('a silent agent times out during startup and its process is cleaned up', async t => {
  const { dir, logPath } = await workspace(t);
  await assert.rejects(connectAgent({
    command: process.execPath, args: [FIXTURE], cwd: dir, startupTimeoutMs: 250,
    env: { FAKE_AGENT_CONFIG: JSON.stringify({ silent: true }), FAKE_AGENT_LOG: logPath },
  }), rejected('ACP_STARTUP_TIMEOUT'));
  const pid = (await entries(logPath)).find(e => e.event === 'start').pid;
  await until(() => !alive(pid));
});

test('an unsupported protocol version fails the handshake', async t => {
  const { dir, logPath } = await workspace(t);
  await assert.rejects(connectAgent({
    command: process.execPath, args: [FIXTURE], cwd: dir,
    env: { FAKE_AGENT_CONFIG: JSON.stringify({ protocolVersion: 2 }), FAKE_AGENT_LOG: logPath },
  }), rejected('ACP_PROTOCOL'));
  const pid = (await entries(logPath)).find(e => e.event === 'start').pid;
  await until(() => !alive(pid));
});

test('a missing executable fails without leaving a process behind', async t => {
  const { dir } = await workspace(t);
  await assert.rejects(connectAgent({ command: path.join(dir, 'no-such-agent.exe'), cwd: dir }), rejected('ACP_SPAWN_FAILED'));
  await assert.rejects(connectAgent({ command: '' }), rejected('ACP_INVALID_ARGUMENT'));
  await assert.rejects(connectAgent({ command: process.execPath, args: [1] }), rejected('ACP_INVALID_ARGUMENT'));
  await assert.rejects(connectAgent({ command: process.execPath, onExit: 'nope' }), rejected('ACP_INVALID_ARGUMENT'));
});

test('agent stderr is drained and never leaks credentials', async t => {
  const secret = 'sk-live-abcdef0123456789';
  const captured = [];
  let stderr = [];
  // Capture and still forward, so the test reporter keeps working.
  const patched = [[process.stderr, 'write'], [process.stdout, 'write'], [console, 'error'], [console, 'log']]
    .map(([target, key]) => {
      const original = target[key];
      target[key] = (...parts) => { captured.push(parts.map(String).join(' ')); return original.apply(target, parts); };
      return () => { target[key] = original; };
    });
  try {
    const started = await start(t, { stderrSecret: secret }, { env: { AGENT_API_KEY: secret } });
    stderr = started.stderr;
    const session = await started.agent.newSession({ cwd: started.dir });
    await started.agent.prompt({ sessionId: session.sessionId, prompt: 'hi' });
    await until(() => stderr.length > 0);
    await started.agent.close();
    assert.deepEqual(started.exits, []);
  } finally {
    for (const restore of patched) restore();
  }
  const redacted = stderr.join('\n');
  assert.ok(redacted.includes('[redacted]'), redacted);
  assert.ok(!redacted.includes(secret), redacted);
  assert.ok(!captured.join('\n').includes(secret), captured.join('\n'));
});
