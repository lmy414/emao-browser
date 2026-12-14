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
const unsignedXpi = `emao-browser-firefox-${metadata.version}.xpi`;
const sourceZipPath = path.join(distDir, `emao-browser-firefox-source-${metadata.version}.zip`);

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

    const buildNotes = `# Building Emao Browser (Firefox) from Source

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
- \`adapters/shared/sidebar.js\` (including \`lib/agent-channel.mjs\`, Marked and Highlight.js) -> \`sidebar.js\`
- \`adapters/shared/page-tools.js\` -> \`page-tools.js\`
- \`adapters/shared/overlay.js\` -> \`overlay.js\`
- \`adapters/shared/extension-tools.js\` -> \`extension-tools.js\`
- \`node_modules/dom-accessibility-api\` -> \`vendor/accessibility.js\`

Background scripts, icons, HTML and CSS are copied from \`adapters/gecko/extension/\` and \`adapters/shared/\`. Third-party licenses are included in vendor/.

## Architecture & Privacy Note for Reviewers
This extension is a local-only bridge for the Emao Browser companion host (\`com.emaostudio.browser\`).
It only discovers and connects to a user-started localhost broker on \`127.0.0.1\` using a per-session random bearer token.
The side panel sends prompts, selected page text and attachments to the local broker when the user sends a message. The selected ACP agent may use a remote model. Settings uses native messaging for local agent management, including user-initiated queries to the official ACP Registry. Emao has no hosted service or analytics.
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
