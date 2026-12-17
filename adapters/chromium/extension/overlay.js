(() => {
  // adapters/shared/injected-en.js
  var injected_en_default = {
    "\u70B9\u51FB": "Click",
    "\u8F93\u5165": "Type",
    "\u6E05\u7A7A": "Clear",
    "\u60AC\u505C": "Hover",
    "\u62D6\u52A8": "Drag",
    "\u9009\u62E9": "Select",
    "\u52FE\u9009": "Check",
    "\u4E0A\u4F20": "Upload",
    "\u4E0B\u8F7D": "Download",
    "\u6309\u952E": "Key",
    "\u6682\u505C": "Pause",
    "Mori \u6B63\u5728\u64CD\u4F5C": "Mori is working",
    "\u6EDA\u52A8 {0}": "Scroll {0}",
    "{0}  \xB7  Shift \u591A\u9009  \xB7  Esc \u9000\u51FA": "{0}  \xB7  Shift to select more  \xB7  Esc to exit"
  };

  // adapters/shared/locale.js
  var languageKey = "emaoLanguage";
  function resolveLanguage(choice, browserLanguage) {
    if (choice === "zh-CN" || choice === "en") return choice;
    return !browserLanguage || /^zh(?:[-_]|$)/i.test(browserLanguage) ? "zh-CN" : "en";
  }
  function translator(messages) {
    let language = "zh-CN";
    function tr2(source, ...values) {
      if (!source) return source;
      const text = language === "en" && Object.hasOwn(messages, source) ? messages[source] : source.split("|", 1)[0];
      return values.length ? text.replace(/\{(\d+)\}/g, (_, i) => String(values[i])) : text;
    }
    async function watchLanguage2(api, render = () => {
    }) {
      let initialized = false, lastChoice;
      function apply(value) {
        const choice = ["auto", "en", "zh-CN"].includes(value) ? value : void 0;
        const next = resolveLanguage(choice, api?.i18n?.getUILanguage?.() || globalThis.navigator?.language);
        if (initialized && lastChoice === choice && language === next) return;
        lastChoice = choice;
        language = next;
        initialized = true;
        render(language, choice);
      }
      api?.storage?.onChanged?.addListener((changes, area) => {
        if (area === "local" && changes[languageKey]) apply(changes[languageKey].newValue);
      });
      let saved;
      try {
        saved = await api?.storage?.local?.get(languageKey);
      } catch {
      }
      if (!initialized) apply(saved?.[languageKey]);
    }
    return { tr: tr2, watchLanguage: watchLanguage2 };
  }

  // adapters/shared/injected-i18n.js
  var { tr, watchLanguage } = translator(injected_en_default);

  // adapters/shared/overlay-motion.js
  var clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  function minimumJerk(t) {
    const u = clamp(t, 0, 1);
    return u ** 3 * (10 - 15 * u + 6 * u ** 2);
  }
  function planMotion(from, to, width = 24, style = "smooth") {
    const dx = to.x - from.x, dy = to.y - from.y, distance = Math.hypot(dx, dy);
    const start = { ...from, tilt: 0, offset: 0 }, end = { ...to, tilt: 0, offset: 1 };
    if (style === "off" || !distance) return { duration: 0, points: [start, end] };
    const duration = clamp(280 + 47 * Math.log2(1 + distance / Math.max(1, width)), 280, 520) * (style === "snappy" ? 0.55 : 1);
    const bend = Math.min(46, distance * 0.15);
    const normalX = -dy / distance, normalY = dx / distance;
    const control1 = { x: dx * 0.28 + normalX * bend, y: dy * 0.28 + normalY * bend };
    const control2 = { x: dx * 0.72 + normalX * bend * 0.7, y: dy * 0.72 + normalY * bend * 0.7 };
    const intervals = 56;
    const points = Array.from({ length: intervals + 1 }, (_, i) => {
      if (i === 0) return start;
      if (i === intervals) return end;
      const offset = i / intervals;
      const time = offset + 0.24 * offset * (1 - offset);
      const progress = minimumJerk(time), remaining = 1 - progress;
      const first = 3 * remaining ** 2 * progress, second = 3 * remaining * progress ** 2, third = progress ** 3;
      const velocity = 30 * time ** 2 * (1 - time) ** 2 * (1 + 0.24 * (1 - 2 * offset)) / duration;
      const tangentX = 3 * (remaining ** 2 * control1.x + 2 * remaining * progress * (control2.x - control1.x) + progress ** 2 * (dx - control2.x));
      return {
        x: from.x + first * control1.x + second * control2.x + third * dx,
        y: from.y + first * control1.y + second * control2.y + third * dy,
        tilt: clamp(tangentX * velocity * 7, -15, 15),
        offset
      };
    });
    return { duration, points };
  }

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
  function normalizeSetting(key, value, fallback = defaults[key]) {
    switch (key) {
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

  // adapters/shared/overlay.js
  var css = `
  ${".layer{--tone-bg-popover:#ffffff;--tone-ink:#1a1a17;--tone-bg-muted:rgba(26, 26, 23, 0.05);--tone-bg-active:rgba(26, 26, 23, 0.08);--tone-border-strong:#d2d1cb;--tone-shadow-popover:0 10px 28px -6px rgba(26, 26, 23, 0.11), 0 2px 6px -1px rgba(26, 26, 23, 0.04);--tone-radius-md:10px;--tone-ease-out:cubic-bezier(0.23, 1, 0.32, 1);}@media(prefers-color-scheme: dark){.layer{--tone-bg-popover:#1e1e1c;--tone-ink:#f0f0ec;--tone-bg-muted:rgba(240, 240, 236, 0.08);--tone-bg-active:rgba(240, 240, 236, 0.11);--tone-border-strong:#43423d;--tone-shadow-popover:0 16px 38px -10px rgba(0, 0, 0, 0.62);--tone-radius-md:10px;--tone-ease-out:cubic-bezier(0.23, 1, 0.32, 1);}}"}
  :host {
    all: initial !important;
    position: fixed !important; inset: 0 !important; pointer-events: none !important;
    z-index: 2147483647 !important; contain: layout style !important;
  }
  [hidden] { display: none !important; }
  .layer, .trail { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .layer {
    --accent: #3b5cf6;
    --presence-accent: #2947d3;
    --glass: color-mix(in srgb, var(--tone-bg-popover) 92%, var(--tone-border-strong) 5%);
    --ink: var(--tone-ink);
    --rim: rgb(255 255 255 / 85%);
    --outline: rgb(22 24 35 / 24%);
    --presence-shadow: var(--tone-shadow-popover);
    --button: var(--tone-bg-muted);
    --button-hover: var(--tone-bg-active);
    font: 12px/1.25 Inter, "Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
    direction: ltr;
  }
  @media (prefers-color-scheme: dark) {
    .layer {
      --presence-accent: #98aaff;
      --rim: rgb(255 255 255 / 12%);
      --outline: rgb(219 227 255 / 28%);
    }
  }
  .pointer, .effect { position: absolute; top: 0; left: 0; }
  .pointer { transform-origin: 0 0; translate: 0px; rotate: 0deg; }
  .pointer svg, .trail g { filter: drop-shadow(0 1px 2px #16161680); }
  .pointer svg { display: block; transform-origin: 2px 2px; }
  .label { position: absolute; left: 15px; top: 18px; padding: 4px 8px; border-radius: 999px;
    color: #fff; white-space: nowrap; background: #2947d3; box-shadow: 0 1px 4px #16161640, 0 0 0 .5px #fff9; }
  .effect { box-sizing: border-box; border: 2px solid var(--accent); border-radius: 50%; background: #3b5cf617;
    box-shadow: 0 0 0 .75px #fffe, 0 1px 5px #16161650; }
  .box { border-radius: 6px; }
  .presence { position: absolute; top: 8px; left: 50%; display: flex; width: max-content; max-width: calc(100% - 16px);
    align-items: center; gap: 8px; padding: 5px 6px 5px 12px; box-sizing: border-box; border-radius: 999px;
    color: var(--ink); background: var(--glass); backdrop-filter: blur(14px);
    box-shadow: inset 0 0 0 1px var(--rim), 0 0 0 1px var(--outline), var(--presence-shadow);
    translate: -50% 0; transition: translate 220ms var(--tone-ease-out); }
  .presence.bottom { translate: -50% calc(100vh - 16px - 100%); }
  .presence-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .indicator, .indicator::before { width: 6px; height: 6px; border-radius: 50%; background: var(--presence-accent); }
  .indicator { position: relative; flex: none; }
  .indicator::before { content: ''; position: absolute; inset: 0; animation: breathe 2.4s ease-in-out infinite; }
  @keyframes breathe { 0%, 100% { transform: scale(1); opacity: .32; } 50% { transform: scale(2); opacity: .10; } }
  button { appearance: none; pointer-events: auto; flex: none; min-height: 26px; border: 0; border-radius: 999px;
    background: var(--button); color: var(--ink); padding: 0 10px; cursor: pointer;
    font: inherit; font-weight: 600; box-shadow: inset 0 0 0 .5px var(--rim); transition: transform 90ms cubic-bezier(0.4, 0, 0.2, 1); }
  button:hover { background: var(--button-hover); }
  button:active { transform: scale(.975); }
  button:focus-visible { outline: 2px solid var(--presence-accent); outline-offset: 2px; }
  [data-motion="off"] :is(.presence, button), [data-motion="off"] .indicator::before { transition: none; animation: none; }
  @media (prefers-reduced-motion: reduce) { .presence, button, .indicator::before { transition: none; animation: none; } }
`;
  var labels = {
    click: "\u70B9\u51FB",
    fill: "\u8F93\u5165",
    type: "\u8F93\u5165",
    insert_text: "\u8F93\u5165",
    clear: "\u6E05\u7A7A",
    hover: "\u60AC\u505C",
    drag: "\u62D6\u52A8",
    select: "\u9009\u62E9",
    check: "\u52FE\u9009",
    upload: "\u4E0A\u4F20",
    download: "\u4E0B\u8F7D",
    press: "\u6309\u952E"
  };
  var textActions = /* @__PURE__ */ new Set(["fill", "type", "insert_text", "clear"]);
  var svg = (name, attrs) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  };
  var element = (name, className, text) => {
    const node = document.createElement(name);
    node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  var translate = ({ x, y }) => `${x}px ${y}px`;
  var restingPoint = () => ({ x: 18, y: Math.max(18, innerHeight - 34) });
  function afterFrames(count) {
    if (document.hidden) return Promise.resolve();
    return new Promise((resolve) => {
      let frame;
      const finish = () => {
        cancelAnimationFrame(frame);
        clearTimeout(timeout);
        document.removeEventListener("visibilitychange", visibility);
        resolve();
      };
      const visibility = () => {
        if (document.hidden) finish();
      };
      const next = () => {
        if (--count <= 0) finish();
        else frame = requestAnimationFrame(next);
      };
      const timeout = setTimeout(finish, 250);
      document.addEventListener("visibilitychange", visibility);
      frame = requestAnimationFrame(next);
    });
  }
  function mount(preferences) {
    const host = document.createElement("emao-overlay");
    host.setAttribute("data-emao-overlay", "1");
    const shadow = host.attachShadow({ mode: "closed" });
    try {
      if (!("adoptedStyleSheets" in shadow)) throw Error("Constructed stylesheets unavailable");
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      shadow.adoptedStyleSheets = [sheet];
    } catch {
      const style = document.createElement("style");
      style.textContent = css;
      shadow.append(style);
    }
    const layer = element("div", "layer"), pointer = element("div", "pointer");
    const trail = svg("svg", { class: "trail", "aria-hidden": "true" });
    const arrow = svg("svg", { width: 24, height: 28, viewBox: "0 0 24 28", "aria-hidden": "true" });
    arrow.append(svg("path", { d: "M2 2L22 15L13 16L9 25Z", fill: "#3b5cf6", stroke: "#fff", "stroke-width": 1.6, "stroke-linejoin": "round" }));
    const label = element("span", "label");
    pointer.append(arrow, label);
    pointer.setAttribute("aria-hidden", "true");
    pointer.hidden = true;
    const presence = element("div", "presence");
    const pause = element("button", "", tr("\u6682\u505C"));
    pause.type = "button";
    pause.addEventListener("pointerdown", (event) => event.preventDefault());
    pause.addEventListener("click", (event) => {
      if (!event.isTrusted) return;
      event.stopPropagation();
      const api = globalThis.browser ?? globalThis.chrome;
      void api.runtime.sendMessage({ type: "emao_overlay_pause" }).catch(() => {
      });
    });
    const indicator = element("span", "indicator");
    indicator.setAttribute("aria-hidden", "true");
    presence.append(indicator, element("span", "presence-text", tr("Mori \u6B63\u5728\u64CD\u4F5C")), pause);
    presence.hidden = true;
    layer.append(trail, pointer, presence);
    shadow.append(layer);
    document.documentElement.append(host);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let { pointerMotion, showPresenceBar } = preferences, present = false;
    layer.dataset.motion = pointerMotion;
    const skipsMotion = () => document.hidden || reduced.matches || pointerMotion === "off";
    const concealments = /* @__PURE__ */ new Map(), operations = /* @__PURE__ */ new Set();
    let position = restingPoint(), motion, opacity, restTimer, fadeTimer, statusTimer, guardTimer;
    function effect(node, frames, duration) {
      if (!skipsMotion()) node.animate(frames, { duration, fill: "forwards" });
      setTimeout(() => node.remove(), duration);
    }
    function path(points, drag, duration) {
      const node = svg("g", { fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" });
      const width = drag ? 3.5 : 2;
      if (!duration) {
        const [from, to] = points, fraction = Math.min(1, 24 / Math.hypot(to.x - from.x, to.y - from.y));
        points = [{ x: to.x + (from.x - to.x) * fraction, y: to.y + (from.y - to.y) * fraction }, to];
      }
      const coords = points.map((p) => `${p.x},${p.y}`).join(" ");
      const outline = svg("polyline", { points: coords, stroke: "#fff", "stroke-width": width + 1.5 });
      const ink = svg("polyline", { points: coords, stroke: "#3b5cf6", "stroke-width": width });
      node.append(outline, ink);
      trail.append(node);
      const fade = 320;
      if (!duration) {
        node.style.opacity = ".58";
        setTimeout(() => node.remove(), 480);
        return;
      }
      let length = 0;
      const distances = points.map((point, index) => {
        const previous = points[index - 1];
        if (previous) length += Math.hypot(point.x - previous.x, point.y - previous.y);
        return length;
      });
      node.style.strokeDasharray = `${length}px ${length}px`;
      node.style.strokeDashoffset = `${length}px`;
      const total = duration + fade;
      const frames = points.map((point, index) => ({
        strokeDashoffset: `${length - distances[index]}px`,
        opacity: 0.85,
        offset: point.offset * duration / total
      }));
      frames.push({ strokeDashoffset: "0px", opacity: 0, offset: 1 });
      effect(node, frames, total);
      return node;
    }
    function flash(point, size, box = null, delay = 0) {
      const node = element("span", box ? "effect box" : "effect");
      node.style.width = `${box?.width ?? size}px`;
      node.style.height = `${box?.height ?? size}px`;
      node.style.translate = translate(box ?? { x: point.x - size / 2, y: point.y - size / 2 });
      layer.insertBefore(node, pointer);
      const frames = [{ opacity: 0.95, scale: box ? 1 : 0.5 }, { opacity: 0, scale: box ? 1 : 1.7 }];
      if (delay && !skipsMotion()) {
        node.style.opacity = "0";
        node.animate(frames, { delay, duration: 480, fill: "forwards" });
        setTimeout(() => node.remove(), 480 + delay);
      } else effect(node, frames, 480);
    }
    function move(to, { width, trace = false, drag = false, from, token, duration: dragDuration } = {}) {
      let origin = from ?? position;
      if (motion) {
        const progress = motion.animation.effect.getComputedTiming().progress;
        if (!from && progress !== null) origin = motion.points[Math.round(progress * (motion.points.length - 1))];
        motion.finish(false, origin);
      }
      position = to;
      pointer.style.translate = translate(to);
      const planned = planMotion(origin, to, width, skipsMotion() ? "off" : pointerMotion);
      const { points } = planned, duration = planned.duration && (dragDuration ?? planned.duration);
      const tail = trace && Math.hypot(to.x - origin.x, to.y - origin.y) > 2 ? path(points, drag, duration) : null;
      if (!duration) return Promise.resolve(true);
      const animation = pointer.animate(points.map((p) => ({ translate: translate(p), rotate: `${p.tilt}deg`, offset: p.offset })), duration);
      return new Promise((resolve) => {
        const finish = (landed, point) => {
          if (motion?.animation !== animation) return;
          clearTimeout(timer);
          motion = void 0;
          if (!landed) tail?.remove();
          const progress = animation.effect.getComputedTiming().progress ?? 0;
          position = point ?? (landed ? to : points[Math.round(progress * (points.length - 1))]);
          pointer.style.translate = translate(position);
          animation.cancel();
          resolve(landed);
        };
        const timer = setTimeout(() => finish(true), duration + 80);
        motion = { animation, points, finish, token };
        animation.onfinish = () => finish(true);
      });
    }
    function stopMotion() {
      if (!skipsMotion()) return;
      motion?.finish(true);
      opacity?.cancel();
      for (const animation of arrow.getAnimations()) animation.cancel();
      for (const node of layer.querySelectorAll(".effect, .trail g")) {
        node.remove();
      }
    }
    reduced.addEventListener("change", stopMotion);
    document.addEventListener("visibilitychange", stopMotion);
    function updatePresence() {
      presence.hidden = !present || !showPresenceBar;
    }
    function avoid(point) {
      if (!point) return;
      if (point.y < 76) presence.classList.add("bottom");
      else if (point.y > innerHeight - 76) presence.classList.remove("bottom");
      if (presence.hidden) return;
      const { left, right, top, bottom } = pause.getBoundingClientRect();
      if (point.x >= left && point.x <= right && point.y >= top && point.y <= bottom) {
        pause.style.pointerEvents = "none";
        clearTimeout(guardTimer);
        guardTimer = setTimeout(() => {
          pause.style.pointerEvents = "";
        }, 400);
      }
    }
    function rest() {
      clearTimeout(restTimer);
      clearTimeout(fadeTimer);
      restTimer = setTimeout(() => {
        label.hidden = true;
        move(restingPoint());
        pointer.style.opacity = ".55";
      }, 1150);
      fadeTimer = setTimeout(() => {
        pointer.style.opacity = "0";
        if (!skipsMotion()) opacity = pointer.animate([{ opacity: 0.55 }, { opacity: 0 }], 350);
      }, 2200);
    }
    async function draw({ action, point, box, from, double, dx, dy, token, approach, duration }) {
      if (!point && action === "scroll") point = position;
      if (!point) return;
      avoid(point);
      clearTimeout(restTimer);
      clearTimeout(fadeTimer);
      pointer.hidden = false;
      opacity?.cancel();
      pointer.style.opacity = "1";
      const direction = Math.abs(dx ?? 0) > Math.abs(dy ?? 0) ? dx < 0 ? "\u2190" : "\u2192" : dy < 0 ? "\u2191" : "\u2193";
      label.textContent = ["scroll", "wheel"].includes(action) ? tr("\u6EDA\u52A8 {0}", direction) : tr(labels[action]) ?? "";
      label.hidden = !label.textContent;
      if (!await move(point, { width: box?.width, trace: true, drag: action === "drag" && !approach, from, token, duration })) return;
      avoid(point);
      if (action === "click" || action === "download") {
        if (!skipsMotion()) arrow.animate([{ scale: 1 }, { scale: 0.86, offset: 0.35 }, { scale: 1 }], { duration: 140, easing: "ease-out" });
        flash(point, 33);
        if (double) flash(point, 45, null, 105);
      } else if (action === "hover") flash(point, 40);
      if (textActions.has(action) && box?.width && box.height) flash(point, 0, box);
      rest();
    }
    function restore(token) {
      clearTimeout(concealments.get(token));
      concealments.delete(token);
      layer.hidden = concealments.size > 0;
    }
    return {
      host,
      avoid,
      refreshLanguage() {
        pause.textContent = tr("\u6682\u505C");
        presence.querySelector(".presence-text").textContent = tr("Mori \u6B63\u5728\u64CD\u4F5C");
      },
      configure(changes) {
        if (changes.pointerMotion && changes.pointerMotion.oldValue !== changes.pointerMotion.newValue) {
          pointerMotion = normalizeSetting("pointerMotion", changes.pointerMotion.newValue);
          layer.dataset.motion = pointerMotion;
          stopMotion();
        }
        if (changes.showPresenceBar && changes.showPresenceBar.oldValue !== changes.showPresenceBar.newValue) {
          showPresenceBar = normalizeSetting("showPresenceBar", changes.showPresenceBar.newValue);
          updatePresence();
        }
      },
      async command({ type, token, ...visual }) {
        if (type === "begin") {
          clearTimeout(statusTimer);
          operations.add(token);
          avoid(visual.point);
          present = true;
          updatePresence();
        } else if (type === "end") {
          if (operations.delete(token) && !operations.size) statusTimer = setTimeout(() => {
            present = false;
            updatePresence();
          }, 1e3);
        } else if (type === "draw") {
          const flight = draw({ ...visual, token });
          if (visual.wait) await flight;
          else void flight.catch(() => {
          });
        } else if (type === "cancel") {
          if (motion?.token === token) {
            motion.finish(false);
            rest();
          }
        } else if (type === "mute") {
          motion?.finish(false);
          pointer.hidden = true;
          trail.replaceChildren();
          layer.querySelectorAll(".effect").forEach((node) => node.remove());
        } else if (type === "conceal") {
          clearTimeout(concealments.get(token));
          concealments.set(token, setTimeout(() => restore(token), 15e3));
          layer.hidden = true;
          await afterFrames(2);
        } else if (type === "restore") restore(token);
      },
      destroy() {
        host.remove();
        reduced.removeEventListener("change", stopMotion);
        document.removeEventListener("visibilitychange", stopMotion);
        motion?.finish(false);
        for (const timer of [restTimer, fadeTimer, statusTimer, guardTimer, ...concealments.values()]) clearTimeout(timer);
      }
    };
  }
  if (typeof document !== "undefined" && !globalThis.__EMAO_OVERLAY__) {
    let overlay;
    globalThis.__EMAO_OVERLAY__ = { avoid: (point) => overlay?.avoid(point) };
    const api = globalThis.browser ?? globalThis.chrome;
    void watchLanguage(api, () => overlay?.refreshLanguage());
    api.storage.onChanged.addListener((changes, area) => {
      if (area === "local") overlay?.configure(changes);
    });
    api.runtime.onMessage.addListener((message, sender, reply) => {
      const command = message?.emaoOverlay;
      if (sender.id !== api.runtime.id || !command) return;
      if (command.type === "destroy") {
        overlay?.destroy();
        overlay = void 0;
      }
      if (["begin", "draw"].includes(command.type) && !overlay?.host.isConnected) {
        overlay?.destroy();
        if (document.documentElement) overlay = mount(command.preferences);
      }
      Promise.resolve(overlay?.command(command)).then(() => reply(true), () => reply(false));
      return true;
    });
  }
})();
