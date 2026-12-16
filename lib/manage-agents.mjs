import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ROOT, stateDirectory } from './paths.mjs';
import { agentCommand, configuredAgents, listAgents, detectedClients } from './agent-registry.mjs';
import { connectAgent } from './acp-agent.mjs';

// Native Messaging gives the extension a real filesystem path without uploading
// or enumerating the contents of the user's directory. Paths never enter script text.
async function chooseDirectory(initial) {
  if (process.platform !== 'win32') throw Error('当前系统不支持 Windows 文件夹选择窗口。');
  const cwd = typeof initial === 'string' && path.isAbsolute(initial) && (await fs.stat(initial).catch(() => null))?.isDirectory() ? initial : '';
  const script = `
    $ErrorActionPreference = 'Stop'
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
    Add-Type -AssemblyName PresentationFramework
    if ('Microsoft.Win32.OpenFolderDialog' -as [type]) {
      $dialog = [Microsoft.Win32.OpenFolderDialog]::new()
      $dialog.Title = 'Mori · 选择工作目录'
      if ($env:MORI_INITIAL_FOLDER) { $dialog.InitialDirectory = $env:MORI_INITIAL_FOLDER }
      if ($dialog.ShowDialog()) { [Console]::Write($dialog.FolderName) }
    } else {
      Add-Type -AssemblyName System.Windows.Forms
      $dialog = [System.Windows.Forms.FolderBrowserDialog]::new()
      $dialog.Description = 'Mori · 选择工作目录'
      $dialog.SelectedPath = $env:MORI_INITIAL_FOLDER
      try { if ($dialog.ShowDialog() -eq 'OK') { [Console]::Write($dialog.SelectedPath) } }
      finally { $dialog.Dispose() }
    }`;
  const run = exe => promisify(execFile)(exe, ['-NoLogo', '-NoProfile', '-STA', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { windowsHide: true, env: { ...process.env, MORI_INITIAL_FOLDER: cwd }, encoding: 'utf8' });
  let result;
  try {
    result = await run('pwsh.exe').catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return run(path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'));
    });
  } catch { throw Error('无法打开 Windows 文件夹选择窗口。'); }
  const folder = result.stdout;
  if (!folder) return { ok: true, cancelled: true };
  if (!path.isAbsolute(folder) || !(await fs.stat(folder).catch(() => null))?.isDirectory()) throw Error('所选工作目录不可用。');
  return { ok: true, cwd: path.normalize(folder) };
}

// Only the installed extension can use this native messaging endpoint. Browser
// tools, content scripts and the ACP conversation socket cannot register commands.
export async function manageAgents({ operation, id, command, args = [], query = '', name, cwd, env, version }, dir = stateDirectory()) {
  const run = (...argv) => agentCommand(['agents', operation, ...argv], dir);
  switch (operation) {
    case 'mcpConfig': return { ok: true, command: process.execPath, args: [path.join(ROOT, 'bin', 'mcp-server.mjs'), '--state-dir', dir] };
    case 'selectDirectory': return chooseDirectory(cwd);
    case 'list': {
      const [agents, detected] = await Promise.all([configuredAgents(dir), detectedClients()]);
      return { ok: true, agents, detected };
    }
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
