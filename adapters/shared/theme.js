const key = 'emaoPanelTheme';
// Keep the original storage value for the browser's automatic color scheme.
const normalize = value => value === 'light' || value === 'dark' ? value : 'system';
const names = { light: '浅色', dark: '深色' };
const opposite = mode => mode === 'dark' ? 'light' : 'dark';

export function createTheme(api) {
  const browserDark = matchMedia('(prefers-color-scheme: dark)');
  const scheme = document.querySelector('meta[name="color-scheme"]');
  let choice = 'system', button, group;
  let writes = Promise.resolve(), pending = 0;

  function mode() {
    return choice === 'system' ? (browserDark.matches ? 'dark' : 'light') : choice;
  }

  function render() {
    const current = mode();
    document.documentElement.dataset.theme = current;
    if (scheme) scheme.content = current;
    if (!button) return;
    const label = `${choice === 'system' ? '跟随浏览器，' : ''}当前${names[current]}，切换至${names[opposite(current)]}`;
    button.title = label;
    button.setAttribute('aria-label', label);
    const radios = [...group.querySelectorAll('input[type="radio"]')];
    const index = radios.findIndex(input => input.value === choice);
    radios[index].checked = true;
    group.style.setProperty('--index', String(index));
  }

  function apply(value) {
    choice = normalize(value);
    // Cache the choice, never the resolved color. A new view may open after a theme change.
    try { localStorage.setItem(key, choice); } catch { /* Extension storage is authoritative. */ }
    render();
  }

  try { choice = normalize(localStorage.getItem(key)); } catch { /* Use the browser preference. */ }
  render();
  browserDark.addEventListener('change', render);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  api?.storage?.onChanged?.addListener((changes, area) => {
    if (area === 'local' && changes[key] && !pending) apply(changes[key].newValue);
  });
  const ready = api?.storage?.local?.get(key).then(saved => {
    if (!pending) apply(saved[key]);
  }).catch(() => {}) ?? Promise.resolve();

  function bindControls(segments, onResult) {
    button = document.getElementById('theme');
    group = segments;
    render();
    function save(value) {
      apply(value);
      pending++;
      writes = writes.then(async () => {
        if (!api?.storage?.local) throw Error('此页面需要在 Emao Browser 扩展内打开。');
        await api.storage.local.set({ [key]: value });
      }).then(() => onResult(), error => onResult(error)).finally(() => { pending--; });
    }
    button.addEventListener('click', () => save(opposite(mode())));
    group.addEventListener('change', event => { if (event.target.checked) save(event.target.value); });
  }

  return { ready, bindControls };
}
