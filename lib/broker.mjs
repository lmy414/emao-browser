import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { WebSocketServer, WebSocket } from 'ws';
import { stateDirectory } from './paths.mjs';
import { fileType } from './files.mjs';
import { createSpendGuard } from './spend-guard.mjs';
import { runBatch } from './batch.mjs';
import { createAgentSessions } from './agent-sessions.mjs';

const equal = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const originAllowed = value => !value || /^(chrome-extension:\/\/[a-p]{32}|moz-extension:\/\/[a-f0-9-]+)$/.test(value);
const browserIdPattern = /^(chromium:[a-f0-9-]{36}|firefox:[a-f0-9-]{36}:[a-zA-Z0-9_-]{1,48}|camoufox:[a-zA-Z0-9_-]{1,48}:[a-zA-Z0-9_-]{1,48})$/;
const adapterNames = { chromium: 'Chromium', firefox: 'Firefox', camoufox: 'Camoufox' };
const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(body)); };
export const MANAGEMENT = new Set(['setPaused', 'reload_extension']);

export async function createBroker({ stateDir = stateDirectory(), port = 0, persist = true } = {}) {
  await fs.mkdir(stateDir, { recursive: true });
  let lock;
  if (persist) {
    const lockFile = path.join(stateDir, 'broker.lock');
    try { lock = await fs.open(lockFile, 'wx'); }
    catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const pid = Number(await fs.readFile(lockFile, 'utf8'));
      let alive = false; try { process.kill(pid, 0); alive = true; } catch (err) { alive = err.code === 'EPERM'; }
      if (alive) throw Error('浏览器服务已在运行，或正在启动。');
      await fs.unlink(lockFile); lock = await fs.open(lockFile, 'wx');
    }
    await lock.writeFile(String(process.pid)); await lock.close();
  }
  const token = crypto.randomBytes(32).toString('hex');
  const browsers = new Map(), pending = new Map(), queues = new Map(), clients = new Set();
  const spendGuard = createSpendGuard();
  let closing = false;
  const wss = new WebSocketServer({ noServer: true, maxPayload: 32 * 1024 * 1024 });
  const send = (ws, value) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(value)); };
  const taskScopes = new Map(), activeActions = new Map();
  const taskKey = (id, params) => JSON.stringify([id, params.sessionId, params.taskId || 'default']);
  const stopActions = (sessionId, key) => {
    for (const op of activeActions.values()) {
      if (op.sessionId === sessionId && (!key || op.key === key)) op.controller.abort();
    }
  };
  const sessions = createAgentSessions({ stateDir, emit(event) {
    for (const peer of wss.clients) {
      if (peer.subscriptions?.has(event.sessionId)) send(peer, { event });
    }
  } });
  function call(b, args, signal) {
    return new Promise((resolve, reject) => {
      if (b.ws.readyState !== WebSocket.OPEN) return reject(Error('浏览器已断开，请重新 browsers/list_pages。'));
      const id = crypto.randomUUID();
      const clean = () => { clearTimeout(timer); pending.delete(id); signal?.removeEventListener('abort', abort); };
      const fail = e => { clean(); reject(e); };
      const abort = () => { send(b.ws, { type: 'cancel', id }); fail(Error('操作已取消；已经发生的修改不会撤销，请核对页面后继续。')); };
      const budget = /download/.test(args.action) ? 315000 : ['new_page','open','navigate','reload'].includes(args.action) ? 60000 : 20000;
      const timer = setTimeout(() => { send(b.ws, { type: 'cancel', id }); fail(Error('浏览器操作超时；动作可能已发生，请重新读取页面，禁止盲目重放。')); }, Math.min(630000, Math.max(budget, Number(args.timeout || 0) + 15000)));
      pending.set(id, { ws: b.ws, resolve: v => { clean(); resolve(v); }, reject: fail });
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) return abort();
      send(b.ws, { type: 'request', id, args });
    });
  }
  async function connected() { return [...browsers.values()].filter(b => b.ws.readyState === WebSocket.OPEN); }
  const publicBrowser = b => ({ id: b.id, adapter: b.adapter, name: b.name, identity: b.state?.identity || 'default', paused: Boolean(b.state?.paused), capabilities: b.capabilities || b.state?.capabilities,
    ...(b.state?.settings && { settings: b.state.settings }), ...(b.state?.features && { features: b.state.features }) });
  const inventory = () => ({ type: 'inventory', browsers: [...browsers.values()].filter(b => b.ws.readyState === WebSocket.OPEN).map(publicBrowser) });
  const publishInventory = () => { const state = inventory(); for (const ws of clients) send(ws, state); };
  async function serial(id, fn, signal) {
    const old = queues.get(id) || Promise.resolve();
    const next = old.catch(() => {}).then(() => { if (signal?.aborted) throw Error('排队的操作已取消。'); return fn(); });
    queues.set(id, next);
    try { return await next; } finally { if (queues.get(id) === next) queues.delete(id); }
  }
  async function perform(body, signal) {
    const { action, browserId: requested, ...params } = body;
    const bound = sessions.get(params.sessionId)?.browserId;
    const browserId = requested || bound;
    if (!action || typeof action !== 'string') throw Error('缺少 action。');
    const all = await connected();
    if (action === 'browsers') return { browsers: all.map(publicBrowser) };
    if (bound && requested && bound !== requested) throw Error('会话已关联其他浏览器身份。');
    if (action === 'status' && !browserId) return { service: 'emao-browser', protocolVersion: 1, browsers: all.map(publicBrowser) };
    let b = browserId ? all.find(b => b.id === browserId) : all.length === 1 ? all[0] : undefined;
    if (!b) throw Error(browserId ? `浏览器 ${browserId} 未连接。请重新 browsers。` : all.length ? '有多个浏览器，请先 browsers 并指定 browserId。' : '没有浏览器连接。请加载独立浏览器扩展或启动新的 Camoufox。');
    if (action === 'bind') return publicBrowser(b);
    const key = taskKey(b.id, params);
    if (action === 'task_pause') {
      if (typeof params.paused !== 'boolean') throw Error('task_pause 需要明确指定 paused。');
      if (params.paused) stopActions(params.sessionId, key);
    }
    const controller = new AbortController();
    if (params.sessionId && !action.startsWith('task_')) {
      activeActions.set(controller, { key, sessionId: params.sessionId, controller });
      signal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
    }
    return serial(b.id, async () => {
      if (action === 'batch') {
        const result = await runBatch({ action, ...params }, step => execute(b, step, signal), signal);
        return { ...result, browserId: b.id };
      }
      return execute(b, { action, ...params }, signal);
    }, signal).finally(() => activeActions.delete(controller));
  }
  async function execute(b, { action, ...params }, signal) {
      signal?.throwIfAborted();
      const scope = { browserId: b.id, sessionId: params.sessionId, taskId: params.taskId || 'default' };
      const key = JSON.stringify(scope);
      if (params.sessionId && !['status', 'list_pages', 'tabs', 'task_touch', 'task_cleanup'].includes(action)) {
        taskScopes.set(key, { ...scope, last: Date.now() });
      }
      let args = { action, ...params };
      if (action === 'click') {
        const { click, confirmation } = await spendGuard.check(b, args, target => call(b, target, signal));
        if (confirmation) {
          if (params.sessionId && b.capabilities?.includes('task_touch')) {
            await call(b, { ...scope, action: 'task_touch', waiting: true, waitMs: confirmation.expiresInSeconds * 1000 }, signal);
          }
          return { ...confirmation, browserId: b.id };
        }
        args = click;
      }
      if (action === 'upload') {
        const chromium = b.adapter === 'chromium';
        if (!chromium && params.mode !== undefined && params.mode !== 'input') {
          throw Error(`${adapterNames[b.adapter]} 上传仅支持 input 模式。cdp 和 drop 仅用于 Chromium。`);
        }
        const files = (params.files || []).map(f => path.resolve(f));
        let total = 0;
        for (const file of files) { const stat = await fs.stat(file); if (!stat.isFile()) throw Error('上传目标不是文件。'); total += stat.size; }
        if (params.mode !== 'cdp' && total > 16 * 1024 * 1024) throw Error(`单次内容上传超过 16 MiB，请分批${chromium ? '或使用 cdp' : ''}。`);
        if (chromium) {
          args.paths = files;
          args.files = params.mode === 'cdp' ? files : await Promise.all(files.map(async f => ({ name: path.basename(f), type: fileType(f), data: (await fs.readFile(f)).toString('base64') })));
        } else {
          args.filesData = await Promise.all(files.map(async f => ({ name: path.basename(f), localPath: f, mimeType: fileType(f), data: (await fs.readFile(f)).toString('base64') })));
          delete args.files;
        }
      }
      let result = await call(b, args, signal);
      if (action === 'task_end' || action === 'task_cleanup') taskScopes.delete(key);
      const destination = params.saveTo || params.saveAs;
      if (action === 'screenshot' && (result.data || result.image)) {
        const file = destination ? path.resolve(destination) : path.join(stateDir, 'screenshots', `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.png`);
        await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, Buffer.from(result.data || result.image, 'base64'), { flag: 'wx' });
        const { data, image, ...metadata } = result; result = { ...metadata, file };
      }
      if (['download', 'download_url'].includes(action) && result.filename && destination) {
        const target = path.resolve(destination); await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.copyFile(result.filename, target, 1); result = { ...result, savedAs: target };
      }
      return { ...result, browserId: b.id };
  }
  // Run cleanup inside the identity queue. A long upload or a batched action
  // must finish before the extension can reclaim any of its tabs.
  async function sweep(b) {
    if (!b.capabilities?.includes('task_cleanup') || b.state?.paused) return;
    await serial(b.id, async () => {
      for (const [key, scope] of taskScopes) {
        if (scope.browserId !== b.id) continue;
        if (sessions.get(scope.sessionId)?.running) {
          await call(b, { action: 'task_touch', sessionId: scope.sessionId, taskId: scope.taskId });
          scope.last = Date.now();
        } else if (Date.now() - scope.last > 900000) taskScopes.delete(key);
      }
      await call(b, { action: 'task_cleanup', idleOnly: true });
    });
  }
  const cleanup = setInterval(() => {
    const attached = new Set([...wss.clients].flatMap(ws => [...(ws.subscriptions || [])]));
    void sessions.releaseIdle(attached).catch(() => {});
    for (const b of browsers.values()) if (!queues.has(b.id)) void sweep(b).catch(() => {});
  }, 60000);
  cleanup.unref();

  async function agentRequest(ws, method, params) {
    if (method === 'pages') {
      const result = await perform({ action: 'list_pages', browserId: params.browserId });
      for (const page of result.pages) page.sessions = sessions.associated(result.browserId, page);
      return result;
    }
    if (method === 'task') {
      const { action, sessionId, taskId, pageId, paused, browserId } = params;
      if (!sessionId || !browserId || !['task_keep', 'task_pause', 'task_cleanup'].includes(action)) throw Error('无效任务操作。');
      return perform({ action, browserId, sessionId, taskId, pageId, paused });
    }
    if (ws.extension && params.mcpServers !== undefined) throw Error('扩展无法配置本机命令。');
    if (method === 'detach') {
      ws.subscriptions.delete(params.sessionId);
      return {};
    }
    if (!['agents', 'sessions', 'new', 'join', 'organize', 'preview'].includes(method) && !ws.subscriptions.has(params.sessionId)) {
      throw Error('请先连接此会话。');
    }
    if (method === 'cancel') stopActions(params.sessionId);
    const result = await sessions.request(method, params);
    if (method === 'new' || method === 'join') {
      if (ws.extension) ws.subscriptions.clear();
      ws.subscriptions.add(result.sessionId);
    }
    return result;
  }
  const server = http.createServer(async (req, res) => {
    if (!equal(req.headers.authorization, `Bearer ${token}`) || !originAllowed(req.headers.origin)) return json(res, 403, { ok: false, error: '连接未授权。' });
    if (req.url === '/health' && req.method === 'GET') return json(res, 200, { service: 'emao-browser', protocolVersion: 1, pid: process.pid, agentProtocol: 1, features: ['client-autoconnect'], clients: clients.size, pendingRequests: pending.size, busy: sessions.busy() || queues.size > 0 });
    if (req.url === '/shutdown' && req.method === 'POST') { json(res, 200, { ok: true }); setTimeout(() => close(), 50); return; }
    if (req.url !== '/api/browser' || req.method !== 'POST') return json(res, 404, { ok: false, error: '未知接口。' });
    const controller = new AbortController();
    res.on('close', () => { if (!res.writableEnded) controller.abort(); });
    try {
      const chunks = []; let bytes = 0;
      for await (const chunk of req) { bytes += chunk.length; if (bytes > 24 * 1024 * 1024) throw Error('请求超过 24 MiB。'); chunks.push(chunk); }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const result = await perform(body, controller.signal); if (!res.destroyed) json(res, 200, { ok: true, result });
    } catch (e) { if (!res.destroyed) json(res, 400, { ok: false, error: e.message, code: e.code }); }
  });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (!['/ws/browser','/ws/client','/ws/agent'].includes(url.pathname) || !equal(url.searchParams.get('token'), token) || !originAllowed(req.headers.origin)) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
    wss.handleUpgrade(req, socket, head, ws => { ws.role = url.pathname.slice(4); ws.extension = !!req.headers.origin; wss.emit('connection', ws); });
  });
  wss.on('connection', ws => {
    if (ws.role === 'agent') {
      ws.subscriptions = new Set();
      ws.on('error', () => {});
      ws.on('message', raw => {
        let m;
        try { m = JSON.parse(raw.toString()); } catch { ws.close(1008, 'Invalid message'); return; }
        if (!m || typeof m.id !== 'string' || typeof m.method !== 'string') { ws.close(1008, 'Invalid request'); return; }
        agentRequest(ws, m.method, m.params ?? {}).then(
          result => send(ws, { id: m.id, result }),
          error => send(ws, { id: m.id, error: error.message }),
        );
      });
      return;
    }
    if (ws.role === 'client') {
      clients.add(ws); send(ws, inventory());
      ws.on('message', raw => {
        try { const m = JSON.parse(raw.toString()); if (m.type === 'ping') send(ws, { type: 'pong' }); }
        catch { ws.close(1008, 'Invalid message'); }
      });
      ws.on('close', () => clients.delete(ws)); ws.on('error', () => {}); return;
    }
    let browser;
    const helloTimer = setTimeout(() => ws.close(1008, 'Missing hello'), 5000);
    ws.on('message', raw => {
      try {
        const m = JSON.parse(raw.toString());
        if (m.type === 'hello' && !browser) {
          if (typeof m.browserId !== 'string' || !browserIdPattern.test(m.browserId) || browsers.has(m.browserId)) return ws.close(1008, 'Invalid or duplicate browser');
          const adapter = m.browserId.split(':', 1)[0];
          clearTimeout(helloTimer); browser = { id: m.browserId, adapter, name: String(m.name || adapterNames[adapter]).slice(0, 100), ws, state: m.state, capabilities: m.capabilities };
          browsers.set(browser.id, browser); send(ws, { type: 'ready' }); publishInventory();
          if (m.preheat) void sessions.request('warm', { browserId: browser.id, agentId: m.defaultAgent, disabledAgents: m.disabledAgents }).catch(() => {});
        } else if (m.type === 'preheat' && browser) {
          void sessions.request('warm', { browserId: browser.id, agentId: m.defaultAgent, disabledAgents: m.disabledAgents }).catch(() => {});
        } else if (m.type === 'result' && browser) { const p = pending.get(m.id); if (p?.ws === ws) m.ok ? p.resolve(m.result) : p.reject(Error(m.error)); }
        else if (m.type === 'state' && browser) { browser.state = m.state; if(typeof m.state?.displayName==='string')browser.name=m.state.displayName.slice(0,100); publishInventory(); }
        else if (m.type === 'ping') send(ws, { type: 'pong' });
      } catch { ws.close(1008, 'Invalid message'); }
    });
    ws.on('close', () => { clearTimeout(helloTimer); if (browser && browsers.get(browser.id) === browser) { browsers.delete(browser.id); sessions.forgetBrowser(browser.id); publishInventory(); } for (const p of [...pending.values()]) if (p.ws === ws) p.reject(Error('浏览器连接中断；动作可能已发生，请重新读取状态。')); });
    ws.on('error', () => {});
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  const connection = { port: server.address().port, token, pid: process.pid, protocolVersion: 1 };
  if (persist) {
    const temp = path.join(stateDir, `endpoint-${process.pid}.tmp`); await fs.writeFile(temp, JSON.stringify(connection), { mode: 0o600 }); await fs.rename(temp, path.join(stateDir, 'endpoint.json'));
  }
  async function close() {
    if (closing) return; closing = true;
    spendGuard.close();
    clearInterval(cleanup);
    for (const p of [...pending.values()]) p.reject(Error('浏览器服务已关闭。'));
    for (const ws of wss.clients) ws.terminate();
    await sessions.close();
    await new Promise(resolve => server.close(resolve)); wss.close();
    if (persist) {
      const endpointFile = path.join(stateDir, 'endpoint.json');
      try { const own = JSON.parse(await fs.readFile(endpointFile, 'utf8')); if (own.token === token) await fs.unlink(endpointFile); } catch {}
      await fs.unlink(path.join(stateDir, 'broker.lock')).catch(() => {});
    }
  }
  return { ...connection, perform, close, pending, server };
}
