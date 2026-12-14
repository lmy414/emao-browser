// Safe DOM helpers, inline vector icons and a minimal Markdown renderer.
// Nothing here touches innerHTML: every string becomes a text node.

const SVG_NS = 'http://www.w3.org/2000/svg';
const BOOLEAN_PROPS = new Set(['disabled', 'hidden', 'checked', 'selected', 'readOnly', 'multiple', 'open']);

// Each icon is a list of [tag, attributes] drawn on a 24x24 grid with the current stroke colour.
const ICONS = {
  other: [['circle', { cx: 12, cy: 12, r: 3 }]],
  plus: [['path', { d: 'M12 5v14M5 12h14' }]],
  send: [['path', { d: 'M12 19V5m0 0-6 6m6-6 6 6' }]],
  stop: [['rect', { x: 7, y: 7, width: 10, height: 10, rx: 2.5 }]],
  at: [['circle', { cx: 12, cy: 12, r: 3.6 }], ['path', { d: 'M15.6 8.4v4.4a2.6 2.6 0 0 0 5.2 0V12a8.8 8.8 0 1 0-3.4 6.9' }]],
  selection: [['path', { d: 'M5 7h14M5 12h14M5 17h9' }]],
  agent: [['rect', { x: 5, y: 8, width: 14, height: 10, rx: 3 }], ['path', { d: 'M12 4v4M9.5 13h.01M14.5 13h.01M3 12h2M19 12h2' }]],
  folder: [['path', { d: 'M4 7.5A1.5 1.5 0 0 1 5.5 6h3.9l2 2H18a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 18 19H5.5A1.5 1.5 0 0 1 4 17.5z' }]],
  sliders: [['path', { d: 'M4 7h7m4 0h5M4 17h3m4 0h9' }], ['circle', { cx: 13, cy: 7, r: 2 }], ['circle', { cx: 9, cy: 17, r: 2 }]],
  history: [['circle', { cx: 12, cy: 12, r: 8.5 }], ['path', { d: 'M12 7.5V12l3 2' }]],
  tasks: [['path', { d: 'M11 6h9M11 12h9M11 18h9' }], ['path', { d: 'm3.5 6 1.5 1.5 2.5-2.7M3.5 12l1.5 1.5 2.5-2.7M3.5 18l1.5 1.5 2.5-2.7' }]],
  sun: [['circle', { cx: 12, cy: 12, r: 4 }], ['path', { d: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19m0-14-1.4 1.4M6.4 17.6 5 19' }]],
  moon: [['path', { d: 'M20.5 14.5A8.7 8.7 0 0 1 9.5 3.5a8.7 8.7 0 1 0 11 11Z' }]],
  lock: [['rect', { x: 5.5, y: 10.5, width: 13, height: 9, rx: 2 }], ['path', { d: 'M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5' }]],
  close: [['path', { d: 'M6 6l12 12M18 6 6 18' }]],
  check: [['path', { d: 'm5 12 4 4L19 6' }]],
  down: [['path', { d: 'm6 9 6 6 6-6' }]],
  refresh: [['path', { d: 'M20 5v5h-5M4 19v-5h5m11-4a8 8 0 0 0-13.7-4L4 8m0 6a8 8 0 0 0 13.7 4l2.3-2' }]],
  page: [['path', { d: 'M7.5 3.5h6L18 8v11a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1.5-1.5z' }], ['path', { d: 'M13.5 3.5V8H18' }]],
  keep: [['path', { d: 'M9 4h6l-1 6 3 3H7l3-3z' }], ['path', { d: 'M12 13v7' }]],
  play: [['path', { d: 'm8 5 11 7-11 7z' }]],
  hand: [['circle', { cx: 12, cy: 8, r: 3.4 }], ['path', { d: 'M5.5 20a6.5 6.5 0 0 1 13 0' }]],
  trash: [['path', { d: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12' }]],
  alert: [['path', { d: 'M10.3 4 3 17.2A2 2 0 0 0 4.7 20h14.6a2 2 0 0 0 1.7-2.8L13.7 4a2 2 0 0 0-3.4 0z' }], ['path', { d: 'M12 9.5v4m0 3h.01' }]],
  info: [['circle', { cx: 12, cy: 12, r: 8.5 }], ['path', { d: 'M12 11v5m0-8h.01' }]],
  sparkle: [['path', { d: 'm12 4 1.7 4.6L18.5 10l-4.8 1.4L12 16l-1.7-4.6L5.5 10l4.8-1.4z' }]],
  link: [['path', { d: 'M10.5 13.5a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 1 0-5.7-5.7l-1 1' }], ['path', { d: 'M13.5 10.5a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 1 0 5.7 5.7l1-1' }]],
  search: [['circle', { cx: 11, cy: 11, r: 6.5 }], ['path', { d: 'm16 16 4.5 4.5' }]],
  terminal: [['rect', { x: 3.5, y: 5, width: 17, height: 14, rx: 2.5 }], ['path', { d: 'm7.5 10 2.5 2-2.5 2M12.5 14.5h4' }]],
  edit: [['path', { d: 'M5 19h3l9.5-9.5a2.1 2.1 0 0 0-3-3L5 16z' }]],
  move: [['path', { d: 'M5 9h14m0 0-3-3m3 3-3 3M19 15H5m0 0 3-3m-3 3 3 3' }]],
  read: [['path', { d: 'M4.5 6.5h6a2 2 0 0 1 2 2v10a1.5 1.5 0 0 0-1.5-1.5h-6z' }], ['path', { d: 'M19.5 6.5h-6a2 2 0 0 0-2 2v10a1.5 1.5 0 0 1 1.5-1.5h6z' }]],
  mode: [['path', { d: 'M4 7h9m4 0h3M4 17h3m4 0h9' }], ['circle', { cx: 11, cy: 7, r: 2 }], ['circle', { cx: 15, cy: 17, r: 2 }]],
  image: [['rect', { x: 4, y: 5, width: 16, height: 14, rx: 2.5 }], ['path', { d: 'm6 16 4-4 3 3 2-2 3 3' }], ['circle', { cx: 9, cy: 10, r: 1.2 }]],
};

function appendChildren(node, children) {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) appendChildren(node, child);
    else node.append(child);
  }
}

// Creates an element. `on` holds event listeners, `dataset` and `style` take objects,
// everything else becomes an attribute (booleans in BOOLEAN_PROPS become properties).
export function h(tag, options, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(options ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = String(value);
    else if (key === 'dataset') {
      for (const [name, item] of Object.entries(value)) if (item !== undefined && item !== null) node.dataset[name] = String(item);
    } else if (key === 'style') {
      for (const [name, item] of Object.entries(value)) node.style.setProperty(name, String(item));
    } else if (key === 'on') {
      for (const [name, handler] of Object.entries(value)) if (typeof handler === 'function') node.addEventListener(name, handler);
    } else if (BOOLEAN_PROPS.has(key)) node[key] = Boolean(value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  appendChildren(node, children);
  return node;
}

export function icon(name, className) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  if (className) svg.setAttribute('class', className);
  for (const [tag, attributes] of ICONS[name] ?? ICONS.other) {
    const child = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attributes)) child.setAttribute(key, String(value));
    svg.append(child);
  }
  return svg;
}

export function hostOf(value) {
  try { return new URL(String(value ?? '')).hostname.replace(/^www\./, ''); } catch { return ''; }
}

export function basename(value) {
  const text = String(value ?? '').replace(/[\\/]+$/, '');
  if (!text) return '';
  const index = Math.max(text.lastIndexOf('/'), text.lastIndexOf('\\'));
  return index >= 0 ? text.slice(index + 1) : text;
}

export function shortId(value) {
  const text = String(value ?? '');
  return text.length > 8 ? text.slice(0, 8) : text;
}

export function clampText(value, max = 120) {
  const text = String(value ?? '');
  const characters = Array.from(text);
  return characters.length > max ? `${characters.slice(0, max).join('')}…` : text;
}

export function formatTime(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} 小时前`;
  const pad = number => String(number).padStart(2, '0');
  const now = new Date();
  const year = date.getFullYear() === now.getFullYear() ? '' : `${date.getFullYear()} 年 `;
  return `${year}${date.getMonth() + 1} 月 ${date.getDate()} 日 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Readable text for one ACP ContentBlock; images and audio become a short label.
export function blockText(block) {
  if (!block || typeof block !== 'object') return '';
  switch (block.type) {
    case 'text': return typeof block.text === 'string' ? block.text : '';
    case 'resource_link': return [block.name, block.uri].filter(Boolean).join(' ');
    case 'resource': {
      const resource = block.resource;
      if (!resource) return '';
      return typeof resource.text === 'string' ? resource.text : String(resource.uri ?? '');
    }
    case 'image': return '[图片]';
    case 'audio': return '[音频]';
    default: return '';
  }
}

export function isAttachment(block) {
  return !!block && typeof block === 'object' && ['resource', 'resource_link', 'image', 'audio'].includes(block.type);
}

// Page context is sent to the model only. Such a block must never be shown as the user's words.
export function isAssistantOnly(block) {
  const audience = block?.annotations?.audience;
  return Array.isArray(audience) && audience.length > 0 && !audience.includes('user');
}

// Order-independent fingerprint used to recognise an update that a replay already delivered.
export function stableKey(value) {
  const text = stableText(value, 0);
  return `${text.length}:${fnv(text)}:${djb2(text)}`;
}

function stableText(value, depth) {
  if (value === null || value === undefined) return 'null';
  const type = typeof value;
  if (type === 'string') {
    return value.length > 4096 ? `${value.slice(0, 2048)}\u0000${value.slice(-2048)}\u0000${value.length}` : value;
  }
  if (type === 'number' || type === 'boolean') return String(value);
  if (depth > 8) return '…';
  if (Array.isArray(value)) return `[${value.map(item => stableText(item, depth + 1)).join(',')}]`;
  return `{${Object.keys(value).sort().map(key => `${key}:${stableText(value[key], depth + 1)}`).join(',')}}`;
}

function fnv(text) {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) value = Math.imul(value ^ text.charCodeAt(index), 0x01000193) >>> 0;
  return value.toString(36);
}

function djb2(text) {
  let value = 5381;
  for (let index = 0; index < text.length; index++) value = (Math.imul(value, 33) + text.charCodeAt(index)) >>> 0;
  return value.toString(36);
}

const FENCE = /^\s*(```+|~~~+)\s*([\w.+-]*)\s*$/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const BULLET = /^\s*[-*+]\s+/;
const ORDERED = /^\s*\d+[.)]\s+/;
const QUOTE = /^\s*>\s?/;
const RULE = /^\s*(?:---|\*\*\*|___)\s*$/;
const INLINE = /(`+)([^`]+?)\1|\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|_([^_\n]+)_|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]+)/g;

function isBlockStart(line) {
  return FENCE.test(line) || HEADING.test(line) || BULLET.test(line) || ORDERED.test(line) || QUOTE.test(line) || RULE.test(line);
}

function safeLink(label, url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return h('a', { href: parsed.href, target: '_blank', rel: 'noopener noreferrer' }, label);
  } catch { return null; }
}

function appendInline(parent, text) {
  const source = String(text ?? '');
  let last = 0;
  for (const match of source.matchAll(INLINE)) {
    if (match.index > last) parent.append(source.slice(last, match.index));
    last = match.index + match[0].length;
    if (match[2] !== undefined) parent.append(h('code', { class: 'md-code' }, match[2]));
    else if (match[3] !== undefined || match[4] !== undefined) parent.append(h('strong', {}, match[3] ?? match[4]));
    else if (match[5] !== undefined || match[6] !== undefined) parent.append(h('em', {}, match[5] ?? match[6]));
    else if (match[7] !== undefined) parent.append(safeLink(match[7], match[8]) ?? match[0]);
    else if (match[9] !== undefined) {
      const trimmed = match[9].replace(/[.,;:!?]+$/, '');
      parent.append(safeLink(trimmed, trimmed) ?? match[9]);
    }
  }
  if (last < source.length) parent.append(source.slice(last));
}

function markdownNodes(text) {
  const nodes = [];
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) { index++; continue; }
    const fence = line.match(FENCE);
    if (fence) {
      const closing = new RegExp(`^\\s*${fence[1][0]}{3,}\\s*$`);
      const body = [];
      index++;
      while (index < lines.length && !closing.test(lines[index])) body.push(lines[index++]);
      index++;
      const code = h('code', {}, body.join('\n'));
      const pre = h('pre', { class: 'code' }, code);
      if (fence[2]) pre.dataset.lang = fence[2];
      nodes.push(pre);
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      const node = h(`h${Math.min(heading[1].length + 2, 6)}`, { class: 'md-heading' });
      appendInline(node, heading[2]);
      nodes.push(node);
      index++;
      continue;
    }
    if (RULE.test(line)) { nodes.push(h('hr')); index++; continue; }
    if (BULLET.test(line) || ORDERED.test(line)) {
      const ordered = ORDERED.test(line);
      const list = h(ordered ? 'ol' : 'ul', { class: 'md-list' });
      while (index < lines.length && (BULLET.test(lines[index]) || ORDERED.test(lines[index]))) {
        const item = h('li');
        appendInline(item, lines[index].replace(ordered ? ORDERED : BULLET, ''));
        list.append(item);
        index++;
      }
      nodes.push(list);
      continue;
    }
    if (QUOTE.test(line)) {
      const quote = h('blockquote');
      const body = [];
      while (index < lines.length && QUOTE.test(lines[index])) body.push(lines[index++].replace(QUOTE, ''));
      appendInline(quote, body.join('\n'));
      nodes.push(quote);
      continue;
    }
    const paragraph = h('p');
    let first = true;
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index])) {
      if (!first) paragraph.append(h('br'));
      appendInline(paragraph, lines[index]);
      first = false;
      index++;
    }
    nodes.push(paragraph);
  }
  return nodes;
}

// Replaces the target with a safe rendering of `text`. Long text keeps its tail so a
// streaming message never grows an unbounded DOM.
export function renderMarkdown(target, text) {
  const source = String(text ?? '');
  const visible = source.length > 20000 ? `…${source.slice(-20000)}` : source;
  target.replaceChildren(...markdownNodes(visible));
}
