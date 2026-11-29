#!/usr/bin/env node
import { ensureBroker, requestAt } from '../lib/client.mjs';
import { createBroker } from '../lib/broker.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT, CAMOUFOX, applyStateDirectoryOption } from '../lib/paths.mjs';
const argv = process.argv.slice(2);
try {
  applyStateDirectoryOption(argv);
  const command = argv.shift() || 'status';
  if (command === 'mcp') {
    const { runMcpServer } = await import('./mcp-server.mjs');
    await runMcpServer();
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
  } else if (command === 'endpoint') {
    const e = await ensureBroker(); console.log(JSON.stringify({ port: e.port, protocolVersion: e.protocolVersion }));
  } else {
    const body = command === 'call' ? JSON.parse(argv[0] || '{}') : { action: command };
    console.log(JSON.stringify(await requestAt(await ensureBroker(), body), null, 2));
  }
} catch (e) { console.error(e.message); process.exitCode = 1; }
