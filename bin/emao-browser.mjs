#!/usr/bin/env node
import { ensureBroker, restartBroker, requestAt } from '../lib/client.mjs';
import { createBroker } from '../lib/broker.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT, CAMOUFOX, applyStateDirectoryOption, stateDirectory } from '../lib/paths.mjs';
const argv = process.argv.slice(2);
try {
  applyStateDirectoryOption(argv);
  const command = argv.shift() || 'status';
  if (command === 'mcp') {
    const { runMcpServer } = await import('./mcp-server.mjs');
    await runMcpServer();
  } else if (command === 'agents') {
    const { agentCommand } = await import('../lib/agent-registry.mjs');
    console.log(JSON.stringify(await agentCommand([command, ...argv], stateDirectory()), null, 2));
  } else if (command === 'acp' || command === 'sessions') {
    const { agentChannel } = await import('../lib/agent-channel.mjs');
    const channel = agentChannel(() => ensureBroker());
    const [agentId, sessionId] = argv;
    try {
      if (command === 'sessions') {
        console.log(JSON.stringify(await channel.request('sessions', { agentId, cwd: agentId ? process.cwd() : undefined }), null, 2));
      } else {
        if (!agentId) throw Error('用法：emao-browser acp <agentId> [sessionId]');
        const { runAcpProxy } = await import('../lib/acp-proxy.mjs');
        await channel.connect();
        await runAcpProxy({ agentId, sessionId, request: channel.request, subscribe: channel.subscribe });
      }
    } finally { channel.close(); }
  } else if (command === 'camoufox') {
    const runtime = await fs.readFile(path.join(ROOT, '.state/runtime.json'), 'utf8').then(JSON.parse).catch(() => ({}));
    const python = process.env.EMAO_BROWSER_PYTHON || runtime.python;
    if (!python) throw Error('未配置 Camoufox 的 Python 路径。请设置 EMAO_BROWSER_PYTHON，或运行 .\\scripts\\install-native.ps1 -Python <python.exe 路径>。');
    const child=spawn(python,['-u',path.join(CAMOUFOX,'workspace_browser.py'),...argv],{cwd:CAMOUFOX,windowsHide:true,stdio:'inherit',env:{...process.env,PYTHONUTF8:'1'}});
    child.on('exit',code=>{process.exitCode=code??1;});child.on('error',e=>{console.error(e.message);process.exitCode=1;});
  } else if (command === 'serve') {
    const broker = await createBroker();
    console.log(`Emao Browser 监听 127.0.0.1:${broker.port}`);
    for (const event of ['SIGINT', 'SIGTERM']) process.on(event, () => broker.close().then(() => process.exit(0)));
  } else if (command === 'endpoint' || command === 'restart') {
    const e = await (command === 'restart' ? restartBroker() : ensureBroker());
    console.log(JSON.stringify({ port: e.port, protocolVersion: e.protocolVersion }));
  } else {
    const body = command === 'call' ? JSON.parse(argv[0] || '{}') : { action: command };
    console.log(JSON.stringify(await requestAt(await ensureBroker(), body), null, 2));
  }
} catch (e) { console.error(e.message); process.exitCode = 1; }
