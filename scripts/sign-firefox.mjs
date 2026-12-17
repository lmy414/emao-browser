import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../lib/paths.mjs';
import metadata from '../package.json' with { type: 'json' };

const argv = process.argv.slice(2);
const prepareOnly = argv.includes('--prepare-only');
const skipSource = argv.includes('--skip-source');
const channelArg = argv.find(arg => arg.startsWith('--channel='));
const channel = channelArg ? channelArg.slice('--channel='.length) : 'unlisted';
if (!['unlisted', 'listed'].includes(channel)) {
  throw Error(`Unsupported channel "${channel}". Expected "unlisted" or "listed".`);
}

const distDir = path.join(ROOT, 'dist');
const signedDir = path.join(distDir, 'signed');
const firefoxDir = path.join(ROOT, 'adapters', 'firefox', 'extension');
const webExt = path.join(ROOT, 'node_modules', 'web-ext', 'bin', 'web-ext.js');
const unsignedXpi = `mori-firefox-${metadata.version}.xpi`;
const sourceZipPath = path.join(distDir, `mori-firefox-source-${metadata.version}.zip`);

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    stdio: 'inherit',
    encoding: 'utf8',
    windowsHide: true,
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw Error(`${path.basename(command)} ${args[0] || ''} failed with exit code ${result.status}`);
  }
}

async function copyTree(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  for (const entry of await fs.readdir(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) await copyTree(from, to);
    else if (entry.isFile()) await fs.copyFile(from, to);
  }
}

async function createSourceArchive() {
  const stageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'emao-amo-source-'));
  try {
    for (const rel of ['LICENSE', 'package.json', 'package-lock.json', 'lib/paths.mjs', 'lib/agent-channel.mjs', 'scripts/build.mjs']) {
      const target = path.join(stageDir, rel);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.copyFile(path.join(ROOT, rel), target);
    }
    await copyTree(path.join(ROOT, 'adapters', 'shared'), path.join(stageDir, 'adapters', 'shared'));
    await copyTree(path.join(ROOT, 'adapters', 'gecko', 'extension'), path.join(stageDir, 'adapters', 'gecko', 'extension'));

    const buildNotes = `# Building Mori (Firefox) from Source

## Environment
- Node.js >= 22.19.0 (tested with ${process.version})
- npm (bundled with Node.js)

## Reproducible Build Steps
\`\`\`bash
npm ci --ignore-scripts
npm run build-for-amo
\`\`\`

## Output Directory
The built Firefox extension matches:
\`adapters/firefox/extension/\`

## Bundled Files
\`scripts/build.mjs\` uses \`esbuild\` (without minification) to bundle:
- \`adapters/shared/panel.js\` -> \`panel.js\`
- \`adapters/shared/options.js\` -> \`options.js\`
- \`adapters/shared/tone-ui.js\` (Tone UI 1.2.0 Vanilla and Headless SDK) -> \`vendor/tone-ui.js\`
- \`adapters/shared/sidebar.js\` (including \`lib/agent-channel.mjs\`, Marked and Highlight.js) -> \`sidebar.js\`
- \`adapters/shared/page-tools.js\` -> \`page-tools.js\`
- \`adapters/shared/picker.js\` (including @medv/finder and dom-accessibility-api) -> \`picker.js\`
- \`adapters/shared/overlay.js\` -> \`overlay.js\`
- \`adapters/shared/extension-tools.js\` -> \`extension-tools.js\`
- \`node_modules/dom-accessibility-api\` -> \`vendor/accessibility.js\`

Background scripts, icons, HTML and CSS are copied from \`adapters/gecko/extension/\` and \`adapters/shared/\`. Third-party licenses are included in vendor/.
The build writes English and Simplified Chinese manifest messages to \`_locales/\`. The UI translation catalogs are bundled locally. The language choice is stored in browser.storage.local.

The original MIT web distributions from https://tonenote.chendahuang.com/packs/tone/ are included in \`adapters/shared/tone/\`. The build verifies sha256.json, copies tone.css and LICENSE, and extracts scoped tokens for picker.js and overlay.js. No network access to Tone UI is needed. Upstream source is at https://github.com/realchendahuang/tonenote.

## Architecture & Privacy Note for Reviewers
The native host (\`com.emaostudio.browser\`) discovers or starts a broker on \`127.0.0.1\`. The extension uses a random token to connect. On connection, the broker can initialize the default local ACP agent.
When the user sends a message, the sidebar passes the prompt, shared page content, references, available element crops and attachments to the local agent through the broker. The agent may use a remote model. The host caches visible conversation text locally. The extension stores linked page URLs, titles and recent references locally to restore workspaces.
External MCP clients can use the separate local stdio server to operate browser tabs even with the sidebar closed. Settings requests local launch paths for the MCP configuration and uses native messaging for agent management, including user-initiated registry searches and adapter installation. Mori has no hosted service or analytics.
`;
    await fs.writeFile(path.join(stageDir, 'AMO_BUILD.md'), buildNotes, 'utf8');
    await fs.mkdir(distDir, { recursive: true });
    await fs.rm(sourceZipPath, { force: true });
    run('tar', ['-a', '-cf', sourceZipPath, '-C', stageDir, 'AMO_BUILD.md', 'LICENSE', 'package.json', 'package-lock.json', 'lib', 'scripts', 'adapters']);
  } finally {
    await fs.rm(stageDir, { recursive: true, force: true });
  }
}

async function resolveCredentials() {
  let apiKey = process.env.WEB_EXT_API_KEY?.trim() || '';
  let apiSecret = process.env.WEB_EXT_API_SECRET?.trim() || '';
  if (!apiKey || !apiSecret) {
    const localCreds = await fs.readFile(path.join(ROOT, '.state', 'amo.json'), 'utf8')
      .then(JSON.parse)
      .catch(() => null);
    if (localCreds) {
      apiKey ||= String(localCreds.apiKey || localCreds.issuer || '').trim();
      apiSecret ||= String(localCreds.apiSecret || localCreds.secret || '').trim();
    }
  }
  return { apiKey, apiSecret };
}

run(process.execPath, [path.join(ROOT, 'scripts', 'build.mjs')]);
run(process.execPath, [webExt, 'lint', '--no-config-discovery', '--source-dir', firefoxDir]);
await fs.mkdir(distDir, { recursive: true });
run(process.execPath, [
  webExt, 'build', '--no-config-discovery',
  '--source-dir', firefoxDir,
  '--artifacts-dir', distDir,
  '--filename', unsignedXpi,
  '--overwrite-dest',
]);
await createSourceArchive();

console.log(`\nAMO package ready:`);
console.log(`  Extension XPI : ${path.join(distDir, unsignedXpi)}`);
console.log(`  Source Archive: ${sourceZipPath}`);

if (prepareOnly) {
  console.log('\nPrepared artifacts only (--prepare-only). Set WEB_EXT_API_KEY and WEB_EXT_API_SECRET and run `npm run sign:firefox` to submit.');
  process.exit(0);
}

const { apiKey, apiSecret } = await resolveCredentials();
if (!apiKey || !apiSecret) {
  throw Error(
    '缺少 AMO API 凭据。请先设置环境变量 WEB_EXT_API_KEY 和 WEB_EXT_API_SECRET（或在 .state/amo.json 中填写 {"apiKey":"...","apiSecret":"..."}），再运行 npm run sign:firefox。'
  );
}

await fs.mkdir(signedDir, { recursive: true });
const signArgs = [
  webExt, 'sign', '--no-config-discovery',
  '--channel', channel,
  '--source-dir', firefoxDir,
  '--artifacts-dir', signedDir,
  '--api-key', apiKey,
  '--api-secret', apiSecret,
];
if (!skipSource) {
  signArgs.push('--upload-source-code', sourceZipPath);
}

console.log(`\nSubmitting to Mozilla AMO (channel=${channel}, uploadSource=${!skipSource})...`);
run(process.execPath, signArgs);
console.log(`\nSigned XPI saved under: ${signedDir}`);
