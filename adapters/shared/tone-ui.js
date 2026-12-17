// Official Tone UI web distribution, shipped locally for extension CSP and offline use.
import { tonePress, toneEnter, toneExit, resolveToneMotionMode, toneToast, ToneUI } from './tone/tone-vanilla.js';
import { mountTonePicker } from './tone/tone-sdk.js';
export { createFocusTrap, createRovingFocus, createShortcut, isImeComposingEvent } from './tone/tone-sdk.js';
export { toneToast };

const transitions = new WeakMap();
export function enter(node, y = 6, duration = 180) {
  transitions.get(node)?.cancel();
  transitions.delete(node);
  node.hidden = false;
  node.inert = false;
  if (resolveToneMotionMode() !== 'normal') {
    node.style.removeProperty('transform');
    node.style.removeProperty('opacity');
    return;
  }
  const handle = toneEnter(node, { y, duration, scale: 1 });
  transitions.set(node, handle);
  handle.finished.then(() => {
    if (transitions.get(node) !== handle) return;
    transitions.delete(node);
    node.style.removeProperty('transform');
    node.style.removeProperty('opacity');
  });
}

export function exit(node, done) {
  transitions.get(node)?.cancel();
  node.inert = true;
  const hide = () => {
    node.hidden = true;
    node.style.removeProperty('transform');
    node.style.removeProperty('opacity');
    transitions.delete(node);
    done?.();
  };
  if (resolveToneMotionMode() !== 'normal') return hide();
  const handle = toneExit(node, { duration: 120, to: { opacity: 0, transform: 'scale(.99)' } });
  transitions.set(node, handle);
  handle.finished.then(() => { if (transitions.get(node) === handle) hide(); });
}

// Apply the Tone DOM contracts to both static markup and generated controls.
export function control(node) {
  const c = node.classList;
  if (c.contains('button') || c.contains('tx-option')) {
    c.add('tone-btn');
    node.dataset.variant = c.contains('primary') || c.contains('is-allow') ? 'primary' : 'secondary';
    node.dataset.size = c.contains('small') || c.contains('tx-option') ? 'sm' : 'md';
  } else if (c.contains('icon-button') || c.contains('tx-action')) {
    c.add('tone-btn');
    node.dataset.variant = 'ghost';
    node.dataset.size = 'icon';
  } else if (c.contains('badge')) c.add('tone-badge');
  else if (c.contains('row-button') || c.contains('attach-menu-item')) c.add('tone-menu-item');
  else if (c.contains('attach-menu')) c.add('tone-popover-content');
  else if (c.contains('card') || c.contains('tx-permission') || c.contains('tx-plan')) c.add('tone-card');
  else if (c.contains('input') || node.matches('input[type=search],input[type=text]')) {
    c.add(node.localName === 'textarea' ? 'tone-textarea' : 'tone-input');
    node.dataset.size = 'sm';
  } else if (c.contains('switch-track')) {
    c.add('tone-switch');
    const thumb = document.createElement('span');
    thumb.className = 'tone-switch-thumb';
    node.replaceChildren(thumb);
  }
  return node;
}

function init() {
  document.documentElement.dataset.toneVersion = ToneUI.version;
  document.querySelectorAll('.button,.icon-button,.card,.input,.switch-track,.badge,input[type=text]').forEach(control);
  document.querySelectorAll('.segments').forEach(el => {
    el.classList.add('tone-segmented');
    el.querySelectorAll('label').forEach(label => label.classList.add('tone-segmented-item'));
  });
  document.querySelectorAll('#send,#pickElement,#attach,#historyButton,#newChat,#settings,#theme,#openAgent').forEach(el => tonePress(el, { scale: .93 }));
}

// Use Tone's Vanilla picker for both the trigger and the popup. Keep the select
// as the form value so typed ACP defaults and native change handlers stay intact.
const pickers = new WeakMap();
const tr = (zh, en, value) => (document.documentElement.lang === 'en' ? en : zh).replace('{0}', () => value);
export function syncSelect(select) {
  const picker = pickers.get(select);
  if (!picker) return;
  const options = Array.from(select.options, o => ({ label: o.label, value: `v:${o.value}`, disabled: o.disabled }));
  const signature = JSON.stringify([options, select.value, select.disabled]);
  if (signature === picker.signature) return;
  picker.signature = signature;
  if (picker.instance.getState().open) picker.instance.api.close();
  picker.instance.updateOptions({ options, selected: options.length ? [`v:${select.value}`] : [] });
  picker.getElement('trigger').disabled = select.disabled;
  picker.getElement('trigger').title = select.selectedOptions[0]?.label ?? '';
}

export function bindSelect(select) {
  const previous = pickers.get(select);
  if (previous) {
    for (const field of previous.fields) field.htmlFor = select.id;
    const content = previous.getElement('content');
    previous.destroy();
    content.remove();
    previous.host.remove();
  }
  const host = document.createElement('span');
  host.className = 'picker-host';
  host.dataset.select = select.id;
  const label = select.getAttribute('aria-label') || select.labels[0]?.querySelector('.row-title,span')?.textContent.trim() || select.id;
  const picker = mountTonePicker(host, {
    id: `picker-${select.id}`, label, selected: [], placeholder: tr('请选择', 'Select'), searchPlaceholder: tr('搜索选项', 'Search options'), emptyMessage: tr('没有匹配的选项', 'No matches'),
    onSelectedChange: ([value]) => {
      if (!value || select.disabled || select.value === value.slice(2)) return;
      select.value = value.slice(2);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    },
    onOpenChange(open) {
      if (!open) { picker.instance.api.setQuery(''); return; }
      const width = trigger.getBoundingClientRect().width;
      content.style.minWidth = `${Math.max(160, width)}px`;
      picker.instance.api.popup.updatePosition();
      enter(content, 3, 120);
      if (!search.hidden) search.focus({ preventScroll: true });
      reveal();
    },
  });
  const trigger = picker.getElement('trigger'), content = picker.getElement('content'), search = picker.getElement('input');
  const reveal = () => content.querySelector('[data-highlighted=true]')?.scrollIntoView({ block: 'nearest' });
  const parent = select.parentElement;
  const wrapper = parent.classList.contains('select') ? parent : select;
  picker.instance.subscribe(() => {
    search.hidden = select.options.length < 8;
    search.setAttribute('aria-label', tr('搜索{0}', 'Search {0}', label));
    trigger.disabled = select.disabled;
  });
  picker.getElement('clear').remove();
  // Portal out of cards, animated panels and wrapping labels.
  document.body.append(content);
  picker.host = host;
  picker.fields = [...select.labels];
  for (const field of picker.fields) field.htmlFor = trigger.id;
  select.hidden = true;
  wrapper.after(host);
  if (wrapper !== select) wrapper.hidden = true;
  for (const node of [trigger, content]) node.addEventListener('keydown', event => {
    if (event.key === 'Tab') picker.instance.api.close();
    else if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) reveal();
  });
  if (!previous) select.addEventListener('change', () => syncSelect(select));
  pickers.set(select, picker);
  syncSelect(select);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
else init();
