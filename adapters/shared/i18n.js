import messages from './en.js';
import { languageKey, translator } from './locale.js';

export const { tr, watchLanguage } = translator(messages);

// Preserve unknown diagnostics from third-party agents and native tools verbatim.
export const localError = message => Object.hasOwn(messages, message) ? tr(message) : message;

// Capture only strings in the original HTML, before any user or agent content
// is rendered. Never run a translation pass over a live conversation.
export async function localizePage(api, refresh, reportError) {
  const bindings = [];
  const walker = document.createTreeWalker(document, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === Node.TEXT_NODE) {
      const original = node.data, text = original.trim();
      const context = node.parentElement?.dataset.context;
      const key = context ? `${text}|${context}` : text;
      if (Object.hasOwn(messages, key)) bindings.push(() => {
        if (node.isConnected) node.data = original.replace(text, () => tr(key));
      });
    } else {
      for (const name of ['title', 'aria-label', 'placeholder', 'alt']) {
        const key = node.getAttribute(name);
        if (key && Object.hasOwn(messages, key)) bindings.push(() => node.setAttribute(name, tr(key)));
      }
    }
  }
  const select = document.getElementById('language');
  const welcome = document.getElementById('languageWelcome');
  let ready = false, current;
  await watchLanguage(api, (language, choice) => {
    document.documentElement.lang = language;
    for (const update of bindings) update();
    current = choice ?? 'auto';
    if (select) select.value = current;
    if (welcome) welcome.hidden = !!choice;
    if (ready) refresh();
  });
  ready = true;
  async function save() {
    try {
      await api.storage.local.set({ [languageKey]: select.value });
    } catch (error) {
      select.value = current;
      reportError(tr('保存失败：{0}', error.message));
    }
  }
  select?.addEventListener('change', save);
  document.getElementById('languageConfirm')?.addEventListener('click', save);
}
