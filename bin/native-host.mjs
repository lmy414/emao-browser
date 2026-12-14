import { ensureBroker } from '../lib/client.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
let buffer = Buffer.alloc(0);
const controller = process.env.EMAO_BROWSER_CONTROLLER;
process.stdin.on('data', async chunk => {
  buffer = Buffer.concat([buffer, chunk]);
  while (buffer.length >= 4) {
    const size = buffer.readUInt32LE(0); if (size > 65536) return process.exit(1);
    if (buffer.length < size + 4) return;
    const data = buffer.subarray(4, size + 4); buffer = buffer.subarray(size + 4);
    let result;
    try {
      const m = JSON.parse(data.toString('utf8'));
      if (m.action === 'endpoint' || m.action === 'connect') result = { ok: true, ...await ensureBroker() };
      else if (m.action === 'manage_agents') {
        const { manageAgents } = await import('../lib/manage-agents.mjs');
        result = await manageAgents(m);
      }
      else if (m.action === 'runtime') result = controller ? { ok: true, ...JSON.parse(await fs.readFile(controller, 'utf8')) } : { ok: false, legacy: true };
      else if (['clipboard_read','clipboard_write'].includes(m.action)) {
        const read = m.action === 'clipboard_read';
        const command = '[Console]::InputEncoding=[Text.UTF8Encoding]::new($false);[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false);' + (read ? '$v=Get-Clipboard -Raw;[Console]::Write($v)' : '$v=[Console]::In.ReadToEnd();Set-Clipboard -Value $v');
        const r = spawnSync('powershell.exe', ['-NoProfile','-NonInteractive','-Command',command], { input: read ? undefined : String(m.text || ''), encoding: 'utf8', windowsHide: true, timeout: 10000 });
        if (r.status !== 0) throw Error('系统剪贴板操作失败');
        result = { ok: true, ...(read ? { text: r.stdout } : { characters: String(m.text || '').length }) };
      } else throw Error('未知请求');
    }
    catch (e) { result = { ok: false, error: e.message }; }
    const body = Buffer.from(JSON.stringify(result)), header = Buffer.alloc(4); header.writeUInt32LE(body.length); process.stdout.write(Buffer.concat([header, body]));
  }
});
