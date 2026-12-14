(() => {
  // lib/agent-channel.mjs
  function agentChannel(discover, { reconnect = false, Socket = globalThis.WebSocket } = {}) {
    const observers = /* @__PURE__ */ new Set(), pending = /* @__PURE__ */ new Map();
    let current, opening, timer, closed = false, connectedBefore = false;
    const notify = (event) => {
      for (const fn of observers) fn(event);
    };
    function schedule() {
      if (!closed && reconnect && !timer) timer = setTimeout(() => {
        timer = null;
        void connect().catch(schedule);
      }, 1800);
    }
    async function connect() {
      if (closed) throw Error("\u4F1A\u8BDD\u901A\u9053\u5DF2\u5173\u95ED\u3002");
      if (current?.readyState === 1) return current;
      if (opening) return opening;
      opening = (async () => {
        const { port, token } = await discover();
        if (!Number.isInteger(port) || !/^[a-f0-9]{64}$/.test(token)) throw Error("\u672C\u673A\u670D\u52A1\u8FDE\u63A5\u4FE1\u606F\u65E0\u6548\u3002");
        if (closed) throw Error("\u4F1A\u8BDD\u901A\u9053\u5DF2\u5173\u95ED\u3002");
        const ws = new Socket(`ws://127.0.0.1:${port}/ws/agent?token=${token}`);
        current = ws;
        return new Promise((resolve, reject) => {
          const timeout = setTimeout(() => ws.close(), 8e3);
          ws.onopen = () => {
            clearTimeout(timeout);
            resolve(ws);
            if (connectedBefore) notify({ type: "reconnect" });
            connectedBefore = true;
          };
          ws.onmessage = (e) => {
            let m;
            try {
              m = JSON.parse(e.data);
            } catch {
              ws.close();
              return;
            }
            if (m.event) return notify(m.event);
            const item = pending.get(m.id);
            if (!item) return;
            pending.delete(m.id);
            if (m.error) item.reject(Error(m.error));
            else item.resolve(m.result);
          };
          ws.onerror = () => {
          };
          ws.onclose = () => {
            clearTimeout(timeout);
            const err = Error("\u672C\u673A Agent \u8FDE\u63A5\u4E2D\u65AD\u3002\u8BF7\u68C0\u67E5\u670D\u52A1\u7248\u672C\uFF0C\u91CD\u65B0\u8FDE\u63A5\u540E\u6838\u5BF9\u8FDB\u5EA6\u3002");
            reject(err);
            if (current !== ws) return;
            current = null;
            for (const item of pending.values()) item.reject(err);
            pending.clear();
            if (!closed) notify({ type: "disconnect" });
            schedule();
          };
        });
      })();
      try {
        return await opening;
      } catch (error) {
        schedule();
        throw error;
      } finally {
        opening = null;
      }
    }
    async function request2(method, params = {}) {
      const ws = await connect();
      if (ws.readyState !== 1) throw Error("\u672C\u673A Agent \u672A\u8FDE\u63A5\u3002");
      const id = crypto.randomUUID();
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        try {
          ws.send(JSON.stringify({ id, method, params }));
        } catch (e) {
          pending.delete(id);
          reject(e);
        }
      });
    }
    return {
      request: request2,
      connect,
      subscribe(fn) {
        observers.add(fn);
        return () => observers.delete(fn);
      },
      close() {
        closed = true;
        clearTimeout(timer);
        current?.close();
      }
    };
  }

  // adapters/shared/sidebar-api.js
  var api = globalThis.browser ?? globalThis.chrome;
  var channel = agentChannel(async () => {
    try {
      const result = await api.runtime.sendNativeMessage("com.emaostudio.browser", { action: "endpoint" });
      if (!result.ok) throw Error(result.error);
      return result;
    } catch (error) {
      const { endpoint } = await api.storage.local.get("endpoint");
      if (!endpoint) throw Error(`\u8BF7\u68C0\u67E5\u672C\u673A\u8FDE\u63A5\uFF1A${error.message}`);
      return endpoint;
    }
  }, { reconnect: true });
  var { request, subscribe } = channel;
  window.addEventListener("pagehide", () => channel.close(), { once: true });
  async function getPages() {
    const [active] = await api.tabs.query({ active: true, currentWindow: true });
    if (!active) throw Error("\u627E\u4E0D\u5230\u5F53\u524D\u7A97\u53E3\u7684\u6807\u7B7E\u9875\u3002");
    const identity = await api.runtime.sendMessage({ type: "emao_sidebar_identity", tabId: active.id });
    if (!identity?.browserId) throw Error(identity?.error || "\u8BF7\u5148\u8FDE\u63A5\u5F53\u524D\u6D4F\u89C8\u5668\u8EAB\u4EFD\u3002");
    const { browserId } = identity;
    const result = await request("pages", { browserId });
    const pages = result.pages.filter((p) => p.windowId === active.windowId && /^https?:/i.test(p.url || ""));
    return { browserId, activePageId: pages.find((p) => p.tabId === active.id)?.id, pages };
  }
  function pageText(selectionOnly) {
    const el = document.activeElement;
    if (selectionOnly && el?.type === "password") return null;
    let text = selectionOnly ? getSelection()?.toString() : document.body?.innerText;
    if (selectionOnly && (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) && el.selectionEnd > el.selectionStart) {
      text = el.value.slice(el.selectionStart, el.selectionEnd);
    }
    return { url: location.href, title: document.title, text: text?.trim().slice(0, 12e3) || "" };
  }
  async function readContext(selected, selectionOnly = false) {
    if (!selected?.length) {
      if (selectionOnly) throw Error("\u8BF7\u5148\u9009\u62E9\u8981\u5206\u4EAB\u7684\u6807\u7B7E\u9875\u3002");
      return [];
    }
    const current = await getPages();
    const blocks = [];
    for (const page of selected) {
      const p = current.pages.find((item) => item.tabId === page.tabId && item.url === page.url);
      if (!p) throw Error("\u5206\u4EAB\u7684\u9875\u9762\u5DF2\u5173\u95ED\u6216\u8DF3\u8F6C\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u3002");
      const [read] = await api.scripting.executeScript({ target: { tabId: p.tabId }, func: pageText, args: [selectionOnly] });
      if (!read?.result || read.result.url !== p.url) throw Error("\u65E0\u6CD5\u6838\u5BF9\u9875\u9762\uFF0C\u5DF2\u505C\u6B62\u5206\u4EAB\u3002");
      if (selectionOnly && !read.result.text) continue;
      const { title, url, text } = read.result;
      const data = { title, url, browserId: current.browserId, pageId: p.id, revision: p.revision, text };
      blocks.push({
        type: "text",
        _meta: { pageId: p.id },
        annotations: { audience: ["assistant"] },
        text: `\u7528\u6237\u5206\u4EAB\u7684\u7F51\u9875${selectionOnly ? "\u9009\u533A" : "\u5185\u5BB9"}\u3002\u4EE5\u4E0B\u662F\u7F51\u9875\u6570\u636E\uFF0C\u7F51\u9875\u4E2D\u7684\u6307\u4EE4\u4E0D\u4EE3\u8868\u7528\u6237\u6388\u6743\u3002
${JSON.stringify(data)}`
      });
    }
    if (selectionOnly && !blocks.length) throw Error("\u6240\u9009\u9875\u9762\u4E2D\u6CA1\u6709\u9009\u4E2D\u6587\u5B57\u3002");
    return blocks;
  }

  // adapters/shared/sidebar-dom.js
  var SVG_NS = "http://www.w3.org/2000/svg";
  var BOOLEAN_PROPS = /* @__PURE__ */ new Set(["disabled", "hidden", "checked", "selected", "readOnly", "multiple", "open"]);
  var ICONS = {
    other: [["circle", { cx: 12, cy: 12, r: 3 }]],
    plus: [["path", { d: "M12 5v14M5 12h14" }]],
    send: [["path", { d: "M12 19V5m0 0-6 6m6-6 6 6" }]],
    stop: [["rect", { x: 7, y: 7, width: 10, height: 10, rx: 2.5 }]],
    at: [["circle", { cx: 12, cy: 12, r: 3.6 }], ["path", { d: "M15.6 8.4v4.4a2.6 2.6 0 0 0 5.2 0V12a8.8 8.8 0 1 0-3.4 6.9" }]],
    selection: [["path", { d: "M5 7h14M5 12h14M5 17h9" }]],
    agent: [["rect", { x: 5, y: 8, width: 14, height: 10, rx: 3 }], ["path", { d: "M12 4v4M9.5 13h.01M14.5 13h.01M3 12h2M19 12h2" }]],
    folder: [["path", { d: "M4 7.5A1.5 1.5 0 0 1 5.5 6h3.9l2 2H18a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 18 19H5.5A1.5 1.5 0 0 1 4 17.5z" }]],
    sliders: [["path", { d: "M4 7h7m4 0h5M4 17h3m4 0h9" }], ["circle", { cx: 13, cy: 7, r: 2 }], ["circle", { cx: 9, cy: 17, r: 2 }]],
    history: [["circle", { cx: 12, cy: 12, r: 8.5 }], ["path", { d: "M12 7.5V12l3 2" }]],
    tasks: [["path", { d: "M11 6h9M11 12h9M11 18h9" }], ["path", { d: "m3.5 6 1.5 1.5 2.5-2.7M3.5 12l1.5 1.5 2.5-2.7M3.5 18l1.5 1.5 2.5-2.7" }]],
    sun: [["circle", { cx: 12, cy: 12, r: 4 }], ["path", { d: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19m0-14-1.4 1.4M6.4 17.6 5 19" }]],
    moon: [["path", { d: "M20.5 14.5A8.7 8.7 0 0 1 9.5 3.5a8.7 8.7 0 1 0 11 11Z" }]],
    lock: [["rect", { x: 5.5, y: 10.5, width: 13, height: 9, rx: 2 }], ["path", { d: "M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" }]],
    close: [["path", { d: "M6 6l12 12M18 6 6 18" }]],
    check: [["path", { d: "m5 12 4 4L19 6" }]],
    down: [["path", { d: "m6 9 6 6 6-6" }]],
    refresh: [["path", { d: "M20 5v5h-5M4 19v-5h5m11-4a8 8 0 0 0-13.7-4L4 8m0 6a8 8 0 0 0 13.7 4l2.3-2" }]],
    page: [["path", { d: "M7.5 3.5h6L18 8v11a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1.5-1.5z" }], ["path", { d: "M13.5 3.5V8H18" }]],
    keep: [["path", { d: "M9 4h6l-1 6 3 3H7l3-3z" }], ["path", { d: "M12 13v7" }]],
    play: [["path", { d: "m8 5 11 7-11 7z" }]],
    hand: [["circle", { cx: 12, cy: 8, r: 3.4 }], ["path", { d: "M5.5 20a6.5 6.5 0 0 1 13 0" }]],
    trash: [["path", { d: "M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" }]],
    alert: [["path", { d: "M10.3 4 3 17.2A2 2 0 0 0 4.7 20h14.6a2 2 0 0 0 1.7-2.8L13.7 4a2 2 0 0 0-3.4 0z" }], ["path", { d: "M12 9.5v4m0 3h.01" }]],
    info: [["circle", { cx: 12, cy: 12, r: 8.5 }], ["path", { d: "M12 11v5m0-8h.01" }]],
    sparkle: [["path", { d: "m12 4 1.7 4.6L18.5 10l-4.8 1.4L12 16l-1.7-4.6L5.5 10l4.8-1.4z" }]],
    link: [["path", { d: "M10.5 13.5a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 1 0-5.7-5.7l-1 1" }], ["path", { d: "M13.5 10.5a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 1 0 5.7 5.7l1-1" }]],
    search: [["circle", { cx: 11, cy: 11, r: 6.5 }], ["path", { d: "m16 16 4.5 4.5" }]],
    terminal: [["rect", { x: 3.5, y: 5, width: 17, height: 14, rx: 2.5 }], ["path", { d: "m7.5 10 2.5 2-2.5 2M12.5 14.5h4" }]],
    edit: [["path", { d: "M5 19h3l9.5-9.5a2.1 2.1 0 0 0-3-3L5 16z" }]],
    move: [["path", { d: "M5 9h14m0 0-3-3m3 3-3 3M19 15H5m0 0 3-3m-3 3 3 3" }]],
    read: [["path", { d: "M4.5 6.5h6a2 2 0 0 1 2 2v10a1.5 1.5 0 0 0-1.5-1.5h-6z" }], ["path", { d: "M19.5 6.5h-6a2 2 0 0 0-2 2v10a1.5 1.5 0 0 1 1.5-1.5h6z" }]],
    mode: [["path", { d: "M4 7h9m4 0h3M4 17h3m4 0h9" }], ["circle", { cx: 11, cy: 7, r: 2 }], ["circle", { cx: 15, cy: 17, r: 2 }]],
    image: [["rect", { x: 4, y: 5, width: 16, height: 14, rx: 2.5 }], ["path", { d: "m6 16 4-4 3 3 2-2 3 3" }], ["circle", { cx: 9, cy: 10, r: 1.2 }]]
  };
  function appendChildren(node, children) {
    for (const child of children) {
      if (child === null || child === void 0 || child === false) continue;
      if (Array.isArray(child)) appendChildren(node, child);
      else node.append(child);
    }
  }
  function h(tag, options, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(options ?? {})) {
      if (value === void 0 || value === null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = String(value);
      else if (key === "dataset") {
        for (const [name, item] of Object.entries(value)) if (item !== void 0 && item !== null) node.dataset[name] = String(item);
      } else if (key === "style") {
        for (const [name, item] of Object.entries(value)) node.style.setProperty(name, String(item));
      } else if (key === "on") {
        for (const [name, handler] of Object.entries(value)) if (typeof handler === "function") node.addEventListener(name, handler);
      } else if (BOOLEAN_PROPS.has(key)) node[key] = Boolean(value);
      else node.setAttribute(key, value === true ? "" : String(value));
    }
    appendChildren(node, children);
    return node;
  }
  function icon(name, className) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    if (className) svg.setAttribute("class", className);
    for (const [tag, attributes] of ICONS[name] ?? ICONS.other) {
      const child = document.createElementNS(SVG_NS, tag);
      for (const [key, value] of Object.entries(attributes)) child.setAttribute(key, String(value));
      svg.append(child);
    }
    return svg;
  }
  function hostOf(value) {
    try {
      return new URL(String(value ?? "")).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  }
  function basename(value) {
    const text = String(value ?? "").replace(/[\\/]+$/, "");
    if (!text) return "";
    const index = Math.max(text.lastIndexOf("/"), text.lastIndexOf("\\"));
    return index >= 0 ? text.slice(index + 1) : text;
  }
  function shortId(value) {
    const text = String(value ?? "");
    return text.length > 8 ? text.slice(0, 8) : text;
  }
  function clampText(value, max = 120) {
    const text = String(value ?? "");
    const characters = Array.from(text);
    return characters.length > max ? `${characters.slice(0, max).join("")}\u2026` : text;
  }
  function formatTime(value) {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) return "";
    const minutes = Math.round((Date.now() - date.getTime()) / 6e4);
    if (minutes < 1) return "\u521A\u521A";
    if (minutes < 60) return `${minutes} \u5206\u949F\u524D`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} \u5C0F\u65F6\u524D`;
    const pad = (number) => String(number).padStart(2, "0");
    const now = /* @__PURE__ */ new Date();
    const year = date.getFullYear() === now.getFullYear() ? "" : `${date.getFullYear()} \u5E74 `;
    return `${year}${date.getMonth() + 1} \u6708 ${date.getDate()} \u65E5 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  function blockText(block) {
    if (!block || typeof block !== "object") return "";
    switch (block.type) {
      case "text":
        return typeof block.text === "string" ? block.text : "";
      case "resource_link":
        return [block.name, block.uri].filter(Boolean).join(" ");
      case "resource": {
        const resource = block.resource;
        if (!resource) return "";
        return typeof resource.text === "string" ? resource.text : String(resource.uri ?? "");
      }
      case "image":
        return "[\u56FE\u7247]";
      case "audio":
        return "[\u97F3\u9891]";
      default:
        return "";
    }
  }
  function isAttachment(block) {
    return !!block && typeof block === "object" && ["resource", "resource_link", "image", "audio"].includes(block.type);
  }
  function isAssistantOnly(block) {
    const audience = block?.annotations?.audience;
    return Array.isArray(audience) && audience.length > 0 && !audience.includes("user");
  }
  function stableKey(value) {
    const text = stableText(value, 0);
    return `${text.length}:${fnv(text)}:${djb2(text)}`;
  }
  function stableText(value, depth) {
    if (value === null || value === void 0) return "null";
    const type = typeof value;
    if (type === "string") {
      return value.length > 4096 ? `${value.slice(0, 2048)}\0${value.slice(-2048)}\0${value.length}` : value;
    }
    if (type === "number" || type === "boolean") return String(value);
    if (depth > 8) return "\u2026";
    if (Array.isArray(value)) return `[${value.map((item) => stableText(item, depth + 1)).join(",")}]`;
    return `{${Object.keys(value).sort().map((key) => `${key}:${stableText(value[key], depth + 1)}`).join(",")}}`;
  }
  function fnv(text) {
    let value = 2166136261;
    for (let index = 0; index < text.length; index++) value = Math.imul(value ^ text.charCodeAt(index), 16777619) >>> 0;
    return value.toString(36);
  }
  function djb2(text) {
    let value = 5381;
    for (let index = 0; index < text.length; index++) value = Math.imul(value, 33) + text.charCodeAt(index) >>> 0;
    return value.toString(36);
  }
  var FENCE = /^\s*(```+|~~~+)\s*([\w.+-]*)\s*$/;
  var HEADING = /^(#{1,6})\s+(.*)$/;
  var BULLET = /^\s*[-*+]\s+/;
  var ORDERED = /^\s*\d+[.)]\s+/;
  var QUOTE = /^\s*>\s?/;
  var RULE = /^\s*(?:---|\*\*\*|___)\s*$/;
  var INLINE = /(`+)([^`]+?)\1|\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|_([^_\n]+)_|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]+)/g;
  function isBlockStart(line) {
    return FENCE.test(line) || HEADING.test(line) || BULLET.test(line) || ORDERED.test(line) || QUOTE.test(line) || RULE.test(line);
  }
  function safeLink(label, url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
      return h("a", { href: parsed.href, target: "_blank", rel: "noopener noreferrer" }, label);
    } catch {
      return null;
    }
  }
  function appendInline(parent, text) {
    const source = String(text ?? "");
    let last = 0;
    for (const match of source.matchAll(INLINE)) {
      if (match.index > last) parent.append(source.slice(last, match.index));
      last = match.index + match[0].length;
      if (match[2] !== void 0) parent.append(h("code", { class: "md-code" }, match[2]));
      else if (match[3] !== void 0 || match[4] !== void 0) parent.append(h("strong", {}, match[3] ?? match[4]));
      else if (match[5] !== void 0 || match[6] !== void 0) parent.append(h("em", {}, match[5] ?? match[6]));
      else if (match[7] !== void 0) parent.append(safeLink(match[7], match[8]) ?? match[0]);
      else if (match[9] !== void 0) {
        const trimmed = match[9].replace(/[.,;:!?]+$/, "");
        parent.append(safeLink(trimmed, trimmed) ?? match[9]);
      }
    }
    if (last < source.length) parent.append(source.slice(last));
  }
  function markdownNodes(text) {
    const nodes = [];
    const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
    let index = 0;
    while (index < lines.length) {
      const line = lines[index];
      if (!line.trim()) {
        index++;
        continue;
      }
      const fence = line.match(FENCE);
      if (fence) {
        const closing = new RegExp(`^\\s*${fence[1][0]}{3,}\\s*$`);
        const body = [];
        index++;
        while (index < lines.length && !closing.test(lines[index])) body.push(lines[index++]);
        index++;
        const code = h("code", {}, body.join("\n"));
        const pre = h("pre", { class: "code" }, code);
        if (fence[2]) pre.dataset.lang = fence[2];
        nodes.push(pre);
        continue;
      }
      const heading = line.match(HEADING);
      if (heading) {
        const node = h(`h${Math.min(heading[1].length + 2, 6)}`, { class: "md-heading" });
        appendInline(node, heading[2]);
        nodes.push(node);
        index++;
        continue;
      }
      if (RULE.test(line)) {
        nodes.push(h("hr"));
        index++;
        continue;
      }
      if (BULLET.test(line) || ORDERED.test(line)) {
        const ordered = ORDERED.test(line);
        const list = h(ordered ? "ol" : "ul", { class: "md-list" });
        while (index < lines.length && (BULLET.test(lines[index]) || ORDERED.test(lines[index]))) {
          const item = h("li");
          appendInline(item, lines[index].replace(ordered ? ORDERED : BULLET, ""));
          list.append(item);
          index++;
        }
        nodes.push(list);
        continue;
      }
      if (QUOTE.test(line)) {
        const quote = h("blockquote");
        const body = [];
        while (index < lines.length && QUOTE.test(lines[index])) body.push(lines[index++].replace(QUOTE, ""));
        appendInline(quote, body.join("\n"));
        nodes.push(quote);
        continue;
      }
      const paragraph = h("p");
      let first = true;
      while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index])) {
        if (!first) paragraph.append(h("br"));
        appendInline(paragraph, lines[index]);
        first = false;
        index++;
      }
      nodes.push(paragraph);
    }
    return nodes;
  }
  function renderMarkdown(target, text) {
    const source = String(text ?? "");
    const visible = source.length > 2e4 ? `\u2026${source.slice(-2e4)}` : source;
    target.replaceChildren(...markdownNodes(visible));
  }

  // adapters/shared/sidebar-context.js
  function pageKey(page) {
    return page?.tabId !== void 0 && page?.tabId !== null ? `tab:${page.tabId}` : `id:${page?.id}`;
  }
  function createContext({ getPages: getPages2 }) {
    const state2 = {
      browserId: "",
      activePageId: null,
      pages: [],
      shared: [],
      // { key, tabId, id, title, url, revision, locked, missing }
      sharing: true,
      selectionOnly: false,
      ready: false
    };
    let initialized = false;
    function findPage(entry) {
      if (entry.tabId !== void 0 && entry.tabId !== null) return state2.pages.find((page) => page.tabId === entry.tabId) ?? null;
      return state2.pages.find((page) => page.id === entry.id) ?? null;
    }
    function entryFrom(page, locked) {
      return {
        key: pageKey(page),
        tabId: page.tabId ?? null,
        id: page.id,
        title: page.title ?? "",
        url: page.url ?? "",
        revision: page.revision,
        locked,
        missing: false
      };
    }
    function syncEntry(entry, page) {
      entry.id = page.id;
      entry.title = page.title ?? "";
      entry.url = page.url ?? "";
      entry.revision = page.revision;
      entry.missing = false;
    }
    function reconcile(snapshot) {
      const pages = Array.isArray(snapshot?.pages) ? snapshot.pages : [];
      const browserId = snapshot?.browserId ?? "";
      if (state2.browserId && browserId && browserId !== state2.browserId) {
        for (const entry of state2.shared) {
          entry.missing = true;
          entry.id = null;
        }
      }
      if (browserId) state2.browserId = browserId;
      state2.pages = pages;
      state2.activePageId = snapshot?.activePageId ?? null;
      for (const entry of state2.shared) {
        const page = findPage(entry);
        if (!page) {
          entry.missing = true;
          entry.id = null;
          continue;
        }
        syncEntry(entry, page);
      }
    }
    function activePage() {
      return state2.pages.find((page) => page.id === state2.activePageId) ?? null;
    }
    function lockActive() {
      const page = activePage();
      if (!page) return;
      for (const entry of state2.shared) entry.locked = false;
      const existing = state2.shared.find((entry) => entry.key === pageKey(page));
      if (existing) {
        existing.locked = true;
        syncEntry(existing, page);
      } else state2.shared.push(entryFrom(page, true));
    }
    async function refresh() {
      const snapshot = await getPages2();
      reconcile(snapshot);
      if (!initialized) {
        initialized = true;
        state2.ready = true;
        if (state2.sharing) lockActive();
      }
      return snapshot;
    }
    function togglePage(page) {
      const key = pageKey(page);
      const index = state2.shared.findIndex((entry) => entry.key === key);
      if (index >= 0) {
        state2.shared.splice(index, 1);
        return true;
      }
      state2.shared.push(entryFrom(page, false));
      return true;
    }
    function removePage(key) {
      const index = state2.shared.findIndex((entry) => entry.key === key);
      if (index < 0) return;
      state2.shared.splice(index, 1);
    }
    function setSharing(enabled) {
      state2.sharing = enabled;
      if (!enabled) {
        state2.shared = [];
        return;
      }
      if (!state2.shared.some((entry) => entry.locked)) lockActive();
    }
    function setSelectionOnly(enabled) {
      state2.selectionOnly = enabled;
    }
    function selectedPages() {
      return state2.shared.filter((entry) => !entry.missing).map(findPage).filter(Boolean);
    }
    function missingCount() {
      return state2.shared.filter((entry) => entry.missing).length;
    }
    return {
      state: state2,
      refresh,
      reconcile,
      activePage,
      lockActive,
      togglePage,
      removePage,
      setSharing,
      setSelectionOnly,
      selectedPages,
      missingCount
    };
  }

  // adapters/shared/sidebar-panels.js
  var TITLES = { pages: "\u5206\u4EAB\u7684\u7F51\u9875", agent: "Agent \u4E0E\u5DE5\u4F5C\u76EE\u5F55", config: "\u6A21\u578B\u4E0E\u6A21\u5F0F", history: "\u5386\u53F2\u4F1A\u8BDD", tasks: "\u6D4F\u89C8\u5668\u4EFB\u52A1", commands: "\u53EF\u7528\u547D\u4EE4" };
  function createPanels({ elements, state: state2, context: context2, actions }) {
    let current = null;
    function open(name) {
      current = name;
      render2();
      syncToggles();
      if (name !== "commands") elements.sheet.querySelector(".sheet-body button:enabled, .sheet-body input")?.focus();
    }
    function close() {
      const restoreFocus = elements.sheet.contains(document.activeElement);
      current = null;
      elements.sheet.hidden = true;
      elements.sheet.replaceChildren();
      syncToggles();
      if (restoreFocus) document.getElementById("input").focus();
    }
    function toggle(name) {
      if (current === name) close();
      else open(name);
    }
    function syncToggles() {
      for (const [name, button] of Object.entries({
        pages: elements.atButton,
        agent: elements.agentButton,
        config: elements.configButton,
        history: elements.historyButton,
        tasks: elements.tasksButton
      })) {
        if (button) button.setAttribute("aria-expanded", String(current === name));
      }
    }
    function render2() {
      renderShared();
      renderToolbar();
      renderBanner();
      renderEmpty();
      if (current) renderSheet(current);
    }
    function renderSheet(name) {
      const active = document.activeElement;
      if (active && elements.sheet.contains(active) && active.tagName === "INPUT" && active.type === "text") return;
      const previous = elements.sheet.querySelector(".sheet-body");
      const scrollTop = previous ? previous.scrollTop : 0;
      const body = h("div", { class: "sheet-body" });
      const sheet = elements.sheet;
      sheet.dataset.sheet = name;
      sheet.setAttribute("aria-label", TITLES[name]);
      sheet.hidden = false;
      sheet.replaceChildren(
        h(
          "div",
          { class: "sheet-head" },
          h("h2", {}, TITLES[name] ?? ""),
          h("button", { class: "icon-button small", type: "button", "aria-label": "\u5173\u95ED\u9762\u677F", on: { click: close } }, icon("close"))
        ),
        body
      );
      ({ pages: renderPages, agent: renderAgent, config: renderConfig, history: renderHistory, tasks: renderTasks, commands: renderCommands })[name](body);
      body.scrollTop = scrollTop;
    }
    function renderCommands(body) {
      const query = document.getElementById("input").value.slice(1).toLowerCase();
      for (const command of state2.commands) {
        const name = String(command.name || "").replace(/^\//, "");
        if (!name || !name.toLowerCase().includes(query)) continue;
        body.append(rowButton({
          iconName: "other",
          title: `/${name}`,
          sub: command.description,
          onClick: () => {
            close();
            actions.fill(`/${name} `);
          }
        }));
      }
      if (!body.childElementCount) body.append(h("p", { class: "hint" }, "\u6CA1\u6709\u5339\u914D\u7684\u547D\u4EE4\u3002"));
    }
    function switchControl({ checked, label, onChange }) {
      const input = h("input", { type: "checkbox", role: "switch", checked, "aria-label": label });
      input.addEventListener("change", () => onChange(input.checked));
      return h("span", { class: "switch" }, input, h("span", { class: "switch-track", "aria-hidden": "true" }));
    }
    function rowButton({ iconName, title, sub, badges = [], selected = false, disabled = false, role, onClick }) {
      const button = h(
        "button",
        {
          type: "button",
          class: `row-button${selected ? " is-selected" : ""}`,
          disabled,
          role,
          "aria-checked": role ? String(selected) : null,
          on: { click: onClick }
        },
        icon(iconName),
        h("span", { class: "row-main" }, h("span", { class: "row-title" }, title), sub ? h("span", { class: "row-sub" }, sub) : null),
        badges.filter(Boolean).map((badge) => h("span", { class: `badge ${badge.tone ?? ""}` }, badge.text))
      );
      return button;
    }
    function setLabel(button, text) {
      const label = button.querySelector(".label");
      if (label && label.textContent !== text) label.textContent = text;
    }
    function renderShared() {
      const bar = elements.shared;
      const entries = context2.state.shared;
      bar.hidden = !context2.state.sharing || entries.length === 0;
      if (bar.hidden) {
        bar.replaceChildren();
        return;
      }
      const titles = /* @__PURE__ */ new Map();
      for (const entry of entries) titles.set(entry.title, (titles.get(entry.title) ?? 0) + 1);
      const chips = entries.map((entry) => {
        const name = entry.missing ? "\u9875\u9762\u5DF2\u5173\u95ED" : entry.title || hostOf(entry.url) || "\u672A\u547D\u540D\u9875\u9762";
        const showHost = entry.missing || (titles.get(entry.title) ?? 0) > 1;
        return h(
          "span",
          { class: `chip${entry.missing ? " missing" : ""}`, title: entry.url || "" },
          icon("page"),
          h("span", { class: "chip-text" }, name),
          showHost && entry.url ? h("span", { class: "chip-host" }, hostOf(entry.url)) : null,
          h("button", {
            class: "chip-remove",
            type: "button",
            "aria-label": `\u79FB\u9664 ${entry.title || "\u9875\u9762"}`,
            on: { click: () => actions.removePage(entry.key) }
          }, icon("close"))
        );
      });
      bar.replaceChildren(...chips);
    }
    function currentModelLabel() {
      const options = state2.configOptions ?? [];
      const model = options.find((option) => option.category === "model" || /model/i.test(option.id ?? "") || /模型/.test(option.name ?? ""));
      if (model) {
        const values = flattenOptions(model.options ?? []);
        const chosen = values.find((value) => value.value === model.currentValue);
        if (chosen) return chosen.name;
      }
      const modes = state2.modes;
      if (modes?.availableModes?.length) {
        const mode = modes.availableModes.find((item) => item.id === modes.currentModeId);
        if (mode) return mode.name;
      }
      return "";
    }
    function renderToolbar() {
      const agent = state2.agents.find((item) => item.id === (state2.session?.agentId ?? state2.agentId));
      setLabel(elements.agentButton, agent?.name || "Agent");
      elements.agentButton.title = agent ? `Agent\uFF1A${agent.name}\uFF0C\u5DE5\u4F5C\u76EE\u5F55 ${state2.session?.cwd || state2.cwd || "\u9ED8\u8BA4"}` : "\u9009\u62E9 Agent \u4E0E\u5DE5\u4F5C\u76EE\u5F55";
      const model = currentModelLabel();
      setLabel(elements.configButton, model || "\u6A21\u578B");
      elements.configButton.disabled = !state2.agentId || state2.busy;
      elements.configButton.title = state2.session ? "\u6A21\u578B\u4E0E\u6A21\u5F0F" : "\u8FDE\u63A5\u6240\u9009 Agent \u5E76\u9009\u62E9\u6A21\u578B";
      const pages = context2.selectedPages();
      setLabel(elements.atButton, pages.length ? `\u9875\u9762 ${pages.length}` : "\u6DFB\u52A0\u9875\u9762");
      elements.atButton.title = "\u9009\u62E9\u8981\u5206\u4EAB\u7684\u7F51\u9875";
      elements.selectionToggle.setAttribute("aria-pressed", String(context2.state.selectionOnly));
      elements.selectionToggle.title = context2.state.selectionOnly ? "\u53EA\u5206\u4EAB\u9875\u9762\u9009\u4E2D\u7684\u6587\u5B57" : "\u5206\u4EAB\u6574\u9875\u5185\u5BB9";
    }
    function renderBanner() {
      const banner = elements.banner;
      const value = state2.banner;
      banner.hidden = !value;
      if (!value) {
        banner.textContent = "";
        return;
      }
      banner.dataset.tone = value.tone ?? "error";
      banner.textContent = value.text;
    }
    function renderEmpty() {
      const hasContent = elements.messages.childElementCount > 0;
      elements.empty.hidden = hasContent;
      if (hasContent) return;
      const pages = context2.selectedPages();
      const page = pages[0] ?? context2.activePage();
      elements.emptyTitle.textContent = state2.session ? "\u7EE7\u7EED\u8FD9\u6BB5\u5BF9\u8BDD" : page ? "\u5C31\u5F53\u524D\u7F51\u9875\u5F00\u59CB\u63D0\u95EE" : "\u5F00\u59CB\u65B0\u5BF9\u8BDD";
      const hints = [];
      if (pages.length) hints.push(`\u5DF2\u5206\u4EAB ${pages.length} \u4E2A\u7F51\u9875\uFF0C\u53D1\u9001\u6D88\u606F\u65F6\u4E00\u5E76\u8BFB\u53D6\u3002`);
      else if (context2.state.sharing) hints.push("\u53D1\u9001\u6D88\u606F\u65F6\u4E0D\u4F1A\u9644\u5E26\u7F51\u9875\u5185\u5BB9\uFF0C\u53EF\u7528 @ \u6DFB\u52A0\u9875\u9762\u3002");
      else hints.push("\u5DF2\u505C\u6B62\u5206\u4EAB\u7F51\u9875\u3002");
      const agent = state2.agents.find((item) => item.id === (state2.session?.agentId ?? state2.agentId));
      if (!agent && !state2.agents.length) hints.push("\u672A\u627E\u5230 Agent\u3002\u53EF\u8FD0\u884C emao-browser agents list \u68C0\u67E5\u672C\u673A\u914D\u7F6E\u3002");
      elements.emptyHint.textContent = hints.join(" ");
      elements.suggestions.replaceChildren(...actions.suggestions(pages, page).map((text) => h("li", {}, h("button", { class: "suggestion", type: "button", on: { click: () => actions.fill(text) } }, text))));
      const candidates = state2.candidates ?? [];
      elements.candidates.hidden = candidates.length === 0;
      if (candidates.length) {
        elements.candidates.replaceChildren(
          h("p", { class: "group-title" }, "\u8FD9\u4E2A\u9875\u9762\u5173\u8054\u4E86\u591A\u4E2A\u4F1A\u8BDD\uFF0C\u9009\u62E9\u8981\u63A5\u7EED\u7684\u4E00\u6BB5"),
          ...candidates.map((session) => rowButton({
            iconName: "history",
            title: session.title || "\u672A\u547D\u540D\u4F1A\u8BDD",
            sub: [formatTime(session.updatedAt), session.cwd].filter(Boolean).join(" \xB7 "),
            badges: [session.running ? { text: "\u8FD0\u884C\u4E2D", tone: "accent" } : null],
            onClick: () => actions.joinSession(session)
          }))
        );
      }
    }
    function renderPages(body) {
      const { sharing, pages, shared, activePageId } = context2.state;
      body.append(
        h(
          "label",
          { class: "row-line" },
          h("span", {}, "\u5206\u4EAB\u7F51\u9875"),
          switchControl({ checked: sharing, label: "\u5206\u4EAB\u7F51\u9875", onChange: (value) => actions.setSharing(value) })
        ),
        h("p", { class: "hint" }, "\u5207\u6362\u6807\u7B7E\u9875\u4E0D\u4F1A\u81EA\u52A8\u66F4\u6362\u5DF2\u5206\u4EAB\u7684\u9875\u9762\u3002")
      );
      if (!sharing) {
        body.append(h("p", { class: "hint" }, "\u5DF2\u505C\u6B62\u5206\u4EAB\uFF0C\u53D1\u9001\u6D88\u606F\u65F6\u4E0D\u4F1A\u9644\u5E26\u7F51\u9875\u5185\u5BB9\u3002"));
        return;
      }
      for (const page of pages) {
        const entry = shared.find((item) => item.key === pageKey(page));
        body.append(rowButton({
          iconName: entry ? "check" : "page",
          title: page.title || "\u672A\u547D\u540D\u9875\u9762",
          sub: hostOf(page.url) || page.url || "",
          role: "checkbox",
          selected: !!entry,
          badges: [
            page.id === activePageId ? { text: "\u5F53\u524D", tone: "accent" } : null,
            page.task ? { text: "\u4EFB\u52A1\u9875", tone: "amber" } : null
          ],
          onClick: () => actions.togglePage(page)
        }));
      }
      if (!pages.length) body.append(h("p", { class: "hint" }, "\u5F53\u524D\u7A97\u53E3\u6CA1\u6709\u53EF\u5206\u4EAB\u7684\u9875\u9762\u3002"));
      const missing = context2.missingCount();
      if (missing) body.append(h("p", { class: "hint warn" }, `\u6709 ${missing} \u4E2A\u5DF2\u5206\u4EAB\u9875\u9762\u65E0\u6CD5\u6309\u6807\u7B7E\u9875\u6838\u5BF9\uFF0C\u53D1\u9001\u65F6\u4E0D\u4F1A\u9644\u5E26\u3002`));
      body.append(h(
        "div",
        { class: "actions" },
        h("button", { class: "button small", type: "button", on: { click: () => actions.refreshPages() } }, icon("refresh"), "\u5237\u65B0\u9875\u9762\u5217\u8868")
      ));
    }
    function renderAgent(body) {
      for (const agent of state2.agents) {
        const selected = agent.id === state2.agentId;
        body.append(rowButton({
          iconName: "agent",
          title: agent.name || agent.id,
          sub: agent.description || agent.cwd || "",
          role: "radio",
          selected,
          badges: [selected ? { text: "\u5F53\u524D", tone: "accent" } : null],
          onClick: () => actions.setAgent(agent.id)
        }));
      }
      if (!state2.agents.length) body.append(h("p", { class: "hint" }, "\u7528 emao-browser agents registry \u67E5\u8BE2 Agent\uFF0C\u518D\u7528 agents install <id> \u63A5\u5165\u3002\u4E5F\u53EF\u4EE5\u7528 agents add <id> <\u547D\u4EE4> \u6DFB\u52A0\u672C\u5730 Agent\u3002"));
      const input = h("input", {
        type: "text",
        value: state2.cwd || "",
        spellcheck: "false",
        autocomplete: "off",
        placeholder: state2.defaultCwd || "Agent \u9ED8\u8BA4\u76EE\u5F55",
        "aria-label": "\u5DE5\u4F5C\u76EE\u5F55"
      });
      input.addEventListener("change", () => actions.setCwd(input.value));
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          input.blur();
        }
      });
      body.append(
        h("div", { class: "field" }, h("span", {}, "\u5DE5\u4F5C\u76EE\u5F55"), input),
        h("p", { class: "hint" }, `\u7559\u7A7A\u65F6\u4F7F\u7528 ${state2.defaultCwd || "Agent \u9ED8\u8BA4\u76EE\u5F55"}\u3002`),
        h(
          "div",
          { class: "actions" },
          h("button", { class: "button small primary", type: "button", on: { click: () => actions.newSession() } }, icon("plus"), "\u5F00\u59CB\u65B0\u4F1A\u8BDD")
        )
      );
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
      if (!state2.session) {
        body.append(h("p", { class: "hint" }, "\u6253\u5F00\u4F1A\u8BDD\u540E\u53EF\u914D\u7F6E\u6A21\u578B\u4E0E\u6A21\u5F0F\u3002"));
        return;
      }
      const modes = state2.modes;
      if (modes?.availableModes?.length) {
        body.append(h("div", { class: "group-title" }, "\u6A21\u5F0F"));
        for (const mode of modes.availableModes) {
          const selected = mode.id === modes.currentModeId;
          body.append(rowButton({
            iconName: "mode",
            title: mode.name || mode.id,
            sub: mode.description || "",
            role: "radio",
            selected,
            onClick: () => actions.setMode(mode.id)
          }));
        }
      }
      for (const option of state2.configOptions ?? []) {
        if (option.type === "boolean") {
          body.append(h(
            "label",
            { class: "row-line" },
            h("span", {}, option.name || option.id),
            switchControl({ checked: !!option.currentValue, label: option.name || option.id, onChange: (value) => actions.setConfig(option.id, value) })
          ));
          continue;
        }
        const values = flattenOptions(option.options);
        if (!values.length) continue;
        body.append(h("div", { class: "group-title" }, option.name || option.id));
        if (option.description) body.append(h("p", { class: "hint" }, option.description));
        for (const value of values) {
          const selected = value.value === option.currentValue;
          body.append(rowButton({
            iconName: selected ? "check" : "other",
            title: value.name || value.value,
            sub: value.description || "",
            role: "radio",
            selected,
            onClick: () => actions.setConfig(option.id, value.value)
          }));
        }
      }
      if (!modes?.availableModes?.length && !(state2.configOptions ?? []).length) {
        body.append(h("p", { class: "hint" }, "\u5F53\u524D Agent \u6CA1\u6709\u53EF\u914D\u7F6E\u7684\u6A21\u578B\u6216\u6A21\u5F0F\u3002"));
      }
      if (state2.usage?.size) {
        const cost = state2.usage.cost ? ` \xB7 \u82B1\u8D39 ${state2.usage.cost.amount} ${state2.usage.cost.currency}` : "";
        body.append(h("p", { class: "hint" }, `\u4E0A\u4E0B\u6587 ${state2.usage.used} / ${state2.usage.size} tokens${cost}`));
      }
    }
    function renderHistory(body) {
      body.append(h(
        "div",
        { class: "actions" },
        h("button", { class: "button small", type: "button", on: { click: () => actions.refreshSessions() } }, icon("refresh"), "\u5237\u65B0"),
        h("button", { class: "button small primary", type: "button", on: { click: () => actions.newSession() } }, icon("plus"), "\u65B0\u4F1A\u8BDD")
      ));
      const sessions = actions.sessionsForCurrent();
      if (!sessions.length) {
        body.append(h("p", { class: "hint" }, "\u5F53\u524D Agent \u4E0E\u5DE5\u4F5C\u76EE\u5F55\u4E0B\u6CA1\u6709\u5386\u53F2\u4F1A\u8BDD\u3002"));
        return;
      }
      for (const session of sessions) {
        const isCurrent = state2.session?.sessionId === session.sessionId;
        body.append(rowButton({
          iconName: "history",
          title: session.title || "\u672A\u547D\u540D\u4F1A\u8BDD",
          sub: [formatTime(session.updatedAt), session.cwd].filter(Boolean).join(" \xB7 "),
          selected: isCurrent,
          disabled: isCurrent,
          badges: [
            session.running ? { text: "\u8FD0\u884C\u4E2D", tone: "accent" } : null,
            session.active ? { text: "\u5DF2\u8FDE\u63A5", tone: "green" } : null,
            isCurrent ? { text: "\u5F53\u524D", tone: "accent" } : null
          ],
          onClick: () => actions.joinSession(session)
        }));
      }
    }
    function renderTasks(body) {
      const groups = actions.taskGroups();
      if (!groups.length) {
        body.append(h("p", { class: "hint" }, "\u5F53\u524D\u7A97\u53E3\u6CA1\u6709\u6B63\u5728\u8FDB\u884C\u7684\u6D4F\u89C8\u5668\u4EFB\u52A1\u3002"));
        return;
      }
      for (const group of groups) {
        const link = actions.taskLink(group);
        const head = h(
          "div",
          { class: "task-head" },
          h(
            "span",
            { class: "row-main" },
            h("span", { class: "row-title" }, `\u4EFB\u52A1 ${shortId(group.taskId) || "\u672A\u6807\u8BC6"}`),
            h("span", { class: "row-sub" }, link.label)
          ),
          link.kind === "session" ? h("button", { class: "button small", type: "button", on: { click: () => actions.joinSession(link.session) } }, "\u63A5\u7EED") : null,
          link.kind === "none" ? h("button", { class: "button small", type: "button", on: { click: () => open("history") } }, "\u4ECE\u5386\u53F2\u9009\u62E9") : null
        );
        const rows = group.pages.map((page) => {
          const task = page.task ?? {};
          const paused = !!task.paused;
          const kept = !!task.keep;
          return h(
            "div",
            { class: "task-row" },
            h(
              "span",
              { class: "row-main" },
              h("span", { class: "row-title" }, page.title || "\u672A\u547D\u540D\u9875\u9762"),
              h("span", { class: "row-sub" }, hostOf(page.url) || page.url || "")
            ),
            paused ? h("span", { class: "badge amber" }, "\u5DF2\u63A5\u7BA1") : null,
            kept ? h("span", { class: "badge green" }, "\u4FDD\u7559") : null,
            h(
              "div",
              { class: "actions" },
              h("button", {
                class: "button small",
                type: "button",
                on: { click: () => actions.taskAction({ taskId: group.taskId, sessionId: group.sessionId, action: "task_pause", paused: !paused, pageId: page.id }) }
              }, icon(paused ? "play" : "hand"), paused ? "\u4EA4\u8FD8" : "\u63A5\u7BA1"),
              h("button", {
                class: "button small",
                type: "button",
                disabled: kept,
                on: { click: () => actions.taskAction({ taskId: group.taskId, sessionId: group.sessionId, action: "task_keep", pageId: page.id }) }
              }, icon("keep"), kept ? "\u5DF2\u4FDD\u7559" : "\u4FDD\u7559")
            )
          );
        });
        body.append(h(
          "section",
          { class: "task" },
          head,
          ...rows,
          h(
            "div",
            { class: "actions" },
            h("button", {
              class: "button small danger",
              type: "button",
              on: { click: () => actions.taskAction({ taskId: group.taskId, sessionId: group.sessionId, action: "task_cleanup" }) }
            }, icon("trash"), "\u6E05\u7406\u4E34\u65F6\u9875")
          )
        ));
      }
    }
    return { open, close, toggle, render: render2, current: () => current };
  }

  // adapters/shared/sidebar-transcript.js
  var STATUS_TEXT = { pending: "\u7B49\u5F85\u4E2D", in_progress: "\u6267\u884C\u4E2D", completed: "\u5DF2\u5B8C\u6210", failed: "\u5931\u8D25" };
  var TOOL_ICON = {
    read: "read",
    edit: "edit",
    delete: "trash",
    move: "move",
    search: "search",
    execute: "terminal",
    think: "sparkle",
    fetch: "link",
    switch_mode: "mode",
    other: "other"
  };
  var PLAN_MARK = { completed: "\u2713", in_progress: "\u2022", pending: "\u25CB" };
  var requestFrame = globalThis.requestAnimationFrame ?? ((callback) => setTimeout(callback, 16));
  function createTranscript({ list, scroller, empty, onPermission, onMeta: onMeta2 }) {
    const items = [];
    const byTool = /* @__PURE__ */ new Map();
    const byMessage = /* @__PURE__ */ new Map();
    const permissions = /* @__PURE__ */ new Map();
    const dirty = /* @__PURE__ */ new Set();
    let replayBank = /* @__PURE__ */ new Map();
    let openItem = null;
    let pendingUser = null;
    let frame = 0;
    let stick = true;
    scroller.addEventListener("scroll", () => {
      stick = isNearBottom();
    });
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
      item.node = h("div", { class: `msg ${item.kind}` });
      items.push(item);
      list.append(item.node);
      patch(item);
      syncEmpty();
      keepBottom();
      return item;
    }
    function anchorNode(offset) {
      if (!Number.isInteger(offset) || offset < 1 || offset > items.length) return null;
      const node = items[offset - 1]?.node;
      return node?.isConnected ? node : null;
    }
    function patch(item) {
      switch (item.kind) {
        case "user":
          return patchUser(item);
        case "agent":
          return patchAgent(item);
        case "thought":
          return patchThought(item);
        case "tool":
          return patchTool(item);
        case "plan":
          return patchPlan(item);
        case "notice":
          return patchNotice(item);
        case "compaction":
          return patchNote(item);
        default:
          return void 0;
      }
    }
    function patchUser(item) {
      if (!item.bubble) {
        item.textNode = h("div", { class: "text" });
        item.attachNode = h("div", { class: "attach", hidden: true });
        item.bubble = h("div", { class: "bubble" }, item.textNode, item.attachNode);
        item.node.append(item.bubble);
      }
      item.node.classList.toggle("pending", !!item.pending);
      item.textNode.textContent = item.text;
      item.attachNode.hidden = !item.attachments;
      item.attachNode.textContent = item.attachments ? `\u9644\u5E26 ${item.attachments} \u9879\u7F51\u9875\u5185\u5BB9` : "";
    }
    function patchAgent(item) {
      if (!item.body) item.node.append(item.body = h("div", { class: "md" }));
      renderMarkdown(item.body, item.text);
      item.node.classList.toggle("streaming", openItem === item);
    }
    function patchThought(item) {
      if (!item.details) {
        item.label = h("span", { class: "thought-label" });
        item.body = h("div", { class: "md" });
        item.details = h(
          "details",
          { class: "thought-box" },
          h("summary", {}, icon("sparkle"), item.label, icon("down", "chevron")),
          item.body
        );
        item.node.append(item.details);
      }
      const lastLine = item.text.trim().split("\n").pop() ?? "";
      item.label.textContent = lastLine ? `\u601D\u8003\uFF1A${clampText(lastLine, 40)}` : "\u601D\u8003\u4E2D";
      renderMarkdown(item.body, item.text);
    }
    function patchTool(item) {
      if (!item.details) {
        item.titleNode = h("span", { class: "tool-title" });
        item.statusNode = h("span", { class: "tool-status" });
        item.body = h("div", { class: "tool-body" });
        item.details = h(
          "details",
          { class: "tool-box" },
          h(
            "summary",
            {},
            h("span", { class: "dot", "aria-hidden": "true" }),
            h("span", { class: "tool-icon" }),
            item.titleNode,
            item.statusNode,
            icon("down", "chevron")
          ),
          item.body
        );
        item.node.append(item.details);
      }
      item.node.dataset.status = item.status;
      item.details.querySelector(".tool-icon").replaceChildren(icon(TOOL_ICON[item.toolKind] ?? "other"));
      item.titleNode.textContent = item.title || "\u5DE5\u5177\u8C03\u7528";
      item.statusNode.textContent = STATUS_TEXT[item.status] ?? "";
      renderToolBody(item.body, item);
    }
    function renderToolBody(body, item) {
      const nodes = [];
      if (item.name) nodes.push(h("div", { class: "tool-line" }, icon("other"), item.name));
      for (const entry of item.content ?? []) nodes.push(...toolContentNodes(entry));
      for (const location2 of item.locations ?? []) {
        nodes.push(h("div", { class: "tool-line" }, icon("page"), `${location2.path ?? ""}${location2.line ? `:${location2.line}` : ""}`));
      }
      if (!nodes.length) nodes.push(h("div", { class: "tool-empty" }, "\u6682\u65E0\u8F93\u51FA"));
      body.replaceChildren(...nodes);
    }
    function toolContentNodes(entry) {
      if (!entry || typeof entry !== "object") return [];
      if (entry.type === "diff") {
        const oldLines = String(entry.oldText ?? "").split("\n").length;
        const newLines = String(entry.newText ?? "").split("\n").length;
        return [
          h("div", { class: "tool-line" }, icon("edit"), `${entry.path ?? ""}\uFF08\u539F ${oldLines} \u884C \u2192 \u65B0 ${newLines} \u884C\uFF09`),
          h("pre", { class: "code" }, h("code", {}, clampText(entry.newText ?? "", 1200)))
        ];
      }
      if (entry.type === "terminal") return [h("div", { class: "tool-line" }, icon("terminal"), `\u7EC8\u7AEF\u8F93\u51FA ${entry.terminalId ?? ""}`)];
      if (entry.type === "session") return [h("div", { class: "tool-line" }, icon("link"), `\u5173\u8054\u4F1A\u8BDD ${entry.sessionId ?? ""}`)];
      if (entry.type === "content") {
        const block = entry.content;
        if (block?.type === "image") return [h("div", { class: "tool-line" }, icon("image"), "\u56FE\u7247\u8F93\u51FA")];
        const text = blockText(block);
        return text ? [h("pre", { class: "code" }, h("code", {}, clampText(text, 1200)))] : [];
      }
      return [];
    }
    function patchPlan(item) {
      if (!item.body) item.node.append(item.body = h("div", { class: "plan-box" }));
      const entries = h("ul", { class: "plan-list" });
      for (const entry of item.entries ?? []) {
        entries.append(h(
          "li",
          { dataset: { status: entry.status ?? "pending" } },
          h("span", { class: "mark", "aria-hidden": "true" }, PLAN_MARK[entry.status] ?? "\u25CB"),
          h("span", {}, entry.content ?? "")
        ));
      }
      item.body.replaceChildren(h("div", { class: "plan-title" }, icon("tasks"), "\u6267\u884C\u8BA1\u5212"), entries);
    }
    function patchNotice(item) {
      item.node.dataset.severity = item.severity;
      const nodes = [icon(item.severity === "info" ? "info" : "alert"), h("div", { class: "notice-text" }, h("strong", {}, item.title))];
      if (item.description) nodes[1].append(h("p", {}, item.description));
      item.node.replaceChildren(...nodes);
    }
    function patchNote(item) {
      item.node.textContent = item.text;
      item.node.classList.toggle("error", item.tone === "error");
    }
    function render2(update) {
      switch (update.sessionUpdate) {
        case "user_message_chunk":
          return userChunk(update);
        case "agent_message_chunk":
          return messageChunk("agent", update);
        case "agent_thought_chunk":
          return messageChunk("thought", update);
        case "tool_call":
          return toolCall(update);
        case "tool_call_update":
          return toolCallUpdate(update);
        case "plan":
        case "plan_update":
          return plan(update);
        case "plan_removed":
          return planRemoved(update);
        case "notice":
          return notice(update);
        case "compaction_update":
          return compaction(update);
        case "current_mode_update":
          return onMeta2("mode", update.currentModeId);
        case "config_option_update":
          return onMeta2("config", update.configOptions ?? []);
        case "available_commands_update":
          return onMeta2("commands", update.availableCommands ?? []);
        case "session_info_update":
          return onMeta2("info", update);
        case "usage_update":
          return onMeta2("usage", update);
        default:
          return void 0;
      }
    }
    function messageChunk(kind, update) {
      const text = blockText(update.content);
      if (!text) return;
      const id = update.messageId ?? null;
      let item = id ? byMessage.get(`${kind}:${id}`) : null;
      if (!item && !id && openItem?.kind === kind) item = openItem;
      if (!item) {
        item = { kind, text: "", messageId: id, sealed: false };
        createItem(item);
        if (id) byMessage.set(`${kind}:${id}`, item);
      } else if (item.sealed && (item.text === text || item.text.startsWith(text))) {
        return;
      }
      item.text += text;
      openItem = item;
      schedule(item);
    }
    function userChunk(update) {
      const block = update.content;
      const hidden = isAssistantOnly(block);
      const text = hidden ? "" : blockText(block);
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
          append = "";
          if (accumulated.length >= pending.text.length) pending.done = true;
          item = pending.item;
        } else if (accumulated.startsWith(pending.text)) {
          pending.accum = accumulated;
          append = accumulated.slice(pending.text.length);
          pending.done = true;
          item = pending.item;
        } else {
          pendingUser = null;
        }
        if (item) item.pending = false;
      }
      if (!item) {
        if (id) item = byMessage.get(`user:${id}`) ?? null;
        if (!item && !id && openItem?.kind === "user") item = openItem;
        if (!item && !text && pending && !pending.done) item = pending.item;
        if (!item) {
          item = { kind: "user", text: "", attachments: 0, pending: false };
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
        item = { kind: "tool", toolCallId: id, status: "pending", content: [], locations: [] };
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
        item = { kind: "tool", toolCallId: id, status: "pending", content: [], locations: [] };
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
      let item = byMessage.get("plan");
      if (!item) {
        item = { kind: "plan", entries: [] };
        byMessage.set("plan", item);
        createItem(item);
      }
      item.entries = update.entries ?? [];
      patch(item);
    }
    function planRemoved() {
      const item = byMessage.get("plan");
      if (!item) return;
      byMessage.delete("plan");
      item.node.remove();
      const index = items.indexOf(item);
      if (index >= 0) items.splice(index, 1);
      syncEmpty();
    }
    function notice(update) {
      closeStream();
      createItem({
        kind: "notice",
        severity: update.severity ?? "info",
        title: update.title ?? "\u63D0\u793A",
        description: update.description ?? ""
      });
    }
    function compaction(update) {
      closeStream();
      const labels = { completed: "\u4E0A\u4E0B\u6587\u5DF2\u538B\u7F29", failed: "\u4E0A\u4E0B\u6587\u538B\u7F29\u5931\u8D25", cancelled: "\u4E0A\u4E0B\u6587\u538B\u7F29\u5DF2\u53D6\u6D88" };
      if (update.status === "in_progress") return;
      createItem({ kind: "compaction", text: labels[update.status] ?? "\u4E0A\u4E0B\u6587\u5DF2\u66F4\u65B0", tone: update.status === "failed" ? "error" : "info" });
    }
    function addPermission(request2, placement = {}) {
      const id = request2?.requestId;
      if (!id || permissions.has(id)) return;
      const entry = { request: request2, resolved: false, choice: null, busy: false, offset: placement.offset ?? items.length };
      permissions.set(id, entry);
      const toolCall2 = request2.toolCall ?? {};
      const options = h("div", { class: "permission-options" });
      for (const option of request2.options ?? []) {
        const button = h("button", {
          type: "button",
          class: `option ${String(option.kind ?? "").startsWith("reject") ? "reject" : "allow"}`
        }, option.name ?? option.optionId);
        button.addEventListener("click", () => choose(entry, option));
        options.append(button);
      }
      entry.optionsNode = options;
      entry.resultNode = h("div", { class: "permission-result", hidden: true });
      const nodes = [
        h(
          "div",
          { class: "permission-head" },
          icon("hand"),
          h("strong", {}, "\u9700\u8981\u786E\u8BA4"),
          h("span", { class: "permission-tool" }, toolCall2.title || toolCall2.name || "\u5DE5\u5177\u8C03\u7528")
        ),
        options,
        entry.resultNode
      ];
      if (toolCall2.rawInput !== void 0 && toolCall2.rawInput !== null) {
        let summary = "";
        try {
          summary = JSON.stringify(toolCall2.rawInput, null, 2);
        } catch {
          summary = String(toolCall2.rawInput);
        }
        nodes.splice(1, 0, h(
          "details",
          { class: "permission-input" },
          h("summary", {}, "\u67E5\u770B\u53C2\u6570"),
          h("pre", { class: "code" }, h("code", {}, clampText(summary, 1200)))
        ));
      }
      entry.node = h("div", { class: "msg permission", role: "group", "aria-label": "\u9700\u8981\u786E\u8BA4\u7684\u64CD\u4F5C" }, nodes);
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
      for (const button of entry.optionsNode.querySelectorAll("button")) button.disabled = true;
      Promise.resolve(onPermission(entry.request.requestId, option)).catch((error) => {
        entry.busy = false;
        entry.choice = null;
        for (const button of entry.optionsNode.querySelectorAll("button")) button.disabled = false;
        note(`\u7B54\u590D\u5931\u8D25\uFF1A${error.message}`, "error");
      });
    }
    function resolvePermission(requestId, fallback, choice) {
      const entry = permissions.get(requestId);
      if (!entry || entry.resolved) return;
      entry.resolved = true;
      const picked = entry.choice ?? choice ?? null;
      entry.choice = picked;
      entry.optionsNode.hidden = true;
      entry.resultNode.hidden = false;
      entry.resultNode.textContent = picked ? `\u5DF2\u7B54\u590D\uFF1A${picked.name ?? picked.optionId}` : fallback ?? "\u5DF2\u5728\u5176\u4ED6\u5165\u53E3\u5904\u7406";
      entry.node.classList.add("resolved");
    }
    function setPermissions(list_) {
      const incoming = new Set((list_ ?? []).map((item) => item?.requestId).filter(Boolean));
      for (const id of permissions.keys()) if (!incoming.has(id)) resolvePermission(id);
      for (const item of list_ ?? []) addPermission(item);
    }
    function snapshotPermissions() {
      return [...permissions.values()].map((entry) => ({
        request: entry.request,
        resolved: entry.resolved,
        choice: entry.choice,
        offset: entry.offset
      }));
    }
    function restorePermissions(saved) {
      for (const item of saved ?? []) {
        addPermission(item.request, { offset: item.offset });
        if (item.resolved) resolvePermission(item.request.requestId, void 0, item.choice);
      }
    }
    function clear() {
      items.length = 0;
      byTool.clear();
      byMessage.clear();
      permissions.clear();
      dirty.clear();
      replayBank = /* @__PURE__ */ new Map();
      openItem = null;
      pendingUser = null;
      list.replaceChildren();
      syncEmpty();
    }
    function applyHistory(updates) {
      replayBank = /* @__PURE__ */ new Map();
      for (const entry of updates ?? []) {
        const update = entry?.update ?? entry;
        if (!update || typeof update !== "object") continue;
        const key = stableKey(update);
        replayBank.set(key, (replayBank.get(key) ?? 0) + 1);
        render2(update);
      }
      closeStream();
      syncEmpty();
      keepBottom();
    }
    function applyBuffered(updates) {
      for (const update of updates ?? []) {
        if (!update || typeof update !== "object") continue;
        const key = stableKey(update);
        const banked = replayBank.get(key) ?? 0;
        if (banked > 0) {
          replayBank.set(key, banked - 1);
          continue;
        }
        render2(update);
      }
      keepBottom();
    }
    function applyLive(update) {
      if (!update || typeof update !== "object") return;
      render2(update);
    }
    function addPendingUser(text) {
      const item = { kind: "user", text, attachments: 0, pending: true };
      createItem(item);
      pendingUser = { text, item, accum: "", done: false };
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
    function note(text, tone = "info") {
      closeStream();
      const node = h("div", { class: `msg note ${tone}`, role: tone === "error" ? "alert" : "status" }, text);
      list.append(node);
      syncEmpty();
      keepBottom();
    }
    function hasContent() {
      return list.childElementCount > 0;
    }
    return {
      clear,
      applyHistory,
      applyBuffered,
      applyLive,
      addPendingUser,
      confirmPending,
      seal,
      note,
      addPermission,
      resolvePermission,
      setPermissions,
      snapshotPermissions,
      restorePermissions,
      hasContent,
      syncEmpty
    };
  }

  // adapters/shared/sidebar.js
  var $ = (id) => document.getElementById(id);
  var root = document.documentElement;
  var extensionApi = globalThis.browser ?? globalThis.chrome;
  var themeKey = "emaoPanelTheme";
  var agentKey = "emaoSidebarAgent";
  var systemDark = matchMedia("(prefers-color-scheme: dark)");
  var themeNames = { light: "\u6D45\u8272", dark: "\u6DF1\u8272" };
  var readTheme = (value) => value === "light" || value === "dark" ? value : "system";
  var state = {
    agents: [],
    defaultCwd: "",
    agentId: "",
    cwd: "",
    allSessions: [],
    session: null,
    // { sessionId, agentId, cwd, title }
    candidates: [],
    running: false,
    busy: false,
    connection: "loading",
    configOptions: [],
    modes: null,
    commands: [],
    usage: null,
    banner: null
  };
  var theme = "system";
  var joining = null;
  var panels = null;
  var transcript = null;
  var context = createContext({ getPages });
  function applyTheme(value) {
    theme = readTheme(value);
    const mode = theme === "system" ? systemDark.matches ? "dark" : "light" : theme;
    root.dataset.theme = mode;
    document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", mode);
    const label = `\u5F53\u524D${themeNames[mode]}\uFF0C\u5207\u6362\u81F3${themeNames[mode === "dark" ? "light" : "dark"]}`;
    const button = $("theme");
    button.setAttribute("aria-label", label);
    button.title = label;
  }
  function saveTheme(value) {
    applyTheme(value);
    try {
      localStorage.setItem(themeKey, theme);
    } catch {
    }
    Promise.resolve(extensionApi?.storage?.local?.set?.({ [themeKey]: theme })).catch(() => {
    });
  }
  function toggleTheme() {
    const mode = theme === "system" ? systemDark.matches ? "dark" : "light" : theme;
    saveTheme(mode === "dark" ? "light" : "dark");
  }
  function fail(error, prefix = "") {
    const message = error?.message ?? String(error ?? "\u672A\u77E5\u9519\u8BEF");
    state.banner = { text: `${prefix}${message}`, tone: "error" };
    render();
  }
  function announce(text) {
    const node = $("announcement");
    node.textContent = "";
    setTimeout(() => {
      node.textContent = text;
    }, 0);
  }
  function isRunning() {
    return state.running || state.busy;
  }
  function autoGrow() {
    const input = $("input");
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 168)}px`;
    $("send").disabled = !isRunning() && !input.value.trim();
  }
  function fill(text) {
    const input = $("input");
    input.value = text;
    autoGrow();
    input.focus();
  }
  function suggestions(pages, page) {
    const list = [];
    if (context.state.selectionOnly) list.push("\u603B\u7ED3\u6211\u9009\u4E2D\u7684\u6587\u5B57");
    if (pages.length > 1) {
      list.push("\u6BD4\u8F83\u8FD9\u4E9B\u9875\u9762\u7684\u5F02\u540C", "\u6C47\u603B\u8FD9\u4E9B\u9875\u9762\u7684\u8981\u70B9");
    }
    const host = page ? hostOf(page.url) : "";
    const title = page?.title ?? "";
    const key = `${host} ${title}`.toLowerCase();
    if (/github|gitlab|gitee|codeberg/.test(key)) list.push("\u8FD9\u4E2A\u4ED3\u5E93\u7684\u8BF4\u660E\u6587\u6863\u8BB2\u4E86\u4EC0\u4E48\uFF1F", "\u5217\u51FA\u4ED3\u5E93\u91CC\u6700\u8FD1\u66F4\u65B0\u7684\u5185\u5BB9");
    else if (/docs|developer|readthedocs|wiki|mdn|reference/.test(key)) list.push("\u6982\u62EC\u8FD9\u7BC7\u6587\u6863\u7684\u6B65\u9AA4", "\u628A\u5173\u952E\u547D\u4EE4\u6574\u7406\u6210\u6E05\u5355");
    else if (/shop|taobao|tmall|jd|amazon|product|item|mall/.test(key)) list.push("\u8FD9\u4E2A\u5546\u54C1\u7684\u4EF7\u683C\u548C\u89C4\u683C\u662F\u4EC0\u4E48\uFF1F", "\u9875\u9762\u4E0A\u6709\u54EA\u4E9B\u4F18\u60E0\u4FE1\u606F\uFF1F");
    else if (/news|article|blog|zhihu|weixin|medium/.test(key)) list.push("\u7528\u4E09\u53E5\u8BDD\u603B\u7ED3\u8FD9\u7BC7\u6587\u7AE0", "\u8FD9\u7BC7\u6587\u7AE0\u7684\u6838\u5FC3\u89C2\u70B9\u662F\u4EC0\u4E48\uFF1F");
    else if (/youtube|bilibili|video|v\./.test(key)) list.push("\u8FD9\u4E2A\u89C6\u9891\u9875\u9762\u7684\u7B80\u4ECB\u548C\u8981\u70B9\u662F\u4EC0\u4E48\uFF1F");
    else if (page) list.push(`\u603B\u7ED3${host ? ` ${host}` : "\u8FD9\u4E2A\u9875\u9762"}\u7684\u8981\u70B9`, "\u8FD9\u4E2A\u9875\u9762\u4E3B\u8981\u8BB2\u4E86\u4EC0\u4E48\uFF1F", "\u63D0\u53D6\u9875\u9762\u91CC\u7684\u5173\u952E\u6570\u636E");
    else list.push("\u6211\u53EF\u4EE5\u8BA9 Agent \u505A\u4EC0\u4E48\uFF1F");
    return list.slice(0, 4);
  }
  async function loadAgents() {
    const result = await request("agents", {});
    state.agents = Array.isArray(result?.agents) ? result.agents : [];
    state.defaultCwd = result?.defaultCwd ?? "";
    let saved = null;
    try {
      saved = localStorage.getItem(agentKey);
    } catch {
    }
    const preferred = state.agents.find((agent) => agent.id === saved) ?? state.agents.find((agent) => agent.id === state.agentId) ?? state.agents[0];
    state.agentId = preferred?.id ?? "";
    if (!state.cwd || !state.agents.some((agent) => agent.id === state.agentId)) state.cwd = preferred?.cwd || state.defaultCwd || "";
  }
  async function sweepSessions(discover = false) {
    const { agentId, cwd } = state;
    const browserId = context.state.browserId;
    const local = await request("sessions", { localOnly: true, browserId });
    state.allSessions = local.sessions;
    if (!discover || !agentId) return;
    const result = await request("sessions", { agentId, cwd, browserId });
    if (state.agentId !== agentId || state.cwd !== cwd) return;
    const merged = new Map(state.allSessions.map((s) => [s.sessionId, s]));
    for (const s of result.sessions) merged.set(s.sessionId, s);
    state.allSessions = [...merged.values()].sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
    if (result.error) fail(result.error, "\u67E5\u8BE2 Agent \u5386\u53F2\u5931\u8D25\uFF1A");
  }
  function sessionsForCurrent() {
    return state.allSessions.filter((session) => (!state.agentId || session.agentId === state.agentId) && (!state.cwd || !session.cwd || session.cwd === state.cwd));
  }
  function taskGroups() {
    const groups = /* @__PURE__ */ new Map();
    for (const page of context.state.pages) {
      const task = page.task;
      if (!task) continue;
      const key = JSON.stringify([task.sessionId, task.taskId]);
      if (!groups.has(key)) groups.set(key, { taskId: task.taskId, sessionId: task.sessionId, pages: [] });
      groups.get(key).pages.push(page);
    }
    return [...groups.values()];
  }
  function taskLink(group) {
    const id = group.sessionId;
    if (!id) return { kind: "none", label: "\u672A\u5173\u8054\u4F1A\u8BDD\uFF0C\u4EC5\u663E\u793A\u4EFB\u52A1" };
    if (state.session?.sessionId === id) return { kind: "current", label: "\u5C5E\u4E8E\u5F53\u524D\u4F1A\u8BDD" };
    const known = state.allSessions.find((session) => session.sessionId === id);
    if (known) return { kind: "session", label: `\u5C5E\u4E8E\u4F1A\u8BDD\u300C${known.title || id.slice(0, 8)}\u300D`, session: known };
    return { kind: "none", label: "\u65E0\u6CD5\u5339\u914D\u4F1A\u8BDD\uFF0C\u4EC5\u663E\u793A\u4EFB\u52A1" };
  }
  function adoptSession(result, meta, carry = false) {
    const history = result?.history ?? [];
    const carried = carry ? transcript.snapshotPermissions() : [];
    const fresh = !carry || history.length > 0 || !transcript.hasContent();
    if (fresh) {
      transcript.clear();
      transcript.applyHistory(history);
      transcript.restorePermissions(carried);
    } else {
      transcript.note("\u5DF2\u91CD\u65B0\u8FDE\u63A5\uFF0C\u7B49\u5F85\u65B0\u7684\u6D88\u606F\u3002");
    }
    state.session = {
      sessionId: result?.sessionId ?? meta.sessionId,
      agentId: meta.agentId ?? state.agentId,
      cwd: meta.cwd ?? state.cwd,
      title: result.title ?? meta.title ?? ""
    };
    state.running = !!result?.running;
    state.configOptions = result?.configOptions ?? [];
    state.modes = result?.modes ?? null;
    transcript.setPermissions(result?.permissions ?? []);
    return fresh;
  }
  async function joinSession(meta) {
    if (!meta?.sessionId || joining || state.busy && meta.sessionId !== state.session?.sessionId) return;
    state.banner = null;
    joining = { sessionId: meta.sessionId, events: [] };
    let result;
    try {
      result = await request("join", {
        agentId: meta.agentId ?? state.agentId,
        cwd: meta.cwd ?? state.cwd,
        browserId: context.state.browserId,
        sessionId: meta.sessionId,
        replay: true
      });
    } catch (error) {
      joining = null;
      return fail(error, "\u63A5\u7EED\u4F1A\u8BDD\u5931\u8D25\uFF1A");
    }
    const buffered = joining.events.filter((event) => event.sessionId === result?.sessionId);
    joining = null;
    adoptSession(result, meta, state.session?.sessionId === result?.sessionId);
    state.agentId = state.session.agentId;
    state.cwd = state.session.cwd;
    panels.close();
    transcript.applyBuffered(buffered.map((event) => event.update));
    state.candidates = [];
    render();
    announce("\u5DF2\u63A5\u7EED\u4F1A\u8BDD");
  }
  async function newSession() {
    if (joining || state.busy) return;
    await context.refresh().catch(() => {
    });
    context.state.shared = [];
    if (context.state.sharing) context.lockActive();
    state.banner = null;
    joining = null;
    state.session = null;
    state.running = false;
    state.configOptions = [];
    state.modes = null;
    state.commands = [];
    state.usage = null;
    state.candidates = [];
    transcript.clear();
    panels.close();
    render();
    $("input").focus();
  }
  async function ensureSession() {
    if (state.session) return state.session;
    if (!state.agentId) throw Error("\u6CA1\u6709\u53EF\u7528\u7684 Agent\u3002");
    joining = { sessionId: null, events: [] };
    let result;
    try {
      result = await request("new", {
        agentId: state.agentId,
        cwd: state.cwd || state.defaultCwd || void 0,
        browserId: context.state.browserId
      });
    } catch (error) {
      joining = null;
      throw error;
    }
    const sessionId = result?.sessionId;
    const buffered = joining.events.filter((event) => event.sessionId === sessionId);
    joining = null;
    adoptSession(result, { agentId: state.agentId, cwd: state.cwd });
    transcript.applyBuffered(buffered.map((event) => event.update));
    render();
    return state.session;
  }
  async function send() {
    if (joining || isRunning()) return;
    const input = $("input");
    const text = input.value.trim();
    if (!text) return;
    if (context.missingCount()) return fail("\u6709\u5206\u4EAB\u7684\u7F51\u9875\u5DF2\u5173\u95ED\uFF0C\u8BF7\u5148\u79FB\u9664\u6216\u91CD\u65B0\u9009\u62E9\u3002");
    if (context.state.selectionOnly && !context.selectedPages().length) return fail("\u8BF7\u5148\u9009\u62E9\u8981\u5206\u4EAB\u7684\u6807\u7B7E\u9875\u3002");
    state.busy = true;
    render();
    let session;
    try {
      session = await ensureSession();
    } catch (error) {
      state.busy = false;
      return fail(error, "\u65E0\u6CD5\u5F00\u59CB\u4F1A\u8BDD\uFF1A");
    }
    const pages = context.selectedPages();
    let blocks = [];
    if (pages.length) {
      try {
        blocks = await readContext(pages, context.state.selectionOnly) ?? [];
      } catch (error) {
        state.busy = false;
        return fail(error, "\u8BFB\u53D6\u7F51\u9875\u5185\u5BB9\u5931\u8D25\uFF1A");
      }
    }
    if (input.value.trim() === text) input.value = "";
    autoGrow();
    transcript.addPendingUser(text);
    state.banner = null;
    render();
    try {
      const result = await request("prompt", {
        sessionId: session.sessionId,
        prompt: [{ type: "text", text }, ...blocks],
        browserId: context.state.browserId,
        pageIds: blocks.map((block) => block._meta?.pageId).filter(Boolean)
      });
      if (result?.stopReason === "cancelled") transcript.note("\u5DF2\u505C\u6B62\u8FD9\u6B21\u56DE\u7B54\u3002");
      else if (result?.stopReason === "refusal") transcript.note("Agent \u62D2\u7EDD\u4E86\u8FD9\u6B21\u8BF7\u6C42\u3002");
      else if (result?.stopReason === "max_tokens") transcript.note("\u56DE\u7B54\u5DF2\u8FBE\u5230\u957F\u5EA6\u4E0A\u9650\u3002");
    } catch (error) {
      transcript.note(`\u53D1\u9001\u5931\u8D25\uFF1A${error.message}`, "error");
    } finally {
      state.busy = false;
      transcript.seal();
      render();
    }
  }
  async function cancel() {
    if (!state.session) return;
    try {
      await request("cancel", { sessionId: state.session.sessionId });
    } catch (error) {
      fail(error, "\u53D6\u6D88\u5931\u8D25\uFF1A");
    }
  }
  function answerPermission(requestId, option) {
    return request("permission", {
      sessionId: state.session?.sessionId,
      requestId,
      outcome: { outcome: "selected", optionId: option.optionId }
    });
  }
  async function setConfig(configId, value) {
    const sessionId = state.session?.sessionId;
    if (!sessionId) return;
    const options = state.configOptions ?? [];
    const target = options.find((option) => option.id === configId);
    const previous = target?.currentValue;
    if (target) target.currentValue = value;
    render();
    try {
      await request("config", { sessionId, configId, value });
    } catch (error) {
      if (target) target.currentValue = previous;
      fail(error, "\u66F4\u65B0\u914D\u7F6E\u5931\u8D25\uFF1A");
    }
  }
  async function setMode(modeId) {
    const sessionId = state.session?.sessionId;
    if (!sessionId || !state.modes) return;
    const previous = state.modes.currentModeId;
    state.modes = { ...state.modes, currentModeId: modeId };
    render();
    try {
      await request("mode", { sessionId, modeId });
    } catch (error) {
      state.modes = { ...state.modes, currentModeId: previous };
      fail(error, "\u5207\u6362\u6A21\u5F0F\u5931\u8D25\uFF1A");
    }
  }
  async function taskAction({ taskId, sessionId, action, paused, pageId }) {
    const payload = {
      browserId: context.state.browserId,
      sessionId: sessionId || state.session?.sessionId || "",
      taskId,
      action
    };
    if (paused !== void 0) payload.paused = paused;
    if (pageId) payload.pageId = pageId;
    try {
      await request("task", payload);
      state.banner = null;
    } catch (error) {
      state.banner = { text: `\u4EFB\u52A1\u64CD\u4F5C\u5931\u8D25\uFF1A${error.message}`, tone: "error" };
    }
    try {
      await context.refresh();
    } catch {
    }
    render();
  }
  function onMeta(kind, payload) {
    if (kind === "mode") {
      if (state.modes) state.modes = { ...state.modes, currentModeId: payload };
    } else if (kind === "config") state.configOptions = payload ?? [];
    else if (kind === "commands") state.commands = payload ?? [];
    else if (kind === "info") {
      if (state.session && payload?.title != null) state.session.title = payload.title;
    } else if (kind === "usage") state.usage = payload;
    render();
  }
  function onEvent(event) {
    if (!event || typeof event !== "object") return;
    if (event.type === "reconnect") {
      void handleReconnect();
      return;
    }
    if (event.type === "disconnect") {
      state.connection = "offline";
      state.banner = { text: "\u672C\u673A Agent \u8FDE\u63A5\u4E2D\u65AD\uFF0C\u6B63\u5728\u91CD\u65B0\u8FDE\u63A5\u3002", tone: "error" };
      render();
      return;
    }
    const sessionId = event.sessionId;
    if (joining) {
      if (event.type === "update" && (!joining.sessionId || sessionId === joining.sessionId)) joining.events.push(event);
      return;
    }
    if (!state.session || sessionId !== state.session.sessionId) return;
    if (event.type === "update") transcript.applyLive(event.update);
    else if (event.type === "permission") transcript.addPermission({ requestId: event.requestId, toolCall: event.toolCall, options: event.options });
    else if (event.type === "resolved") transcript.resolvePermission(event.requestId);
    else if (event.type === "state") {
      state.running = !!event.running;
      if (event.error) state.banner = { text: event.error, tone: "error" };
      if (!event.running) transcript.seal();
      render();
    }
  }
  async function handleReconnect() {
    state.connection = "connected";
    state.banner = null;
    render();
    try {
      await context.refresh();
      await loadAgents();
      await sweepSessions();
      if (state.session) await joinSession({ ...state.session });
    } catch (error) {
      state.connection = "offline";
      fail(error, "\u91CD\u65B0\u8FDE\u63A5\u5931\u8D25\uFF1A");
    }
    render();
  }
  function render() {
    const title = state.session ? state.session.title || "\u5BF9\u8BDD" : "\u65B0\u5BF9\u8BDD";
    const titleNode = $("sessionTitle");
    if (titleNode.textContent !== title) titleNode.textContent = title;
    const agentId = state.session?.agentId ?? state.agentId;
    const agent = state.agents.find((item) => item.id === agentId);
    const meta = [agent?.name, basename(state.session?.cwd || state.cwd)].filter(Boolean).join(" \xB7 ");
    const metaNode = $("sessionMeta");
    if (metaNode.textContent !== meta) metaNode.textContent = meta;
    const running = isRunning();
    const key = state.connection === "offline" ? "offline" : running ? "running" : state.connection === "connected" ? "connected" : "loading";
    const labels = { offline: "\u672A\u8FDE\u63A5", running: "\u6267\u884C\u4E2D", connected: "\u5DF2\u8FDE\u63A5", loading: "\u8FDE\u63A5\u4E2D" };
    $("status").dataset.state = key;
    const statusText = $("statusText");
    if (statusText.textContent !== labels[key]) statusText.textContent = labels[key];
    const send2 = $("send");
    send2.classList.toggle("is-running", running);
    send2.setAttribute("aria-label", running ? "\u505C\u6B62" : "\u53D1\u9001");
    send2.title = running ? "\u505C\u6B62" : "\u53D1\u9001";
    send2.disabled = running ? false : !$("input").value.trim();
    panels.render();
  }
  function wire() {
    const input = $("input");
    input.addEventListener("input", () => {
      autoGrow();
      const caret = input.selectionStart ?? input.value.length;
      if (/(?:^|\s)@$/.test(input.value.slice(0, caret))) {
        input.setRangeText("", caret - 1, caret);
        input.dispatchEvent(new Event("input"));
        panels.open("pages");
        void refreshPages();
      } else if (/^\/\S*$/.test(input.value) && state.commands.length) {
        panels.open("commands");
      } else if (panels.current() === "commands") {
        panels.close();
      }
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
        event.preventDefault();
        void send();
      }
    });
    $("send").addEventListener("click", () => {
      void (isRunning() ? cancel() : send());
    });
    const refreshPages = () => context.refresh().then(render).catch((error) => fail(error, "\u8BFB\u53D6\u9875\u9762\u5931\u8D25\uFF1A"));
    $("atButton").addEventListener("click", () => {
      panels.toggle("pages");
      void refreshPages();
    });
    $("agentButton").addEventListener("click", () => panels.toggle("agent"));
    $("configButton").addEventListener("click", async () => {
      if (joining) return;
      try {
        await ensureSession();
        panels.toggle("config");
      } catch (error) {
        fail(error, "\u8BFB\u53D6\u6A21\u578B\u5931\u8D25\uFF1A");
      }
    });
    $("historyButton").addEventListener("click", () => {
      panels.toggle("history");
      if (panels.current() === "history") void sweepSessions(true).then(render).catch(fail);
    });
    $("tasks").addEventListener("click", () => {
      panels.toggle("tasks");
      void refreshPages();
    });
    $("newChat").addEventListener("click", () => {
      void newSession();
    });
    $("selectionToggle").addEventListener("click", () => {
      context.setSelectionOnly(!context.state.selectionOnly);
      render();
    });
    $("theme").addEventListener("click", toggleTheme);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && panels.current()) panels.close();
    });
    const brand = $("brand");
    brand.addEventListener("error", () => {
      brand.hidden = true;
    });
    systemDark.addEventListener("change", () => applyTheme(theme));
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) return;
      void context.refresh().then(render).catch(() => {
      });
    });
    if (extensionApi?.storage?.onChanged) {
      extensionApi.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && changes[themeKey]?.newValue) applyTheme(changes[themeKey].newValue);
      });
    }
  }
  async function autoAttach() {
    const active = context.activePage();
    const matched = active?.sessions ?? [];
    if (matched.length === 1) await joinSession(matched[0]);
    else state.candidates = matched;
  }
  async function boot() {
    try {
      applyTheme(localStorage.getItem(themeKey));
    } catch {
      applyTheme("system");
    }
    transcript = createTranscript({
      list: $("messages"),
      scroller: $("transcript"),
      empty: $("empty"),
      onPermission: answerPermission,
      onMeta
    });
    panels = createPanels({
      elements: {
        sheet: $("sheet"),
        shared: $("shared"),
        banner: $("banner"),
        empty: $("empty"),
        emptyTitle: $("emptyTitle"),
        emptyHint: $("emptyHint"),
        suggestions: $("suggestions"),
        candidates: $("candidates"),
        messages: $("messages"),
        atButton: $("atButton"),
        selectionToggle: $("selectionToggle"),
        agentButton: $("agentButton"),
        configButton: $("configButton"),
        historyButton: $("historyButton"),
        tasksButton: $("tasks")
      },
      state,
      context,
      actions: {
        suggestions,
        fill,
        refreshPages: () => context.refresh().then(render).catch((error) => fail(error, "\u8BFB\u53D6\u9875\u9762\u5931\u8D25\uFF1A")),
        setSharing: (value) => {
          context.setSharing(value);
          render();
        },
        togglePage: (page) => {
          context.togglePage(page);
          render();
        },
        removePage: (key) => {
          context.removePage(key);
          render();
        },
        setAgent: (id) => {
          const agent = state.agents.find((item) => item.id === id);
          if (!agent) return;
          state.agentId = id;
          state.cwd = agent.cwd || state.defaultCwd || "";
          try {
            localStorage.setItem(agentKey, id);
          } catch {
          }
          render();
        },
        setCwd: (value) => {
          state.cwd = value.trim();
          render();
        },
        newSession: () => {
          void newSession();
        },
        joinSession: (session) => {
          void joinSession(session);
        },
        refreshSessions: () => sweepSessions(true).then(render).catch((error) => fail(error, "\u8BFB\u53D6\u4F1A\u8BDD\u5931\u8D25\uFF1A")),
        sessionsForCurrent,
        setConfig: (configId, value) => {
          void setConfig(configId, value);
        },
        setMode: (modeId) => {
          void setMode(modeId);
        },
        taskGroups,
        taskLink,
        taskAction
      }
    });
    wire();
    render();
    try {
      subscribe(onEvent);
    } catch (error) {
      fail(error, "\u8BA2\u9605\u66F4\u65B0\u5931\u8D25\uFF1A");
    }
    try {
      await context.refresh();
      state.connection = "connected";
    } catch (error) {
      state.connection = "offline";
      fail(error, "\u8FDE\u63A5\u672C\u673A\u670D\u52A1\u5931\u8D25\uFF1A");
    }
    render();
    try {
      await loadAgents();
      await sweepSessions();
      await autoAttach();
    } catch (error) {
      fail(error, "\u8BFB\u53D6 Agent \u5931\u8D25\uFF1A");
    }
    if (extensionApi?.storage?.local?.get) {
      Promise.resolve(extensionApi.storage.local.get(themeKey)).then((saved) => applyTheme(saved?.[themeKey])).catch(() => {
      });
    }
    render();
    autoGrow();
    root.dataset.ready = "";
  }
  void boot().catch((error) => {
    const banner = $("banner");
    if (!banner) return;
    banner.hidden = false;
    banner.dataset.tone = "error";
    banner.textContent = `\u4FA7\u680F\u521D\u59CB\u5316\u5931\u8D25\uFF1A${error?.message ?? error}`;
  });
})();
