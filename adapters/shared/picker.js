import { tr, watchLanguage } from './injected-i18n.js';
import { finder } from '@medv/finder';
import { computeAccessibleName, getRole } from 'dom-accessibility-api';

// The isolated-world port lives exactly as long as its owning sidebar.
if (!globalThis.emaoPickerInstalled) {
  globalThis.emaoPickerInstalled = true;
  void watchLanguage(globalThis.browser ?? chrome);
  (globalThis.browser ?? chrome).runtime.onConnect.addListener(port => {
    if (port.name !== 'emao-picker') return;
    const controller = new AbortController();
    const on = (type, fn) => window.addEventListener(type, fn, { capture: true, signal: controller.signal });
    let picking = false, auto = false, target, timer;
    const box = document.createElement('div');
    box.style.cssText = 'all:initial;position:fixed;z-index:2147483647;pointer-events:none;outline:2px solid #405fe2;background:#405fe21a;border-radius:6px';
    const label = document.createElement('span');
    const shadow = box.attachShadow({ mode: 'closed' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`${MORI_SHADOW_TOKENS}
      .layer { position:fixed; background:var(--tone-bg-popover); color:var(--tone-ink); padding:6px 10px;
        border:1px solid var(--tone-border-strong); border-radius:var(--tone-radius-md); box-shadow:var(--tone-shadow-popover);
        font:12px/16px system-ui; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:calc(100vw - 38px); pointer-events:none; }
      .layer::before { content:'M'; display:inline-block; margin-right:7px; padding:0 3px; background:var(--tone-ink); color:var(--tone-bg-popover); border-radius:4px; font-weight:bold; }`);
    shadow.adoptedStyleSheets = [sheet];
    label.className = 'layer';
    shadow.append(label);
    function highlight(el) {
      target = el;
      if (!el) return box.remove();
      const r = el.getBoundingClientRect();
      Object.assign(box.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      label.textContent = tr('{0}  ·  Shift 多选  ·  Esc 退出', getRole(el) || el.localName);
      label.style.top = `${r.top > 40 ? r.top - 37 : Math.max(6, Math.min(r.bottom + 6, innerHeight - 37))}px`;
      if (!box.isConnected) document.documentElement.append(box);
      label.style.left = `${Math.max(6, Math.min(r.left, innerWidth - label.offsetWidth - 6))}px`;
    }
    function mode(enabled) {
      picking = enabled;
      highlight(null);
      port.postMessage({ mode: enabled });
    }
    port.onDisconnect.addListener(() => { controller.abort(); box.remove(); clearTimeout(timer); });
    port.onMessage.addListener(msg => {
      if ('auto' in msg) auto = msg.auto;
      if ('pick' in msg) mode(msg.pick);
      if (msg.captured && picking && target) highlight(target);
    });
    const block = e => { e.stopImmediatePropagation(); e.preventDefault(); };
    const element = e => e.composedPath().find(n => n instanceof Element);
    on('pointermove', e => { if (picking && e.isTrusted && target !== element(e)) highlight(element(e)); });
    on('scroll', () => { if (picking) highlight(null); });
    on('keydown', e => { if (picking && e.key === 'Escape') { block(e); mode(false); } });
    for (const name of ['pointerdown', 'mousedown', 'mouseup', 'pointerup', 'auxclick']) on(name, e => {
      if (picking && e.isTrusted) block(e);
    });
    function selector(el) {
      try { return finder(el, { timeoutMs: 50, attr: name => ['data-testid', 'aria-label', 'name'].includes(name) }); }
      catch { return null; }
    }
    on('click', e => {
      if (!picking || !e.isTrusted) return;
      block(e);
      const el = element(e);
      box.remove();
      if (!e.shiftKey) mode(false);
      if (!el || el.matches('input[type=password]')) return;
      const r = el.getBoundingClientRect();
      const sensitive = [...document.querySelectorAll('input, textarea, [contenteditable=true]')].some(node => {
        const b = node.getBoundingClientRect();
        return b.width && b.height && b.left < r.right && b.top < r.bottom && b.bottom > r.top && b.right > r.left;
      });
      const data = { kind: 'element', url: location.href, title: document.title, selector: selector(el),
        tag: el.localName, role: getRole(el), name: computeAccessibleName(el).slice(0, 200),
        text: el.innerText?.trim().slice(0, 5000) || '', disabled: el.matches(':disabled'),
        image: el.localName === 'img' && /^https?:/.test(el.currentSrc) ? el.currentSrc : undefined,
        bounds: { x: r.x, y: r.y, width: r.width, height: r.height }, viewport: [innerWidth, innerHeight],
        scroll: [scrollX, scrollY], sensitive };
      port.postMessage({ data });
    });
    function quote() {
      if (!auto || picking || document.hidden || document.activeElement?.matches('input, textarea, [contenteditable=true]')) return;
      const sel = getSelection();
      if (!sel?.rangeCount || sel.isCollapsed) return;
      const range = sel.getRangeAt(0), node = range.commonAncestorContainer;
      const el = node instanceof Element ? node : node.parentElement;
      const text = sel.toString().slice(0, 8000);
      if (!el || !text.trim() || el.isContentEditable) return;
      const block = el.closest('p,li,td,blockquote,h1,h2,h3,pre') || el;
      const paragraph = block.innerText || '';
      const index = paragraph.indexOf(text);
      port.postMessage({ data: { kind: 'quote', title: document.title, url: location.href, selector: selector(block), text,
        prefix: index >= 0 ? paragraph.slice(Math.max(0, index - 64), index) : '',
        suffix: index >= 0 ? paragraph.slice(index + text.length, index + text.length + 64) : '', scroll: [scrollX, scrollY] } });
    }
    for (const type of ['mouseup', 'keyup']) on(type, e => {
      if (!picking && auto && e.isTrusted && (type === 'mouseup' || e.shiftKey)) {
        clearTimeout(timer); timer = setTimeout(quote, 80);
      }
    });
  });
}
