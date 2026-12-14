(() => {
  // adapters/shared/settings.js
  var groupColors = ["cyan", "blue", "purple", "orange", "green", "pink", "yellow", "red", "grey"];
  var defaults = {
    autoGroup: true,
    defaultNewTabFront: false,
    overlay: true,
    hideOverlayOnScreenshot: true,
    groupPrefix: "AI",
    groupColor: "auto",
    pointerMotion: "smooth",
    showPresenceBar: true,
    reuseTaskPage: true,
    taskIdleMinutes: 15
  };
  function normalizeSetting(key2, value, fallback = defaults[key2]) {
    switch (key2) {
      case "groupPrefix":
        return typeof value === "string" ? Array.from(value.trim()).slice(0, 12).join("").trimEnd() || fallback : fallback;
      case "groupColor":
        return value === "auto" || groupColors.includes(value) ? value : fallback;
      case "pointerMotion":
        return ["smooth", "snappy", "off"].includes(value) ? value : fallback;
      case "taskIdleMinutes":
        return [5, 15, 30, 60].includes(value) ? value : fallback;
      default:
        return typeof value === "boolean" ? value : fallback;
    }
  }

  // adapters/shared/theme.js
  var key = "emaoPanelTheme";
  var normalize = (value) => value === "light" || value === "dark" ? value : "system";
  var names = { light: "\u6D45\u8272", dark: "\u6DF1\u8272" };
  var opposite = (mode) => mode === "dark" ? "light" : "dark";
  function createTheme(api2) {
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
    api2?.storage?.onChanged?.addListener((changes, area) => {
      if (area === "local" && changes[key] && !pending) apply(changes[key].newValue);
    });
    const ready = api2?.storage?.local?.get(key).then((saved) => {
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
          if (!api2?.storage?.local) throw Error("\u6B64\u9875\u9762\u9700\u8981\u5728 Emao Browser \u6269\u5C55\u5185\u6253\u5F00\u3002");
          await api2.storage.local.set({ [key]: value });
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

  // adapters/shared/panel.js
  var api = globalThis.browser ?? globalThis.chrome;
  var root = document.documentElement;
  var node = (id) => document.getElementById(id);
  var theme = createTheme(api);
  document.addEventListener("DOMContentLoaded", async () => {
    const basic = node("basicSettings"), advanced = node("advancedSettings"), prefix = node("groupPrefix");
    const switches = [...document.querySelectorAll('input[role="switch"]')];
    const radios = [...document.querySelectorAll('input[type="radio"]:not([name="panelTheme"])')];
    const statusText = node("statusText"), error = node("lastError");
    const pause = node("pause"), connect = node("connect"), copy = node("copy");
    const disclosure = node("advancedToggle"), resetDialog = node("resetDialog"), feedback = node("resetFeedback");
    let status, actionError = "", pausedPending = false, copyTimer, spinTimer, resetTimer;
    let settingsQueue = Promise.resolve(), settingsRevision = 0, pendingSettings = 0, statusRequest = 0;
    const currentWindow = await api.windows.getCurrent();
    node("openAgent").addEventListener("click", async () => {
      try {
        if (api.sidebarAction?.open) await api.sidebarAction.open();
        else if (api.sidePanel?.open) await api.sidePanel.open({ windowId: currentWindow.id });
        else throw Error("\u5F53\u524D\u6D4F\u89C8\u5668\u672A\u63D0\u4F9B\u4FA7\u680F\uFF0C\u8BF7\u66F4\u65B0\u6D4F\u89C8\u5668\u3002");
        window.close();
      } catch (e) {
        actionError = e.message;
        renderError();
      }
    });
    const send = async (type, params) => {
      const response = await api.runtime.sendMessage({ type, ...params });
      if (response?.error) throw Error(response.error);
      return response;
    };
    function renderError() {
      const message = actionError || status?.lastError || "";
      if (error.textContent !== message) error.textContent = message;
      error.hidden = !message;
    }
    function renderStatus(value) {
      status = value;
      const state = value.paused ? "paused" : value.connected ? "connected" : "offline";
      const text = { paused: "\u5DF2\u6682\u505C", connected: "\u5DF2\u8FDE\u63A5", offline: "\u672A\u8FDE\u63A5" }[state];
      node("status").dataset.state = state;
      if (statusText.textContent !== text) statusText.textContent = text;
      node("browserName").textContent = value.browserName || "";
      node("browserName").hidden = !value.browserName;
      node("version").textContent = value.version ? `v${value.version}` : "";
      const id = node("browserId");
      if (id.textContent !== (value.browserId || "\u2014")) id.textContent = value.browserId || "\u2014";
      id.title = value.browserId || "";
      node("identities").hidden = !["firefox", "camoufox"].includes(value.adapter);
      node("identities").textContent = `\u5DF2\u8FDE\u63A5 ${value.identitiesCount ?? 0} \u4E2A\u8EAB\u4EFD`;
      copy.disabled = !value.browserId;
      pause.textContent = value.paused ? "\u6062\u590D\u7F51\u9875\u64CD\u4F5C" : "\u6682\u505C\u7F51\u9875\u64CD\u4F5C";
      pause.disabled = pausedPending || !value.settings;
      renderError();
    }
    function renderSettings(settings) {
      for (const input of switches) input.checked = settings[input.id];
      for (const input of radios) input.checked = String(settings[input.name]) === input.value;
      if (document.activeElement !== prefix) prefix.value = settings.groupPrefix;
      basic.inert = false;
      advanced.inert = !advanced.classList.contains("is-open");
    }
    async function refresh() {
      const request = ++statusRequest, revision = settingsRevision;
      try {
        const value = await send("status");
        if (!value?.settings) throw Error("\u6269\u5C55\u540E\u53F0\u672A\u8FD4\u56DE\u8BBE\u7F6E\u3002");
        if (request !== statusRequest) return;
        renderStatus(value);
        if (!pendingSettings && revision === settingsRevision) renderSettings(value.settings);
      } catch (error2) {
        if (request === statusRequest) renderStatus({ ...status, connected: false, lastError: error2.message });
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
      }).catch((error2) => {
        actionError = error2.message;
        return false;
      }).finally(() => {
        pendingSettings--;
        renderError();
      });
      settingsQueue = write;
      return write;
    }
    const save = (key2, value) => writeSettings("setSettings", { settings: { [key2]: value } });
    for (const input of switches) input.addEventListener("change", () => save(input.id, input.checked));
    for (const input of radios) input.addEventListener("change", () => {
      if (input.checked) void save(input.name, input.name === "defaultNewTabFront" ? input.value === "true" : input.value);
    });
    function savePrefix() {
      if (Array.from(prefix.value.trim()).length > 12) prefix.value = normalizeSetting("groupPrefix", prefix.value);
      void save("groupPrefix", prefix.value);
    }
    prefix.addEventListener("input", (event) => {
      if (!event.isComposing) savePrefix();
    });
    prefix.addEventListener("compositionend", savePrefix);
    prefix.addEventListener("blur", () => {
      prefix.value = normalizeSetting("groupPrefix", prefix.value);
    });
    disclosure.addEventListener("click", () => {
      const open = disclosure.getAttribute("aria-expanded") !== "true";
      disclosure.setAttribute("aria-expanded", String(open));
      advanced.classList.toggle("is-open", open);
      advanced.inert = !open || basic.inert;
    });
    node("reset").addEventListener("click", () => {
      resetDialog.returnValue = "";
      resetDialog.showModal();
    });
    resetDialog.addEventListener("close", async () => {
      if (resetDialog.returnValue !== "reset" || !await writeSettings("resetSettings")) return;
      clearTimeout(resetTimer);
      feedback.textContent = "\u5DF2\u8FD8\u539F";
      resetTimer = setTimeout(() => {
        feedback.textContent = "";
      }, 1800);
    });
    pause.addEventListener("click", async () => {
      pausedPending = pause.disabled = true;
      try {
        await send("setPaused", { paused: !status?.paused });
        actionError = "";
      } catch (error2) {
        actionError = error2.message;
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
      } catch (error2) {
        actionError = error2.message;
      }
      await refresh();
    });
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(status.browserId);
        clearTimeout(copyTimer);
        copy.classList.add("copied");
        node("announcement").textContent = "\u5DF2\u590D\u5236\u6D4F\u89C8\u5668 ID";
        copyTimer = setTimeout(() => {
          copy.classList.remove("copied");
          node("announcement").textContent = "";
        }, 1200);
      } catch (error2) {
        actionError = error2.message;
        renderError();
      }
    });
    theme.bindControls(node("panelTheme"), (error2) => {
      actionError = error2?.message || "";
      renderError();
    });
    await theme.ready;
    root.dataset.ready = "";
    await refresh();
    setInterval(refresh, 1e3);
  });
})();
