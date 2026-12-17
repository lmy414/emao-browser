import { tr } from './i18n.js';
// Transcript model: turns ACP session updates into a compact, de-duplicated message list.
// Tool calls become grouped steps, and an Mori call hidden inside an execute tool is
// read as its own action, target, result, duration and files.
import { h, icon, renderMarkdown } from './sidebar-dom.js';
import {
  clamp, blockText, isAttachment, isAssistantOnly, stableKey, safeJson, firstLine,
  formatDuration, pickDuration, pickSpan, describeParams, parseCall, actionLabel, actionIcon,
  readResult, pickTarget, summarizeResult, collectFiles, fileFromLink,
} from './sidebar-transcript-tools.js';

const STATUS_TEXT = { pending: '等待中', in_progress: '执行中', completed: '已完成', failed: '失败' };
const TERMINAL = new Set(['completed', 'failed']);
const TOOL_ICON = {
  read: 'read', edit: 'edit', delete: 'trash', move: 'move', search: 'search',
  execute: 'terminal', think: 'sparkle', fetch: 'link', switch_mode: 'mode', other: 'other',
};
const PLAN_MARK = { completed: '✓', in_progress: '•', pending: '○' };
const ATTACHMENT_TYPES = {
  page: '网页', webpage: '网页', web: '网页', url: '网页', link: '网页', image: '图片',
  photo: '图片', screenshot: '截图', file: '文件', resource: '文件', resource_link: '链接',
  audio: '音频', text: '文本', selection: '选区', context: '上下文', pdf: 'PDF',
};
const EXTRA_ICONS = { copy: 'M9 8h11v13H9zM4 16V3h11' };
const SVG_NS = 'http://www.w3.org/2000/svg';
const OUTPUT_PAGE = 20000;
const INLINE_OUTPUT = 360;
const requestFrame = globalThis.requestAnimationFrame ?? (callback => setTimeout(callback, 16));

export function createTranscript({ list, scroller, empty, latest, outgoing, onPermission, onMeta, onEdit, onRetry, getToolDisplay }) {
  const items = [];
  const byTool = new Map();
  const byMessage = new Map();
  const permissions = new Map();
  const awaiting = new Map(); // toolCallId -> permission requestId
  const groups = new Set();
  const dirty = new Set();
  let replayBank = new Map();
  let openItem = null;
  let pendingUser = null;
  let currentGroup = null;
  let frame = 0;
  let stick = true;
  let replaying = false;

  scroller.addEventListener('scroll', () => {
    stick = isNearBottom();
    if (latest) latest.hidden = stick;
  });
  latest?.addEventListener('click', () => {
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
  if (latest) {
    const observer = new ResizeObserver(() => {
      if (stick) keepBottom();
      else if (isNearBottom()) stick = true;
      latest.hidden = stick;
    });
    observer.observe(list);
    observer.observe(scroller);
    if (outgoing) observer.observe(outgoing);
  }

  function isNearBottom() {
    return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 64;
  }

  function keepBottom() {
    if (stick && !replaying) scroller.scrollTop = scroller.scrollHeight;
  }

  function syncEmpty() {
    empty.hidden = list.childElementCount > 0 || !!outgoing?.childElementCount;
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
    if (openItem) {
      openItem.sealed = true;
      if (openItem.kind === 'agent') openItem.node.classList.remove('is-streaming');
    }
    openItem = null;
  }

  // Consecutive tool calls and the thoughts between them share one collapsible group, so a
  // finished run reads as a single summary line instead of a wall of steps.
  function createItem(item) {
    const grouped = item.kind === 'tool' || (item.kind === 'thought' && currentGroup);
    if (grouped) {
      const group = currentGroup ?? (currentGroup = createGroup());
      item.group = group;
      group.steps.push(item);
      item.stepNode = h('li', { class: `tx-step tx-step-${item.kind}` });
      group.listNode.append(item.stepNode);
      item.node = group.node;
      item.host = item.stepNode;
    } else {
      currentGroup = null;
      item.node = h('div', { class: `tx-item tx-${item.kind}` });
      item.host = item.node;
      list.append(item.node);
    }
    items.push(item);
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

  // --- small builders -----------------------------------------------------

  function thinIcon(name, className) {
    const path = EXTRA_ICONS[name];
    if (!path) return icon(name, className);
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    if (className) svg.setAttribute('class', className);
    const shape = document.createElementNS(SVG_NS, 'path');
    shape.setAttribute('d', path);
    svg.append(shape);
    return svg;
  }

  function actionButton(iconName, label, onClick, className = '') {
    const labelNode = h('span', { class: 'tx-action-label' }, label);
    const button = h('button', {
      type: 'button', class: `tx-action${className ? ` ${className}` : ''}`, title: label, 'aria-label': label,
    }, thinIcon(iconName), labelNode);
    button.labelNode = labelNode;
    button.labelText = label;
    button.addEventListener('click', () => onClick(button));
    return button;
  }

  function feedback(button, label) {
    if (!button?.labelNode) return;
    button.labelNode.textContent = label;
    button.classList.add('is-done');
    clearTimeout(button.feedbackTimer);
    button.feedbackTimer = setTimeout(() => {
      button.labelNode.textContent = button.labelText;
      button.classList.remove('is-done');
    }, 1200);
  }

  function legacyCopy(text) {
    const area = h('textarea', { class: 'tx-copy-buffer', readonly: true, 'aria-hidden': 'true' });
    area.value = text;
    list.append(area);
    area.select();
    let done = false;
    try { done = document.execCommand('copy'); } catch { done = false; }
    area.remove();
    return done;
  }

  // Copies the source text, not the rendered nodes, so Markdown stays intact.
  async function copyText(text, button) {
    const value = String(text ?? '');
    let done = false;
    try {
      if (globalThis.navigator?.clipboard?.writeText) {
        await globalThis.navigator.clipboard.writeText(value);
        done = true;
      }
    } catch { done = false; }
    if (!done) done = legacyCopy(value);
    feedback(button, done ? tr('已复制') : tr('复制失败'));
  }

  function lineNode(iconName, text) {
    return h('div', { class: 'tx-line' }, icon(iconName), h('span', {}, text));
  }

  function imageNode(media) {
    if (/^https?:/i.test(media.src)) {
      return h('a', { href: media.src, target: '_blank', rel: 'noopener noreferrer' }, tr('查看远程图片'));
    }
    return h('img', { class: 'tx-image', src: media.src, alt: media.alt ?? tr('图片'), loading: 'lazy' });
  }

  function readMedia(block) {
    if (!block || typeof block !== 'object' || block.type !== 'image') return null;
    const key = stableKey(block);
    const data = typeof block.data === 'string' ? block.data : '';
    const mime = typeof block.mimeType === 'string' ? block.mimeType.toLowerCase() : '';
    if (data && data.length < 6_000_000 && /^image\/(png|jpeg|webp|gif)$/.test(mime) && /^[A-Za-z0-9+/=\s]+$/.test(data)) {
      return { src: `data:${mime};base64,${data.replace(/\s+/g, '')}`, key };
    }
    const uri = typeof block.uri === 'string' ? block.uri : '';
    return /^https?:\/\//i.test(uri) ? { src: uri, key } : null;
  }

  function fileNode(file) {
    const label = file.name || file.path;
    const link = file.href
      ? h('a', { href: file.href, target: '_blank', rel: 'noopener noreferrer', title: file.path }, label)
      : h('span', { class: 'tx-file-name', title: file.path }, label);
    const local = file.path && !/^https?:\/\//i.test(file.path);
    return h('div', { class: 'tx-file' }, icon(file.image ? 'image' : 'page'), link,
      local ? actionButton('copy', tr('复制路径'), button => copyText(file.path, button), 'tx-action-icon') : null);
  }

  function diffNode(entry) {
    const oldLines = String(entry.oldText ?? '').split('\n').length;
    const newLines = String(entry.newText ?? '').split('\n').length;
    return h('div', { class: 'tx-diff' },
      lineNode('edit', tr('{0}（原 {1} 行 → 新 {2} 行）', entry.path ?? '', oldLines, newLines)),
      h('pre', { class: 'tx-code' }, h('code', {}, clamp(entry.newText ?? '', 1200))));
  }

  // A long value stays one line until it is opened, and keeps its open state across patches.
  function moreNode(label, preview, text, ui, key) {
    const full = String(text ?? '');
    const code = h('code', {}, full.slice(0, OUTPUT_PAGE));
    const details = h('details', { class: 'tx-more', open: ui[key] ? true : undefined },
      h('summary', { class: 'tx-more-head' }, icon('down', 'tx-chevron'),
        h('span', { class: 'tx-more-label' }, label),
        h('span', { class: 'tx-more-preview' }, preview),
        h('span', { class: 'tx-more-count' }, tr('{0} 字', full.length))),
      h('pre', { class: 'tx-code' }, code));
    if (full.length > OUTPUT_PAGE) {
      let shown = OUTPUT_PAGE;
      const more = actionButton('down', tr('继续查看'), () => {
        code.append(full.slice(shown, shown + OUTPUT_PAGE));
        shown += OUTPUT_PAGE;
        if (shown >= full.length) more.remove();
      });
      details.append(more, actionButton('copy', tr('复制完整内容'), button => copyText(full, button)));
    }
    details.addEventListener('toggle', () => { ui[key] = details.open; });
    return details;
  }

  function outputNode(text, ui) {
    const full = String(text ?? '');
    if (full.length <= INLINE_OUTPUT) return h('pre', { class: 'tx-code' }, h('code', {}, full));
    return moreNode(tr('输出'), clamp(firstLine(full), 80), full, ui, 'output');
  }

  function typeLabel(type) {
    return tr(ATTACHMENT_TYPES[type.toLowerCase()]) ?? type;
  }

  // Attachments are summarised, never inlined: the user only needs to know what was sent.
  function attachmentSummary(item) {
    const listed = item.attachments ?? [];
    if (listed.length) {
      const parts = listed.slice(0, 3).map(entry => (entry.type ? `${entry.name}（${typeLabel(entry.type)}）` : entry.name));
      if (listed.length > 3) parts.push(tr('等 {0} 项', listed.length));
      return tr('附带 {0} 项：{1}', listed.length, parts.join(tr('、')));
    }
    const counted = item.attachmentBlocks ?? 0;
    if (!counted) return '';
    return item.kind === 'user' ? tr('附带 {0} 项网页内容', counted) : tr('包含 {0} 项附件', counted);
  }

  function readAttachments(block) {
    const source = block?._meta?.attachments;
    if (!Array.isArray(source)) return null;
    const found = [];
    for (const entry of source) {
      if (!entry || typeof entry !== 'object') continue;
      const name = typeof entry.name === 'string' ? entry.name.trim() : '';
      const type = typeof entry.type === 'string' ? entry.type.trim() : '';
      const url = typeof entry.url === 'string' ? entry.url.trim() : '';
      if (!name && !type && !url) continue;
      found.push({ name: name || tr('附件'), type, url });
    }
    return found.length ? found : null;
  }

  function mergeAttachments(current, incoming) {
    const merged = [...(current ?? [])];
    const seen = new Set(merged.map(entry => `${entry.name}|${entry.type}|${entry.url}`));
    for (const entry of incoming) {
      const key = `${entry.name}|${entry.type}|${entry.url}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(entry);
    }
    return merged;
  }

  function questionFor(item) {
    const index = items.indexOf(item);
    for (let cursor = index - 1; cursor >= 0; cursor--) {
      const other = items[cursor];
      if (other.kind === 'user' && other.text.trim()) return other.text;
    }
    return '';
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
      item.textNode = h('div', { class: 'tx-user-text' });
      item.attachNode = h('div', { class: 'tx-attach', hidden: true });
      item.bubble = h('div', { class: 'tx-bubble' }, item.textNode, item.attachNode);
      item.actionsNode = h('div', { class: 'tx-actions' });
      item.node.append(item.bubble, item.actionsNode);
    }
    item.node.classList.toggle('is-pending', !!item.pending);
    item.textNode.textContent = item.text;
    const summary = attachmentSummary(item);
    item.attachNode.hidden = !summary;
    item.attachNode.textContent = summary;
    const nodes = [];
    if (item.text) nodes.push(actionButton('copy', tr('复制'), button => copyText(item.text, button)));
    if (typeof onEdit === 'function' && item.text && !item.pending) {
      nodes.push(actionButton('edit', tr('编辑'), () => { onEdit(item.text); }));
    }
    item.actionsNode.replaceChildren(...nodes);
  }

  function patchAgent(item) {
    if (!item.body) {
      item.body = h('div', { class: 'md' });
      item.mediaNode = h('div', { class: 'tx-media', hidden: true });
      item.attachNode = h('div', { class: 'tx-attach', hidden: true });
      item.actionsNode = h('div', { class: 'tx-actions' });
      item.node.append(item.body, item.mediaNode, item.attachNode, item.actionsNode);
    }
    renderMarkdown(item.body, item.text);
    item.node.classList.toggle('is-streaming', openItem === item);
    const media = item.media ?? [];
    item.mediaNode.hidden = !media.length && !item.files?.length;
    if (item.mediaNode.childElementCount !== media.length + (item.files?.length ?? 0)) {
      item.mediaNode.replaceChildren(...media.map(imageNode), ...(item.files ?? []).map(fileNode));
    }
    const summary = attachmentSummary(item);
    item.attachNode.hidden = !summary;
    item.attachNode.textContent = summary;
    if (!item.text || item.actionsNode.childElementCount) return;
    const nodes = [actionButton('copy', tr('复制'), button => copyText(item.text, button))];
    if (typeof onRetry === 'function') {
      const question = questionFor(item);
      if (question) nodes.push(actionButton('refresh', tr('重新生成'), () => { onRetry(question); }));
    }
    item.actionsNode.replaceChildren(...nodes);
  }

  function patchThought(item) {
    if (!item.details) {
      item.label = h('span', { class: 'tx-thought-label' });
      item.body = h('div', { class: 'md' });
      item.details = h('details', { class: 'tx-thought-box' },
        h('summary', { class: 'tx-thought-head' }, icon('sparkle'), item.label, icon('down', 'tx-chevron')),
        item.body);
      item.host.append(item.details);
    }
    const lastLine = item.text.trim().split('\n').pop() ?? '';
    item.label.textContent = lastLine ? tr('思考：{0}', clamp(lastLine, 40)) : tr('思考中');
    renderMarkdown(item.body, item.text);
  }

  function createGroup() {
    const group = { steps: [], manual: null, applied: false };
    group.dotNode = h('span', { class: 'tx-dot', 'aria-hidden': 'true' });
    group.titleNode = h('span', { class: 'tx-steps-title' });
    group.metaNode = h('span', { class: 'tx-steps-meta' });
    group.listNode = h('ol', { class: 'tx-step-list' });
    group.details = h('details', { class: 'tx-steps-box' },
      h('summary', { class: 'tx-steps-head' }, group.dotNode, group.titleNode, group.metaNode, icon('down', 'tx-chevron')),
      h('div', { class: 'tx-steps-body' }, group.listNode));
    group.node = h('div', { class: 'tx-item tx-steps' }, group.details);
    group.details.addEventListener('toggle', () => {
      if (group.details.open === group.applied) return; // the transcript set it, not the reader
      group.manual = group.details.open;
      group.applied = group.details.open;
    });
    groups.add(group);
    list.append(group.node);
    return group;
  }

  function toolDisplay() {
    let value = null;
    try { value = typeof getToolDisplay === 'function' ? getToolDisplay() : null; } catch { value = null; }
    return value === 'expanded' || value === 'collapsed' ? value : 'auto';
  }

  function groupState(tools) {
    let running = false;
    let failed = false;
    let waiting = false;
    for (const step of tools) {
      if (step.awaiting) waiting = true;
      if (step.status === 'failed') failed = true;
      if (step.status === 'in_progress' || step.status === 'pending') running = true;
    }
    if (waiting) return 'waiting';
    if (failed) return 'failed';
    return running ? 'running' : 'done';
  }

  // A failure or a pending approval always stays open: the reader must see what went wrong
  // and what still needs an answer, whatever the display setting says.
  function desiredOpen(group, state) {
    if (state === 'failed' || state === 'waiting') return true;
    if (group.manual !== null) return group.manual;
    const mode = toolDisplay();
    if (mode === 'expanded') return true;
    if (mode === 'collapsed') return false;
    return state === 'running';
  }

  function stepText(step) {
    const view = step.view;
    if (!view) return clamp(step.title || step.name || tr('工具调用'), 48);
    return clamp(view.target ? `${view.label} ${view.target}` : view.label, 48);
  }

  function brief(tools) {
    const counts = new Map();
    for (const step of tools) {
      const label = step.view?.label || tr('工具调用');
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([label, count]) => tr('{0} {1} 次', label, count))
      .join(' · ');
  }

  function groupTitle(state, tools) {
    if (!tools.length) return tr('思考');
    if (state === 'waiting') return tr('等待确认 · {0}', stepText(tools.find(step => step.awaiting)));
    if (state === 'failed') return tr('{0} 步中有失败 · {1}', tools.length, stepText(tools.find(step => step.status === 'failed')));
    if (state === 'running') {
      const current = tools.find(step => step.status === 'in_progress' || step.status === 'pending');
      return tr('执行中 · 第 {0} 步 · {1}', tools.indexOf(current) + 1, stepText(current));
    }
    if (tools.length === 1) return tr('已完成 · {0}', stepText(tools[0]));
    return tr('已完成 {0} 步 · {1}', tools.length, brief(tools));
  }

  function patchGroup(group) {
    const tools = group.steps.filter(step => step.kind === 'tool');
    const state = groupState(tools);
    group.node.dataset.state = state;
    group.titleNode.textContent = groupTitle(state, tools);
    group.titleNode.title = group.titleNode.textContent;
    const total = tools.reduce((sum, step) => sum + (step.view?.duration ?? 0), 0);
    group.metaNode.textContent = total > 0 ? formatDuration(total) : '';
    const open = desiredOpen(group, state);
    if (group.details.open !== open) group.details.open = open;
    group.applied = open;
  }

  function durationOf(item) {
    if (item.providedDuration !== null) return item.providedDuration;
    if (item.startedAt === null || item.endedAt === null || item.endedAt === undefined) return null;
    const elapsed = item.endedAt - item.startedAt;
    return elapsed >= 50 ? elapsed : null; // a replay or an instant call has no real duration
  }

  function toolView(item) {
    const call = parseCall(item.rawInput, { name: item.name, title: item.title });
    const result = readResult(item.rawOutput);
    const failed = item.status === 'failed';
    const action = call?.action ?? null;
    const label = call
      ? `${actionLabel(action)}${call.more ? tr(' 等 {0} 个动作', call.more + 1) : ''}`
      : clamp(item.title || item.name || tr('工具调用'), 60);
    return {
      call,
      result,
      label,
      iconName: call ? actionIcon(action) : (TOOL_ICON[item.toolKind] ?? 'other'),
      target: call ? pickTarget(call, result.data) : '',
      summary: summarizeResult({ action, data: result.data, text: result.text, failed }),
      paramsText: call ? safeJson(call.params) : (item.rawInput === undefined || item.rawInput === null ? '' : safeJson(item.rawInput)),
      paramsPreview: call ? describeParams(call.params) : '',
      duration: durationOf(item),
    };
  }

  function createStep(item) {
    item.iconNode = h('span', { class: 'tx-step-icon' });
    item.labelNode = h('span', { class: 'tx-step-label' });
    item.targetNode = h('span', { class: 'tx-step-target' });
    item.statusNode = h('span', { class: 'tx-step-status' });
    item.timeNode = h('span', { class: 'tx-step-time' });
    item.bodyNode = h('div', { class: 'tx-step-body' });
    item.details = h('details', { class: 'tx-step-box' },
      h('summary', { class: 'tx-step-head' }, item.iconNode, item.labelNode, item.targetNode,
        item.statusNode, item.timeNode, icon('down', 'tx-chevron')),
      item.bodyNode);
    item.details.addEventListener('toggle', () => { item.ui.step = item.details.open; });
    item.stepNode.append(item.details);
  }

  function renderStepBody(item, view) {
    const nodes = [];
    if (view.summary.text) nodes.push(h('div', { class: `tx-result is-${view.summary.tone}` }, view.summary.text));
    const files = collectFiles(view.result.data);
    const texts = [];
    for (const entry of item.content ?? []) {
      if (!entry || typeof entry !== 'object') continue;
      if (entry.type === 'diff') { nodes.push(diffNode(entry)); continue; }
      if (entry.type === 'terminal') { nodes.push(lineNode('terminal', tr('终端输出 {0}', entry.terminalId ?? ''))); continue; }
      if (entry.type === 'session') { nodes.push(lineNode('link', tr('关联会话 {0}', entry.sessionId ?? ''))); continue; }
      if (entry.type !== 'content') continue;
      const block = entry.content;
      if (block?.type === 'image') {
        const media = readMedia(block);
        nodes.push(media ? imageNode(media) : lineNode('image', tr('图片输出')));
        continue;
      }
      if (block?.type === 'resource_link') {
        const file = fileFromLink(block);
        if (file) files.push(file);
        continue;
      }
      const text = blockText(block);
      if (text) texts.push(text);
    }
    if (files.length) nodes.push(h('div', { class: 'tx-files' }, ...files.map(fileNode)));
    const content = texts.join('\n\n');
    const raw = view.result.data ? safeJson(view.result.data) : view.result.text;
    const output = content && raw && !content.includes(raw) ? (raw.includes(content) ? raw : `${content}\n\n${raw}`) : (content || raw);
    if (output && output !== view.summary.text) nodes.push(outputNode(output, item.ui));
    if (view.paramsText) nodes.push(moreNode(tr('参数'), view.paramsPreview, view.paramsText, item.ui, 'params'));
    if (view.call?.fromSource) nodes.push(moreNode(tr('原始调用'), item.title, safeJson(item.rawInput), item.ui, 'input'));
    if (item.rawOutput != null && typeof item.rawOutput !== 'string' && item.rawOutput !== view.result.data) {
      nodes.push(moreNode(tr('原始结果'), '', safeJson(item.rawOutput), item.ui, 'raw'));
    }
    for (const location of item.locations ?? []) {
      nodes.push(lineNode('page', `${location.path ?? ''}${location.line ? `:${location.line}` : ''}`));
    }
    if (!nodes.length) nodes.push(h('div', { class: 'tx-empty' }, tr('暂无输出')));
    item.bodyNode.replaceChildren(...nodes);
  }

  function patchTool(item) {
    if (!item.details) createStep(item);
    const view = item.view = toolView(item);
    item.stepNode.dataset.status = item.status;
    item.stepNode.classList.toggle('is-awaiting', !!item.awaiting);
    item.iconNode.replaceChildren(icon(view.iconName));
    item.labelNode.textContent = view.label;
    item.targetNode.textContent = view.target;
    item.labelNode.title = [view.label, view.target].filter(Boolean).join(' · ');
    item.statusNode.textContent = item.awaiting ? tr('等待确认') : (tr(STATUS_TEXT[item.status] ?? ''));
    item.timeNode.textContent = view.duration === null ? '' : formatDuration(view.duration);
    renderStepBody(item, view);
    patchGroup(item.group);
  }

  function patchPlan(item) {
    if (!item.body) item.node.append((item.body = h('div', { class: 'tx-plan' })));
    const entries = h('ul', { class: 'tx-plan-list' });
    for (const entry of item.entries ?? []) {
      entries.append(h('li', { dataset: { status: entry.status ?? 'pending' } },
        h('span', { class: 'tx-plan-mark', 'aria-hidden': 'true' }, PLAN_MARK[entry.status] ?? '○'),
        h('span', {}, entry.content ?? '')));
    }
    item.body.replaceChildren(h('div', { class: 'tx-plan-title' }, icon('tasks'), tr('执行计划')), entries);
  }

  function patchNotice(item) {
    item.node.dataset.severity = item.severity;
    const text = h('div', { class: 'tx-notice-text' }, h('strong', {}, item.title));
    if (item.description) text.append(h('p', {}, item.description));
    item.node.replaceChildren(icon(item.severity === 'info' ? 'info' : 'alert'), text);
  }

  function patchNote(item) {
    item.node.textContent = item.text;
    item.node.classList.toggle('is-error', item.tone === 'error');
  }

  // --- update handling -----------------------------------------------------

  function render(update) {
    switch (update.sessionUpdate) {
      case 'user_message_chunk': return userChunk(update);
      case 'agent_message_chunk': return messageChunk('agent', update);
      case 'agent_thought_chunk': return messageChunk('thought', update);
      case 'tool_call': return toolUpdate(update, true);
      case 'tool_call_update': return toolUpdate(update, false);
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
    const block = update.content;
    const media = kind === 'agent' ? readMedia(block) : null;
    const file = kind === 'agent' && block?.type === 'resource_link' ? fileFromLink(block) : null;
    const counted = kind === 'agent' && !media && !file && isAttachment(block) ? 1 : 0;
    const text = media || file || counted ? '' : blockText(block);
    if (!text && !media && !file && !counted) return;
    const id = update.messageId ?? null;
    let item = id ? byMessage.get(`${kind}:${id}`) : null;
    if (!item && !id && openItem?.kind === kind) item = openItem;
    if (!item) {
      item = { kind, text: '', messageId: id, sealed: false, media: [], attachmentBlocks: 0 };
      createItem(item);
      if (id) byMessage.set(`${kind}:${id}`, item);
    } else if (item.sealed && text && (item.text === text || item.text.startsWith(text))) {
      return; // A replay re-sent a message that is already rendered in full.
    }
    if (text) item.text += text;
    if (media && !item.media.some(entry => entry.key === media.key)) item.media.push(media);
    if (file && !item.files?.some(f => f.path === file.path)) (item.files ??= []).push(file);
    item.attachmentBlocks = (item.attachmentBlocks ?? 0) + counted;
    openItem = item;
    schedule(item);
  }

  function userChunk(update) {
    const block = update.content;
    const hidden = isAssistantOnly(block);
    const text = hidden ? '' : blockText(block);
    const listed = hidden ? null : readAttachments(block);
    const counted = hidden || isAttachment(block) ? 1 : 0;
    if (!text && !listed && !counted) return;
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
        item = { kind: 'user', text: '', attachments: null, attachmentBlocks: 0, pending: false };
        createItem(item);
      }
    }
    if (id) byMessage.set(`user:${id}`, item);
    if (listed) item.attachments = mergeAttachments(item.attachments, listed);
    item.attachmentBlocks = (item.attachmentBlocks ?? 0) + counted;
    item.text += append;
    openItem = item;
    patch(item);
    keepBottom();
  }

  function toolUpdate(update, created) {
    if (created) closeStream(); // A new call ends the message being streamed; its updates do not.
    const id = update.toolCallId;
    if (!id) return;
    let item = byTool.get(id);
    if (!item) {
      item = {
        kind: 'tool', toolCallId: id, status: 'pending', content: [], locations: [],
        rawInput: undefined, rawOutput: undefined, meta: null, providedDuration: null,
        startedAt: replaying ? null : Date.now(), endedAt: undefined, awaiting: false,
        ui: { step: false, params: false, output: false },
      };
      byTool.set(id, item);
      createItem(item);
    }
    if (update.title != null) item.title = update.title;
    if (update.name != null) item.name = update.name;
    if (update.kind != null) item.toolKind = update.kind;
    if (update.status != null) item.status = update.status;
    if (update.content != null) item.content = update.content;
    if (update.locations != null) item.locations = update.locations;
    if (update.rawInput != null) item.rawInput = update.rawInput;
    if (update.rawOutput != null) item.rawOutput = update.rawOutput;
    if (update._meta != null) item.meta = update._meta;
    const provided = pickDuration(item.rawOutput, item.meta) ?? pickSpan(item.meta);
    if (provided !== null) item.providedDuration = provided;
    if (TERMINAL.has(item.status) && item.endedAt === undefined) item.endedAt = replaying ? null : Date.now();
    if (awaiting.has(id)) item.awaiting = true;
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
      title: update.title ?? tr('提示'),
      description: update.description ?? '',
    });
  }

  function compaction(update) {
    closeStream();
    const labels = { completed: '上下文已压缩', failed: '上下文压缩失败', cancelled: '上下文压缩已取消' };
    if (update.status === 'in_progress') return;
    createItem({ kind: 'compaction', text: tr(labels[update.status] ?? '上下文已更新'), tone: update.status === 'failed' ? 'error' : 'info' });
  }

  // --- permissions ---------------------------------------------------------

  function addPermission(request, placement = {}) {
    const id = request?.requestId;
    if (!id || permissions.has(id)) return;
    const toolCall = request.toolCall ?? {};
    const entry = {
      request, resolved: false, choice: null, busy: false,
      offset: placement.offset ?? items.length, toolCallId: toolCall.toolCallId ?? null,
    };
    permissions.set(id, entry);
    if (entry.toolCallId) {
      awaiting.set(entry.toolCallId, id);
      const item = byTool.get(entry.toolCallId);
      if (item && !item.awaiting) { item.awaiting = true; patch(item); }
    }
    const call = parseCall(toolCall.rawInput, { name: toolCall.name, title: toolCall.title });
    const target = call ? pickTarget(call, null) : '';
    const title = () => call
      ? `${actionLabel(call.action)}${target ? ` · ${target}` : ''}`
      : (toolCall.title || toolCall.name || tr('工具调用'));
    const options = h('div', { class: 'tx-permission-options' });
    entry.buttons = [];
    for (const option of request.options ?? []) {
      const button = h('button', {
        type: 'button',
        class: `tx-option ${String(option.kind ?? '').startsWith('reject') ? 'is-reject' : 'is-allow'}`,
      }, option.name ?? option.optionId);
      button.addEventListener('click', () => choose(entry, option));
      entry.buttons.push(button);
      options.append(button);
    }
    entry.optionsNode = options;
    entry.resultNode = h('div', { class: 'tx-permission-result', hidden: true });
    const nodes = [
      h('div', { class: 'tx-permission-head' }, icon('hand'), h('strong', {}, tr('需要确认')),
        h('span', { class: 'tx-permission-tool' }, title())),
      options,
      entry.resultNode,
    ];
    if (toolCall.rawInput !== undefined && toolCall.rawInput !== null) {
      nodes.splice(1, 0, moreNode(tr('查看参数'), call ? describeParams(call.params) : '', safeJson(toolCall.rawInput), {}, 'params'));
    }
    entry.node = h('div', { class: 'tx-item tx-permission', role: 'group', 'aria-label': tr('需要确认的操作') }, nodes);
    entry.refreshLanguage = () => {
      entry.node.setAttribute('aria-label', tr('需要确认的操作'));
      entry.node.querySelector('.tx-permission-head strong').textContent = tr('需要确认');
      entry.node.querySelector('.tx-permission-tool').textContent = title();
      const label = entry.node.querySelector('.tx-more-label');
      if (label) label.textContent = tr('查看参数');
      if (entry.resolved) entry.resultNode.textContent = entry.choice
        ? tr('已答复：{0}', entry.choice.name ?? entry.choice.optionId) : tr('已在其他入口处理');
    };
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
    for (const button of entry.buttons) button.disabled = true;
    Promise.resolve(onPermission(entry.request.requestId, option)).catch(error => {
      if (entry.resolved) return;
      entry.busy = false;
      entry.choice = null;
      for (const button of entry.buttons) button.disabled = false;
      note(tr('答复失败：{0}', error.message), 'error');
    });
  }

  function resolvePermission(requestId, fallback, choice) {
    const entry = permissions.get(requestId);
    if (!entry || entry.resolved) return;
    entry.resolved = true;
    const picked = choice ?? entry.choice ?? null;
    entry.choice = picked; // Keep the answer so a later replay can show the same outcome.
    entry.optionsNode.hidden = true;
    entry.resultNode.hidden = false;
    entry.resultNode.textContent = picked ? tr('已答复：{0}', picked.name ?? picked.optionId) : (fallback ?? tr('已在其他入口处理'));
    entry.node.classList.add('is-resolved');
    if (entry.toolCallId && awaiting.get(entry.toolCallId) === requestId) {
      awaiting.delete(entry.toolCallId);
      const item = byTool.get(entry.toolCallId);
      if (item?.awaiting) { item.awaiting = false; patch(item); }
    }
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

  function clear({ keepUnsent = false } = {}) {
    stick = true;
    if (latest) latest.hidden = true;
    items.length = 0;
    byTool.clear();
    byMessage.clear();
    permissions.clear();
    awaiting.clear();
    groups.clear();
    dirty.clear();
    replayBank = new Map();
    openItem = null;
    pendingUser = null;
    currentGroup = null;
    const unsent = keepUnsent ? list.querySelectorAll('.tx-user:has(.tx-failed)') : [];
    list.replaceChildren(...unsent);
    syncEmpty();
  }

  function applyHistory(updates) {
    replayBank = new Map();
    replaying = true;
    try {
      for (const entry of updates ?? []) {
        const update = entry?.update ?? entry;
        if (!update || typeof update !== 'object') continue;
        const key = stableKey(update);
        replayBank.set(key, (replayBank.get(key) ?? 0) + 1);
        render(update);
      }
    } finally {
      replaying = false;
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

  // Session creation and reconnection can replay history. Keep the local echo
  // outside that history until we actually submit the prompt to the broker.
  function prepareUser(text, previous) {
    previous?.remove();
    const row = h('div', { class: 'tx-item tx-user' },
      h('div', { class: 'tx-bubble' }, h('div', { class: 'tx-user-text' }, text)));
    outgoing.replaceChildren(row);
    outgoing.hidden = false;
    stick = true;
    syncEmpty();
    keepBottom();
    return {
      submit() {
        outgoing.replaceChildren();
        outgoing.hidden = true;
        addPendingUser(text);
      },
      fail(message, retry) {
        row.append(h('div', { class: 'tx-failed', role: 'status' }, h('span', {}, message),
          actionButton('refresh', tr('重试'), () => retry(row)), actionButton('copy', tr('复制'), b => copyText(text, b))));
        list.append(row);
        outgoing.hidden = true;
        keepBottom();
      },
    };
  }

  function addPendingUser(text) {
    const item = { kind: 'user', text, attachments: null, attachmentBlocks: 0, pending: true };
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
    currentGroup = null;
    const node = h('div', {
      class: `tx-item tx-note${tone === 'error' ? ' is-error' : ''}`,
      role: tone === 'error' ? 'alert' : 'status',
    }, text);
    list.append(node);
    syncEmpty();
    keepBottom();
  }

  function hasContent() {
    return list.childElementCount > 0;
  }

  // Only the words exchanged with the Agent: no tools, thoughts, plans or attachments.
  function contextText() {
    const parts = [];
    for (const item of items) {
      if (item.kind !== 'user' && item.kind !== 'agent') continue;
      const text = String(item.text ?? '').trim();
      if (text) parts.push(`${item.kind === 'user' ? tr('用户') : tr('助手')}${tr('：')}${text}`);
    }
    return parts.join('\n\n');
  }

  // Re-reads the tool display setting and drops the reader's manual toggles.
  function refreshTools() {
    for (const group of groups) {
      group.manual = null;
      patchGroup(group);
    }
  }

  return {
    clear, applyHistory, applyBuffered, applyLive, prepareUser, confirmPending, seal, note,
    addPermission, resolvePermission, setPermissions, snapshotPermissions, restorePermissions,
    hasContent, syncEmpty, contextText, refreshTools,
    refreshLanguage() {
      for (const item of items) {
        if (item.kind === 'agent') item.actionsNode.replaceChildren();
        patch(item);
      }
      for (const entry of permissions.values()) entry.refreshLanguage();
    },
  };
}
