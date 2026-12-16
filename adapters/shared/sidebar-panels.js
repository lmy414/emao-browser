// Bottom sheets, shared page chips and the empty-state suggestions.
import { h, icon, hostOf, formatTime, shortId } from './sidebar-dom.js';
import { pageKey } from './sidebar-context.js';
import { labels, renderSelector, updateSelectors } from './sidebar-config.js';

const TITLES = { pages: '分享的网页', agent: 'Agent 与工作目录', ...labels, history: '历史会话', tasks: '浏览器任务', commands: '可用命令' };

export function createPanels({ elements, state, context, actions }) {
  let current = null;
  let origin;
  let archive = false;
  let query = '';
  let carrySessionId = null;

  function open(name) {
    if (!current) origin = document.activeElement;
    carrySessionId = null;
    if (name === 'model') state.modelSearch = '';
    if (name === 'history') { query = ''; archive = false; }
    current = name;
    render();
    syncToggles();
    if (name !== 'commands') (elements.sheet.querySelector('input[type=search]') ?? elements.sheet.querySelector('.sheet-body button:enabled, .sheet-body input, .sheet-head button'))?.focus();
  }

  function close() {
    const restoreFocus = elements.sheet.contains(document.activeElement);
    carrySessionId = null;
    current = null;
    elements.sheet.hidden = true;
    elements.sheet.replaceChildren();
    syncToggles();
    if (restoreFocus) (origin?.isConnected && origin !== document.body ? origin : document.getElementById('input')).focus();
  }

  function toggle(name) {
    if (current === name) close();
    else open(name);
  }

  function syncToggles() {
    for (const [name, button] of Object.entries({
      pages: elements.atButton, agent: elements.agentButton, ...elements.selectors,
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
    const same = elements.sheet.dataset.sheet === name && elements.sheet.contains(active);
    if (same && active.matches('input[type=text]')) return;
    const caret = same && active.type === 'search' ? active.selectionStart : null;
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
    if (Object.hasOwn(labels, name)) renderSelector(body, name, state, actions);
    else ({ pages: renderPages, agent: renderAgent, history: renderHistory, tasks: renderTasks, commands: renderCommands })[name](body);
    body.scrollTop = scrollTop;
    if (caret !== null) {
      const search = body.querySelector('input[type=search]');
      search?.focus({ preventScroll: true });
      search?.setSelectionRange(caret, caret);
    }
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
        h('button', { class: 'chip-text', type: 'button', disabled: entry.missing, title: `预览 ${name}`,
          on: { click: () => actions.preview(entry) } }, entry.changed ? `已跳转 · ${name}` : name),
        showHost && entry.url ? h('span', { class: 'chip-host' }, hostOf(entry.url)) : null,
        h('button', {
          class: 'chip-remove', type: 'button', 'aria-label': `移除 ${entry.title || '页面'}`,
          on: { click: () => actions.removePage(entry.key) },
        }, icon('close')));
    });
    bar.replaceChildren(...chips);
  }

  // --- toolbar labels ------------------------------------------------------

  function renderToolbar() {
    const agent = state.agents.find(item => item.id === (state.session?.agentId ?? state.agentId));
    setLabel(elements.agentButton, agent?.name || 'Agent');
    elements.agentButton.title = agent ? `Agent：${agent.name}，工作目录 ${state.session?.cwd || state.cwd || '默认'}` : '选择 Agent 与工作目录';
    updateSelectors(state, elements.selectors);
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
    elements.emptyTitle.textContent = state.session && !state.session.draft ? '继续这段对话' : (pages.length ? '就网页内容提问' : '开始新对话');
    const hints = [];
    if (pages.length) hints.push(`已分享 ${pages.length} 个网页，发送消息时一并读取。`);
    else if (context.state.sharing) hints.push('发送消息时不会附带网页内容，可用 @ 添加页面。');
    else hints.push('已停止分享网页。');
    const agent = state.agents.find(item => item.id === (state.session?.agentId ?? state.agentId));
    if (!agent && !state.agents.length && state.connection !== 'loading') hints.push('在设置中添加 Agent 即可开始。');
    elements.emptyHint.textContent = hints.join(' ');
    elements.suggestions.replaceChildren(...(agent ? actions.suggestions(pages, page).map(text =>
      h('li', {}, h('button', { class: 'suggestion', type: 'button', on: { click: () => actions.fill(text) } }, text))) :
      [h('li', {}, h('button', { class: 'button primary', type: 'button', on: { click: actions.settings } }, '管理 Agent'))]));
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
    if (missing) body.append(h('p', { class: 'hint warn' }, `有 ${missing} 个已分享页面无法核对，请先移除或重新选择。`));
    body.append(h('div', { class: 'actions' },
      h('button', { class: 'button small', type: 'button', on: { click: () => actions.refreshPages() } }, icon('refresh'), '刷新页面列表')));
  }

  function renderAgent(body) {
    // An async agent refresh can rebuild the open sheet after the user checks this box.
    const sessionId = state.session?.sessionId;
    const carry = h('input', { type: 'checkbox', checked: !!sessionId && carrySessionId === sessionId,
      on: { change: event => { carrySessionId = event.target.checked ? sessionId : null; } } });
    if (state.session && !state.session.draft) body.append(
      h('p', { class: 'hint' }, '切换 Agent 或目录会新开对话，原对话保留在历史中。'),
      h('label', { class: 'check-line' }, carry, '携带本次对话的问答文本（可预览）'));
    for (const agent of state.agents) {
      const selected = agent.id === state.agentId;
      body.append(rowButton({
        iconName: 'agent',
        title: agent.name || agent.id,
        sub: agent.description || agent.cwd || '',
        role: 'radio',
        selected,
        badges: [selected ? { text: '当前', tone: 'accent' } : null],
        onClick: () => selected ? close() : actions.switchAgent(agent.id, agent.cwd, carry.checked),
      }));
    }
    const input = h('input', {
      type: 'text', value: state.cwd || '', spellcheck: 'false', autocomplete: 'off',
      placeholder: state.defaultCwd || 'Agent 默认目录', 'aria-label': '工作目录',
    });
    const change = () => actions.switchAgent(state.agentId, input.value.trim(), carry.checked);
    input.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); change(); } });
    body.append(
      h('div', { class: 'field' }, h('span', {}, '工作目录'), input),
      h('p', { class: 'hint' }, `留空时使用 ${state.defaultCwd || 'Agent 默认目录'}。`),
      h('div', { class: 'actions' },
        h('button', { class: 'button small primary', type: 'button', disabled: !state.agentId, on: { click: change } }, '使用此目录'),
        h('button', { class: 'button small', type: 'button', on: { click: actions.settings } }, icon('sliders'), '管理 Agent')));
  }

  function renderHistory(body) {
    const search = h('input', { type: 'search', value: query, placeholder: '搜索会话、网页、Agent 或工作目录', 'aria-label': '搜索会话' });
    const results = h('div', { class: 'pick-list' });
    const small = (label, click) => h('button', { type: 'button', class: 'button small', on: { click } }, label);
    body.append(search, h('div', { class: 'actions' },
      small(archive ? '返回全部' : '已归档', () => { archive = !archive; render(); }),
      small('刷新', () => actions.refreshSessions()),
      state.discovering ? h('span', { class: 'hint', role: 'status' }, '正在读取…') : null), results);
    const draw = () => {
      query = search.value;
      const text = query.trim().toLowerCase();
      const sessions = state.allSessions.filter(s => !!s.archived === archive &&
        [s.title, s.cwd, s.agentId, ...(state.workspaces.get(s.sessionId)?.pages || []).map(p => `${p.title} ${p.url}`)].join(' ').toLowerCase().includes(text))
        .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
      results.replaceChildren();
      if (!sessions.length && !state.discovering) results.append(h('p', { class: 'hint' }, text ? '没有匹配的会话。' : '这里还没有会话。'));
      let previous;
      for (const session of sessions) {
        const space = state.workspaces.get(session.sessionId);
        const pages = space?.pages || [];
        const date = new Date(session.updatedAt).toDateString();
        const group = session.pinned ? '置顶' : date === new Date().toDateString() ? '今天' : '更早';
        if (group !== previous) results.append(h('strong', { class: 'hint' }, group));
        previous = group;
        const isCurrent = state.session?.sessionId === session.sessionId;
        const edit = patch => actions.organize(session, patch);
        const menu = h('div', { class: 'actions history-actions', hidden: true },
          small('改名', () => {
            const field = h('input', { type: 'text', maxlength: 120, value: session.title || '', 'aria-label': '会话标题' });
            const save = () => { field.blur(); edit({ alias: field.value }); };
            field.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) save(); };
            menu.replaceChildren(field, small('保存', save)); field.select();
          }), small(session.pinned ? '取消置顶' : '置顶', () => edit({ pinned: !session.pinned })),
          small(session.archived ? '恢复' : '归档', () => edit({ archived: !session.archived })),
          pages.length ? small('在新窗口打开网页', () => actions.openWindow(session)) : null,
          !session.running ? small('从本地删除', () => {
            menu.replaceChildren(h('p', { class: 'hint' }, '删除本地记录与关联，保留 Agent 原始会话和已打开的网页。'),
              small('取消', render), small('确认删除', () => actions.removeSession(session)));
          }) : null);
        for (const page of pages) menu.append(h('span', { class: 'hint', title: page.url }, page.title));
        const more = h('button', { type: 'button', class: 'icon-button', 'aria-label': `管理 ${session.title || '会话'}`,
          'aria-expanded': 'false', on: { click: () => { menu.hidden = !menu.hidden; more.setAttribute('aria-expanded', String(!menu.hidden)); } } }, '•••');
        results.append(h('div', { class: 'pick-row' }, rowButton({
          iconName: session.pinned ? 'keep' : 'history', title: session.title || '未命名会话',
          sub: [session.agentId, pages.length && `${pages.length} 个网页`, formatTime(session.updatedAt), session.cwd].filter(Boolean).join(' · '),
          selected: isCurrent, badges: [session.waiting ? { text: '待确认', tone: 'accent' } : session.running ? { text: '运行中', tone: 'accent' } : null],
          onClick: () => isCurrent ? close() : actions.joinSession(session),
        }), more), menu);
      }
    };
    search.addEventListener('input', draw);
    draw();
    if (state.cursor && !state.discovering) body.append(small('加载更多', () => actions.refreshSessions(state.cursor)));
  }

  function renderTasks(body) {
    const groups = actions.taskGroups();
    if (!groups.length) {
      body.append(h('p', { class: 'hint' }, '当前窗口没有正在进行的浏览器任务。'));
      return;
    }
    for (const group of groups) {
      const link = actions.taskLink(group);
      const paused = group.pages.some(page => page.task?.paused);
      const head = h('div', { class: 'task-head' },
        h('span', { class: 'row-main' },
          h('span', { class: 'row-title' }, `任务 ${shortId(group.taskId) || '未标识'}`),
          h('span', { class: 'row-sub' }, link.label)),
        link.kind === 'session' ? h('button', { class: 'button small', type: 'button', on: { click: () => actions.joinSession(link.session) } }, '接续') : null,
        link.kind === 'none' ? h('button', { class: 'button small', type: 'button', on: { click: () => open('history') } }, '从历史选择') : null);
      const rows = group.pages.map(page => {
        const task = page.task ?? {};
        const kept = !!task.keep;
        return h('div', { class: 'task-row' },
          h('span', { class: 'row-main' },
            h('span', { class: 'row-title' }, page.title || '未命名页面'),
            h('span', { class: 'row-sub' }, hostOf(page.url) || page.url || '')),
          paused ? h('span', { class: 'badge amber' }, '已接管') : null,
          kept ? h('span', { class: 'badge green' }, '保留') : null,
          h('div', { class: 'actions' },
            h('button', {
              class: 'button small', type: 'button', disabled: kept,
              on: { click: () => actions.taskAction({ taskId: group.taskId, sessionId: group.sessionId, action: 'task_keep', pageId: page.id }) },
            }, icon('keep'), kept ? '已保留' : '保留')));
      });
      body.append(h('section', { class: 'task' }, head, ...rows,
        h('div', { class: 'actions' },
          h('button', { class: 'button small', type: 'button',
            on: { click: () => actions.taskAction({ taskId: group.taskId, sessionId: group.sessionId, action: 'task_pause', paused: !paused }) },
          }, icon(paused ? 'play' : 'hand'), paused ? '交还任务' : '接管任务'),
          h('button', {
            class: 'button small danger', type: 'button',
            on: { click: () => actions.taskAction({ taskId: group.taskId, sessionId: group.sessionId, action: 'task_cleanup' }) },
          }, icon('trash'), '清理临时页'))));
    }
  }

  return { open, close, toggle, render, current: () => current };
}
