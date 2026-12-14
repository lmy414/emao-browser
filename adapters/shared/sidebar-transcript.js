// Transcript model: turns ACP session updates into a compact, de-duplicated message list.
import { h, icon, renderMarkdown, blockText, clampText, isAttachment, isAssistantOnly, stableKey } from './sidebar-dom.js';

const STATUS_TEXT = { pending: '等待中', in_progress: '执行中', completed: '已完成', failed: '失败' };
const TOOL_ICON = {
  read: 'read', edit: 'edit', delete: 'trash', move: 'move', search: 'search',
  execute: 'terminal', think: 'sparkle', fetch: 'link', switch_mode: 'mode', other: 'other',
};
const PLAN_MARK = { completed: '✓', in_progress: '•', pending: '○' };
const requestFrame = globalThis.requestAnimationFrame ?? (callback => setTimeout(callback, 16));

export function createTranscript({ list, scroller, empty, onPermission, onMeta }) {
  const items = [];
  const byTool = new Map();
  const byMessage = new Map();
  const permissions = new Map();
  const dirty = new Set();
  let replayBank = new Map();
  let openItem = null;
  let pendingUser = null;
  let frame = 0;
  let stick = true;

  scroller.addEventListener('scroll', () => { stick = isNearBottom(); });

  function isNearBottom() {
    return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 48;
  }

  function keepBottom() {
    if (stick) scroller.scrollTop = scroller.scrollHeight;
  }

  function syncEmpty() {
    empty.hidden = list.childElementCount > 0;
  }

  function flush() {
    frame = 0;
    const pending = [...dirty];
    dirty.clear();
    for (const item of pending) patch(item);
    keepBottom();
  }

  function schedule(item) {
    dirty.add(item);
    if (!frame) frame = requestFrame(flush);
  }

  function closeStream() {
    if (openItem) openItem.sealed = true;
    openItem = null;
  }

  function createItem(item) {
    item.node = h('div', { class: `msg ${item.kind}` });
    items.push(item);
    list.append(item.node);
    patch(item);
    syncEmpty();
    keepBottom();
    return item;
  }

  // A permission card keeps the item it followed, so a replayed transcript can put it back
  // in the same place instead of at the very end.
  function anchorNode(offset) {
    if (!Number.isInteger(offset) || offset < 1 || offset > items.length) return null;
    const node = items[offset - 1]?.node;
    return node?.isConnected ? node : null;
  }

  // --- rendering -----------------------------------------------------------

  function patch(item) {
    switch (item.kind) {
      case 'user': return patchUser(item);
      case 'agent': return patchAgent(item);
      case 'thought': return patchThought(item);
      case 'tool': return patchTool(item);
      case 'plan': return patchPlan(item);
      case 'notice': return patchNotice(item);
      case 'compaction': return patchNote(item);
      default: return undefined;
    }
  }

  function patchUser(item) {
    if (!item.bubble) {
      item.textNode = h('div', { class: 'text' });
      item.attachNode = h('div', { class: 'attach', hidden: true });
      item.bubble = h('div', { class: 'bubble' }, item.textNode, item.attachNode);
      item.node.append(item.bubble);
    }
    item.node.classList.toggle('pending', !!item.pending);
    item.textNode.textContent = item.text;
    item.attachNode.hidden = !item.attachments;
    item.attachNode.textContent = item.attachments ? `附带 ${item.attachments} 项网页内容` : '';
  }

  function patchAgent(item) {
    if (!item.body) item.node.append((item.body = h('div', { class: 'md' })));
    renderMarkdown(item.body, item.text);
    item.node.classList.toggle('streaming', openItem === item);
  }

  function patchThought(item) {
    if (!item.details) {
      item.label = h('span', { class: 'thought-label' });
      item.body = h('div', { class: 'md' });
      item.details = h('details', { class: 'thought-box' },
        h('summary', {}, icon('sparkle'), item.label, icon('down', 'chevron')), item.body);
      item.node.append(item.details);
    }
    const lastLine = item.text.trim().split('\n').pop() ?? '';
    item.label.textContent = lastLine ? `思考：${clampText(lastLine, 40)}` : '思考中';
    renderMarkdown(item.body, item.text);
  }

  function patchTool(item) {
    if (!item.details) {
      item.titleNode = h('span', { class: 'tool-title' });
      item.statusNode = h('span', { class: 'tool-status' });
      item.body = h('div', { class: 'tool-body' });
      item.details = h('details', { class: 'tool-box' },
        h('summary', {}, h('span', { class: 'dot', 'aria-hidden': 'true' }), h('span', { class: 'tool-icon' }),
          item.titleNode, item.statusNode, icon('down', 'chevron')),
        item.body);
      item.node.append(item.details);
    }
    item.node.dataset.status = item.status;
    item.details.querySelector('.tool-icon').replaceChildren(icon(TOOL_ICON[item.toolKind] ?? 'other'));
    item.titleNode.textContent = item.title || '工具调用';
    item.statusNode.textContent = STATUS_TEXT[item.status] ?? '';
    renderToolBody(item.body, item);
  }

  function renderToolBody(body, item) {
    const nodes = [];
    if (item.name) nodes.push(h('div', { class: 'tool-line' }, icon('other'), item.name));
    for (const entry of item.content ?? []) nodes.push(...toolContentNodes(entry));
    for (const location of item.locations ?? []) {
      nodes.push(h('div', { class: 'tool-line' }, icon('page'), `${location.path ?? ''}${location.line ? `:${location.line}` : ''}`));
    }
    if (!nodes.length) nodes.push(h('div', { class: 'tool-empty' }, '暂无输出'));
    body.replaceChildren(...nodes);
  }

  function toolContentNodes(entry) {
    if (!entry || typeof entry !== 'object') return [];
    if (entry.type === 'diff') {
      const oldLines = String(entry.oldText ?? '').split('\n').length;
      const newLines = String(entry.newText ?? '').split('\n').length;
      return [
        h('div', { class: 'tool-line' }, icon('edit'), `${entry.path ?? ''}（原 ${oldLines} 行 → 新 ${newLines} 行）`),
        h('pre', { class: 'code' }, h('code', {}, clampText(entry.newText ?? '', 1200))),
      ];
    }
    if (entry.type === 'terminal') return [h('div', { class: 'tool-line' }, icon('terminal'), `终端输出 ${entry.terminalId ?? ''}`)];
    if (entry.type === 'session') return [h('div', { class: 'tool-line' }, icon('link'), `关联会话 ${entry.sessionId ?? ''}`)];
    if (entry.type === 'content') {
      const block = entry.content;
      if (block?.type === 'image') return [h('div', { class: 'tool-line' }, icon('image'), '图片输出')];
      const text = blockText(block);
      return text ? [h('pre', { class: 'code' }, h('code', {}, clampText(text, 1200)))] : [];
    }
    return [];
  }

  function patchPlan(item) {
    if (!item.body) item.node.append((item.body = h('div', { class: 'plan-box' })));
    const entries = h('ul', { class: 'plan-list' });
    for (const entry of item.entries ?? []) {
      entries.append(h('li', { dataset: { status: entry.status ?? 'pending' } },
        h('span', { class: 'mark', 'aria-hidden': 'true' }, PLAN_MARK[entry.status] ?? '○'),
        h('span', {}, entry.content ?? '')));
    }
    item.body.replaceChildren(h('div', { class: 'plan-title' }, icon('tasks'), '执行计划'), entries);
  }

  function patchNotice(item) {
    item.node.dataset.severity = item.severity;
    const nodes = [icon(item.severity === 'info' ? 'info' : 'alert'), h('div', { class: 'notice-text' }, h('strong', {}, item.title))];
    if (item.description) nodes[1].append(h('p', {}, item.description));
    item.node.replaceChildren(...nodes);
  }

  function patchNote(item) {
    item.node.textContent = item.text;
    item.node.classList.toggle('error', item.tone === 'error');
  }

  // --- update handling -----------------------------------------------------

  function render(update) {
    switch (update.sessionUpdate) {
      case 'user_message_chunk': return userChunk(update);
      case 'agent_message_chunk': return messageChunk('agent', update);
      case 'agent_thought_chunk': return messageChunk('thought', update);
      case 'tool_call': return toolCall(update);
      case 'tool_call_update': return toolCallUpdate(update);
      case 'plan': case 'plan_update': return plan(update);
      case 'plan_removed': return planRemoved(update);
      case 'notice': return notice(update);
      case 'compaction_update': return compaction(update);
      case 'current_mode_update': return onMeta('mode', update.currentModeId);
      case 'config_option_update': return onMeta('config', update.configOptions ?? []);
      case 'available_commands_update': return onMeta('commands', update.availableCommands ?? []);
      case 'session_info_update': return onMeta('info', update);
      case 'usage_update': return onMeta('usage', update);
      default: return undefined;
    }
  }

  function messageChunk(kind, update) {
    const text = blockText(update.content);
    if (!text) return;
    const id = update.messageId ?? null;
    let item = id ? byMessage.get(`${kind}:${id}`) : null;
    if (!item && !id && openItem?.kind === kind) item = openItem;
    if (!item) {
      item = { kind, text: '', messageId: id, sealed: false };
      createItem(item);
      if (id) byMessage.set(`${kind}:${id}`, item);
    } else if (item.sealed && (item.text === text || item.text.startsWith(text))) {
      return; // A replay re-sent a message that is already rendered in full.
    }
    item.text += text;
    openItem = item;
    schedule(item);
  }

  function userChunk(update) {
    const block = update.content;
    const hidden = isAssistantOnly(block);
    const text = hidden ? '' : blockText(block);
    const attachments = hidden || isAttachment(block) ? 1 : 0;
    if (!text && !attachments) return;
    const id = update.messageId ?? null;
    let item = null;
    let append = text;
    const pending = pendingUser;
    if (pending && !pending.done && text) {
      const accumulated = pending.accum + text;
      if (pending.text.startsWith(accumulated)) {
        pending.accum = accumulated;
        append = '';
        if (accumulated.length >= pending.text.length) pending.done = true;
        item = pending.item;
      } else if (accumulated.startsWith(pending.text)) {
        pending.accum = accumulated;
        append = accumulated.slice(pending.text.length);
        pending.done = true;
        item = pending.item;
      } else {
        pendingUser = null; // A message from another entry point: render it on its own.
      }
      if (item) item.pending = false;
    }
    if (!item) {
      if (id) item = byMessage.get(`user:${id}`) ?? null;
      if (!item && !id && openItem?.kind === 'user') item = openItem;
      if (!item && !text && pending && !pending.done) item = pending.item;
      if (!item) {
        item = { kind: 'user', text: '', attachments: 0, pending: false };
        createItem(item);
      }
    }
    if (id) byMessage.set(`user:${id}`, item);
    item.attachments = (item.attachments ?? 0) + attachments;
    item.text += append;
    openItem = item;
    patch(item);
    keepBottom();
  }

  function toolCall(update) {
    closeStream();
    const id = update.toolCallId;
    if (!id) return;
    let item = byTool.get(id);
    if (!item) {
      item = { kind: 'tool', toolCallId: id, status: 'pending', content: [], locations: [] };
      byTool.set(id, item);
      createItem(item);
    }
    item.title = update.title ?? item.title;
    item.name = update.name ?? item.name;
    item.toolKind = update.kind ?? item.toolKind;
    item.status = update.status ?? item.status;
    if (update.content) item.content = update.content;
    if (update.locations) item.locations = update.locations;
    patch(item);
    keepBottom();
  }

  function toolCallUpdate(update) {
    const id = update.toolCallId;
    if (!id) return;
    let item = byTool.get(id);
    if (!item) {
      item = { kind: 'tool', toolCallId: id, status: 'pending', content: [], locations: [] };
      byTool.set(id, item);
      createItem(item);
    }
    if (update.title != null) item.title = update.title;
    if (update.name != null) item.name = update.name;
    if (update.kind != null) item.toolKind = update.kind;
    if (update.status != null) item.status = update.status;
    if (update.content != null) item.content = update.content;
    if (update.locations != null) item.locations = update.locations;
    patch(item);
    keepBottom();
  }

  function plan(update) {
    closeStream();
    let item = byMessage.get('plan');
    if (!item) {
      item = { kind: 'plan', entries: [] };
      byMessage.set('plan', item);
      createItem(item);
    }
    item.entries = update.entries ?? [];
    patch(item);
  }

  function planRemoved() {
    const item = byMessage.get('plan');
    if (!item) return;
    byMessage.delete('plan');
    item.node.remove();
    const index = items.indexOf(item);
    if (index >= 0) items.splice(index, 1);
    syncEmpty();
  }

  function notice(update) {
    closeStream();
    createItem({
      kind: 'notice',
      severity: update.severity ?? 'info',
      title: update.title ?? '提示',
      description: update.description ?? '',
    });
  }

  function compaction(update) {
    closeStream();
    const labels = { completed: '上下文已压缩', failed: '上下文压缩失败', cancelled: '上下文压缩已取消' };
    if (update.status === 'in_progress') return;
    createItem({ kind: 'compaction', text: labels[update.status] ?? '上下文已更新', tone: update.status === 'failed' ? 'error' : 'info' });
  }

  // --- permissions ---------------------------------------------------------

  function addPermission(request, placement = {}) {
    const id = request?.requestId;
    if (!id || permissions.has(id)) return;
    const entry = { request, resolved: false, choice: null, busy: false, offset: placement.offset ?? items.length };
    permissions.set(id, entry);
    const toolCall = request.toolCall ?? {};
    const options = h('div', { class: 'permission-options' });
    for (const option of request.options ?? []) {
      const button = h('button', {
        type: 'button',
        class: `option ${String(option.kind ?? '').startsWith('reject') ? 'reject' : 'allow'}`,
      }, option.name ?? option.optionId);
      button.addEventListener('click', () => choose(entry, option));
      options.append(button);
    }
    entry.optionsNode = options;
    entry.resultNode = h('div', { class: 'permission-result', hidden: true });
    const nodes = [
      h('div', { class: 'permission-head' }, icon('hand'), h('strong', {}, '需要确认'),
        h('span', { class: 'permission-tool' }, toolCall.title || toolCall.name || '工具调用')),
      options,
      entry.resultNode,
    ];
    if (toolCall.rawInput !== undefined && toolCall.rawInput !== null) {
      let summary = '';
      try { summary = JSON.stringify(toolCall.rawInput, null, 2); } catch { summary = String(toolCall.rawInput); }
      nodes.splice(1, 0, h('details', { class: 'permission-input' },
        h('summary', {}, '查看参数'), h('pre', { class: 'code' }, h('code', {}, clampText(summary, 1200)))));
    }
    entry.node = h('div', { class: 'msg permission', role: 'group', 'aria-label': '需要确认的操作' }, nodes);
    const anchor = anchorNode(entry.offset);
    if (anchor) anchor.after(entry.node);
    else list.append(entry.node);
    syncEmpty();
    keepBottom();
  }

  function choose(entry, option) {
    if (entry.resolved || entry.busy) return;
    entry.busy = true;
    entry.choice = option;
    for (const button of entry.optionsNode.querySelectorAll('button')) button.disabled = true;
    Promise.resolve(onPermission(entry.request.requestId, option)).catch(error => {
      entry.busy = false;
      entry.choice = null;
      for (const button of entry.optionsNode.querySelectorAll('button')) button.disabled = false;
      note(`答复失败：${error.message}`, 'error');
    });
  }

  function resolvePermission(requestId, fallback, choice) {
    const entry = permissions.get(requestId);
    if (!entry || entry.resolved) return;
    entry.resolved = true;
    const picked = entry.choice ?? choice ?? null;
    entry.choice = picked; // Keep the answer so a later replay can show the same outcome.
    entry.optionsNode.hidden = true;
    entry.resultNode.hidden = false;
    entry.resultNode.textContent = picked ? `已答复：${picked.name ?? picked.optionId}` : (fallback ?? '已在其他入口处理');
    entry.node.classList.add('resolved');
  }

  function setPermissions(list_) {
    const incoming = new Set((list_ ?? []).map(item => item?.requestId).filter(Boolean));
    for (const id of permissions.keys()) if (!incoming.has(id)) resolvePermission(id);
    for (const item of list_ ?? []) addPermission(item);
  }

  // Permission requests are not part of a replayed history, so a rebuild keeps them explicitly.
  function snapshotPermissions() {
    return [...permissions.values()].map(entry => ({
      request: entry.request, resolved: entry.resolved, choice: entry.choice, offset: entry.offset,
    }));
  }

  function restorePermissions(saved) {
    for (const item of saved ?? []) {
      addPermission(item.request, { offset: item.offset });
      if (item.resolved) resolvePermission(item.request.requestId, undefined, item.choice);
    }
  }

  // --- public API ----------------------------------------------------------

  function clear() {
    items.length = 0;
    byTool.clear();
    byMessage.clear();
    permissions.clear();
    dirty.clear();
    replayBank = new Map();
    openItem = null;
    pendingUser = null;
    list.replaceChildren();
    syncEmpty();
  }

  function applyHistory(updates) {
    replayBank = new Map();
    for (const entry of updates ?? []) {
      const update = entry?.update ?? entry;
      if (!update || typeof update !== 'object') continue;
      const key = stableKey(update);
      replayBank.set(key, (replayBank.get(key) ?? 0) + 1);
      render(update);
    }
    closeStream();
    syncEmpty();
    keepBottom();
  }

  // Events that arrived while a session was being joined: drop the ones the replay already carries.
  function applyBuffered(updates) {
    for (const update of updates ?? []) {
      if (!update || typeof update !== 'object') continue;
      const key = stableKey(update);
      const banked = replayBank.get(key) ?? 0;
      if (banked > 0) { replayBank.set(key, banked - 1); continue; }
      render(update);
    }
    keepBottom();
  }

  function applyLive(update) {
    if (!update || typeof update !== 'object') return;
    render(update);
  }

  function addPendingUser(text) {
    const item = { kind: 'user', text, attachments: 0, pending: true };
    createItem(item);
    pendingUser = { text, item, accum: '', done: false };
    return item;
  }

  function confirmPending() {
    if (!pendingUser) return;
    pendingUser.item.pending = false;
    patch(pendingUser.item);
  }

  function seal() {
    closeStream();
    confirmPending();
  }

  function note(text, tone = 'info') {
    closeStream();
    const node = h('div', { class: `msg note ${tone}`, role: tone === 'error' ? 'alert' : 'status' }, text);
    list.append(node);
    syncEmpty();
    keepBottom();
  }

  function hasContent() {
    return list.childElementCount > 0;
  }

  return {
    clear, applyHistory, applyBuffered, applyLive, addPendingUser, confirmPending, seal, note,
    addPermission, resolvePermission, setPermissions, snapshotPermissions, restorePermissions,
    hasContent, syncEmpty,
  };
}
