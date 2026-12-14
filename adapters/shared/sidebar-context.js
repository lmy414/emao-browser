// Shared page context: which tabs are attached to the conversation and how they are verified.
export function pageKey(page) {
  return page?.tabId !== undefined && page?.tabId !== null ? `tab:${page.tabId}` : `id:${page?.id}`;
}

export function createContext({ getPages }) {
  const state = {
    browserId: '',
    activePageId: null,
    pages: [],
    shared: [], // { key, tabId, id, title, url, revision, locked, missing }
    sharing: true,
    selectionOnly: false,
    ready: false,
  };
  let initialized = false;

  function findPage(entry) {
    if (entry.tabId !== undefined && entry.tabId !== null) return state.pages.find(page => page.tabId === entry.tabId) ?? null;
    return state.pages.find(page => page.id === entry.id) ?? null;
  }

  function entryFrom(page, locked) {
    return {
      key: pageKey(page), tabId: page.tabId ?? null, id: page.id, title: page.title ?? '',
      url: page.url ?? '', revision: page.revision, locked, missing: false,
    };
  }

  function syncEntry(entry, page) {
    if (entry.url !== page.url) entry.changed = true;
    entry.id = page.id;
    entry.title = page.title ?? '';
    entry.url = page.url ?? '';
    entry.revision = page.revision;
    entry.missing = false;
  }

  // Re-verifies every shared page strictly by tab id. A page that cannot be found stays in the
  // list as unavailable; it is never silently replaced by whatever tab is in front.
  function reconcile(snapshot) {
    const pages = Array.isArray(snapshot?.pages) ? snapshot.pages : [];
    const browserId = snapshot?.browserId ?? '';
    if (state.browserId && browserId && browserId !== state.browserId) {
      for (const entry of state.shared) { entry.missing = true; entry.id = null; }
    }
    if (browserId) state.browserId = browserId;
    state.pages = pages;
    state.activePageId = snapshot?.activePageId ?? null;
    for (const entry of state.shared) {
      const page = findPage(entry);
      if (!page) { entry.missing = true; entry.id = null; continue; }
      syncEntry(entry, page);
    }
  }

  function activePage() {
    return state.pages.find(page => page.id === state.activePageId) ?? null;
  }

  function lockActive() {
    const page = activePage();
    if (!page) return;
    for (const entry of state.shared) entry.locked = false;
    const existing = state.shared.find(entry => entry.key === pageKey(page));
    if (existing) { existing.locked = true; syncEntry(existing, page); }
    else state.shared.push(entryFrom(page, true));
  }

  async function refresh() {
    const snapshot = await getPages();
    reconcile(snapshot);
    if (!initialized) {
      initialized = true;
      state.ready = true;
      if (state.sharing) lockActive();
    }
    return snapshot;
  }

  function togglePage(page) {
    const key = pageKey(page);
    const index = state.shared.findIndex(entry => entry.key === key);
    if (index >= 0) {
      state.shared.splice(index, 1);
      return true;
    }
    state.shared.push(entryFrom(page, false));
    return true;
  }

  function removePage(key) {
    const index = state.shared.findIndex(entry => entry.key === key);
    if (index < 0) return;
    state.shared.splice(index, 1);
  }

  function setSharing(enabled) {
    state.sharing = enabled;
    if (!enabled) { state.shared = []; return; }
    if (!state.shared.some(entry => entry.locked)) lockActive();
  }

  function setSelectionOnly(enabled) {
    state.selectionOnly = enabled;
  }

  function selectedPages() {
    return state.shared.filter(entry => !entry.missing).map(findPage).filter(Boolean);
  }

  function missingCount() {
    return state.shared.filter(entry => entry.missing).length;
  }

  return {
    state, refresh, reconcile, activePage, lockActive, togglePage, removePage, setSharing,
    setSelectionOnly, selectedPages, missingCount,
  };
}
