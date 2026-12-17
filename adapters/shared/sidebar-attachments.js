import { tr } from './i18n.js';
// User attachments for the sidebar composer: images, text/code files, pasted images
// and an explicit screenshot of the visible page. Everything stays in this page;
// only ACP content blocks leave it when the host calls blocks().
import { h, icon, basename, hostOf, clampText } from './sidebar-dom.js';

const MAX_TOTAL_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_SIDE = 8192;
const MAX_IMAGE_PIXELS = 24_000_000;
const PREVIEW_CHARS = 20000;
const NAME_CHARS = 120;
const CONTROL_OR_BIDI = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g;

const IMAGE_TYPES = {
  png: { mimeType: 'image/png', extension: 'png' },
  jpeg: { mimeType: 'image/jpeg', extension: 'jpg' },
  webp: { mimeType: 'image/webp', extension: 'webp' },
  gif: { mimeType: 'image/gif', extension: 'gif' },
};

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);
const TEXT_EXTENSIONS = new Set([
  'txt', 'text', 'md', 'markdown', 'mdx', 'rst', 'org', 'adoc', 'log', 'csv', 'tsv',
  'json', 'jsonc', 'json5', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'env', 'properties',
  'xml', 'html', 'htm', 'xhtml', 'css', 'scss', 'sass', 'less', 'styl',
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'mts', 'cts', 'vue', 'svelte', 'astro',
  'py', 'pyi', 'rb', 'php', 'go', 'rs', 'java', 'kt', 'kts', 'swift', 'c', 'h', 'cc', 'cpp',
  'cxx', 'hpp', 'hh', 'cs', 'fs', 'vb', 'sh', 'bash', 'zsh', 'fish', 'ps1', 'psm1', 'bat', 'cmd',
  'sql', 'graphql', 'gql', 'tf', 'hcl', 'gradle', 'groovy', 'lua', 'pl', 'pm', 'r', 'jl', 'dart',
  'ex', 'exs', 'erl', 'hrl', 'clj', 'cljs', 'scala', 'sol', 'asm', 's', 'wat', 'wast',
]);
const CODE_EXTENSIONS = new Set([
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'mts', 'cts', 'vue', 'svelte', 'astro', 'py', 'rb',
  'php', 'go', 'rs', 'java', 'kt', 'kts', 'swift', 'c', 'h', 'cc', 'cpp', 'cxx', 'hpp', 'hh',
  'cs', 'fs', 'vb', 'sh', 'bash', 'zsh', 'fish', 'ps1', 'psm1', 'bat', 'cmd', 'sql', 'graphql',
  'gql', 'tf', 'hcl', 'gradle', 'groovy', 'lua', 'pl', 'pm', 'r', 'jl', 'dart', 'ex', 'exs',
  'erl', 'hrl', 'clj', 'cljs', 'scala', 'sol', 'asm', 's', 'wat', 'wast', 'json', 'jsonc',
  'json5', 'yaml', 'yml', 'toml', 'xml', 'html', 'htm', 'xhtml', 'css', 'scss', 'sass', 'less', 'styl',
]);
const TEXT_NAMES = new Set([
  'readme', 'license', 'licence', 'makefile', 'dockerfile', 'containerfile', 'procfile',
  'gemfile', 'rakefile', 'justfile', 'cmakelists.txt', '.gitignore', '.dockerignore', '.env',
  '.editorconfig', '.npmrc', '.prettierrc', '.eslintrc', '.babelrc', '.gitattributes',
]);
const TEXT_MIME = new Set([
  'application/json', 'application/xml', 'application/javascript', 'application/x-javascript',
  'application/x-yaml', 'application/yaml', 'application/toml', 'application/sql',
  'application/graphql', 'application/x-httpd-php',
]);

const ACCEPT = [
  ...Object.values(IMAGE_TYPES).map(type => `.${type.extension}`),
  '.jpeg', '.webp', '.gif',
  ...TEXT_EXTENSIONS,
  'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'text/*',
  'application/json', 'application/xml', 'application/javascript',
].map(value => (value.startsWith('.') || value.includes('/') ? value : `.${value}`))
  .filter((value, index, list) => list.indexOf(value) === index)
  .join(',');

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Number((bytes / 1024).toFixed(1))} KiB`;
  return `${Number((bytes / (1024 * 1024)).toFixed(1))} MiB`;
}

function extensionOf(name) {
  const text = String(name ?? '');
  const index = text.lastIndexOf('.');
  return index > 0 ? text.slice(index + 1).toLowerCase() : '';
}

function withExtension(name, extension) {
  const base = String(name ?? '').replace(/\.(?:png|jpe?g|webp|gif)$/i, '') || tr('附件');
  const room = Math.max(1, NAME_CHARS - extension.length - 1);
  const characters = Array.from(base);
  const stem = characters.length > room ? `${characters.slice(0, room - 1).join('')}…` : base;
  return `${stem}.${extension}`;
}

function cleanName(value, fallback = tr('附件')) {
  const text = basename(String(value ?? ''))
    .replace(CONTROL_OR_BIDI, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return fallback;
  return clampText(text, NAME_CHARS);
}

function compactTitle(value) {
  return String(value ?? '')
    .replace(CONTROL_OR_BIDI, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function imageInfo(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (data.length >= 24 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47
    && data[4] === 0x0d && data[5] === 0x0a && data[6] === 0x1a && data[7] === 0x0a
    && data[12] === 0x49 && data[13] === 0x48 && data[14] === 0x44 && data[15] === 0x52) {
    const width = readUint32(data, 16);
    const height = readUint32(data, 20);
    return { type: 'png', mimeType: IMAGE_TYPES.png.mimeType, width, height };
  }
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    const size = jpegSize(data);
    if (size) return { type: 'jpeg', mimeType: IMAGE_TYPES.jpeg.mimeType, ...size };
    return null;
  }
  if (data.length >= 10 && (ascii(data, 0, 6) === 'GIF87a' || ascii(data, 0, 6) === 'GIF89a')) {
    const width = data[6] | (data[7] << 8);
    const height = data[8] | (data[9] << 8);
    return { type: 'gif', mimeType: IMAGE_TYPES.gif.mimeType, width, height };
  }
  if (data.length >= 30 && ascii(data, 0, 4) === 'RIFF' && ascii(data, 8, 4) === 'WEBP') {
    const chunk = ascii(data, 12, 4);
    if (chunk === 'VP8X') {
      const width = 1 + (data[24] | (data[25] << 8) | (data[26] << 16));
      const height = 1 + (data[27] | (data[28] << 8) | (data[29] << 16));
      return { type: 'webp', mimeType: IMAGE_TYPES.webp.mimeType, width, height };
    }
    if (chunk === 'VP8 ' && data.length >= 30 && data[23] === 0x9d && data[24] === 0x01 && data[25] === 0x2a) {
      const width = (data[26] | (data[27] << 8)) & 0x3fff;
      const height = (data[28] | (data[29] << 8)) & 0x3fff;
      return { type: 'webp', mimeType: IMAGE_TYPES.webp.mimeType, width, height };
    }
    if (chunk === 'VP8L' && data.length >= 25 && data[20] === 0x2f) {
      const bits = data[21] | (data[22] << 8) | (data[23] << 16) | (data[24] << 24);
      const width = 1 + (bits & 0x3fff);
      const height = 1 + ((bits >>> 14) & 0x3fff);
      return { type: 'webp', mimeType: IMAGE_TYPES.webp.mimeType, width, height };
    }
  }
  return null;
}

function ascii(data, offset, length) {
  let text = '';
  for (let index = 0; index < length && offset + index < data.length; index++) {
    text += String.fromCharCode(data[offset + index]);
  }
  return text;
}

function readUint32(data, offset) {
  return ((data[offset] << 24) | (data[offset + 1] << 16) | (data[offset + 2] << 8) | data[offset + 3]) >>> 0;
}

function jpegSize(data) {
  let offset = 2;
  while (offset + 9 < data.length) {
    if (data[offset] !== 0xff) { offset++; continue; }
    const marker = data[offset + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { offset += 2; continue; }
    if (marker === 0xda || marker === 0xd9) break;
    const length = (data[offset + 2] << 8) | data[offset + 3];
    if (length < 2) break;
    if ((marker >= 0xc0 && marker <= 0xcf) && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return {
        width: (data[offset + 7] << 8) | data[offset + 8],
        height: (data[offset + 5] << 8) | data[offset + 6],
      };
    }
    offset += 2 + length;
  }
  return null;
}

function validateImage(info, name, bytes) {
  if (!info || !info.width || !info.height) {
    throw new Error(tr('图片「{0}」格式不受支持或已损坏，只支持 PNG、JPEG、WebP、GIF。', name));
  }
  if (info.width > MAX_IMAGE_SIDE || info.height > MAX_IMAGE_SIDE
    || info.width * info.height > MAX_IMAGE_PIXELS) {
    throw new Error(tr('图片「{0}」尺寸 {1}×{2} 超出限制（最大 {3} 像素边长、{4} 万像素）。', name, info.width, info.height, MAX_IMAGE_SIDE, MAX_IMAGE_PIXELS / 10000));
  }
  if (!bytes?.length) throw new Error(tr('图片「{0}」为空。', name));
}

function base64ToBytes(value) {
  const binary = atob(String(value ?? '').replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function bytesToBase64(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function dataUrlBytes(value) {
  const match = /^data:([^;,]+);base64,([\s\S]+)$/i.exec(String(value ?? '').trim());
  if (!match) throw Error(tr('浏览器返回的截图数据无效。'));
  return base64ToBytes(match[2]);
}

function isHttpPage(value) {
  try {
    const url = new URL(String(value ?? ''));
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch { return false; }
}

function samePage(before, after) {
  if (!after) return true;
  try {
    const a = new URL(before);
    const b = new URL(after);
    return a.origin === b.origin && a.pathname === b.pathname && a.search === b.search;
  } catch { return false; }
}

function lineCount(text) {
  return String(text ?? '').split(/\r\n?|\n/).length;
}

function imageSupported(capabilities) {
  const prompt = capabilities?.promptCapabilities && typeof capabilities.promptCapabilities === 'object'
    ? capabilities.promptCapabilities
    : capabilities;
  const image = prompt?.image;
  return image === true || (!!image && typeof image === 'object');
}

function textCandidate(file) {
  const name = basename(file?.name ?? '').toLowerCase();
  const extension = extensionOf(name);
  if (TEXT_EXTENSIONS.has(extension)) return true;
  if (TEXT_NAMES.has(name)) return true;
  if (/^text\//i.test(file?.type ?? '')) return true;
  return TEXT_MIME.has(String(file?.type ?? '').toLowerCase());
}

function imageCandidate(file) {
  const extension = extensionOf(file?.name ?? '');
  return /^image\//i.test(file?.type ?? '') || IMAGE_EXTENSIONS.has(extension);
}

function decodeText(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
  } catch {
    throw Error(tr('不是有效的 UTF-8 文本。'));
  }
}

function looksBinary(text) {
  if (text.includes('\u0000')) return true;
  const sample = text.slice(0, 4096);
  if (!sample) return false;
  let controls = 0;
  for (const character of sample) {
    const code = character.codePointAt(0);
    if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d && code !== 0x1b) controls++;
  }
  return controls > sample.length * 0.05;
}

/**
 * @param {{ button: HTMLButtonElement, container: HTMLElement, input?: HTMLTextAreaElement,
 *   onChange?: (count: number) => void, onError?: (error: Error) => void }} options
 * @returns {{ blocks: (capabilities?: object) => Promise<object[]>, clear: () => void,
 *   count: () => number, setDisabled: (value: boolean) => void }}
 */
export function createAttachments({ button, container, input, onChange, onError }) {
  if (!button || !container) throw Error(tr('附件控件缺少按钮或容器。'));

  const items = [];
  const body = document.body;
  let menu = null;
  let dialog = null;
  let previewId = null;
  let disabled = Boolean(button.disabled);
  let capturing = false;
  let pendingCapture = false;
  let generation = 0;
  let nextId = 0;
  let pasteCounter = 0;
  let addTask = Promise.resolve();
  const menuId = `emaoAttachMenu${Math.random().toString(36).slice(2, 8)}`;

  const fileInput = h('input', {
    type: 'file', multiple: true, accept: ACCEPT, hidden: true,
    tabindex: '-1', 'aria-hidden': 'true',
  });
  fileInput.addEventListener('change', () => {
    const files = [...(fileInput.files ?? [])];
    fileInput.value = '';
    if (files.length) schedule(() => addFiles(files));
  });
  body.append(fileInput);

  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', menuId);
  container.setAttribute('aria-disabled', String(disabled));

  const totalBytes = () => items.reduce((total, item) => total + item.bytes, 0);

  function report(error) {
    const value = error instanceof Error ? error : Error(String(error ?? tr('未知错误')));
    try { onError?.(value); } catch { /* The host owns error rendering. */ }
  }

  function notify() {
    try { onChange?.(items.length); } catch { /* Keep attachment state usable. */ }
  }

  function schedule(task) {
    const token = generation;
    addTask = addTask.catch(() => {})
      .then(() => (token === generation ? task(token) : undefined))
      .catch(error => report(error));
    return addTask;
  }

  function ensureRoom(bytes, name) {
    const remaining = MAX_TOTAL_BYTES - totalBytes();
    if (bytes > remaining) {
      const prefix = name ? tr('「{0}」为 {1}，', name, formatBytes(bytes)) : '';
      throw Error(tr('{0}附件合计不能超过 4 MiB（还可添加 {1}）。', prefix, formatBytes(Math.max(0, remaining))));
    }
  }

  function itemMeta(item) {
    if (item.kind === 'image') {
      const label = item.source === 'screenshot' ? tr('网页截图') : tr('图片');
      return `${label} · ${item.width}×${item.height} · ${formatBytes(item.bytes)}`;
    }
    const lines = item.lines === 1 ? tr('1 行') : tr('{0} 行', item.lines);
    return [item.code ? tr('代码') : tr('文本'), lines, formatBytes(item.bytes)].join(' · ');
  }

  function revoke(item) {
    if (item.url) {
      try { URL.revokeObjectURL(item.url); } catch { /* Already released. */ }
      item.url = '';
    }
  }

  function makeImageItem(bytes, { name, source }) {
    const info = imageInfo(bytes);
    validateImage(info, name, bytes);
    ensureRoom(bytes.length, name);
    const blob = new Blob([bytes], { type: info.mimeType });
    return {
      id: ++nextId, kind: 'image', source, name, mimeType: info.mimeType,
      width: info.width, height: info.height, bytes: bytes.length,
      data: bytesToBase64(bytes), url: URL.createObjectURL(blob),
    };
  }

  function makeTextItem(bytes, { name, source }) {
    if (!bytes.length) throw Error(tr('文件「{0}」为空。', name));
    ensureRoom(bytes.length, name);
    let text;
    try { text = decodeText(bytes); } catch (error) { throw Error(tr('文本文件「{0}」{1}', name, error.message)); }
    if (looksBinary(text)) throw Error(tr('「{0}」看起来不是文本文件。', name));
    const extension = extensionOf(name);
    return {
      id: ++nextId, kind: 'text', source, name, bytes: bytes.length, text,
      lines: lineCount(text), code: CODE_EXTENSIONS.has(extension),
    };
  }

  async function readBytes(file, name) {
    try {
      return new Uint8Array(await file.arrayBuffer());
    } catch {
      throw Error(tr('无法读取「{0}」。', name));
    }
  }

  async function prepareFile(file) {
    const name = cleanName(file.name, tr('未命名文件'));
    if (!file.size) throw Error(tr('文件「{0}」为空。', name));
    const remaining = MAX_TOTAL_BYTES - totalBytes();
    if (file.size > remaining) {
      throw Error(tr('「{0}」为 {1}，附件合计不能超过 4 MiB（还可添加 {2}）。', name, formatBytes(file.size), formatBytes(Math.max(0, remaining))));
    }
    const bytes = await readBytes(file, name);
    const image = imageInfo(bytes);
    if (image) return makeImageItem(bytes, { name, source: 'file' });
    if (imageCandidate(file)) {
      throw Error(tr('图片「{0}」格式不受支持或已损坏，只支持 PNG、JPEG、WebP、GIF。', name));
    }
    if (!textCandidate(file)) {
      throw Error(tr('「{0}」不是支持的图片或文本/代码文件。', name));
    }
    return makeTextItem(bytes, { name, source: 'file' });
  }

  async function addFiles(files, token = generation) {
    if (disabled) return;
    const errors = [];
    let added = 0;
    for (const file of files) {
      if (token !== generation) return;
      try {
        const item = await prepareFile(file);
        if (token !== generation) { revoke(item); return; }
        items.push(item);
        added++;
      } catch (error) {
        errors.push(error?.message ?? String(error));
      }
    }
    if (token !== generation) return;
    if (added) {
      render();
      notify();
    }
    if (errors.length) report(Error(errors.length === 1 ? errors[0] : tr('{0}（另有 {1} 个文件未添加）', errors[0], errors.length - 1)));
  }

  function pasteName(file) {
    const raw = cleanName(file?.name, '');
    const generic = !raw || /^image(\.(png|jpe?g|webp|gif))?$/i.test(raw);
    if (!generic) return raw;
    return tr('粘贴的图片 {0}', ++pasteCounter);
  }

  async function addPasted(files, token = generation) {
    if (disabled) return;
    const errors = [];
    let added = 0;
    for (const file of files) {
      if (token !== generation) return;
      try {
        if (!file.size) throw Error(tr('粘贴的图片为空。'));
        const remaining = MAX_TOTAL_BYTES - totalBytes();
        if (file.size > remaining) {
          throw Error(tr('粘贴的图片为 {0}，附件合计不能超过 4 MiB（还可添加 {1}）。', formatBytes(file.size), formatBytes(Math.max(0, remaining))));
        }
        const bytes = await readBytes(file, tr('粘贴的图片'));
        const info = imageInfo(bytes);
        if (!info) throw Error(tr('粘贴的内容不是支持的图片。'));
        const name = withExtension(pasteName(file), IMAGE_TYPES[info.type].extension);
        const item = makeImageItem(bytes, { name, source: 'paste' });
        if (token !== generation) { revoke(item); return; }
        items.push(item);
        added++;
      } catch (error) {
        errors.push(error?.message ?? String(error));
      }
    }
    if (token !== generation) return;
    if (added) {
      render();
      notify();
    }
    if (errors.length) report(Error(errors.length === 1 ? errors[0] : tr('{0}（另有 {1} 张图片未添加）', errors[0], errors.length - 1)));
  }

  function onPaste(event) {
    if (disabled) return;
    const data = event.clipboardData;
    if (!data) return;
    const files = [];
    for (const entry of data.items ?? []) {
      if (entry.kind !== 'file') continue;
      const file = entry.getAsFile();
      if (file && /^image\//i.test(file.type || entry.type || '')) files.push(file);
    }
    if (!files.length) files.push(...[...(data.files ?? [])].filter(file => /^image\//i.test(file.type ?? '')));
    if (!files.length) return;
    event.preventDefault();
    schedule(() => addPasted(files));
  }

  async function capture(token = generation) {
    if (capturing || token !== generation) return;
    const api = globalThis.browser ?? globalThis.chrome;
    const tabs = api?.tabs;
    if (!tabs?.query) return report(Error(tr('当前浏览器不支持截取网页。')));
    capturing = true;
    pendingCapture = true;
    render();
    try {
      let [tab] = await tabs.query({ active: true, currentWindow: true });
      if (!tab) [tab] = await tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab) throw Error(tr('找不到当前标签页。'));
      if (!isHttpPage(tab.url || tab.pendingUrl)) throw Error(tr('只能截取普通 HTTP(S) 网页。'));
      let dataUrl;
      let visible = false;
      if (typeof tabs.captureVisibleTab === 'function') {
        try {
          dataUrl = await tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 90 });
          visible = true;
        } catch (error) {
          if (typeof tabs.captureTab !== 'function') throw error;
          dataUrl = await tabs.captureTab(tab.id, { format: 'jpeg', quality: 90 });
        }
      } else if (typeof tabs.captureTab === 'function') {
        dataUrl = await tabs.captureTab(tab.id, { format: 'jpeg', quality: 90 });
      } else {
        throw Error(tr('当前浏览器不支持截取网页。'));
      }
      if (token !== generation) return;
      if (visible) {
        const [active] = await tabs.query({ active: true, currentWindow: true }).catch(() => []);
        if (active && active.id !== tab.id) throw Error(tr('页面已切换，请重新截取。'));
      }
      if (typeof tabs.get === 'function') {
        const current = await tabs.get(tab.id).catch(() => null);
        if (current?.url) {
          if (!isHttpPage(current.url)) throw Error(tr('页面已离开普通 HTTP(S) 网页，无法截取。'));
          if (!samePage(tab.url || tab.pendingUrl, current.url)) throw Error(tr('页面在截取时发生了变化，请重试。'));
        }
      }
      const bytes = dataUrlBytes(dataUrl);
      const info = imageInfo(bytes);
      if (!info) throw Error(tr('浏览器返回了不支持的截图格式。'));
      const title = compactTitle(tab.title);
      const name = withExtension(tr('网页截图 · {0}', clampText(title || hostOf(tab.url) || tr('当前网页'), 72)), IMAGE_TYPES[info.type].extension);
      ensureRoom(bytes.length, name);
      const item = makeImageItem(bytes, { name, source: 'screenshot' });
      if (token !== generation) { revoke(item); return; }
      pendingCapture = false;
      items.push(item);
      render();
      notify();
    } catch (error) {
      if (token === generation) {
        pendingCapture = false;
        render();
        const message = error?.message ?? String(error);
        report(Error(/permission|权限|host/i.test(message)
          ? tr('无法截取当前网页：{0}', message)
          : /not supported|unsupported|not implemented|not available|cannot capture/i.test(message)
            ? tr('当前浏览器不支持截取当前网页。')
            : /[\u4e00-\u9fff]/.test(message)
              ? message
              : tr('截取网页失败：{0}', message)));
      }
    } finally {
      capturing = false;
    }
  }

  function remove(item) {
    if (disabled) return;
    const index = items.indexOf(item);
    if (index < 0) return;
    if (previewId === item.id && dialog?.open) dialog.close();
    items.splice(index, 1);
    revoke(item);
    render();
    notify();
  }

  function showPreview(item) {
    if (!items.includes(item)) return;
    if (!dialog) {
      dialog = h('dialog', { class: 'attach-dialog' });
      dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
      dialog.addEventListener('close', () => {
        if (dialog.open) return;
        previewId = null;
        dialog.replaceChildren();
      });
      body.append(dialog);
    }
    previewId = item.id;
    dialog.setAttribute('aria-label', tr('预览 {0}', item.name));
    const close = h('button', {
      class: 'icon-button small', type: 'button', 'aria-label': tr('关闭预览'),
      on: { click: () => dialog.close() },
    }, icon('close'));
    const head = h('div', { class: 'attach-dialog-head' },
      h('span', { class: 'attach-dialog-name', title: item.name }, item.name), close);
    const content = item.kind === 'image'
      ? h('img', { class: 'attach-dialog-image', src: item.url, alt: item.name })
      : h('pre', { class: `attach-dialog-text${item.code ? ' code' : ''}`, tabindex: '0' },
        item.text.length > PREVIEW_CHARS
          ? tr('{0}\n\n…（预览已截断，发送时包含完整内容）', item.text.slice(0, PREVIEW_CHARS))
          : item.text);
    if (item.kind === 'image') {
      content.addEventListener('error', () => {
        content.replaceWith(h('p', { class: 'attach-dialog-fallback' }, tr('图片无法预览，发送时仍会包含这张图片。')));
      }, { once: true });
    }
    dialog.replaceChildren(head, content);
    if (!dialog.open) dialog.showModal();
  }

  function itemRow(item) {
    const thumb = h('button', {
      class: 'attach-thumb', type: 'button', 'aria-label': tr('预览 {0}', item.name), title: tr('预览'),
      on: { click: () => showPreview(item) },
    }, item.kind === 'image'
      ? h('img', { src: item.url, alt: '', loading: 'lazy', decoding: 'async' })
      : icon(item.code ? 'terminal' : 'read'));
    if (item.kind === 'image') {
      const image = thumb.querySelector('img');
      image?.addEventListener('error', () => {
        image.remove();
        thumb.append(icon('image'));
      }, { once: true });
    }
    const open = h('button', {
      class: 'attach-open', type: 'button', 'aria-label': tr('预览 {0}', item.name),
      on: { click: () => showPreview(item) },
    }, h('span', { class: 'attach-name', title: item.name }, item.name));
    const main = h('div', { class: 'attach-main' }, open, h('span', { class: 'attach-meta' }, itemMeta(item)));
    const removeButton = h('button', {
      class: 'attach-remove', type: 'button', disabled,
      'aria-label': tr('移除 {0}', item.name), title: tr('移除'),
      on: { click: () => remove(item) },
    }, icon('close'));
    return h('li', { class: 'attach-item', dataset: { kind: item.kind, source: item.source } },
      thumb, main, removeButton);
  }

  function render() {
    if (!items.length && !pendingCapture) {
      container.hidden = true;
      container.replaceChildren();
      return;
    }
    container.hidden = false;
    const list = h('ul', { class: 'attach-list', 'aria-label': tr('已添加的附件') });
    if (pendingCapture) {
      list.append(h('li', { class: 'attach-pending', role: 'status' },
        icon('image'), h('span', {}, tr('正在截取当前网页…'))));
    }
    for (const item of items) list.append(itemRow(item));
    container.replaceChildren(list);
  }

  function closeMenu(restoreFocus = false) {
    if (!menu) return;
    const hadFocus = menu.contains(document.activeElement);
    menu.remove();
    menu = null;
    button.setAttribute('aria-expanded', 'false');
    window.removeEventListener('resize', positionMenu);
    window.removeEventListener('scroll', positionMenu, true);
    if (restoreFocus && hadFocus) button.focus({ preventScroll: true });
  }

  function positionMenu() {
    if (!menu) return;
    const rect = button.getBoundingClientRect();
    const box = menu.getBoundingClientRect();
    const margin = 8;
    const left = Math.max(margin, Math.min(rect.left, window.innerWidth - box.width - margin));
    const below = rect.bottom + 6;
    const above = rect.top - box.height - 6;
    const top = below + box.height <= window.innerHeight - margin ? below : Math.max(margin, above);
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
  }

  function openMenu() {
    if (disabled || menu) return;
    const choose = h('button', {
      class: 'attach-menu-item', type: 'button', role: 'menuitem',
      on: {
        click: () => {
          closeMenu(true);
          fileInput.value = '';
          fileInput.click();
        },
      },
    }, icon('page'), h('span', { class: 'attach-menu-label' }, tr('选择图片或文本文件')));
    const shot = h('button', {
      class: 'attach-menu-item', type: 'button', role: 'menuitem',
      on: { click: () => { closeMenu(true); schedule(capture); } },
    }, icon('image'), h('span', { class: 'attach-menu-label' }, tr('截取当前网页')));
    menu = h('div', {
      class: 'attach-menu', id: menuId, role: 'menu', 'aria-label': tr('添加附件'),
    }, choose, shot, h('p', { class: 'attach-menu-hint' }, tr('也可以粘贴图片。附件合计不超过 4 MiB。')));
    body.append(menu);
    button.setAttribute('aria-expanded', 'true');
    positionMenu();
    MoriTone.enter(menu);
    window.addEventListener('resize', positionMenu);
    window.addEventListener('scroll', positionMenu, true);
    choose.focus({ preventScroll: true });
  }

  function onDocumentPointerDown(event) {
    if (!menu) return;
    if (menu.contains(event.target) || button.contains(event.target)) return;
    closeMenu();
  }

  function onDocumentKeydown(event) {
    if (!menu) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeMenu(true);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const buttons = [...menu.querySelectorAll('button')];
    if (!buttons.length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const index = buttons.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? buttons.length - 1
        : event.key === 'ArrowDown' ? (index + 1) % buttons.length
          : (index <= 0 ? buttons.length - 1 : index - 1);
    buttons[next].focus({ preventScroll: true });
  }

  button.addEventListener('click', () => {
    if (disabled) return;
    if (menu) closeMenu(true);
    else openMenu();
  });
  document.addEventListener('pointerdown', onDocumentPointerDown, true);
  document.addEventListener('keydown', onDocumentKeydown);
  input?.addEventListener('paste', onPaste);
  render();

  return {
    render,
    async blocks(capabilities) {
      // A file read or screenshot may still be finishing when the user submits.
      await addTask;
      if (!items.length) return [];
      const images = items.filter(item => item.kind === 'image');
      if (images.length && !imageSupported(capabilities)) {
        const names = images.slice(0, 3).map(item => tr('「{0}」', item.name)).join(tr('、'));
        throw Error(tr('当前 Agent 不支持图片附件，请先移除{0}{1}。', names, images.length > 3 ? tr(' 等') : ''));
      }
      return items.map(item => item.kind === 'image'
        ? {
          type: 'image', mimeType: item.mimeType, data: item.data,
          _meta: { name: item.name },
        }
        : {
          type: 'text',
          text: tr('用户附加的文件：{0}\n\n{1}', item.name, item.text),
          _meta: { name: item.name },
        });
    },

    clear() {
      const had = items.length > 0 || pendingCapture;
      generation++;
      pendingCapture = false;
      closeMenu(true);
      if (dialog?.open) dialog.close();
      for (const item of items) revoke(item);
      items.length = 0;
      render();
      if (had) notify();
    },

    count() {
      return items.length;
    },

    setDisabled(value) {
      const next = Boolean(value);
      if (next && !disabled) closeMenu();
      disabled = next;
      button.disabled = disabled;
      container.setAttribute('aria-disabled', String(disabled));
      render();
    },
  };
}
