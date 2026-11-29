import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ensureBroker, healthy } from '../lib/client.mjs';
import { createBrowserConnection } from '../lib/connection.mjs';
import { connectMcp } from './mcp-client.mjs';

const runDir = await fs.mkdtemp(path.join(os.tmpdir(), 'emao-startup-'));
const stateDir = path.join(runDir, 'bridge');
const report = { checks: [] };
const check = (name, ok) => { assert.ok(ok, name); report.checks.push(name); console.log('PASS ' + name); };
const connection = createBrowserConnection({ discover: () => ensureBroker(stateDir), retryMs: 150 });
let mcp;

async function waitFor(fn) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const result = await fn();
    if (result) return result;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw Error('Startup timed out');
}

function brokerControl(endpoint, route, method = 'GET') {
  return fetch(`http://127.0.0.1:${endpoint.port}/${route}`, {
    method, headers: { Authorization: `Bearer ${endpoint.token}` }, signal: AbortSignal.timeout(1000),
  }).then(response => response.json());
}

try {
  mcp = await connectMcp(stateDir, { cli: true });
  const { tools } = await mcp.client.listTools();
  check('mcp_discovery_does_not_start_broker', tools[0]?.name === 'emao_browser' && !await healthy(stateDir));
  check('first_mcp_call_starts_broker', (await mcp.call({ action: 'browsers' })).structuredContent?.browsers.length === 0);
  const first = await healthy(stateDir);
  connection.start();
  check('inventory_client_connects', (await connection.whenReady()).phase === 'connected');
  await brokerControl(first, 'shutdown', 'POST');
  const second = await waitFor(async () => {
    const current = await healthy(stateDir);
    return current && current.pid !== first.pid && (await brokerControl(current, 'health')).clients === 1 && current;
  });
  check('inventory_client_recovers_after_broker_restart', second.pid !== first.pid);
  check('same_mcp_session_uses_restarted_broker', (await mcp.call({ action: 'status' })).structuredContent?.service === 'emao-browser');
  connection.stop();
  await waitFor(async () => (await brokerControl(second, 'health')).clients === 0);
  check('client_stop_releases_subscription', true);
  report.pass = true;
} catch (error) {
  report.pass = false;
  report.error = error.stack;
  console.error(error);
  process.exitCode = 1;
} finally {
  connection.stop();
  await mcp?.client.close();
  const endpoint = await healthy(stateDir);
  if (endpoint) await brokerControl(endpoint, 'shutdown', 'POST').catch(() => {});
  const reportFile = path.join(runDir, 'report.json');
  await fs.writeFile(reportFile, JSON.stringify(report, null, 2));
  console.log('Report: ' + reportFile);
}
