import { tr } from './i18n.js';
import { h, icon } from './sidebar-dom.js';
import { categoryOf, choices } from './agent-options.js';

export const labels = { model: '模型', thought_level: '思考等级', mode: '执行模式' };
const localized = new Map(Object.entries({ default: '默认', none: '关闭|toggle', minimal: '最低', low: '低', medium: '中',
  high: '高', xhigh: '超高', max: '最高', build: '执行|mode', plan: '计划' }));

export function sessionOptions(state) {
  const options = [...state.configOptions];
  if (state.modes?.availableModes?.length && !options.some(o => categoryOf(o) === 'mode')) {
    options.push({ id: 'mode', name: tr('执行模式'), category: 'mode', legacy: true, type: 'select',
      currentValue: state.modes.currentModeId,
      options: state.modes.availableModes.map(({ id, ...mode }) => ({ ...mode, value: id })) });
  }
  return options;
}

function displayName(key, item) {
  const name = String(item.name || item.value);
  if (key === 'model') return name.split(' / ').at(-1);
  return tr(localized.get(name.toLowerCase())) || name;
}

export function updateSelectors(state, elements) {
  const options = sessionOptions(state);
  for (const [key, source] of Object.entries(labels)) {
    const label = tr(source);
    const button = elements[key];
    const option = options.find(o => categoryOf(o) === key);
    const chosen = choices(option).find(o => o.value === option.currentValue);
    const name = chosen ? displayName(key, chosen) : '';
    const text = name ? (key === 'thought_level' ? tr('思考 · {0}', name) : name) : label;
    button.querySelector('.label').textContent = text;
    button.title = name ? `${label} · ${chosen.name || name}` : label;
    button.setAttribute('aria-label', button.title);
    button.disabled = !state.agentId || state.busy || state.running || state.configuring;
    button.classList.toggle('unavailable', !!state.session && !option);
  }
}

export function renderSelector(body, key, state, actions, existing) {
  const options = sessionOptions(state);
  const option = options.find(o => categoryOf(o) === key);
  const model = key === 'model';
  const more = key === 'mode' ? options.filter(o => !Object.hasOwn(labels, categoryOf(o))) : [];
  if (state.configuring) {
    body.append(h('p', { class: 'hint', role: 'status' }, tr('正在与 Agent 确认配置…')));
    return;
  }
  if (!state.session) {
    body.append(h('div', { class: 'catalog-line' },
      h('span', { class: 'hint' }, option ? tr('上次读取的选项，选择后连接确认。') : tr('此 Agent 连接后提供会话选项。')),
      h('button', { type: 'button', class: 'button small', on: { click: () => actions.configure() } },
        icon('refresh'), option ? tr('刷新') : tr('连接并读取'))));
  } else if (!option) body.append(h('p', { class: 'hint' }, tr('当前 Agent 或模型没有提供{0}选项。', tr(labels[key]))));

  function appendChoices(target, opt, list) {
    for (const item of list) {
      const selected = item.value === opt.currentValue;
      const name = displayName(categoryOf(opt), item);
      const title = item.name || name;
      const fav = state.favorites.includes(item.value);
      const desc = item.description || (name !== title && !model ? title : '');
      const select = h('button', { type: 'button', class: `row-button${selected ? ' is-selected' : ''}`,
        role: 'radio', 'aria-checked': String(selected), title: [title, item.value, desc].filter(Boolean).join(' · '),
        on: { click: () => actions.configure(opt, item.value) } }, icon(selected ? 'check' : model ? 'agent' : 'other'),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, name), desc ? h('span', { class: 'row-sub' }, desc) : null));
      const row = h('div', { class: 'pick-row' }, select);
      if (model) {
        const label = `${fav ? tr('取消收藏') : tr('收藏')} ${name}`;
        row.append(h('button', { type: 'button', class: 'icon-button favorite', 'aria-label': label,
          title: label, 'aria-pressed': String(fav), on: { click: () => actions.favorite(item.value) } }, icon('keep')));
      }
      target.append(row);
    }
  }
  if (model && option) {
    const search = existing || h('input', { type: 'search', placeholder: tr('搜索模型或提供商'), 'aria-label': tr('搜索模型或提供商'), value: state.modelSearch });
    const list = h('div', { class: 'pick-list', role: 'radiogroup', 'aria-label': tr(labels.model) });
    const all = choices(option);
    function filter() {
      const needle = search.value.trim().toLowerCase();
      state.modelSearch = search.value;
      const groups = new Map();
      for (const item of all) {
        if (![item.name, item.value, item.group, item.description].join(' ').toLowerCase().includes(needle)) continue;
        const provider = item.group || (item.name?.includes(' / ') ? item.name.split(' / ')[0] : String(item.value).split('/').length > 1 ? item.value.split('/')[0] : tr('可用模型'));
        const title = state.favorites.includes(item.value) ? tr('收藏') : state.recent.includes(item.value) ? tr('最近使用') : provider;
        if (!groups.has(title)) groups.set(title, []);
        groups.get(title).push({ ...item, description: title !== provider ? provider : item.description });
      }
      list.replaceChildren();
      for (const title of new Set([tr('收藏'), tr('最近使用'), ...groups.keys()])) {
        if (!groups.has(title)) continue;
        list.append(h('div', { class: 'group-title' }, title));
        const entries = groups.get(title);
        if (title === tr('最近使用')) entries.sort((a, b) => state.recent.indexOf(a.value) - state.recent.indexOf(b.value));
        appendChoices(list, option, entries);
      }
      if (!groups.size) list.append(h('p', { class: 'hint' }, tr('没有匹配的模型。')));
    }
    search.oninput = filter;
    body.append(existing ? h('span', { 'data-search-slot': '' }) : search, list);
    filter();
  } else if (option) appendChoices(body, option, choices(option));
  for (const opt of more) {
    body.append(h('div', { class: 'group-title' }, opt.name || opt.id));
    appendChoices(body, opt, choices(opt));
  }
}
