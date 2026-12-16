// An initialized process is transferable only until its first session. MCP
// bindings and permission handlers belong exclusively to that session thereafter.
export function createWarmup(connect, registry, stateDir, defaultCwd) {
  const slots = new Map(), owners = new Map();
  let closed = false;
  const keyOf = ({ id, command, args, env }, cwd) => JSON.stringify([id, command, args, env, cwd]);

  function start(slot) {
    if (closed || slot.pending || slot.active || slot.timer) return;
    const handlers = {};
    slot.handlers = handlers;
    const retry = () => {
      if (closed || slot.handlers !== handlers || slots.get(slot.key) !== slot || slot.timer) return;
      slot.pending = slot.active = null;
      const delay = Math.min(60000, 1500 * 2 ** slot.failures++) + Math.random() * 500;
      slot.timer = setTimeout(() => { slot.timer = null; start(slot); }, delay).unref();
    };
    slot.pending = Promise.resolve().then(() => connect({ ...slot.config, cwd: slot.cwd,
      onUpdate: event => handlers.onUpdate?.(event),
      onPermission: (...args) => handlers.onPermission?.(...args) ?? Promise.resolve({ outcome: { outcome: 'cancelled' } }),
      onExit: error => { handlers.onExit?.(error); retry(); },
    }));
    slot.pending.catch(retry);
  }

  function retire(slot) {
    slots.delete(slot.key);
    clearTimeout(slot.timer);
    return slot.pending?.then(agent => agent.close()).catch(() => {});
  }

  async function prefer(owner, id, disabledAgents) {
    const token = { key: owners.get(owner)?.key };
    owners.set(owner, token);
    const agents = await registry(stateDir);
    if (closed || owners.get(owner) !== token) return;
    const disabled = new Set(Array.isArray(disabledAgents) ? disabledAgents : []);
    const config = agents.find(a => a.id === id && !disabled.has(a.id)) ?? agents.find(a => !disabled.has(a.id));
    token.key = undefined;
    if (config) {
      const cwd = config.cwd || defaultCwd;
      const key = token.key = keyOf(config, cwd);
      if (!slots.has(key)) slots.set(key, { key, config, cwd, failures: 0 });
      start(slots.get(key));
    }
    for (const slot of slots.values()) if (![...owners.values()].some(v => v.key === slot.key)) void retire(slot);
  }

  async function acquire(config, cwd, handlers) {
    const slot = slots.get(keyOf(config, cwd));
    if (!slot?.pending) return connect({ ...config, cwd, ...handlers });
    const pending = slot.pending;
    slot.pending = null;
    slot.active = pending;
    Object.assign(slot.handlers, handlers);
    const agent = await pending;
    slot.failures = 0;
    return { ...agent, async close() {
      await agent.close();
      if (slot.active === pending && slots.get(slot.key) === slot) {
        slot.active = null;
        start(slot);
      }
    } };
  }

  function forget(owner) {
    owners.delete(owner);
    for (const slot of slots.values()) if (![...owners.values()].some(v => v.key === slot.key)) void retire(slot);
  }
  return { prefer, acquire, forget,
    peek: (config, cwd) => slots.get(keyOf(config, cwd))?.pending,
    async close() { closed = true; await Promise.all([...slots.values()].map(retire)); },
  };
}
