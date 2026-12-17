import { tr } from './i18n.js';
import { h } from './sidebar-dom.js';

// Executed in the page's isolated world. A stale selector must not turn into
// an action on a different element. Historical references only scroll/highlight.
function locate(url, ref) {
  if (location.href !== url) return false;
  let element = ref.selector ? document.querySelector(ref.selector) : null;
  if (ref.kind === 'quote') {
    const match = el => el?.innerText?.includes(ref.prefix + ref.text + ref.suffix);
    if (!match(element)) {
      const matches = [...document.querySelectorAll('p,li,h1,h2,h3,blockquote,td,pre')].filter(match);
      element = matches.length === 1 ? matches[0] : null;
    }
    if (element) {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node; (node = walker.nextNode());) {
        const start = node.data.indexOf(ref.text);
        if (start < 0) continue;
        const range = new Range(); range.setStart(node, start); range.setEnd(node, start + ref.text.length);
        getSelection().removeAllRanges(); getSelection().addRange(range); break;
      }
    }
  } else if (element && (element.localName !== ref.tag || (ref.text && !element.innerText?.includes(ref.text)))) element = null;
  if (!element) return false;
  element.scrollIntoView({ block: 'center' });
  element.animate([{ outline: '3px solid #456aff' }, { outline: '3px solid transparent' }], 2000);
  return true;
}

export function createWorkspace({ api, state, context, fail, preview, container, button }) {
  const store = api.storage.local;
  const records = new Map();
  const prefix = () => `emaoSpace:${encodeURIComponent(context.state.browserId)}:`;
  const key = id => prefix() + encodeURIComponent(id);
  let scope, last, pending = Promise.resolve();
  const active = async () => (await api.tabs.query({ currentWindow: true, active: true }))[0];
  const same = tab => scope && tab && tab.windowId === scope.windowId && (tab.cookieStoreId || '') === scope.storeId && !tab.incognito;
  const tabs = async () => (await api.tabs.query({ windowId: scope.windowId })).filter(same);
  const run = fn => {
    const result = pending.then(fn);
    pending = result.catch(fail);
    return pending;
  };
  async function init() {
    const tab = await active();
    if (!tab || tab.incognito || !context.state.browserId) return;
    scope = { windowId: tab.windowId, storeId: tab.cookieStoreId || '', browserId: context.state.browserId };
    const data = store.getKeys ? await store.get((await store.getKeys()).filter(k => k.startsWith(prefix()) || k === `last:${prefix()}`)) : await store.get(null);
    for (const [name, record] of Object.entries(data)) if (name.startsWith(prefix())) records.set(record.sessionId, record);
    last = data[`last:${prefix()}`];
    const windowKey = `space:${scope.windowId}:${prefix()}`;
    const hint = await api.storage.session?.get(windowKey);
    if (hint?.[windowKey]) { last = hint[windowKey]; await api.storage.session.remove(windowKey); }
  }
  async function setLast(id) {
    last = id;
    await store.set({ [`last:${prefix()}`]: id });
  }
  async function group(record, ids) {
    await api.runtime.sendMessage({ type: 'emao_workspace', ...scope, ids, sessionId: record?.sessionId, title: record?.title });
  }
  async function persist(record) {
    records.set(record.sessionId, record);
    await store.set({ [key(record.sessionId)]: record });
    draw();
  }
  function save(references = [], title) {
    const s = state.session;
    if (!scope || scope.browserId !== context.state.browserId || !s || s.draft) return pending;
    const shared = context.selectedPages();
    const kept = context.state.pages.filter(p => p.task?.sessionId === s.sessionId && p.task.keep);
    return run(async () => {
      const current = await tabs();
      const prev = records.get(s.sessionId);
      const pages = prev?.pages || [];
      const excluded = prev?.excluded || [];
      const refs = [...(prev?.refs || []), ...references].slice(-24);
      for (const p of [...shared, ...kept, ...references]) {
        if (kept.includes(p) && excluded.includes(p.url)) continue;
        const tab = current.find(t => t.id === p.tabId && t.url === p.url);
        if (!tab || !/^https?:\/\//i.test(tab.url)) continue;
        const existing = pages.find(v => v.url === tab.url && (v.tabId === tab.id || !current.some(t => t.id === v.tabId && t.url === v.url)));
        const page = existing || { id: crypto.randomUUID() };
        Object.assign(page, { title: tab.title || tab.url, url: tab.url, tabId: tab.id });
        if (!existing) pages.push(page);
      }
      const live = page => current.find(t => t.id === page.tabId && t.url === page.url);
      for (const page of pages) {
        if (live(page)) {
          page.share = shared.some(p => p.tabId === page.tabId && p.url === page.url);
          page.implicit = !!context.state.shared.find(p => p.tabId === page.tabId)?.locked;
        }
      }
      pages.sort((a, b) => (live(a)?.index ?? Infinity) - (live(b)?.index ?? Infinity));
      const focused = pages.find(p => live(p)?.active);
      if (focused) {
        const [position] = await api.scripting.executeScript({ target: { tabId: focused.tabId },
          func: () => [scrollX, scrollY] }).catch(() => []);
        if (position) focused.scroll = position.result;
      }
      const record = { sessionId: s.sessionId, title: s.title || prev?.title || title, pages, refs, excluded,
        activeId: focused?.id || prev?.activeId || pages[0]?.id };
      await persist(record);
      await setLast(s.sessionId);
      await group(record, pages.filter(live).map(p => p.tabId));
    });
  }
  async function openPage(page, current, used) {
    const match = t => !used.has(t.id) && (t.url === page.url || t.pendingUrl === page.url);
    let tab = current.find(t => t.id === page.tabId && match(t)) || current.find(match);
    if (!tab) {
      if (!/^https?:\/\//i.test(page.url)) throw Error(tr('无法恢复此地址。'));
      tab = await api.tabs.create({ url: page.url, active: false, windowId: scope.windowId,
        ...(scope.storeId && { cookieStoreId: scope.storeId }) });
      if (page.scroll) void afterLoad(tab.id, (url, pos) => { if (location.href === url) scrollTo(...pos); }, [page.url, page.scroll]);
    }
    page.tabId = tab.id;
    used.add(tab.id);
    return tab.id;
  }
  async function afterLoad(id, func, args) {
    try {
      if ((await api.tabs.get(id)).status !== 'complete') await new Promise(resolve => {
        const finish = () => { clearTimeout(timer); api.tabs.onUpdated.removeListener(listener); resolve(); };
        const listener = (tabId, delta) => { if (id === tabId && delta.status === 'complete') finish(); };
        const timer = setTimeout(finish, 10000); api.tabs.onUpdated.addListener(listener);
      });
      return (await api.scripting.executeScript({ target: { tabId: id }, func, args }))[0]?.result;
    } catch { return false; }
  }
  function restore(id) {
    return run(async () => {
      if (!scope || scope.browserId !== context.state.browserId || !same(await active())) return;
      const record = records.get(id);
      await setLast(id);
      if (!record) { await group(null, []); return; }
      const current = await tabs(), used = new Set();
      for (const page of record.pages) {
        try { await openPage(page, current, used); } catch (e) { fail(e, tr('恢复网页失败：')); }
      }
      const focus = record.pages.find(p => p.id === record.activeId && used.has(p.tabId));
      if (focus) await api.tabs.update(focus.tabId, { active: true });
      await group(record, [...used]);
      await persist(record);
      await context.refresh();
      if (context.state.sharing) for (const saved of record.pages) {
        const page = context.state.pages.find(p => p.tabId === saved.tabId && p.url === saved.url);
        if (saved.share && page && !context.selectedPages().includes(page)) context.togglePage(page);
        const entry = context.state.shared.find(e => e.tabId === saved.tabId && e.url === saved.url);
        if (entry) entry.locked = !!saved.implicit;
      }
    });
  }
  function draw() {
    const record = records.get(state.session?.sessionId);
    button.hidden = !record?.pages.length;
    button.textContent = tr('{0} 页', record?.pages.length || 0);
    container.replaceChildren();
    if (button.hidden) { container.hidden = true; button.setAttribute('aria-expanded', 'false'); return; }
    const action = (label, click, title = label) => h('button', { class: 'button small', type: 'button', title, on: { click } }, label);
    container.append(h('div', { class: 'actions' }, h('strong', {}, tr('关联网页')), action(tr('恢复全部'), () => restore(record.sessionId))));
    for (const page of record.pages) {
      const open = async ref => {
        const id = await openPage(page, await tabs(), new Set());
        await api.tabs.update(id, { active: true });
        record.activeId = page.id;
        await persist(record);
        if (ref && !await afterLoad(id, locate, [page.url, ref])) preview(tr('原位置已变化'), ref.text || ref.label);
      };
      container.append(h('div', { class: 'space-row' }, action(page.title, () => open().catch(fail), page.url),
        action(tr('取消关联'), () => {
          if (!record.excluded) record.excluded = [];
          if (!record.excluded.includes(page.url)) record.excluded.push(page.url);
          context.removePage(`tab:${page.tabId}`);
          record.pages = record.pages.filter(p => p !== page);
          record.refs = record.refs.filter(r => r.url !== page.url);
          void persist(record).then(() => { state.onUnlink?.(); return save(); }).catch(fail);
        })));
      for (const ref of record.refs.filter(r => r.url === page.url)) container.append(action(`↳ ${ref.label}`, () => open(ref).catch(fail)));
    }
  }
  button.onclick = () => {
    const expanding = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(expanding));
    if (expanding) MoriTone.enter(container, -6);
    else MoriTone.exit(container);
  };
  return { init, save, restore, draw, records, last: () => last,
    async openWindow(id) {
      const urls = records.get(id).pages.map(p => p.url).filter(url => /^https?:\/\//.test(url));
      if (!urls.length) return;
      const win = await api.windows.create({ url: urls, ...(scope.storeId && { cookieStoreId: scope.storeId }) });
      await api.storage.session?.set({ [`space:${win.id}:${prefix()}`]: id });
    },
    async leave() { if (scope) { await setLast(null); await group(null, []); } },
    async remove(id) { records.delete(id); await store.remove(key(id)); if (last === id) await setLast(null); draw(); },
  };
}
