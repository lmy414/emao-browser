// Optional end-to-end check with the installed OpenCode CLI. The local model
// returns deterministic streams so the test needs no model API credentials.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { listAgents } from '../lib/agent-registry.mjs';
import { createBroker } from '../lib/broker.mjs';
import { agentChannel } from '../lib/agent-channel.mjs';
import { connectAgent } from '../lib/acp-agent.mjs';
import { ROOT } from '../lib/paths.mjs';

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'emao-acp-opencode-'));
const cwd = path.join(dir, 'project');
const requests = [];
const browserId = `chromium:${crypto.randomUUID()}`;
let called = false;
const model = http.createServer(async (req, res) => {
  if (req.method !== 'POST' || !req.url.endsWith('/chat/completions')) return res.writeHead(404).end();
  let body = '';
  for await (const data of req) body += data;
  const { messages, tools, stream } = JSON.parse(body);
  const question = messages.filter(m => m.role === 'user').at(-1);
  const followup = JSON.stringify(question).includes('followup-42');
  const content = followup ? 'second-reply' : 'first-reply';
  if (tools?.length) requests.push({ messages, names: tools.map(t => t.function.name) });
  const base = { id: 'chatcmpl-test', created: Math.floor(Date.now() / 1000), model: 'emao-test' };
  const message = { role: 'assistant', content };
  if (!stream) return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ...base,
    object: 'chat.completion', choices: [{ index: 0, message, finish_reason: 'stop' }] }));
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const chunks = [[message, null], [{}, 'stop']];
  if (!called && tools?.length) {
    called = true;
    const direct = tools.find(t => t.function.name.includes('emao_browser'));
    const name = direct?.function.name ?? 'execute';
    const args = direct ? { action: 'browsers' } : { code: `return await tools['emao-browser'].emao_browser({action:'browsers'})` };
    chunks[0][0] = { role: 'assistant', tool_calls: [{ index: 0, id: 'call_local', type: 'function', function: { name, arguments: JSON.stringify(args) } }] };
    chunks[1][1] = 'tool_calls';
  }
  for (const [delta, finish_reason] of chunks) res.write(`data: ${JSON.stringify({ ...base,
    object: 'chat.completion.chunk', choices: [{ index: 0, delta, finish_reason }] })}\n\n`);
  res.end('data: [DONE]\n\n');
});
let broker, sidebar, local;
try {
  const installed = (await listAgents(dir)).find(a => a.id === 'opencode');
  assert.ok(installed, 'OpenCode must be on PATH');
  await fs.mkdir(cwd);
  model.listen(0, '127.0.0.1');
  await once(model, 'listening');
  const config = {
    enabled_providers: ['emao'], model: 'emao/emao-test', small_model: 'emao/emao-test', autoupdate: false,
    provider: { emao: { npm: '@ai-sdk/openai-compatible', name: 'Local fixture',
      options: { baseURL: `http://127.0.0.1:${model.address().port}/v1`, apiKey: 'local-fixture' },
      models: { 'emao-test': { name: 'Local test', tool_call: true, reasoning: true,
        variants: { low: { reasoningEffort: 'low' }, high: { reasoningEffort: 'high' } }, limit: { context: 65536, output: 4096 } },
        alternate: { name: 'Alternate', tool_call: true, reasoning: true,
          variants: { low: { reasoningEffort: 'low' }, medium: { reasoningEffort: 'medium' } }, limit: { context: 32000, output: 2000 } } } } },
  };
  const env = { HOME: dir, USERPROFILE: dir, XDG_DATA_HOME: dir, XDG_CONFIG_HOME: dir, XDG_CACHE_HOME: dir,
    XDG_STATE_HOME: dir, OPENCODE_TEST_HOME: dir, OPENCODE_CONFIG_DIR: path.join(dir, 'config'),
    OPENCODE_CONFIG_CONTENT: JSON.stringify(config), OPENCODE_DISABLE_AUTOUPDATE: '1', OPENCODE_DISABLE_MODELS_FETCH: '1',
    OPENCODE_DISABLE_DEFAULT_PLUGINS: '1', OPENCODE_DISABLE_PROJECT_CONFIG: '1' };
  await fs.writeFile(path.join(dir, 'agents.json'), JSON.stringify({ agents: [{ ...installed, env, cwd }] }));
  broker = await createBroker({ stateDir: dir });
  const adapter = new WebSocket(`ws://127.0.0.1:${broker.port}/ws/browser?token=${broker.token}`);
  await once(adapter, 'open');
  adapter.send(JSON.stringify({ type: 'hello', browserId, name: 'Local fixture' }));
  await once(adapter, 'message');
  sidebar = agentChannel(async () => broker);
  const events = [];
  const options = [];
  sidebar.subscribe(e => {
    if (e.update?.sessionUpdate === 'config_option_update') options.push(e.update.configOptions);
    if (e.update?.content?.text) events.push(e.update.content.text);
    if (e.type === 'permission') void sidebar.request('permission', { sessionId: e.sessionId, requestId: e.requestId, outcome: { outcome: 'cancelled' } });
  });
  const { sessionId } = await sidebar.request('new', { agentId: 'opencode', cwd });
  console.log('PASS OpenCode created an isolated conversation');
  const timeout = AbortSignal.timeout(45000);
  const timed = work => Promise.race([work, new Promise((_, reject) => timeout.addEventListener('abort', () => reject(timeout.reason)))]);
  const prompt = text => [{ type: 'text', text }];
  await timed(sidebar.request('prompt', { sessionId, prompt: prompt('first-question-42') }));
  assert.ok(events.join('').includes('first-reply'), JSON.stringify(events).slice(0, 300));
  const receipt = requests.flatMap(r => r.messages).find(m => m.role === 'tool');
  assert.ok(JSON.stringify(receipt ?? '').includes(browserId), `Browser tool result: ${JSON.stringify(receipt)?.slice(0, 400)}`);
  console.log('PASS OpenCode received the injected browser MCP tool and streamed the first answer');
  const received = [];
  local = await connectAgent({ cwd, command: process.execPath,
    args: [path.join(ROOT, 'bin/emao-browser.mjs'), 'acp', 'opencode', '--state-dir', dir],
    onUpdate: e => { if (e.update.content?.text) received.push(e.update.content.text); } });
  await local.loadSession({ sessionId, cwd, mcpServers: [] });
  assert.ok(received.join('').includes('first-reply'));
  await timed(local.prompt({ sessionId, prompt: prompt('followup-42') }));
  const history = JSON.stringify(requests.at(-1).messages);
  assert.ok(history.includes('first-question-42') && history.includes('first-reply') && history.includes('followup-42'));
  assert.ok(events.join('').includes('second-reply'));
  assert.equal(events.filter(x => x === 'first-question-42').length, 1);
  console.log('PASS local ACP follow-up saw the first turn and the sidebar received its answer');
  for (const [configId, value] of [['effort', 'high'], ['model', 'emao/alternate'], ['mode', 'plan']]) {
    await timed(local.setConfigOption({ sessionId, configId, value }));
    assert.equal(options.at(-1).find(o => o.id === configId).currentValue, value);
  }
  const effort = options.at(-1).find(o => o.category === 'thought_level');
  assert.equal(effort.currentValue, 'default');
  assert.deepEqual(effort.options.map(o => o.value).sort(), ['default', 'low', 'medium']);
  console.log('PASS OpenCode model, effort and mode changes reached the other client with refreshed options');
} finally {
  await local?.close();
  sidebar?.close();
  await broker?.close();
  model.closeAllConnections();
  model.close();
  await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
}
