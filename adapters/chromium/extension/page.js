// 注入页面执行的函数。每个函数必须自包含：executeScript 只序列化函数本身。
// 元素引用存在 window.__emaoLegacyPage.refs（WeakRef），不写入 DOM 属性；页面刷新后引用失效。

export function pageSnapshot(options) {
  const opts = options || {};
  const max = opts.limit || 200;
  const maxText = opts.maxText ?? 3000;
  const state = (window.__emaoLegacyPage ||= { refs: new Map(), next: 1, ids: new WeakMap() });
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.02;
  };
  const roleOf = (el) => {
    const explicit = el.getAttribute('role');
    if (explicit) return explicit;
    const tag = el.tagName.toLowerCase();
    if (tag === 'a' && el.hasAttribute('href')) return 'link';
    if (tag === 'button') return 'button';
    if (tag === 'select') return 'combobox';
    if (tag === 'textarea') return 'textbox';
    if (tag === 'input') {
      const t = (el.type || 'text').toLowerCase();
      return { checkbox: 'checkbox', radio: 'radio', range: 'slider', file: 'file', submit: 'button', button: 'button', image: 'button' }[t] || 'textbox';
    }
    if (el.isContentEditable) return 'textbox';
    if (tag === 'video') return 'video';
    if (tag === 'img') return 'img';
    if (/^h[1-6]$/.test(tag)) return 'heading';
    const s = getComputedStyle(el);
    if (s.cursor === 'pointer' || el.onclick || el.hasAttribute('onclick') || el.tabIndex >= 0) return 'clickable';
    return null;
  };
  const textOf = (el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const nameOf = (el) => {
    const label = el.getAttribute('aria-label');
    if (label) return label.trim();
    const by = el.getAttribute('aria-labelledby');
    if (by) { const t = by.split(/\s+/).map((id) => document.getElementById(id)).filter(Boolean).map(textOf).join(' '); if (t) return t; }
    if (el.id) { const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) return textOf(l); }
    const wrap = el.closest('label'); if (wrap && wrap !== el) { const t = textOf(wrap); if (t) return t; }
    if (el.tagName === 'IMG') return el.alt || el.title || '';
    if (el.tagName === 'INPUT' && ['submit', 'button'].includes(el.type)) return el.value;
    const t = textOf(el);
    if (t) return t.slice(0, 80);
    return el.title || el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '';
  };
  const refFor = (el) => {
    let id = state.ids.get(el);
    if (!id) { id = `e${state.next++}`; state.ids.set(el, id); state.refs.set(id, new WeakRef(el)); }
    return id;
  };
  const contextOf = (el) => {
    const parts = [];
    let p = el.parentElement, depth = 0;
    while (p && depth < 6 && parts.length < 2) {
      const r = p.getAttribute('role');
      const label = p.getAttribute('aria-label');
      if (['dialog', 'form', 'region', 'navigation', 'tabpanel', 'listitem', 'row', 'menu'].includes(r) || p.tagName === 'FORM' || p.tagName === 'DIALOG') {
        parts.push(`${r || p.tagName.toLowerCase()}${label ? ' ' + label.slice(0, 30) : ''}`);
      }
      p = p.parentElement; depth++;
    }
    return parts.join(' > ');
  };
  const roots = [document];
  const collect = [];
  const seen = new Set();
  const scan = (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    let node = walker.currentNode;
    let count = 0;
    while (node && count < 30000) {
      count++;
      if (node.shadowRoot) scan(node.shadowRoot);
      if (node.nodeType === 1 && !seen.has(node)) {
        const role = roleOf(node);
        const isFile = node.tagName === 'INPUT' && node.type === 'file';
        if (role && (isFile || visible(node))) {
          // 可点击的 div 内部若已有更具体的可交互元素，只保留外层一次
          if (!(role === 'clickable' && node.closest('button,a,[role=button]') !== node && node.closest('button,a,[role=button]'))) {
            seen.add(node);
            collect.push({ node, role });
          }
        }
      }
      node = walker.nextNode();
    }
  };
  if (opts.ref) {
    const el = state.refs.get(opts.ref)?.deref();
    if (!el) return { error: `ref ${opts.ref} 已失效，重新 snapshot` };
    scan(el);
  } else roots.forEach(scan);
  const query = opts.query ? String(opts.query).toLowerCase() : null;
  const items = [];
  for (const { node, role } of collect) {
    const name = nameOf(node);
    if (role === 'clickable' && !name) continue;
    const item = { ref: refFor(node), role, name: name.slice(0, 100) };
    const r = node.getBoundingClientRect();
    item.box = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
    if (role === 'textbox' || role === 'combobox') {
      item.value = (node.value ?? textOf(node) ?? '').slice(0, 200);
      const ph = node.getAttribute('placeholder') || node.getAttribute('data-placeholder');
      if (ph) item.placeholder = ph.slice(0, 80);
    }
    if (role === 'combobox' && node.tagName === 'SELECT') item.options = [...node.options].slice(0, 30).map((o) => (o.selected ? '*' : '') + o.text);
    if (role === 'checkbox' || role === 'radio' || node.getAttribute('aria-checked')) item.checked = node.checked ?? node.getAttribute('aria-checked') === 'true';
    if (node.getAttribute('aria-selected') === 'true' || node.classList.contains('active') || node.classList.contains('selected')) item.selected = true;
    if (node.disabled || node.getAttribute('aria-disabled') === 'true') item.disabled = true;
    if (role === 'file') { item.accept = node.accept || ''; item.multiple = node.multiple; item.hidden = !visible(node); }
    if (role === 'video' || role === 'img') { item.src = (node.currentSrc || node.src || '').slice(0, 300); }
    const ctx = contextOf(node);
    if (ctx) item.context = ctx;
    if (query && !`${item.role} ${item.name} ${item.placeholder || ''} ${item.context || ''}`.toLowerCase().includes(query)) continue;
    items.push(item);
    if (items.length >= max) break;
  }
  const dialogs = [...document.querySelectorAll('[role=dialog],dialog[open],.el-dialog,.ant-modal,.modal')].filter(visible).map((d) => textOf(d).slice(0, 300));
  return {
    url: location.href, title: document.title, viewport: [innerWidth, innerHeight], scroll: [scrollX, scrollY],
    controls: items, truncated: collect.length > items.length && !query,
    dialogs, text: maxText ? textOf(document.body).slice(0, maxText) : undefined,
  };
}

export function pageAct(action, params) {
  const state = window.__emaoLegacyPage;
  const el = params.ref ? state?.refs.get(params.ref)?.deref() : null;
  if (params.ref && (!el || !el.isConnected)) return { error: `ref ${params.ref} 已失效，页面变化后要重新 snapshot` };
  const name = el ? (el.getAttribute('aria-label') || el.innerText || el.value || el.title || '').replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  // 滚到中间后取中心点，并确认这一点在视口内、最上层就是这个元素。
  // 画布类页面 scrollIntoView 常常不起作用，不检查的话点击会落在视口外，表面上却是“已点击”。
  const center = () => {
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) {
      return { error: `${name || params.ref} 在视口外（中心 ${Math.round(x)},${Math.round(y)}，视口 ${innerWidth}×${innerHeight}），页面没有滚动过去。先用 wheel、drag 或页面自己的缩放把它移进来` };
    }
    const top = document.elementsFromPoint(x, y).find(node => !node.closest('emao-overlay,[data-emao-overlay]'));
    globalThis.__EMAO_OVERLAY__?.avoid({ x, y });
    if (top && !el.contains(top) && !top.contains(el)) {
      const what = `${top.tagName.toLowerCase()}${top.id ? '#' + top.id : ''} "${(top.innerText || top.getAttribute('aria-label') || '').trim().slice(0, 30)}"`;
      return { error: `${name || params.ref} 被另一个元素挡住了：${what}。先关掉遮罩或弹窗` };
    }
    return { x, y, name };
  };
  switch (action) {
    case 'locate': return center();
    case 'fill': {
      el.focus();
      if (el.isContentEditable) {
        document.execCommand('selectAll', false);
        document.execCommand('insertText', false, params.text ?? '');
      } else {
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
        setter.call(el, params.text ?? '');
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const value = el.isContentEditable ? el.innerText : el.value;
      return { filled: true, matched: value.trim() === String(params.text ?? '').trim(), length: value.length, name };
    }
    case 'select': {
      const opt = [...el.options].find((o) => o.value === params.text || o.text.trim() === params.text);
      if (!opt) return { error: `没有选项 ${params.text}；可选：${[...el.options].map((o) => o.text).join('、')}` };
      el.value = opt.value;
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { selected: opt.text };
    }
    case 'scroll': {
      if (el) el.scrollBy(params.x || 0, params.y ?? 400); else window.scrollBy(params.x || 0, params.y ?? 600);
      return { scrolled: true };
    }
    case 'eval': {
      // eslint-disable-next-line no-new-func
      return { result: Function(`"use strict";return (${params.script})`)() };
    }
    default: return { error: `未知页面动作 ${action}` };
  }
}

// 把 CSS 选择器找到的元素登记成 ref，让其他动作可以直接用选择器定位。index 为负数时从后往前数。
export function pageRef(selector, index) {
  const state = (window.__emaoLegacyPage ||= { refs: new Map(), next: 1, ids: new WeakMap() });
  let all;
  try { all = [...document.querySelectorAll(selector)]; } catch (e) { return { error: `选择器写法有误：${selector}` }; }
  const i = Number(index) || 0;
  const el = all[i < 0 ? all.length + i : i];
  if (!el) return { error: all.length ? `${selector} 只有 ${all.length} 个，没有第 ${i} 个` : `页面上没有 ${selector}` };
  let id = state.ids.get(el);
  if (!id) { id = `e${state.next++}`; state.ids.set(el, id); state.refs.set(id, new WeakRef(el)); }
  return { ref: id, count: all.length };
}

// 把 base64 文件放进 file input（DataTransfer）。网站自己监听 change 事件。
export function pageSetFiles(ref, files) {
  const el = window.__emaoLegacyPage?.refs.get(ref)?.deref();
  if (!el) return { error: `ref ${ref} 已失效` };
  if (!(el.tagName === 'INPUT' && el.type === 'file')) return { error: 'ref 不是文件输入框；改用 upload 的 viaClick 方式' };
  const dt = new DataTransfer();
  for (const f of files) {
    const bin = atob(f.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    dt.items.add(new File([bytes], f.name, { type: f.type }));
  }
  el.files = dt.files;
  const count = el.files.length;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  // 有的网站在 change 里读完文件就清空输入框，所以在派发事件前计数
  return { uploaded: count };
}

// 拖放上传：在目标元素上派发 drop 事件，用于只接受拖入的上传区域。
export function pageDropFiles(ref, files) {
  const el = window.__emaoLegacyPage?.refs.get(ref)?.deref();
  if (!el) return { error: `ref ${ref} 已失效` };
  const dt = new DataTransfer();
  for (const f of files) {
    const bin = atob(f.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    dt.items.add(new File([bytes], f.name, { type: f.type }));
  }
  for (const type of ['dragenter', 'dragover', 'drop']) el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
  return { dropped: dt.files.length };
}
