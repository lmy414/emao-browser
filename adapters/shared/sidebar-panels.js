import { tr } from './i18n.js';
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
  let choosingDirectory = false;
  let directoryRequest = 0;
  const { sheet } = elements;
  const body = sheet.querySelector('.sheet-body');
  const trap = MoriTone.createFocusTrap({ container: sheet, autoFocus: false, containFocus: false });
  sheet.querySelector('.sheet-head button').onclick = close;
  let lastInputs;
  let sharedKey, suggestionsKey;

  sheet.addEventListener('keydown', event => {
    if (MoriTone.isImeComposingEvent(event) || !['ArrowDown','ArrowUp','Enter'].includes(event.key)) return;
    const rows = [...body.querySelectorAll('.row-button:enabled')];
    const fromSearch = event.target.type === 'search';
    const index = rows.indexOf(event.target);
    if (!rows.length || (!fromSearch && index < 0)) return;
    if (event.key === 'Enter') {
      if (fromSearch) { event.preventDefault(); rows[0].click(); }
      return;
    }
    event.preventDefault();
    const next = event.key === 'ArrowDown' ? index + 1 : (fromSearch ? rows.length : index) - 1;
    if (next < 0 && body.querySelector('input[type=search]')) body.querySelector('input[type=search]').focus();
    else rows[(next + rows.length) % rows.length].focus();
  });

  function open(name) {
    if (name !== current) { directoryRequest++; choosingDirectory = false; }
    const changed = current !== name;
    if (!sheet.contains(document.activeElement)) origin = document.activeElement;
    carrySessionId = null;
    if (name === 'model') state.modelSearch = '';
    if (name === 'history') { query = ''; archive = false; }
    current = name;
    lastInputs = null;
    render();
    syncToggles();
    if (changed) {
      body.scrollTop = 0;
      MoriTone.enter(sheet, name === 'history' ? -8 : 8);
    }
    if (name === 'commands') trap.deactivate();
    else {
      trap.activate();
      (body.querySelector('input[type=search]') ?? body.querySelector('button:enabled, input:enabled') ?? sheet.querySelector('button')).focus({ preventScroll: true });
    }
  }

  function close() {
    if (!current) return;
    directoryRequest++;
    choosingDirectory = false;
    const restoreFocus = elements.sheet.contains(document.activeElement);
    carrySessionId = null;
    current = null;
    trap.deactivate();
    syncToggles();
    if (restoreFocus) (origin?.isConnected && origin !== document.body ? origin : document.getElementById('input')).focus();
    MoriTone.exit(sheet, () => { body.replaceChildren(); delete sheet.dataset.sheet; });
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
    const same = lastInputs && sheet.dataset.sheet === name;
    if (same && body.contains(active) && active.type === 'text') return;
    const inputs = name === 'history' ? [state.allSessions, archive, state.discovering, state.cursor, state.session?.sessionId, state.workspaces]
      : name === 'agent' ? [state.agents, state.agentId, state.cwd, state.session?.sessionId, choosingDirectory]
      : Object.hasOwn(labels, name) ? [state.configOptions, state.modes, state.configuring, state.session, state.favorites, state.recent]
      : null;
    if (same && inputs?.every((item, index) => item === lastInputs[index])) return;
    lastInputs = inputs || [];
    const scrollTop = same ? body.scrollTop : 0;
    const search = same && body.querySelector('input[type=search]');
    const focused = same && body.contains(active) ? [...body.querySelectorAll('button,input')].indexOf(active) : -1;
    sheet.dataset.sheet = name;
    sheet.setAttribute('aria-label', tr(TITLES[name]));
    sheet.querySelector('h2').textContent = tr(TITLES[name]);
    const content = document.createDocumentFragment();
    if (Object.hasOwn(labels, name)) renderSelector(content, name, state, actions, search);
    else if (name === 'history') renderHistory(content, search);
    else ({ pages: renderPages, agent: renderAgent, tasks: renderTasks, commands: renderCommands })[name](content);
    // Keep the live search input mounted, including any ongoing IME composition.
    const marker = content.querySelector('[data-search-slot]');
    if (marker && search) {
      for (const node of [...body.children]) if (node !== search) node.remove();
      while (content.firstChild !== marker) body.insertBefore(content.firstChild, search);
      marker.remove();
      body.append(content);
    } else body.replaceChildren(content);
    body.scrollTop = scrollTop;
    if (focused >= 0 && !active.isConnected) body.querySelectorAll('button,input')[focused]?.focus({ preventScroll: true });
  }

  function renderCommands(body) {
    const query = document.getElementById('input').value.slice(1).toLowerCase();
    for (const command of state.commands) {
      const name = String(command.name || '').replace(/^\//, '');
      if (!name || !name.toLowerCase().includes(query)) continue;
      body.append(rowButton({ iconName: 'other', title: `/${name}`, sub: command.description,
        onClick: () => { close(); actions.fill(`/${name} `); } }));
    }
    if (!body.childElementCount) body.append(h('p', { class: 'hint' }, tr('没有匹配的命令。')));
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
    if (bar.hidden) { sharedKey = null; bar.replaceChildren(); return; }
    const key = JSON.stringify(entries.map(e => [e.key, e.url, e.title, e.changed, e.missing]));
    if (key === sharedKey) return;
    sharedKey = key;
    const titles = new Map();
    for (const entry of entries) titles.set(entry.title, (titles.get(entry.title) ?? 0) + 1);
    const chips = entries.map(entry => {
      const name = entry.missing ? tr('页面已关闭') : (entry.title || hostOf(entry.url) || tr('未命名页面'));
      const showHost = entry.missing || (titles.get(entry.title) ?? 0) > 1;
      return h('span', { class: `chip${entry.missing ? ' missing' : ''}`, title: entry.url || '' },
        icon('page'),
        h('button', { class: 'chip-text', type: 'button', disabled: entry.missing, title: tr('预览 {0}', name),
          on: { click: () => actions.preview(entry) } }, entry.changed ? tr('已跳转 · {0}', name) : name),
        showHost && entry.url ? h('span', { class: 'chip-host' }, hostOf(entry.url)) : null,
        h('button', {
          class: 'chip-remove', type: 'button', 'aria-label': tr('移除 {0}', entry.title || tr('页面')),
          on: { click: () => actions.removePage(entry.key) },
        }, icon('close')));
    });
    bar.replaceChildren(...chips);
  }

  // --- toolbar labels ------------------------------------------------------

  function renderToolbar() {
    const agent = state.installed.find(item => item.id === (state.session?.agentId ?? state.agentId));
    setLabel(elements.agentButton, agent?.name || state.session?.agentId || tr('选择 Agent'));
    elements.agentButton.title = agent ? tr('Agent：{0}，工作目录 {1}', agent.name, state.session?.cwd || state.cwd || tr('默认')) : tr('选择 Agent 与工作目录');
    updateSelectors(state, elements.selectors);
    const pages = context.selectedPages();
    setLabel(elements.atButton, pages.length ? tr('页面 {0}', pages.length) : tr('添加页面'));
    elements.atButton.title = tr('选择要分享的网页');
    elements.selectionToggle.setAttribute('aria-pressed', String(context.state.selectionOnly));
    elements.selectionToggle.title = context.state.selectionOnly ? tr('只分享页面选中的文字') : tr('分享整页内容');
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
    const hasContent = elements.messages.childElementCount > 0 || !elements.outgoing.hidden;
    elements.empty.hidden = hasContent;
    if (hasContent) return;
    const pages = context.selectedPages();
    const page = pages[0] ?? context.activePage();
    elements.emptyTitle.textContent = state.session && !state.session.draft ? tr('继续这段对话') : (pages.length ? tr('想了解网页上的什么？') : tr('想从哪里开始？'));
    const hints = [];
    if (pages.length) hints.push(context.state.selectionOnly ? tr('发送时只读取网页中的选区。')
      : pages.length === 1 ? tr('发送时，Agent 会读取下方的 1 个网页。') : tr('发送时，Agent 会读取下方的 {0} 个网页。', pages.length));
    else if (context.state.sharing) hints.push(tr('输入 @ 添加网页，或直接和 Agent 对话。'));
    else hints.push(tr('已停止分享网页。'));
    const agent = state.agents.find(item => item.id === (state.session?.agentId ?? state.agentId));
    if (!agent && !state.agents.length && state.connection !== 'loading') hints.push(tr('请在设置中启用 Agent。'));
    elements.emptyHint.textContent = hints.join(' ');
    const prompts = agent ? actions.suggestions(pages, page) : null;
    const key = JSON.stringify(prompts);
    if (key !== suggestionsKey) elements.suggestions.replaceChildren(...(agent ? prompts.map((text, index) =>
      h('li', {}, h('button', { class: 'suggestion tone-menu-item', type: 'button', on: { click: () => actions.fill(text) } },
        icon(['read','search','tasks','sparkle'][index]), h('span', {}, text)))) :
      [h('li', {}, h('button', { class: 'button primary', type: 'button', on: { click: actions.settings } }, tr('管理 Agent')))]));
    suggestionsKey = key;
    const candidates = state.candidates ?? [];
    elements.candidates.hidden = candidates.length === 0;
    if (candidates.length) {
      elements.candidates.replaceChildren(
        h('p', { class: 'group-title' }, tr('这个页面关联了多个会话，选择要接续的一段')),
        ...candidates.map(session => rowButton({
          iconName: 'history',
          title: session.title || tr('未命名会话'),
          sub: [formatTime(session.updatedAt), session.cwd].filter(Boolean).join(' · '),
          badges: [session.running ? { text: tr('运行中'), tone: 'accent' } : null],
          onClick: () => actions.joinSession(session),
        })));
    }
  }

  // --- sheets --------------------------------------------------------------

  function renderPages(body) {
    const { sharing, pages, shared, activePageId } = context.state;
    body.append(
      h('label', { class: 'row-line' }, h('span', {}, tr('分享网页')),
        switchControl({ checked: sharing, label: tr('分享网页'), onChange: value => actions.setSharing(value) })),
      h('p', { class: 'hint' }, tr('切换标签页不会自动更换已分享的页面。')),
    );
    if (!sharing) {
      body.append(h('p', { class: 'hint' }, tr('已停止分享，发送消息时不会附带网页内容。')));
      return;
    }
    for (const page of pages) {
      const entry = shared.find(item => item.key === pageKey(page));
      body.append(rowButton({
        iconName: entry ? 'check' : 'page',
        title: page.title || tr('未命名页面'),
        sub: hostOf(page.url) || page.url || '',
        role: 'checkbox',
        selected: !!entry,
        badges: [
          page.id === activePageId ? { text: tr('当前'), tone: 'accent' } : null,
          page.task ? { text: tr('任务页'), tone: 'amber' } : null,
        ],
        onClick: () => actions.togglePage(page),
      }));
    }
    if (!pages.length) body.append(h('p', { class: 'hint' }, tr('当前窗口没有可分享的页面。')));
    const missing = context.missingCount();
    if (missing) body.append(h('p', { class: 'hint warn' }, tr('有 {0} 个已分享页面无法核对，请先移除或重新选择。', missing)));
    body.append(h('div', { class: 'actions' },
      h('button', { class: 'button small', type: 'button', on: { click: () => actions.refreshPages() } }, icon('refresh'), tr('刷新页面列表'))));
  }

  function renderAgent(body) {
    // An async agent refresh can rebuild the open sheet after the user checks this box.
    const sessionId = state.session?.sessionId;
    const carry = h('input', { type: 'checkbox', checked: !!sessionId && carrySessionId === sessionId,
      on: { change: event => { carrySessionId = event.target.checked ? sessionId : null; } } });
    if (state.session && !state.session.draft) body.append(
      h('p', { class: 'hint' }, tr('切换 Agent 或目录会新开对话，原对话保留在历史中。')),
      h('label', { class: 'check-line' }, carry, tr('携带本次对话的问答文本（可预览）')));
    if (!state.agents.length) body.append(h('p', { class: 'hint' }, tr('请在“管理 Agent”中启用本机 Agent。')));
    if (state.session && !state.agents.some(a => a.id === state.agentId)) body.append(
      h('p', { class: 'hint' }, tr('当前会话的 Agent 已停用，仍可继续本次对话。')));
    const choices = h('div', { role: 'radiogroup', 'aria-label': tr('已启用的 Agent') });
    body.append(choices);
    for (const agent of state.agents) {
      const selected = agent.id === state.agentId;
      choices.append(rowButton({
        iconName: 'agent',
        title: agent.name || agent.id,
        sub: agent.description || '',
        role: 'radio',
        selected,
        badges: [agent.id === state.defaultAgent ? { text: tr('默认') } : null, selected ? { text: tr('当前'), tone: 'accent' } : null],
        onClick: () => selected ? close() : actions.switchAgent(agent.id, agent.cwd, carry.checked),
      }));
    }
    const agent = state.agents.find(a => a.id === state.agentId);
    const base = agent?.cwd || state.defaultCwd;
    const cwd = state.cwd || base;
    async function choose() {
      if (choosingDirectory || !agent) return;
      const request = ++directoryRequest;
      choosingDirectory = true;
      render();
      try {
        const folder = await actions.selectDirectory(cwd);
        if (request !== directoryRequest || !folder || state.agentId !== agent.id) return;
        await actions.switchAgent(agent.id, folder, carrySessionId === sessionId && !!sessionId);
      } catch (error) {
        if (request === directoryRequest) MoriTone.toneToast(error.message, { variant: 'destructive', dismissLabel: tr('关闭') });
      } finally {
        if (request === directoryRequest) {
          choosingDirectory = false;
          render();
          sheet.querySelector('#chooseDirectory')?.focus({ preventScroll: true });
        }
      }
    }
    body.append(
      h('div', { class: 'field directory' }, h('span', {}, tr('工作目录')),
        h('button', { class: 'directory-button', type: 'button', id: 'chooseDirectory', 'aria-label': tr('选择工作目录'), title: cwd,
          disabled: !agent || choosingDirectory, on: { click: choose } }, icon('folder'),
          h('span', { class: 'path' }, cwd || tr('默认工作目录')), h('span', {}, choosingDirectory ? tr('选择中…') : tr('选择文件夹')))),
      h('div', { class: 'actions' },
        agent && cwd !== base ? h('button', { class: 'button small', type: 'button', disabled: choosingDirectory,
          on: { click: () => actions.switchAgent(agent.id, base, carry.checked) } }, tr('恢复默认目录')) : null,
        h('button', { class: 'button small', type: 'button', on: { click: actions.settings } }, icon('sliders'), tr('管理 Agent'))));
  }

  function renderHistory(body, existing) {
    const search = existing || h('input', { type: 'search', value: query, placeholder: tr('搜索会话、网页、Agent 或工作目录'), 'aria-label': tr('搜索会话') });
    const results = h('div', { class: 'pick-list' });
    const small = (label, click) => h('button', { type: 'button', class: 'button small', on: { click } }, label);
    body.append(existing ? h('span', { 'data-search-slot': '' }) : search, h('div', { class: 'actions' },
      small(archive ? tr('返回全部') : tr('已归档'), () => { archive = !archive; render(); }),
      small(tr('刷新'), () => actions.refreshSessions()),
      state.discovering ? h('span', { class: 'hint', role: 'status' }, tr('正在读取…')) : null), results);
    const draw = () => {
      query = search.value;
      const text = query.trim().toLowerCase();
      const sessions = state.allSessions.filter(s => !!s.archived === archive &&
        [s.title, s.cwd, s.agentId, ...(state.workspaces.get(s.sessionId)?.pages || []).map(p => `${p.title} ${p.url}`)].join(' ').toLowerCase().includes(text))
        .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
      results.replaceChildren();
      if (!sessions.length && !state.discovering) results.append(h('p', { class: 'hint' }, text ? tr('没有匹配的会话。') : tr('这里还没有会话。')));
      let previous;
      for (const session of sessions) {
        const space = state.workspaces.get(session.sessionId);
        const pages = space?.pages || [];
        const date = new Date(session.updatedAt).toDateString();
        const group = session.pinned ? tr('置顶') : date === new Date().toDateString() ? tr('今天') : tr('更早');
        if (group !== previous) results.append(h('strong', { class: 'hint' }, group));
        previous = group;
        const isCurrent = state.session?.sessionId === session.sessionId;
        const edit = patch => actions.organize(session, patch);
        const menu = h('div', { class: 'actions history-actions', hidden: true },
          small(tr('改名'), () => {
            const field = h('input', { type: 'text', maxlength: 120, value: session.title || '', 'aria-label': tr('会话标题') });
            const save = () => { field.blur(); edit({ alias: field.value }); };
            field.onkeydown = e => { if (e.key === 'Enter' && !MoriTone.isImeComposingEvent(e)) save(); };
            menu.replaceChildren(field, small(tr('保存'), save)); field.select();
          }), small(session.pinned ? tr('取消置顶') : tr('置顶'), () => edit({ pinned: !session.pinned })),
          small(session.archived ? tr('恢复') : tr('归档'), () => edit({ archived: !session.archived })),
          pages.length ? small(tr('在新窗口打开网页'), () => actions.openWindow(session)) : null,
          !session.running ? small(tr('从本地删除'), () => {
            menu.replaceChildren(h('p', { class: 'hint' }, tr('删除本地记录与关联，保留 Agent 原始会话和已打开的网页。')),
              small(tr('取消'), draw), small(tr('确认删除'), () => actions.removeSession(session)));
          }) : null);
        for (const page of pages) menu.append(h('span', { class: 'hint', title: page.url }, page.title));
        const more = h('button', { type: 'button', class: 'icon-button', 'aria-label': tr('管理 {0}', session.title || tr('会话')),
          'aria-expanded': 'false', on: { click: () => { menu.hidden = !menu.hidden; more.setAttribute('aria-expanded', String(!menu.hidden)); } } }, '•••');
        results.append(h('div', { class: 'pick-row' }, rowButton({
          iconName: session.pinned ? 'keep' : 'history', title: session.title || tr('未命名会话'),
          sub: [session.agentId, pages.length && tr('{0} 个网页', pages.length), formatTime(session.updatedAt), session.cwd].filter(Boolean).join(' · '),
          selected: isCurrent, badges: [session.waiting ? { text: tr('待确认'), tone: 'accent' } : session.running ? { text: tr('运行中'), tone: 'accent' } : null],
          onClick: () => isCurrent ? close() : actions.joinSession(session),
        }), more), menu);
      }
    };
    search.oninput = draw;
    draw();
    if (state.cursor && !state.discovering) body.append(small(tr('加载更多'), () => actions.refreshSessions(state.cursor)));
  }

  function renderTasks(body) {
    const groups = actions.taskGroups();
    if (!groups.length) {
      body.append(h('p', { class: 'hint' }, tr('当前窗口没有正在进行的浏览器任务。')));
      return;
    }
    for (const group of groups) {
      const link = actions.taskLink(group);
      const paused = group.pages.some(page => page.task?.paused);
      const head = h('div', { class: 'task-head' },
        h('span', { class: 'row-main' },
          h('span', { class: 'row-title' }, tr('任务 {0}', shortId(group.taskId) || tr('未标识'))),
          h('span', { class: 'row-sub' }, link.label)),
        link.kind === 'session' ? h('button', { class: 'button small', type: 'button', on: { click: () => actions.joinSession(link.session) } }, tr('接续')) : null,
        link.kind === 'none' ? h('button', { class: 'button small', type: 'button', on: { click: () => open('history') } }, tr('从历史选择')) : null);
      const rows = group.pages.map(page => {
        const task = page.task ?? {};
        const kept = !!task.keep;
        return h('div', { class: 'task-row' },
          h('span', { class: 'row-main' },
            h('span', { class: 'row-title' }, page.title || tr('未命名页面')),
            h('span', { class: 'row-sub' }, hostOf(page.url) || page.url || '')),
          paused ? h('span', { class: 'badge amber' }, tr('已接管')) : null,
          kept ? h('span', { class: 'badge green' }, tr('保留')) : null,
          h('div', { class: 'actions' },
            h('button', {
              class: 'button small', type: 'button', disabled: kept,
              on: { click: () => actions.taskAction({ taskId: group.taskId, sessionId: group.sessionId, action: 'task_keep', pageId: page.id }) },
            }, icon('keep'), kept ? tr('已保留') : tr('保留'))));
      });
      body.append(h('section', { class: 'task' }, head, ...rows,
        h('div', { class: 'actions' },
          h('button', { class: 'button small', type: 'button',
            on: { click: () => actions.taskAction({ taskId: group.taskId, sessionId: group.sessionId, action: 'task_pause', paused: !paused }) },
          }, icon(paused ? 'play' : 'hand'), paused ? tr('交还任务') : tr('接管任务')),
          h('button', {
            class: 'button small danger', type: 'button',
            on: { click: () => actions.taskAction({ taskId: group.taskId, sessionId: group.sessionId, action: 'task_cleanup' }) },
          }, icon('trash'), tr('清理临时页')))));
    }
  }

  function refreshLanguage() {
    sharedKey = null;
    suggestionsKey = null;
    lastInputs = null;
  }
  return { open, close, toggle, render, refreshLanguage, current: () => current };
}
