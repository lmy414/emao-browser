import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { ROOT } from '../lib/paths.mjs';

export async function until(read, description, timeout = 30000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const result = await read();
    if (result) return result;
    await delay(80);
  }
  throw Error(`Timed out waiting for ${description}`);
}

async function marionette(port) {
  const socket = net.createConnection(port, '127.0.0.1');
  const packets = socket[Symbol.asyncIterator]();
  let buffer = Buffer.alloc(0);
  async function readPacket() {
    for (;;) {
      const colon = buffer.indexOf(58);
      if (colon !== -1) {
        const length = Number(buffer.subarray(0, colon).toString());
        if (buffer.length > colon + length) {
          const end = colon + 1 + length;
          const packet = JSON.parse(buffer.subarray(colon + 1, end));
          buffer = buffer.subarray(end);
          return packet;
        }
      }
      const { value, done } = await packets.next();
      if (done) throw Error('Firefox closed the Marionette connection');
      buffer = Buffer.concat([buffer, value]);
    }
  }
  socket.setTimeout(35000, () => socket.destroy(Error('Marionette request timed out')));
  let sequence = 0;
  async function command(name, parameters = {}) {
    const id = ++sequence;
    const packet = JSON.stringify([0, id, name, parameters]);
    socket.write(`${Buffer.byteLength(packet)}:${packet}`);
    const [type, responseId, error, result] = await readPacket();
    assert.equal(type, 1);
    assert.equal(responseId, id);
    if (error) throw Error(`${name}: ${error.message}\n${error.stacktrace || ''}`);
    return result;
  }
  try {
    assert.equal((await readPacket()).marionetteProtocol, 3);
    await command('WebDriver:NewSession', { capabilities: { alwaysMatch: {} } });
  } catch (error) {
    socket.destroy();
    throw error;
  }
  return { command, destroy: () => socket.destroy() };
}

export async function launchFirefox({ executable, runDir, stateDir, extension, headed }) {
  const profile = path.join(runDir, 'profile');
  const clipboard = path.join(runDir, 'clipboard.txt');
  const nativeManifest = path.join(runDir, 'native-host.json');
  const launcher = path.join(runDir, 'native-host.cmd');
  const clipboardShim = path.join(runDir, 'clipboard.cjs');
  const hostName = 'com.emaostudio.browser';
  const settings = {
    'xpinstall.signatures.required': false, 'extensions.autoDisableScopes': 0,
    'privacy.userContext.enabled': true, 'privacy.userContext.ui.enabled': true,
    'browser.shell.checkDefaultBrowser': false, 'browser.startup.homepage_override.mstone': 'ignore',
    'browser.startup.page': 0, 'browser.aboutwelcome.enabled': false,
    'browser.privateWindowSeparation.enabled': false, 'browser.shell.customIcon.enabled': false,
    'browser.firefoxbridge.enabled': false, 'default-browser-agent.enabled': false,
    'browser.newtabpage.activity-stream.asrouter.providers.onboarding': '{"id":"onboarding","enabled":false}',
    'browser.messaging-system.rsexperimentloader.enabled': false,
    'browser.tabs.groups.enabled': true, 'layout.css.devPixelsPerPx': '1',
    'ui.prefersReducedMotion': 1, 'marionette.port': 0, 'browser.dom.window.dump.enabled': true,
  };
  await fs.mkdir(profile);
  await fs.writeFile(path.join(profile, 'user.js'), Object.entries(settings)
    .map(([name, value]) => `user_pref(${JSON.stringify(name)}, ${JSON.stringify(value)});`).join('\n') + '\n');
  await fs.writeFile(launcher, `@echo off\r\n"${process.execPath}" --require "${clipboardShim}" "${path.join(ROOT, 'bin/native-host.mjs')}"\r\n`);
  await fs.writeFile(nativeManifest, JSON.stringify({ name: hostName, description: 'Isolated Firefox test host',
    path: launcher, type: 'stdio', allowed_extensions: ['browser@emaostudio.dev'] }));
  // Exercise the real stdio host while directing its PowerShell clipboard calls to a temp file.
  await fs.writeFile(clipboardShim, `
const fs = require('node:fs');
const childProcess = require('node:child_process');
const file = ${JSON.stringify(clipboard)};
childProcess.spawnSync = (command, args, options) => {
  if (command !== 'powershell.exe') throw Error('Unexpected clipboard executable');
  if (args.at(-1).includes('Get-Clipboard -Raw')) return { status: 0, stdout: fs.readFileSync(file, 'utf8') };
  if (!args.at(-1).includes('Set-Clipboard -Value')) throw Error('Unexpected clipboard operation');
  fs.writeFileSync(file, options.input, 'utf8');
  return { status: 0 };
};
require('node:module').syncBuiltinESMExports();
`);
  const env = { ...process.env, EMAO_BROWSER_STATE_DIR: stateDir, MOZ_CRASHREPORTER_DISABLE: '1', MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' };
  delete env.EMAO_BROWSER_CONTROLLER;
  delete env.MOZ_HEADLESS;
  const args = [...(process.platform === 'win32' ? ['-wait-for-browser'] : []), '-no-remote', '-profile', profile, '-marionette',
    ...(headed ? [] : ['-headless']), 'about:blank'];
  const child = spawn(executable, args, { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: !headed });
  let logs = '', exited, driver;
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { logs = (logs + chunk).slice(-10000); });
  const closed = once(child, 'close').catch(error => { exited = error; });
  child.on('exit', code => { exited = Error(`Firefox exited with code ${code}`); });
  async function close() {
    if (!exited && driver) await driver.command('Marionette:Quit', { flags: ['eForceQuit'] }).catch(() => {});
    driver?.destroy();
    if (!exited) {
      await Promise.race([closed, delay(2500, undefined, { ref: false })]);
      if (!exited) child.kill();
    }
    await closed;
  }
  try {
    const port = await until(async () => {
      if (exited) throw exited;
      const data = await fs.readFile(path.join(profile, 'MarionetteActivePort'), 'utf8').catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
      return Number(data);
    }, 'the temporary Firefox Marionette port');
    driver = await marionette(port);
    async function execute(context, sandbox, script, args) {
      await driver.command('Marionette:SetContext', { value: context });
      const result = await driver.command('WebDriver:ExecuteScript', { script, args, sandbox });
      return result.value;
    }
    const chrome = (script, ...args) => execute('chrome', null, script, args);
    const version = await chrome(`
      const [manifest, extension, hostName] = arguments;
      const { NativeManifests } = ChromeUtils.importESModule('resource://gre/modules/NativeManifests.sys.mjs');
      const { AddonManager } = ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs');
      const { FileUtils } = ChromeUtils.importESModule('resource://gre/modules/FileUtils.sys.mjs');
      return (async () => {
        await NativeManifests.init();
        // Replace only the registry lookup. Parsing, allowlisting and stdio stay in Gecko.
        NativeManifests._lookup = async (type, name, context) => {
          if (type !== 'stdio' || name !== hostName) return null;
          const parsed = await NativeManifests._tryPath(type, manifest, name, context, true);
          return parsed && { path: manifest, manifest: parsed };
        };
        await AddonManager.installTemporaryAddon(new FileUtils.File(extension));
        return Services.appinfo.version;
      })();
    `, nativeManifest, extension, hostName);
    async function selectTab(url) {
      await driver.command('Marionette:SetContext', { value: 'content' });
      await until(async () => {
        for (const handle of await driver.command('WebDriver:GetWindowHandles')) {
          await driver.command('WebDriver:SwitchToWindow', { handle, focus: false });
          if ((await driver.command('WebDriver:GetCurrentURL')).value === url) {
            await driver.command('WebDriver:SwitchToWindow', { handle });
            return true;
          }
        }
      }, `Marionette tab ${url}`);
    }
    return { version, clipboard, chrome, selectTab, content: (script, ...args) => execute('content', null, script, args),
      inspectContent: (script, ...args) => execute('content', 'system', script, args),
      command: driver.command, close, logs: () => logs };
  } catch (error) {
    await close();
    throw Error(`${error.message}\n${logs}`, { cause: error });
  }
}
