import { access, readFile, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT, stateDirectory } from './paths.mjs';

export async function endpoint(stateDir = stateDirectory()) {
  const e = JSON.parse(await readFile(path.join(stateDir, 'endpoint.json'), 'utf8'));
  if (!Number.isInteger(e.port) || e.port < 1 || e.port > 65535 || !/^[a-f0-9]{64}$/.test(e.token)) throw Error('无效浏览器连接文件');
  return e;
}
export async function requestAt(e, body, signal) {
  const timeout = AbortSignal.timeout(650000);
  const response = await fetch(`http://127.0.0.1:${e.port}/api/browser`, {
    method: 'POST', headers: { Authorization: `Bearer ${e.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  const result = await response.json();
  if (!response.ok || !result.ok) {
    const error = Error(result.error || `浏览器服务返回 ${response.status}`);
    if (result.code) error.code = result.code;
    throw error;
  }
  return result.result;
}
export async function healthy(stateDir = stateDirectory()) {
  try {
    const e = await endpoint(stateDir);
    const r = await fetch(`http://127.0.0.1:${e.port}/health`, { headers: { Authorization: `Bearer ${e.token}` }, signal: AbortSignal.timeout(1000) });
    const value = await r.json();
    if (r.ok && value.service === 'emao-browser' && value.protocolVersion === 1) return e;
  } catch { /* Start an independent bridge only after a failed authenticated probe. */ }
  return null;
}
async function brokerNode() {
  try {
    const { node } = JSON.parse(await readFile(path.join(ROOT, '.state', 'runtime.json'), 'utf8'));
    if (typeof node === 'string' && (await stat(node)).isFile()) {
      await access(node, constants.X_OK);
      return node;
    }
  } catch { /* The runtime file is optional. */ }
  return process.execPath;
}

const starting = new Map();
export async function restartBroker(stateDir = stateDirectory()) {
  const e = await healthy(stateDir);
  if (e) {
    const url = `http://127.0.0.1:${e.port}`;
    const headers = { Authorization: `Bearer ${e.token}` };
    const status = await (await fetch(`${url}/health`, { headers })).json();
    if (status.busy || status.pendingRequests) throw Error('有任务正在运行，请等任务完成后再重启。');
    const response = await fetch(`${url}/shutdown`, { headers, method: 'POST' });
    if (!response.ok) throw Error('本机服务拒绝重启。');
    for (let i = 0; i < 100; i++) {
      await new Promise(resolve => setTimeout(resolve, 100));
      if ((await healthy(stateDir))?.token !== e.token) return ensureBroker(stateDir);
    }
    throw Error('原服务尚未退出，请稍后重试。');
  }
  return ensureBroker(stateDir);
}
export async function ensureBroker(stateDir = stateDirectory()) {
  stateDir = path.resolve(stateDir);
  const existing = await healthy(stateDir);
  if (existing) return existing;
  if (starting.has(stateDir)) return starting.get(stateDir);
  const startup = (async () => {
    const spawnBroker = node => new Promise((resolve, reject) => {
      const child = spawn(node, [path.join(ROOT, 'bin', 'emao-browser.mjs'), 'serve', '--state-dir', stateDir], {
        cwd: ROOT, detached: true, windowsHide: true, stdio: 'ignore', env: { ...process.env, EMAO_BROWSER_STATE_DIR: stateDir },
      });
      child.once('spawn', resolve);
      child.once('error', reject);
      child.unref();
    });
    const node = await brokerNode();
    try { await spawnBroker(node); }
    catch (error) {
      if (node === process.execPath) throw error;
      await spawnBroker(process.execPath);
    }
    const until = Date.now() + 12000;
    while (Date.now() < until) {
      const e = await healthy(stateDir); if (e) return e;
      await new Promise(r => setTimeout(r, 150));
    }
    throw Error('Emao Browser 服务启动失败，请运行 emao-browser serve 查看错误。');
  })().finally(() => starting.delete(stateDir));
  starting.set(stateDir, startup);
  return startup;
}
export async function browserRequest(body, signal) {
  signal?.throwIfAborted();
  return requestAt(await ensureBroker(), body, signal);
}
