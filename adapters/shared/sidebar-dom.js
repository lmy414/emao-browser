import { tr } from './i18n.js';
// Safe DOM helpers, inline vector icons and the sidebar Markdown renderer.
// Markdown is lexed by marked, then built from safe DOM nodes. Raw HTML is shown
// as text, links/images are protocol-checked and no string is ever evaluated.

import { Lexer } from 'marked';
import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import css from 'highlight.js/lib/languages/css';
import diff from 'highlight.js/lib/languages/diff';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import go from 'highlight.js/lib/languages/go';
import ini from 'highlight.js/lib/languages/ini';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import kotlin from 'highlight.js/lib/languages/kotlin';
import lua from 'highlight.js/lib/languages/lua';
import markdown from 'highlight.js/lib/languages/markdown';
import php from 'highlight.js/lib/languages/php';
import powershell from 'highlight.js/lib/languages/powershell';
import python from 'highlight.js/lib/languages/python';
import ruby from 'highlight.js/lib/languages/ruby';
import rust from 'highlight.js/lib/languages/rust';
import scss from 'highlight.js/lib/languages/scss';
import sql from 'highlight.js/lib/languages/sql';
import swift from 'highlight.js/lib/languages/swift';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';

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
  copy: [['rect', { x: 9, y: 9, width: 10.5, height: 10.5, rx: 2.5 }], ['path', { d: 'M15 6.5v-1A1.5 1.5 0 0 0 13.5 4h-8A1.5 1.5 0 0 0 4 5.5v8A1.5 1.5 0 0 0 5.5 15h1' }]],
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
  return globalThis.MoriTone?.control(node) ?? node;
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
  if (minutes < 1) return tr('刚刚');
  if (minutes < 60) return tr('{0} 分钟前', minutes);
  if (minutes < 24 * 60) return tr('{0} 小时前', Math.floor(minutes / 60));
  const pad = number => String(number).padStart(2, '0');
  const now = new Date();
  const year = date.getFullYear() === now.getFullYear() ? '' : tr('{0} 年 ', date.getFullYear());
  return tr('{0}{1} 月 {2} 日 {3}:{4}', year, date.getMonth() + 1, date.getDate(), pad(date.getHours()), pad(date.getMinutes()));
}

const MARKED_OPTIONS = { gfm: true, breaks: true };
const MAX_HIGHLIGHT_LENGTH = 50000;
const HIGHLIGHT_CACHE_SIZE = 32;
const SAFE_DATA_IMAGE = /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i;
const SAFE_CLASS = /^[a-z][a-z0-9_-]{0,40}$/i;
const ALIGNMENTS = new Set(['left', 'center', 'right']);
const LANGUAGE_LABELS = new Map([
  ['javascript', 'JavaScript'], ['js', 'JavaScript'], ['jsx', 'JavaScript'],
  ['typescript', 'TypeScript'], ['ts', 'TypeScript'], ['tsx', 'TypeScript'],
  ['xml', 'XML'], ['html', 'HTML'], ['svg', 'SVG'], ['vue', 'Vue'],
  ['css', 'CSS'], ['scss', 'SCSS'], ['json', 'JSON'], ['jsonc', 'JSON'],
  ['bash', 'Bash'], ['sh', 'Bash'], ['shell', 'Bash'], ['zsh', 'Bash'],
  ['powershell', 'PowerShell'], ['ps1', 'PowerShell'],
  ['python', 'Python'], ['py', 'Python'], ['markdown', 'Markdown'], ['md', 'Markdown'],
  ['yaml', 'YAML'], ['yml', 'YAML'], ['sql', 'SQL'], ['java', 'Java'],
  ['c', 'C'], ['cpp', 'C++'], ['c++', 'C++'], ['csharp', 'C#'], ['cs', 'C#'],
  ['go', 'Go'], ['rust', 'Rust'], ['diff', 'Diff'], ['dockerfile', 'Dockerfile'],
  ['ini', 'INI'], ['toml', 'TOML'], ['php', 'PHP'], ['ruby', 'Ruby'], ['rb', 'Ruby'],
  ['swift', 'Swift'], ['kotlin', 'Kotlin'], ['lua', 'Lua'],
  ['text', '文本'], ['plaintext', '文本'], ['plain', '文本'], ['txt', '文本'],
]);

const highlightCache = new Map();
const renderStates = new WeakMap();
const copyTimers = new WeakMap();

for (const [name, grammar] of Object.entries({
  bash, c, cpp, csharp, css, diff, dockerfile, go, ini, java, javascript, json,
  kotlin, lua, markdown, php, powershell, python, ruby, rust, scss, sql, swift,
  typescript, xml, yaml,
})) hljs.registerLanguage(name, grammar);
hljs.registerAliases(['shell'], { languageName: 'bash' });
hljs.registerAliases(['vue'], { languageName: 'xml' });

function normalizeLanguage(value) {
  let language = String(value ?? '').trim();
  if (!language) return '';
  if (language.startsWith('{') && language.endsWith('}')) language = language.slice(1, -1).replace(/^\./, '');
  else language = language.split(/\s+/)[0];
  language = language.toLowerCase();
  return /^[a-z0-9_+#.-]{1,32}$/.test(language) ? language : '';
}

function languageLabel(value) {
  const language = normalizeLanguage(value);
  if (!language) return tr('代码');
  return tr(LANGUAGE_LABELS.get(language)) ?? language;
}

function tokensOf(token) {
  if (Array.isArray(token?.tokens) && token.tokens.length) return token.tokens;
  const text = String(token?.text ?? token?.raw ?? '');
  return text ? [{ type: 'text', text }] : [];
}

function containsImage(tokens) {
  return (tokens ?? []).some(token => token?.type === 'image'
    || (Array.isArray(token?.tokens) && containsImage(token.tokens)));
}

function absoluteUrl(value) {
  let text = String(value ?? '').trim();
  if (!text) return null;
  if (text.startsWith('//')) text = `https:${text}`;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) return null;
  try { return new URL(text); } catch { return null; }
}

function safeLinkUrl(value) {
  const url = absoluteUrl(value);
  if (!url) return null;
  if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:') return url.href;
  return null;
}

function safeImageUrl(value) {
  const text = String(value ?? '').trim();
  if (SAFE_DATA_IMAGE.test(text)) return text;
  const url = absoluteUrl(text);
  if (!url) return null;
  return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
}

function taskCheckbox(checked) {
  return h('input', {
    class: 'md-check', type: 'checkbox', checked: Boolean(checked), disabled: true,
    tabindex: -1, 'aria-label': checked ? tr('已完成') : tr('未完成'),
  });
}

function inlineNode(token) {
  if (!token || typeof token !== 'object') return null;
  switch (token.type) {
    case 'text': {
      if (Array.isArray(token.tokens) && token.tokens.length) {
        const span = h('span', { class: 'md-inline' });
        appendInlineTokens(span, token.tokens);
        return span;
      }
      return token.text ?? token.raw ?? '';
    }
    case 'escape': return token.text ?? token.raw ?? '';
    case 'br': return h('br');
    case 'strong': return inlineContainer('strong', token);
    case 'em': return inlineContainer('em', token);
    case 'del': return inlineContainer('del', token);
    case 'codespan': return h('code', { class: 'md-code md-inline-code' }, token.text ?? '');
    case 'link': return linkNode(token);
    case 'image': return imageNode(token);
    case 'html': return token.text ?? token.raw ?? '';
    case 'checkbox': return taskCheckbox(token.checked);
    case 'space': return ' ';
    default:
      if (Array.isArray(token.tokens) && token.tokens.length) {
        const span = h('span', { class: 'md-inline' });
        appendInlineTokens(span, token.tokens);
        return span;
      }
      return token.text ?? token.raw ?? '';
  }
}

function inlineContainer(tag, token) {
  const node = h(tag);
  const tokens = tokensOf(token);
  if (tokens.length) appendInlineTokens(node, tokens);
  else node.textContent = String(token.text ?? token.raw ?? '');
  return node;
}

function appendInlineTokens(parent, tokens) {
  for (const token of tokens ?? []) {
    const node = inlineNode(token);
    if (node === null || node === undefined || node === '') continue;
    parent.append(node);
  }
}

function linkNode(token) {
  const href = safeLinkUrl(token.href);
  const media = containsImage(token.tokens);
  if (!href) {
    const blocked = h('span', { class: 'md-link-blocked', title: tr('链接地址已屏蔽') });
    appendInlineTokens(blocked, tokensOf(token));
    return blocked;
  }
  if (media) {
    const wrapper = h('span', { class: 'md-link-media', title: href });
    appendInlineTokens(wrapper, token.tokens);
    return wrapper;
  }
  const external = !href.startsWith('mailto:');
  const anchor = h('a', {
    class: 'md-link', href, title: token.title || null, rel: 'noopener noreferrer',
    referrerpolicy: 'no-referrer', target: external ? '_blank' : null,
  });
  appendInlineTokens(anchor, tokensOf(token));
  return anchor;
}

function imageNode(token) {
  const alt = clampText(String(token.text ?? '').trim() || tr('图片'), 80);
  const src = safeImageUrl(token.href);
  if (!src) {
    return h('span', { class: 'md-image-blocked', title: tr('图片地址已屏蔽') },
      icon('image'), h('span', {}, alt));
  }
  const button = h('button', {
    type: 'button', class: 'md-image-card', title: token.title || tr('加载图片：{0}', alt),
    'aria-label': tr('点击加载图片：{0}', alt),
  }, icon('image'), h('span', { class: 'md-image-label' }, alt),
  h('span', { class: 'md-image-host' }, hostOf(src)),
  h('span', { class: 'md-image-action' }, tr('点击加载')));
  button.addEventListener('click', () => loadImage(button, src, alt, token.title));
  return button;
}

function loadImage(button, src, alt, title) {
  if (button.dataset.loading === 'true') return;
  button.dataset.loading = 'true';
  button.disabled = true;
  const action = button.querySelector('.md-image-action');
  if (action) action.textContent = tr('加载中…');
  const image = document.createElement('img');
  image.className = 'md-image';
  image.alt = alt;
  if (title) image.title = String(title);
  image.referrerPolicy = 'no-referrer';
  image.decoding = 'async';
  image.loading = 'eager';
  image.addEventListener('load', () => {
    const figure = h('span', { class: 'md-image-figure' }, image);
    if (title) figure.append(h('span', { class: 'md-image-caption' }, String(title)));
    button.replaceWith(figure);
  });
  image.addEventListener('error', () => {
    button.dataset.loading = 'false';
    button.disabled = false;
    if (!button.isConnected) return;
    if (action) action.textContent = tr('加载失败，重试');
    button.setAttribute('aria-label', tr('重新加载图片：{0}', alt));
  });
  image.src = src;
}

function highlightFragment(source, language) {
  const key = `${language}\u0000${source}`;
  const cached = highlightCache.get(key);
  if (cached) return cached.cloneNode(true);
  let html;
  try {
    html = hljs.highlight(source, { language, ignoreIllegals: true }).value;
  } catch { return null; }
  const fragment = parseHighlightHtml(html);
  if (highlightCache.size >= HIGHLIGHT_CACHE_SIZE) {
    const oldest = highlightCache.keys().next().value;
    if (oldest !== undefined) highlightCache.delete(oldest);
  }
  highlightCache.set(key, fragment);
  return fragment.cloneNode(true);
}

// highlight.js only emits text, entities and nested <span class="hljs-*"> tags.
// Parsing that tiny, fixed grammar by hand keeps untrusted HTML out of the DOM.
function parseHighlightHtml(html) {
  const fragment = document.createDocumentFragment();
  const stack = [fragment];
  const tokenizer = /<span class="([^"]*)">|<\/span>|&(?:#x?[0-9a-f]+|[a-z]+);/gi;
  let last = 0;
  for (const match of html.matchAll(tokenizer)) {
    const parent = stack[stack.length - 1];
    if (match.index > last) parent.append(decodeEntities(html.slice(last, match.index)));
    last = match.index + match[0].length;
    if (match[0] === '</span>') {
      if (stack.length > 1) stack.pop();
      continue;
    }
    if (match[1] !== undefined) {
      const span = document.createElement('span');
      for (const name of match[1].split(/\s+/)) if (SAFE_CLASS.test(name)) span.classList.add(name);
      parent.append(span);
      stack.push(span);
      continue;
    }
    parent.append(decodeEntities(match[0]));
  }
  if (last < html.length) stack[stack.length - 1].append(decodeEntities(html.slice(last)));
  return fragment;
}

function decodeEntities(text) {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, body) => {
    if (body[0] === '#') {
      const hex = body[1] === 'x' || body[1] === 'X';
      const code = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (!Number.isFinite(code)) return match;
      try { return String.fromCodePoint(code); } catch { return match; }
    }
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
    return named[body.toLowerCase()] ?? match;
  });
}

function codeNode(token) {
  const language = normalizeLanguage(token.lang);
  const label = languageLabel(language);
  const source = String(token.text ?? '');
  const known = language && hljs.getLanguage(language);
  const code = h('code', { class: known ? `md-codeblock language-${language}` : 'md-codeblock' });
  const highlighted = known && source.length <= MAX_HIGHLIGHT_LENGTH ? highlightFragment(source, language) : null;
  if (highlighted) code.append(highlighted);
  else code.textContent = source;
  const pre = h('pre', { class: 'md-pre', tabindex: 0, dataset: { lang: label } }, code);
  const copy = h('button', {
    type: 'button', class: 'md-copy', 'aria-label': tr('复制代码'), title: tr('复制代码'),
  }, icon('copy'), h('span', { class: 'md-copy-text' }, tr('复制')));
  copy.addEventListener('click', () => {
    copyText(source).then(() => flashCopy(copy, true)).catch(() => flashCopy(copy, false));
  });
  return h('div', {
    class: 'md-code-block', role: 'group', 'aria-label': tr('代码块，{0}', label),
    dataset: { lang: label },
  }, h('div', { class: 'md-code-head' },
    h('span', { class: 'md-code-lang' }, label), copy), pre);
}

function flashCopy(button, ok) {
  clearTimeout(copyTimers.get(button));
  button.dataset.copied = ok ? 'true' : 'failed';
  button.setAttribute('aria-label', ok ? tr('已复制代码') : tr('复制失败'));
  button.replaceChildren(icon(ok ? 'check' : 'copy'),
    h('span', { class: 'md-copy-text' }, ok ? tr('已复制') : tr('复制失败')));
  copyTimers.set(button, setTimeout(() => {
    copyTimers.delete(button);
    if (!button.isConnected) return;
    delete button.dataset.copied;
    button.setAttribute('aria-label', tr('复制代码'));
    button.replaceChildren(icon('copy'), h('span', { class: 'md-copy-text' }, tr('复制')));
  }, ok ? 1500 : 2200));
}

async function copyText(text) {
  try {
    if (globalThis.navigator?.clipboard?.writeText) {
      await globalThis.navigator.clipboard.writeText(text);
      return;
    }
  } catch { /* The selection fallback below still works without clipboard permission. */ }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.setAttribute('aria-hidden', 'true');
  area.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;';
  if (!document.body) throw new Error(tr('无法复制'));
  document.body.append(area);
  let copied = false;
  try {
    area.select();
    area.setSelectionRange(0, area.value.length);
    copied = document.execCommand?.('copy') === true;
  } finally {
    area.remove();
  }
  if (!copied) throw new Error(tr('无法复制'));
}

function headingNode(token) {
  const depth = Math.min(Math.max(Number(token.depth) || 1, 1) + 2, 6);
  const node = h(`h${depth}`, { class: 'md-heading' });
  appendInlineTokens(node, tokensOf(token));
  return node;
}

function tableCellNode(cell, header) {
  const classes = ['md-cell'];
  if (ALIGNMENTS.has(cell?.align)) classes.push(`md-align-${cell.align}`);
  const node = h(header ? 'th' : 'td', { class: classes.join(' '), scope: header ? 'col' : null });
  appendInlineTokens(node, tokensOf(cell ?? {}));
  return node;
}

function tableNode(token) {
  const scroll = h('div', {
    class: 'md-table-scroll', tabindex: 0, role: 'region', 'aria-label': tr('表格，可横向滚动'),
  });
  const table = h('table', { class: 'md-table' });
  const head = h('thead');
  const headRow = h('tr');
  for (const cell of token.header ?? []) headRow.append(tableCellNode(cell, true));
  head.append(headRow);
  table.append(head);
  const body = h('tbody');
  for (const row of token.rows ?? []) {
    const rowNode = h('tr');
    for (const cell of row ?? []) rowNode.append(tableCellNode(cell, false));
    body.append(rowNode);
  }
  if (body.childElementCount) table.append(body);
  scroll.append(table);
  return scroll;
}

function listNode(token) {
  const list = h(token.ordered ? 'ol' : 'ul', { class: 'md-list' });
  if (token.ordered) {
    const start = Number(token.start);
    if (Number.isInteger(start) && start > 1) list.start = start;
  }
  if ((token.items ?? []).some(item => item.task)) list.classList.add('md-task-list');
  for (const item of token.items ?? []) {
    const li = h('li', { class: item.task ? 'md-item md-task' : 'md-item' });
    if (item.task) {
      const body = h('div', { class: 'md-task-body' });
      if (!leadingCheckbox(item.tokens)) body.append(taskCheckbox(item.checked));
      appendItemContent(body, item);
      li.append(body);
    } else {
      appendItemContent(li, item);
    }
    list.append(li);
  }
  return list;
}

// The checkbox belongs to the first block of a task item; nested task lists keep
// their own boxes and must not hide the parent's checkbox.
function leadingCheckbox(tokens) {
  for (const token of tokens ?? []) {
    if (!token || token.type === 'space') continue;
    if (token.type === 'checkbox') return true;
    if (token.type === 'paragraph' || token.type === 'text') return (token.tokens ?? []).some(child => child?.type === 'checkbox');
    return false;
  }
  return false;
}

function appendItemContent(container, item) {
  for (const token of item.tokens ?? []) {
    if (!token || token.type === 'space' || token.type === 'def') continue;
    if (!item.loose && (token.type === 'text' || token.type === 'paragraph')) {
      appendInlineTokens(container, tokensOf(token));
      continue;
    }
    const node = blockNode(token);
    if (node) container.append(node);
  }
}

function blockNode(token) {
  switch (token?.type) {
    case 'paragraph': {
      const node = h('p', { class: 'md-p' });
      appendInlineTokens(node, tokensOf(token));
      return node;
    }
    case 'heading': return headingNode(token);
    case 'blockquote': {
      const node = h('blockquote', { class: 'md-quote' });
      appendBlocks(node, token.tokens);
      return node;
    }
    case 'list': return listNode(token);
    case 'table': return tableNode(token);
    case 'code': return codeNode(token);
    case 'hr': return h('hr', { class: 'md-hr' });
    case 'html': return h('div', { class: 'md-html' }, token.text ?? token.raw ?? '');
    case 'text': {
      const node = h('p', { class: 'md-p' });
      appendInlineTokens(node, tokensOf(token));
      return node;
    }
    case 'checkbox': return h('p', { class: 'md-p' }, taskCheckbox(token.checked));
    default: {
      if (Array.isArray(token?.tokens) && token.tokens.length) {
        const node = h('div', { class: 'md-block' });
        appendBlocks(node, token.tokens);
        return node;
      }
      const raw = String(token?.text ?? token?.raw ?? '');
      return raw ? h('div', { class: 'md-html' }, raw) : null;
    }
  }
}

function appendBlocks(parent, tokens) {
  for (const token of tokens ?? []) {
    if (!token || token.type === 'space' || token.type === 'def') continue;
    const node = blockNode(token);
    if (node) parent.append(node);
  }
}

function replaceChildren(target, nodes) {
  const fragment = document.createDocumentFragment();
  for (const node of nodes) fragment.append(node);
  target.replaceChildren(fragment);
}

function commit(target, nodes, previous) {
  const oldNodes = previous?.nodes ?? [];
  const current = Array.from(target.childNodes);
  const intact = !!previous && current.length === oldNodes.length
    && current.every((node, index) => node === oldNodes[index]);
  if (!intact) {
    replaceChildren(target, nodes);
    return;
  }
  let keep = 0;
  while (keep < nodes.length && nodes[keep] === oldNodes[keep]) keep++;
  if (keep === nodes.length && keep === oldNodes.length) return;
  const tail = nodes.slice(keep);
  if (tail.some(node => node.parentNode === target)) {
    replaceChildren(target, nodes);
    return;
  }
  for (let index = oldNodes.length - 1; index >= keep; index--) oldNodes[index].remove();
  for (const node of tail) target.append(node);
}

// Renders Markdown as safe DOM nodes. Already-rendered blocks are kept between
// streaming updates, so only the last (growing) block is rebuilt on each frame.
export function renderMarkdown(target, text) {
  if (!target) return;
  const source = String(text ?? '');
  const locale = target.ownerDocument?.documentElement?.lang;
  const cached = renderStates.get(target);
  const previous = cached?.locale === locale ? cached : undefined;
  if (previous && previous.text === source) {
    const current = Array.from(target.childNodes);
    if (current.length === previous.nodes.length
      && current.every((node, index) => node === previous.nodes[index])) return;
  }

  let tokens;
  try {
    tokens = Lexer.lex(source, MARKED_OPTIONS);
  } catch {
    const node = h('div', { class: 'md-plain' }, source);
    target.replaceChildren(node);
    renderStates.set(target, {
      locale, text: source, entries: [{ type: 'plain', raw: source, node }], nodes: [node],
    });
    return;
  }

  const significant = tokens.filter(token => token?.type !== 'space');
  const previousEntries = previous?.entries ?? [];
  const previousNodes = previous?.nodes ?? [];
  let reuse = !!previous && target.childNodes.length === previousNodes.length
    && Array.from(target.childNodes).every((node, index) => node === previousNodes[index]);
  const entries = [];
  for (let index = 0; index < significant.length; index++) {
    const token = significant[index];
    const active = index === significant.length - 1;
    const cached = previousEntries[index];
    let node = null;
    if (reuse && !active && cached?.type === token.type && cached.raw === token.raw) {
      node = cached.node;
    } else {
      reuse = false;
      try { node = blockNode(token); } catch {
        const raw = String(token.raw ?? token.text ?? '');
        node = raw ? h('div', { class: 'md-html' }, raw) : null;
      }
    }
    entries.push({ type: token.type, raw: token.raw, node });
  }
  const nodes = entries.map(entry => entry.node).filter(Boolean);
  try {
    commit(target, nodes, previous);
  } catch {
    replaceChildren(target, nodes);
  }
  renderStates.set(target, { locale, text: source, entries, nodes });
}
