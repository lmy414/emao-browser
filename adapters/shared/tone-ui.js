// Official Tone UI web distribution, shipped locally for extension CSP and offline use.
import { tonePress, toneEnter, toneExit, resolveToneMotionMode, toneToast, ToneUI } from './tone/tone-vanilla.js';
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
  document.querySelectorAll('select').forEach(el => el.classList.add('tone-select-trigger'));
  document.querySelectorAll('#send,#pickElement,#attach,#historyButton,#newChat,#settings,#theme,#openAgent').forEach(el => tonePress(el, { scale: .93 }));
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
else init();
