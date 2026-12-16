import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT, stateDirectory } from './paths.mjs';
import { agentCommand, configuredAgents, listAgents, detectedClients } from './agent-registry.mjs';
import { connectAgent } from './acp-agent.mjs';

// Only the installed extension can use this native messaging endpoint. Browser
// tools, content scripts and the ACP conversation socket cannot register commands.
export async function manageAgents({ operation, id, command, args = [], query = '', name, cwd, env, version }, dir = stateDirectory()) {
  const run = (...argv) => agentCommand(['agents', operation, ...argv], dir);
  switch (operation) {
    case 'mcpConfig': return { ok: true, command: process.execPath, args: [path.join(ROOT, 'bin', 'mcp-server.mjs'), '--state-dir', dir] };
    case 'list': return { ok: true, agents: await configuredAgents(dir), detected: await detectedClients() };
    case 'registry': return run(query);
    case 'add':
      if (!Array.isArray(args)) throw Error('命令参数必须是列表。');
      return agentCommand(['agents', 'add', id, command, ...args], dir, { name, cwd, env });
    case 'install': return agentCommand(['agents', 'install', id], dir, { provision: true, version });
    case 'remove': return run(id);
    case 'test': {
      const source = (await listAgents(dir)).find(a => a.id === id);
      if (!source) throw Error('找不到该 Agent。');
      const cwd = source.cwd || path.join(dir, 'workspace');
      if (!source.cwd) await fs.mkdir(cwd, { recursive: true });
      const agent = await connectAgent({ ...source, cwd });
      try {
        const { loadSession, promptCapabilities, sessionCapabilities } = agent.capabilities;
        return { ok: true, capabilities: { loadSession, promptCapabilities, sessionCapabilities },
          authMethods: agent.authMethods.map(({ id, name }) => ({ id, name })) };
      } finally { await agent.close(); }
    }
    default: throw Error('未知的 Agent 管理操作。');
  }
}
