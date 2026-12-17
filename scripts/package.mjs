import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../lib/paths.mjs';
import metadata from '../package.json' with { type: 'json' };

const dist = path.join(ROOT, 'dist');
const webExt = path.join(ROOT, 'node_modules/web-ext/bin/web-ext.js');
const npmCli = process.env.npm_execpath || path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
const sourceDirectory = adapter => path.join(ROOT, 'adapters', adapter, 'extension');

function run(script, args, capture = false) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd: ROOT, stdio: capture ? 'pipe' : 'inherit', encoding: 'utf8', windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(result.stderr || `${path.basename(script)} ${args[0]} failed (${result.status})`);
  return result.stdout;
}

run(path.join(ROOT, 'scripts/build.mjs'), []);
for (const adapter of ['firefox', 'camoufox']) {
  run(webExt, ['lint', '--no-config-discovery', '--source-dir', sourceDirectory(adapter)]);
}

await fs.mkdir(dist, { recursive: true });
const outputs = [];
for (const [adapter, extension] of [['chromium', 'zip'], ['firefox', 'xpi'], ['camoufox', 'xpi']]) {
  const filename = `mori-${adapter}-${metadata.version}.${extension}`;
  run(webExt, ['build', '--no-config-discovery', '--source-dir', sourceDirectory(adapter), '--artifacts-dir', dist, '--filename', filename,
    '--overwrite-dest', '--ignore-files', '**/.state/**', '**/.profiles/**', '**/native-runtime.json', '**/__pycache__/**']);
  outputs.push(filename);
}
const [packed] = JSON.parse(run(npmCli, ['pack', '--pack-destination', dist, '--json'], true));
for (const { path: file } of packed.files) {
  if (/(^|\/)(\.state|\.profiles|native-runtime\.json|node_modules)(\/|$)/.test(file)) throw Error('Private runtime data in package');
}
for (const adapter of ['chromium', 'firefox', 'camoufox']) {
  for (const asset of ['manifest.json', '_locales/en/messages.json', '_locales/zh_CN/messages.json',
    'vendor/tone.css', 'vendor/tone-ui.js', 'vendor/tone-LICENSE.txt']) {
    if (!packed.files.some(file => file.path === `adapters/${adapter}/extension/${asset}`)) throw Error(`Missing ${adapter} ${asset} in npm package`);
  }
}
const companion = `mori-host-${metadata.version}.tgz`;
await fs.rename(path.join(dist, packed.filename), path.join(dist, companion));
outputs.push(companion);
const hashes = await Promise.all(outputs.map(async file => {
  const data = await fs.readFile(path.join(dist, file));
  return { file, bytes: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') };
}));
await fs.writeFile(path.join(dist, 'sha256.json'), JSON.stringify(hashes, null, 2) + '\n');
console.log(JSON.stringify(hashes, null, 2));
