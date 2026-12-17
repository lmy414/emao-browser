export const languageKey = 'emaoLanguage';

export function resolveLanguage(choice, browserLanguage) {
  if (choice === 'zh-CN' || choice === 'en') return choice;
  return !browserLanguage || /^zh(?:[-_]|$)/i.test(browserLanguage) ? 'zh-CN' : 'en';
}

// Each extension page, background and isolated content script has its own context.
export function translator(messages) {
  let language = 'zh-CN';
  function tr(source, ...values) {
    if (!source) return source;
    // Optional |context distinguishes identical Chinese labels such as Close and Off.
    const text = language === 'en' && Object.hasOwn(messages, source) ? messages[source] : source.split('|', 1)[0];
    return values.length ? text.replace(/\{(\d+)\}/g, (_, i) => String(values[i])) : text;
  }

  async function watchLanguage(api, render = () => {}) {
    let initialized = false, lastChoice;
    function apply(value) {
      const choice = ['auto', 'en', 'zh-CN'].includes(value) ? value : undefined;
      const next = resolveLanguage(choice, api?.i18n?.getUILanguage?.() || globalThis.navigator?.language);
      if (initialized && lastChoice === choice && language === next) return;
      lastChoice = choice;
      language = next;
      initialized = true;
      render(language, choice);
    }
    api?.storage?.onChanged?.addListener((changes, area) => {
      if (area === 'local' && changes[languageKey]) apply(changes[languageKey].newValue);
    });
    let saved;
    try { saved = await api?.storage?.local?.get(languageKey); } catch { /* Use the browser default. */ }
    if (!initialized) apply(saved?.[languageKey]);
  }
  return { tr, watchLanguage };
}
