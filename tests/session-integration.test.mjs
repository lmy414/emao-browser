import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../lib/paths.mjs';
import { createBroker } from '../lib/broker.mjs';
import { agentChannel } from '../lib/agent-channel.mjs';
import { manageAgents } from '../lib/manage-agents.mjs';
import { createAgentSessions } from '../lib/agent-sessions.mjs';
import { connectAgent } from '../lib/acp-agent.mjs';

const prompt = text => [{ type: 'text', text }];
test('preheat, discovery and first conversation share one handshake but separate conversations never share MCP bindings', async t => {
  const stateDir = await fs.mkdtemp(path.join(os.tmpdir(), 'emao-preheat-'));
  let starts = 0;
  const service = createAgentSessions({ stateDir, emit() {}, registry: async () => [{ id: 'test', command: process.execPath,
    args: [path.join(ROOT, 'tests/fixtures/session-agent.mjs')] }], connect: options => { starts++; return connectAgent(options); } });
  t.after(async () => { await service.close(); await fs.rm(stateDir, { recursive: true, force: true }); });
  const config = { agentId: 'test', browserId: 'chromium:test' };
  await service.request('warm', { ...config, disabledAgents: ['test'] });
  assert.equal(starts, 0);
  await Promise.all([service.request('warm', config), service.request('warm', config)]);
  assert.deepEqual((await service.request('sessions', config)).sessions, []);
  const first = await service.request('new', config);
  assert.equal(starts, 1);
  const second = await service.request('new', config);
  assert.equal(starts, 2);
  assert.notEqual(first.sessionId, second.sessionId);
});

test('local preview survives restart without agent, hides page payload and supports local deletion', async t => {
  const { open, config, restart } = await setup(t);
  const a = open(), { sessionId } = await a.request('new', config);
  await a.request('prompt', { sessionId, prompt: [...prompt('example'), { type: 'text', text: 'private page body', annotations: { audience: ['assistant'] } }] });
  await restart();
  await fs.rename(path.join(config.cwd, 'agents.json'), path.join(config.cwd, 'disabled.json'));
  const b = open();
  const preview = await b.request('preview', { sessionId });
  assert.deepEqual(preview.history.map(e => e.update.content.text), ['example', 'reply 1: example (2 blocks)']);
  await b.request('organize', { sessionId, remove: true });
  assert.deepEqual((await b.request('sessions', { localOnly: true })).sessions, []);
  assert.deepEqual((await b.request('preview', { sessionId })).history, []);
});
async function setup(t) {
  const stateDir = await fs.mkdtemp(path.join(os.tmpdir(), 'emao-sessions-'));
  const agentId = 'fixture';
  const cwd = stateDir;
  await fs.writeFile(path.join(stateDir, 'agents.json'), JSON.stringify({ agents: [{ id: agentId, name: 'Fixture', cwd,
    command: process.execPath, args: [path.join(ROOT, 'tests/fixtures/session-agent.mjs')], env: { SAMPLE_SECRET: 'never-send-this' } }] }));
  let broker = await createBroker({ stateDir });
  const peers = [];
  const open = () => {
    const peer = agentChannel(async () => broker);
    peers.push(peer);
    return peer;
  };
  t.after(async () => {
    for (const p of peers) p.close();
    await broker.close();
    await fs.rm(stateDir, { recursive: true, force: true, maxRetries: 4 });
  });
  return { open, config: { cwd, agentId }, restart: async () => {
    for (const p of peers) p.close();
    await broker.close();
    broker = await createBroker({ stateDir });
  } };
}
test('shared ACP conversation serializes turns, settles one decision and restores after broker restart', { timeout: 20000 }, async t => {
  const { open, config, restart } = await setup(t);
  const a = open(), b = open(), stranger = open();
  const agents = await a.request('agents');
  assert.ok(agents.agents.some(x => x.id === 'fixture'));
  assert.ok(!JSON.stringify(agents).includes('never-send-this'));
  const { sessionId } = await a.request('new', config);
  const session = { ...config, sessionId };
  await b.request('join', session);
  await assert.rejects(stranger.request('prompt', { sessionId, prompt: prompt('unexpected') }), /先连接/);
  const events = [];
  const pending = new Promise(resolve => b.subscribe(event => {
    events.push(event);
    if (event.type === 'permission') resolve(event);
  }));
  const first = a.request('prompt', { sessionId, prompt: prompt('permission') });
  const { requestId } = await pending;
  const second = b.request('prompt', { sessionId, prompt: prompt('next') });
  const decision = { sessionId, requestId, outcome: { outcome: 'selected', optionId: 'deny' } };
  const decisions = await Promise.allSettled([a.request('permission', decision), b.request('permission', decision)]);
  assert.equal(decisions.filter(x => x.status === 'fulfilled').length, 1);
  await Promise.all([first, second]);
  const expected = ['permission', 'choice: deny', 'next', 'reply 3: next (1 blocks)'];
  assert.deepEqual(events.filter(e => e.update?.content).map(e => e.update.content.text), expected);
  assert.equal(events.filter(e => e.type === 'resolved').length, 1);
  await restart();
  const c = open();
  const list = await c.request('sessions', config);
  assert.equal(list.sessions.length, 1);
  assert.equal(list.sessions[0].sessionId, sessionId);
  const loaded = await c.request('join', { ...session, replay: true });
  assert.deepEqual(loaded.history.map(e => e.update.content.text), expected);
});

test('settings test launches no conversation, drafts stay private and history survives a restart', async t => {
  const { open, config, restart } = await setup(t);
  const { agents } = await manageAgents({ operation: 'list' }, config.cwd);
  assert.equal(agents.find(a => a.id === config.agentId).removable, true);
  assert.ok(!JSON.stringify(agents).includes('never-send-this'));
  const tested = await manageAgents({ operation: 'test', id: config.agentId }, config.cwd);
  assert.equal(tested.capabilities.promptCapabilities.image, true);
  const a = open(), b = open();
  const { sessionId } = await a.request('new', { ...config, draft: true });
  assert.equal((await b.request('sessions', config)).sessions.length, 0);
  await a.request('config', { sessionId, configId: 'effort', value: 'high' });
  await a.request('prompt', { sessionId, prompt: prompt('original') });
  await a.request('detach', { sessionId });
  await assert.rejects(a.request('prompt', { sessionId, prompt: prompt('stray') }), /先连接/);
  await b.request('organize', { sessionId, alias: 'New name', pinned: true, archived: true });
  await restart();
  const { sessions } = await open().request('sessions', { ...config, localOnly: true });
  assert.deepEqual(sessions.map(s => [s.title, s.pinned, s.archived]), [['New name', true, true]]);
});

test('external stdio client joins a sidebar conversation through the actual ACP proxy', { timeout: 20000 }, async t => {
  const { open, config } = await setup(t);
  const sidebar = open();
  const { sessionId } = await sidebar.request('new', config);
  await sidebar.request('prompt', { sessionId, prompt: prompt('sidebar') });
  const cli = spawn(process.execPath, [path.join(ROOT, 'bin/emao-browser.mjs'), 'acp', 'fixture', '--state-dir', config.cwd], {
    cwd: config.cwd, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
  });
  t.after(() => { if (cli.exitCode == null) cli.kill(); });
  const lines = createInterface({ input: cli.stdout })[Symbol.asyncIterator]();
  let id = 0, stderr = '';
  const chunks = [];
  cli.stderr.on('data', data => { stderr += data; });
  async function call(method, params) {
    cli.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n');
    for (;;) {
      const line = await lines.next();
      assert.ok(!line.done, stderr || 'proxy closed');
      const m = JSON.parse(line.value);
      if (m.method === 'session/update' && m.params.update.content) chunks.push(m.params.update.content.text);
      if (m.id === id && !m.method) { assert.ok(!m.error, JSON.stringify(m.error)); return m.result; }
    }
  }
  const init = await call('initialize', { protocolVersion: 1, clientCapabilities: {} });
  assert.ok(init.agentCapabilities.loadSession);
  await call('session/load', { cwd: config.cwd, mcpServers: [], sessionId });
  assert.deepEqual(chunks, ['sidebar', 'reply 1: sidebar (1 blocks)']);
  await call('session/prompt', { sessionId, prompt: prompt('terminal') });
  assert.ok(chunks.includes('reply 3: terminal (1 blocks)'));
  const exit = once(cli, 'exit');
  cli.stdin.end();
  assert.equal((await exit)[0], 0, stderr);
  const resumed = await sidebar.request('join', { ...config, sessionId });
  assert.equal(resumed.history.at(-1).update.content.text, 'reply 3: terminal (1 blocks)');
});
