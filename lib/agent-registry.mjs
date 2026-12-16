import path from 'node:path';
import os from 'node:os';
import { randomBytes, createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { constants, realpathSync } from 'node:fs';
import { access, chmod, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';

const REGISTRY_URL = 'https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json';
const CONFIG_FILE = 'agents.json';
const MAX_SHIM_BYTES = 64 * 1024;
const MAX_REGISTRY_BYTES = 2 * 1024 * 1024;
const WIN = process.platform === 'win32';
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SEMVER = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const PACKAGE = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i;
const SECRET_FLAG = /^(?:--?|\/)(?:api[-_]?key|access[-_]?key|auth|authorization|bearer|credential|credentials|password|passwd|private[-_]?key|secret|token)(?:$|[=:])/i;
const SECRET_ASSIGNMENT = /^(?:[A-Za-z][A-Za-z0-9]*_)*(?:API_?KEY|ACCESS_?KEY|AUTH|AUTHORIZATION|BEARER|CREDENTIALS?|PASSWORD|PASSWD|PRIVATE_?KEY|SECRET|TOKEN)=/i;
const CMD_ROOT = /^%(?:dp0%|~dp0)[\\/]/i;
const PS_ROOT = /^\$(?:basedir|PSScriptRoot)[\\/]/i;
const SHIM_TOKEN = /"[^"]*"|'[^']*'|%[A-Za-z_][A-Za-z0-9_]*%|\$[A-Za-z_][A-Za-z0-9_]*|[^\s]+/g;
const USAGE = '用法：agents list | agents add <id> <executable> [args...] | agents remove <id> | agents registry [query] | agents install <registry-id>';
const BUILTINS = [
  { id: 'opencode', name: 'OpenCode', command: 'opencode', args: ['acp'], description: 'OpenCode ACP' },
  { id: 'gemini', name: 'Gemini CLI', command: 'gemini', args: ['--acp'], description: 'Gemini CLI ACP' },
  { id: 'codex-acp', name: 'Codex', command: 'codex-acp', args: [], description: 'Codex ACP' },
  { id: 'claude-agent-acp', name: 'Claude Agent', command: 'claude-agent-acp', args: [], description: 'Claude Agent ACP' },
  { id: 'pi-acp', name: 'Pi', command: 'pi-acp', args: [], description: 'Pi ACP' },
  { id: 'grok-build', name: 'Grok Build', command: 'grok', args: ['agent', 'stdio'] },
  { id: 'github-copilot-cli', name: 'GitHub Copilot', command: 'copilot', args: ['--acp'] },
  { id: 'auggie', name: 'Auggie CLI', command: 'auggie', args: ['--acp'] },
  { id: 'cline', name: 'Cline', command: 'cline', args: ['--acp'] },
  { id: 'goose', name: 'Goose', command: 'goose', args: ['acp'] },
  { id: 'kimi', name: 'Kimi CLI', command: 'kimi', args: ['acp'] },
  { id: 'kiro', name: 'Kiro CLI', command: 'kiro-cli', args: ['acp'] },
  { id: 'qwen-code', name: 'Qwen Code', command: 'qwen', args: ['--acp'] },
];

const failure = (message, code) => Object.assign(Error(message), code ? { code } : {});
const isFile = async file => { try { return (await stat(file)).isFile(); } catch { return false; } };
const isDirectory = async file => { try { return (await stat(file)).isDirectory(); } catch { return false; } };

function assertStateDir(stateDir) {
  if (typeof stateDir !== 'string' || !stateDir.trim() || stateDir.includes('\0')) throw failure('stateDir 必须是目录路径。');
}

function expandHome(value) {
  if (value === '~') return os.homedir();
  return /^~[\\/]/.test(value) ? path.join(os.homedir(), value.slice(2)) : value;
}

function unquote(value) {
  const trimmed = value.trim();
  return trimmed.length > 1 && trimmed.startsWith('"') && trimmed.endsWith('"') ? trimmed.slice(1, -1) : trimmed;
}

function envValue(env, name) {
  if (!env) return undefined;
  if (env[name] !== undefined) return env[name];
  if (!WIN) return undefined;
  const key = Object.keys(env).find(item => item.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : env[key];
}

function mergedEnv(extra) {
  const env = { ...process.env };
  for (const [key, value] of Object.entries(extra || {})) {
    if (WIN) for (const existing of Object.keys(env)) if (existing.toLowerCase() === key.toLowerCase()) delete env[existing];
    env[key] = value;
  }
  return env;
}

function pathExtensions(env) {
  const extensions = (envValue(env, 'PATHEXT') || '.COM;.EXE;.BAT;.CMD').split(';').map(item => item.trim()).filter(Boolean);
  if (!extensions.some(item => item.toLowerCase() === '.ps1')) extensions.push('.PS1');
  return [...new Set(extensions.map(item => item.toLowerCase()))];
}

async function commandCandidates(command, { baseDir = process.cwd(), env = process.env } = {}) {
  const value = expandHome(command);
  if (path.isAbsolute(value) || /[\\/]/.test(value)) {
    const file = path.resolve(baseDir, value);
    return (await isFile(file)) ? [file] : [];
  }
  const directories = String(envValue(env, 'PATH') || '').split(path.delimiter)
    .map(directory => directory.trim().replace(/^"(.*)"$/, '$1')).filter(Boolean);
  const extensions = WIN ? pathExtensions(env) : [''];
  const extension = path.extname(value).toLowerCase();
  const variants = extension ? [value] : [value, ...extensions.map(item => value + item)];
  const files = [];
  const seen = new Set();
  for (const directory of directories) {
    for (const variant of variants) {
      const file = path.resolve(directory, variant);
      const key = WIN ? file.toLowerCase() : file;
      if (seen.has(key) || !(await isFile(file))) continue;
      if (!WIN && !['.js', '.cjs', '.mjs'].includes(path.extname(file).toLowerCase())) {
        try { await access(file, constants.X_OK); } catch { continue; }
      }
      seen.add(key);
      files.push(file);
    }
  }
  return files;
}

function shimTarget(value, directory) {
  const root = CMD_ROOT.test(value) ? CMD_ROOT : PS_ROOT.test(value) ? PS_ROOT : null;
  if (!root) return null;
  const relative = value.replace(root, '');
  if (!relative || /[$%`\0]/.test(relative)) return null;
  const target = path.resolve(directory, relative);
  return /(^|[\\/])node_modules[\\/]/i.test(target) ? target : null;
}

function shimAssignments(text, directory) {
  const assignments = new Map();
  const patterns = [
    /^\s*SET\s+"([A-Za-z_][A-Za-z0-9_]*)=([^"]+)"\s*$/gim,
    /^\s*\$([A-Za-z_][A-Za-z0-9_]*)\s*=\s*"([^"]+)"\s*$/gim,
    /^\s*\$([A-Za-z_][A-Za-z0-9_]*)\s*=\s*'([^']+)'\s*$/gim,
  ];
  for (const pattern of patterns) for (const match of text.matchAll(pattern)) {
    if (assignments.has(match[1])) continue;
    const target = shimTarget(match[2].trim(), directory);
    if (target) assignments.set(match[1], target);
  }
  return assignments;
}

function shimLineTargets(line, assignments, directory) {
  const targets = [];
  for (const token of line.match(SHIM_TOKEN) || []) {
    const quoted = token.length > 1 && (token[0] === '"' || token[0] === "'") && token.at(-1) === token[0];
    const value = quoted ? token.slice(1, -1) : token;
    let target = null;
    if (/^%[A-Za-z_][A-Za-z0-9_]*%$/.test(value)) target = assignments.get(value.slice(1, -1)) || null;
    else if (/^\$[A-Za-z_][A-Za-z0-9_]*$/.test(value)) target = assignments.get(value.slice(1)) || null;
    else target = shimTarget(value, directory);
    if (target) targets.push(target);
  }
  return targets;
}

async function parseShim(file) {
  const info = await stat(file).catch(() => null);
  const message = `无法安全解析 npm 启动脚本 ${path.basename(file)}，请直接指定其中的 .exe、.js、.cjs 或 .mjs 目标。`;
  if (!info?.isFile() || info.size > MAX_SHIM_BYTES) throw failure(message, 'UNSAFE_SHIM');
  const directory = path.dirname(file);
  const text = await readFile(file, 'utf8');
  const assignments = shimAssignments(text, directory);
  for (const line of text.split(/\r?\n/)) {
    if (!line.includes('%*') && !line.includes('$args')) continue;
    const targets = shimLineTargets(line, assignments, directory);
    for (let index = targets.length - 1; index >= 0; index--) {
      const target = targets[index];
      if (!(await isFile(target))) continue;
      const extension = path.extname(target).toLowerCase();
      if (['.js', '.cjs', '.mjs'].includes(extension)) return { command: process.execPath, args: [target] };
      if (['.exe', '.com'].includes(extension)) return { command: target, args: [] };
    }
  }
  throw failure(message, 'UNSAFE_SHIM');
}

async function classify(file) {
  const extension = path.extname(file).toLowerCase();
  if (WIN && ['.cmd', '.bat', '.ps1'].includes(extension)) return parseShim(file);
  if (['.js', '.cjs', '.mjs'].includes(extension)) return { command: process.execPath, args: [file] };
  if (WIN) {
    if (['.exe', '.com'].includes(extension)) return { command: file, args: [] };
    throw failure(`无法直接在 Windows 上启动 ${path.basename(file)}；请指定 .exe、.js、.cjs 或 .mjs 文件。`, 'UNSAFE_TARGET');
  }
  if (['.cmd', '.bat', '.ps1'].includes(extension)) throw failure('Windows 启动脚本只能在 Windows 上使用。', 'UNSAFE_TARGET');
  return { command: file, args: [] };
}

async function resolveCommand(command, args, options = {}) {
  const files = await commandCandidates(command, options);
  let blocked;
  for (const file of files) {
    try {
      const launch = await classify(file);
      return { command: launch.command, args: [...launch.args, ...args] };
    } catch (error) {
      if (error.code !== 'UNSAFE_SHIM' && error.code !== 'UNSAFE_TARGET') throw error;
      blocked = error;
    }
  }
  if (blocked) throw blocked;
  return null;
}

function validateEntry(raw, index) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw failure(`agents.json 第 ${index + 1} 项格式无效。`);
  const { id, name = id, command, args = [], cwd, description, env } = raw;
  if (typeof id !== 'string' || !ID.test(id)) throw failure(`agents.json 第 ${index + 1} 项的 id 无效。`);
  if (typeof name !== 'string' || !name.trim() || /[\0\r\n]/.test(name)) throw failure(`Agent "${id}" 的 name 无效。`);
  if (typeof command !== 'string' || !unquote(command) || command.includes('\0')) throw failure(`Agent "${id}" 的 command 无效。`);
  if (!Array.isArray(args) || args.some(arg => typeof arg !== 'string' || arg.includes('\0'))) throw failure(`Agent "${id}" 的 args 必须是字符串数组。`);
  if (cwd !== undefined && (typeof cwd !== 'string' || !unquote(cwd) || cwd.includes('\0'))) throw failure(`Agent "${id}" 的 cwd 无效。`);
  if (description !== undefined && (typeof description !== 'string' || description.includes('\0'))) throw failure(`Agent "${id}" 的 description 无效。`);
  if (env !== undefined && (!env || typeof env !== 'object' || Array.isArray(env))) throw failure(`Agent "${id}" 的 env 必须是字符串键值对。`);
  if (env) for (const [key, value] of Object.entries(env)) {
    if (!key || key.includes('=') || key.includes('\0') || ['__proto__', 'constructor', 'prototype'].includes(key)) throw failure(`Agent "${id}" 的 env 键无效。`);
    if (typeof value !== 'string' || value.includes('\0')) throw failure(`Agent "${id}" 的 env 值必须是字符串。`);
  }
  return {
    ...raw, id, name: name.trim(), command: unquote(command), args,
    cwd: cwd === undefined ? undefined : unquote(cwd), description, env,
  };
}

async function readConfig(stateDir) {
  const file = path.join(path.resolve(stateDir), CONFIG_FILE);
  let text;
  try {
    text = await readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return { data: { agents: [] }, entries: [], file };
    throw error;
  }
  let data;
  try { data = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw failure('agents.json 不是有效的 JSON。'); }
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.agents)) {
    throw failure('agents.json 必须形如 {agents:[{id,name,command,args}]}。');
  }
  const seen = new Set();
  const entries = data.agents.map((raw, index) => {
    const entry = validateEntry(raw, index);
    const key = entry.id.toLowerCase();
    if (seen.has(key)) throw failure(`agents.json 中 id 重复：${entry.id}`);
    seen.add(key);
    return entry;
  });
  return { data, entries, file };
}

async function writeConfig(stateDir, data) {
  const directory = path.resolve(stateDir);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, CONFIG_FILE);
  const temporary = path.join(directory, `.${CONFIG_FILE}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`);
  try {
    await writeFile(temporary, `${JSON.stringify(data, null, 2)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    await chmod(temporary, 0o600).catch(() => {});
    await rename(temporary, file);
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
  await chmod(file, 0o600).catch(() => {});
  return file;
}

async function materialize(entry, baseDir) {
  // Relative config paths stay stable across clients: cwd against the config
  // directory, the executable against cwd when one is configured.
  const cwd = entry.cwd ? path.resolve(baseDir, expandHome(entry.cwd)) : undefined;
  if (cwd && !(await isDirectory(cwd))) throw failure(`Agent "${entry.id}" 的 cwd 不存在或不是目录：${cwd}`);
  const env = entry.env ? { ...entry.env } : undefined;
  const launch = await resolveCommand(expandHome(entry.command), entry.args, { baseDir: cwd || baseDir, env: mergedEnv(env) });
  if (!launch) throw failure(`agents.json 中的 Agent "${entry.id}" 无法定位可执行文件，请检查 command 或 PATH。`, 'COMMAND_NOT_FOUND');
  const agent = { id: entry.id, name: entry.name, command: launch.command, args: launch.args };
  if (cwd) agent.cwd = cwd;
  if (entry.description !== undefined) agent.description = entry.description;
  if (env) agent.env = env;
  return agent;
}

function redactArgs(args) {
  const result = [];
  let hide = false;
  let header = false;
  for (const arg of args) {
    if (hide) { result.push('[redacted]'); hide = false; continue; }
    if (header) {
      header = false;
      result.push(/^authorization:/i.test(arg) ? 'Authorization: [redacted]' : arg);
      continue;
    }
    if (/^authorization:/i.test(arg)) { result.push('Authorization: [redacted]'); continue; }
    if (SECRET_ASSIGNMENT.test(arg)) { result.push(`${arg.slice(0, arg.indexOf('=') + 1)}[redacted]`); continue; }
    if (/^--?(?:h|header)=/i.test(arg) && /authorization:/i.test(arg)) {
      result.push(`${arg.slice(0, arg.indexOf('=') + 1)}[redacted]`);
      continue;
    }
    if (SECRET_FLAG.test(arg)) {
      const separator = arg.search(/[=:]/);
      if (separator > 1) result.push(`${arg.slice(0, separator + 1)}[redacted]`);
      else { result.push(arg); hide = true; }
      continue;
    }
    result.push(arg);
    if (arg === '-H' || arg === '--header') header = true;
  }
  return result;
}

function publicAgent(agent) {
  const result = { id: agent.id, name: agent.name, command: agent.command, args: redactArgs(agent.args) };
  if (agent.cwd !== undefined) result.cwd = agent.cwd;
  if (agent.description !== undefined) result.description = agent.description;
  return result;
}

function text(value, max) {
  return typeof value === 'string' ? value.replace(/[\0\r\n]+/g, ' ').trim().slice(0, max) : '';
}

function distributionKinds(entry) {
  const distribution = entry?.distribution;
  if (!distribution || typeof distribution !== 'object' || Array.isArray(distribution)) return [];
  return Object.keys(distribution).filter(key => distribution[key] && typeof distribution[key] === 'object' && !Array.isArray(distribution[key]));
}

function npxInfo(entry) {
  const npx = entry?.distribution?.npx;
  if (!npx || typeof npx !== 'object' || Array.isArray(npx)) return null;
  const spec = typeof npx.package === 'string' ? npx.package.trim() : '';
  const declared = npx.args;
  const args = Array.isArray(declared) ? declared : [];
  return {
    package: spec,
    pinned: parsePinnedPackage(spec),
    args,
    argsValid: declared === undefined || (Array.isArray(declared) && declared.every(arg => typeof arg === 'string' && !arg.includes('\0'))),
  };
}

function parsePinnedPackage(spec) {
  if (typeof spec !== 'string' || !spec) return null;
  const separator = spec.lastIndexOf('@');
  if (separator <= 0) return null;
  const name = spec.slice(0, separator);
  const version = spec.slice(separator + 1);
  if (!PACKAGE.test(name) || !SEMVER.test(version)) return null;
  return { name, version, spec: `${name}@${version}` };
}

function installHint(entry, distribution, npx) {
  if (npx && !npx.package) return '该条目的 npx 包信息不完整，已禁用自动安装；请用 agents add 指定可执行文件。';
  if (npx && !npx.pinned) return '该条目的 npx 包未固定版本，已禁用自动安装；请用 agents add 指定固定版本的可执行命令。';
  if (npx && !npx.argsValid) return '该条目的 npx 参数无效，已禁用自动安装；请用 agents add 指定可执行文件。';
  return `该条目提供 ${distribution.join('、') || '未知'} 分发，请用 agents add ${entry.id} <可执行文件> 手动接入。`;
}

function windowsBuild(entry) {
  if (!WIN || !['arm64', 'x64'].includes(process.arch)) return;
  const build = entry.distribution?.binary?.[process.arch === 'arm64' ? 'windows-aarch64' : 'windows-x86_64'];
  if (!/^https:\/\/.+\.(zip|exe)$/i.test(build?.archive) || !/^[a-f\d]{64}$/i.test(build.sha256)) return;
  if (!/^([.][\\/])?[\w+.-]+([\\/][\w+.-]+)*\.exe$/i.test(build.cmd) || build.cmd.includes('..')) return;
  if (build.args && (!Array.isArray(build.args) || build.args.some(arg => typeof arg !== 'string'))) return;
  return build;
}

async function installBinary(entry, build, stateDir) {
  const dir = path.resolve(stateDir, 'agents', `${entry.id}-${randomBytes(8).toString('hex')}`);
  await mkdir(dir, { recursive: true });
  try {
    const command = path.resolve(dir, build.cmd);
    const zip = /\.zip$/i.test(build.archive);
    const file = zip ? path.join(dir, 'download.zip') : command;
    const response = await fetch(build.archive, { signal: AbortSignal.timeout(180000) });
    if (!response.ok) throw Error(`下载失败 HTTP ${response.status}`);
    const hash = createHash('sha256');
    await pipeline(response.body, async function* (chunks) {
      for await (const chunk of chunks) { hash.update(chunk); yield chunk; }
    }, createWriteStream(file, { flags: 'wx' }));
    if (hash.digest('hex') !== build.sha256.toLowerCase()) throw Error('安装包 SHA-256 校验失败。');
    if (zip) {
      const { default: extract } = await import('extract-zip');
      await extract(file, { dir, onEntry(item) {
        if ((item.externalFileAttributes >>> 28) === 10) throw Error('不支持含符号链接的压缩包。');
      } });
      await rm(file);
    }
    if (!await isFile(command)) throw Error('安装包内缺少目标文件。');
    return { command, args: build.args || [] };
  } catch (error) { await rm(dir, { recursive: true, force: true }); throw error; }
}

function registrySummary(entry) {
  const npx = npxInfo(entry);
  const distribution = distributionKinds(entry);
  const installable = Boolean((npx?.pinned && npx.argsValid) || (!npx && windowsBuild(entry)));
  const summary = {
    id: entry.id,
    name: text(entry.name, 100) || entry.id,
    version: text(entry.version, 50),
    description: text(entry.description, 300),
    distribution,
    installable,
  };
  if (npx?.package) summary.package = npx.package;
  if (!installable) summary.hint = installHint(entry, distribution, npx);
  return summary;
}

async function fetchRegistry() {
  // Production uses the official CDN; the environment override is for offline
  // mirrors and tests that must not touch the network.
  const address = process.env.EMAO_BROWSER_AGENT_REGISTRY_URL || REGISTRY_URL;
  let url;
  try { url = new URL(address); } catch { throw failure('ACP 注册表地址无效。', 'REGISTRY_INVALID'); }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw failure('ACP 注册表地址必须是 HTTP(S)。', 'REGISTRY_INVALID');
  let response;
  try {
    response = await fetch(url.href, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  } catch (error) {
    const reason = error?.cause?.code || error?.name || '网络错误';
    throw failure(`无法读取 ACP 注册表（${reason}）。`, 'REGISTRY_FETCH_FAILED');
  }
  if (response.ok === false || (typeof response.status === 'number' && response.status >= 400)) {
    throw failure(`ACP 注册表返回 HTTP ${response.status || '错误'}。`, 'REGISTRY_FETCH_FAILED');
  }
  let data;
  if (typeof response.text === 'function') {
    const body = await response.text();
    if (Buffer.byteLength(body) > MAX_REGISTRY_BYTES) throw failure('ACP 注册表响应过大。', 'REGISTRY_INVALID');
    try { data = JSON.parse(body.replace(/^\uFEFF/, '')); } catch { throw failure('ACP 注册表返回的不是有效 JSON。', 'REGISTRY_INVALID'); }
  } else if (typeof response.json === 'function') {
    try { data = await response.json(); } catch { throw failure('ACP 注册表返回的不是有效 JSON。', 'REGISTRY_INVALID'); }
  } else {
    throw failure('ACP 注册表响应无法解析。', 'REGISTRY_INVALID');
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.agents)) throw failure('ACP 注册表格式无效。', 'REGISTRY_INVALID');
  return data.agents.filter(entry => entry && typeof entry === 'object' && typeof entry.id === 'string' && ID.test(entry.id));
}

async function findNpxCli(env = process.env) {
  // Prefer the npm CLI that launched this process, then Node's bundled npm.
  const override = envValue(env, 'EMAO_BROWSER_NPX_CLI');
  if (override) {
    const file = path.resolve(String(override));
    return (await isFile(file)) ? file : null;
  }
  const candidates = [];
  const execpath = envValue(env, 'npm_execpath');
  if (execpath) {
    const file = path.resolve(execpath);
    candidates.push(path.basename(file).toLowerCase() === 'npx-cli.js' ? file : path.join(path.dirname(file), 'npx-cli.js'));
  }
  const npmCli = envValue(env, 'npm_cli');
  if (npmCli && (path.isAbsolute(npmCli) || /[\\/]/.test(npmCli))) candidates.push(path.join(path.dirname(path.resolve(npmCli)), 'npx-cli.js'));
  const nodeDirectories = new Set([path.dirname(process.execPath)]);
  try { nodeDirectories.add(path.dirname(realpathSync(process.execPath))); } catch {}
  for (const nodeDirectory of nodeDirectories) {
    candidates.push(path.join(nodeDirectory, 'node_modules', 'npm', 'bin', 'npx-cli.js'));
    candidates.push(path.resolve(nodeDirectory, '..', 'lib', 'node_modules', 'npm', 'bin', 'npx-cli.js'));
  }
  const appData = envValue(env, 'APPDATA');
  if (appData) candidates.push(path.join(appData, 'npm', 'node_modules', 'npm', 'bin', 'npx-cli.js'));
  const prefix = envValue(env, 'npm_config_prefix') || envValue(env, 'NPM_CONFIG_PREFIX');
  if (prefix) candidates.push(path.join(path.resolve(prefix), 'node_modules', 'npm', 'bin', 'npx-cli.js'));
  for (const file of new Set(candidates)) if (await isFile(file)) return path.resolve(file);
  return null;
}

export async function configuredAgents(stateDir) {
  const { entries } = await readConfig(stateDir);
  // A removed executable must not make its own configuration impossible to remove.
  const configured = entries.map(a => ({ ...publicAgent(a), removable: true }));
  const local = await discoverLocal(entries, stateDir);
  return [...configured, ...local.map(a => ({ ...publicAgent(a), removable: false }))];
}

// Runtime entries include private environment overrides. Never return these to the UI.
export async function listAgents(stateDir) {
  assertStateDir(stateDir);
  const config = await readConfig(stateDir);
  const baseDir = path.dirname(config.file);
  const agents = [];
  for (const entry of config.entries) agents.push(await materialize(entry, baseDir));
  return [...agents, ...await discoverLocal(agents, baseDir)];
}

async function discoverLocal(configured, baseDir) {
  const known = new Set(configured.map(agent => agent.id.toLowerCase()));
  if (known.has('claude-acp')) known.add('claude-agent-acp');
  const agents = await Promise.all(BUILTINS.map(async builtin => {
    if (known.has(builtin.id)) return;
    const launch = await resolveCommand(builtin.command, builtin.args, { baseDir, env: process.env }).catch(() => null);
    if (launch) return { ...builtin, ...launch };
  }));
  return agents.filter(Boolean);
}

/**
 * 执行 agents 子命令，返回可安全 JSON.stringify 的对象（不含 env 和凭据）。
 * 只有 add、remove、install 会写 stateDir/agents.json。
 */
export async function detectedClients() {
  const adapters = [['codex-acp', 'codex'], ['claude-acp', 'claude'], ['pi-acp', 'pi']];
  const clients = await Promise.all(adapters.map(async ([id, command]) => {
    if (await resolveCommand(command, []).catch(() => null)) return id;
  }));
  return clients.filter(Boolean);
}

export async function agentCommand(argv, stateDir, options = {}) {
  if (!Array.isArray(argv) || argv[0] !== 'agents') throw failure(USAGE);
  assertStateDir(stateDir);
  const [, subcommand, ...rest] = argv;
  if (subcommand === 'list') {
    if (rest.length) throw failure('用法：agents list');
    const agents = await listAgents(stateDir);
    return { ok: true, action: 'list', count: agents.length, agents: agents.map(publicAgent) };
  }
  if (subcommand === 'add') {
    const [id, executable, ...args] = rest;
    if (typeof id !== 'string' || typeof executable !== 'string' || !executable || executable.includes('\0')) throw failure('用法：agents add <id> <executable> [args...]');
    if (!ID.test(id)) throw failure('Agent id 无效：只允许字母、数字、点、下划线和短横线，最长 64 个字符。');
    if (args.some(arg => typeof arg !== 'string' || arg.includes('\0'))) throw failure('命令参数必须是字符串。');
    const config = await readConfig(stateDir);
    if (config.entries.some(entry => entry.id.toLowerCase() === id.toLowerCase())) throw failure(`Agent "${id}" 已存在于 agents.json，请先 remove。`);
    const custom = validateEntry({ id, command: executable, args, name: options.name || id, cwd: options.cwd || undefined, env: options.env }, 0);
    if (custom.cwd && (!path.isAbsolute(custom.cwd) || !await isDirectory(custom.cwd))) throw failure('请填写已存在的绝对工作目录。');
    const launch = await resolveCommand(expandHome(unquote(executable)), args, { baseDir: custom.cwd || process.cwd(), env: mergedEnv(custom.env) });
    if (!launch) throw failure('无法定位可执行文件。请传入绝对路径，或确认它在 PATH 中。', 'COMMAND_NOT_FOUND');
    const entry = { ...custom, command: launch.command, args: launch.args };
    await writeConfig(stateDir, { ...config.data, agents: [...config.data.agents, entry] });
    return { ok: true, action: 'add', path: config.file, agent: publicAgent(entry) };
  }
  if (subcommand === 'remove') {
    const [id, ...extra] = rest;
    if (typeof id !== 'string' || !id || extra.length) throw failure('用法：agents remove <id>');
    const config = await readConfig(stateDir);
    const index = config.entries.findIndex(entry => entry.id.toLowerCase() === id.toLowerCase());
    if (index === -1) throw failure(`agents.json 中没有 Agent "${id}"。`);
    await writeConfig(stateDir, { ...config.data, agents: config.data.agents.filter((_, position) => position !== index) });
    return { ok: true, action: 'remove', id: config.entries[index].id, path: config.file };
  }
  if (subcommand === 'registry') {
    if (rest.some(item => typeof item !== 'string')) throw failure('用法：agents registry [query]');
    const query = rest.join(' ').trim();
    const entries = await fetchRegistry();
    const needle = query.toLowerCase();
    const matches = needle ? entries.filter(entry => {
      const npx = npxInfo(entry);
      return [entry.id, entry.name, entry.description, npx?.package].some(value => typeof value === 'string' && value.toLowerCase().includes(needle));
    }) : entries;
    return { ok: true, action: 'registry', query: query || null, count: matches.length, total: entries.length, agents: matches.map(registrySummary) };
  }
  if (subcommand === 'install') {
    const [id, ...extra] = rest;
    if (typeof id !== 'string' || !id || extra.length) throw failure('用法：agents install <registry-id>');
    const config = await readConfig(stateDir);
    if (config.entries.some(entry => entry.id.toLowerCase() === id.toLowerCase())) throw failure(`Agent "${id}" 已存在于 agents.json，请先 remove。`);
    const entries = await fetchRegistry();
    const entry = entries.find(item => item.id === id);
    if (!entry) throw failure(`ACP 注册表中没有 "${id}"。可运行 agents registry [query] 查找。`);
    if (options.version && options.version !== entry.version) throw failure('市场版本已更新，请刷新后重新选择。');
    const npx = npxInfo(entry);
    if (!npx && windowsBuild(entry)) {
      const agent = { id, name: text(entry.name, 100) || id, ...await installBinary(entry, windowsBuild(entry), stateDir) };
      await writeConfig(stateDir, { ...config.data, agents: [...config.data.agents, agent] });
      return { ok: true, action: 'install', agent: publicAgent(agent) };
    }
    const distribution = distributionKinds(entry);
    if (!npx) throw failure(`"${id}" 不支持自动安装（${distribution.join('、') || '未知'} 分发）。请用 agents add ${id} <可执行文件> 手动接入。`, 'UNSUPPORTED_DISTRIBUTION');
    if (!npx.package) throw failure(`"${id}" 的 npx 包信息不完整，已拒绝自动安装。请用 agents add ${id} <可执行文件> 手动接入。`, 'UNSUPPORTED_DISTRIBUTION');
    if (!npx.pinned) throw failure(`"${id}" 的 npx 包未固定版本，已拒绝自动安装。请用 agents add ${id} <可执行文件> 手动接入。`, 'UNPINNED_PACKAGE');
    if (!npx.argsValid) throw failure(`"${id}" 的 npx 参数无效，已拒绝自动安装。`, 'UNSUPPORTED_DISTRIBUTION');
    const npxCli = await findNpxCli();
    if (!npxCli) throw failure('未找到本机 npm/npx（npx-cli.js）。请用 agents add 指定可执行文件，或设置 EMAO_BROWSER_NPX_CLI。', 'NPX_NOT_FOUND');
    const agent = {
      id: entry.id,
      name: text(entry.name, 100) || entry.id,
      command: process.execPath,
      args: [npxCli, '-y', npx.pinned.spec, ...npx.args],
    };
    if (options.provision) {
      // Install once, then launch the package entry point directly without npx on every cold start.
      const dir = path.resolve(stateDir, 'agents', `${id}-${randomBytes(8).toString('hex')}`);
      await mkdir(dir, { recursive: true });
      try {
        const npm = path.join(path.dirname(npxCli), 'npm-cli.js');
        await promisify(execFile)(process.execPath, [npm, 'install', '--prefix', dir, '--no-fund', '--no-audit', npx.pinned.spec],
          { cwd: dir, windowsHide: true, timeout: 180000 });
        const pkg = npx.pinned.spec.slice(0, npx.pinned.spec.lastIndexOf('@'));
        const manifest = JSON.parse(await readFile(path.join(dir, 'node_modules', pkg, 'package.json'), 'utf8'));
        const name = pkg.split('/').at(-1);
        const bin = typeof manifest.bin === 'string' || manifest.bin?.[name] ? name : Object.keys(manifest.bin || {})[0];
        if (!bin || !/^[\w.-]+$/.test(bin)) throw failure('该包没有可执行入口。');
        const launch = await resolveCommand(path.join(dir, 'node_modules', '.bin', bin + (WIN ? '.cmd' : '')), npx.args);
        if (launch) Object.assign(agent, launch); // Native shims still use npm's pinned launcher.
        await writeConfig(stateDir, { ...config.data, agents: [...config.data.agents, agent] });
        return { ok: true, action: 'install', agent: publicAgent(agent) };
      } catch (error) { await rm(dir, { recursive: true, force: true }); throw failure(`安装失败：${error.message.slice(0, 300)}`); }
    }
    await writeConfig(stateDir, { ...config.data, agents: [...config.data.agents, agent] });
    return {
      ok: true, action: 'install', path: config.file, package: npx.pinned.spec,
      agent: publicAgent(agent),
      note: '已写入配置，未下载或运行任何包；首次启动该 Agent 时 npx 会按固定版本下载并运行。',
    };
  }
  throw failure(USAGE);
}
