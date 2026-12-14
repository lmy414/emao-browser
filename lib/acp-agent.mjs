import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Readable, Writable } from 'node:stream';
import { AGENT_METHODS, CLIENT_METHODS, PROTOCOL_VERSION, RequestError, client, ndJsonStream } from '@agentclientprotocol/sdk';

// Upstream ACP client. Spawns an agent executable, speaks ACP v1 over stdio with the
// official SDK, and exposes the native ACP results. Nothing here writes agent output
// anywhere: stderr is drained and redacted, and the client never enables fs/terminal.

const DEFAULT_STARTUP_TIMEOUT_MS = 30000;
const DEFAULT_CLOSE_GRACE_MS = 2000;
const MAX_STDERR_LINE = 8192;
const DEFAULT_CLIENT_CAPABILITIES = { fs: { readTextFile: false, writeTextFile: false }, terminal: false };
const CANCELLED_PERMISSION = { outcome: { outcome: 'cancelled' } };
const SECRET_PATTERNS = [
  [/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{8,}/g, '[redacted]'],
  [/\bgh[pousr]_[A-Za-z0-9]{16,}/g, '[redacted]'],
  [/\bxox[abopsr]-[A-Za-z0-9-]{10,}/g, '[redacted]'],
  [/\bAKIA[0-9A-Z]{16}\b/g, '[redacted]'],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g, '[redacted]'],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [redacted]'],
  [/((?:api[_-]?key|apikey|access[_-]?token|auth[_-]?token|token|secret|password|passwd|authorization|credential|cookie|session[_-]?key)["']?\s*[:=]\s*["']?)([^\s"',;]+)/gi, '$1[redacted]'],
  [/\b[A-Za-z0-9_-]{40,}\b/g, '[redacted]'],
];

export class AcpAgentError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'AcpAgentError';
    this.code = code;
  }
}
const acpError = (code, message, options) => new AcpAgentError(code, message, options);
const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const rawParams = params => params;
const packageVersion = () => {
  try { return createRequire(import.meta.url)('../package.json').version || '0.0.0'; }
  catch { return '0.0.0'; }
};

// Every child this module starts is killed when the host process exits.
const liveChildren = new Set();
let exitHookInstalled = false;
function killNow(child) {
  try { child.kill('SIGKILL'); } catch { /* already gone */ }
  if (process.platform === 'win32' && child.pid) {
    try { spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); } catch { /* best effort */ }
  }
}
function trackChild(child) {
  if (!exitHookInstalled) {
    exitHookInstalled = true;
    process.once('exit', () => { for (const live of liveChildren) killNow(live); });
  }
  liveChildren.add(child);
}

function createRedactor(env) {
  const literals = Object.values(env ?? {})
    .filter(value => typeof value === 'string' && value.length >= 4)
    .sort((a, b) => b.length - a.length);
  return text => {
    let out = text;
    for (const secret of literals) out = out.split(secret).join('[redacted]');
    for (const [pattern, replacement] of SECRET_PATTERNS) out = out.replace(pattern, replacement);
    return out;
  };
}

function withTimeout(promise, ms, makeError) {
  promise.catch(() => {});
  let timer;
  const guard = new Promise((_, reject) => { timer = setTimeout(() => reject(makeError()), ms); timer.unref?.(); });
  return Promise.race([promise, guard]).finally(() => clearTimeout(timer));
}

function cancelledWhenAborted(signal) {
  if (!signal || signal.aborted) return Promise.resolve(CANCELLED_PERMISSION);
  return new Promise(resolve => { signal.addEventListener('abort', () => resolve(CANCELLED_PERMISSION), { once: true }); });
}

/**
 * Starts an ACP agent process and completes the `initialize` handshake.
 *
 * @param {object} options
 * @param {string} options.command Executable path, spawned with `shell: false`.
 * @param {string[]} [options.args]
 * @param {string} [options.cwd] Working directory of the agent process.
 * @param {Record<string, string>} [options.env] Added to the inherited environment.
 * @param {(params: object) => unknown} [options.onUpdate] Receives complete `session/update` params.
 * @param {(params: object) => unknown} [options.onPermission] Returns the ACP permission response.
 * @param {(error: Error) => void} [options.onExit] Called once when the agent disconnects unexpectedly.
 * @param {number} [options.startupTimeoutMs]
 * @param {number} [options.closeGraceMs]
 * @param {object} [options.clientInfo]
 * @param {object} [options.clientCapabilities]
 * @param {boolean} [options.inheritEnv]
 * @param {(line: string) => void} [options.onStderr] Receives redacted stderr lines.
 */
export async function connectAgent(options = {}) {
  const {
    command, args = [], cwd, env = {}, onUpdate, onPermission, onExit,
    startupTimeoutMs = DEFAULT_STARTUP_TIMEOUT_MS, closeGraceMs = DEFAULT_CLOSE_GRACE_MS,
    clientInfo, clientCapabilities, inheritEnv = true, onStderr,
  } = options ?? {};
  if (typeof command !== 'string' || command.trim() === '') throw acpError('ACP_INVALID_ARGUMENT', 'command must be a non-empty executable path');
  if (!Array.isArray(args) || args.some(arg => typeof arg !== 'string')) throw acpError('ACP_INVALID_ARGUMENT', 'args must be an array of strings');
  if (cwd !== undefined && (typeof cwd !== 'string' || cwd === '')) throw acpError('ACP_INVALID_ARGUMENT', 'cwd must be a non-empty path');
  for (const [name, value] of [['onUpdate', onUpdate], ['onPermission', onPermission], ['onExit', onExit], ['onStderr', onStderr]]) {
    if (value !== undefined && typeof value !== 'function') throw acpError('ACP_INVALID_ARGUMENT', `${name} must be a function`);
  }
  if (!Number.isFinite(startupTimeoutMs) || startupTimeoutMs <= 0) throw acpError('ACP_INVALID_ARGUMENT', 'startupTimeoutMs must be a positive number');
  if (!Number.isFinite(closeGraceMs) || closeGraceMs < 0) throw acpError('ACP_INVALID_ARGUMENT', 'closeGraceMs must be a non-negative number');

  const childEnv = {};
  if (inheritEnv) Object.assign(childEnv, process.env);
  for (const [key, value] of Object.entries(env ?? {})) if (value !== undefined && value !== null) childEnv[key] = String(value);

  const child = spawn(command, args, {
    cwd: cwd ?? process.cwd(), env: childEnv, shell: false, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
  });
  trackChild(child);

  let connection = null;
  let ready = false, intentional = false, disconnected = false, exitNotified = false, exited = null;
  let updateChain = Promise.resolve();
  let terminatePromise = null, closePromise = null, forceTimer = null;
  const exitWaiters = new Set();
  let resolveClosed;
  const closed = new Promise(resolve => { resolveClosed = resolve; });
  const startupTimeout = () => acpError('ACP_STARTUP_TIMEOUT', `agent did not complete initialize within ${startupTimeoutMs}ms`);

  const waitForExit = ms => {
    if (exited) return Promise.resolve();
    return new Promise(resolve => {
      const finish = () => { clearTimeout(timer); exitWaiters.delete(finish); resolve(); };
      const timer = setTimeout(finish, ms);
      timer.unref?.();
      exitWaiters.add(finish);
    });
  };
  function disconnect(reason) {
    if (disconnected) return;
    disconnected = true;
    clearTimeout(forceTimer);
    const finish = () => {
      const error = exited
        ? acpError('ACP_AGENT_EXITED', `agent exited (code ${exited.code ?? 'none'}, signal ${exited.signal ?? 'none'})`)
        : (reason instanceof Error ? reason : acpError('ACP_CLOSED', 'agent connection closed'));
      try { connection?.close(error); } catch { /* already closed */ }
      resolveClosed();
      if (!intentional && ready && !exitNotified) {
        exitNotified = true;
        try { onExit?.(error); } catch { /* a listener must not break teardown */ }
      }
      if (!intentional) void terminate();
    };
    // A closed pipe usually means the process is on its way out; give it a moment so the
    // reported exit status is the real one.
    if (exited) finish(); else void waitForExit(250).then(finish);
  }
  function terminate() {
    terminatePromise ??= (async () => {
      if (!child.pid) { liveChildren.delete(child); return; }
      try { child.stdin?.end(); } catch { /* already closed */ }
      if (!exited) {
        await waitForExit(closeGraceMs);
        if (!exited) { try { child.kill('SIGTERM'); } catch { /* already gone */ } await waitForExit(Math.max(50, Math.ceil(closeGraceMs / 2))); }
        if (!exited) { killNow(child); await waitForExit(1000); }
      }
      for (const stream of [child.stdin, child.stdout, child.stderr]) { try { stream?.destroy(); } catch { /* already closed */ } }
      liveChildren.delete(child);
    })();
    return terminatePromise;
  }

  const spawned = new Promise((resolve, reject) => {
    child.once('spawn', resolve);
    child.once('error', error => reject(acpError('ACP_SPAWN_FAILED', `failed to start agent: ${error.message}`, { cause: error })));
  });
  spawned.catch(() => {});
  child.on('error', error => disconnect(acpError('ACP_AGENT_EXITED', `agent process failed: ${error.message}`, { cause: error })));
  child.once('exit', (code, signal) => {
    exited = { code, signal };
    for (const waiter of [...exitWaiters]) waiter();
    // Trailing output may still be buffered, so wait for the pipes before declaring the agent gone.
    forceTimer = setTimeout(() => disconnect(), 500);
    forceTimer.unref?.();
  });
  child.once('close', () => disconnect());
  for (const stream of [child.stdin, child.stdout, child.stderr]) stream?.on('error', () => {});

  const redact = createRedactor(env);
  let stderrPending = '';
  child.stderr?.setEncoding('utf8');
  child.stderr?.on('data', chunk => {
    if (typeof onStderr !== 'function') return;
    stderrPending += chunk;
    const lines = stderrPending.split('\n');
    stderrPending = lines.pop() ?? '';
    if (stderrPending.length > MAX_STDERR_LINE) { lines.push(stderrPending); stderrPending = ''; }
    for (const line of lines) { try { onStderr(redact(line)); } catch { /* a listener must not break the agent */ } }
  });

  try {
    await withTimeout(spawned, startupTimeoutMs, startupTimeout);
  } catch (error) {
    intentional = true;
    disconnect(error);
    await terminate();
    throw error;
  }

  function deliverUpdate(params) {
    if (typeof onUpdate !== 'function' || disconnected) return;
    // Updates are applied in arrival order, and never hold back the transport.
    updateChain = updateChain.then(() => onUpdate(params)).catch(() => {});
  }
  async function answerPermission(params, signal) {
    if (typeof onPermission !== 'function') return CANCELLED_PERMISSION;
    let answer;
    try {
      const pending = Promise.resolve().then(() => onPermission(params, signal));
      pending.catch(() => {});
      answer = await Promise.race([pending, cancelledWhenAborted(signal)]);
    } catch { return CANCELLED_PERMISSION; }
    // Never approve by accident: anything that is not an ACP response denies the request.
    return isRecord(answer) ? answer : CANCELLED_PERMISSION;
  }

  const stream = ndJsonStream(Writable.toWeb(child.stdin), Readable.toWeb(child.stdout));
  // Preserve vendor-specific update fields and future variants before the SDK's
  // typed session router normalizes them. Framing and RPC stay with the SDK.
  const readable = stream.readable.pipeThrough(new TransformStream({
    transform(message, controller) {
      if (message.method === CLIENT_METHODS.session_update && !('id' in message)) deliverUpdate(message.params);
      else controller.enqueue(message);
    },
  }));

  const app = client({ name: 'emao-browser' });
  app.onRequest(CLIENT_METHODS.session_request_permission, rawParams, ({ params, signal }) => answerPermission(params, signal));
  // File, terminal, elicitation and any other client method stays disabled.
  app.onRequest('*', ({ method }) => { throw RequestError.methodNotFound(method); });
  connection = app.connect({ ...stream, readable });
  connection.signal.addEventListener('abort', () => disconnect(connection.signal.reason));

  async function failStartup(error) {
    intentional = true;
    disconnect(error);
    await terminate();
    return error;
  }

  let initialized;
  try {
    initialized = await withTimeout(connection.agent.request(AGENT_METHODS.initialize, {
      protocolVersion: PROTOCOL_VERSION,
      clientCapabilities: { ...DEFAULT_CLIENT_CAPABILITIES, ...clientCapabilities },
      clientInfo: clientInfo ?? { name: 'emao-browser', version: packageVersion() },
    }), startupTimeoutMs, startupTimeout);
  } catch (error) {
    throw await failStartup(error);
  }
  if (!isRecord(initialized)) throw await failStartup(acpError('ACP_PROTOCOL', 'agent returned an invalid initialize response'));
  if (typeof initialized.protocolVersion === 'number' && initialized.protocolVersion > PROTOCOL_VERSION) {
    throw await failStartup(acpError('ACP_PROTOCOL', `agent requires ACP protocol version ${initialized.protocolVersion}; this client speaks ${PROTOCOL_VERSION}`));
  }
  ready = true;

  const capabilities = isRecord(initialized.agentCapabilities) ? initialized.agentCapabilities : {};
  const info = initialized.agentInfo ?? null;
  const authMethods = Array.isArray(initialized.authMethods) ? initialized.authMethods : [];
  const sessionCapabilities = isRecord(capabilities.sessionCapabilities) ? capabilities.sessionCapabilities : {};

  const guard = () => { if (disconnected) throw acpError('ACP_CLOSED', 'agent connection is closed'); };
  const requireSessionId = value => {
    if (typeof value !== 'string' || value === '') throw acpError('ACP_INVALID_ARGUMENT', 'sessionId must be a non-empty string');
    return value;
  };
  const requireCwd = value => {
    if (typeof value !== 'string' || !path.isAbsolute(value)) throw acpError('ACP_INVALID_ARGUMENT', 'cwd must be an absolute path');
    return value;
  };
  const mcpServersOf = value => {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) throw acpError('ACP_INVALID_ARGUMENT', 'mcpServers must be an array');
    return value;
  };
  const promptBlocks = content => {
    const blocks = typeof content === 'string' ? [{ type: 'text', text: content }]
      : Array.isArray(content) ? content
      : (content === undefined || content === null) ? [] : [content];
    if (blocks.length === 0 || blocks.some(block => !isRecord(block))) {
      throw acpError('ACP_INVALID_ARGUMENT', 'prompt must be a string, a content block, or a non-empty array of content blocks');
    }
    return blocks;
  };
  const send = (method, params, signal) => {
    guard();
    return connection.agent.request(method, params, signal ? { cancellationSignal: signal } : undefined);
  };
  const unsupported = what => acpError('ACP_UNSUPPORTED', `agent does not support ${what}`);

  return {
    capabilities,
    info,
    authMethods,
    async newSession({ cwd: sessionCwd, mcpServers, signal } = {}) {
      return send(AGENT_METHODS.session_new, { cwd: requireCwd(sessionCwd), mcpServers: mcpServersOf(mcpServers) }, signal);
    },
    async listSessions({ cwd: filterCwd, cursor, signal } = {}) {
      if (sessionCapabilities.list === undefined || sessionCapabilities.list === null) throw unsupported('session/list');
      const params = {};
      if (filterCwd !== undefined && filterCwd !== null) params.cwd = requireCwd(filterCwd);
      if (cursor !== undefined && cursor !== null) params.cursor = cursor;
      return send(AGENT_METHODS.session_list, params, signal);
    },
    async loadSession({ sessionId, cwd: sessionCwd, mcpServers, signal } = {}) {
      if (capabilities.loadSession !== true) throw unsupported('session/load');
      return send(AGENT_METHODS.session_load, {
        sessionId: requireSessionId(sessionId), cwd: requireCwd(sessionCwd), mcpServers: mcpServersOf(mcpServers),
      }, signal);
    },
    async resumeSession({ sessionId, cwd: sessionCwd, mcpServers, signal } = {}) {
      if (sessionCapabilities.resume === undefined || sessionCapabilities.resume === null) throw unsupported('session/resume');
      const params = { sessionId: requireSessionId(sessionId), cwd: requireCwd(sessionCwd) };
      if (mcpServers !== undefined && mcpServers !== null) params.mcpServers = mcpServersOf(mcpServers);
      return send(AGENT_METHODS.session_resume, params, signal);
    },
    async prompt({ sessionId, prompt: content, signal } = {}) {
      return send(AGENT_METHODS.session_prompt, { sessionId: requireSessionId(sessionId), prompt: promptBlocks(content) }, signal);
    },
    async cancel({ sessionId } = {}) {
      guard();
      await connection.agent.notify(AGENT_METHODS.session_cancel, { sessionId: requireSessionId(sessionId) });
    },
    async setConfigOption({ sessionId, configId, value, signal } = {}) {
      if (typeof configId !== 'string' || configId === '') throw acpError('ACP_INVALID_ARGUMENT', 'configId must be a non-empty string');
      const params = { sessionId: requireSessionId(sessionId), configId, value };
      if (typeof value === 'boolean') params.type = 'boolean';
      return send(AGENT_METHODS.session_set_config_option, params, signal);
    },
    async setMode({ sessionId, modeId, signal } = {}) {
      if (typeof modeId !== 'string' || modeId === '') throw acpError('ACP_INVALID_ARGUMENT', 'modeId must be a non-empty string');
      return send(AGENT_METHODS.session_set_mode, { sessionId: requireSessionId(sessionId), modeId }, signal);
    },
    close() {
      if (!closePromise) {
        intentional = true;
        disconnect(acpError('ACP_CLOSED', 'agent connection closed by the client'));
        closePromise = terminate();
      }
      return closePromise;
    },
    /** Resolves once the connection is gone, whether the client or the agent ended it. */
    closed,
  };
}
