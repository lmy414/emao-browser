(() => {
  // adapters/shared/agent-options.js
  function enabledAgents(agents, disabledIds) {
    const disabled = new Set(Array.isArray(disabledIds) ? disabledIds : []);
    return agents.filter((agent) => !disabled.has(agent.id));
  }
  function categoryOf(option) {
    if (option.category) return option.category;
    const id = String(option.id ?? "");
    if (/^(effort|reasoning[_-]?(effort|level)?|thought[_-]?level|variant)$/i.test(id)) return "thought_level";
    if (/^model(Id)?$/i.test(id)) return "model";
    if (/^(session[_-]?)?mode$/i.test(id)) return "mode";
    return id;
  }
  function choices(option) {
    if (!option) return [];
    if (option.type === "boolean") return [{ value: true, name: "\u5F00\u542F" }, { value: false, name: "\u5173\u95ED" }];
    if (!Array.isArray(option.options)) return [];
    const seen = /* @__PURE__ */ new Set();
    return option.options.flatMap((group) => Array.isArray(group?.options) ? group.options.map((o) => ({ ...o, group: group.name })) : [group]).filter((item) => {
      if (item?.value == null || item.value === "" || seen.has(item.value)) return false;
      seen.add(item.value);
      return true;
    });
  }

  // adapters/shared/theme.js
  var key = "emaoPanelTheme";
  var normalize = (value) => value === "light" || value === "dark" ? value : "system";
  var names = { light: "\u6D45\u8272", dark: "\u6DF1\u8272" };
  var opposite = (mode) => mode === "dark" ? "light" : "dark";
  function createTheme(api) {
    const browserDark = matchMedia("(prefers-color-scheme: dark)");
    const scheme = document.querySelector('meta[name="color-scheme"]');
    let choice = "system", button, group;
    let writes = Promise.resolve(), pending = 0;
    function mode() {
      return choice === "system" ? browserDark.matches ? "dark" : "light" : choice;
    }
    function render() {
      const current = mode();
      document.documentElement.dataset.theme = current;
      if (scheme) scheme.content = current;
      if (!button) return;
      const label = `${choice === "system" ? "\u8DDF\u968F\u6D4F\u89C8\u5668\uFF0C" : ""}\u5F53\u524D${names[current]}\uFF0C\u5207\u6362\u81F3${names[opposite(current)]}`;
      button.title = label;
      button.setAttribute("aria-label", label);
      const radios = [...group.querySelectorAll('input[type="radio"]')];
      const index = radios.findIndex((input) => input.value === choice);
      radios[index].checked = true;
      group.style.setProperty("--index", String(index));
    }
    function apply(value) {
      choice = normalize(value);
      try {
        localStorage.setItem(key, choice);
      } catch {
      }
      render();
    }
    try {
      choice = normalize(localStorage.getItem(key));
    } catch {
    }
    render();
    browserDark.addEventListener("change", render);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) render();
    });
    api?.storage?.onChanged?.addListener((changes, area) => {
      if (area === "local" && changes[key] && !pending) apply(changes[key].newValue);
    });
    const ready = api?.storage?.local?.get(key).then((saved) => {
      if (!pending) apply(saved[key]);
    }).catch(() => {
    }) ?? Promise.resolve();
    function bindControls(segments, onResult) {
      button = document.getElementById("theme");
      group = segments;
      render();
      function save(value) {
        apply(value);
        pending++;
        writes = writes.then(async () => {
          if (!api?.storage?.local) throw Error("\u6B64\u9875\u9762\u9700\u8981\u5728 Mori \u6269\u5C55\u5185\u6253\u5F00\u3002");
          await api.storage.local.set({ [key]: value });
        }).then(() => onResult(), (error) => onResult(error)).finally(() => {
          pending--;
        });
      }
      button.addEventListener("click", () => save(opposite(mode())));
      group.addEventListener("change", (event) => {
        if (event.target.checked) save(event.target.value);
      });
    }
    return { ready, bindControls };
  }

  // adapters/shared/options.js
  (() => {
    const api = globalThis.browser ?? globalThis.chrome;
    const root = document.documentElement;
    const $ = (id) => document.getElementById(id);
    const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
    const hasApi = Boolean(api?.storage?.local && api?.runtime?.sendMessage);
    function h(tag, props, ...children) {
      const node = document.createElement(tag);
      for (const [key2, value] of Object.entries(props ?? {})) {
        if (value === void 0 || value === null || value === false) continue;
        if (key2 === "class") node.className = value;
        else if (key2 === "text") node.textContent = value;
        else if (key2 === "on") for (const [name, handler] of Object.entries(value)) node.addEventListener(name, handler);
        else node.setAttribute(key2, value === true ? "" : String(value));
      }
      for (const child of children.flat()) if (child !== null && child !== void 0 && child !== false) node.append(child);
      return MoriTone.control(node);
    }
    function icon(paths) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      for (const d of paths) {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", d);
        svg.append(path);
      }
      return svg;
    }
    const CHECK = ["m5 12 4 4L19 6"];
    const ALERT = ["M10.3 4 3 17.2A2 2 0 0 0 4.7 20h14.6a2 2 0 0 0 1.7-2.8L13.7 4a2 2 0 0 0-3.4 0z", "M12 9.5v4m0 3h.01"];
    const setText = (node, text) => {
      if (node && node.textContent !== text) node.textContent = text;
    };
    function showMessage(node, tone, text) {
      node.dataset.tone = tone;
      node.textContent = text;
      node.hidden = false;
    }
    function syncSegment(container) {
      if (!container) return;
      const inputs = [...container.querySelectorAll('input[type="radio"]')];
      const index = inputs.findIndex((input) => input.checked);
      container.style.setProperty("--index", String(index < 0 ? 0 : index));
      const pill = container.querySelector(".segment-pill");
      if (pill) pill.hidden = index < 0;
    }
    let dismissToast;
    function toast(text, tone = "ok") {
      dismissToast?.();
      dismissToast = MoriTone.toneToast(text, {
        variant: tone === "error" ? "destructive" : "default",
        duration: tone === "error" ? 4500 : 1800,
        dismissLabel: "\u5173\u95ED\u63D0\u793A"
      });
    }
    const theme = createTheme(api);
    const PREF_KEYS = ["emaoDefaultAgent", "emaoDisabledAgents", "emaoDefaults", "emaoCatalogs", "emaoToolDisplay", "emaoFontSize", "emaoDensity", "emaoSharePage"];
    const DEFAULT_FIELDS = ["model", "thought_level", "mode"];
    const TOOL_DISPLAY_TEXT = { auto: "\u5B8C\u6210\u540E\u81EA\u52A8\u6536\u8D77", expanded: "\u59CB\u7EC8\u5C55\u5F00", collapsed: "\u59CB\u7EC8\u6536\u8D77" };
    let storedPrefs = {};
    const prefs = { defaultAgent: "", defaults: /* @__PURE__ */ Object.create(null), catalogs: /* @__PURE__ */ Object.create(null), fontSize: null, toolDisplay: "auto", density: "normal", sharePage: true };
    function normalizeMap(value, normalize2) {
      const result = /* @__PURE__ */ Object.create(null);
      if (!value || typeof value !== "object" || Array.isArray(value)) return result;
      for (const [key2, entry] of Object.entries(value)) {
        if (!key2 || !entry || typeof entry !== "object" || Array.isArray(entry)) continue;
        result[key2] = normalize2(entry);
      }
      return result;
    }
    const validDefault = (value) => typeof value === "string" && value !== "" || typeof value === "boolean" || typeof value === "number" && Number.isFinite(value);
    function normalizeDefaults(value) {
      return normalizeMap(value, (entry) => Object.fromEntries(
        DEFAULT_FIELDS.filter((field) => validDefault(entry[field])).map((field) => [field, entry[field]])
      ));
    }
    function normalizeCatalogs(value) {
      const result = /* @__PURE__ */ Object.create(null);
      if (!value || typeof value !== "object" || Array.isArray(value)) return result;
      for (const [key2, entry] of Object.entries(value)) if (key2 && Array.isArray(entry)) result[key2] = entry;
      return result;
    }
    function readPrefs(stored) {
      prefs.defaultAgent = typeof stored.emaoDefaultAgent === "string" ? stored.emaoDefaultAgent : "";
      prefs.disabledAgents = Array.isArray(stored.emaoDisabledAgents) ? stored.emaoDisabledAgents : [];
      prefs.defaults = normalizeDefaults(stored.emaoDefaults);
      prefs.catalogs = normalizeCatalogs(stored.emaoCatalogs);
      prefs.fontSize = Number.isInteger(stored.emaoFontSize) && stored.emaoFontSize >= 13 && stored.emaoFontSize <= 18 ? stored.emaoFontSize : null;
      prefs.toolDisplay = ["auto", "expanded", "collapsed"].includes(stored.emaoToolDisplay) ? stored.emaoToolDisplay : "auto";
      prefs.density = stored.emaoDensity === "compact" ? "compact" : "normal";
      prefs.sharePage = typeof stored.emaoSharePage === "boolean" ? stored.emaoSharePage : true;
    }
    async function storageGet(keys) {
      if (!hasApi) return {};
      const result = await api.storage.local.get(keys);
      return result && typeof result === "object" ? result : {};
    }
    async function loadPrefs() {
      try {
        storedPrefs = await storageGet(PREF_KEYS);
      } catch (error) {
        toast(`\u8BFB\u53D6\u8BBE\u7F6E\u5931\u8D25\uFF1A${error.message}`, "error");
        return;
      }
      readPrefs(storedPrefs);
      renderPrefs();
      renderAgents();
      renderDefaults();
      renderDiagnostics();
    }
    function onStorageChanged(changes, area) {
      if (area !== "local") return;
      let changed = false;
      for (const [key2, change] of Object.entries(changes)) {
        if (!PREF_KEYS.includes(key2) || JSON.stringify(storedPrefs[key2]) === JSON.stringify(change.newValue)) continue;
        if (change.newValue === void 0) delete storedPrefs[key2];
        else storedPrefs[key2] = change.newValue;
        changed = true;
      }
      if (!changed) return;
      readPrefs(storedPrefs);
      renderPrefs();
      renderAgents();
      renderDefaults();
      renderDiagnostics();
    }
    let prefQueue = Promise.resolve();
    function applyOwnWrite(values) {
      for (const [key2, value] of Object.entries(values)) {
        if (value === void 0) delete storedPrefs[key2];
        else storedPrefs[key2] = value;
      }
      readPrefs(storedPrefs);
      renderPrefs();
      renderAgents();
      renderDefaults();
      renderDiagnostics();
    }
    const unsupported = () => Error("\u6B64\u9875\u9762\u9700\u8981\u5728 Mori \u6269\u5C55\u5185\u6253\u5F00\u3002");
    function commitPref(key2, value, label) {
      const task = prefQueue.then(async () => {
        if (!hasApi) throw unsupported();
        if (value === void 0) await api.storage.local.remove(key2);
        else await api.storage.local.set({ [key2]: value });
      });
      prefQueue = task.catch(() => {
      });
      return task.then(() => {
        applyOwnWrite({ [key2]: value });
        toast(`\u5DF2\u4FDD\u5B58\uFF1A${label}`);
      }, (error) => {
        renderPrefs();
        renderAgents();
        renderDefaults();
        toast(`\u4FDD\u5B58\u5931\u8D25\uFF1A${error.message}`, "error");
      });
    }
    function commitDefaults(agentId, changes, label) {
      if (!ID.test(agentId)) return Promise.resolve();
      const task = prefQueue.then(async () => {
        if (!hasApi) throw unsupported();
        const next = { ...normalizeDefaults((await storageGet("emaoDefaults")).emaoDefaults) };
        const entry = { ...next[agentId] ?? {} };
        for (const [field, value] of Object.entries(changes)) {
          if (value === void 0) delete entry[field];
          else entry[field] = value;
        }
        if (Object.keys(entry).length) next[agentId] = entry;
        else delete next[agentId];
        await api.storage.local.set({ emaoDefaults: next });
        return next;
      });
      prefQueue = task.catch(() => {
      });
      return task.then((next) => {
        applyOwnWrite({ emaoDefaults: next });
        toast(`\u5DF2\u4FDD\u5B58\uFF1A${label}`);
      }, (error) => {
        renderDefaults();
        toast(`\u4FDD\u5B58\u5931\u8D25\uFF1A${error.message}`, "error");
      });
    }
    let settingsBox;
    let switches = [];
    let radios = [];
    let prefix;
    let pause;
    let connect;
    let copy;
    let resetDialog;
    let tabs = [];
    let sections = [];
    let status = null;
    let actionError = "";
    let pausedPending = false;
    let settingsQueue = Promise.resolve();
    let settingsRevision = 0;
    let pendingSettings = 0;
    let statusRequest = 0;
    let copyTimer = 0;
    let spinTimer = 0;
    let resetTimer = 0;
    const send = async (type, params) => {
      let response;
      try {
        response = await api.runtime.sendMessage({ type, ...params });
      } catch (error) {
        throw Error(`\u6269\u5C55\u540E\u53F0\u672A\u54CD\u5E94\uFF1A${error.message}`);
      }
      if (response?.error) throw Error(response.error);
      return response;
    };
    const normalizePrefix = (value) => Array.from(String(value ?? "").trim()).slice(0, 12).join("").trimEnd() || "AI";
    function renderErrors() {
      const message = actionError || status?.lastError || "";
      for (const node of [$("lastError"), $("connError")]) {
        setText(node, message);
        node.hidden = !message;
      }
    }
    function renderStatus(value) {
      status = value;
      const key2 = value.paused ? "paused" : value.connected ? "connected" : "offline";
      const text = { paused: "\u5DF2\u6682\u505C", connected: "\u5DF2\u8FDE\u63A5", offline: "\u672A\u8FDE\u63A5" }[key2];
      const pill = $("status");
      pill.dataset.state = key2;
      pill.title = text;
      pill.setAttribute("aria-label", text);
      setText($("statusText"), text);
      const version = value.version ? `v${value.version}` : "";
      setText($("meta"), ["\u8BBE\u7F6E", value.browserName, version].filter(Boolean).join(" \xB7 "));
      const id = value.browserId || "";
      setText($("browserId"), id || "\u2014");
      $("browserId").title = id;
      copy.disabled = !id;
      setText($("connBrowser"), value.browserName || "\u2014");
      setText($("connVersion"), version || "\u2014");
      $("identitiesRow").hidden = !["firefox", "camoufox"].includes(value.adapter);
      setText($("identities"), String(value.identitiesCount ?? 0));
      setText($("connPaused"), value.paused ? "\u5DF2\u6682\u505C" : "\u6B63\u5E38");
      const conn = $("connState");
      conn.dataset.state = key2;
      setText(conn, text);
      const automation = $("automationState");
      automation.dataset.state = key2;
      setText(automation, { paused: "\u7F51\u9875\u64CD\u4F5C\u5DF2\u6682\u505C", connected: "\u7F51\u9875\u64CD\u4F5C\u6B63\u5E38", offline: "\u672A\u8FDE\u63A5" }[key2]);
      setText($("automationHintText"), {
        paused: "\u7F51\u9875\u64CD\u4F5C\u5DF2\u6682\u505C\uFF0CAgent \u7684\u9875\u9762\u64CD\u4F5C\u4F1A\u7B49\u5F85\u4F60\u6062\u590D\u3002",
        connected: "\u6682\u505C\u540E\uFF0C\u6240\u6709 Agent \u7684\u7F51\u9875\u64CD\u4F5C\u7ACB\u5373\u505C\u6B62\uFF0C\u76F4\u5230\u4F60\u6062\u590D\u3002",
        offline: "\u672A\u8FDE\u63A5\u5230\u672C\u673A\u670D\u52A1\uFF0C\u6682\u65F6\u65E0\u6CD5\u6682\u505C\u6216\u6062\u590D\u3002"
      }[key2]);
      $("toConnection").hidden = key2 !== "offline";
      setText(pause, value.paused ? "\u6062\u590D\u7F51\u9875\u64CD\u4F5C" : "\u6682\u505C\u7F51\u9875\u64CD\u4F5C");
      pause.disabled = pausedPending || !value.settings;
      renderErrors();
      renderFeatures(value.features);
      const names2 = Array.isArray(value.capabilities) ? [.../* @__PURE__ */ new Set(["browsers", "batch", ...value.capabilities])] : [];
      $("toolList").hidden = !names2.length;
      setText($("toolNames"), names2.join(" \xB7 "));
      renderDiagnostics();
    }
    function renderSettings(settings) {
      $("taskIdleMinutes").value = String(settings.taskIdleMinutes ?? 15);
      MoriTone.syncSelect($("taskIdleMinutes"));
      for (const input of switches) input.checked = Boolean(settings[input.id]);
      for (const input of radios) input.checked = String(settings[input.name]) === input.value;
      if (document.activeElement !== prefix) prefix.value = settings.groupPrefix ?? "";
      for (const segments of settingsBox.querySelectorAll(".segments")) syncSegment(segments);
      settingsBox.disabled = false;
    }
    async function refresh() {
      const request = ++statusRequest;
      const revision = settingsRevision;
      try {
        const value = await send("status");
        if (!value?.settings) throw Error("\u6269\u5C55\u540E\u53F0\u672A\u8FD4\u56DE\u8BBE\u7F6E\u3002");
        if (request !== statusRequest) return;
        renderStatus(value);
        if (!pendingSettings && revision === settingsRevision) renderSettings(value.settings);
      } catch (error) {
        if (request === statusRequest) renderStatus({ ...status, connected: false, lastError: error.message });
      }
    }
    function writeSettings(type, params) {
      const revision = ++settingsRevision;
      pendingSettings++;
      const write = settingsQueue.then(async () => {
        const result = await send(type, params);
        if (!result?.settings) throw Error("\u6269\u5C55\u540E\u53F0\u672A\u4FDD\u5B58\u8BBE\u7F6E\u3002");
        if (revision === settingsRevision) renderSettings(result.settings);
        actionError = "";
        return true;
      }).catch((error) => {
        actionError = error.message;
        return false;
      }).finally(() => {
        pendingSettings--;
        renderErrors();
      });
      settingsQueue = write;
      return write;
    }
    const save = (key2, value) => writeSettings("setSettings", { settings: { [key2]: value } });
    function wireAutomation() {
      $("taskIdleMinutes").addEventListener("change", (event) => {
        void save("taskIdleMinutes", Number(event.target.value));
      });
      for (const input of switches) input.addEventListener("change", () => {
        void save(input.id, input.checked);
      });
      for (const input of radios) input.addEventListener("change", () => {
        if (input.checked) void save(input.name, input.name === "defaultNewTabFront" ? input.value === "true" : input.value);
      });
      const savePrefix = () => {
        if (Array.from(prefix.value.trim()).length > 12) prefix.value = normalizePrefix(prefix.value);
        void save("groupPrefix", prefix.value);
      };
      prefix.addEventListener("input", (event) => {
        if (!event.isComposing) savePrefix();
      });
      prefix.addEventListener("compositionend", savePrefix);
      prefix.addEventListener("blur", () => {
        prefix.value = normalizePrefix(prefix.value);
      });
      $("reset").addEventListener("click", () => {
        resetDialog.returnValue = "";
        resetDialog.showModal();
      });
      resetDialog.addEventListener("close", async () => {
        if (resetDialog.returnValue !== "reset" || !await writeSettings("resetSettings")) return;
        clearTimeout(resetTimer);
        $("resetFeedback").textContent = "\u5DF2\u8FD8\u539F";
        resetTimer = setTimeout(() => {
          $("resetFeedback").textContent = "";
        }, 1800);
      });
      pause.addEventListener("click", async () => {
        pausedPending = pause.disabled = true;
        try {
          await send("setPaused", { paused: !status?.paused });
          actionError = "";
        } catch (error) {
          actionError = error.message;
        } finally {
          pausedPending = false;
          await refresh();
        }
      });
      connect.addEventListener("click", async () => {
        clearTimeout(spinTimer);
        connect.classList.add("spinning");
        spinTimer = setTimeout(() => connect.classList.remove("spinning"), 500);
        try {
          await send("reconnect");
          actionError = "";
        } catch (error) {
          actionError = error.message;
        }
        await refresh();
      });
      copy.addEventListener("click", async () => {
        if (!status?.browserId) return;
        try {
          await navigator.clipboard.writeText(status.browserId);
          clearTimeout(copyTimer);
          copy.classList.add("copied");
          toast("\u5DF2\u590D\u5236\u6D4F\u89C8\u5668 ID");
          copyTimer = setTimeout(() => copy.classList.remove("copied"), 1200);
        } catch (error) {
          toast(`\u590D\u5236\u5931\u8D25\uFF1A${error.message}`, "error");
        }
      });
      $("copyDiagnostics").addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(diagnosticsText());
          toast("\u5DF2\u590D\u5236\u8BCA\u65AD\u4FE1\u606F");
        } catch {
          toast("\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u9009\u62E9\u4E0B\u65B9\u6587\u672C\u590D\u5236\u3002", "error");
        }
      });
      $("openAgent").addEventListener("click", async () => {
        try {
          if (api?.sidebarAction?.open) await api.sidebarAction.open();
          else if (api?.sidePanel?.open) await api.sidePanel.open({ windowId: (await api.windows.getCurrent()).id });
          else throw Error("\u5F53\u524D\u6D4F\u89C8\u5668\u672A\u63D0\u4F9B\u4FA7\u680F\u3002");
        } catch (error) {
          toast(`\u65E0\u6CD5\u6253\u5F00\u4FA7\u680F\uFF1A${error.message}`, "error");
        }
      });
      $("toConnection").addEventListener("click", () => selectTab("connection", true));
    }
    const FEATURES = [
      ["tabGroups", "\u6807\u7B7E\u5206\u7EC4", "\u628A Agent \u64CD\u4F5C\u7684\u9875\u9762\u5F52\u5165\u540C\u4E00\u4E2A\u6807\u7B7E\u7EC4"],
      ["overlay", "\u64CD\u4F5C\u8F68\u8FF9", "\u5728\u9875\u9762\u4E0A\u663E\u793A\u865A\u62DF\u9F20\u6807\u4E0E\u64CD\u4F5C\u8FC7\u7A0B"],
      ["taskTabs", "\u4EFB\u52A1\u9875", "\u533A\u5206 Agent \u7684\u4EFB\u52A1\u9875\u4E0E\u7528\u6237\u539F\u6709\u9875\u9762"]
    ];
    let featuresKey = "";
    function renderFeatures(features) {
      const known = features && typeof features === "object" && !Array.isArray(features) ? features : null;
      const key2 = JSON.stringify(known);
      if (key2 === featuresKey) return;
      featuresKey = key2;
      $("featureList").replaceChildren(...FEATURES.map(([name, title, sub]) => {
        const [label, tone] = !known ? ["\u8BFB\u53D6\u4E2D", ""] : known[name] ? ["\u53EF\u7528", "green"] : ["\u4E0D\u53EF\u7528", ""];
        return h(
          "li",
          {},
          h("span", { class: "row-text" }, h("span", { class: "row-title" }, title), h("span", { class: "row-sub" }, sub)),
          h("span", { class: `badge ${tone}` }, label)
        );
      }));
    }
    function diagnosticsText() {
      const agentsText = agents.loading ? "\u8BFB\u53D6\u4E2D" : agents.error ? "\u8BFB\u53D6\u5931\u8D25" : String(agents.list.length);
      return [
        "Mori \u8BCA\u65AD",
        `\u6269\u5C55\u7248\u672C\uFF1A${status?.version || "\u2014"}`,
        `\u6D4F\u89C8\u5668\uFF1A${status?.browserName || "\u2014"}`,
        `\u9002\u914D\u5668\uFF1A${status?.adapter || "\u2014"}`,
        `\u8FDE\u63A5\uFF1A${!status ? "\u8BFB\u53D6\u4E2D" : status.connected ? "\u5DF2\u8FDE\u63A5" : "\u672A\u8FDE\u63A5"}`,
        `\u6D4F\u89C8\u5668 ID\uFF1A${status?.browserId || "\u2014"}`,
        `\u7F51\u9875\u64CD\u4F5C\uFF1A${status?.paused ? "\u5DF2\u6682\u505C" : "\u6B63\u5E38"}`,
        `\u5DF2\u63A5\u5165 Agent\uFF1A${agentsText}`,
        `\u9ED8\u8BA4 Agent\uFF1A${resolveDefaultsAgent() || "\u65E0\u53EF\u7528 Agent"}`,
        `\u6700\u8FD1\u9519\u8BEF\uFF1A${actionError || status?.lastError || "\u65E0"}`
      ].join("\n");
    }
    function renderDiagnostics() {
      setText($("diagnostics"), diagnosticsText());
    }
    const agents = { list: [], loading: true, error: "", unavailable: false, tests: /* @__PURE__ */ new Map() };
    const registry = { items: [], loading: false, error: "", searched: false, page: 0 };
    const PAGE_SIZE = 4;
    const available = () => enabledAgents(agents.list, prefs.disabledAgents);
    function setEnabled(id, enabled) {
      const task = prefQueue.then(async () => {
        const current = await storageGet(["emaoDisabledAgents", "emaoDefaultAgent"]);
        const disabled = new Set(Array.isArray(current.emaoDisabledAgents) ? current.emaoDisabledAgents : []);
        if (enabled) disabled.delete(id);
        else disabled.add(id);
        const next = { emaoDisabledAgents: [...disabled] };
        if (!enabled && current.emaoDefaultAgent === id) {
          next.emaoDefaultAgent = agents.list.find((a) => !disabled.has(a.id))?.id ?? "";
        }
        await api.storage.local.set(next);
        return next;
      });
      prefQueue = task.catch(() => {
      });
      return task.then((next) => {
        applyOwnWrite(next);
        toast(`${enabled ? "\u5DF2\u542F\u7528" : "\u5DF2\u505C\u7528"} ${agentLabel(id)}`);
      }, (error) => {
        renderAgents();
        toast(`\u4FDD\u5B58\u5931\u8D25\uFF1A${error.message}`, "error");
      });
    }
    async function manage(operation, params = {}) {
      if (!hasApi) throw unsupported();
      let result;
      try {
        result = await api.runtime.sendNativeMessage("com.emaostudio.browser", { action: "manage_agents", operation, ...params });
      } catch (error) {
        const failure = Error(`\u65E0\u6CD5\u8FDE\u63A5\u672C\u673A\u670D\u52A1\uFF1A${error.message}`);
        failure.unavailable = true;
        throw failure;
      }
      if (!result || typeof result !== "object") throw Error("\u672C\u673A\u670D\u52A1\u6CA1\u6709\u8FD4\u56DE\u7ED3\u679C\u3002");
      if (!result.ok) throw Error(result.error || "\u672C\u673A\u670D\u52A1\u6267\u884C\u5931\u8D25\u3002");
      return result;
    }
    let mcpLaunch;
    function renderMcp() {
      if (!mcpLaunch) return;
      const { command, args } = mcpLaunch;
      const format = $("mcpFormat").value;
      const json = (value) => JSON.stringify(value, null, 2);
      const configs = {
        json: json({ mcpServers: { "emao-browser": { command, args } } }),
        codex: `[mcp_servers.emao-browser]
command = ${JSON.stringify(command)}
args = ${JSON.stringify(args)}`,
        opencode: json({ mcp: { "emao-browser": { type: "local", command: [command, ...args] } } }),
        vscode: json({ servers: { "emao-browser": { type: "stdio", command, args } } })
      };
      setText($("mcpConfig"), configs[format]);
      $("copyMcp").disabled = false;
      showMessage($("mcpHint"), "info", "\u914D\u7F6E\u4F7F\u7528\u672C\u673A\u8DEF\u5F84\uFF0C\u53EA\u5728\u8FD9\u53F0\u7535\u8111\u4E0A\u751F\u6548\u3002");
    }
    async function detectMcp() {
      if ($("refreshMcp").disabled) return;
      $("refreshMcp").disabled = $("copyMcp").disabled = true;
      $("mcpConfig").hidden = true;
      mcpLaunch = null;
      showMessage($("mcpHint"), "info", "\u6B63\u5728\u8BFB\u53D6\u672C\u673A\u670D\u52A1\u8DEF\u5F84\u2026");
      try {
        const result = await manage("mcpConfig");
        if (!result.command || !Array.isArray(result.args)) throw Error("\u672C\u673A\u670D\u52A1\u672A\u8FD4\u56DE\u542F\u52A8\u53C2\u6570\u3002");
        mcpLaunch = result;
        $("mcpConfig").hidden = false;
        renderMcp();
      } catch (error) {
        showMessage($("mcpHint"), "error", `\u8BF7\u5B89\u88C5\u6216\u66F4\u65B0 Mori \u672C\u673A\u670D\u52A1\u540E\u91CD\u65B0\u68C0\u6D4B\u3002${error.message}`);
      } finally {
        $("refreshMcp").disabled = false;
      }
    }
    const quote = (value) => /[\s"']/.test(value) ? `"${value.replace(/"/g, '\\"')}"` : value;
    const formatCommand = (command, args = []) => [command, ...args].filter(Boolean).map(quote).join(" ");
    const cli = (...parts) => parts.filter(Boolean).map(quote).join(" ");
    function normalizeAgent(raw) {
      if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || !ID.test(raw.id)) return null;
      return {
        id: raw.id,
        name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : raw.id,
        command: typeof raw.command === "string" ? raw.command : "",
        args: Array.isArray(raw.args) ? raw.args.filter((arg) => typeof arg === "string") : [],
        description: typeof raw.description === "string" ? raw.description : "",
        removable: raw.removable === true
      };
    }
    function normalizeRegistryEntry(raw) {
      if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || !ID.test(raw.id)) return null;
      const text = (value) => typeof value === "string" ? value : "";
      return {
        id: raw.id,
        name: text(raw.name).trim() || raw.id,
        version: text(raw.version),
        description: text(raw.description),
        distribution: Array.isArray(raw.distribution) ? raw.distribution.filter((item) => typeof item === "string") : [],
        installable: raw.installable === true,
        package: text(raw.package),
        hint: text(raw.hint)
      };
    }
    async function loadAgents() {
      agents.loading = true;
      agents.error = "";
      agents.unavailable = false;
      $("refreshAgents").disabled = true;
      renderAgents();
      renderDefaults();
      try {
        const result = await manage("list");
        agents.detected = result.detected || [];
        const seen = /* @__PURE__ */ new Set();
        agents.list = [];
        for (const raw of Array.isArray(result.agents) ? result.agents : []) {
          const agent = normalizeAgent(raw);
          if (!agent || seen.has(agent.id.toLowerCase())) continue;
          seen.add(agent.id.toLowerCase());
          agents.list.push(agent);
        }
        for (const id of [...agents.tests.keys()]) if (!agents.list.some((agent) => agent.id === id)) agents.tests.delete(id);
      } catch (error) {
        agents.list = [];
        agents.detected = [];
        agents.error = error.message;
        agents.unavailable = error.unavailable === true;
      }
      agents.loading = false;
      $("refreshAgents").disabled = false;
      renderAgents();
      renderDefaults();
      renderRegistry();
      renderDiagnostics();
    }
    const CAPABILITY_LABELS = {
      loadSession: "\u63A5\u7EED\u4F1A\u8BDD",
      "sessionCapabilities.list": "\u4F1A\u8BDD\u5217\u8868",
      "sessionCapabilities.resume": "\u6062\u590D\u4F1A\u8BDD",
      "promptCapabilities.image": "\u56FE\u7247\u8F93\u5165",
      "promptCapabilities.audio": "\u97F3\u9891\u8F93\u5165",
      "promptCapabilities.embeddedContext": "\u5185\u5D4C\u4E0A\u4E0B\u6587",
      "mcpCapabilities.http": "MCP HTTP",
      "mcpCapabilities.sse": "MCP SSE"
    };
    function describeCapabilities(value) {
      if (Array.isArray(value)) return value.filter((item) => typeof item === "string" && item).slice(0, 12);
      if (!value || typeof value !== "object") return [];
      const found = [];
      const walk = (node, prefix2, depth) => {
        if (depth > 3) return;
        for (const [key2, item] of Object.entries(node)) {
          const path = prefix2 ? `${prefix2}.${key2}` : key2;
          if (item && typeof item === "object" && !Array.isArray(item)) {
            if (Object.keys(item).length) walk(item, path, depth + 1);
            else found.push(CAPABILITY_LABELS[path] ?? path);
          } else if (item !== false && item !== null && item !== void 0) found.push(CAPABILITY_LABELS[path] ?? path);
        }
      };
      walk(value, "", 0);
      return [...new Set(found)].slice(0, 12);
    }
    const authMethodName = (method) => (typeof method === "string" ? method : method?.name || method?.id || "").trim();
    function testResult(test) {
      if (test.loading) return h("p", { class: "result", role: "status" }, "\u6B63\u5728\u6D4B\u8BD5 ACP \u8FDE\u63A5\u2026");
      if (test.error) {
        return h(
          "div",
          { class: "result", "data-tone": "error", role: "status" },
          h("div", { class: "result-head" }, icon(ALERT), h("strong", {}, "\u8FDE\u63A5\u5931\u8D25")),
          h("p", {}, test.error)
        );
      }
      const capabilities = describeCapabilities(test.capabilities);
      const methods = (Array.isArray(test.authMethods) ? test.authMethods : []).map(authMethodName).filter(Boolean);
      return h(
        "div",
        { class: "result", "data-tone": "ok", role: "status" },
        h("div", { class: "result-head" }, icon(CHECK), h("strong", {}, "ACP \u8FDE\u63A5\u6210\u529F")),
        capabilities.length ? h("ul", { class: "chips" }, capabilities.map((item) => h("li", { class: "chip" }, item))) : h("p", {}, "Agent \u6CA1\u6709\u62A5\u544A\u989D\u5916\u80FD\u529B\u3002"),
        h("p", {}, methods.length ? `Agent \u58F0\u660E\u7684\u767B\u5F55\u65B9\u5F0F\uFF1A${methods.join("\u3001")}\u3002` : "Agent \u6CA1\u6709\u58F0\u660E\u767B\u5F55\u65B9\u5F0F\u3002"),
        h("p", { class: "result-note" }, "\u6D4B\u8BD5\u53EA\u9A8C\u8BC1 ACP \u8FDE\u63A5\uFF0C\u4E0D\u4EE3\u8868\u5DF2\u767B\u5F55\u3002")
      );
    }
    function agentRow(agent) {
      const enabled = !prefs.disabledAgents?.includes(agent.id);
      const isDefault = enabled && prefs.defaultAgent === agent.id;
      const test = agents.tests.get(agent.id);
      const command = formatCommand(agent.command, agent.args);
      return h(
        "li",
        { class: "item", "data-agent": agent.id, "data-enabled": String(enabled) },
        h(
          "div",
          { class: "item-main" },
          h(
            "div",
            { class: "item-title" },
            h("span", { class: "item-name" }, agent.name),
            isDefault ? h("span", { class: "badge accent" }, "\u9ED8\u8BA4") : null,
            agent.removable ? null : h("span", { class: "badge", title: "\u7531\u672C\u673A PATH \u81EA\u52A8\u53D1\u73B0\uFF0C\u4E0D\u5728 agents.json \u4E2D" }, "\u81EA\u52A8\u53D1\u73B0")
          ),
          h("div", { class: "item-sub", title: command }, agent.description || agent.id)
        ),
        h(
          "div",
          { class: "actions item-actions" },
          !enabled || isDefault ? null : h("button", { class: "button small", type: "button", on: { click: () => {
            void commitPref("emaoDefaultAgent", agent.id, "\u9ED8\u8BA4 Agent");
          } } }, "\u8BBE\u4E3A\u9ED8\u8BA4"),
          h("button", { class: "button small", type: "button", disabled: test?.loading === true, on: { click: () => {
            void testAgent(agent);
          } } }, test?.loading ? "\u6D4B\u8BD5\u4E2D\u2026" : "\u6D4B\u8BD5\u8FDE\u63A5"),
          agent.removable ? h("button", { class: "button small danger", type: "button", on: { click: () => confirmRemove(agent) } }, "\u79FB\u9664") : null,
          h("label", { class: "switch" }, h("input", {
            type: "checkbox",
            role: "switch",
            "aria-label": `\u542F\u7528 ${agent.name}`,
            checked: enabled,
            on: { change: (e) => void setEnabled(agent.id, e.target.checked) }
          }), h("span", { class: "switch-track", "aria-hidden": "true" }))
        ),
        test ? testResult(test) : null
      );
    }
    function renderAgents() {
      const list = $("agentList");
      $("enabledCount").textContent = agents.loading ? "\u6B63\u5728\u626B\u63CF\u672C\u673A\u2026" : `\u5DF2\u542F\u7528 ${available().length} / ${agents.list.length} \u4E2A\uFF0C\u505C\u7528\u540E\u4ECD\u4FDD\u7559\u4F1A\u8BDD\u548C\u914D\u7F6E\u3002`;
      $("suggestAgents").replaceChildren(...[["codex-acp", "Codex"], ["claude-acp", "Claude Code"], ["pi-acp", "Pi"]].filter(([id2]) => agents.detected?.includes(id2) && !installedAgent(id2)).map(([id2, name]) => h(
        "li",
        { class: "item" },
        h("div", { class: "item-main" }, h("strong", {}, name), h("p", { class: "item-desc" }, "\u5DF2\u68C0\u6D4B\u5230 CLI\uFF0C\u9700\u5B89\u88C5 ACP \u9002\u914D\u5668")),
        h("button", { class: "button small", type: "button", disabled: agents.loading || agents.unavailable, on: { click: async () => {
          try {
            const entry = (await manage("registry", { query: id2 })).agents.find((a) => a.id === id2);
            if (!entry?.installable) throw Error(entry?.hint || "\u6682\u65F6\u65E0\u6CD5\u5B89\u88C5\u6B64\u9002\u914D\u5668");
            confirmInstall(entry, $("agentMessage"));
          } catch (error) {
            showMessage($("agentMessage"), "error", error.message);
          }
        } } }, "\u63A5\u5165\u5E76\u542F\u7528")
      )));
      const retry = () => h("button", { class: "button small", type: "button", on: { click: () => {
        void loadAgents();
      } } }, "\u91CD\u8BD5");
      if (agents.loading) list.replaceChildren(h("li", { class: "state" }, "\u6B63\u5728\u8BFB\u53D6\u5DF2\u63A5\u5165\u7684 Agent\u2026"));
      else if (agents.error) {
        list.replaceChildren(h(
          "li",
          { class: "state", "data-tone": "error" },
          h("span", {}, `${agents.error}${agents.unavailable ? " \u8BF7\u786E\u8BA4\u672C\u673A Mori \u670D\u52A1\u5DF2\u5B89\u88C5\u5E76\u6B63\u5728\u8FD0\u884C\u3002" : ""}`),
          retry()
        ));
      } else if (!agents.list.length) list.replaceChildren(h("li", { class: "state" }, "\u8FD8\u6CA1\u6709\u63A5\u5165\u7684 Agent\u3002\u53EF\u4EE5\u5728\u4E0B\u65B9\u6DFB\u52A0\u672C\u5730 Agent\uFF0C\u6216\u4ECE ACP \u6CE8\u518C\u8868\u5B89\u88C5\u3002"));
      else {
        const focused = document.activeElement;
        const switchId = focused?.matches("[role=switch]") && focused.closest("[data-agent]")?.dataset.agent;
        list.replaceChildren(...agents.list.map(agentRow));
        if (switchId) list.querySelector(`[data-agent="${CSS.escape(switchId)}"] [role=switch]`)?.focus({ preventScroll: true });
      }
      const hint = $("agentDefaultHint");
      const id = prefs.defaultAgent;
      const missing = Boolean(id) && !agents.loading && !agents.error && !available().some((agent) => agent.id === id);
      hint.hidden = !missing;
      if (missing) {
        hint.replaceChildren(
          h("span", {}, `\u9ED8\u8BA4 Agent\u201C${id}\u201D\u5F53\u524D\u4E0D\u53EF\u7528\u3002`),
          h("button", { class: "link-button", type: "button", on: { click: () => {
            void commitPref("emaoDefaultAgent", void 0, "\u9ED8\u8BA4 Agent");
          } } }, "\u6E05\u9664\u9ED8\u8BA4\u8BBE\u7F6E")
        );
      }
    }
    async function testAgent(agent) {
      agents.tests.set(agent.id, { loading: true });
      renderAgents();
      try {
        const result = await manage("test", { id: agent.id });
        agents.tests.set(agent.id, { loading: false, capabilities: result.capabilities, authMethods: result.authMethods });
      } catch (error) {
        agents.tests.set(agent.id, { loading: false, error: error.message });
      }
      renderAgents();
    }
    let pendingRun = null;
    function confirmRun({ title, description, command, note = "", confirmLabel, danger = false, run }) {
      const dialog = $("confirmDialog");
      if (dialog.open) return;
      $("confirmTitle").textContent = title;
      $("confirmDescription").textContent = description;
      $("confirmCommand").textContent = command;
      $("confirmNote").textContent = note;
      $("confirmNote").hidden = !note;
      $("confirmRun").textContent = confirmLabel;
      $("confirmRun").className = danger ? "button danger" : "button primary";
      MoriTone.control($("confirmRun"));
      pendingRun = run;
      dialog.returnValue = "";
      dialog.showModal();
    }
    async function runManage(operation, params, messageNode, describe) {
      showMessage(messageNode, "info", "\u6B63\u5728\u6267\u884C\u2026");
      try {
        const result = await manage(operation, params);
        showMessage(messageNode, "ok", typeof result.note === "string" && result.note ? result.note : describe(result));
        await loadAgents();
        if (operation === "add" || operation === "install") {
          if (prefs.disabledAgents?.includes(params.id)) await setEnabled(params.id, true);
        }
        await api.storage.local.set({ emaoAgentRevision: Date.now() });
        return result;
      } catch (error) {
        showMessage(messageNode, "error", error.message);
        return null;
      }
    }
    function confirmRemove(agent) {
      confirmRun({
        title: `\u79FB\u9664 Agent\u201C${agent.name}\u201D\uFF1F`,
        description: "\u5C06\u4ECE\u672C\u673A agents.json \u4E2D\u79FB\u9664\u8BE5 Agent\u3002\u5DF2\u6709\u7684\u5BF9\u8BDD\u8BB0\u5F55\u4E0D\u4F1A\u88AB\u5220\u9664\u3002",
        command: cli("mori", "agents", "remove", agent.id),
        confirmLabel: "\u79FB\u9664",
        danger: true,
        run: async () => {
          const result = await runManage("remove", { id: agent.id }, $("agentMessage"), () => `\u5DF2\u79FB\u9664\u201C${agent.id}\u201D\u3002`);
          if (!result) return;
          if (prefs.defaultAgent === agent.id) await commitPref("emaoDefaultAgent", void 0, "\u9ED8\u8BA4 Agent");
          agents.tests.delete(agent.id);
          renderAgents();
        }
      });
    }
    function readAddForm() {
      const command = $("addCommand").value.trim();
      return {
        id: $("addId").value.trim(),
        // The native host removes one matching pair of surrounding quotes, so do the same here.
        command: command.length > 1 && command.startsWith('"') && command.endsWith('"') ? command.slice(1, -1) : command,
        args: $("addArgs").value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
      };
    }
    function updateAddPreview() {
      const { id, command, args } = readAddForm();
      $("addPreview").textContent = cli("mori", "agents", "add", id || "<id>", command || "<\u53EF\u6267\u884C\u6587\u4EF6>", ...args);
    }
    function requestAdd() {
      const { id, command, args } = readAddForm();
      const message = $("addMessage");
      if (!ID.test(id)) return showMessage(message, "error", "Agent ID \u65E0\u6548\uFF1A\u53EA\u5141\u8BB8\u5B57\u6BCD\u3001\u6570\u5B57\u3001\u70B9\u3001\u4E0B\u5212\u7EBF\u548C\u77ED\u6A2A\u7EBF\uFF0C\u6700\u957F 64 \u4E2A\u5B57\u7B26\u3002");
      if (!command) return showMessage(message, "error", "\u8BF7\u586B\u5199\u53EF\u6267\u884C\u6587\u4EF6\u3002");
      const lines = $("addEnv").value.split(/\r?\n/).filter((line) => line.trim());
      if (lines.some((line) => !/^[A-Za-z_][A-Za-z_0-9]*=/.test(line))) return showMessage(message, "error", "\u73AF\u5883\u53D8\u91CF\u8BF7\u6309 KEY=value \u586B\u5199\u3002");
      const env = Object.fromEntries(lines.map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
      const name = $("addName").value.trim(), cwd = $("addCwd").value.trim();
      message.hidden = true;
      confirmRun({
        title: `\u6DFB\u52A0 Agent\u201C${id}\u201D\uFF1F`,
        description: `\u5C06\u628A\u201C${id}\u201D\u5199\u5165\u672C\u673A agents.json\u3002\u542F\u52A8\u547D\u4EE4\uFF1A${formatCommand(command, args)}`,
        command: cli("mori", "agents", "add", id, command, ...args),
        confirmLabel: "\u6DFB\u52A0",
        run: async () => {
          const result = await runManage("add", { id, command, args, name, cwd, env }, message, () => `\u5DF2\u6DFB\u52A0\u201C${id}\u201D\u3002`);
          if (!result) return;
          $("addId").value = "";
          $("addCommand").value = "";
          $("addArgs").value = "";
          $("addName").value = $("addEnv").value = $("addCwd").value = "";
          updateAddPreview();
        }
      });
    }
    function installedAgent(id) {
      return agents.list.some((a) => a.id.toLowerCase() === id.toLowerCase() || id === "claude-acp" && a.id === "claude-agent-acp");
    }
    function registryRow(entry) {
      const installed = installedAgent(entry.id);
      return h(
        "li",
        { class: "item" },
        h(
          "div",
          { class: "item-main" },
          h(
            "div",
            { class: "item-title" },
            h("span", { class: "item-name" }, entry.name),
            entry.version ? h("span", { class: "badge" }, entry.version) : null,
            installed ? h("span", { class: "badge green" }, "\u5DF2\u63A5\u5165") : null
          ),
          h(
            "div",
            { class: "item-sub" },
            h("span", { class: "mono" }, entry.id),
            entry.package ? h("code", { class: "command" }, entry.package) : null
          ),
          entry.description ? h("p", { class: "item-desc" }, entry.description) : null,
          entry.distribution.length ? h("ul", { class: "chips" }, entry.distribution.map((item) => h("li", { class: "chip" }, item))) : null,
          !entry.installable && entry.hint ? h("p", { class: "item-desc" }, entry.hint) : null
        ),
        entry.installable && !installed ? h(
          "div",
          { class: "actions item-actions" },
          h("button", { class: "button small", type: "button", disabled: agents.unavailable, on: { click: () => confirmInstall(entry) } }, "\u5B89\u88C5")
        ) : null
      );
    }
    function renderRegistry() {
      const stateNode = $("registryState");
      const list = $("registryList");
      $("registrySearch").disabled = registry.loading;
      $("registryPages").hidden = true;
      $("browseAgents").textContent = registry.searched ? "\u6536\u8D77\u5E02\u573A" : "\u6D4F\u89C8\u5168\u90E8";
      $("browseAgents").setAttribute("aria-expanded", String(registry.searched));
      $("browseAgents").disabled = registry.loading;
      stateNode.dataset.tone = registry.error ? "error" : "";
      if (registry.loading) {
        stateNode.textContent = "\u6B63\u5728\u67E5\u8BE2\u6CE8\u518C\u8868\u2026";
        list.replaceChildren();
        return;
      }
      if (registry.error) {
        stateNode.textContent = `\u67E5\u8BE2\u5931\u8D25\uFF1A${registry.error}`;
        list.replaceChildren();
        return;
      }
      if (!registry.searched) {
        stateNode.textContent = "\u4ECE\u5B98\u65B9 ACP \u6CE8\u518C\u8868\u67E5\u627E\u53EF\u63A5\u5165\u7684 Agent\u3002\u67E5\u8BE2\u4F1A\u8BBF\u95EE\u7F51\u7EDC\u3002";
        list.replaceChildren();
        return;
      }
      if (!registry.items.length) {
        stateNode.textContent = "\u6CA1\u6709\u5339\u914D\u7684\u6761\u76EE\u3002";
        list.replaceChildren();
        return;
      }
      const total = Math.ceil(registry.items.length / PAGE_SIZE);
      const start = registry.page * PAGE_SIZE;
      stateNode.textContent = `\u5171 ${registry.items.length} \u4E2A Agent`;
      $("registryPages").hidden = total < 2;
      $("prevAgents").disabled = registry.page === 0;
      $("nextAgents").disabled = registry.page + 1 >= total;
      $("registryPage").textContent = `${registry.page + 1} / ${total}`;
      list.replaceChildren(...registry.items.slice(start, start + PAGE_SIZE).map(registryRow));
    }
    async function searchRegistry() {
      if (registry.loading) return;
      const query = $("registryQuery").value.trim();
      registry.loading = true;
      registry.error = "";
      registry.searched = true;
      registry.page = 0;
      $("registryMessage").hidden = true;
      renderRegistry();
      try {
        const { emaoMarket: cached } = await api.storage.local.get("emaoMarket");
        const fresh = cached && Date.now() - cached.at < 36e5;
        const entries = fresh ? cached.items : (await manage("registry")).agents.map(normalizeRegistryEntry).filter(Boolean);
        if (!fresh) await api.storage.local.set({ emaoMarket: { at: Date.now(), items: entries } });
        registry.items = entries.filter((item) => [item.name, item.id, item.package, item.description].join(" ").toLowerCase().includes(query.toLowerCase()));
      } catch (error) {
        registry.items = [];
        registry.error = error.message;
      }
      registry.loading = false;
      renderRegistry();
    }
    function confirmInstall(entry, message = $("registryMessage")) {
      confirmRun({
        title: `\u5B89\u88C5\u201C${entry.name}\u201D\uFF1F`,
        description: "\u4E0B\u8F7D\u56FA\u5B9A\u7248\u672C\uFF0C\u5199\u5165\u672C\u673A agents.json\uFF0C\u7136\u540E\u542F\u52A8 Agent \u6D4B\u8BD5 ACP \u8FDE\u63A5\u3002",
        command: entry.package || `${entry.id} ${entry.version} \xB7 Windows \xB7 SHA-256`,
        note: entry.package ? `\u5305\uFF1A${entry.package}` : "",
        confirmLabel: "\u5B89\u88C5",
        run: async () => {
          const result = await runManage("install", { id: entry.id, version: entry.version }, message, () => `\u5DF2\u5B89\u88C5\u201C${entry.name}\u201D\uFF0C\u6B63\u5728\u6D4B\u8BD5\u8FDE\u63A5\u2026`);
          if (!result) return;
          await testAgent(entry);
          const error = agents.tests.get(entry.id)?.error;
          showMessage(message, error ? "error" : "ok", error || `${entry.name} \u5DF2\u63A5\u5165\uFF0CACP \u8FDE\u63A5\u6B63\u5E38\u3002`);
        }
      });
    }
    function wireAgents() {
      $("browseAgents").onclick = () => {
        $("registryQuery").value = "";
        if (!registry.searched) return void searchRegistry();
        registry.searched = false;
        registry.error = "";
        renderRegistry();
      };
      $("prevAgents").onclick = () => {
        registry.page--;
        renderRegistry();
      };
      $("nextAgents").onclick = () => {
        registry.page++;
        renderRegistry();
      };
      $("chooseAddCwd").onclick = async () => {
        $("chooseAddCwd").disabled = true;
        try {
          const result = await manage("selectDirectory", { cwd: $("addCwd").value });
          if (result.cwd) $("addCwd").value = result.cwd;
        } catch (error) {
          toast(error.message, "error");
        } finally {
          $("chooseAddCwd").disabled = false;
        }
      };
      $("clearAddCwd").onclick = () => {
        $("addCwd").value = "";
      };
      if (hasApi) {
        void api.storage.local.get(["autoQuote", "workspaceIdle"]).then((values) => {
          $("autoQuote").checked = values.autoQuote !== false;
          $("workspaceIdle").value = String(values.workspaceIdle ?? 30);
          MoriTone.syncSelect($("workspaceIdle"));
        });
        $("autoQuote").onchange = () => api.storage.local.set({ autoQuote: $("autoQuote").checked });
        $("workspaceIdle").onchange = () => api.storage.local.set({ workspaceIdle: Number($("workspaceIdle").value) });
      }
      $("confirmDialog").addEventListener("close", () => {
        const run = pendingRun;
        pendingRun = null;
        if ($("confirmDialog").returnValue === "run" && run) void run();
      });
      $("refreshAgents").addEventListener("click", async () => {
        await loadAgents();
        if (!agents.error) await api.storage.local.set({ emaoAgentRevision: Date.now() });
      });
      for (const id of ["addId", "addCommand", "addArgs"]) $(id).addEventListener("input", updateAddPreview);
      $("addAgent").addEventListener("click", requestAdd);
      $("registryForm").addEventListener("submit", (event) => {
        event.preventDefault();
        void searchRegistry();
      });
      updateAddPreview();
    }
    const FIELDS = [
      { key: "model", label: "\u6A21\u578B", select: "defaultModel", sub: "defaultModelSub", hint: "\u65B0\u5BF9\u8BDD\u5F00\u59CB\u65F6\u4F7F\u7528\u7684\u6A21\u578B\u3002" },
      { key: "thought_level", label: "\u601D\u8003\u7B49\u7EA7", select: "defaultThought", sub: "defaultThoughtSub", hint: "\u65B0\u5BF9\u8BDD\u5F00\u59CB\u65F6\u7684\u601D\u8003\u6DF1\u5EA6\u3002" },
      { key: "mode", label: "\u6A21\u5F0F", select: "defaultMode", sub: "defaultModeSub", hint: "\u65B0\u5BF9\u8BDD\u5F00\u59CB\u65F6\u7684\u6267\u884C\u6A21\u5F0F\u3002" }
    ];
    let renderedAgent = "";
    let renderedValues = {};
    function resolveDefaultsAgent() {
      const list = available();
      return list.find((agent) => agent.id === prefs.defaultAgent)?.id ?? list[0]?.id ?? "";
    }
    function catalogFor(agentId) {
      const list = agentId ? prefs.catalogs[agentId] : null;
      if (!Array.isArray(list)) return null;
      const options = list.filter((option) => option && typeof option === "object" && !Array.isArray(option));
      return options.length ? options : null;
    }
    function optionValues(option) {
      return choices(option).map(({ value, name = String(value), group }) => ({
        value,
        label: group && group !== name ? `${group} / ${name}` : name
      }));
    }
    function catalogFields(catalog) {
      const fields = {};
      for (const field of FIELDS) {
        const option = catalog.find((item) => categoryOf(item) === field.key && optionValues(item).length);
        if (option) fields[field.key] = option;
      }
      return fields;
    }
    const agentLabel = (id) => agents.list.find((agent) => agent.id === id)?.name ?? id;
    function renderDefaults() {
      const agentId = resolveDefaultsAgent();
      const list = available();
      for (const select of [$("primaryAgent"), $("defaultsAgent")]) {
        const options = list.map((agent) => h("option", { value: agent.id }, agent.name));
        const auto = agentId ? `\u81EA\u52A8 \xB7 ${agentLabel(list[0].id)}` : agents.loading ? "\u6B63\u5728\u626B\u63CF\u2026" : "\u6682\u65E0\u5DF2\u542F\u7528\u7684 Agent";
        select.replaceChildren(h("option", { value: "" }, auto), ...options);
        select.value = agentId === prefs.defaultAgent ? agentId : "";
        select.disabled = !list.length || agents.loading;
        MoriTone.syncSelect(select);
      }
      setText($("defaultsAgentSub"), agentId ? "\u5207\u6362\u540E\u7528\u4E8E\u65B0\u5BF9\u8BDD\uFF0C\u5DF2\u6709\u4F1A\u8BDD\u4FDD\u6301\u539F Agent\u3002" : "\u8BF7\u5148\u5728 Agent \u7BA1\u7406\u4E2D\u542F\u7528\u4E00\u4E2A Agent\u3002");
      const catalog = catalogFor(agentId);
      const fields = catalog ? catalogFields(catalog) : {};
      const saved = agentId ? prefs.defaults[agentId] ?? {} : {};
      const summary = [];
      const values = {};
      let stale = false;
      for (const field of FIELDS) {
        const node = $(field.select);
        const option = fields[field.key];
        const choices2 = option ? optionValues(option) : [];
        const value = saved[field.key];
        const index = choices2.findIndex((item) => item.value === value);
        const items = [h("option", { value: "" }, "\u8DDF\u968F Agent")];
        if (value !== void 0 && index < 0) items.push(h("option", { value: "saved" }, `\u5DF2\u4FDD\u5B58\uFF1A${String(value)}\uFF08\u5F53\u524D\u4E0D\u53EF\u7528\uFF09`));
        choices2.forEach((item, position) => items.push(h("option", { value: String(position) }, item.label)));
        node.replaceChildren(...items);
        node.value = value === void 0 ? "" : index < 0 ? "saved" : String(index);
        node.disabled = !agentId || !option;
        MoriTone.syncSelect(node);
        values[field.key] = choices2;
        if (catalog && value !== void 0 && index < 0) stale = true;
        setText($(field.sub), !agentId ? "\u8BF7\u5148\u9009\u62E9 Agent\u3002" : !catalog ? "\u5C1A\u672A\u83B7\u53D6\u6A21\u578B\u5217\u8868\u3002" : !option ? "\u8BE5 Agent \u6CA1\u6709\u63D0\u4F9B\u8FD9\u9879\u914D\u7F6E\u3002" : typeof option.description === "string" && option.description ? option.description : field.hint);
        summary.push(`${field.label}\uFF1A${value === void 0 ? "\u8DDF\u968F Agent" : index < 0 ? String(value) : choices2[index].label}`);
      }
      renderedAgent = agentId;
      renderedValues = values;
      $("defaultsNotice").hidden = !(agentId && !catalog);
      $("defaultsWarning").hidden = !stale;
      $("defaultsReset").disabled = !agentId || !Object.keys(saved).length;
      setText($("defaultsSummary"), agentId ? `${agentLabel(agentId)} \xB7 ${summary.join(" \xB7 ")}` : "\u9009\u62E9 Agent \u540E\u53EF\u4EE5\u8BBE\u7F6E\u9ED8\u8BA4\u503C\u3002");
    }
    function wireDefaults() {
      for (const id of ["primaryAgent", "defaultsAgent"]) $(id).addEventListener("change", (event) => {
        void commitPref("emaoDefaultAgent", event.target.value || void 0, "\u9ED8\u8BA4 Agent");
      });
      for (const field of FIELDS) {
        $(field.select).addEventListener("change", (event) => {
          const agentId = resolveDefaultsAgent();
          const raw = event.target.value;
          const picked = raw === "" ? void 0 : renderedValues[field.key]?.[Number(raw)]?.value;
          if (!agentId || agentId !== renderedAgent || raw === "saved" || raw !== "" && picked === void 0) return renderDefaults();
          void commitDefaults(agentId, { [field.key]: picked }, `${agentLabel(agentId)}\u7684${field.label}`);
        });
      }
      $("defaultsReset").addEventListener("click", () => {
        const agentId = resolveDefaultsAgent();
        if (agentId) void commitDefaults(agentId, { model: void 0, thought_level: void 0, mode: void 0 }, `${agentLabel(agentId)}\u7684\u9ED8\u8BA4\u503C`);
      });
    }
    function renderPreview() {
      const preview = $("preview");
      preview.style.setProperty("--preview-font", `${prefs.fontSize ?? 14}px`);
      preview.dataset.density = prefs.density;
      $("previewTool").open = prefs.toolDisplay === "expanded";
      const font = prefs.fontSize === null ? "\u5B57\u53F7\u672A\u8BBE\u7F6E\uFF08\u9884\u89C8\u4F7F\u7528 14px\uFF09" : `\u5B57\u53F7 ${prefs.fontSize}px`;
      setText($("previewCaption"), `${font} \xB7 ${prefs.density === "compact" ? "\u7D27\u51D1" : "\u6807\u51C6"}\u5BC6\u5EA6 \xB7 \u5DE5\u5177\u6B65\u9AA4${TOOL_DISPLAY_TEXT[prefs.toolDisplay]}`);
    }
    function renderPrefs() {
      const values = {
        emaoFontSize: prefs.fontSize === null ? "default" : String(prefs.fontSize),
        emaoDensity: prefs.density,
        emaoToolDisplay: prefs.toolDisplay
      };
      for (const [name, value] of Object.entries(values)) {
        const inputs = [...document.querySelectorAll(`input[name="${name}"]`)];
        for (const input of inputs) input.checked = input.value === value;
        syncSegment(inputs[0]?.closest(".segments"));
      }
      $("sharePage").checked = prefs.sharePage;
      renderPreview();
    }
    function wirePrefs() {
      theme.bindControls($("themeSegments"), (error) => {
        if (error) toast(`\u4FDD\u5B58\u5931\u8D25\uFF1A${error.message}`, "error");
        else toast("\u5DF2\u4FDD\u5B58\uFF1A\u4E3B\u9898");
      });
      for (const input of document.querySelectorAll('input[name="emaoFontSize"]')) {
        input.addEventListener("change", () => {
          if (input.checked) void commitPref("emaoFontSize", input.value === "default" ? void 0 : Number(input.value), "\u5BF9\u8BDD\u5B57\u53F7");
        });
      }
      for (const input of document.querySelectorAll('input[name="emaoDensity"]')) {
        input.addEventListener("change", () => {
          if (input.checked) void commitPref("emaoDensity", input.value, "\u5BF9\u8BDD\u5BC6\u5EA6");
        });
      }
      for (const input of document.querySelectorAll('input[name="emaoToolDisplay"]')) {
        input.addEventListener("change", () => {
          if (input.checked) void commitPref("emaoToolDisplay", input.value, "\u5DE5\u5177\u6B65\u9AA4\u663E\u793A");
        });
      }
      $("sharePage").addEventListener("change", () => {
        void commitPref("emaoSharePage", $("sharePage").checked, "\u7F51\u9875\u5206\u4EAB");
      });
    }
    const narrow = matchMedia("(max-width: 720px)");
    function collectElements() {
      settingsBox = $("automationSettings");
      switches = [...document.querySelectorAll('#automationSettings input[role="switch"]')];
      radios = [...document.querySelectorAll('#automationSettings input[type="radio"]')];
      prefix = $("groupPrefix");
      pause = $("pause");
      connect = $("connect");
      copy = $("copy");
      resetDialog = $("resetDialog");
      tabs = [...document.querySelectorAll('[role="tab"]')];
      sections = tabs.map((tab) => tab.dataset.section);
    }
    let navigation;
    function selectTab(name, focus = false) {
      if (!sections.includes(name)) name = sections[0];
      if (name === "tools" && !mcpLaunch) void detectMcp();
      navigation.setActiveId(name);
      for (const tab of tabs) {
        const selected = tab.dataset.section === name;
        tab.setAttribute("aria-selected", String(selected));
        const panel = $(tab.getAttribute("aria-controls"));
        if (selected && panel.hidden) {
          MoriTone.enter(panel, 0);
          window.scrollTo(0, 0);
        } else panel.hidden = !selected;
        if (selected && focus) tab.focus();
      }
      try {
        if (location.hash !== `#${name}`) history.replaceState(null, "", `#${name}`);
      } catch {
      }
    }
    function wireFinder() {
      const dialog = $("finder"), query = $("finderQuery"), results = $("finderResults");
      const open = () => {
        if (document.querySelector("dialog[open]")) return;
        query.value = "";
        draw();
        dialog.showModal();
        query.focus();
      };
      function draw() {
        const needle = query.value.trim().toLowerCase();
        const matches = [];
        for (const tab of tabs) {
          const panel = $(tab.getAttribute("aria-controls"));
          const section = tab.textContent.trim();
          const targets = needle ? panel.querySelectorAll("h2,h3,.row-title,.row > span:first-child:not(.row-text),.field") : [panel.querySelector("h2")];
          for (const target of targets) {
            const label = target.localName === "h2" ? section : target.textContent.trim();
            if (!label.toLowerCase().includes(needle)) continue;
            const jump = () => {
              dialog.close();
              selectTab(tab.dataset.section);
              const details = target.closest("details");
              if (details) details.open = true;
              const row = target.closest(".row,.field,.card-head,summary,li") || target;
              row.tabIndex = -1;
              row.focus({ preventScroll: true });
              row.scrollIntoView({ block: "center" });
            };
            matches.push(h(
              "button",
              { class: "tone-menu-item", type: "button", on: { click: jump } },
              label,
              label === section ? null : h("span", { class: "secondary" }, section)
            ));
          }
        }
        results.replaceChildren(...matches.length ? matches : [h("p", { class: "hint" }, "\u6CA1\u6709\u5339\u914D\u7684\u8BBE\u7F6E")]);
        results.scrollTop = 0;
      }
      $("searchSettings").onclick = open;
      if (/Mac/.test(navigator.platform)) $("searchSettings").querySelector("kbd").textContent = "\u2318 K";
      dialog.querySelector("button").onclick = () => dialog.close();
      query.oninput = draw;
      MoriTone.createShortcut({ bindings: [{ combo: "Mod+K", handler: open }] });
      dialog.addEventListener("keydown", (event) => {
        if (MoriTone.isImeComposingEvent(event)) return;
        if (event.key === "Enter" && event.target === query) results.querySelector("button")?.click();
        if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
        event.preventDefault();
        const items = [query, ...results.querySelectorAll("button")];
        const next = items.indexOf(event.target) + (event.key === "ArrowDown" ? 1 : -1);
        items[(next + items.length) % items.length].focus();
      });
    }
    function wireTabs() {
      $("mcpFormat").addEventListener("change", renderMcp);
      $("refreshMcp").addEventListener("click", detectMcp);
      $("copyMcp").addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText($("mcpConfig").textContent);
          toast("\u5DF2\u590D\u5236 MCP \u914D\u7F6E");
        } catch {
          toast("\u65E0\u6CD5\u5199\u5165\u526A\u8D34\u677F\uFF0C\u8BF7\u9009\u4E2D\u914D\u7F6E\u624B\u52A8\u590D\u5236\u3002", "error");
        }
      });
      const tablist = $("tablist");
      const syncOrientation = () => {
        const orientation = narrow.matches ? "horizontal" : "vertical";
        tablist.setAttribute("aria-orientation", orientation);
        navigation?.destroy();
        navigation = MoriTone.createRovingFocus({
          orientation,
          items: sections.map((id) => ({ id })),
          initialActiveId: tabs.find((t) => t.getAttribute("aria-selected") === "true")?.dataset.section
        });
        for (const tab of tabs) navigation.registerItem(tab.dataset.section, tab);
      };
      narrow.addEventListener("change", syncOrientation);
      syncOrientation();
      for (const tab of tabs) tab.addEventListener("click", () => selectTab(tab.dataset.section));
      tablist.addEventListener("keydown", (event) => {
        if (navigation.handleKeyDown(event)) selectTab(navigation.getActiveId());
      });
      window.addEventListener("hashchange", () => selectTab(decodeURIComponent(location.hash.slice(1))));
      selectTab(decodeURIComponent(location.hash.slice(1)));
    }
    function reveal() {
      Promise.race([theme.ready, new Promise((resolve) => {
        setTimeout(resolve, 1200);
      })]).then(() => {
        root.dataset.ready = "";
      });
    }
    function boot() {
      collectElements();
      document.querySelectorAll("select").forEach(MoriTone.bindSelect);
      wireTabs();
      wireFinder();
      wireAgents();
      wireDefaults();
      wirePrefs();
      wireAutomation();
      renderPrefs();
      renderDefaults();
      renderRegistry();
      renderFeatures();
      renderDiagnostics();
      if (!hasApi) {
        agents.loading = false;
        agents.error = "\u6B64\u9875\u9762\u9700\u8981\u5728 Mori \u6269\u5C55\u5185\u6253\u5F00\u3002";
        renderStatus({ connected: false, lastError: "\u6B64\u9875\u9762\u9700\u8981\u5728 Mori \u6269\u5C55\u5185\u6253\u5F00\u3002" });
        renderAgents();
        reveal();
        return;
      }
      renderAgents();
      void loadPrefs();
      void refresh();
      void loadAgents();
      setInterval(() => {
        if (!document.hidden) void refresh();
      }, 2e3);
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) void refresh();
      });
      api.storage.onChanged.addListener(onStorageChanged);
      reveal();
    }
    document.addEventListener("DOMContentLoaded", boot);
  })();
})();
