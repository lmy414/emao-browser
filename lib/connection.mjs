import WebSocket from 'ws';
import { ensureBroker } from './client.mjs';

// Constructing the connection is inert until the caller starts it.
export function createBrowserConnection({ discover = ensureBroker, onState = () => {}, retryMs = 1500 } = {}) {
  let active = false, generation = 0, socket, retry, heartbeat;
  let state = { phase: 'idle', browsers: [] };
  const waiters = new Set();
  function update(next) {
    state = next; onState(state);
    if (state.phase === 'connected') for (const resolve of [...waiters]) resolve(state);
  }
  function reconnect(run) {
    if (!active || run !== generation) return;
    clearTimeout(retry); retry = setTimeout(() => connect(run), retryMs); retry.unref?.();
  }
  async function connect(run) {
    if (!active || run !== generation) return;
    update({ phase: 'connecting', browsers: [] });
    try {
      const endpoint = await discover();
      if (!active || run !== generation) return;
      const ws = new WebSocket(`ws://127.0.0.1:${endpoint.port}/ws/client?token=${endpoint.token}`, { handshakeTimeout: 5000 });
      socket = ws; let lastMessage = Date.now(), pingTimer;
      ws.on('open', () => {
        if (!active || run !== generation) return ws.close();
        pingTimer = setInterval(() => {
          if (Date.now() - lastMessage > 60000) return ws.terminate();
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ping' }));
        }, 15000); heartbeat = pingTimer; heartbeat.unref?.();
      });
      ws.on('message', raw => {
        if (!active || run !== generation) return;
        lastMessage = Date.now();
        try {
          const value = JSON.parse(raw.toString());
          if (value.type === 'inventory' && Array.isArray(value.browsers)) update({ phase: 'connected', browsers: value.browsers });
        } catch { ws.close(1008, 'Invalid inventory'); }
      });
      ws.on('error', () => {});
      ws.on('close', () => {
        clearInterval(pingTimer); if (heartbeat === pingTimer) heartbeat = undefined;
        if (!active || run !== generation) return;
        if (socket === ws) socket = undefined;
        update({ phase: 'disconnected', browsers: [] }); reconnect(run);
      });
    } catch (e) {
      if (!active || run !== generation) return;
      update({ phase: 'disconnected', browsers: [], error: e.message }); reconnect(run);
    }
  }
  return {
    start() { if (active) return; active = true; connect(++generation); },
    stop() {
      active = false; generation++; clearTimeout(retry); clearInterval(heartbeat);
      socket?.terminate(); socket = undefined;
      for (const resolve of [...waiters]) resolve({ phase: 'stopped', browsers: [] });
      state = { phase: 'stopped', browsers: [] };
    },
    snapshot() { return state; },
    whenReady(timeoutMs = 1500) {
      if (state.phase === 'connected') return Promise.resolve(state);
      return new Promise(resolve => {
        const finish = value => { clearTimeout(timer); waiters.delete(finish); resolve(value); };
        const timer = setTimeout(() => finish(state), timeoutMs); timer.unref?.(); waiters.add(finish);
      });
    },
  };
}
