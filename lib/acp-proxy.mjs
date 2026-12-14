/**
 * Emao Browser downstream ACP proxy.
 *
 * Exposes one joined Emao session to an external ACP client over stdio while the
 * browser side keeps the same running agent instance. The proxy owns no agent
 * process and no broker connection: the caller supplies the broker RPC and event
 * subscription.
 *
 * The broker contract used here is:
 *
 *   request('sessions', { agentId, cwd?, cursor? })
 *     -> { sessions: [{ sessionId, cwd, title, updatedAt }], nextCursor? }
 *   request('new', { agentId, cwd, mcpServers })
 *     -> { sessionId, modes?, configOptions?, ... }
 *   request('join', { agentId, sessionId, cwd, mcpServers, replay })
 *     -> { sessionId, history?: [{ sessionId, update }], modes?, configOptions?, ... }
 *   request('prompt', { sessionId, prompt }) -> { stopReason, ... }
 *   request('cancel', { sessionId }) -> {}
 *   request('permission', { sessionId, requestId, outcome }) -> {}
 *   request('config', { sessionId, configId, value }) -> broker response
 *   request('mode', { sessionId, modeId }) -> broker response
 *
 * Events passed to the subscribe callback are one of:
 *
 *   { type: 'update', sessionId, update }
 *   { type: 'permission', sessionId, requestId, toolCall, options }
 *   { type: 'resolved', sessionId, requestId }
 *
 * Events from sessions this ACP connection did not join are ignored. New and
 * joined session IDs are Emao session IDs; when a join returns a different ID,
 * the proxy keeps both aliases so the ACP client can keep using the ID it sent.
 *
 * This module never writes diagnostics to stdout. stdout is reserved for ACP
 * JSON-RPC messages.
 */

import { Readable, Writable } from 'node:stream';
import {
  agent,
  ndJsonStream,
  PROTOCOL_VERSION,
  RequestError,
} from '@agentclientprotocol/sdk';

const MAX_RESOLVED_PERMISSION_IDS = 1024;

function toWebReadable(input) {
  if (input && typeof input.getReader === 'function') return input;
  return Readable.toWeb(input);
}

function toWebWritable(output) {
  if (output && typeof output.getWriter === 'function') return output;
  return Writable.toWeb(output);
}

function sessionConfig(source) {
  const config = {};
  if (source && source.modes !== undefined) config.modes = source.modes;
  if (source && source.configOptions !== undefined) {
    config.configOptions = source.configOptions;
  }
  if (source && source._meta !== undefined) config._meta = source._meta;
  return config;
}

function normalizeSessionInfo(session) {
  const info = {
    sessionId: session.sessionId,
    cwd: session.cwd,
  };
  if (session.title !== undefined) info.title = session.title;
  if (session.updatedAt !== undefined) info.updatedAt = session.updatedAt;
  return info;
}

/**
 * Serves the supplied Emao session as a stable ACP v1 agent over stdio.
 *
 * @param {object} options
 * @param {string} options.agentId Emao agent identifier used by broker RPC calls.
 * @param {string} [options.sessionId] Fixed session joined by `session/new`.
 * @param {(method: string, params: object) => Promise<any>} options.request Broker RPC.
 * @param {(listener: (event: object) => void) => (() => void)} options.subscribe Broker events.
 * @param {import('node:stream').Readable} [options.stdin]
 * @param {import('node:stream').Writable} [options.stdout]
 * @returns {Promise<void>} Resolves when the ACP connection closes.
 */
export async function runAcpProxy({
  agentId,
  sessionId,
  request,
  subscribe,
  stdin = process.stdin,
  stdout = process.stdout,
} = {}) {
  if (typeof agentId !== 'string' || agentId.length === 0) {
    throw new TypeError('runAcpProxy requires a non-empty agentId');
  }
  if (typeof request !== 'function') {
    throw new TypeError('runAcpProxy requires a request(method, params) function');
  }
  if (typeof subscribe !== 'function') {
    throw new TypeError('runAcpProxy requires a subscribe(listener) function');
  }

  /** @type {Map<string, object>} */
  const byAcpId = new Map();
  /** @type {Map<string, object>} */
  const byBrokerId = new Map();
  /** @type {Map<string, object>} */
  const byAliasId = new Map();
  /** @type {Map<string, object>} */
  const pendingPermissions = new Map();
  /** @type {Set<string>} */
  const resolvedPermissions = new Set();

  let connection;
  let closed = false;
  let unsubscribe = () => {};
  let notificationChain = Promise.resolve();

  function resolveSession(id) {
    return byBrokerId.get(id) ?? byAcpId.get(id) ?? byAliasId.get(id);
  }

  function registerSession(acpId, brokerId, cwd, source) {
    const previous = byAcpId.get(acpId);
    if (previous) {
      byBrokerId.delete(previous.brokerId);
      for (const alias of previous.aliases) byAliasId.delete(alias);
    }

    const conflicting = byBrokerId.get(brokerId);
    if (conflicting) {
      byAcpId.delete(conflicting.acpId);
      for (const alias of conflicting.aliases) byAliasId.delete(alias);
    }

    const record = {
      acpId,
      brokerId,
      cwd,
      modes: source?.modes,
      configOptions: source?.configOptions,
      aliases: [],
      replaying: false,
      queued: [],
    };
    byAcpId.set(acpId, record);
    byBrokerId.set(brokerId, record);
    return record;
  }

  function addSessionAlias(record, id) {
    if (typeof id !== 'string' || id.length === 0) return;
    if (id === record.acpId || id === record.brokerId) return;
    record.aliases.push(id);
    byAliasId.set(id, record);
  }

  function requireSession(id) {
    const record = resolveSession(id);
    if (!record) throw RequestError.sessionNotFound(id);
    return record;
  }

  function permissionKey(record, requestId) {
    return `${record.brokerId}\u0000${String(requestId)}`;
  }

  function enqueueUpdate(record, update) {
    if (closed) return;
    notificationChain = notificationChain.then(() => {
      if (closed) return undefined;
      return connection.client
        .notify('session/update', { sessionId: record.acpId, update })
        .catch(() => {});
    });
  }

  async function forwardPermission(event, record) {
    const key = permissionKey(record, event.requestId);
    if (resolvedPermissions.delete(key)) return;
    if (pendingPermissions.has(key)) return;

    const state = { record, requestId: event.requestId, resolved: false, controller: new AbortController() };
    pendingPermissions.set(key, state);

    let outcome = { outcome: 'cancelled' };
    try {
      if (!closed && connection) {
        const response = await connection.client.request(
          'session/request_permission',
          {
            sessionId: record.acpId,
            toolCall: event.toolCall,
            options: event.options,
          },
          { cancellationSignal: state.controller.signal },
        );
        if (response && response.outcome && typeof response.outcome === 'object') {
          outcome = response.outcome;
        }
      }
    } catch {
      // An unsupported permission UI or a closed pipe is not a decision.
      pendingPermissions.delete(key);
      return;
    }

    if (state.resolved || closed) {
      pendingPermissions.delete(key);
      return;
    }

    try {
      await request('permission', {
        sessionId: record.brokerId,
        requestId: event.requestId,
        outcome,
      });
    } catch {
      // The broker may already have settled the request from another entry.
    } finally {
      pendingPermissions.delete(key);
    }
  }

  function markPermissionResolved(event, record) {
    const key = permissionKey(record, event.requestId);
    const pending = pendingPermissions.get(key);
    if (pending) { pending.resolved = true; pending.controller.abort(); }
    resolvedPermissions.add(key);
    if (resolvedPermissions.size > MAX_RESOLVED_PERMISSION_IDS) {
      const oldest = resolvedPermissions.values().next().value;
      resolvedPermissions.delete(oldest);
    }
  }

  function schedulePermissionReplay(record, result) {
    if (!Array.isArray(result?.permissions) || result.permissions.length === 0) {
      return;
    }
    const events = result.permissions.filter(
      (event) =>
        event &&
        event.type === 'permission' &&
        resolveSession(event.sessionId) === record,
    );
    if (events.length === 0) return;

    // Let session/new, session/load, or session/resume answer first so the
    // client can associate the session ID before the permission prompt.
    setImmediate(() => {
      if (closed) return;
      for (const event of events) {
        if (closed) return;
        if (resolveSession(event.sessionId) !== record) continue;
        void forwardPermission(event, record);
      }
    });
  }

  function dispatchEvent(event, record) {
    if (closed) return;
    if (event.type === 'update') {
      if (event.update != null) enqueueUpdate(record, event.update);
      return;
    }
    if (event.type === 'permission') {
      void forwardPermission(event, record);
      return;
    }
    if (event.type === 'resolved') {
      markPermissionResolved(event, record);
    }
  }

  function flushQueued(record) {
    if (record.replaying || record.queued.length === 0) return;
    const queued = record.queued.splice(0);
    for (const event of queued) {
      const current = resolveSession(event.sessionId);
      if (current) dispatchEvent(event, current);
    }
  }

  function onBrokerEvent(event) {
    if (closed || !event || typeof event !== 'object') return;
    const record = resolveSession(event.sessionId);
    if (!record) return;
    if (record.replaying) {
      record.queued.push(event);
      return;
    }
    dispatchEvent(event, record);
  }

  async function replayHistory(record, history) {
    if (!Array.isArray(history) || history.length === 0) return;
    record.replaying = true;
    try {
      for (const entry of history) {
        if (!entry || entry.update == null) continue;
        const eventSessionId = entry.sessionId ?? record.brokerId;
        if (resolveSession(eventSessionId) !== record) continue;
        await connection.client.notify('session/update', {
          sessionId: record.acpId,
          update: entry.update,
        });
      }
    } finally {
      record.replaying = false;
      flushQueued(record);
    }

    // Keep updates received while history was replaying behind the replay and
    // ahead of the session/load response.
    await notificationChain;
  }

  async function joinSession(params, replay) {
    const result = await request('join', {
      agentId,
      sessionId: params.sessionId,
      cwd: params.cwd,
      mcpServers: Array.isArray(params.mcpServers) ? params.mcpServers : [],
      replay,
    });
    const brokerId = result?.sessionId ?? params.sessionId;
    const acpId = params.sessionId;
    const record = registerSession(acpId, brokerId, result?.cwd ?? params.cwd, result);
    return { result, record };
  }

  const app = agent({ name: 'emaobrowser-acp-proxy' });

  app.onRequest('initialize', () => ({
    protocolVersion: PROTOCOL_VERSION,
    agentCapabilities: {
      loadSession: true,
      sessionCapabilities: {
        list: {},
        resume: {},
      },
    },
  }));

  app.onRequest('session/new', async ({ params }) => {
    const mcpServers = Array.isArray(params.mcpServers) ? params.mcpServers : [];

    if (typeof sessionId === 'string' && sessionId.length > 0) {
      const result = await request('join', {
        agentId,
        sessionId,
        cwd: params.cwd,
        mcpServers,
        replay: false,
      });
      const brokerId = result?.sessionId ?? sessionId;
      const record = registerSession(brokerId, brokerId, result?.cwd ?? params.cwd, result);
      addSessionAlias(record, sessionId);
      const created = { sessionId: brokerId, ...sessionConfig(result) };
      schedulePermissionReplay(record, result);
      return created;
    }

    const result = await request('new', {
      agentId,
      cwd: params.cwd,
      mcpServers,
    });
    const brokerId = result?.sessionId;
    if (typeof brokerId !== 'string' || brokerId.length === 0) {
      throw new RequestError(-32603, 'Broker returned no sessionId for session/new');
    }
    const record = registerSession(brokerId, brokerId, result?.cwd ?? params.cwd, result);
    const created = { sessionId: brokerId, ...sessionConfig(result) };
    schedulePermissionReplay(record, result);
    return created;
  });

  app.onRequest('session/load', async ({ params }) => {
    const { result, record } = await joinSession(params, true);
    await replayHistory(record, result?.history);
    schedulePermissionReplay(record, result);
    return sessionConfig(result);
  });

  app.onRequest('session/resume', async ({ params }) => {
    const { result, record } = await joinSession(params, false);
    schedulePermissionReplay(record, result);
    return sessionConfig(result);
  });

  app.onRequest('session/list', async ({ params }) => {
    const args = { agentId };
    if (params.cwd != null) args.cwd = params.cwd;
    if (params.cursor != null) args.cursor = params.cursor;

    const result = await request('sessions', args);
    const response = {
      sessions: Array.isArray(result?.sessions)
        ? result.sessions.map(normalizeSessionInfo)
        : [],
    };
    if (result?.nextCursor != null) response.nextCursor = result.nextCursor;
    return response;
  });

  app.onRequest('session/prompt', async ({ params }) => {
    const record = requireSession(params.sessionId);
    return request('prompt', {
      sessionId: record.brokerId,
      prompt: params.prompt,
    });
  });

  app.onRequest('session/set_mode', async ({ params }) => {
    const record = requireSession(params.sessionId);
    if (!record.modes) {
      throw new RequestError(
        -32601,
        `session/set_mode is not available for session ${params.sessionId}`,
        { sessionId: params.sessionId },
      );
    }
    const result = await request('mode', {
      sessionId: record.brokerId,
      modeId: params.modeId,
    });
    if (result && result.modes !== undefined) record.modes = result.modes;
    return result ?? {};
  });

  app.onRequest('session/set_config_option', async ({ params }) => {
    const record = requireSession(params.sessionId);
    if (!record.configOptions) {
      throw new RequestError(
        -32601,
        `session/set_config_option is not available for session ${params.sessionId}`,
        { sessionId: params.sessionId },
      );
    }
    const result = await request('config', {
      sessionId: record.brokerId,
      configId: params.configId,
      value: params.value,
    });
    if (result && Array.isArray(result.configOptions)) {
      record.configOptions = result.configOptions;
    }
    return result ?? {};
  });

  app.onNotification('session/cancel', async ({ params }) => {
    const record = resolveSession(params.sessionId);
    if (!record) return;
    try {
      await request('cancel', { sessionId: record.brokerId });
    } catch {
      // Cancellation is a notification; there is no response to fail.
    }
  });

  const stream = ndJsonStream(toWebWritable(stdout), toWebReadable(stdin));
  connection = app.connect(stream);
  try {
    unsubscribe = subscribe(onBrokerEvent) ?? (() => {});
  } catch (error) {
    connection.close(error);
    throw error;
  }

  try {
    await connection.closed;
  } finally {
    closed = true;
    pendingPermissions.clear();
    resolvedPermissions.clear();
    try {
      unsubscribe();
    } catch {
      // The caller owns the subscription lifecycle; never mask connection close.
    }
  }
}
