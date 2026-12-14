// Shared by the local stdio proxy and the extension side panel. A disconnect
// never resends a prompt: a turn may be running even if its reply was lost.
export function agentChannel(discover, { reconnect = false, Socket = globalThis.WebSocket } = {}) {
  const observers = new Set(), pending = new Map();
  let current, opening, timer, closed = false, connectedBefore = false;
  const notify = event => { for (const fn of observers) fn(event); };
  function schedule() {
    if (!closed && reconnect && !timer) timer = setTimeout(() => {
      timer = null;
      void connect().catch(schedule);
    }, 1800);
  }
  async function connect() {
    if (closed) throw Error('会话通道已关闭。');
    if (current?.readyState === 1) return current;
    if (opening) return opening;
    opening = (async () => {
      const { port, token } = await discover();
      if (!Number.isInteger(port) || !/^[a-f0-9]{64}$/.test(token)) throw Error('本机服务连接信息无效。');
      if (closed) throw Error('会话通道已关闭。');
      const ws = new Socket(`ws://127.0.0.1:${port}/ws/agent?token=${token}`);
      current = ws;
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => ws.close(), 8000);
        ws.onopen = () => {
          clearTimeout(timeout);
          resolve(ws);
          if (connectedBefore) notify({ type: 'reconnect' });
          connectedBefore = true;
        };
        ws.onmessage = e => {
          let m;
          try { m = JSON.parse(e.data); } catch { ws.close(); return; }
          if (m.event) return notify(m.event);
          const item = pending.get(m.id);
          if (!item) return;
          pending.delete(m.id);
          if (m.error) item.reject(Error(m.error)); else item.resolve(m.result);
        };
        ws.onerror = () => {};
        ws.onclose = () => {
          clearTimeout(timeout);
          const err = Error('本机 Agent 连接中断。请检查服务版本，重新连接后核对进度。');
          reject(err);
          if (current !== ws) return;
          current = null;
          for (const item of pending.values()) item.reject(err);
          pending.clear();
          if (!closed) notify({ type: 'disconnect' });
          schedule();
        };
      });
    })();
    try { return await opening; } catch (error) { schedule(); throw error; } finally { opening = null; }
  }
  async function request(method, params = {}) {
    const ws = await connect();
    if (ws.readyState !== 1) throw Error('本机 Agent 未连接。');
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      try { ws.send(JSON.stringify({ id, method, params })); }
      catch (e) { pending.delete(id); reject(e); }
    });
  }
  return {
    request, connect,
    subscribe(fn) { observers.add(fn); return () => observers.delete(fn); },
    close() { closed = true; clearTimeout(timer); current?.close(); },
  };
}
