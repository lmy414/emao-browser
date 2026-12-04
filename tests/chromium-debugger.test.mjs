import assert from 'node:assert/strict';
import test from 'node:test';
import { createDebuggerController } from '../adapters/chromium/extension/legacy.js';

const pausedError = /网页操作已被用户暂停/;
const notAttached = tabId => new Error(`Debugger is not attached to the tab with id: ${tabId}.`);

function gate() {
  const entered = Promise.withResolvers(), finished = Promise.withResolvers();
  return {
    entered: entered.promise,
    release: finished.resolve,
    wait() { entered.resolve(); return finished.promise; },
  };
}

function fixture({ read = Promise.resolve({ paused: false }), ...hooks } = {}) {
  const connected = new Set(), stored = { paused: false }, changes = [], calls = [];
  let onDetach;
  const api = {
    storage: { local: {
      get: () => read,
      async set({ paused }) {
        calls.push(['write', paused]);
        await hooks.beforeWrite?.(paused);
        stored.paused = paused;
      },
    } },
    debugger: {
      onDetach: { addListener: listener => { onDetach = listener; } },
      async attach({ tabId }) {
        calls.push(['attach', tabId]);
        await hooks.beforeAttach?.(tabId);
        assert.ok(!connected.has(tabId), `tab ${tabId} already attached`);
        connected.add(tabId);
      },
      async detach({ tabId }) {
        calls.push(['detach', tabId]);
        await hooks.beforeDetach?.(tabId);
        connected.delete(tabId);
        onDetach({ tabId }, 'target_closed');
      },
      async getTargets() {
        return [...connected].map(tabId => ({ tabId, attached: true }));
      },
      async sendCommand({ tabId }, method, params) {
        calls.push(['send', tabId, method, params]);
        await hooks.beforeSend?.(tabId);
        if (!connected.has(tabId)) throw notAttached(tabId);
        return { tabId };
      },
    },
    tabs: { onRemoved: { addListener() {} } },
  };
  const controller = createDebuggerController(api, { onStateChanged: () => changes.push(controller.isPaused()) });
  const send = (tabId = 1) => controller.cdp(tabId, 'Input.insertText', { text: 'hello' });
  function disconnect(tabId, reason) {
    connected.delete(tabId);
    if (reason) return onDetach({ tabId }, reason);
  }
  return { controller, connected, stored, changes, calls, send, disconnect };
}

const sendCall = tabId => ['send', tabId, 'Input.insertText', { text: 'hello' }];

test('a late startup read preserves an explicitly set pause state', async () => {
  const read = Promise.withResolvers();
  const { controller, stored, changes } = fixture({ read: read.promise });
  await controller.setPaused(true);
  read.resolve({ paused: false });
  await read.promise;
  assert.equal(controller.isPaused(), true);
  assert.equal(stored.paused, true);
  assert.deepEqual(changes, [true]);
});

test('rapid resume serializes writes and new attachments wait for the earlier detach', async () => {
  const write = gate(), detach = gate();
  const { controller, connected, stored, changes, calls, send } = fixture({
    beforeWrite: paused => paused && write.wait(),
    beforeDetach: () => detach.wait(),
  });
  await send();
  calls.length = 0;

  const pause = controller.setPaused(true);
  await write.entered;
  const resume = controller.setPaused(false);
  const command = send(2);
  assert.equal(controller.isPaused(), false);
  assert.deepEqual(calls, [['write', true]]);

  write.release();
  await detach.entered;
  assert.deepEqual(calls, [['write', true], ['detach', 1]]);
  detach.release();
  await Promise.all([pause, resume, command]);
  assert.deepEqual(calls, [['write', true], ['detach', 1], ['write', false], ['attach', 2], sendCall(2)]);
  assert.deepEqual([...connected], [2]);
  assert.equal(stored.paused, false);
  assert.deepEqual(changes, [true, false]);
});

test('pausing during attachment detaches the tab before rejecting without dispatch', async () => {
  const attach = gate();
  const { controller, connected, calls, send } = fixture({ beforeAttach: () => attach.wait() });
  const command = assert.rejects(send(), pausedError);
  await attach.entered;
  const pause = controller.setPaused(true);
  attach.release();
  await Promise.all([pause, command]);
  assert.deepEqual(calls, [['attach', 1], ['write', true], ['detach', 1]]);
  assert.equal(connected.size, 0);
  assert.deepEqual(controller.attachedTabs(), []);
});

test('a command interrupted by pause stays canceled when resume arrives during attachment', async () => {
  const attach = gate();
  const { controller, connected, calls, send } = fixture({ beforeAttach: () => attach.wait() });
  const interrupted = assert.rejects(send(), pausedError);
  await attach.entered;
  const pause = controller.setPaused(true);
  const resume = controller.setPaused(false);
  const resumed = send();
  attach.release();
  await Promise.all([interrupted, pause, resume, resumed]);
  assert.deepEqual(calls, [['attach', 1], ['write', true], ['detach', 1], ['write', false], ['attach', 1], sendCall(1)]);
  assert.deepEqual([...connected], [1]);
});

test('aborting during attachment retains the attachment and skips dispatch', async () => {
  const attach = gate();
  const { controller, calls, send } = fixture({ beforeAttach: () => attach.wait() });
  const abort = new AbortController(), reason = new Error('canceled');
  controller.setSignal(abort.signal);
  const command = assert.rejects(send(), error => error === reason);
  await attach.entered;
  abort.abort(reason);
  controller.setSignal(undefined);
  attach.release();
  await command;
  assert.deepEqual(calls, [['attach', 1]]);
  assert.deepEqual(controller.attachedTabs(), [1]);
  assert.deepEqual(await send(), { tabId: 1 });
  assert.deepEqual(calls, [['attach', 1], sendCall(1)]);
});

test('a stale cached attachment is repaired before retrying the undispatched command', async () => {
  const { calls, send, disconnect } = fixture();
  await send();
  disconnect(1);
  calls.length = 0;
  assert.deepEqual(await send(), { tabId: 1 });
  assert.deepEqual(calls, [sendCall(1), ['attach', 1], sendCall(1)]);
});

test('a not-attached error after reattaching clears the cache and ends the retry', async () => {
  let dropBeforeDispatch = false;
  const { controller, calls, send, disconnect } = fixture({
    beforeSend: tabId => { if (dropBeforeDispatch) disconnect(tabId); },
  });
  await send();
  dropBeforeDispatch = true;
  calls.length = 0;
  await assert.rejects(send(), /not attached/);
  assert.deepEqual(calls, [sendCall(1), ['attach', 1], sendCall(1)]);
  assert.deepEqual(controller.attachedTabs(), []);
});

test('pause prevents reattachment after a stale cached command fails', async () => {
  const command = gate();
  let block = false;
  const { controller, calls, send, disconnect } = fixture({ beforeSend: () => block && command.wait() });
  await send();
  disconnect(1);
  block = true;
  calls.length = 0;
  const rejected = assert.rejects(send(), pausedError);
  await command.entered;
  const pause = controller.setPaused(true);
  command.release();
  await Promise.all([pause, rejected]);
  assert.deepEqual(calls.filter(([action]) => action === 'attach' || action === 'send'), [sendCall(1)]);
});

test('abort prevents reattachment after a stale cached command fails', async () => {
  const command = gate();
  let block = false;
  const { controller, calls, send, disconnect } = fixture({ beforeSend: () => block && command.wait() });
  await send();
  disconnect(1);
  block = true;
  calls.length = 0;
  const abort = new AbortController(), reason = new Error('canceled');
  controller.setSignal(abort.signal);
  const rejected = assert.rejects(send(), error => error === reason);
  await command.entered;
  abort.abort(reason);
  command.release();
  await rejected;
  assert.deepEqual(calls, [sendCall(1)]);
  assert.deepEqual(controller.attachedTabs(), []);
});

test('a detach during command handling clears the cache without replaying the command', async () => {
  let fail = false;
  const detachment = new Error('Detached while handling command.');
  const { controller, calls, send, disconnect } = fixture({
    beforeSend(tabId) {
      if (!fail) return;
      disconnect(tabId);
      throw detachment;
    },
  });
  await send();
  fail = true;
  calls.length = 0;
  await assert.rejects(send(), error => error === detachment);
  assert.deepEqual(calls, [sendCall(1)]);
  assert.deepEqual(controller.attachedTabs(), []);
  fail = false;
  await send();
  assert.deepEqual(calls, [sendCall(1), ['attach', 1], sendCall(1)]);
});

test('dismissing the debugger prompt pauses operations and detaches remaining tabs', async () => {
  const { controller, connected, stored, changes, calls, send, disconnect } = fixture();
  await send();
  await send(2);
  connected.add(3);
  calls.length = 0;
  await disconnect(1, 'canceled_by_user');
  assert.equal(controller.isPaused(), true);
  assert.equal(stored.paused, true);
  assert.deepEqual(changes, [true]);
  assert.deepEqual(calls, [['write', true], ['detach', 2], ['detach', 3]]);
  assert.equal(connected.size, 0);
  await assert.rejects(send(), pausedError);
});
