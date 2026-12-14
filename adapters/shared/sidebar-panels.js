// Bottom sheets, shared page chips and the empty-state suggestions.
import { h, icon, hostOf, formatTime, shortId } from './sidebar-dom.js';
import { pageKey } from './sidebar-context.js';

const TITLES = { pages: '分享的网页', agent: 'Agent 与工作目录', config: '模型与模式', history: '历史会话', tasks: '浏览器任务', commands: '可用命令' };

export function createPanels({ elements, state, context, actions }) {
  let current = null;

  function open(name) {
    current = name;
    render();
    syncToggles();
    if (name !== 'commands') elements.sheet.querySelector('.sheet-body button:enabled, .sheet-body input')?.focus();
  }

  function close() {
    const restoreFocus = elements.sheet.contains(document.activeElement);
    current = null;
    elements.sheet.hidden = true;
    elements.sheet.replaceChildren();
    syncToggles();
    if (restoreFocus) document.getElementById('input').focus();
  }

  function toggle(name) {
    if (current === name) close();
    else open(name);
  }

  function syncToggles() {
    for (const [name, button] of Object.entries({
      pages: elements.atButton, agent: elements.agentButton, config: elements.configButton,
      history: elements.historyButton, tasks: elements.tasksButton,
    })) {
      if (button) button.setAttribute('aria-expanded', String(current === name));
    }
  }

  function render() {
    renderShared();
    renderToolbar();
    renderBanner();
    renderEmpty();
    if (current) renderSheet(current);
  }

  function renderSheet(name) {
    const active = document.activeElement;
    if (active && elements.sheet.contains(active) && active.tagName === 'INPUT' && active.type === 'text') return;
    const previous = elements.sheet.querySelector('.sheet-body');
    const scrollTop = previous ? previous.scrollTop : 0;
    const body = h('div', { class: 'sheet-body' });
    const sheet = elements.sheet;
    sheet.dataset.sheet = name;
    sheet.setAttribute('aria-label', TITLES[name]);
    sheet.hidden = false;
    sheet.replaceChildren(
      h('div', { class: 'sheet-head' },
        h('h2', {}, TITLES[name] ?? ''),
        h('button', { class: 'icon-button small', type: 'button', 'aria-label': '关闭面板', on: { click: close } }, icon('close'))),
      body);
    ({ pages: renderPages, agent: renderAgent, config: renderConfig, history: renderHistory, tasks: renderTasks, commands: renderCommands })[name](body);
    body.scrollTop = scrollTop;
  }

  function renderCommands(body) {
    const query = document.getElementById('input').value.slice(1).toLowerCase();
    for (const command of state.commands) {
      const name = String(command.name || '').replace(/^\//, '');
      if (!name || !name.toLowerCase().includes(query)) continue;
      body.append(rowButton({ iconName: 'other', title: `/${name}`, sub: command.description,
        onClick: () => { close(); actions.fill(`/${name} `); } }));
    }
    if (!body.childElementCount) body.append(h('p', { class: 'hint' }, '没有匹配的命令。'));
  }

  function switchControl({ checked, label, onChange }) {
    const input = h('input', { type: 'checkbox', role: 'switch', checked, 'aria-label': label });
    input.addEventListener('change', () => onChange(input.checked));
    return h('span', { class: 'switch' }, input, h('span', { class: 'switch-track', 'aria-hidden': 'true' }));
  }

  function rowButton({ iconName, title, sub, badges = [], selected = false, disabled = false, role, onClick }) {
    const button = h('button', {
      type: 'button', class: `row-button${selected ? ' is-selected' : ''}`, disabled, role,
      'aria-checked': role ? String(selected) : null, on: { click: onClick },
    }, icon(iconName),
    h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, title), sub ? h('span', { class: 'row-sub' }, sub) : null),
    badges.filter(Boolean).map(badge => h('span', { class: `badge ${badge.tone ?? ''}` }, badge.text)));
    return button;
  }

  function setLabel(button, text) {
    const label = button.querySelector('.label');
    if (label && label.textContent !== text) label.textContent = text;
  }

  // --- shared chips --------------------------------------------------------

  function renderShared() {
    const bar = elements.shared;
    const entries = context.state.shared;
    bar.hidden = !context.state.sharing || entries.length === 0;
    if (bar.hidden) { bar.replaceChildren(); return; }
    const titles = new Map();
    for (const entry of entries) titles.set(entry.title, (titles.get(entry.title) ?? 0) + 1);
    const chips = entries.map(entry => {
      const name = entry.missing ? '页面已关闭' : (entry.title || hostOf(entry.url) || '未命名页面');
      const showHost = entry.missing || (titles.get(entry.title) ?? 0) > 1;
      return h('span', { class: `chip${entry.missing ? ' missing' : ''}`, title: entry.url || '' },
        icon('page'),
        h('span', { class: 'chip-text' }, name),
        showHost && entry.url ? h('span', { class: 'chip-host' }, hostOf(entry.url)) : null,
        h('button', {
          class: 'chip-remove', type: 'button', 'aria-label': `移除 ${entry.title || '页面'}`,
          on: { click: () => actions.removePage(entry.key) },
        }, icon('close')));
    });
    bar.replaceChildren(...chips);
  }

  // --- toolbar labels ------------------------------------------------------

  function currentModelLabel() {
    const options = state.configOptions ?? [];
    const model = options.find(option => option.category === 'model' || /model/i.test(option.id ?? '') || /模型/.test(option.name ?? ''));
    if (model) {
      const values = flattenOptions(model.options ?? []);
      const chosen = values.find(value => value.value === model.currentValue);
      if (chosen) return chosen.name;
    }
    const modes = state.modes;
    if (modes?.availableModes?.length) {
      const mode = modes.availableModes.find(item => item.id === modes.currentModeId);
      if (mode) return mode.name;
    }
    return '';
  }

  function renderToolbar() {
    const agent = state.agents.find(item => item.id === (state.session?.agentId ?? state.agentId));
    setLabel(elements.agentButton, agent?.name || 'Agent');
    elements.agentButton.title = agent ? `Agent：${agent.name}，工作目录 ${state.session?.cwd || state.cwd || '默认'}` : '选择 Agent 与工作目录';
    const model = currentModelLabel();
    setLabel(elements.configButton, model || '模型');
    elements.configButton.disabled = !state.agentId || state.busy;
    elements.configButton.title = state.session ? '模型与模式' : '连接所选 Agent 并选择模型';
    const pages = context.selectedPages();
    setLabel(elements.atButton, pages.length ? `页面 ${pages.length}` : '添加页面');
    elements.atButton.title = '选择要分享的网页';
    elements.selectionToggle.setAttribute('aria-pressed', String(context.state.selectionOnly));
    elements.selectionToggle.title = context.state.selectionOnly ? '只分享页面选中的文字' : '分享整页内容';
  }

  function renderBanner() {
    const banner = elements.banner;
    const value = state.banner;
    banner.hidden = !value;
    if (!value) { banner.textContent = ''; return; }
    banner.dataset.tone = value.tone ?? 'error';
    banner.textContent = value.text;
  }

  // --- empty state ---------------------------------------------------------

  function renderEmpty() {
    const hasContent = elements.messages.childElementCount > 0;
    elements.empty.hidden = hasContent;
    if (hasContent) return;
    const pages = context.selectedPages();
    const page = pages[0] ?? context.activePage();
    elements.emptyTitle.textContent = state.session ? '继续这段对话' : (page ? '就当前网页开始提问' : '开始新对话');
    const hints = [];
    if (pages.length) hints.push(`已分享 ${pages.length} 个网页，发送消息时一并读取。`);
    else if (context.state.sharing) hints.push('发送消息时不会附带网页内容，可用 @ 添加页面。');
    else hints.push('已停止分享网页。');
    const agent = state.agents.find(item => item.id === (state.session?.agentId ?? state.agentId));
    if (!agent && !state.agents.length) hints.push('未找到 Agent。可运行 emao-browser agents list 检查本机配置。');
    elements.emptyHint.textContent = hints.join(' ');
    elements.suggestions.replaceChildren(...actions.suggestions(pages, page).map(text =>
      h('li', {}, h('button', { class: 'suggestion', type: 'button', on: { click: () => actions.fill(text) } }, text))));
    const candidates = state.candidates ?? [];
    elements.candidates.hidden = candidates.length === 0;
    if (candidates.length) {
      elements.candidates.replaceChildren(
        h('p', { class: 'group-title' }, '这个页面关联了多个会话，选择要接续的一段'),
        ...candidates.map(session => rowButton({
          iconName: 'history',
          title: session.title || '未命名会话',
          sub: [formatTime(session.updatedAt), session.cwd].filter(Boolean).join(' · '),
          badges: [session.running ? { text: '运行中', tone: 'accent' } : null],
          onClick: () => actions.joinSession(session),
        })));
    }
  }

  // --- sheets --------------------------------------------------------------

  function renderPages(body) {
    const { sharing, pages, shared, activePageId } = context.state;
    body.append(
      h('label', { class: 'row-line' }, h('span', {}, '分享网页'),
        switchControl({ checked: sharing, label: '分享网页', onChange: value => actions.setSharing(value) })),
      h('p', { class: 'hint' }, '切换标签页不会自动更换已分享的页面。'),
    );
    if (!sharing) {
      body.append(h('p', { class: 'hint' }, '已停止分享，发送消息时不会附带网页内容。'));
      return;
    }
    for (const page of pages) {
      const entry = shared.find(item => item.key === pageKey(page));
      body.append(rowButton({
        iconName: entry ? 'check' : 'page',
        title: page.title || '未命名页面',
        sub: hostOf(page.url) || page.url || '',
        role: 'checkbox',
        selected: !!entry,
        badges: [
          page.id === activePageId ? { text: '当前', tone: 'accent' } : null,
          page.task ? { text: '任务页', tone: 'amber' } : null,
        ],
        onClick: () => actions.togglePage(page),
      }));
    }
    if (!pages.length) body.append(h('p', { class: 'hint' }, '当前窗口没有可分享的页面。'));
    const missing = context.missingCount();
    if (missing) body.append(h('p', { class: 'hint warn' }, `有 ${missing} 个已分享页面无法按标签页核对，发送时不会附带。`));
    body.append(h('div', { class: 'actions' },
      h('button', { class: 'button small', type: 'button', on: { click: () => actions.refreshPages() } }, icon('refresh'), '刷新页面列表')));
  }

  function renderAgent(body) {
    for (const agent of state.agents) {
      const selected = agent.id === state.agentId;
      body.append(rowButton({
        iconName: 'agent',
        title: agent.name || agent.id,
        sub: agent.description || agent.cwd || '',
        role: 'radio',
        selected,
        badges: [selected ? { text: '当前', tone: 'accent' } : null],
        onClick: () => actions.setAgent(agent.id),
      }));
    }
    if (!state.agents.length) body.append(h('p', { class: 'hint' }, '用 emao-browser agents registry 查询 Agent，再用 agents install <id> 接入。也可以用 agents add <id> <命令> 添加本地 Agent。'));
    const input = h('input', {
      type: 'text', value: state.cwd || '', spellcheck: 'false', autocomplete: 'off',
      placeholder: state.defaultCwd || 'Agent 默认目录', 'aria-label': '工作目录',
    });
    input.addEventListener('change', () => actions.setCwd(input.value));
    input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); input.blur(); } });
    body.append(
      h('div', { class: 'field' }, h('span', {}, '工作目录'), input),
      h('p', { class: 'hint' }, `留空时使用 ${state.defaultCwd || 'Agent 默认目录'}。`),
      h('div', { class: 'actions' },
        h('button', { class: 'button small primary', type: 'button', on: { click: () => actions.newSession() } }, icon('plus'), '开始新会话')));
  }

  function flattenOptions(options) {
    const values = [];
    for (const option of options ?? []) {
      if (Array.isArray(option?.options)) values.push(...option.options);
      else if (option) values.push(option);
    }
    return values;
  }

  function renderConfig(body) {
    if (!state.session) {
      body.append(h('p', { class: 'hint' }, '打开会话后可配置模型与模式。'));
      return;
    }
    const modes = state.modes;
    if (modes?.availableModes?.length) {
      body.append(h('div', { class: 'group-title' }, '模式'));
      for (const mode of modes.availableModes) {
        const selected = mode.id === modes.currentModeId;
        body.append(rowButton({
          iconName: 'mode',
          title: mode.name || mode.id,
          sub: mode.description || '',
          role: 'radio',
          selected,
          onClick: () => actions.setMode(mode.id),
        }));
      }
    }
    for (const option of state.configOptions ?? []) {
      if (option.type === 'boolean') {
        body.append(h('label', { class: 'row-line' }, h('span', {}, option.name || option.id),
          switchControl({ checked: !!option.currentValue, label: option.name || option.id, onChange: value => actions.setConfig(option.id, value) })));
        continue;
      }
      const values = flattenOptions(option.options);
      if (!values.length) continue;
      body.append(h('div', { class: 'group-title' }, option.name || option.id));
      if (option.description) body.append(h('p', { class: 'hint' }, option.description));
      for (const value of values) {
        const selected = value.value === option.currentValue;
        body.append(rowButton({
          iconName: selected ? 'check' : 'other',
          title: value.name || value.value,
          sub: value.description || '',
          role: 'radio',
          selected,
          onClick: () => actions.setConfig(option.id, value.value),
        }));
      }
    }
    if (!modes?.availableModes?.length && !(state.configOptions ?? []).length) {
      body.append(h('p', { class: 'hint' }, '当前 Agent 没有可配置的模型或模式。'));
    }
    if (state.usage?.size) {
      const cost = state.usage.cost ? ` · 花费 ${state.usage.cost.amount} ${state.usage.cost.currency}` : '';
      body.append(h('p', { class: 'hint' }, `上下文 ${state.usage.used} / ${state.usage.size} tokens${cost}`));
    }
  }

  function renderHistory(body) {
    body.append(h('div', { class: 'actions' },
      h('button', { class: 'button small', type: 'button', on: { click: () => actions.refreshSessions() } }, icon('refresh'), '刷新'),
      h('button', { class: 'button small primary', type: 'button', on: { click: () => actions.newSession() } }, icon('plus'), '新会话')));
    const sessions = actions.sessionsForCurrent();
    if (!sessions.length) {
      body.append(h('p', { class: 'hint' }, '当前 Agent 与工作目录下没有历史会话。'));
      return;
    }
    for (const session of sessions) {
      const isCurrent = state.session?.sessionId === session.sessionId;
      body.append(rowButton({
        iconName: 'history',
        title: session.title || '未命名会话',
        sub: [formatTime(session.updatedAt), session.cwd].filter(Boolean).join(' · '),
        selected: isCurrent,
        disabled: isCurrent,
        badges: [
          session.running ? { text: '运行中', tone: 'accent' } : null,
          session.active ? { text: '已连接', tone: 'green' } : null,
          isCurrent ? { text: '当前', tone: 'accent' } : null,
        ],
        onClick: () => actions.joinSession(session),
      }));
    }
  }

  function renderTasks(body) {
    const groups = actions.taskGroups();
    if (!groups.length) {
      body.append(h('p', { class: 'hint' }, '当前窗口没有正在进行的浏览器任务。'));
      return;
    }
    for (const group of groups) {
      const link = actions.taskLink(group);
      const head = h('div', { class: 'task-head' },
        h('span', { class: 'row-main' },
          h('span', { class: 'row-title' }, `任务 ${shortId(group.taskId) || '未标识'}`),
          h('span', { class: 'row-sub' }, link.label)),
        link.kind === 'session' ? h('button', { class: 'button small', type: 'button', on: { click: () => actions.joinSession(link.session) } }, '接续') : null,
        link.kind === 'none' ? h('button', { class: 'button small', type: 'button', on: { click: () => open('history') } }, '从历史选择') : null);
      const rows = group.pages.map(page => {
        const task = page.task ?? {};
        const paused = !!task.paused;
        const kept = !!task.keep;
        return h('div', { class: 'task-row' },
          h('span', { class: 'row-main' },
            h('span', { class: 'row-title' }, page.title || '未命名页面'),
            h('span', { class: 'row-sub' }, hostOf(page.url) || page.url || '')),
          paused ? h('span', { class: 'badge amber' }, '已接管') : null,
          kept ? h('span', { class: 'badge green' }, '保留') : null,
          h('div', { class: 'actions' },
            h('button', {
              class: 'button small', type: 'button',
              on: { click: () => actions.taskAction({ taskId: group.taskId, sessionId: group.sessionId, action: 'task_pause', paused: !paused, pageId: page.id }) },
            }, icon(paused ? 'play' : 'hand'), paused ? '交还' : '接管'),
            h('button', {
              class: 'button small', type: 'button', disabled: kept,
              on: { click: () => actions.taskAction({ taskId: group.taskId, sessionId: group.sessionId, action: 'task_keep', pageId: page.id }) },
            }, icon('keep'), kept ? '已保留' : '保留')));
      });
      body.append(h('section', { class: 'task' }, head, ...rows,
        h('div', { class: 'actions' },
          h('button', {
            class: 'button small danger', type: 'button',
            on: { click: () => actions.taskAction({ taskId: group.taskId, sessionId: group.sessionId, action: 'task_cleanup' }) },
          }, icon('trash'), '清理临时页'))));
    }
  }

  return { open, close, toggle, render, current: () => current };
}
