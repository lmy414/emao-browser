import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';

import { runAcpProxy } from '../lib/acp-proxy.mjs';

const delay = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(predicate, label = 'condition', timeout = 3000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (predicate()) return;
    await delay(5);
  }
  assert.fail(`timed out waiting for ${label}`);
}

function createBroker(handlers = {}) {
  const listeners = new Set();
  const calls = [];

  const broker = {
    calls,
    emit(event) {
      for (const listener of [...listeners]) listener(event);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async request(method, params) {
      calls.push({ method, params });
      const handler = handlers[method];
      if (!handler) throw new Error(`unexpected broker method: ${method}`);
      return handler(params, broker);
    },
    callsFor(method) {
      return calls.filter((call) => call.method === method);
    },
    lastCall(method) {
      return calls.findLast((call) => call.method === method);
    },
    listenerCount() {
      return listeners.size;
    },
  };

  return broker;
}

function startProxy(options) {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const done = runAcpProxy({ ...options, stdin, stdout });
  return { stdin, stdout, done };
}

function createClient(proxy) {
  const pending = new Map();
  const notifications = [];
  const requests = [];
  const requestHandlers = new Map();
  let nextId = 1;
  let buffer = '';

  proxy.stdout.setEncoding('utf8');
  proxy.stdout.on('data', (chunk) => {
    buffer += chunk;
    let newline;
    while ((newline = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line) handleLine(line);
    }
  });

  function send(message) {
    proxy.stdin.write(`${JSON.stringify(message)}\n`);
  }

  function handleLine(line) {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      assert.fail(`non-JSON output on stdout: ${line}`);
    }
    assert.equal(
      message.jsonrpc,
      '2.0',
      `stdout carried a non-JSON-RPC message: ${line}`,
    );

    const hasId = Object.hasOwn(message, 'id');
    if (hasId && typeof message.method === 'string') {
      requests.push(message);
      const handler = requestHandlers.get(message.method);
      if (!handler) {
        send({
          jsonrpc: '2.0',
          id: message.id,
          error: { code: -32601, message: 'no client handler' },
        });
        return;
      }
      Promise.resolve()
        .then(() => handler(message.params, message))
        .then((result) => {
          send({ jsonrpc: '2.0', id: message.id, result: result ?? {} });
        })
        .catch((error) => {
          send({
            jsonrpc: '2.0',
            id: message.id,
            error: { code: -32603, message: String(error?.message ?? error) },
          });
        });
      return;
    }

    if (hasId) {
      const waiter = pending.get(message.id);
      if (!waiter) {
        assert.fail(`response for unknown request id: ${line}`);
      }
      pending.delete(message.id);
      if (message.error) {
        const error = new Error(message.error.message);
        error.code = message.error.code;
        error.data = message.error.data;
        waiter.reject(error);
      } else {
        waiter.resolve(message.result);
      }
      return;
    }

    if (typeof message.method === 'string') {
      notifications.push(message);
    }
  }

  function request(method, params) {
    const id = nextId++;
    const promise = new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
    });
    send({ jsonrpc: '2.0', id, method, params });
    return promise;
  }

  function notify(method, params) {
    send({ jsonrpc: '2.0', method, params });
  }

  return {
    request,
    notify,
    onRequest(method, handler) {
      requestHandlers.set(method, handler);
    },
    notifications,
    requests,
    updates() {
      return notifications
        .filter((notification) => notification.method === 'session/update')
        .map((notification) => notification.params);
    },
    async close() {
      proxy.stdin.end();
      await proxy.done;
    },
  };
}

async function openProxy(t, options) {
  const broker = createBroker(options.handlers);
  const proxy = startProxy({
    agentId: options.agentId ?? 'agent-1',
    sessionId: options.sessionId,
    request: broker.request,
    subscribe: broker.subscribe,
  });
  const client = createClient(proxy);
  t.after(async () => {
    await client.close().catch(() => {});
  });
  const initialized = await client.request('initialize', {
    protocolVersion: 1,
    clientCapabilities: {},
    clientInfo: { name: 'acp-proxy-test', version: '1.0.0' },
  });
  return { broker, client, initialized };
}

const modes = {
  currentModeId: 'ask',
  availableModes: [
    { id: 'ask', name: 'Ask' },
    { id: 'code', name: 'Code' },
  ],
};

const configOptions = [
  {
    id: 'model',
    name: 'Model',
    type: 'select',
    currentValue: 'fast',
    options: [
      { value: 'fast', name: 'Fast' },
      { value: 'deep', name: 'Deep' },
    ],
  },
];

test('initialize negotiates stable ACP v1 and session/new carries ACP config', async (t) => {
  const { broker, client, initialized } = await openProxy(t, {
    handlers: {
      new: () => ({
        sessionId: 'ema-new',
        modes,
        configOptions,
      }),
      sessions: (params) => ({
        sessions: [
          { sessionId: 'ema-new', cwd: params.cwd, title: 'Report', updatedAt: '2026-01-01T00:00:00.000Z' },
        ],
        nextCursor: 'page-2',
      }),
    },
  });

  assert.deepEqual(initialized, {
    protocolVersion: 1,
    agentCapabilities: {
      loadSession: true,
      sessionCapabilities: {
        list: {},
        resume: {},
      },
    },
  });

  const created = await client.request('session/new', {
    cwd: '/work',
    mcpServers: [],
  });
  assert.deepEqual(created, {
    sessionId: 'ema-new',
    modes,
    configOptions,
  });
  assert.deepEqual(broker.lastCall('new').params, {
    agentId: 'agent-1',
    cwd: '/work',
    mcpServers: [],
  });

  const listed = await client.request('session/list', {
    cwd: '/work',
    cursor: 'page-1',
  });
  assert.deepEqual(listed, {
    sessions: [
      {
        sessionId: 'ema-new',
        cwd: '/work',
        title: 'Report',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    nextCursor: 'page-2',
  });
  assert.deepEqual(broker.lastCall('sessions').params, {
    agentId: 'agent-1',
    cwd: '/work',
    cursor: 'page-1',
  });
});

test('streams joined-session updates, filters other sessions, and forwards prompt/cancel/mode/config', async (t) => {
  const { broker, client } = await openProxy(t, {
    handlers: {
      new: () => ({ sessionId: 'ema-live', modes, configOptions }),
      prompt: async () => {
        broker.emit({
          type: 'update',
          sessionId: 'ema-live',
          update: {
            sessionUpdate: 'agent_message_chunk',
            content: { type: 'text', text: 'working' },
          },
        });
        broker.emit({
          type: 'update',
          sessionId: 'ema-other',
          update: {
            sessionUpdate: 'agent_message_chunk',
            content: { type: 'text', text: 'must not leak' },
          },
        });
        await delay(20);
        return { stopReason: 'end_turn', _meta: { turn: 1 } };
      },
      cancel: () => ({}),
      mode: (params) => ({
        modes: {
          currentModeId: params.modeId,
          availableModes: modes.availableModes,
        },
      }),
      config: (params) => ({
        configOptions: [
          {
            ...configOptions[0],
            currentValue: params.value,
          },
        ],
      }),
    },
  });

  await client.request('session/new', { cwd: '/work', mcpServers: [] });

  const promptText = [{ type: 'text', text: 'summarize this page' }];
  const prompt = client.request('session/prompt', {
    sessionId: 'ema-live',
    prompt: promptText,
  });

  await until(
    () => client.updates().length === 1,
    'the joined session update',
  );
  assert.deepEqual(client.updates(), [
    {
      sessionId: 'ema-live',
      update: {
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: 'working' },
      },
    },
  ]);
  assert.equal(
    client.notifications.some(
      (notification) => notification.params?.sessionId === 'ema-other',
    ),
    false,
  );

  assert.deepEqual(await prompt, { stopReason: 'end_turn', _meta: { turn: 1 } });
  assert.deepEqual(broker.lastCall('prompt').params, {
    sessionId: 'ema-live',
    prompt: promptText,
  });

  client.notify('session/cancel', { sessionId: 'ema-live' });
  await until(() => broker.callsFor('cancel').length === 1, 'session/cancel');
  assert.deepEqual(broker.lastCall('cancel').params, {
    sessionId: 'ema-live',
  });

  const mode = await client.request('session/set_mode', {
    sessionId: 'ema-live',
    modeId: 'code',
  });
  assert.equal(mode.modes.currentModeId, 'code');
  assert.deepEqual(broker.lastCall('mode').params, {
    sessionId: 'ema-live',
    modeId: 'code',
  });

  const config = await client.request('session/set_config_option', {
    sessionId: 'ema-live',
    configId: 'model',
    value: 'deep',
  });
  assert.equal(config.configOptions[0].currentValue, 'deep');
  assert.deepEqual(broker.lastCall('config').params, {
    sessionId: 'ema-live',
    configId: 'model',
    value: 'deep',
  });
});

test('fixed sessionId makes session/new join an existing Emao session', async (t) => {
  const { broker, client } = await openProxy(t, {
    sessionId: 'ema-fixed',
    handlers: {
      join: (params) => ({
        sessionId: params.sessionId,
        modes,
        configOptions,
      }),
    },
  });

  const created = await client.request('session/new', {
    cwd: '/work',
    mcpServers: [{ name: 'browser', command: 'emao-browser-mcp', args: [], env: [] }],
  });

  assert.deepEqual(created, {
    sessionId: 'ema-fixed',
    modes,
    configOptions,
  });
  assert.equal(broker.callsFor('new').length, 0);
  assert.deepEqual(broker.lastCall('join').params, {
    agentId: 'agent-1',
    sessionId: 'ema-fixed',
    cwd: '/work',
    mcpServers: [
      { name: 'browser', command: 'emao-browser-mcp', args: [], env: [] },
    ],
    replay: false,
  });
});

test('session/load replays history before responding and session/resume joins without replay', async (t) => {
  const history = [
    {
      sessionId: 'ema-existing',
      update: {
        sessionUpdate: 'user_message_chunk',
        content: { type: 'text', text: 'old question' },
      },
    },
    {
      sessionId: 'ema-someone-else',
      update: {
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: 'other session' },
      },
    },
    {
      sessionId: 'ema-existing',
      update: {
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: 'old answer' },
      },
    },
  ];

  const { broker, client } = await openProxy(t, {
    handlers: {
      join: (params) => ({
        sessionId: params.sessionId,
        modes,
        configOptions,
        history: params.replay ? history : undefined,
      }),
      prompt: () => ({ stopReason: 'end_turn' }),
    },
  });

  const loaded = await client.request('session/load', {
    sessionId: 'ema-existing',
    cwd: '/work',
    mcpServers: [],
  });

  assert.deepEqual(loaded, { modes, configOptions });
  assert.equal(broker.lastCall('join').params.replay, true);
  assert.deepEqual(
    client.updates().map((update) => ({
      sessionId: update.sessionId,
      text: update.update.content.text,
    })),
    [
      { sessionId: 'ema-existing', text: 'old question' },
      { sessionId: 'ema-existing', text: 'old answer' },
    ],
  );

  await client.request('session/resume', {
    sessionId: 'ema-existing',
    cwd: '/work',
    mcpServers: [],
  });
  assert.equal(broker.lastCall('join').params.replay, false);

  await client.request('session/prompt', {
    sessionId: 'ema-existing',
    prompt: [{ type: 'text', text: 'continue' }],
  });
  assert.equal(broker.lastCall('prompt').params.sessionId, 'ema-existing');
});

test('keeps the ACP session ID while routing broker calls to a returned session alias', async (t) => {
  const historyUpdate = {
    sessionUpdate: 'agent_message_chunk',
    content: { type: 'text', text: 'replayed' },
  };
  const liveUpdate = {
    sessionUpdate: 'agent_message_chunk',
    content: { type: 'text', text: 'live' },
  };
  const { broker, client } = await openProxy(t, {
    handlers: {
      join: () => ({
        sessionId: 'ema-broker-id',
        modes,
        configOptions,
        history: [{ sessionId: 'ema-broker-id', update: historyUpdate }],
      }),
      prompt: () => ({ stopReason: 'end_turn' }),
    },
  });

  await client.request('session/load', {
    sessionId: 'ema-acp-id',
    cwd: '/work',
    mcpServers: [],
  });
  assert.equal(client.updates()[0].sessionId, 'ema-acp-id');

  broker.emit({
    type: 'update',
    sessionId: 'ema-broker-id',
    update: liveUpdate,
  });
  await until(() => client.updates().length === 2, 'aliased live update');
  assert.equal(client.updates()[1].sessionId, 'ema-acp-id');
  assert.deepEqual(client.updates()[1].update, liveUpdate);

  await client.request('session/prompt', {
    sessionId: 'ema-acp-id',
    prompt: [{ type: 'text', text: 'continue' }],
  });
  assert.equal(broker.lastCall('prompt').params.sessionId, 'ema-broker-id');
});

test('forwards permission requests, records selected outcomes, and ignores late answers after another entry resolved', async (t) => {
  const { broker, client } = await openProxy(t, {
    handlers: {
      new: () => ({ sessionId: 'ema-permission', modes, configOptions }),
      permission: () => ({}),
    },
  });
  await client.request('session/new', { cwd: '/work', mcpServers: [] });

  const permissionRequests = [];
  let answerLatePermission;
  client.onRequest('session/request_permission', (params) => {
    permissionRequests.push(params);
    if (permissionRequests.length === 1) {
      return { outcome: { outcome: 'selected', optionId: 'allow-once' } };
    }
    return new Promise((resolve) => {
      answerLatePermission = resolve;
    });
  });

  const toolCall = {
    toolCallId: 'call-1',
    title: 'Fill the form',
    kind: 'edit',
    status: 'pending',
  };
  const options = [
    { optionId: 'allow-once', name: 'Allow once', kind: 'allow_once' },
    { optionId: 'reject-once', name: 'Reject', kind: 'reject_once' },
  ];

  broker.emit({
    type: 'permission',
    sessionId: 'ema-permission',
    requestId: 'permission-1',
    toolCall,
    options,
  });
  broker.emit({
    type: 'permission',
    sessionId: 'ema-other',
    requestId: 'permission-other',
    toolCall,
    options,
  });

  await until(
    () => broker.callsFor('permission').length === 1,
    'permission outcome',
  );
  assert.deepEqual(permissionRequests, [
    { sessionId: 'ema-permission', toolCall, options },
  ]);
  assert.deepEqual(broker.lastCall('permission').params, {
    sessionId: 'ema-permission',
    requestId: 'permission-1',
    outcome: { outcome: 'selected', optionId: 'allow-once' },
  });

  broker.emit({
    type: 'permission',
    sessionId: 'ema-permission',
    requestId: 'permission-2',
    toolCall,
    options,
  });
  await until(
    () => permissionRequests.length === 2,
    'second permission request',
  );
  broker.emit({
    type: 'resolved',
    sessionId: 'ema-permission',
    requestId: 'permission-2',
  });
  answerLatePermission({ outcome: { outcome: 'selected', optionId: 'reject-once' } });
  await delay(50);

  assert.equal(
    broker.callsFor('permission').length,
    1,
    'a permission already resolved elsewhere must not execute again',
  );
  assert.equal(
    client.updates().length,
    0,
    'resolved notifications do not become session updates',
  );
});

test('replays pending permissions returned by session/new and session/load', async (t) => {
  const toolCall = {
    toolCallId: 'call-replay',
    title: 'Continue the pending action',
    kind: 'edit',
    status: 'pending',
  };
  const options = [
    { optionId: 'allow-once', name: 'Allow once', kind: 'allow_once' },
    { optionId: 'reject-once', name: 'Reject', kind: 'reject_once' },
  ];
  const permission = (sessionId, requestId) => ({
    type: 'permission',
    sessionId,
    requestId,
    toolCall,
    options,
  });

  const { broker, client } = await openProxy(t, {
    handlers: {
      new: () => ({
        sessionId: 'ema-replay',
        modes,
        configOptions,
        permissions: [
          permission('ema-replay', 'pending-new'),
          permission('ema-other', 'foreign-new'),
        ],
      }),
      join: (params) => ({
        sessionId: params.sessionId,
        modes,
        configOptions,
        history: [],
        permissions: [permission(params.sessionId, 'pending-load')],
      }),
      permission: () => ({}),
    },
  });

  client.onRequest('session/request_permission', () => ({
    outcome: { outcome: 'selected', optionId: 'allow-once' },
  }));

  await client.request('session/new', { cwd: '/work', mcpServers: [] });
  await until(
    () => broker.callsFor('permission').length === 1,
    'pending permission from session/new',
  );
  assert.deepEqual(broker.lastCall('permission').params, {
    sessionId: 'ema-replay',
    requestId: 'pending-new',
    outcome: { outcome: 'selected', optionId: 'allow-once' },
  });

  await client.request('session/load', {
    sessionId: 'ema-replay',
    cwd: '/work',
    mcpServers: [],
  });
  await until(
    () => broker.callsFor('permission').length === 2,
    'pending permission from session/load',
  );
  assert.deepEqual(broker.lastCall('permission').params, {
    sessionId: 'ema-replay',
    requestId: 'pending-load',
    outcome: { outcome: 'selected', optionId: 'allow-once' },
  });
  assert.equal(
    client.requests.filter((request) => request.method === 'session/request_permission').length,
    2,
  );
});

test('closing the ACP transport unsubscribes but never terminates the shared session', async (t) => {
  const { broker, client } = await openProxy(t, {
    handlers: {
      new: () => ({ sessionId: 'ema-detach', modes, configOptions }),
    },
  });
  await client.request('session/new', { cwd: '/work', mcpServers: [] });

  assert.equal(broker.listenerCount(), 1);
  await client.close();

  await until(() => broker.listenerCount() === 0, 'broker unsubscribe');
  assert.equal(broker.callsFor('cancel').length, 0);
  assert.equal(broker.callsFor('close').length, 0);
  assert.equal(broker.callsFor('delete').length, 0);
});
