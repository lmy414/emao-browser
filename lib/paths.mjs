import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CAMOUFOX = path.join(ROOT, 'adapters', 'camoufox');
export function stateDirectory() {
  return path.resolve(process.env.EMAO_BROWSER_STATE_DIR || path.join(os.homedir(), '.emaostudio', 'browser'));
}

export function applyStateDirectoryOption(argv) {
  const index = argv.findIndex(arg => arg === '--state-dir' || arg.startsWith('--state-dir='));
  if (index === -1) return;
  const separate = argv[index] === '--state-dir';
  const directory = separate ? argv[index + 1] : argv[index].slice('--state-dir='.length);
  if (!directory || (separate && directory.startsWith('--'))) throw Error('--state-dir 需要目录路径。');
  process.env.EMAO_BROWSER_STATE_DIR = path.resolve(directory);
  argv.splice(index, separate ? 2 : 1);
}
