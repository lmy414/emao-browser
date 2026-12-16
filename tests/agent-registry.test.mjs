import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { access, chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { agentCommand, listAgents, detectedClients } from '../lib/agent-registry.mjs';

const WIN = process.platform === 'win32';
const REGISTRY = {
  version: '1.0.0',
  agents: [
    {
      id: 'pinned-acp', name: 'Pinned ACP', version: '1.2.3', description: 'Pinned fixture agent',
      distribution: { npx: { package: 'pinned-acp@1.2.3', args: ['--acp'] } },
    },
    {
      id: 'range-acp', name: 'Range ACP', version: '2.0.0', description: 'Unpinned fixture agent',
      distribution: { npx: { package: 'range-acp@^2.0.0' } },
    },
    {
      id: 'binary-acp', name: 'Binary ACP', version: '3.1.0', description: 'Binary fixture agent',
      distribution: { binary: { 'windows-x86_64': { archive: 'https://example.invalid/a.zip', cmd: 'a.exe' } } },
    },
    {
      id: 'uvx-acp', name: 'Uvx ACP', version: '4.0.0', description: 'Uvx fixture agent',
      distribution: { uvx: { package: 'uvx-acp' } },
    },
    {
      id: 'unversioned-acp', name: 'Unversioned ACP', version: '5.0.0', description: 'No pinned package',
      distribution: { npx: { package: 'unversioned-acp' } },
    },
  ],
};

async function tempDir(t, prefix = 'emao-agents-') {
  const directory = await mkdtemp(path.join(os.tmpdir(), prefix));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

function setEnv(t, patch) {
  const saved = new Map();
  for (const [key, value] of Object.entries(patch)) {
    saved.set(key, process.env[key]);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

function isolatePath(t, ...directories) {
  setEnv(t, { PATH: directories.join(path.delimiter), PATHEXT: undefined });
}

async function fakeAcp(bin, command, packageName) {
  const script = path.join(bin, 'node_modules', ...packageName.split('/'), 'bin', 'cli.js');
  await mkdir(path.dirname(script), { recursive: true });
  await writeFile(script, 'process.stdout.write(JSON.stringify(process.argv.slice(2)));\n');
  if (WIN) {
    const file = path.join(bin, `${command}.cmd`);
    const target = path.relative(bin, script).split(path.sep).join('\\');
    await writeFile(file, [
      '@ECHO off', 'GOTO start', ':find_dp0', 'SET dp0=%~dp0', 'EXIT /b', ':start',
      'SETLOCAL', 'CALL :find_dp0', `"%dp0%\\${target}"   %*`, '',
    ].join('\r\n'));
    return { file, script };
  }
  const file = path.join(bin, command);
  await writeFile(file, `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`, { mode: 0o755 });
  await chmod(file, 0o755);
  return { file, script };
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve(stdout) : reject(Error(`exit ${code}: ${stderr}`)));
  });
}

async function serveRegistry(t, payload, status = 200) {
  const requests = [];
  const server = createServer((request, response) => {
    requests.push(request.url);
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(payload));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise(resolve => {
    server.closeAllConnections?.();
    server.close(() => resolve());
  }));
  const { port } = server.address();
  setEnv(t, { EMAO_BROWSER_AGENT_REGISTRY_URL: `http://127.0.0.1:${port}/registry.json` });
  return { requests, server };
}

const readJson = async file => JSON.parse(await readFile(file, 'utf8'));

test('discovers installed ACP agents and turns npm shims into spawnable commands', async t => {
  const root = await tempDir(t);
  const bin = path.join(root, 'bin');
  await mkdir(bin);
  const opencode = await fakeAcp(bin, 'opencode', '@opencode/cli');
  await fakeAcp(bin, 'gemini', '@google/gemini-cli');
  await fakeAcp(bin, 'codex-acp', '@agentclientprotocol/codex-acp');
  await fakeAcp(bin, 'claude-agent-acp', '@agentclientprotocol/claude-agent-acp');
  await fakeAcp(bin, 'pi-acp', 'pi-acp');
  isolatePath(t, bin);
  const state = path.join(root, 'state');

  const agents = await listAgents(state);
  assert.deepEqual(agents.map(agent => agent.id), ['opencode', 'gemini', 'codex-acp', 'claude-agent-acp', 'pi-acp']);
  const open = agents[0];
  assert.equal(open.command, WIN ? process.execPath : opencode.file);
  assert.deepEqual(open.args, WIN ? [opencode.script, 'acp'] : ['acp']);
  assert.deepEqual(agents[1].args.slice(-1), ['--acp']);
  assert.equal(agents[2].args.includes('acp'), false);

  const output = await run(open.command, open.args);
  assert.deepEqual(JSON.parse(output), ['acp']);
  await assert.rejects(stat(state), /ENOENT/);
});

test('local CLI detection distinguishes adapter requirements from native ACP commands', async t => {
  const bin = await tempDir(t);
  for (const name of ['codex', 'claude', 'pi', 'grok']) await fakeAcp(bin, name, name);
  isolatePath(t, bin);
  assert.deepEqual(await detectedClients(), ['codex-acp', 'claude-acp', 'pi-acp']);
  const agents = await listAgents(path.join(bin, 'state'));
  assert.deepEqual(agents.map(a => a.id), ['grok-build']);
  assert.deepEqual(agents[0].args.slice(-2), ['agent', 'stdio']);
});

test('config overrides discovery and agentCommand never serializes env or credentials', async t => {
  const root = await tempDir(t);
  const bin = path.join(root, 'bin');
  await mkdir(bin);
  await fakeAcp(bin, 'opencode', '@opencode/cli');
  isolatePath(t, bin);
  const state = path.join(root, 'state');
  await mkdir(state);
  const config = {
    version: 7,
    agents: [
      {
        id: 'opencode', name: 'My OpenCode', command: process.execPath, cwd: '.', description: 'custom',
        args: ['agent.js', '--token', 'sk-arg', '--api-key=sk-eq', 'API_KEY=sk-assign', '--header=Authorization: Bearer sk-h', '--acp'],
        env: { DEMO_TOKEN: 'sk-env' },
      },
      { id: 'local', name: 'Local ACP', command: process.execPath, args: ['--version'] },
    ],
  };
  const file = path.join(state, 'agents.json');
  await writeFile(file, JSON.stringify(config, null, 2));

  const agents = await listAgents(state);
  assert.deepEqual(agents.map(agent => agent.id), ['opencode', 'local']);
  assert.equal(agents[0].name, 'My OpenCode');
  assert.equal(agents[0].cwd, state);
  assert.equal(agents[0].env.DEMO_TOKEN, 'sk-env');

  const output = JSON.stringify(await agentCommand(['agents', 'list'], state));
  for (const secret of ['sk-arg', 'sk-eq', 'sk-assign', 'sk-h', 'sk-env', 'DEMO_TOKEN', '"env"']) assert.equal(output.includes(secret), false);
  assert.deepEqual(JSON.parse(output).agents[0].args,
    ['agent.js', '--token', '[redacted]', '--api-key=[redacted]', 'API_KEY=[redacted]', '--header=[redacted]', '--acp']);
  assert.equal(await readFile(file, 'utf8'), JSON.stringify(config, null, 2));
});

test('config env PATH participates in command resolution', async t => {
  const root = await tempDir(t);
  const bin = path.join(root, 'bin');
  await mkdir(bin);
  const executable = WIN ? path.join(bin, 'fixture-acp.exe') : path.join(bin, 'fixture-acp');
  await writeFile(executable, WIN ? '' : '#!/bin/sh\nexit 0\n', WIN ? undefined : { mode: 0o755 });
  if (!WIN) await chmod(executable, 0o755);
  const state = path.join(root, 'state');
  await mkdir(state);
  await writeFile(path.join(state, 'agents.json'), JSON.stringify({
    agents: [{ id: 'env-path', name: 'Env Path', command: 'fixture-acp', args: [], env: { PATH: bin } }],
  }));
  const empty = path.join(root, 'empty');
  await mkdir(empty);
  isolatePath(t, empty);

  const agents = await listAgents(state);
  assert.equal(agents.length, 1);
  assert.equal(agents[0].command, executable);
  assert.equal(JSON.stringify(await agentCommand(['agents', 'list'], state)).includes('"env"'), false);
});

test('invalid agents.json and unresolved commands fail closed', async t => {
  const root = await tempDir(t);
  const state = path.join(root, 'state');
  await mkdir(state);
  const empty = path.join(root, 'empty');
  await mkdir(empty);
  isolatePath(t, empty);
  const file = path.join(state, 'agents.json');

  await writeFile(file, '{');
  await assert.rejects(agentCommand(['agents', 'list'], state), /不是有效的 JSON/);
  await writeFile(file, JSON.stringify({ agents: {} }));
  await assert.rejects(agentCommand(['agents', 'list'], state), /必须形如/);
  await writeFile(file, JSON.stringify({ agents: [{ id: 'a', name: 'A', command: 'missing-agent-xyz', args: [] }] }));
  await assert.rejects(agentCommand(['agents', 'list'], state), /无法定位/);
  await writeFile(file, JSON.stringify({
    agents: [{ id: 'a', name: 'A', command: process.execPath, args: [] }, { id: 'A', name: 'B', command: process.execPath, args: [] }],
  }));
  await assert.rejects(agentCommand(['agents', 'list'], state), /重复/);
  await writeFile(file, JSON.stringify({ agents: [{ id: 'a', name: 'A', command: process.execPath, args: [1] }] }));
  await assert.rejects(agentCommand(['agents', 'list'], state), /args/);
  await assert.rejects(agentCommand(['agents', 'unknown'], state), /用法/);

  await writeFile(file, `\uFEFF${JSON.stringify({ agents: [{ id: 'bom', name: 'BOM', command: process.execPath, args: [] }] })}`);
  assert.deepEqual((await listAgents(state)).map(agent => agent.id), ['bom']);
});

test('agents add resolves commands and agents remove preserves unrelated config', async t => {
  const root = await tempDir(t);
  const state = path.join(root, 'state');
  const script = path.join(root, 'agent.js');
  await writeFile(script, '');
  const file = path.join(state, 'agents.json');

  const added = await agentCommand(['agents', 'add', 'demo', script, '--acp'], state);
  assert.equal(added.ok, true);
  assert.equal(added.agent.command, process.execPath);
  assert.deepEqual(added.agent.args, [script, '--acp']);
  assert.deepEqual(await readJson(file), {
    agents: [{ id: 'demo', name: 'demo', command: process.execPath, args: [script, '--acp'] }],
  });
  if (!WIN) {
    assert.equal((await stat(file)).mode & 0o777, 0o600);
    assert.equal((await stat(state)).mode & 0o777, 0o700);
  }
  await assert.rejects(agentCommand(['agents', 'add', 'DEMO', script], state), /已存在/);

  await agentCommand(['agents', 'add', 'second', process.execPath, '--version'], state);
  const withMetadata = await readJson(file);
  withMetadata.version = 3;
  await writeFile(file, JSON.stringify(withMetadata, null, 2));
  const removed = await agentCommand(['agents', 'remove', 'DeMo'], state);
  assert.equal(removed.id, 'demo');
  const remaining = await readJson(file);
  assert.equal(remaining.version, 3);
  assert.deepEqual(remaining.agents.map(agent => agent.id), ['second']);
  await assert.rejects(agentCommand(['agents', 'remove', 'demo'], state), /没有/);
});

test('POSIX JavaScript commands do not need the executable bit', { skip: WIN && 'POSIX only' }, async t => {
  const root = await tempDir(t);
  const script = path.join(root, 'agent.js');
  await writeFile(script, '', { mode: 0o644 });
  await chmod(script, 0o644);
  const state = path.join(root, 'state');

  const result = await agentCommand(['agents', 'add', 'js-agent', script], state);
  assert.equal(result.agent.command, process.execPath);
  assert.deepEqual(result.agent.args, [script]);
});

test('Windows npm shims are parsed without execution and unsafe targets are rejected', { skip: !WIN && 'Windows only' }, async t => {
  const root = await tempDir(t);
  const bin = path.join(root, 'bin');
  await mkdir(bin);
  const outside = path.join(root, 'outside.exe');
  await writeFile(outside, '');
  await writeFile(path.join(bin, 'opencode.cmd'), '@ECHO off\r\n"%dp0%\\..\\outside.exe" %*\r\n');
  await writeFile(path.join(bin, 'gemini.cmd'), '@ECHO off\r\nnode -e "process.exit(0)" %*\r\n');
  isolatePath(t, bin);
  const state = path.join(root, 'state');

  const agents = await listAgents(state);
  assert.equal(agents.some(agent => agent.id === 'opencode' || agent.id === 'gemini'), false);
  await assert.rejects(agentCommand(['agents', 'add', 'evil', path.join(bin, 'opencode.cmd')], state), /无法安全解析/);
  await assert.rejects(access(path.join(state, 'agents.json')), /ENOENT/);

  const exe = path.join(bin, 'node_modules', 'demo', 'bin', 'demo.exe');
  await mkdir(path.dirname(exe), { recursive: true });
  await writeFile(exe, '');
  const valid = path.join(bin, 'demo.cmd');
  await writeFile(valid, '@ECHO off\r\n"%dp0%\\node_modules\\demo\\bin\\demo.exe"   %*\r\n');
  const added = await agentCommand(['agents', 'add', 'demo-exe', valid], state);
  assert.equal(added.agent.command, exe);
  assert.deepEqual(added.agent.args, []);
});

test('PowerShell npm shims resolve to their node target without launching the shim', { skip: !WIN && 'Windows only' }, async t => {
  const root = await tempDir(t);
  const script = path.join(root, 'node_modules', 'demo', 'bin', 'demo.js');
  await mkdir(path.dirname(script), { recursive: true });
  await writeFile(script, 'process.stdout.write(JSON.stringify(process.argv.slice(2)));\n');
  const shim = path.join(root, 'demo.ps1');
  await writeFile(shim, '$basedir=Split-Path $MyInvocation.MyCommand.Definition -Parent\r\n& "$basedir/node_modules/demo/bin/demo.js"   $args\r\n');
  const state = path.join(root, 'state');

  const result = await agentCommand(['agents', 'add', 'demo', shim, '--acp'], state);
  assert.equal(result.agent.command, process.execPath);
  assert.deepEqual(result.agent.args, [script, '--acp']);
  assert.deepEqual(JSON.parse(await run(result.agent.command, result.agent.args)), ['--acp']);

  await writeFile(path.join(state, 'agents.json'), JSON.stringify({
    agents: [{ id: 'demo', name: 'Demo', command: shim, args: ['--acp'] }],
  }));
  const configured = await listAgents(state);
  assert.equal(configured[0].command, process.execPath);
  assert.deepEqual(configured[0].args, [script, '--acp']);
});

test('variable-style npm shims resolve their invoked script, not unrelated node_modules paths', { skip: !WIN && 'Windows only' }, async t => {
  const root = await tempDir(t);
  const script = path.join(root, 'node_modules', 'npm', 'bin', 'npx-cli.js');
  const prefix = path.join(root, 'node_modules', 'npm', 'bin', 'npm-prefix.js');
  await mkdir(path.dirname(script), { recursive: true });
  await writeFile(script, 'process.stdout.write(JSON.stringify(process.argv.slice(2)));\n');
  await writeFile(prefix, 'process.exit(1);\n');
  const cmd = path.join(root, 'npx.cmd');
  await writeFile(cmd, [
    '@ECHO OFF', 'SETLOCAL',
    'SET "NODE_EXE=%~dp0\\node.exe"',
    'SET "NPM_PREFIX_JS=%~dp0\\node_modules\\npm\\bin\\npm-prefix.js"',
    'SET "NPX_CLI_JS=%~dp0\\node_modules\\npm\\bin\\npx-cli.js"',
    'SET "NPX_CLI_JS=%NPM_PREFIX_NPX_CLI_JS%"',
    '"%NODE_EXE%" "%NPX_CLI_JS%" %*', '',
  ].join('\r\n'));
  const ps1 = path.join(root, 'npx.ps1');
  await writeFile(ps1, [
    '$NODE_EXE="$PSScriptRoot/node.exe"',
    '$NPM_PREFIX_JS="$PSScriptRoot/node_modules/npm/bin/npm-prefix.js"',
    '$NPX_CLI_JS="$PSScriptRoot/node_modules/npm/bin/npx-cli.js"',
    '$NPX_CLI_JS=$NPM_PREFIX_NPX_CLI_JS',
    '& $NODE_EXE $NPX_CLI_JS $args', '',
  ].join('\r\n'));
  const state = path.join(root, 'state');

  for (const [id, shim] of [['npx-cmd', cmd], ['npx-ps1', ps1]]) {
    const result = await agentCommand(['agents', 'add', id, shim, '--acp'], state);
    assert.equal(result.agent.command, process.execPath);
    assert.deepEqual(result.agent.args, [script, '--acp']);
  }
  const listed = await listAgents(state);
  const cmdAgent = listed.find(agent => agent.id === 'npx-cmd');
  assert.deepEqual(JSON.parse(await run(cmdAgent.command, cmdAgent.args)), ['--acp']);
});

test('agents registry filters the registry shape without writing state', async t => {
  const root = await tempDir(t);
  const state = path.join(root, 'state');
  const { requests } = await serveRegistry(t, REGISTRY);

  const all = await agentCommand(['agents', 'registry'], state);
  assert.equal(all.ok, true);
  assert.equal(all.query, null);
  assert.equal(all.total, 5);
  assert.equal(all.count, 5);
  const pinned = all.agents.find(agent => agent.id === 'pinned-acp');
  assert.deepEqual(pinned.distribution, ['npx']);
  assert.equal(pinned.installable, true);
  assert.equal(pinned.package, 'pinned-acp@1.2.3');
  const range = all.agents.find(agent => agent.id === 'range-acp');
  assert.equal(range.installable, false);
  assert.match(range.hint, /固定版本/);
  const binary = all.agents.find(agent => agent.id === 'binary-acp');
  assert.equal(binary.installable, false);
  assert.match(binary.hint, /agents add/);
  assert.equal(requests.length, 1);
  await assert.rejects(access(path.join(state, 'agents.json')), /ENOENT/);

  const filtered = await agentCommand(['agents', 'registry', 'pinned-acp'], state);
  assert.equal(filtered.count, 1);
  assert.equal(filtered.total, 5);
  const none = await agentCommand(['agents', 'registry', 'zzz'], state);
  assert.equal(none.count, 0);
  assert.deepEqual(none.agents, []);
});

test('agents install only writes an npx pin and never downloads or runs it', async t => {
  const root = await tempDir(t);
  const state = path.join(root, 'state');
  const marker = path.join(root, 'ran');
  const npx = path.join(root, 'npx-cli.js');
  await writeFile(npx, `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'ran');\n`);
  setEnv(t, { EMAO_BROWSER_NPX_CLI: npx });
  await serveRegistry(t, REGISTRY);

  const result = await agentCommand(['agents', 'install', 'pinned-acp'], state);
  assert.equal(result.ok, true);
  assert.equal(result.package, 'pinned-acp@1.2.3');
  assert.equal(result.agent.command, process.execPath);
  assert.deepEqual(result.agent.args, [npx, '-y', 'pinned-acp@1.2.3', '--acp']);
  assert.match(result.note, /未下载/);
  assert.equal(JSON.stringify(result).includes('"env"'), false);
  await assert.rejects(stat(marker), /ENOENT/);

  const data = await readJson(path.join(state, 'agents.json'));
  assert.deepEqual(data.agents.map(agent => agent.id), ['pinned-acp']);
  assert.equal(data.agents[0].env, undefined);
  if (!WIN) assert.equal((await stat(path.join(state, 'agents.json'))).mode & 0o777, 0o600);
  await assert.rejects(agentCommand(['agents', 'install', 'pinned-acp'], state), /已存在/);
});

test('agents install refuses unsupported or unpinned distributions without writing', async t => {
  const root = await tempDir(t);
  const state = path.join(root, 'state');
  const npx = path.join(root, 'npx-cli.js');
  await writeFile(npx, '');
  setEnv(t, { EMAO_BROWSER_NPX_CLI: npx });
  await serveRegistry(t, REGISTRY);

  await assert.rejects(agentCommand(['agents', 'install', 'binary-acp'], state), /agents add/);
  await assert.rejects(agentCommand(['agents', 'install', 'range-acp'], state), /固定版本/);
  await assert.rejects(agentCommand(['agents', 'install', 'unversioned-acp'], state), /固定版本/);
  await assert.rejects(agentCommand(['agents', 'install', 'missing-acp'], state), /没有/);
  await assert.rejects(access(path.join(state, 'agents.json')), /ENOENT/);
});

test('agents install fails closed when npx-cli.js is unavailable', async t => {
  const root = await tempDir(t);
  const state = path.join(root, 'state');
  setEnv(t, { EMAO_BROWSER_NPX_CLI: path.join(root, 'missing-npx.js') });
  await serveRegistry(t, REGISTRY);

  await assert.rejects(agentCommand(['agents', 'install', 'pinned-acp'], state), /npx/);
  await assert.rejects(access(path.join(state, 'agents.json')), /ENOENT/);
});

test('registry failures surface without writing state', async t => {
  const root = await tempDir(t);
  const state = path.join(root, 'state');
  await serveRegistry(t, { message: 'down' }, 500);
  await assert.rejects(agentCommand(['agents', 'registry'], state), /HTTP 500/);
  await assert.rejects(access(path.join(state, 'agents.json')), /ENOENT/);
});
