import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { ROOT } from '../lib/paths.mjs';

const require = createRequire(import.meta.url);
const chromium = path.join(ROOT, 'adapters/chromium/extension');
const gecko = path.join(ROOT, 'adapters/gecko/extension');
const shared = path.join(ROOT, 'adapters/shared');
const browserBundle = { bundle: true, platform: 'browser', absWorkingDir: ROOT };
const metadata = require('../package.json');
const manifest = require('../adapters/gecko/extension/manifest.json');
const sharedAssets = ['panel.html', 'panel.css', 'sidebar.html', 'sidebar.css', 'sidebar-markdown.css',
  'sidebar-transcript.css', 'sidebar-attachments.css', 'options.html', 'options.css', 'mori.css', 'fold.svg'];
const licenses = ['marked', 'highlight.js'];

const tone = path.join(shared, 'tone');
const hashes = JSON.parse(await fs.readFile(path.join(tone, 'sha256.json'), 'utf8'));
for (const [file, hash] of Object.entries(hashes)) {
  const data = await fs.readFile(path.join(tone, file));
  if (createHash('sha256').update(data).digest('hex') !== hash) throw Error(`Tone UI integrity check failed for ${file}`);
}
// Content scripts only need a handful of tokens inside their closed shadow roots.
const toneCSS = await fs.readFile(path.join(tone, 'tone.css'), 'utf8');
function shadowTheme(index) {
  return ['bg-popover', 'ink', 'bg-muted', 'bg-active', 'border-strong', 'shadow-popover', 'radius-md', 'ease-out'].map(name => {
    const values = [...toneCSS.matchAll(new RegExp(`--tone-${name}:\\s*([^;]+);`, 'g'))];
    return `--tone-${name}:${(values[index] ?? values[0])[1]};`;
  }).join('');
}
const shadowTokens = `.layer{${shadowTheme(0)}}@media(prefers-color-scheme: dark){.layer{${shadowTheme(1)}}}`;

await fs.mkdir(path.join(chromium, 'vendor'), { recursive: true });
for (const [src, dest] of [['tone.css', 'tone.css'], ['LICENSE', 'tone-LICENSE.txt']]) {
  await fs.copyFile(path.join(shared, 'tone', src), path.join(chromium, 'vendor', dest));
}
// One copy of the official Vanilla runtime and the SDK behaviors across extension pages.
await build({ ...browserBundle, entryPoints: [path.join(shared, 'tone-ui.js')], format: 'iife',
  globalName: 'MoriTone', outfile: path.join(chromium, 'vendor/tone-ui.js'),
  banner: { js: '/* Tone UI v1.2.0 · MIT · see tone-LICENSE.txt */' } });
for (const file of sharedAssets) await fs.copyFile(path.join(shared, file), path.join(chromium, file));
await fs.copyFile(path.join(ROOT, 'LICENSE'), path.join(chromium, 'LICENSE'));
await fs.copyFile(path.join(gecko, 'icon.svg'), path.join(chromium, 'icon.svg'));
for (const name of ['panel.js', 'sidebar.js', 'options.js']) {
  await build({ ...browserBundle, entryPoints: [path.join(shared, name)], format: 'iife', outfile: path.join(chromium, name) });
}
for (const name of licenses) {
  await fs.copyFile(path.join(ROOT, 'node_modules', name, 'LICENSE'), path.join(chromium, `vendor/${name}-LICENSE.txt`));
}

await build({ ...browserBundle, entryPoints: [require.resolve('dom-accessibility-api')], format: 'iife',
  globalName: 'EmaoA11y', outfile: path.join(chromium, 'vendor/accessibility.js'), legalComments: 'inline' });
await fs.copyFile(path.join(ROOT, 'node_modules/dom-accessibility-api/LICENSE.md'), path.join(chromium, 'vendor/dom-accessibility-api-LICENSE.md'));
await fs.copyFile(path.join(ROOT, 'node_modules/@medv/finder/LICENSE'), path.join(chromium, 'vendor/finder-LICENSE.txt'));
for (const name of ['page-tools.js', 'overlay.js', 'picker.js']) {
  await build({ ...browserBundle, define: { MORI_SHADOW_TOKENS: JSON.stringify(shadowTokens) },
    entryPoints: [path.join(shared, name)], format: 'iife', outfile: path.join(chromium, name) });
}
const extensionTools = { ...browserBundle, entryPoints: [path.join(shared, 'extension-tools.js')] };
await build({ ...extensionTools, format: 'esm', outfile: path.join(chromium, 'extension-tools.js') });
const geckoTools = (await build({ ...extensionTools, format: 'iife', globalName: 'EmaoExtensionTools', write: false })).outputFiles[0].contents;

async function writeLocales(output, en, zh) {
  for (const [locale, description, title] of [['en', en, 'Mori — Open agent sidebar'], ['zh_CN', zh, 'Mori — 打开 Agent 侧栏']]) {
    const dir = path.join(output, '_locales', locale);
    await fs.mkdir(dir, { recursive: true });
    const messages = { description: { message: description }, openSidebar: { message: title } };
    await fs.writeFile(path.join(dir, 'messages.json'), JSON.stringify(messages, null, 2) + '\n');
  }
}
await writeLocales(chromium, 'Chat with local ACP agents in the sidebar or let external agents control your signed-in tabs via MCP.',
  'Mori 是 AI 浏览器工作区与自动化桥梁。在侧栏连接本地 ACP Agent，或让外部 Agent 通过 MCP 操作已登录的标签页。');
for (const target of ['firefox', 'camoufox']) {
  const title = target === 'firefox' ? manifest.name : `${manifest.name} — Camoufox`;
  const output = path.join(ROOT, 'adapters', target, 'extension');
  const scope = target === 'firefox' ? 'Firefox container' : 'Camoufox identity';
  await writeLocales(output, `Chat with local ACP agents in the sidebar or let external agents control tabs in a chosen ${scope} via MCP.`,
    `Mori 是 AI 浏览器工作区与自动化桥梁。在侧栏连接本地 ACP Agent，或让外部 Agent 通过 MCP 操作指定 ${target === 'firefox' ? 'Firefox 容器中' : 'Camoufox 身份下'}的网页。`);
  await fs.mkdir(path.join(output, 'vendor'), { recursive: true });
  for (const file of ['background.js', 'browser-tools.js', 'icon.svg']) {
    await fs.copyFile(path.join(gecko, file), path.join(output, file));
  }
  for (const file of [...sharedAssets, 'vendor/tone.css', 'vendor/tone-ui.js', 'vendor/tone-LICENSE.txt', 'LICENSE', 'panel.js', 'options.js', 'sidebar.js', 'page-tools.js', 'overlay.js', 'picker.js', 'vendor/finder-LICENSE.txt',
    'vendor/accessibility.js', 'vendor/dom-accessibility-api-LICENSE.md', ...licenses.map(name => `vendor/${name}-LICENSE.txt`)]) {
    await fs.copyFile(path.join(chromium, file), path.join(output, file));
  }
  const targetManifest = { ...manifest, version: metadata.version, name: title };
  await fs.writeFile(path.join(output, 'manifest.json'), JSON.stringify(targetManifest, null, 2) + '\n');
  await fs.writeFile(path.join(output, 'target.js'), `const EMAO_GECKO_TARGET = ${JSON.stringify(target)};\n`);
  await fs.writeFile(path.join(output, 'extension-tools.js'), geckoTools);
}
console.log('已构建 Chromium、Firefox 和 Camoufox 扩展。');
