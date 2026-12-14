#!/usr/bin/env node
// Offline ACP v1 agent used by tests/acp-agent.test.mjs. It speaks raw JSON-RPC over
// stdio and never calls a model, so every test stays deterministic and offline.
import { appendFileSync } from 'node:fs';
import process from 'node:process';

const config = JSON.parse(process.env.FAKE_AGENT_CONFIG || '{}');
const logPath = process.env.FAKE_AGENT_LOG;
const log = entry => { if (logPath) appendFileSync(logPath, JSON.stringify(entry) + '\n'); };
log({ event: 'start', pid: process.pid });
if (config.stderrSecret) process.stderr.write(`fake agent booting with api_key=${config.stderrSecret}\n`);

let nextId = 1;
const pending = new Map();
const cancelWaiters = new Map();

const send = message => process.stdout.write(JSON.stringify(message) + '\n');
const notify = (method, params) => send({ jsonrpc: '2.0', method, params });
const respond = (id, result) => send({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => send({ jsonrpc: '2.0', id, error: { code, message } });
function request(method, params) {
  const id = nextId++;
  const response = new Promise(resolve => pending.set(id, resolve));
  send({ jsonrpc: '2.0', id, method, params });
  return { id, response };
}
const update = (sessionId, value) => notify('session/update', { sessionId, update: value });
const text = value => ({ type: 'text', text: value });
const chunk = (sessionId, value, extra) => update(sessionId, { sessionUpdate: 'agent_message_chunk', content: text(value), ...extra });

async function handlePrompt(id, params) {
  const { sessionId } = params;
  chunk(sessionId, 'hello', { vendorExtra: 'kept' });
  if (config.unknownVariant) update(sessionId, { sessionUpdate: 'future_variant', payload: { n: 1 } });
  if (config.probeClientMethods) {
    const read = await request('fs/read_text_file', { sessionId, path: '/tmp/secret.txt' }).response;
    const terminal = await request('terminal/create', { sessionId, command: 'sh', args: [], env: [] }).response;
    chunk(sessionId, JSON.stringify({ read, terminal }));
  }
  if (config.requestPermission) {
    const permission = request('session/request_permission', {
      sessionId,
      toolCall: { toolCallId: 'tool-1', title: 'Read file', kind: 'read', status: 'pending' },
      options: [
        { optionId: 'allow', name: 'Allow', kind: 'allow_once' },
        { optionId: 'reject', name: 'Reject', kind: 'reject_once' },
      ],
      vendorExtra: 'kept',
    });
    if (config.cancelPermission) setTimeout(() => notify('$/cancel_request', { requestId: permission.id }), config.cancelPermissionDelayMs ?? 20);
    const answer = await permission.response;
    update(sessionId, {
      sessionUpdate: 'tool_call_update',
      toolCallId: 'tool-1',
      status: 'completed',
      content: [{ type: 'content', content: text(JSON.stringify(answer)) }],
    });
  }
  if (config.promptWaitForCancel) {
    await new Promise(resolve => cancelWaiters.set(sessionId, resolve));
    respond(id, { stopReason: 'cancelled' });
    return;
  }
  respond(id, { stopReason: 'end_turn' });
}

const handlers = {
  initialize(id) {
    if (config.silent) return;
    respond(id, {
      protocolVersion: config.protocolVersion ?? 1,
      agentCapabilities: config.capabilities ?? { loadSession: true, sessionCapabilities: { list: {}, resume: {} } },
      authMethods: config.authMethods ?? [{ id: 'oauth', name: 'OAuth' }],
      agentInfo: config.agentInfo ?? { name: 'fake-agent', version: '1.0.0' },
    });
  },
  'session/new': id => respond(id, {
    sessionId: 'sess-1',
    modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Default' }] },
    models: null,
  }),
  'session/list': (id, params) => respond(id, {
    sessions: [{ sessionId: 'sess-1', cwd: params.cwd ?? process.cwd() }],
    nextCursor: params.cursor ? 'next-page' : null,
  }),
  'session/load': (id, params) => {
    update(params.sessionId, { sessionUpdate: 'user_message_chunk', content: text('replayed') });
    respond(id, { modes: null });
  },
  'session/resume': id => respond(id, { modes: null }),
  'session/set_mode': id => respond(id, {}),
  'session/set_config_option': (id, params) => respond(id, {
    configOptions: [{ id: params.configId, name: 'Option', type: 'select', currentValue: params.value, options: [] }],
  }),
  'session/prompt': handlePrompt,
};

function handle(line) {
  let message;
  try { message = JSON.parse(line); } catch { return; }
  if (!message || typeof message !== 'object') return;
  if (!('method' in message)) {
    const resolve = pending.get(message.id);
    if (resolve) { pending.delete(message.id); resolve(message); }
    return;
  }
  log({ event: 'message', method: message.method, params: message.params });
  if (!('id' in message)) {
    if (message.method === 'session/cancel') {
      const resolve = cancelWaiters.get(message.params?.sessionId);
      if (resolve) { cancelWaiters.delete(message.params.sessionId); resolve(); }
    }
    return;
  }
  if (config.exitOnMethod === message.method) process.exit(config.exitCode ?? 1);
  const handler = handlers[message.method];
  if (!handler) { fail(message.id, -32601, `Method not found: ${message.method}`); return; }
  Promise.resolve(handler(message.id, message.params))
    .catch(error => fail(message.id, -32603, String(error?.message ?? error)));
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', value => {
  buffer += value;
  let index;
  while ((index = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (line) handle(line);
  }
});
process.stdin.on('end', () => process.exit(0));
