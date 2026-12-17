/* Tone UI v1.2.0 · MIT · see tone-LICENSE.txt */
var MoriTone = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // adapters/shared/tone-ui.js
  var tone_ui_exports = {};
  __export(tone_ui_exports, {
    bindSelect: () => bindSelect,
    control: () => control,
    createFocusTrap: () => Ae2,
    createRovingFocus: () => de,
    createShortcut: () => bt2,
    enter: () => enter,
    exit: () => exit,
    isImeComposingEvent: () => G,
    syncSelect: () => syncSelect,
    toneToast: () => ca
  });

  // adapters/shared/tone/tone-vanilla.js
  function We(e) {
    return e ?? (typeof document < "u" ? document.documentElement : null);
  }
  function mt(e) {
    let t = We(e);
    return t && (t.classList.contains("dark") || t.getAttribute("data-theme") === "dark" || t.getAttribute("data-tone-mode") === "dark") ? "dark" : "light";
  }
  function gt(e, t) {
    let n = We(t);
    n && (n.classList.add("tone-theme-switching"), n.classList.toggle("dark", e === "dark"), n.setAttribute("data-theme", e), n.setAttribute("data-tone-mode", e), n.style.colorScheme = e, typeof window < "u" && typeof window.requestAnimationFrame == "function" ? window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        n.classList.remove("tone-theme-switching");
      });
    }) : n.classList.remove("tone-theme-switching"));
  }
  function Ut(e) {
    let t = We(e)?.getAttribute("data-tone-density");
    return t === "compact" || t === "spacious" ? t : "default";
  }
  function Gt(e, t) {
    let n = We(t);
    n && (e === "default" ? n.removeAttribute("data-tone-density") : n.setAttribute("data-tone-density", e));
  }
  function jt(e, t) {
    let n = We(t);
    n && (e === "instant" ? n.setAttribute("data-tone-motion", "instant") : n.removeAttribute("data-tone-motion"));
  }
  function Wt(e, t) {
    let n = We(t);
    n && (e === "solid" ? n.setAttribute("data-tone-surface", "solid") : n.removeAttribute("data-tone-surface"));
  }
  function Jt(e, t) {
    let n = We(t);
    n && (e === "15" ? n.removeAttribute("data-tone-font-size") : n.setAttribute("data-tone-font-size", e));
  }
  function no(e) {
    let t = e.trim().toLowerCase();
    return t === "zh" || t === "zh-cn" || t === "zh-hans" ? "zh-CN" : t === "zh-tw" || t === "zh-hant" || t === "zh-hk" ? "zh-TW" : t === "en" ? "en-US" : t === "ja" || t === "jp" ? "ja-JP" : t === "ko" ? "ko-KR" : t === "fr" ? "fr-FR" : t === "de" ? "de-DE" : t === "es" ? "es-ES" : t === "pt" ? "pt-BR" : t === "ar" ? "ar-SA" : e.trim() || "en-US";
  }
  function ro(e) {
    let t = e.trim().toLowerCase();
    return t === "zh" || t === "zh-cn" || t === "zh-hans" ? [{ threshold: 1, suffix: "" }, { threshold: 1e4, suffix: "\u4E07" }, { threshold: 1e8, suffix: "\u4EBF" }, { threshold: 1e12, suffix: "\u4E07\u4EBF" }] : t === "zh-tw" || t === "zh-hant" || t === "zh-hk" ? [{ threshold: 1, suffix: "" }, { threshold: 1e4, suffix: "\u842C" }, { threshold: 1e8, suffix: "\u5104" }, { threshold: 1e12, suffix: "\u5146" }] : t === "ja" || t === "ja-jp" || t === "jp" ? [{ threshold: 1, suffix: "" }, { threshold: 1e4, suffix: "\u4E07" }, { threshold: 1e8, suffix: "\u5104" }, { threshold: 1e12, suffix: "\u5146" }] : t === "ko" || t === "ko-kr" ? [{ threshold: 1, suffix: "" }, { threshold: 1e4, suffix: "\uB9CC" }, { threshold: 1e8, suffix: "\uC5B5" }, { threshold: 1e12, suffix: "\uC870" }] : [{ threshold: 1, suffix: "" }, { threshold: 1e3, suffix: "K" }, { threshold: 1e6, suffix: "M" }, { threshold: 1e9, suffix: "B" }, { threshold: 1e12, suffix: "T" }];
  }
  function Wn(e, t) {
    let n = Wn, r = n._cache ??= /* @__PURE__ */ new Map(), i = `${e}|${t}`, a = r.get(i);
    if (a !== void 0) return a;
    let s;
    try {
      s = new Intl.NumberFormat(e, { style: "currency", currency: t, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((o) => o.type === "currency")?.value ?? t;
    } catch {
      s = `${t} `;
    }
    if (r.size >= 64) {
      let c = r.keys().next().value;
      c !== void 0 && r.delete(c);
    }
    return r.set(i, s), s;
  }
  function qt(e, t) {
    let n = t?.fallback ?? "\u2014";
    if (e == null || typeof e != "number" || !Number.isFinite(e)) return n;
    let r = qt, i = r._nf ??= /* @__PURE__ */ new Map(), a = (m, y) => {
      let g = `${m}|${y.style ?? "decimal"}|${y.currency ?? ""}|${y.currencyDisplay ?? ""}|${y.minimumFractionDigits ?? ""}|${y.maximumFractionDigits ?? ""}`, v = i.get(g);
      if (v) return v;
      let S = new Intl.NumberFormat(m, y);
      if (i.size >= 128) {
        let w = i.keys().next().value;
        w !== void 0 && i.delete(w);
      }
      return i.set(g, S), S;
    }, s = t?.locale ?? "zh", c = no(s), o = e < 0, l = Math.abs(e), d = t?.asciiMinus ? "-" : "\u2212", u = t?.decimals, p = t?.signDisplay ?? "auto", f;
    if (t?.percent) f = a(c, u !== void 0 ? { style: "percent", minimumFractionDigits: u, maximumFractionDigits: u } : { style: "percent", maximumFractionDigits: 2 }).format(l);
    else if (t?.compact) {
      let m = ro(s), y = 0;
      for (let P = m.length - 1; P > 0; P -= 1) if (l >= m[P].threshold) {
        y = P;
        break;
      }
      let g = l / m[y].threshold, v = u !== void 0 ? u : m[y].suffix ? g >= 100 ? 0 : 1 : 2;
      for (; y < m.length - 1; ) {
        let P = m[y + 1].threshold / m[y].threshold, x = 10 ** v;
        if (Math.round((g + Number.EPSILON) * x) / x >= P) y += 1, g = l / m[y].threshold, v = u !== void 0 ? u : g >= 100 ? 0 : 1;
        else break;
      }
      let S = m[y].suffix, F = `${a(c, u !== void 0 ? { minimumFractionDigits: u, maximumFractionDigits: u } : { maximumFractionDigits: v }).format(g)}${S}`;
      f = t.currency ? `${Wn(c, t.currency)}${F}` : F;
    } else if (t?.currency) try {
      let m = { style: "currency", currency: t.currency, currencyDisplay: "narrowSymbol", ...u !== void 0 ? { minimumFractionDigits: u, maximumFractionDigits: u } : {} };
      f = a(c, m).format(l);
    } catch {
      let m = u !== void 0 ? { minimumFractionDigits: u, maximumFractionDigits: u } : { maximumFractionDigits: 2 };
      f = `${t.currency} ${a(c, m).format(l)}`;
    }
    else f = a(c, u !== void 0 ? { minimumFractionDigits: u, maximumFractionDigits: u } : { maximumFractionDigits: 3 }).format(l);
    let h = /[1-9]/.test(f);
    return p === "never" ? f : o && h ? `${d}${f}` : !o && (p === "always" || p === "exceptZero" && h) ? `+${f}` : f;
  }
  var yt = [0.23, 1, 0.32, 1];
  var bt = [0.4, 0, 1, 1];
  var xe = { instant: 0.075, micro: 0.11, control: 0.16, surface: 0.22, panel: 0.22, sheet: 0.3, spring: 0.26, springSnappy: 0.24, springTactile: 0.29, springFluid: 0.26, springGentle: 0.37, roll: 0.44, pageExit: 0.12, pageEnter: 0.18 };
  var Jn = { control: 0.98, card: 0.99, icon: 0.95 };
  var nt = { tight: 0.025, base: 0.04, maxTotal: 0.16 };
  function qn(e, t = nt.base, n = nt.maxTotal) {
    return e <= 0 || t <= 0 || n <= 0 ? 0 : Math.round(Math.min(e * t, n) * 1e4) / 1e4;
  }
  var Zn = { type: "spring", stiffness: 520, damping: 38, mass: 0.9 };
  var Yn = { type: "spring", stiffness: 320, damping: 34, mass: 1 };
  var Xn = { type: "spring", stiffness: 500, damping: 30, mass: 0.8 };
  var Qn = { type: "spring", stiffness: 420, damping: 34, mass: 0.85 };
  var Ra = { duration: xe.control, ease: yt };
  var wa = { duration: xe.micro, ease: bt };
  var Ca = { duration: xe.pageEnter, ease: yt };
  var Ma = { duration: xe.pageExit, ease: bt };
  function Ae(e) {
    return (e ?? (typeof document < "u" ? document.documentElement : null))?.getAttribute("data-tone-motion") === "instant" ? "instant" : typeof window < "u" && typeof window.matchMedia == "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "reduced" : "normal";
  }
  function er(e, t = '[data-state="active"], [aria-selected="true"]') {
    let n = false, r = null, i = () => {
      let c = e.querySelector(t);
      if (!c) {
        e.style.setProperty("--tone-indicator-opacity", "0");
        return;
      }
      let o = e.getBoundingClientRect(), l = c.getBoundingClientRect(), d = c.offsetLeft || Math.round((l.left - o.left) * 100) / 100, u = c.offsetTop || Math.round((l.top - o.top) * 100) / 100, p = c.offsetWidth || Math.round(l.width * 100) / 100, f = c.offsetHeight || Math.round(l.height * 100) / 100;
      e.style.setProperty("--tone-indicator-x", `${d}px`), e.style.setProperty("--tone-indicator-y", `${u}px`), e.style.setProperty("--tone-indicator-w", `${p}px`), e.style.setProperty("--tone-indicator-h", `${f}px`), e.style.setProperty("--tone-indicator-opacity", "1"), e.setAttribute("data-tone-indicator", "ready"), n || (n = true, typeof window < "u" && typeof window.requestAnimationFrame == "function" ? r = window.requestAnimationFrame(() => {
        r = null, e.setAttribute("data-tone-indicator-animated", "true");
      }) : e.setAttribute("data-tone-indicator-animated", "true"));
    };
    i();
    let a = typeof ResizeObserver < "u" ? new ResizeObserver(() => i()) : null;
    a?.observe(e);
    let s = typeof MutationObserver < "u" ? new MutationObserver(() => i()) : null;
    return s?.observe(e, { subtree: true, attributes: true, attributeFilter: ["data-state", "aria-selected"] }), { sync: i, destroy: () => {
      r !== null && typeof window < "u" && (window.cancelAnimationFrame(r), r = null), a?.disconnect(), s?.disconnect(), e.removeAttribute("data-tone-indicator"), e.removeAttribute("data-tone-indicator-animated");
    } };
  }
  function tr(e) {
    return e.replace(/^\/(zh-tw|zh|en|ja|ko|fr|de|es|pt|ar)(?=\/|$)/, "").split("/").filter(Boolean);
  }
  function nr() {
    return typeof document < "u" && typeof document.startViewTransition == "function";
  }
  function rr(e, t) {
    let n = tr(e), r = tr(t);
    return n.length === 0 || r.length === 0 || n[0] !== r[0] ? "sibling" : r.length > n.length ? "forward" : r.length < n.length ? "back" : "sibling";
  }
  function or(e, t) {
    let n = t?.kind ?? "sibling";
    if (typeof document > "u" || n === "none") return e(), null;
    let r = document.documentElement, i = typeof window < "u" && typeof window.matchMedia == "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches, a = r.getAttribute("data-tone-motion") === "instant", s = document;
    if (i || a || typeof s.startViewTransition != "function") return e(), null;
    r.dataset.toneNavDir = n;
    let c = () => {
      r.dataset.toneNavDir === n && delete r.dataset.toneNavDir;
    };
    try {
      let o = t?.types ?? [n], l = s.startViewTransition({ update: e, types: o });
      return l?.finished?.then(c, c), l ?? null;
    } catch {
      try {
        let o = s.startViewTransition(e);
        return o?.finished?.then(c, c), o ?? null;
      } catch {
        return c(), e(), null;
      }
    }
  }
  var vt = false;
  var ht = null;
  var ar = 0;
  var oo = /* @__PURE__ */ new Set();
  var ao = 25;
  function sr() {
    return vt;
  }
  function lr(e) {
    vt !== e && (vt = e, oo.forEach((t) => t(e)));
  }
  var io = { tick: [1200, 620, 9e-3, 0.032, "sine"], "toggle-on": [680, 1040, 0.014, 0.036, "sine"], "toggle-off": [880, 540, 0.014, 0.032, "sine"], confirm: [740, 1110, 0.022, 0.038, "triangle"], error: [260, 165, 0.024, 0.042, "triangle"], pop: [480, 780, 0.012, 0.034, "sine"] };
  function ir(e, t, n) {
    let [r, i, a, s, c] = io[t], o = e.currentTime, l = e.createOscillator(), d = e.createGain(), u = Math.min(0.08, s * n);
    l.type = c, l.frequency.setValueAtTime(r, o), l.frequency.exponentialRampToValueAtTime(Math.max(40, i), o + a), d.gain.setValueAtTime(1e-4, o), d.gain.linearRampToValueAtTime(u, o + 2e-3), d.gain.exponentialRampToValueAtTime(1e-4, o + a), l.addEventListener("ended", () => {
      try {
        l.disconnect(), d.disconnect();
      } catch {
      }
    }, { once: true }), l.connect(d), d.connect(e.destination), l.start(o), l.stop(o + a + 4e-3);
  }
  function ge(e = "tick", t) {
    if (!(t?.force || t?.allowGlobal || vt) || typeof window > "u" || typeof document < "u" && document.documentElement.getAttribute("data-tone-motion") === "instant" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
    let r = Math.max(0, Math.min(1, t?.volume ?? 1));
    if (r <= 0) return false;
    let i = t?.bypassCooldown ?? !!t?.force, a = typeof performance < "u" ? performance.now() : Date.now();
    if (!i && a - ar < ao) return false;
    ar = a;
    try {
      let s = window.AudioContext ?? window.webkitAudioContext;
      if (!s) return false;
      (!ht || ht.state === "closed") && (ht = new s());
      let c = ht;
      return c.state === "suspended" ? (c.resume().then(() => {
        c.state === "running" && ir(c, e, r);
      }).catch(() => {
      }), true) : (ir(c, e, r), true);
    } catch {
      return false;
    }
  }
  var cr = "1.2.0";
  var Ia = `v${cr.split(".").slice(0, 2).join(".")}`;
  var ot = `cubic-bezier(${yt.join(", ")})`;
  var so = `cubic-bezier(${bt.join(", ")})`;
  var lo = /^(transform|translate|scale|rotate|clip-path|clipPath)$/i;
  var co = { snappy: Zn, tactile: Xn, fluid: Qn, gentle: Yn };
  var Tt = { finished: Promise.resolve(), animations: [], cancel: () => {
  } };
  var dr = /* @__PURE__ */ new WeakMap();
  var ur = (e) => e.replace(/-([a-z])/g, (t, n) => n.toUpperCase());
  var rt = (e) => e.replace(/[A-Z]/g, (t) => `-${t.toLowerCase()}`);
  var Zt = () => typeof performance < "u" ? performance.now() : Date.now();
  var uo = () => {
    let e = typeof window < "u" ? window.__toneSlow : 1;
    return typeof e == "number" && Number.isFinite(e) && e > 1 ? e : 1;
  };
  var St = (e) => {
    try {
      e?.cancel();
    } catch {
    }
  };
  var pr = (e) => e && typeof e.getAnimations == "function" ? e.getAnimations().filter((t) => t.playState === "running") : [];
  var mr = (e) => ({ finished: e.finished.then(() => {
  }).catch(() => {
  }), animations: [e], cancel: () => St(e) });
  function po(e = {}) {
    let t = co[e.preset ?? "fluid"];
    if (e.stiffness !== void 0 || e.damping !== void 0) return { k: Math.max(1, e.stiffness ?? t.stiffness ?? 420), c: Math.max(0.1, e.damping ?? t.damping ?? 34), m: Math.max(0.05, e.mass ?? t.mass ?? 0.85) };
    if (e.response !== void 0) {
      let n = Math.max(0.05, e.mass ?? 1), r = 2 * Math.PI / Math.max(0.05, e.response), i = n * r * r, a = Math.max(-0.95, Math.min(0.95, e.bounce ?? 0.1)), s = a >= 0 ? 1 - a : 1 / (1 + a);
      return { k: i, c: 2 * s * Math.sqrt(i * n), m: n };
    }
    return { k: t.stiffness ?? 420, c: t.damping ?? 34, m: t.mass ?? 0.85 };
  }
  function Yt(e = {}) {
    let { k: t, c: n, m: r } = po(e), i = e.velocity ?? 0, a = Math.sqrt(t / r), s = n / (2 * Math.sqrt(t * r)), c = (f) => {
      if (f <= 0) return [0, i];
      if (s < 1 - 1e-6) {
        let F = a * Math.sqrt(1 - s * s), P = Math.exp(-s * a * f), x = (i - s * a) / F, C = Math.cos(F * f), D = Math.sin(F * f);
        return [1 + P * (-C + x * D), P * ((s * a + F * x) * C + (-s * a * x + F) * D)];
      }
      if (Math.abs(s - 1) <= 1e-6) {
        let F = Math.exp(-a * f), P = i - a;
        return [1 + F * (-1 + P * f), F * (P - a * (-1 + P * f))];
      }
      let h = a * Math.sqrt(s * s - 1), m = -s * a + h, y = -s * a - h, g = (i + y) / (m - y), v = -1 - g, S = Math.exp(m * f), w = Math.exp(y * f);
      return [1 + g * S + v * w, g * m * S + v * y * w];
    }, o = 0, l = 1500;
    for (let f = 1; f <= 1500; f += 1) {
      let [h, m] = c(f / 1e3);
      if (Math.abs(h - 1) <= 5e-3 && Math.abs(m) / a <= 75e-4) {
        if (++o >= 36) {
          l = f - 35;
          break;
        }
      } else o = 0;
    }
    let d = Math.max(80, Math.ceil(l / 10) * 10), u = Math.max(8, e.steps ?? 24), p = [0];
    for (let f = 1; f < u; f += 1) p.push(Math.round(c(f / u * (d / 1e3))[0] * 1e4) / 1e4);
    return p.push(1), { durationMs: d, easing: `linear(${p.join(", ")})`, values: p, at: (f) => c(f)[0] };
  }
  function $e(e, t, n = {}) {
    let r = Object.entries(t);
    if (!r.length) return Tt;
    let i = n.mode ?? Ae(), a = dr.get(e);
    a || dr.set(e, a = /* @__PURE__ */ new Map());
    let s = (g) => {
      St(a.get(g)), a.delete(g);
    };
    if (i === "instant" || typeof e.animate != "function") {
      for (let [g, v] of r) {
        let S = ur(g);
        s(S), e.style.setProperty(rt(S), String(v));
      }
      return Tt;
    }
    let c = typeof getComputedStyle == "function" ? getComputedStyle(e) : null, o = {}, l = {}, d = [];
    for (let [g, v] of r) {
      let S = ur(g);
      if (i === "reduced" && lo.test(S)) {
        s(S), e.style.setProperty(rt(S), String(v));
        continue;
      }
      let w = c?.getPropertyValue(rt(S)).trim();
      s(S), o[S] = w || (S === "opacity" ? "1" : "none"), l[S] = String(v), d.push(S);
    }
    if (!d.length) return Tt;
    let u = n.spring ? Yt(n.spring) : null, p = e.animate([o, l], { duration: i === "reduced" ? 120 : n.duration ?? u?.durationMs ?? xe.control * 1e3, delay: i === "reduced" ? 0 : n.delay ?? 0, easing: i === "reduced" ? "ease-out" : n.easing ?? u?.easing ?? ot, fill: "forwards" });
    for (let g of d) a.set(g, p);
    let f = false, h = () => {
      for (let g of d) a.get(g) === p && a.delete(g);
    }, m = () => {
      f || (f = true, h(), St(p));
    };
    if (n.signal) {
      if (n.signal.aborted) return m(), { finished: Promise.resolve(), animations: [], cancel: m };
      n.signal.addEventListener("abort", m, { once: true });
    }
    return { finished: p.finished.then(() => {
      if (!f) {
        for (let g of d) a.get(g) === p && e.style.setProperty(rt(g), String(l[g]));
        h(), St(p);
      }
    }).catch(h), animations: [p], cancel: m };
  }
  function gr(e, t = {}) {
    let n = t.scale ?? Jn.control, r = t.durationIn ?? 90, i = false, a = () => {
      i || e.hasAttribute("disabled") || e.getAttribute("aria-disabled") === "true" || (i = true, Ae() === "normal" && $e(e, { transform: `scale(${n})` }, { duration: r, easing: ot }));
    }, s = () => {
      if (i) {
        if (i = false, Ae() !== "normal") {
          e.style.transform = "";
          return;
        }
        $e(e, { transform: "scale(1)" }, { spring: { stiffness: 720, damping: 36, mass: 0.7 } }).finished.then(() => {
          i || (e.style.transform = "");
        });
      }
    }, l = [["pointerdown", a], ["pointerup", s], ["pointercancel", s], ["pointerleave", s], ["keydown", (d) => {
      let u = d.key;
      (u === " " || u === "Enter") && a();
    }], ["keyup", (d) => {
      let u = d.key;
      (u === " " || u === "Enter") && s();
    }], ["blur", s]];
    for (let [d, u] of l) e.addEventListener(d, u);
    return () => {
      for (let [d, u] of l) e.removeEventListener(d, u);
    };
  }
  function yr(e, t = {}) {
    let n = t.mode ?? Ae();
    return n === "instant" ? (e.style.opacity = "1", e.style.transform = "", Tt) : (e.style.opacity = "0", n === "normal" && (e.style.transform = `translate3d(0, ${t.y ?? 4}px, 0) scale(${Math.max(0.95, t.scale ?? 0.97)})`), $e(e, n === "normal" ? { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" } : { opacity: 1 }, { duration: t.duration ?? xe.control * 1e3, easing: t.easing ?? ot, mode: n }));
  }
  function fr(e) {
    return e.endsWith("ms") ? Number.parseFloat(e) || 0 : e.endsWith("s") ? (Number.parseFloat(e) || 0) * 1e3 : 0;
  }
  function fo(e) {
    let t = typeof getComputedStyle == "function" ? getComputedStyle(e) : null, n = t?.transitionDuration || e.style.transitionDuration || "", r = t?.transitionDelay || e.style.transitionDelay || "", i = n.split(",").map((c) => c.trim()), a = r.split(",").map((c) => c.trim()), s = 0;
    for (let c = 0; c < i.length; c += 1) {
      let o = fr(i[c] ?? "");
      o > 0 && (s = Math.max(s, o + fr(a[c] ?? a[0] ?? "")));
    }
    return s;
  }
  function at(e, t = {}) {
    let n = t.mode ?? Ae();
    if (n === "instant") {
      if (!t.cssDriven && t.to) for (let [s, c] of Object.entries(t.to)) e.style.setProperty(rt(s), String(c));
      return t.onComplete?.(), { finished: Promise.resolve(true), sync: true, cancel: () => {
      } };
    }
    if (t.cssDriven) {
      let s = pr(e), c = fo(e);
      if (!s.length && c <= 0) return t.onComplete?.(), { finished: Promise.resolve(true), sync: true, cancel: () => {
      } };
      let o = false, l = false, d = null, u, p = new Promise((g) => {
        u = g;
      }), f = () => {
        d !== null && typeof window < "u" && (window.clearTimeout(d), d = null), e.removeEventListener("transitionend", y), e.removeEventListener("transitioncancel", y), t.signal?.removeEventListener("abort", m);
      }, h = () => {
        o || l || (o = true, f(), t.onComplete?.(), u(true));
      }, m = () => {
        o || l || (l = true, f(), u(false));
      }, y = (g) => {
        g.target === e && h();
      };
      return t.signal?.aborted ? (m(), { finished: p, sync: true, cancel: m }) : (t.signal?.addEventListener("abort", m, { once: true }), e.addEventListener("transitionend", y), e.addEventListener("transitioncancel", y), s.length && Promise.allSettled(s.map((g) => g.finished)).then(() => {
        l || h();
      }), typeof window < "u" && (d = window.setTimeout(() => {
        let g = pr(e);
        g.length ? Promise.allSettled(g.map((v) => v.finished)).then(() => {
          l || h();
        }) : h();
      }, Math.max(c, 120) * uo() + 120)), { finished: p, sync: false, cancel: m });
    }
    let r = t.to ?? (n === "normal" ? { opacity: 0, transform: "translate3d(0, 4px, 0) scale(0.97)" } : { opacity: 0 }), i = $e(e, r, { duration: t.duration ?? xe.micro * 1e3, easing: t.easing ?? so, mode: n, signal: t.signal }), a = false;
    return { finished: i.finished.then(() => a ? false : (t.onComplete?.(), true)), sync: !i.animations.length, cancel: () => {
      a = true, i.cancel();
    } };
  }
  function br(e, t, n = {}) {
    let r = n.mode ?? Ae(), i = (n.stepMs ?? nt.base * 1e3) / 1e3, a = (n.maxTotalMs ?? nt.maxTotal * 1e3) / 1e3, s = 0;
    for (let c of e) t(c, r === "normal" ? Math.round(qn(s, i, a) * 1e3) : 0, s), s += 1;
  }
  function Xt(e, t) {
    let n = Math.max(1, e.width) / Math.max(1, e.height), r = Math.max(1, t.width) / Math.max(1, t.height);
    return Math.max(n / r, r / n);
  }
  function Qt(e, t, n, r = {}) {
    let i = r.mode ?? Ae();
    if (i !== "normal" || typeof e.animate != "function") return $e(e, { opacity: 1 }, { duration: 120, mode: i });
    let a = Math.max(1, n.width), s = Math.max(1, n.height), c = r.radius ?? "var(--tone-radius-xl, 22px)", o = `${Math.round(Math.max(0, t.top - n.top))}px ${Math.round(Math.max(0, n.left + a - t.left - t.width))}px ${Math.round(Math.max(0, n.top + s - t.top - t.height))}px ${Math.round(Math.max(0, t.left - n.left))}px`, l = Math.round((t.left + t.width / 2 - (n.left + a / 2)) * 0.2), d = Math.round((t.top + t.height / 2 - (n.top + s / 2)) * 0.2);
    return mr(e.animate([{ clipPath: `inset(${o} round ${c})`, transform: `translate3d(${l}px, ${d}px, 0) scale(0.96)`, opacity: 0.72 }, { clipPath: `inset(0px 0px 0px 0px round ${c})`, transform: "translate3d(0, 0, 0) scale(1)", opacity: 1 }], { duration: r.duration ?? xe.surface * 1e3, easing: r.easing ?? ot }));
  }
  function hr(e, t, n = {}) {
    let r = e instanceof HTMLElement ? [e] : Array.from(e), i = n.mode ?? Ae(), a = n.maxAspectDelta ?? 1.25, s = r.map((o) => [o, o.getBoundingClientRect()]);
    if (t(), i !== "normal") return [];
    let c = [];
    for (let [o, l] of s) {
      let d = o.getBoundingClientRect(), u = l.left - d.left, p = l.top - d.top;
      Math.abs(u) < 0.5 && Math.abs(p) < 0.5 && Math.abs(l.width - d.width) < 0.5 && Math.abs(l.height - d.height) < 0.5 || (n.forceClip || Xt(l, d) > a && Math.max(d.width, d.height) >= 80 ? c.push(Qt(o, l, d, { duration: n.duration, easing: n.easing, mode: i })) : typeof o.animate == "function" && c.push(mr(o.animate([{ transformOrigin: "top left", transform: `translate3d(${u}px, ${p}px, 0) scale(${d.width ? l.width / d.width : 1}, ${d.height ? l.height / d.height : 1})` }, { transformOrigin: "top left", transform: "translate3d(0, 0, 0) scale(1, 1)" }], { duration: n.duration ?? xe.surface * 1e3, easing: n.easing ?? ot }))));
    }
    return c;
  }
  function kt(e, t, n = 0.32) {
    let r = Math.abs(e);
    if (r <= t) return e;
    if (n <= 0 || t <= 0) return Math.sign(e) * Math.min(r, Math.max(0, t));
    let i = r - t;
    return Math.sign(e) * (t + i * n * t / (i * n + t));
  }
  function vr(e, t = {}) {
    let n = t.axis ?? "both", r = t.elastic ?? 0.32, i = false, a = false, s = null, c = 0, o = 0, l = 0, d = 0, u = 0, p = 0, f = null, h = [], m = (P, x, C) => x !== void 0 && P < x ? x - kt(x - P, 120, r) : C !== void 0 && P > C ? C + kt(P - C, 120, r) : P, y = () => {
      let P = Zt() - 120;
      for (; h.length > 2 && h[0][0] < P; ) h.shift();
      if (h.length < 2) return [0, 0];
      let [x, C, D] = h[0], [R, j2, N2] = h[h.length - 1], X2 = Math.max(1, R - x) / 1e3;
      return [(j2 - C) / X2, (N2 - D) / X2];
    }, g = (P, x, C, D) => {
      if (t.snapPoints?.length) {
        let R = P + x * 0.12;
        return t.snapPoints.reduce((j2, N2) => Math.abs(N2 - R) < Math.abs(j2 - R) ? N2 : j2, t.snapPoints[0]);
      }
      return Math.min(D ?? 1 / 0, Math.max(C ?? -1 / 0, P));
    }, v = (P) => {
      let x = P;
      if (x.button === 0) {
        f?.cancel(), f = null, i = true, a = false, s = x.pointerId, c = x.clientX, o = x.clientY, l = u, d = p, h.length = 0, h.push([Zt(), u, p]);
        try {
          e.setPointerCapture?.(x.pointerId);
        } catch {
        }
      }
    }, S = (P) => {
      let x = P;
      if (!i || s !== null && x.pointerId !== s) return;
      let C = n === "y" ? 0 : x.clientX - c, D = n === "x" ? 0 : x.clientY - o;
      !a && Math.hypot(C, D) > 4 && (a = true), u = m(l + C, t.bounds?.minX, t.bounds?.maxX), p = m(d + D, t.bounds?.minY, t.bounds?.maxY), e.style.transform = `translate3d(${u}px, ${p}px, 0)`, h.push([Zt(), u, p]);
      let [R, j2] = y();
      t.onMove?.({ x: u, y: p, vx: R, vy: j2 });
    }, w = () => {
      if (!i) return;
      if (i = false, s !== null) {
        try {
          e.releasePointerCapture?.(s);
        } catch {
        }
        s = null;
      }
      let [P, x] = y(), C = n === "y" ? 0 : g(u, P, t.bounds?.minX, t.bounds?.maxX), D = n === "x" ? 0 : g(p, x, t.bounds?.minY, t.bounds?.maxY);
      t.onRelease?.({ x: u, y: p, vx: P, vy: x, targetX: C, targetY: D });
      let R = Math.hypot(C - u, D - p), j2 = R > 1 ? Math.max(-18, Math.min(18, ((C - u) * P + (D - p) * x) / (R * R))) : 0;
      u = C, p = D, f = $e(e, { transform: `translate3d(${C}px, ${D}px, 0)` }, { spring: { preset: t.spring?.preset ?? "fluid", ...t.spring, velocity: j2 } });
    }, F = (P) => {
      a && (P.preventDefault(), P.stopPropagation(), a = false);
    };
    return e.addEventListener("pointerdown", v), e.addEventListener("pointermove", S), e.addEventListener("pointerup", w), e.addEventListener("pointercancel", w), e.addEventListener("click", F, true), () => {
      f?.cancel(), e.removeEventListener("pointerdown", v), e.removeEventListener("pointermove", S), e.removeEventListener("pointerup", w), e.removeEventListener("pointercancel", w), e.removeEventListener("click", F, true);
    };
  }
  function Je(e) {
    return Math.max(0, Math.min(255, Math.round(e)));
  }
  function en(e) {
    return Je(e).toString(16).padStart(2, "0");
  }
  function sn(e) {
    return `#${en(e.r)}${en(e.g)}${en(e.b)}`;
  }
  function it(e) {
    let t = e.trim().toLowerCase();
    if (!t.startsWith("#")) return null;
    let n = t.slice(1);
    if (!/^[0-9a-f]+$/.test(n)) return null;
    let r = 0, i = 0, a = 0, s = 1;
    if (n.length === 3 || n.length === 4) r = parseInt(n[0] + n[0], 16), i = parseInt(n[1] + n[1], 16), a = parseInt(n[2] + n[2], 16), n.length === 4 && (s = parseInt(n[3] + n[3], 16) / 255);
    else if (n.length === 6 || n.length === 8) r = parseInt(n.slice(0, 2), 16), i = parseInt(n.slice(2, 4), 16), a = parseInt(n.slice(4, 6), 16), n.length === 8 && (s = parseInt(n.slice(6, 8), 16) / 255);
    else return null;
    return Number.isNaN(r) || Number.isNaN(i) || Number.isNaN(a) || Number.isNaN(s) ? null : { r, g: i, b: a, a: s };
  }
  function mo(e) {
    let t = e.trim().match(/^rgba?\(\s*([\d.]+)(%?)\s*[,\s]\s*([\d.]+)(%?)\s*[,\s]\s*([\d.]+)(%?)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/i);
    if (!t) return null;
    let n = t[2] === "%" ? parseFloat(t[1]) / 100 * 255 : parseFloat(t[1]), r = t[4] === "%" ? parseFloat(t[3]) / 100 * 255 : parseFloat(t[3]), i = t[6] === "%" ? parseFloat(t[5]) / 100 * 255 : parseFloat(t[5]), a = t[7] !== void 0 ? t[8] === "%" ? parseFloat(t[7]) / 100 : parseFloat(t[7]) : 1;
    return Number.isNaN(n) || Number.isNaN(r) || Number.isNaN(i) || Number.isNaN(a) ? null : { r: n, g: r, b: i, a };
  }
  function go(e) {
    let t = mo(e);
    return t ? { r: Je(t.r), g: Je(t.g), b: Je(t.b), a: Math.max(0, Math.min(1, t.a)) } : null;
  }
  function tn(e, t, n) {
    let r = n;
    return r < 0 && (r += 1), r > 1 && (r -= 1), r < 1 / 6 ? e + (t - e) * 6 * r : r < 1 / 2 ? t : r < 2 / 3 ? e + (t - e) * (2 / 3 - r) * 6 : e;
  }
  function yo(e) {
    let t = e.trim().match(/^hsla?\(\s*([\d.]+)(?:deg)?\s*[,\s]\s*([\d.]+)%\s*[,\s]\s*([\d.]+)%(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/i);
    if (!t) return null;
    let n = (parseFloat(t[1]) % 360 + 360) % 360 / 360, r = parseFloat(t[2]) / 100, i = parseFloat(t[3]) / 100, a = t[4] !== void 0 ? t[5] === "%" ? parseFloat(t[4]) / 100 : parseFloat(t[4]) : 1;
    if (Number.isNaN(n) || Number.isNaN(r) || Number.isNaN(i) || Number.isNaN(a)) return null;
    let s = i, c = i, o = i;
    if (r !== 0) {
      let l = i < 0.5 ? i * (1 + r) : i + r - i * r, d = 2 * i - l;
      s = tn(d, l, n + 1 / 3), c = tn(d, l, n), o = tn(d, l, n - 1 / 3);
    }
    return { r: s, g: c, b: o, a };
  }
  function bo(e) {
    let t = yo(e);
    return t ? { r: Je(t.r * 255), g: Je(t.g * 255), b: Je(t.b * 255), a: Math.max(0, Math.min(1, t.a)) } : null;
  }
  function _e(e) {
    return it(e) ?? go(e) ?? bo(e);
  }
  function nn(e) {
    let t = e.trim(), n = it(t);
    return n ? n.a < 0.999 ? `rgba(${n.r}, ${n.g}, ${n.b}, ${Number(n.a.toFixed(3))})` : sn(n) : t;
  }
  function Tr(e, t) {
    if (e.a >= 0.999) return e;
    let n = e.a;
    return { r: e.r * n + t.r * (1 - n), g: e.g * n + t.g * (1 - n), b: e.b * n + t.b * (1 - n), a: 1 };
  }
  function rn(e) {
    let t = e / 255;
    return t <= 0.03928 ? t / 12.92 : Math.pow((t + 0.055) / 1.055, 2.4);
  }
  function Sr(e) {
    return 0.2126 * rn(e.r) + 0.7152 * rn(e.g) + 0.0722 * rn(e.b);
  }
  function on(e, t) {
    let n = Sr(e), r = Sr(t), i = Math.max(n, r), a = Math.min(n, r);
    return (i + 0.05) / (a + 0.05);
  }
  function xt(e, t, n = "#ffffff") {
    let r = _e(e), i = _e(t);
    if (!r || !i) return { ratio: 1, formatted: "1.00:1", grade: "FAIL", passesAA: false, passesAAA: false, passesAALarge: false };
    let a = _e(n) ?? { r: 255, g: 255, b: 255, a: 1 }, s = i.a < 0.999 ? Tr(i, a) : i, c = r.a < 0.999 ? Tr(r, s) : r, o = on(c, s), l = Math.round(o * 100) / 100, d = o >= 7, u = o >= 4.5, p = o >= 3, f = d ? "AAA" : u ? "AA" : "FAIL";
    return { ratio: l, formatted: `${l.toFixed(2)}:1`, grade: f, passesAA: u, passesAAA: d, passesAALarge: p };
  }
  function ln(e, t = "#ffffff", n = "#0a0a0a") {
    let r = _e(e);
    if (!r) return t;
    let i = _e(t) ?? { r: 255, g: 255, b: 255, a: 1 }, a = _e(n) ?? { r: 10, g: 10, b: 10, a: 1 }, s = on(i, r), c = on(a, r);
    if (s >= 3) {
      let o = an(t, e), l = an(n, e);
      if (o >= l) return nn(t);
    }
    return s >= c ? nn(t) : nn(n);
  }
  function kr(e) {
    let t = Math.pow(e.r / 255, 2.4), n = Math.pow(e.g / 255, 2.4), r = Math.pow(e.b / 255, 2.4), i = 0.2126729 * t + 0.7151522 * n + 0.072175 * r;
    return i > 0.022 ? i : i + Math.pow(0.022 - i, Math.SQRT2);
  }
  function an(e, t) {
    let n = _e(e), r = _e(t);
    if (!n || !r) return 0;
    let i = kr(n), a = kr(r);
    if (Math.abs(a - i) < 5e-4) return 0;
    let s;
    return a > i ? (s = (Math.pow(a, 0.56) - Math.pow(i, 0.57)) * 1.14, s = s < 0.1 ? 0 : s - 0.027) : (s = (Math.pow(a, 0.65) - Math.pow(i, 0.62)) * 1.14, s = s > -0.1 ? 0 : s + 0.027), Math.round(Math.abs(s * 100));
  }
  var He = '"Tone Sans", "InterVariable", "Inter Variable", "Inter"';
  var Be = '"Tone Display", "Instrument Sans Variable", "Instrument Sans", "Tone Sans", "InterVariable", "Inter Variable", "Inter"';
  var le = '-apple-system, BlinkMacSystemFont, "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Hiragino Sans GB", "Microsoft YaHei UI", sans-serif';
  var ho = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif';
  var ja = [{ id: "misans", labelZh: "\u5C0F\u7C73 MiSans", labelEn: "MiSans VF", tagZh: "\u51E0\u4F55\u5229\u843D", tagEn: "Geometric", vendorZh: "\u5C0F\u7C73 HyperOS", vendorEn: "Xiaomi HyperOS", sourceName: "MiSans VF", npmPackage: "@luzixu/mi-sans", license: "Free Commercial (MiSans License)", attribution: "Xiaomi Inc.", cssHref: "/fonts/tone-fonts-cjk-misans.css", previewStack: '"Tone CJK Sans", "Tone Specimen MiSans", "MiSans VF", "MiSans", sans-serif', zhSansStack: `"Tone CJK Punct Web", "Tone CJK Punct", "Tone CJK Sans", ${He}, "MiSans VF", "MiSans", "Tone CJK Local", "Tone CJK Fallback", ${le}`, zhDisplayStack: `"Tone CJK Punct Web", "Tone CJK Punct", "Tone CJK Sans", ${Be}, "MiSans VF", "MiSans", "Tone CJK Local", "Tone CJK Fallback", ${le}`, enSansStack: `"Tone CJK Sans", ${He}, "MiSans VF", "MiSans", "Tone CJK Local", "Tone CJK Fallback", ${le}`, enDisplayStack: `"Tone CJK Sans", ${Be}, "MiSans VF", "MiSans", "Tone CJK Local", "Tone CJK Fallback", ${le}` }, { id: "harmony", labelZh: "\u534E\u4E3A\u9E3F\u8499", labelEn: "HarmonyOS", tagZh: "\u4EBA\u6587\u4FEE\u957F", tagEn: "Humanist", vendorZh: "\u534E\u4E3A \xB7 \u6C49\u4EEA", vendorEn: "Huawei \xB7 Hanyi", sourceName: "HarmonyOS Sans", npmPackage: "@luzixu/harmonyos-sans", license: "Free Commercial (HarmonyOS Sans License)", attribution: "Huawei Device Co., Ltd.", cssHref: "/fonts/tone-fonts-cjk-harmony.css", previewStack: '"Tone CJK Harmony", "Tone Specimen Harmony", "HarmonyOS Sans", "HarmonyOS Sans SC", sans-serif', zhSansStack: `"Tone CJK Punct Harmony", "Tone CJK Punct", "Tone CJK Harmony", ${He}, "HarmonyOS Sans", "HarmonyOS Sans SC", "Tone CJK Local", "Tone CJK Fallback", ${le}`, zhDisplayStack: `"Tone CJK Punct Harmony", "Tone CJK Punct", "Tone CJK Harmony", ${Be}, "HarmonyOS Sans", "HarmonyOS Sans SC", "Tone CJK Local", "Tone CJK Fallback", ${le}`, enSansStack: `"Tone CJK Harmony", ${He}, "HarmonyOS Sans", "HarmonyOS Sans SC", "Tone CJK Local", "Tone CJK Fallback", ${le}`, enDisplayStack: `"Tone CJK Harmony", ${Be}, "HarmonyOS Sans", "HarmonyOS Sans SC", "Tone CJK Local", "Tone CJK Fallback", ${le}` }, { id: "oppo", labelZh: "OPPO Sans", labelEn: "OPPO Sans", tagZh: "\u6E05\u723D\u73B0\u4EE3", tagEn: "Clean Modern", vendorZh: "OPPO \xB7 \u6C49\u4EEA", vendorEn: "OPPO \xB7 Hanyi", sourceName: "OPPO Sans 4.0", npmPackage: "@luzixu/oppo-sans", license: "Free Commercial (OPPO Sans License)", attribution: "Guangdong OPPO Mobile Telecommunications Corp., Ltd.", cssHref: "/fonts/tone-fonts-cjk-oppo.css", previewStack: '"Tone CJK OPPO", "Tone Specimen OPPO", "OPPO Sans 4.0", "OPPO Sans", sans-serif', zhSansStack: `"Tone CJK Punct OPPO", "Tone CJK Punct", "Tone CJK OPPO", ${He}, "OPPO Sans 4.0", "OPPO Sans", "Tone CJK Local", "Tone CJK Fallback", ${le}`, zhDisplayStack: `"Tone CJK Punct OPPO", "Tone CJK Punct", "Tone CJK OPPO", ${Be}, "OPPO Sans 4.0", "OPPO Sans", "Tone CJK Local", "Tone CJK Fallback", ${le}`, enSansStack: `"Tone CJK OPPO", ${He}, "OPPO Sans 4.0", "OPPO Sans", "Tone CJK Local", "Tone CJK Fallback", ${le}`, enDisplayStack: `"Tone CJK OPPO", ${Be}, "OPPO Sans 4.0", "OPPO Sans", "Tone CJK Local", "Tone CJK Fallback", ${le}` }, { id: "system", labelZh: "\u7CFB\u7EDF\u539F\u751F", labelEn: "System Native", tagZh: "\u82F9\u65B9 \xB7 0 KB", tagEn: "PingFang \xB7 0 KB", vendorZh: "\u7CFB\u7EDF\u81EA\u5E26", vendorEn: "OS Native", sourceName: "PingFang SC / OS Native", npmPackage: null, license: "OS Built-in", attribution: null, cssHref: null, previewStack: ho, zhSansStack: `${He}, ${le}`, zhDisplayStack: `${Be}, ${le}`, enSansStack: `${He}, ${le}`, enDisplayStack: `${Be}, ${le}` }];
  var vo = [{ id: "obsidian", labelZh: "\u7EAF\u58A8", labelEn: "Graphite", noteZh: "Radix Sand 12", noteEn: "Radix Sand 12", source: "Radix Sand 12 \xB7 Pure Ink Monochrome (AAA >= 16:1)", hex: "#1a1a17", isMono: true, calibrated: { light: { accent: "#1a1a17", solid: "#1a1a17", solidHover: "#2e2d2a", active: "#111110", onAccent: "#fdfdfc", ink: "#1a1a17", soft: "#eeeeea", border: "#d4d3cd", ring: "rgba(26, 26, 23, 0.22)", selectionBg: "rgba(26, 26, 23, 0.14)", bgSelected: "rgba(26, 26, 23, 0.07)" }, dark: { accent: "#eeeeec", solid: "#eeeeec", solidHover: "#ddddd8", active: "#ccccc6", onAccent: "#111110", ink: "#eeeeec", soft: "rgba(238, 238, 236, 0.1)", border: "rgba(238, 238, 236, 0.22)", ring: "rgba(238, 238, 236, 0.28)", selectionBg: "rgba(238, 238, 236, 0.2)", bgSelected: "rgba(238, 238, 236, 0.13)" } } }, { id: "terracotta", labelZh: "\u8D64\u9676", labelEn: "Tomato", noteZh: "Radix Tomato AA", noteEn: "Radix Tomato AA", source: "Radix Tomato AA-Calibrated (WCAG >= 4.5:1)", hex: "#cc3a1d", calibrated: { light: { accent: "#cc3a1d", solid: "#cc3a1d", solidHover: "#b73116", active: "#a32911", onAccent: "#ffffff", ink: "#b92c11", soft: "#feebe7", border: "#f9c6bc", ring: "rgba(204, 58, 29, 0.3)", selectionBg: "rgba(204, 58, 29, 0.16)", bgSelected: "rgba(204, 58, 29, 0.09)" }, dark: { accent: "#c43519", solid: "#c43519", solidHover: "#d33e20", active: "#a32911", onAccent: "#ffffff", ink: "#ff977d", soft: "rgba(204, 58, 29, 0.18)", border: "rgba(229, 77, 46, 0.36)", ring: "rgba(255, 151, 125, 0.38)", selectionBg: "rgba(229, 77, 46, 0.24)", bgSelected: "rgba(229, 77, 46, 0.16)" } } }, { id: "cobalt", labelZh: "\u851A\u84DD", labelEn: "Blue", noteZh: "Radix Blue AA", noteEn: "Radix Blue AA", source: "Radix Blue AA-Calibrated (WCAG >= 4.5:1)", hex: "#006fca", calibrated: { light: { accent: "#006fca", solid: "#006fca", solidHover: "#005eb0", active: "#004e94", onAccent: "#ffffff", ink: "#1d5796", soft: "#f2f6fb", border: "#d7e4f2", ring: "rgba(0, 111, 202, 0.28)", selectionBg: "rgba(0, 111, 202, 0.16)", bgSelected: "rgba(0, 111, 202, 0.09)" }, dark: { accent: "#0068c0", solid: "#0068c0", solidHover: "#0b75d1", active: "#0058a6", onAccent: "#ffffff", ink: "#70b8ff", soft: "rgba(0, 112, 204, 0.16)", border: "rgba(0, 144, 255, 0.36)", ring: "rgba(112, 184, 255, 0.38)", selectionBg: "rgba(0, 144, 255, 0.24)", bgSelected: "rgba(0, 144, 255, 0.16)" } } }, { id: "forest", labelZh: "\u9752\u677E", labelEn: "Jade", noteZh: "Radix Jade AA", noteEn: "Radix Jade AA", source: "Radix Jade AA-Calibrated (WCAG >= 4.5:1)", hex: "#1a7e64", calibrated: { light: { accent: "#1a7e64", solid: "#1a7e64", solidHover: "#146b54", active: "#0f5945", onAccent: "#ffffff", ink: "#156f57", soft: "#eef8f3", border: "#cde8db", ring: "rgba(26, 126, 100, 0.28)", selectionBg: "rgba(26, 126, 100, 0.16)", bgSelected: "rgba(26, 126, 100, 0.09)" }, dark: { accent: "#17785e", solid: "#17785e", solidHover: "#1e856a", active: "#12644e", onAccent: "#ffffff", ink: "#1fd8a4", soft: "rgba(27, 127, 101, 0.16)", border: "rgba(41, 163, 131, 0.36)", ring: "rgba(31, 216, 164, 0.38)", selectionBg: "rgba(41, 163, 131, 0.24)", bgSelected: "rgba(41, 163, 131, 0.16)" } } }, { id: "indigo", labelZh: "\u9E22\u5C3E", labelEn: "Iris", noteZh: "Radix Iris", noteEn: "Radix Iris", source: "Radix Iris 9 / 11", hex: "#5b5bd6", calibrated: { light: { accent: "#5b5bd6", solid: "#5b5bd6", solidHover: "#5151cd", active: "#4747b8", onAccent: "#ffffff", ink: "#5753c6", soft: "#f0f1fe", border: "#cbd1fb", ring: "rgba(91, 91, 214, 0.28)", selectionBg: "rgba(91, 91, 214, 0.16)", bgSelected: "rgba(91, 91, 214, 0.09)" }, dark: { accent: "#5b5bd6", solid: "#5b5bd6", solidHover: "#6e6ade", active: "#5151cd", onAccent: "#ffffff", ink: "#b1a9ff", soft: "rgba(91, 91, 214, 0.16)", border: "rgba(91, 91, 214, 0.36)", ring: "rgba(91, 91, 214, 0.38)", selectionBg: "rgba(91, 91, 214, 0.24)", bgSelected: "rgba(91, 91, 214, 0.16)" } } }, { id: "crimson", labelZh: "\u6731\u7802", labelEn: "Red", noteZh: "Radix Red AA", noteEn: "Radix Red AA", source: "Radix Red AA-Calibrated (WCAG >= 4.5:1)", hex: "#ce2d32", calibrated: { light: { accent: "#ce2d32", solid: "#ce2d32", solidHover: "#b82328", active: "#a11c21", onAccent: "#ffffff", ink: "#bf2328", soft: "#fdf1f2", border: "#f4d1d2", ring: "rgba(206, 45, 50, 0.28)", selectionBg: "rgba(206, 45, 50, 0.16)", bgSelected: "rgba(206, 45, 50, 0.09)" }, dark: { accent: "#c6292e", solid: "#c6292e", solidHover: "#d6353a", active: "#a82024", onAccent: "#ffffff", ink: "#ff9592", soft: "rgba(207, 46, 51, 0.16)", border: "rgba(229, 72, 77, 0.36)", ring: "rgba(255, 149, 146, 0.38)", selectionBg: "rgba(229, 72, 77, 0.24)", bgSelected: "rgba(229, 72, 77, 0.16)" } } }];
  function E(e) {
    let t = e.ls, n = e.ds ?? e.ls, r = At(t), i = At(n), a = e.lh ?? (e.isMono ? "#2e2d2a" : ze(Math.max(0.26, r.l - 0.045), r.c, r.h)), s = e.isMono ? "#111110" : ze(Math.max(0.22, r.l - 0.09), r.c, r.h), c = ln(t, "#ffffff", "#111110"), o = e.isMono || xt(e.li, "#f7f7f5").passesAA ? e.li : Ar(At(e.li), "#f7f7f5", "darker", 4.65), l = e.isMono ? "#f3f3f2" : ze(0.966, Math.min(0.024, r.c * 0.16), r.h), d = e.isMono ? "#d8d8d3" : ze(0.878, Math.min(0.068, r.c * 0.42), r.h), u = e.isMono ? "#ddddd8" : ze(Math.min(0.86, i.l + 0.055), i.c * 0.94, i.h), p = e.isMono ? "#ccccc6" : ze(Math.max(0.42, i.l - 0.05), i.c, i.h), f = ln(n, "#ffffff", "#111110"), h = e.isMono || xt(e.di, "#111110").passesAA ? e.di : Ar(At(e.di), "#111110", "lighter", 6);
    return { id: e.id, family: e.family, labelZh: e.zh, labelEn: e.en, noteZh: e.source, noteEn: e.source, source: e.source, hex: t, isMono: e.isMono, calibrated: { light: { accent: t, solid: t, solidHover: a, active: s, onAccent: c, ink: o, soft: l, border: d, ring: Ke(t, 0.28), selectionBg: Ke(t, 0.16), bgSelected: Ke(t, 0.09) }, dark: { accent: n, solid: n, solidHover: u, active: p, onAccent: f, ink: h, soft: Ke(n, 0.16), border: Ke(n, 0.36), ring: Ke(n, 0.38), selectionBg: Ke(n, 0.24), bgSelected: Ke(n, 0.16) } } };
  }
  var To = [E({ id: "radix-ruby", family: "radix", zh: "\u7EA2\u5B9D\u77F3", en: "Ruby", source: "Radix Ruby 9 / 11", ls: "#e54666", lh: "#dc3b5d", li: "#ca244d", di: "#ff949d" }), E({ id: "radix-crimson", family: "radix", zh: "\u7EEF\u7EA2", en: "Crimson", source: "Radix Crimson 9 / 11", ls: "#e93d82", lh: "#df3478", li: "#cb1d63", di: "#ff92ad" }), E({ id: "radix-pink", family: "radix", zh: "\u8537\u8587", en: "Pink", source: "Radix Pink 9 / 11", ls: "#d6409f", lh: "#cf3897", li: "#c2298a", di: "#ff8dcc" }), E({ id: "radix-plum", family: "radix", zh: "\u6885\u7D2B", en: "Plum", source: "Radix Plum 9 / 11", ls: "#ab4aba", lh: "#a144af", li: "#953ea3", di: "#f4a9f4" }), E({ id: "radix-purple", family: "radix", zh: "\u7D2B\u85E4", en: "Purple", source: "Radix Purple 9 / 11", ls: "#8e4ec6", lh: "#8347b9", li: "#8145b5", di: "#d19dff" }), E({ id: "radix-violet", family: "radix", zh: "\u7D2B\u7F57\u5170", en: "Violet", source: "Radix Violet 9 / 11", ls: "#6e56cf", lh: "#654dc4", li: "#6550b9", di: "#baa7ff" }), E({ id: "radix-indigo", family: "radix", zh: "\u975B\u84DD", en: "Indigo", source: "Radix Indigo 9 / 11", ls: "#3e63dd", lh: "#3358d4", li: "#3a5bc7", di: "#9eb1ff" }), E({ id: "radix-cyan", family: "radix", zh: "\u6D77\u9752", en: "Cyan", source: "Radix Cyan 9 / 11", ls: "#00a2c7", lh: "#0797b9", li: "#107d98", di: "#4ccce6" }), E({ id: "radix-teal", family: "radix", zh: "\u9752\u78A7", en: "Teal", source: "Radix Teal 9 / 11", ls: "#12a594", lh: "#0d9b8a", li: "#008573", di: "#0bd8b6" }), E({ id: "radix-green", family: "radix", zh: "\u68EE\u7EFF", en: "Green", source: "Radix Green 9 / 11", ls: "#30a46c", lh: "#2b9a66", li: "#218358", di: "#3dd68c" }), E({ id: "radix-grass", family: "radix", zh: "\u8349\u7EFF", en: "Grass", source: "Radix Grass 9 / 11", ls: "#46a758", lh: "#3e9b4f", li: "#2a7e3b", di: "#71d083" }), E({ id: "radix-orange", family: "radix", zh: "\u6696\u6A59", en: "Orange", source: "Radix Orange 9 / 11", ls: "#f76b15", lh: "#ef5f00", li: "#cc4e00", di: "#ffa057" }), E({ id: "radix-amber", family: "radix", zh: "\u7425\u73C0", en: "Amber", source: "Radix Amber 9 / 11", ls: "#ffc53d", lh: "#ffba18", li: "#ab6400", di: "#ffca16" }), E({ id: "radix-brown", family: "radix", zh: "\u7126\u7CD6", en: "Brown", source: "Radix Brown 9 / 11", ls: "#ad7f58", lh: "#a07553", li: "#825c3e", di: "#dbb594" }), E({ id: "radix-bronze", family: "radix", zh: "\u53E4\u94DC", en: "Bronze", source: "Radix Bronze 9 / 11", ls: "#a18072", lh: "#957468", li: "#7d5e54", di: "#d4b3a5" })];
  var So = new Map([...vo, ...To].map((e) => [e.id, e]));
  var ko = ["obsidian", "crimson", "radix-ruby", "radix-crimson", "radix-pink", "radix-plum", "radix-purple", "radix-violet", "indigo", "radix-indigo", "cobalt", "radix-cyan", "radix-teal", "forest", "radix-green", "radix-grass", "radix-amber", "radix-orange", "terracotta", "radix-brown", "radix-bronze"];
  var xo = ko.map((e) => So.get(e)).filter((e) => !!e);
  var Ao = [E({ id: "apple-graphite", family: "apple", zh: "\u77F3\u58A8", en: "Graphite", source: "Apple HIG Graphite", ls: "#1d1d1f", lh: "#333336", li: "#1d1d1f", ds: "#f5f5f7", di: "#f5f5f7", isMono: true }), E({ id: "apple-red", family: "apple", zh: "\u82F9\u679C\u7EA2", en: "Red", source: "Apple HIG System Red", ls: "#ff3b30", lh: "#e02f25", li: "#d70015", ds: "#ff453a", di: "#ff6961" }), E({ id: "apple-pink", family: "apple", zh: "\u7C89\u7EA2", en: "Pink", source: "Apple HIG System Pink", ls: "#ff2d55", lh: "#e02046", li: "#d30f45", ds: "#ff375f", di: "#ff6482" }), E({ id: "apple-purple", family: "apple", zh: "\u7CFB\u7EDF\u7D2B", en: "Purple", source: "Apple HIG System Purple", ls: "#af52de", lh: "#9b3ec9", li: "#8944ab", ds: "#bf5af2", di: "#da8fff" }), E({ id: "apple-indigo", family: "apple", zh: "\u7CFB\u7EDF\u975B", en: "Indigo", source: "Apple HIG System Indigo", ls: "#5856d6", lh: "#4846c4", li: "#3634a3", ds: "#5e5ce6", di: "#7d7aff" }), E({ id: "apple-blue", family: "apple", zh: "\u7CFB\u7EDF\u84DD", en: "Blue", source: "Apple HIG System Blue", ls: "#007aff", lh: "#0066d6", li: "#0040dd", ds: "#0a84ff", di: "#409cff" }), E({ id: "apple-cyan", family: "apple", zh: "\u6674\u84DD", en: "Cyan", source: "Apple HIG System Cyan", ls: "#32ade6", lh: "#2099d1", li: "#0071a4", ds: "#64d2ff", di: "#70d7ff" }), E({ id: "apple-teal", family: "apple", zh: "\u6D77\u84DD", en: "Teal", source: "Apple HIG System Teal", ls: "#30b0c7", lh: "#219ab0", li: "#008299", ds: "#40c8e0", di: "#5de6ff" }), E({ id: "apple-mint", family: "apple", zh: "\u8584\u8377", en: "Mint", source: "Apple HIG System Mint", ls: "#00c7be", lh: "#00b0a8", li: "#0c817b", ds: "#63e6e2", di: "#66d4cf" }), E({ id: "apple-green", family: "apple", zh: "\u7CFB\u7EDF\u7EFF", en: "Green", source: "Apple HIG System Green", ls: "#34c759", lh: "#28b04a", li: "#248a3d", ds: "#30d158", di: "#32d74b" }), E({ id: "apple-yellow", family: "apple", zh: "\u7CFB\u7EDF\u9EC4", en: "Yellow", source: "Apple HIG System Yellow", ls: "#ffcc00", lh: "#e6b800", li: "#b25000", ds: "#ffd60a", di: "#ffd426" }), E({ id: "apple-orange", family: "apple", zh: "\u7CFB\u7EDF\u6A59", en: "Orange", source: "Apple HIG System Orange", ls: "#ff9500", lh: "#e58400", li: "#c93400", ds: "#ff9f0a", di: "#ffb340" })];
  var Eo = [E({ id: "tw-red", family: "tailwind", zh: "\u6B63\u7EA2", en: "Red", source: "Tailwind v4 red-600 / 700", ls: "#dc2626", lh: "#b91c1c", li: "#b91c1c", ds: "#ef4444", di: "#f87171" }), E({ id: "tw-orange", family: "tailwind", zh: "\u70BD\u6A59", en: "Orange", source: "Tailwind v4 orange-600 / 700", ls: "#ea580c", lh: "#c2410c", li: "#c2410c", ds: "#f97316", di: "#fb923c" }), E({ id: "tw-amber", family: "tailwind", zh: "\u7425\u73C0", en: "Amber", source: "Tailwind v4 amber-600 / 700", ls: "#d97706", lh: "#b45309", li: "#b45309", ds: "#f59e0b", di: "#fbbf24" }), E({ id: "tw-yellow", family: "tailwind", zh: "\u660E\u9EC4", en: "Yellow", source: "Tailwind v4 yellow-500 / 700", ls: "#eab308", lh: "#ca8a04", li: "#a16207", ds: "#facc15", di: "#fde047" }), E({ id: "tw-lime", family: "tailwind", zh: "\u9752\u67E0", en: "Lime", source: "Tailwind v4 lime-600 / 700", ls: "#65a30d", lh: "#4d7c0f", li: "#4d7c0f", ds: "#84cc16", di: "#a3e635" }), E({ id: "tw-green", family: "tailwind", zh: "\u7FE0\u7EFF", en: "Green", source: "Tailwind v4 green-600 / 700", ls: "#16a34a", lh: "#15803d", li: "#15803d", ds: "#22c55e", di: "#4ade80" }), E({ id: "tw-emerald", family: "tailwind", zh: "\u7956\u6BCD\u7EFF", en: "Emerald", source: "Tailwind v4 emerald-600 / 700", ls: "#059669", lh: "#047857", li: "#047857", ds: "#10b981", di: "#34d399" }), E({ id: "tw-teal", family: "tailwind", zh: "\u6C34\u9E2D\u9752", en: "Teal", source: "Tailwind v4 teal-600 / 700", ls: "#0d9488", lh: "#0f766e", li: "#0f766e", ds: "#14b8a6", di: "#2dd4bf" }), E({ id: "tw-cyan", family: "tailwind", zh: "\u9752\u7A7A", en: "Cyan", source: "Tailwind v4 cyan-600 / 700", ls: "#0891b2", lh: "#0e7490", li: "#0e7490", ds: "#06b6d4", di: "#22d3ee" }), E({ id: "tw-sky", family: "tailwind", zh: "\u5929\u84DD", en: "Sky", source: "Tailwind v4 sky-600 / 700", ls: "#0284c7", lh: "#0369a1", li: "#0369a1", ds: "#0ea5e9", di: "#38bdf8" }), E({ id: "tw-blue", family: "tailwind", zh: "\u94B4\u84DD", en: "Blue", source: "Tailwind v4 blue-600 / 700", ls: "#2563eb", lh: "#1d4ed8", li: "#1d4ed8", ds: "#3b82f6", di: "#60a5fa" }), E({ id: "tw-indigo", family: "tailwind", zh: "\u975B\u84DD", en: "Indigo", source: "Tailwind v4 indigo-600 / 700", ls: "#4f46e5", lh: "#4338ca", li: "#4338ca", ds: "#6366f1", di: "#818cf8" }), E({ id: "tw-violet", family: "tailwind", zh: "\u7D2B\u7F57\u5170", en: "Violet", source: "Tailwind v4 violet-600 / 700", ls: "#7c3aed", lh: "#6d28d9", li: "#6d28d9", ds: "#8b5cf6", di: "#a78bfa" }), E({ id: "tw-purple", family: "tailwind", zh: "\u7EDB\u7D2B", en: "Purple", source: "Tailwind v4 purple-600 / 700", ls: "#9333ea", lh: "#7e22ce", li: "#7e22ce", ds: "#a855f7", di: "#c084fc" }), E({ id: "tw-fuchsia", family: "tailwind", zh: "\u54C1\u7EA2", en: "Fuchsia", source: "Tailwind v4 fuchsia-600 / 700", ls: "#c026d3", lh: "#a21caf", li: "#a21caf", ds: "#d946ef", di: "#e879f9" }), E({ id: "tw-pink", family: "tailwind", zh: "\u6843\u7C89", en: "Pink", source: "Tailwind v4 pink-600 / 700", ls: "#db2777", lh: "#be185d", li: "#be185d", ds: "#ec4899", di: "#f472b6" }), E({ id: "tw-rose", family: "tailwind", zh: "\u73AB\u7470", en: "Rose", source: "Tailwind v4 rose-600 / 700", ls: "#e11d48", lh: "#be123c", li: "#be123c", ds: "#f43f5e", di: "#fb7185" })];
  var Ro = [E({ id: "oc-dark", family: "open-color", zh: "\u70AD\u9ED1", en: "Dark", source: "Open Color dark-8", ls: "#212529", lh: "#343a40", li: "#212529", ds: "#f1f3f5", di: "#f1f3f5", isMono: true }), E({ id: "oc-red", family: "open-color", zh: "\u4E39\u7EA2", en: "Red", source: "Open Color red-6 / 8", ls: "#fa5252", lh: "#f03e3e", li: "#e03131", ds: "#ff6b6b", di: "#ffa8a8" }), E({ id: "oc-pink", family: "open-color", zh: "\u6A31\u82B1\u7C89", en: "Pink", source: "Open Color pink-6 / 8", ls: "#e64980", lh: "#d6336c", li: "#c2255c", ds: "#f06595", di: "#faa2c1" }), E({ id: "oc-grape", family: "open-color", zh: "\u8461\u8404\u7D2B", en: "Grape", source: "Open Color grape-6 / 8", ls: "#be4bdb", lh: "#ae3ec9", li: "#9c36b5", ds: "#cc5de8", di: "#e599f7" }), E({ id: "oc-violet", family: "open-color", zh: "\u5807\u7D2B", en: "Violet", source: "Open Color violet-6 / 8", ls: "#7950f2", lh: "#7048e8", li: "#6741d9", ds: "#845ef7", di: "#b197fc" }), E({ id: "oc-indigo", family: "open-color", zh: "\u77E2\u8F66\u83CA", en: "Indigo", source: "Open Color indigo-6 / 8", ls: "#4c6ef5", lh: "#4263eb", li: "#3b5bdb", ds: "#5c7cfa", di: "#91a7ff" }), E({ id: "oc-blue", family: "open-color", zh: "\u6674\u7A7A\u84DD", en: "Blue", source: "Open Color blue-6 / 8", ls: "#228be6", lh: "#1c7ed6", li: "#1971c2", ds: "#339af0", di: "#74c0fc" }), E({ id: "oc-cyan", family: "open-color", zh: "\u6E56\u84DD", en: "Cyan", source: "Open Color cyan-6 / 9", ls: "#15aabf", lh: "#1098ad", li: "#0b7285", ds: "#22b8cf", di: "#66d9e8" }), E({ id: "oc-teal", family: "open-color", zh: "\u8584\u8377\u9752", en: "Teal", source: "Open Color teal-6 / 9", ls: "#12b886", lh: "#0ca678", li: "#087f5b", ds: "#20c997", di: "#63e6be" }), E({ id: "oc-green", family: "open-color", zh: "\u5AE9\u7EFF", en: "Green", source: "Open Color green-6 / 9", ls: "#40c057", lh: "#37b24d", li: "#2b8a3e", ds: "#51cf66", di: "#8ce99a" }), E({ id: "oc-lime", family: "open-color", zh: "\u9752\u82F9", en: "Lime", source: "Open Color lime-6 / 9", ls: "#82c91e", lh: "#74b816", li: "#5c940d", ds: "#94d82d", di: "#c0eb75" }), E({ id: "oc-yellow", family: "open-color", zh: "\u9E45\u9EC4", en: "Yellow", source: "Open Color yellow-6 / 9", ls: "#fab005", lh: "#f59f00", li: "#e67700", ds: "#fcc419", di: "#ffe066" }), E({ id: "oc-orange", family: "open-color", zh: "\u67D1\u6A58\u6A59", en: "Orange", source: "Open Color orange-6 / 9", ls: "#fd7e14", lh: "#f76707", li: "#c9400b", ds: "#ff922b", di: "#ffc078" })];
  var wo = [E({ id: "geist-mono", family: "geist", zh: "\u6781\u7B80\u9ED1", en: "Mono", source: "Geist Gray 1000", ls: "#171717", lh: "#2e2e2e", li: "#171717", ds: "#ededed", di: "#ededed", isMono: true }), E({ id: "geist-blue", family: "geist", zh: "\u6781\u5BA2\u84DD", en: "Blue", source: "Geist Blue 700 / 800", ls: "#0070f3", lh: "#0060df", li: "#0060df", ds: "#3291ff", di: "#52a8ff" }), E({ id: "geist-cyan", family: "geist", zh: "\u7535\u5149\u9752", en: "Cyan", source: "Geist Cyan 700 / 800", ls: "#00a6d6", lh: "#008fb8", li: "#007399", ds: "#50e3c2", di: "#79ffe1" }), E({ id: "geist-teal", family: "geist", zh: "\u9752\u78A7", en: "Teal", source: "Geist Teal 700 / 800", ls: "#067a6e", lh: "#05635a", li: "#067a6e", ds: "#0ac5b3", di: "#2dd4bf" }), E({ id: "geist-green", family: "geist", zh: "\u901A\u884C\u7EFF", en: "Green", source: "Geist Green 700 / 800", ls: "#299764", lh: "#238054", li: "#1d7a4e", ds: "#46a758", di: "#62c073" }), E({ id: "geist-amber", family: "geist", zh: "\u7425\u73C0", en: "Amber", source: "Geist Amber 700 / 800", ls: "#a35200", lh: "#8a4400", li: "#a35200", ds: "#f5a623", di: "#ffb224" }), E({ id: "geist-red", family: "geist", zh: "\u8B66\u62A5\u7EA2", en: "Red", source: "Geist Red 700 / 800", ls: "#e5484d", lh: "#cb2a2f", li: "#cb2a2f", ds: "#f75f5f", di: "#ff6166" }), E({ id: "geist-pink", family: "geist", zh: "\u6D0B\u7EA2", en: "Pink", source: "Geist Pink 700 / 800", ls: "#eb367f", lh: "#d6256d", li: "#c01b60", ds: "#f75f9f", di: "#ff7eb3" }), E({ id: "geist-purple", family: "geist", zh: "\u9713\u8679\u7D2B", en: "Purple", source: "Geist Purple 700 / 800", ls: "#7928ca", lh: "#6b21b6", li: "#6b21b6", ds: "#8e4ec6", di: "#bf7af0" }), E({ id: "geist-violet", family: "geist", zh: "\u661F\u7D2B", en: "Violet", source: "Geist Violet 700 / 800", ls: "#6e56cf", lh: "#5b42c2", li: "#5b42c2", ds: "#8b72f2", di: "#b1a2ff" })];
  var Co = [E({ id: "primer-neutral", family: "primer", zh: "\u58A8\u9ED1", en: "Neutral", source: "Primer gray-9", ls: "#1f2328", lh: "#32383f", li: "#1f2328", ds: "#f0f6fc", di: "#f0f6fc", isMono: true }), E({ id: "primer-blue", family: "primer", zh: "\u6DF1\u6D77\u84DD", en: "Blue", source: "Primer blue-5 / dark blue-4", ls: "#0969da", lh: "#0858b9", li: "#0969da", ds: "#2f81f7", di: "#58a6ff" }), E({ id: "primer-green", family: "primer", zh: "\u5408\u5E76\u7EFF", en: "Green", source: "Primer green-5 / dark green-4", ls: "#1a7f37", lh: "#15692d", li: "#1a7f37", ds: "#2ea043", di: "#3fb950" }), E({ id: "primer-yellow", family: "primer", zh: "\u8B66\u793A\u9EC4", en: "Yellow", source: "Primer yellow-5 / dark yellow-4", ls: "#9a6700", lh: "#7d4e00", li: "#9a6700", ds: "#d29922", di: "#e3b341" }), E({ id: "primer-orange", family: "primer", zh: "\u94DC\u6A59", en: "Orange", source: "Primer orange-5 / dark orange-4", ls: "#bc4c00", lh: "#9e3f00", li: "#bc4c00", ds: "#db6d28", di: "#f0883e" }), E({ id: "primer-coral", family: "primer", zh: "\u73CA\u745A\u7EA2", en: "Coral", source: "Primer coral-5 / dark coral-4", ls: "#c4432b", lh: "#a63520", li: "#c4432b", ds: "#ec6547", di: "#f78166" }), E({ id: "primer-red", family: "primer", zh: "\u9519\u8BEF\u7EA2", en: "Red", source: "Primer red-5 / dark red-4", ls: "#cf222e", lh: "#b51c27", li: "#cf222e", ds: "#da3633", di: "#f85149" }), E({ id: "primer-pink", family: "primer", zh: "\u8D5E\u52A9\u7C89", en: "Pink", source: "Primer pink-5 / dark pink-4", ls: "#bf3989", lh: "#a42e74", li: "#bf3989", ds: "#db61a2", di: "#f778ba" }), E({ id: "primer-purple", family: "primer", zh: "\u661F\u4E91\u7D2B", en: "Purple", source: "Primer purple-5 / dark purple-4", ls: "#8250df", lh: "#703fd0", li: "#8250df", ds: "#8957e5", di: "#a371f7" })];
  var Mo = [{ id: "radix", nameZh: "Radix v3", nameEn: "Radix v3", repo: "radix-ui/colors", taglineZh: "\u73B0\u4EE3\u901A\u900F \xB7 \u4E0E Sand \u4E2D\u6027\u7070 100% \u539F\u751F\u914D\u5957\uFF0821 \u8272\u5168\u91CF\uFF09", taglineEn: "Clean & native to Radix Sand (full 21 scales)", presets: xo }, { id: "apple", nameZh: "Apple HIG", nameEn: "Apple HIG", repo: "apple/hig-colors", taglineZh: "iOS / macOS \u539F\u751F\u73BB\u7483\u7CFB\u7EDF\u8272\uFF0812 \u8272\u5168\u91CF\uFF09", taglineEn: "iOS & macOS native glass system colors (full 12 scales)", presets: Ao }, { id: "tailwind", nameZh: "Tailwind v4", nameEn: "Tailwind v4", repo: "tailwindlabs/tailwindcss", taglineZh: "OKLCH \u5168\u91CF\u91CD\u6821 \xB7 \u6E05\u723D\u73B0\u4EE3\u3001\u9AD8\u8FA8\u8BC6\u5EA6\uFF0817 \u8272\u5168\u91CF\uFF09", taglineEn: "OKLCH-calibrated \xB7 crisp modern vibrancy (full 17 scales)", presets: Eo }, { id: "open-color", nameZh: "Open Color", nameEn: "Open Color", repo: "yeun/open-color", taglineZh: "\u6E29\u548C\u660E\u4EAE \xB7 \u7ECF\u5178\u624B\u8C03 UI \u8272\u677F\uFF0813 \u8272\u5168\u91CF\uFF09", taglineEn: "Soft, bright hand-tuned UI palette (full 13 scales)", presets: Ro }, { id: "geist", nameZh: "Vercel Geist", nameEn: "Vercel Geist", repo: "vercel/geist", taglineZh: "\u6781\u7B80\u9ED1\u767D + \u950B\u5229\u5355\u8272\u70B9\u775B\uFF0810 \u8272\u5168\u91CF\uFF09", taglineEn: "Monochrome minimalism with razor-sharp accents (full 10 scales)", presets: wo }, { id: "primer", nameZh: "GitHub Primer", nameEn: "GitHub Primer", repo: "primer/primitives", taglineZh: "\u7406\u6027\u514B\u5236 \xB7 \u5F00\u53D1\u8005\u5DE5\u5177\u6807\u51C6\u8BED\u4E49\u8272\uFF089 \u8272\u5168\u91CF\uFF09", taglineEn: "Disciplined engineering clarity for developer tools (full 9 scales)", presets: Co }];
  var Wa = Mo.flatMap((e) => e.presets);
  function cn(e) {
    return e <= 0.04045 ? e / 12.92 : Math.pow((e + 0.055) / 1.055, 2.4);
  }
  function dn(e) {
    return e <= 31308e-7 ? 12.92 * e : 1.055 * Math.pow(Math.max(0, e), 1 / 2.4) - 0.055;
  }
  function At(e) {
    let t = it(e) ?? { r: 29, g: 111, b: 255, a: 1 }, n = cn(t.r / 255), r = cn(t.g / 255), i = cn(t.b / 255), a = 0.4122214708 * n + 0.5363325363 * r + 0.0514459929 * i, s = 0.2119034982 * n + 0.6806995451 * r + 0.1073969566 * i, c = 0.0883024619 * n + 0.2817188376 * r + 0.6299787005 * i, o = Math.cbrt(a), l = Math.cbrt(s), d = Math.cbrt(c), u = 0.2104542553 * o + 0.793617785 * l - 0.0040720468 * d, p = 1.9779984951 * o - 2.428592205 * l + 0.4505937099 * d, f = 0.0259040371 * o + 0.7827717662 * l - 0.808675766 * d, h = Math.sqrt(p * p + f * f), m = Math.atan2(f, p) * 180 / Math.PI;
    return m < 0 && (m += 360), { l: Math.max(0, Math.min(1, u)), c: Math.max(0, h), h: h < 1e-4 ? 0 : m };
  }
  function un(e, t, n) {
    let r = n * Math.PI / 180, i = t * Math.cos(r), a = t * Math.sin(r), s = e + 0.3963377774 * i + 0.2158037573 * a, c = e - 0.1055613458 * i - 0.0638541728 * a, o = e - 0.0894841775 * i - 1.291485548 * a, l = s * s * s, d = c * c * c, u = o * o * o, p = 4.0767416621 * l - 3.3077115913 * d + 0.2309699292 * u, f = -1.2684380046 * l + 2.6097574011 * d - 0.3413193965 * u, h = -0.0041960863 * l - 0.7034186147 * d + 1.707614701 * u;
    return [p, f, h];
  }
  function xr(e) {
    return e[0] >= -1e-4 && e[0] <= 1 + 1e-4 && e[1] >= -1e-4 && e[1] <= 1 + 1e-4 && e[2] >= -1e-4 && e[2] <= 1 + 1e-4;
  }
  function ze(e, t, n) {
    let r = Math.max(0, Math.min(1, e)), i = (n % 360 + 360) % 360, a = Math.max(0, t), s = un(r, a, i);
    if (!xr(s)) {
      let c = 0, o = a;
      for (let l = 0; l < 16; l++) {
        let d = (c + o) / 2, u = un(r, d, i);
        xr(u) ? (c = d, s = u) : o = d;
      }
      a = c, s = un(r, a, i);
    }
    return sn({ r: Math.max(0, Math.min(255, Math.round(dn(Math.max(0, Math.min(1, s[0]))) * 255))), g: Math.max(0, Math.min(255, Math.round(dn(Math.max(0, Math.min(1, s[1]))) * 255))), b: Math.max(0, Math.min(255, Math.round(dn(Math.max(0, Math.min(1, s[2]))) * 255))), a: 1 });
  }
  function Ke(e, t) {
    let n = it(e) ?? { r: 29, g: 111, b: 255, a: 1 };
    return `rgba(${n.r}, ${n.g}, ${n.b}, ${Number(t.toFixed(3))})`;
  }
  function Ar(e, t, n, r = 4.6) {
    let i = e.l, a = ze(i, e.c, e.h);
    for (let s = 0; s < 36; s++) {
      if (xt(a, t).ratio >= r) return a;
      i = n === "darker" ? Math.max(0.14, i - 0.02) : Math.min(0.95, i + 0.02), a = ze(i, e.c, e.h);
    }
    return a;
  }
  var re = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
  var Er = /* @__PURE__ */ new Set(["dangerouslySetInnerHTML", "innerHTML", "outerHTML", "srcDoc", "srcdoc", "__proto__", "constructor", "prototype", "render", "asChild"]);
  function Rr(e) {
    return e === "read" ? "safe" : e === "destructive" ? "destructive" : "confirm";
  }
  function wr(e) {
    let t = {};
    if (!e || typeof e.elements != "object" || e.elements === null) return t;
    for (let n of Object.keys(e.elements)) {
      if (re.has(n)) continue;
      let r = e.elements[n];
      !r || typeof r.type != "string" || re.has(r.type) || (t[r.type] = (t[r.type] ?? 0) + 1);
    }
    return t;
  }
  function Cr(e) {
    let t = Math.max(0, e?.maxHistory ?? 200), n = /* @__PURE__ */ new Map(), r = /* @__PURE__ */ new Set(), i = [], a = 0, s = 0, c = 0, o = 0, l = 0, d = 0, u = 0, p = 0, f = 0, h = 0, m = {}, y = {}, g = (R) => {
      switch (R.type) {
        case "stream:start":
          a += 1;
          break;
        case "stream:ttft":
          c += R.payload.ttftMs, o += 1;
          break;
        case "stream:settled":
          s += 1, l += R.payload.durationMs, d += R.payload.errorCount;
          for (let [j2, N2] of Object.entries(R.payload.componentUsage)) re.has(j2) || (m[j2] = (m[j2] ?? 0) + N2);
          break;
        case "action:dispatch":
          R.payload.status === "started" && !re.has(R.payload.action) && (y[R.payload.action] = (y[R.payload.action] ?? 0) + 1);
          break;
        case "approval:request":
          p += 1;
          break;
        case "approval:decision":
          R.payload.approved ? f += 1 : h += 1;
          break;
        case "render:error":
          u += 1;
          break;
        default:
          break;
      }
    }, v = (R, j2) => {
      let N2 = { type: R, payload: j2 };
      g(N2), t > 0 && (i.push(N2), i.length > t && i.splice(0, i.length - t));
      let X2 = n.get(R);
      if (X2) for (let te2 of Array.from(X2)) try {
        te2(j2);
      } catch (he2) {
        e?.onListenerError?.(he2, N2);
      }
      for (let te2 of Array.from(r)) try {
        te2(N2);
      } catch (he2) {
        e?.onListenerError?.(he2, N2);
      }
    }, S = (R, j2) => {
      let N2 = n.get(R);
      N2 || (N2 = /* @__PURE__ */ new Set(), n.set(R, N2));
      let X2 = j2;
      return N2.add(X2), () => {
        N2?.delete(X2);
      };
    };
    return { on: S, once: (R, j2) => {
      let N2 = S(R, (X2) => {
        N2(), j2(X2);
      });
      return N2;
    }, onAny: (R) => (r.add(R), () => {
      r.delete(R);
    }), emit: v, getHistory: () => [...i], getStats: () => ({ totalStreams: a, settledStreams: s, avgTtftMs: o > 0 ? c / o : null, avgDurationMs: s > 0 ? l / s : null, totalStreamErrors: d, totalRenderErrors: u, componentUsage: { ...m }, actionDispatches: { ...y }, approvalsRequested: p, approvalsApproved: f, approvalsRejected: h }), clearHistory: () => {
      i.length = 0;
    }, clear: () => {
      n.clear(), r.clear(), i.length = 0, a = 0, s = 0, c = 0, o = 0, l = 0, d = 0, u = 0, p = 0, f = 0, h = 0;
      for (let R of Object.keys(m)) delete m[R];
      for (let R of Object.keys(y)) delete y[R];
    } };
  }
  function Oe(e) {
    if (typeof e != "object" || e === null || Array.isArray(e)) return false;
    let t = Object.getPrototypeOf(e);
    return t === Object.prototype || t === null;
  }
  function Po(e) {
    return e.replace(/~1/g, "/").replace(/~0/g, "~");
  }
  function st(e, t) {
    if (re.has(e)) throw new Error(`Forbidden property key "${e}" blocked in ${t}.`);
  }
  function Ue(e, t) {
    if (t === "") return e;
    let n = t.startsWith("/") ? t.slice(1).split("/").map(Po) : t.split("."), r = e;
    for (let i of n) {
      if (st(i, `field path "${t}"`), r == null || typeof r != "object") return;
      if (Array.isArray(r)) {
        let s = Number(i);
        if (!Number.isInteger(s) || s < 0 || s >= r.length) return;
        r = r[s];
        continue;
      }
      let a = r;
      if (!Object.hasOwn(a, i)) return;
      r = a[i];
    }
    return r;
  }
  function Ge(e, t, n = 0) {
    if (n > 16) return false;
    if (Object.is(e, t)) return true;
    if (typeof e != typeof t || e === null || t === null) return false;
    if (Array.isArray(e) && Array.isArray(t)) {
      if (e.length !== t.length) return false;
      for (let r = 0; r < e.length; r += 1) if (!Ge(e[r], t[r], n + 1)) return false;
      return true;
    }
    if (Oe(e) && Oe(t)) {
      let r = Object.keys(e), i = Object.keys(t);
      if (r.length !== i.length) return false;
      for (let a of r) if (re.has(a) || !Object.hasOwn(t, a) || !Ge(e[a], t[a], n + 1)) return false;
      return true;
    }
    return false;
  }
  function ce(e) {
    return typeof e == "number" && Number.isFinite(e) ? e : null;
  }
  function Et(e, t = false) {
    if (e.length === 0) return [];
    let n = e[0];
    if (Array.isArray(n)) {
      let r = typeof e[1] == "string" ? e[1] : void 0, i = [];
      for (let a of n) {
        let s = r !== void 0 ? Ue(a, r) : a, c = ce(s);
        c !== null && i.push(c);
      }
      return i;
    }
    if (t) {
      let r = [];
      for (let i of e) {
        let a = ce(i);
        a !== null && r.push(a);
      }
      return r;
    }
    return [];
  }
  function Mr(e, t, n) {
    switch (t) {
      case "eq":
        return Ge(e, n);
      case "neq":
        return !Ge(e, n);
      case "gt": {
        let r = ce(e), i = ce(n);
        return r !== null && i !== null && r > i;
      }
      case "gte": {
        let r = ce(e), i = ce(n);
        return r !== null && i !== null && r >= i;
      }
      case "lt": {
        let r = ce(e), i = ce(n);
        return r !== null && i !== null && r < i;
      }
      case "lte": {
        let r = ce(e), i = ce(n);
        return r !== null && i !== null && r <= i;
      }
      case "contains":
        return typeof e == "string" && typeof n == "string" ? e.includes(n) : Array.isArray(e) ? e.some((r) => Ge(r, n)) : false;
      case "startsWith":
        return typeof e == "string" && typeof n == "string" && e.startsWith(n);
      case "endsWith":
        return typeof e == "string" && typeof n == "string" && e.endsWith(n);
      case "in":
        return Array.isArray(n) && n.some((r) => Ge(e, r));
      case "truthy":
        return !!e;
      case "falsy":
        return !e;
      default:
        throw new Error(`Unsupported filter operator "${t}".`);
    }
  }
  var Oo = /* @__PURE__ */ new Set(["eq", "neq", "gt", "gte", "lt", "lte", "contains", "startsWith", "endsWith", "in", "truthy", "falsy"]);
  function Pr(e) {
    if (typeof e == "string") return e;
    if (typeof e == "number" || typeof e == "boolean" || typeof e == "bigint") return String(e);
    try {
      return JSON.stringify(e) ?? "";
    } catch {
      return "";
    }
  }
  function No(e, t) {
    let n = e == null, r = t == null;
    if (n && r) return 0;
    if (n) return 1;
    if (r) return -1;
    if (typeof e == "number" && typeof t == "number") return !Number.isFinite(e) && !Number.isFinite(t) ? 0 : Number.isFinite(e) ? Number.isFinite(t) ? e - t : -1 : 1;
    if (typeof e == "boolean" && typeof t == "boolean") return Number(e) - Number(t);
    let i = Pr(e), a = Pr(t);
    return i < a ? -1 : i > a ? 1 : 0;
  }
  function pn(e) {
    if (!Oe(e)) return {};
    let t = {};
    return (e.notation === "standard" || e.notation === "scientific" || e.notation === "engineering" || e.notation === "compact") && (t.notation = e.notation), (e.compactDisplay === "short" || e.compactDisplay === "long") && (t.compactDisplay = e.compactDisplay), (e.style === "decimal" || e.style === "percent" || e.style === "currency" || e.style === "unit") && (t.style = e.style), typeof e.currency == "string" && e.currency.length === 3 && (t.currency = e.currency), typeof e.minimumFractionDigits == "number" && Number.isInteger(e.minimumFractionDigits) && (t.minimumFractionDigits = Math.max(0, Math.min(20, e.minimumFractionDigits))), typeof e.maximumFractionDigits == "number" && Number.isInteger(e.maximumFractionDigits) && (t.maximumFractionDigits = Math.max(0, Math.min(20, e.maximumFractionDigits))), typeof e.useGrouping == "boolean" && (t.useGrouping = e.useGrouping), (e.signDisplay === "auto" || e.signDisplay === "never" || e.signDisplay === "always" || e.signDisplay === "exceptZero") && (t.signDisplay = e.signDisplay), t;
  }
  function fn(e) {
    if (!Oe(e)) return {};
    let t = {}, n = /* @__PURE__ */ new Set(["full", "long", "medium", "short"]);
    return typeof e.dateStyle == "string" && n.has(e.dateStyle) && (t.dateStyle = e.dateStyle), typeof e.timeStyle == "string" && n.has(e.timeStyle) && (t.timeStyle = e.timeStyle), typeof e.timeZone == "string" && e.timeZone.length > 0 && e.timeZone.length <= 64 && (t.timeZone = e.timeZone), (e.year === "numeric" || e.year === "2-digit") && (t.year = e.year), (e.month === "numeric" || e.month === "2-digit" || e.month === "long" || e.month === "short" || e.month === "narrow") && (t.month = e.month), (e.day === "numeric" || e.day === "2-digit") && (t.day = e.day), (e.hour === "numeric" || e.hour === "2-digit") && (t.hour = e.hour), (e.minute === "numeric" || e.minute === "2-digit") && (t.minute = e.minute), (e.second === "numeric" || e.second === "2-digit") && (t.second = e.second), typeof e.hour12 == "boolean" && (t.hour12 = e.hour12), t;
  }
  function Io(e) {
    if (e instanceof Date) return Number.isNaN(e.getTime()) ? null : e;
    if (typeof e == "number" && Number.isFinite(e)) {
      let t = new Date(e);
      return Number.isNaN(t.getTime()) ? null : t;
    }
    if (typeof e == "string" && e.trim().length > 0) {
      let t = new Date(e.trim());
      return Number.isNaN(t.getTime()) ? null : t;
    }
    return null;
  }
  function oe(e) {
    if (!e.name || typeof e.name != "string") throw new Error("Function definition must include a non-empty string `name`.");
    return st(e.name, "defineToneFunction"), e;
  }
  var Fo = { count: oe({ name: "count", signature: "count(collection)", description: "Returns length of an array/string or own-key count of an object.", minArgs: 1, maxArgs: 1, evaluate: ([e]) => Array.isArray(e) || typeof e == "string" ? e.length : Oe(e) ? Object.keys(e).length : 0 }), sum: oe({ name: "sum", signature: "sum(list, fieldPath?)", description: "Sums finite numeric values in a list or extracted field.", minArgs: 1, maxArgs: 2, evaluate: (e) => {
    let t = Et(e), n = 0;
    for (let r of t) n += r;
    return n;
  } }), avg: oe({ name: "avg", signature: "avg(list, fieldPath?)", description: "Computes arithmetic mean of finite numeric values (0 when empty).", minArgs: 1, maxArgs: 2, evaluate: (e) => {
    let t = Et(e);
    if (t.length === 0) return 0;
    let n = 0;
    for (let r of t) n += r;
    return n / t.length;
  } }), min: oe({ name: "min", signature: "min(list, fieldPath?) | min(a, b, ...)", description: "Returns minimum finite number (null when empty).", minArgs: 1, evaluate: (e) => {
    let t = Et(e, true);
    if (t.length === 0) return null;
    let n = t[0];
    for (let r = 1; r < t.length; r += 1) t[r] < n && (n = t[r]);
    return n;
  } }), max: oe({ name: "max", signature: "max(list, fieldPath?) | max(a, b, ...)", description: "Returns maximum finite number (null when empty).", minArgs: 1, evaluate: (e) => {
    let t = Et(e, true);
    if (t.length === 0) return null;
    let n = t[0];
    for (let r = 1; r < t.length; r += 1) t[r] > n && (n = t[r]);
    return n;
  } }), first: oe({ name: "first", signature: "first(list)", description: "Returns first item of an array (undefined if empty).", minArgs: 1, maxArgs: 1, evaluate: ([e]) => Array.isArray(e) && e.length > 0 ? e[0] : void 0 }), last: oe({ name: "last", signature: "last(list)", description: "Returns last item of an array (undefined if empty).", minArgs: 1, maxArgs: 1, evaluate: ([e]) => Array.isArray(e) && e.length > 0 ? e[e.length - 1] : void 0 }), filter: oe({ name: "filter", signature: "filter(list, fieldPath, op?, value?) | filter(list, matcherObj)", description: "Returns a new array filtered by safe field equality/operator predicates.", minArgs: 2, maxArgs: 4, evaluate: (e) => {
    let [t, n, r, i] = e;
    if (!Array.isArray(t)) return [];
    if (typeof n == "string" && e.length === 4 && typeof r == "string") return t.filter((a) => Mr(Ue(a, n), r, i));
    if (typeof n == "string" && e.length === 3) return t.filter((a) => Ge(Ue(a, n), r));
    if (typeof n == "string" && e.length === 2) return t.filter((a) => !!Ue(a, n));
    if (Oe(n)) {
      let a = n, s = Object.keys(a);
      for (let c of s) st(c, "filter matcher");
      if (typeof a.field == "string") {
        let c = a.field, o = a.not === true, l = s.filter((d) => Oo.has(d));
        return t.filter((d) => {
          let u = Ue(d, c), p = l.length === 0 ? !!u : l.every((f) => Mr(u, f, a[f]));
          return o ? !p : p;
        });
      }
      return t.filter((c) => s.every((o) => Ge(Ue(c, o), a[o])));
    }
    return [...t];
  } }), sort: oe({ name: "sort", signature: 'sort(list, fieldPath?, "asc" | "desc"?)', description: "Returns a new sorted array without mutating input.", minArgs: 1, maxArgs: 3, evaluate: (e) => {
    let [t, n, r] = e;
    if (!Array.isArray(t)) return [];
    let i, a = "asc";
    typeof n == "string" && (r === void 0 && (n === "asc" || n === "desc") && !t.some((c) => Oe(c) && Object.hasOwn(c, n)) ? a = n : (i = n, r === "desc" && (a = "desc")));
    let s = a === "desc" ? -1 : 1;
    return [...t].sort((c, o) => {
      let l = i !== void 0 ? Ue(c, i) : c, d = i !== void 0 ? Ue(o, i) : o;
      return No(l, d) * s;
    });
  } }), round: oe({ name: "round", signature: "round(value, decimals?)", description: "Rounds a finite number to optional decimal places (0..12).", minArgs: 1, maxArgs: 2, evaluate: ([e, t]) => {
    let n = ce(e);
    if (n === null) return null;
    let r = typeof t == "number" && Number.isInteger(t) ? Math.max(0, Math.min(12, t)) : 0;
    if (r === 0) return Math.round(n);
    let i = 10 ** r;
    return Math.round((n + Number.EPSILON) * i) / i;
  } }), abs: oe({ name: "abs", signature: "abs(value)", description: "Returns absolute value of a finite number.", minArgs: 1, maxArgs: 1, evaluate: ([e]) => {
    let t = ce(e);
    return t === null ? null : Math.abs(t);
  } }), floor: oe({ name: "floor", signature: "floor(value)", description: "Rounds a finite number down to the nearest integer.", minArgs: 1, maxArgs: 1, evaluate: ([e]) => {
    let t = ce(e);
    return t === null ? null : Math.floor(t);
  } }), ceil: oe({ name: "ceil", signature: "ceil(value)", description: "Rounds a finite number up to the nearest integer.", minArgs: 1, maxArgs: 1, evaluate: ([e]) => {
    let t = ce(e);
    return t === null ? null : Math.ceil(t);
  } }), formatNumber: oe({ name: "formatNumber", signature: "formatNumber(value, decimalsOrLocale?, options?)", description: "Formats a number using Intl.NumberFormat.", minArgs: 1, maxArgs: 3, evaluate: ([e, t, n]) => {
    let r = ce(e);
    if (r === null) return "";
    let i = "en-US", a = {};
    if (typeof t == "number" && Number.isInteger(t)) {
      let s = Math.max(0, Math.min(20, t));
      a = { minimumFractionDigits: s, maximumFractionDigits: s };
    } else typeof t == "string" && t.trim().length > 0 ? (i = t.trim(), a = pn(n)) : Oe(t) && (a = pn(t));
    try {
      return new Intl.NumberFormat(i, a).format(r);
    } catch {
      return new Intl.NumberFormat("en-US").format(r);
    }
  } }), formatCurrency: oe({ name: "formatCurrency", signature: 'formatCurrency(value, currency = "USD", locale = "en-US", options?)', description: "Formats a number as localized currency via Intl.NumberFormat.", minArgs: 1, maxArgs: 4, evaluate: ([e, t, n, r]) => {
    let i = ce(e);
    if (i === null) return "";
    let a = typeof t == "string" && t.trim().length === 3 ? t.trim().toUpperCase() : "USD", s = typeof n == "string" && n.trim().length > 0 ? n.trim() : "en-US", c = pn(r);
    try {
      return new Intl.NumberFormat(s, { ...c, style: "currency", currency: a }).format(i);
    } catch {
      return `${a} ${i.toFixed(2)}`;
    }
  } }), formatDate: oe({ name: "formatDate", signature: 'formatDate(value, presetOrLocale = "medium", options?)', description: 'Formats a date/timestamp ("iso" | "date" | "short" | "medium" | "long" or locale).', minArgs: 1, maxArgs: 3, evaluate: ([e, t, n]) => {
    let r = Io(e);
    if (!r) return "";
    if (t === "iso") return r.toISOString();
    if (t === "date") return r.toISOString().slice(0, 10);
    if (t === "short" || t === "medium" || t === "long" || t === "full") {
      let c = fn(n);
      try {
        return new Intl.DateTimeFormat("en-US", { dateStyle: t, timeZone: "UTC", ...c }).format(r);
      } catch {
        return r.toISOString().slice(0, 10);
      }
    }
    let i = typeof t == "string" && t.trim().length > 0 ? t.trim() : "en-US", a = Oe(t) ? fn(t) : fn(n), s = Object.keys(a).length > 0 ? a : { dateStyle: "medium", timeZone: "UTC" };
    try {
      return new Intl.DateTimeFormat(i, s).format(r);
    } catch {
      return r.toISOString().slice(0, 10);
    }
  } }), join: oe({ name: "join", signature: 'join(list, separator = ", ")', description: "Joins array items into a single string.", minArgs: 1, maxArgs: 2, evaluate: ([e, t]) => {
    if (!Array.isArray(e)) return "";
    let n = typeof t == "string" ? t : ", ";
    return e.filter((r) => r != null).map((r) => typeof r == "string" || typeof r == "number" || typeof r == "boolean" ? String(r) : JSON.stringify(r)).join(n);
  } }), coalesce: oe({ name: "coalesce", signature: "coalesce(...values)", description: "Returns the first non-null, non-undefined argument.", minArgs: 1, evaluate: (e) => {
    for (let t of e) if (t != null) return t;
  } }) };
  function Or(e, t) {
    return st(e, "function registry"), typeof t == "function" ? { name: e, description: `Custom pure function ${e}.`, evaluate: t } : (st(t.name, "function registry"), { ...t, name: e });
  }
  function Rt(e, t) {
    let n = t?.includeBuiltins ?? true, r = /* @__PURE__ */ new Map();
    if (n) for (let [a, s] of Object.entries(Fo)) r.set(a, s);
    if (e) for (let [a, s] of Object.entries(e)) Object.hasOwn(e, a) && r.set(a, Or(a, s));
    let i = (a) => ({ has(s) {
      return re.has(s) ? false : a.has(s);
    }, get(s) {
      if (!re.has(s)) return a.get(s);
    }, list() {
      return Array.from(a.values());
    }, toRecord() {
      let s = {};
      for (let [c, o] of a.entries()) s[c] = o;
      return s;
    }, evaluate(s, c, o) {
      if (re.has(s)) throw new Error(`Forbidden function name "${s}" is blocked.`);
      let l = a.get(s);
      if (!l) throw new Error(`Function "${s}" is not registered in the Tone function whitelist.`);
      if (l.minArgs !== void 0 && c.length < l.minArgs) throw new Error(`Function "${s}" expects at least ${l.minArgs} argument(s), received ${c.length}.`);
      if (l.maxArgs !== void 0 && c.length > l.maxArgs) throw new Error(`Function "${s}" expects at most ${l.maxArgs} argument(s), received ${c.length}.`);
      return l.evaluate(c, o);
    }, extend({ add: s, remove: c }) {
      let o = new Map(a);
      if (c) for (let l of c) o.delete(l);
      if (s) for (let [l, d] of Object.entries(s)) Object.hasOwn(s, l) && o.set(l, Or(l, d));
      return i(o);
    } });
    return i(r);
  }
  var wt = Rt();
  function Te(e) {
    return re.has(e);
  }
  function U(e) {
    if (typeof e != "object" || e === null || Array.isArray(e)) return false;
    let t = Object.getPrototypeOf(e);
    return t === Object.prototype || t === null;
  }
  function Re(e, t = 0, n = 32) {
    if (t > n) throw new Error(`Maximum JSON nesting depth exceeded (limit: ${n}).`);
    if (Array.isArray(e)) return e.map((r) => Re(r, t + 1, n));
    if (U(e)) {
      let r = {};
      for (let i of Object.keys(e)) re.has(i) || (r[i] = Re(e[i], t + 1, n));
      return r;
    }
    return e;
  }
  function hn(e) {
    return U(e) && Object.keys(e).length === 1 && typeof e.$state == "string" && e.$state.startsWith("/");
  }
  function Pt(e) {
    return U(e) && Object.keys(e).length === 1 && typeof e.$bindState == "string" && e.$bindState.startsWith("/");
  }
  function Nr(e) {
    return U(e) && Object.keys(e).length === 1 && typeof e.$event == "string" && e.$event.startsWith("/");
  }
  function Ir(e) {
    return U(e) && Object.keys(e).length === 1 && typeof e.$template == "string";
  }
  function vn(e) {
    return U(e) && Object.keys(e).length === 1 && typeof e.$item == "string" && (e.$item === "" || e.$item.startsWith("/"));
  }
  function Tn(e) {
    return U(e) && Object.keys(e).length === 1 && e.$index === true;
  }
  function Sn(e) {
    if (!U(e) || typeof e.$fn != "string" || e.$fn.length === 0 || !Array.isArray(e.args)) return false;
    let t = Object.keys(e);
    return t.length === 2 && t.every((n) => n === "$fn" || n === "args");
  }
  function Fr(e) {
    return !U(e) || !("$cond" in e) || !("$then" in e) ? false : Object.keys(e).every((n) => n === "$cond" || n === "$then" || n === "$else");
  }
  function Ot(e) {
    return e.replace(/~/g, "~0").replace(/\//g, "~1");
  }
  function Lo(e) {
    return e.replace(/~1/g, "/").replace(/~0/g, "~");
  }
  function Ie(e) {
    if (e === "") return [];
    if (!e.startsWith("/")) throw new Error(`Invalid JSON Pointer "${e}": must start with "/".`);
    let t = e.slice(1).split("/").map(Lo);
    for (let n of t) if (re.has(n)) throw new Error(`Forbidden JSON Pointer segment "${n}" in "${e}".`);
    return t;
  }
  function Z(e, t) {
    let n = Ie(t), r = e;
    for (let i of n) {
      if (r == null || typeof r != "object") return;
      if (Array.isArray(r)) {
        let s = Number(i);
        if (!Number.isInteger(s) || s < 0 || s >= r.length) return;
        r = r[s];
        continue;
      }
      let a = r;
      if (!Object.hasOwn(a, i)) return;
      r = a[i];
    }
    return r;
  }
  function gn(e, t, n, r) {
    if (n >= t.length) return r;
    let i = t[n];
    if (Array.isArray(e)) {
      let s = [...e];
      if (i === "-") {
        if (n !== t.length - 1) throw new Error('Array append token "-" is only valid as the final path segment.');
        return s.push(r), s;
      }
      let c = Number(i);
      if (!Number.isInteger(c) || c < 0) throw new Error(`Invalid array index "${i}".`);
      return s[c] = gn(s[c], t, n + 1, r), s;
    }
    let a = U(e) ? { ...e } : {};
    return a[i] = gn(a[i], t, n + 1, r), a;
  }
  function Nt(e, t, n) {
    let r = Ie(t), i = Re(n);
    if (r.length === 0) {
      if (!U(i)) throw new Error("Root state replacement must be a plain object.");
      return { ...i };
    }
    return gn(e, r, 0, i);
  }
  function Mt(e, t, n) {
    if (e == null || typeof e != "object") throw new Error(`Cannot remove segment "${t[n]}" from non-container value.`);
    let r = t[n], i = n === t.length - 1;
    if (Array.isArray(e)) {
      let c = Number(r);
      if (!Number.isInteger(c) || c < 0 || c >= e.length) throw new Error(`Array index "${r}" out of bounds for remove.`);
      let o = [...e];
      return i ? (o.splice(c, 1), o) : (o[c] = Mt(o[c], t, n + 1), o);
    }
    let a = e;
    if (!Object.hasOwn(a, r)) throw new Error(`Property "${r}" does not exist for remove.`);
    let s = { ...a };
    return i ? (delete s[r], s) : (s[r] = Mt(s[r], t, n + 1), s);
  }
  function kn(e, t) {
    let n = Ie(t);
    if (n.length === 0) throw new Error("Cannot remove the root document.");
    return Mt(e, n, 0);
  }
  function ve(e, t) {
    if (Object.is(e, t)) return true;
    if (typeof e != typeof t || e === null || t === null) return false;
    if (Array.isArray(e) && Array.isArray(t)) {
      if (e.length !== t.length) return false;
      for (let n = 0; n < e.length; n += 1) if (!ve(e[n], t[n])) return false;
      return true;
    }
    if (U(e) && U(t)) {
      let n = Object.keys(e), r = Object.keys(t);
      if (n.length !== r.length) return false;
      for (let i of n) if (!Object.hasOwn(t, i) || !ve(e[i], t[i])) return false;
      return true;
    }
    return false;
  }
  function Xe(e, t, n, r) {
    return hn(e) ? Z(t, e.$state) : vn(e) ? n.repeat ? e.$item === "" ? n.repeat.item : Z(n.repeat.item, e.$item) : void 0 : Tn(e) ? n.repeat?.index : Sn(e) ? Ee(e, t, { ...n, depth: r + 1 }) : e;
  }
  function Ct(e, t) {
    return typeof e == "number" && typeof t == "number" && Number.isFinite(e) && Number.isFinite(t);
  }
  function mn(e, t, n, r, i) {
    let a = "eq" in t || "neq" in t || "gt" in t || "gte" in t || "lt" in t || "lte" in t, s;
    if (!a) s = !!e;
    else {
      if (s = true, "eq" in t) {
        let c = Xe(t.eq, n, r, i);
        s = s && ve(e, c);
      }
      if ("neq" in t) {
        let c = Xe(t.neq, n, r, i);
        s = s && !ve(e, c);
      }
      if ("gt" in t) {
        let c = Xe(t.gt, n, r, i);
        s = s && Ct(e, c) && e > c;
      }
      if ("gte" in t) {
        let c = Xe(t.gte, n, r, i);
        s = s && Ct(e, c) && e >= c;
      }
      if ("lt" in t) {
        let c = Xe(t.lt, n, r, i);
        s = s && Ct(e, c) && e < c;
      }
      if ("lte" in t) {
        let c = Xe(t.lte, n, r, i);
        s = s && Ct(e, c) && e <= c;
      }
    }
    return t.not === true ? !s : s;
  }
  function Ne(e, t, n = 0) {
    let r = typeof n == "number" ? { depth: n } : n, i = r.depth ?? 0;
    if (i > 32) return false;
    if (e === void 0) return true;
    if (typeof e == "boolean") return e;
    let a = { ...r, depth: i + 1 };
    if (Array.isArray(e)) return e.every((s) => Ne(s, t, a));
    if (!U(e)) return false;
    if ("$and" in e && Array.isArray(e.$and)) return e.$and.every((s) => Ne(s, t, a));
    if ("$or" in e && Array.isArray(e.$or)) return e.$or.some((s) => Ne(s, t, a));
    if ("$not" in e) return !Ne(e.$not, t, a);
    if ("$state" in e && typeof e.$state == "string") {
      let s = e, c = Z(t, s.$state);
      return mn(c, s, t, r, i);
    }
    if ("$item" in e && typeof e.$item == "string") {
      let s = e, c = r.repeat ? s.$item === "" ? r.repeat.item : Z(r.repeat.item, s.$item) : void 0;
      return mn(c, s, t, r, i);
    }
    if ("$fn" in e && typeof e.$fn == "string" && "args" in e && Array.isArray(e.args)) {
      let s = e, c = Ee({ $fn: s.$fn, args: s.args }, t, a);
      return mn(c, s, t, r, i);
    }
    return false;
  }
  var Do = /\$\{(\/[^}]+|\$item(?:\/[^}]+)?|\$index)\}/g;
  function Vo(e, t, n) {
    return e.replace(Do, (r, i) => {
      let a;
      if (i === "$index") a = n?.index;
      else if (i.startsWith("$item")) {
        let s = i.slice(5);
        a = n ? s === "" ? n.item : Z(n.item, s) : void 0;
      } else a = Z(t, i);
      return a == null ? "" : typeof a == "string" || typeof a == "number" || typeof a == "boolean" ? String(a) : JSON.stringify(a);
    });
  }
  function Ee(e, t, n = {}) {
    let r = n.depth ?? 0;
    if (r > 32) throw new Error(`Maximum dynamic expression nesting depth exceeded (limit: ${32}).`);
    if (hn(e)) return Z(t, e.$state);
    if (Pt(e)) return Z(t, e.$bindState);
    if (Nr(e)) return n.eventPayload ? Z(n.eventPayload, e.$event) : void 0;
    if (vn(e)) return n.repeat ? e.$item === "" ? n.repeat.item : Z(n.repeat.item, e.$item) : void 0;
    if (Tn(e)) return n.repeat?.index;
    if (Ir(e)) return Vo(e.$template, t, n.repeat);
    let i = { ...n, depth: r + 1 };
    if (Sn(e)) {
      let a = e.args.map((c) => Ee(c, t, i));
      return (n.functions ?? wt).evaluate(e.$fn, a, { state: t, repeat: n.repeat });
    }
    if (Fr(e)) {
      let a = Ne(e.$cond, t, i) ? e.$then : e.$else;
      return Ee(a, t, i);
    }
    if (Array.isArray(e)) return e.map((a) => Ee(a, t, i));
    if (U(e)) {
      let a = {};
      for (let s of Object.keys(e)) {
        if (re.has(s)) throw new Error(`Forbidden object key "${s}" is blocked during dynamic resolution.`);
        a[s] = Ee(e[s], t, i);
      }
      return a;
    }
    return e;
  }
  function yn(e, t, n, r) {
    let i = t[n], a = n === t.length - 1;
    if (e === void 0 && i === "-" && a) return [r];
    if (Array.isArray(e)) {
      let c = [...e];
      if (i === "-") {
        if (!a) throw new Error('Array append token "-" must be the final segment.');
        return c.push(r), c;
      }
      let o = Number(i);
      if (!Number.isInteger(o) || o < 0 || o > c.length) throw new Error(`Array index "${i}" out of bounds for add.`);
      return a ? (c.splice(o, 0, r), c) : (c[o] = yn(c[o], t, n + 1, r), c);
    }
    let s = U(e) ? { ...e } : {};
    return a ? (s[i] = r, s) : (s[i] = yn(s[i], t, n + 1, r), s);
  }
  function bn(e, t, n, r) {
    if (e == null || typeof e != "object") throw new Error(`Cannot replace segment "${t[n]}" on non-container value.`);
    let i = t[n], a = n === t.length - 1;
    if (Array.isArray(e)) {
      let o = Number(i);
      if (!Number.isInteger(o) || o < 0 || o >= e.length) throw new Error(`Array index "${i}" out of bounds for replace.`);
      let l = [...e];
      return l[o] = a ? r : bn(l[o], t, n + 1, r), l;
    }
    let s = e;
    if (!Object.hasOwn(s, i)) throw new Error(`Target property "${i}" does not exist for replace.`);
    let c = { ...s };
    return c[i] = a ? r : bn(c[i], t, n + 1, r), c;
  }
  function qe(e, t) {
    let n = Ie(t.path);
    if (n.length === 0) {
      if (t.op === "remove") throw new Error("Cannot remove the root spec document.");
      if (!U(t.value)) throw new Error("Root spec patch value must be an object.");
      return Re(t.value);
    }
    if (t.op === "add") {
      let r = Re(t.value);
      return yn(e, n, 0, r);
    }
    if (t.op === "replace") {
      let r = Re(t.value);
      return bn(e, n, 0, r);
    }
    if (t.op === "remove") return Mt(e, n, 0);
    throw new Error(`Unsupported JSON Patch op: ${String(t.op)}`);
  }
  function xn(e, t) {
    let n = e;
    for (let r of t) n = qe(n, r);
    return n;
  }
  function It(e) {
    return !U(e) || typeof e.path != "string" ? false : e.op === "remove" ? true : e.op === "add" || e.op === "replace" ? "value" in e : false;
  }
  function An(e) {
    return U(e) && typeof e.root == "string" && U(e.elements);
  }
  function $o(e) {
    return Array.isArray(e);
  }
  function Ft(e) {
    return e ? $o(e) ? e : [e] : [];
  }
  var _o = /^on[A-Z]/;
  var Ho = /* @__PURE__ */ new Set(["href", "src", "action", "formAction", "to", "url"]);
  var Bo = /^(?:https?|mailto|tel):/i;
  var Lr = /^(?:\/(?!\/)|#|\.\.?\/)/;
  var Ko = /* @__PURE__ */ new Set(["required", "minLength", "maxLength", "min", "max", "email", "safeUrl"]);
  function Rn(e) {
    if (typeof e != "object" || e === null || Array.isArray(e)) return false;
    let t = Object.getPrototypeOf(e);
    return t === Object.prototype || t === null;
  }
  function Dr(e) {
    let t = "";
    for (let n = 0; n < e.length; n += 1) {
      let r = e.charCodeAt(n);
      r > 31 && r !== 127 && (t += e[n]);
    }
    return t;
  }
  function Ze(e) {
    let t = Dr(e).trim();
    return t.length === 0 || Lr.test(t) ? true : Bo.test(t);
  }
  function Fe(e, t = "", n = 0, r = 32) {
    if (n > r) return `Maximum prop nesting depth exceeded (limit: ${r}) at "${t || "(root)"}".`;
    if (Array.isArray(e)) {
      for (let i = 0; i < e.length; i += 1) {
        let a = Fe(e[i], `${t}[${i}]`, n + 1, r);
        if (a) return a;
      }
      return null;
    }
    if (!Rn(e)) return null;
    for (let i of Object.keys(e)) {
      let a = t ? `${t}.${i}` : i;
      if (Er.has(i)) return `Forbidden prop "${a}" is blocked by catalog security policy.`;
      if (_o.test(i)) return `Inline event prop "${a}" is blocked; declare events under element.on instead.`;
      let s = e[i];
      if (Ho.has(i) && typeof s == "string" && !Ze(s)) return `Unsafe URL scheme in prop "${a}" is blocked by catalog security policy.`;
      let c = Fe(s, a, n + 1, r);
      if (c) return c;
    }
    return null;
  }
  function wn(e) {
    let t = e.trim();
    if (t.length < 5 || t.length > 254) return false;
    let n = -1;
    for (let s = 0; s < t.length; s += 1) {
      let c = t.charCodeAt(s);
      if (c <= 32 || c === 127) return false;
      if (c === 64) {
        if (n !== -1) return false;
        n = s;
      }
    }
    if (n <= 0 || n >= t.length - 3) return false;
    let r = t.slice(0, n), i = t.slice(n + 1);
    if (r.length > 64 || i.length > 253 || r.startsWith(".") || r.endsWith(".") || r.includes("..") || i.startsWith(".") || i.endsWith(".") || !i.includes(".")) return false;
    let a = i.split(".");
    if (a.length < 2) return false;
    for (let s = 0; s < a.length; s += 1) {
      let c = a[s];
      if (c.length === 0 || c.length > 63 || c.startsWith("-") || c.endsWith("-")) return false;
      let o = s === a.length - 1;
      if (o && c.length < 2) return false;
      for (let l = 0; l < c.length; l += 1) {
        let d = c.charCodeAt(l), u = d >= 65 && d <= 90 || d >= 97 && d <= 122, p = d >= 48 && d <= 57, f = d === 45;
        if (o) {
          if (!u) return false;
        } else if (!u && !p && !f) return false;
      }
    }
    return true;
  }
  function zo(e) {
    let t = Dr(e).trim();
    if (t.length === 0 || !Ze(e)) return false;
    if (Lr.test(t)) return true;
    let n = t.toLowerCase();
    if (n.startsWith("http://") || n.startsWith("https://")) try {
      let r = new URL(t);
      return (r.protocol === "http:" || r.protocol === "https:") && r.hostname.length > 0;
    } catch {
      return false;
    }
    return n.startsWith("mailto:") ? wn(t.slice(7)) : n.startsWith("tel:") ? t.slice(4).trim().length > 0 : false;
  }
  function Lt(e) {
    return typeof e == "number" ? { value: e } : e;
  }
  function Uo(e) {
    return e == null ? true : typeof e == "string" ? e.trim().length === 0 : Array.isArray(e) ? e.length === 0 : typeof e == "boolean" ? !e : false;
  }
  function En(e, t) {
    return t !== void 0 && typeof t != "boolean" && typeof t != "string" ? `Validation rule "${e}" must be a boolean or custom error string.` : null;
  }
  function Go(e) {
    return e == null ? true : typeof e == "string" ? e.trim().length === 0 : false;
  }
  function Cn(e) {
    if (e === void 0) return null;
    if (!Rn(e)) return "Element `validate` must be a plain object.";
    for (let n of Object.keys(e)) {
      if (re.has(n)) return `Forbidden key "${n}" inside element.validate.`;
      if (!Ko.has(n)) return `Unsupported validation rule "${n}" (arbitrary regex/pattern rules are forbidden).`;
    }
    let t = (n, r) => {
      if (r === void 0) return null;
      if (typeof r == "number") return Number.isFinite(r) ? null : `Validation rule "${n}" must be a finite number.`;
      if (Rn(r)) {
        for (let i of Object.keys(r)) {
          if (re.has(i)) return `Forbidden key "${i}" inside validate.${n}.`;
          if (i !== "value" && i !== "message") return `Unsupported key "${i}" inside validate.${n}.`;
        }
        return typeof r.value != "number" || !Number.isFinite(r.value) ? `validate.${n}.value must be a finite number.` : r.message !== void 0 && typeof r.message != "string" ? `validate.${n}.message must be a string.` : null;
      }
      return `Validation rule "${n}" must be a finite number or { value, message }.`;
    };
    return En("required", e.required) ?? En("email", e.email) ?? En("safeUrl", e.safeUrl) ?? t("minLength", e.minLength) ?? t("maxLength", e.maxLength) ?? t("min", e.min) ?? t("max", e.max);
  }
  function lt(e, t) {
    if (!t) return { valid: true };
    if (t.required) {
      if (Uo(e)) return { valid: false, rule: "required", message: typeof t.required == "string" ? t.required : "This field is required." };
    } else if (Go(e)) return { valid: true };
    if (t.minLength !== void 0) {
      let { value: n, message: r } = Lt(t.minLength);
      if ((typeof e == "string" || Array.isArray(e) ? e.length : -1) < n) return { valid: false, rule: "minLength", message: r ?? `Must be at least ${n} characters.` };
    }
    if (t.maxLength !== void 0) {
      let { value: n, message: r } = Lt(t.maxLength);
      if ((typeof e == "string" || Array.isArray(e) ? e.length : 1 / 0) > n) return { valid: false, rule: "maxLength", message: r ?? `Must be at most ${n} characters.` };
    }
    if (t.min !== void 0) {
      let { value: n, message: r } = Lt(t.min), i = typeof e == "number" ? e : typeof e == "string" && e.trim() !== "" ? Number(e) : NaN;
      if (!Number.isFinite(i) || i < n) return { valid: false, rule: "min", message: r ?? `Must be at least ${n}.` };
    }
    if (t.max !== void 0) {
      let { value: n, message: r } = Lt(t.max), i = typeof e == "number" ? e : typeof e == "string" && e.trim() !== "" ? Number(e) : NaN;
      if (!Number.isFinite(i) || i > n) return { valid: false, rule: "max", message: r ?? `Must be at most ${n}.` };
    }
    return t.email && (typeof e != "string" || !wn(e)) ? { valid: false, rule: "email", message: typeof t.email == "string" ? t.email : "Please enter a valid email address." } : t.safeUrl && (typeof e != "string" || !zo(e)) ? { valid: false, rule: "safeUrl", message: typeof t.safeUrl == "string" ? t.safeUrl : "Please enter a valid safe URL (https, http, mailto, tel, or relative path)." } : { valid: true };
  }
  function Mn(e, t, n) {
    let r = {}, i = [];
    for (let a of e) {
      if (n && a.formScopeKey && a.formScopeKey !== n) continue;
      let s = a.getValue ? a.getValue() : a.statePath ? t(a.statePath) : void 0, c = lt(s, a.rule);
      if (!c.valid) {
        let o = c.message ?? "Invalid value.";
        r[a.fieldKey] = o, i.push({ fieldKey: a.fieldKey, elementKey: a.elementKey, statePath: a.statePath, message: o, rule: c.rule });
      }
    }
    return { valid: i.length === 0, errors: r, fields: i };
  }
  function Ye(e, t = 0) {
    if (!(t > 32)) {
      if (Array.isArray(e)) return e.map((n) => Ye(n, t + 1));
      if (U(e)) {
        let n = {};
        for (let r of Object.keys(e)) Te(r) || (n[r] = Ye(e[r], t + 1));
        return n;
      }
      return e;
    }
  }
  function Pn(e, t, n = 0) {
    if (n > 32) return { ...e };
    let r = {};
    for (let i of Object.keys(e)) Te(i) || (r[i] = e[i]);
    for (let i of Object.keys(t)) {
      if (Te(i)) continue;
      let a = t[i], s = r[i];
      U(s) && U(a) ? r[i] = Pn(s, a, n + 1) : r[i] = Ye(a, n + 1);
    }
    return r;
  }
  function jo(e, t) {
    let n = {};
    return U(e) && (n = Pn(n, e, 0)), U(t) && (n = Pn(n, t, 0)), n;
  }
  function On(e, t, n = "", r = 0) {
    if (r > 32) return [];
    let i = U(e) ? e : {}, a = U(t) ? t : {}, s = [];
    for (let c of Object.keys(a)) {
      if (Te(c)) continue;
      let o = `${n}/${Ot(c)}`, l = i[c], d = a[c];
      ve(l, d) || (U(l) && U(d) ? s.push(...On(l, d, o, r + 1)) : s.push({ kind: "set", path: o, value: Ye(d, r + 1) }));
    }
    for (let c of Object.keys(i)) if (!Te(c) && !Object.hasOwn(a, c)) {
      let o = `${n}/${Ot(c)}`;
      s.push({ kind: "remove", path: o });
    }
    return s;
  }
  function Wo(e) {
    return typeof e == "boolean" ? { approved: e } : U(e) ? { approved: e.approved, reason: typeof e.reason == "string" ? e.reason : void 0 } : { approved: false };
  }
  function Jo(e) {
    return typeof e == "object" && e !== null && typeof e.evaluate == "function" && typeof e.has == "function";
  }
  function qo(e, t) {
    let n = e.functions ? Rt(e.functions) : wt;
    if (!t) return n;
    if (Jo(t)) {
      let r = { ...n.toRecord(), ...t.toRecord() };
      return Rt(r, { includeBuiltins: false });
    }
    return n.extend({ add: t });
  }
  function Zo(e) {
    return `${e.code}:${e.elementKey ?? ""}:${e.componentType ?? ""}:${e.actionName ?? ""}:${e.message}`;
  }
  function Nn(e) {
    return e === "" || e === "/" ? "" : e.endsWith("/") ? e.slice(0, -1) : e;
  }
  function Yo(e, t) {
    if (t.size === 0) return false;
    let n = Nn(e);
    if (t.has("") || t.has(n)) return true;
    for (let r of t) if (n.startsWith(`${r}/`) || r.startsWith(`${n}/`)) return true;
    return false;
  }
  function In(e) {
    let { catalog: t } = e, n = e.now ?? (() => Date.now()), r = e.eventBus ?? Cr(), i = qo(t, e.functions), a = e.spec, s = e.spec?.state, c = e.isStreaming ?? false, o = jo(e.spec?.state, e.initialState), l = Ye(o), d = e.actionHandlers, u = e.onStateChange, p = e.onApprovalRequired, f = e.allowDestructiveWithoutApproval ?? false, h = e.onValidationError, m = {}, y = /* @__PURE__ */ new Map(), g = [], v = /* @__PURE__ */ new Set(), S = /* @__PURE__ */ new Set(), w = (b) => {
      S.add(Nn(b));
    }, F = (b) => {
      if (b === void 0) {
        S.clear();
        return;
      }
      let T = Nn(b);
      if (T === "") {
        S.clear();
        return;
      }
      S.delete(T);
      for (let I of Array.from(S)) I.startsWith(`${T}/`) && S.delete(I);
    }, P = () => new Set(S), x = 0, C = false, D = /* @__PURE__ */ new Set(), R = null, j2 = Promise.resolve(), N2 = (b, T = false) => {
      if (T) {
        let I = Zo(b);
        if (v.has(I)) return;
        v.add(I);
      }
      r.emit("render:error", { timestamp: n(), violation: b }), h?.(b);
    }, X2 = () => {
      if (y.size === 0) return g;
      let b = /* @__PURE__ */ new Map();
      for (let T of g) b.set(T.fieldKey, T);
      for (let [T, I] of y.entries()) b.set(T, I);
      return Array.from(b.values());
    }, te2 = () => {
      if (!C) {
        x += 1, R = null;
        for (let b of Array.from(D)) b();
      }
    }, he2 = (b, T) => {
      let I = [], k = 0, V = (G2, M, L, $2) => {
        if (L > 32 || k > 500 || M.includes(G2) || !Object.hasOwn(b.elements, G2)) return;
        let q = b.elements[G2];
        if (q) {
          if (q.repeat && !$2) {
            let z;
            try {
              z = Z(T, q.repeat.statePath);
            } catch {
              return;
            }
            if (!Array.isArray(z)) return;
            for (let Y = 0; Y < z.length && !(k > 500); Y += 1) {
              let H = z[Y], Q2 = q.repeat.key, J = Q2 && !Te(Q2) && U(H) && Object.hasOwn(H, Q2) && (typeof H[Q2] == "string" || typeof H[Q2] == "number") ? String(H[Q2]) : String(Y), W = { item: H, index: Y, statePath: q.repeat.statePath, itemPointer: `${q.repeat.statePath}/${Y}`, key: J };
              B(G2, q, M, L, W);
            }
            return;
          }
          B(G2, q, M, L, $2);
        }
      }, B = (G2, M, L, $2, q) => {
        if (k += 1, !(k > 500) && Ne(M.visible, T, { repeat: q, functions: i })) {
          if (M.watch) for (let [z, Y] of Object.entries(M.watch)) I.push({ elementKey: G2, watchPath: z, bindings: Ft(Y), repeat: q });
          if (Array.isArray(M.children)) {
            let z = [...L, G2];
            for (let Y of M.children) typeof Y == "string" && V(Y, z, $2 + 1, q);
          }
        }
      };
      return b.root && U(b.elements) && V(b.root, [], 0, void 0), I;
    }, Ce2 = (b, T, I) => {
      if (T.length === 0) return;
      let k = o;
      o = b;
      let V = new Set(T.map((L) => L.path)), B = false, G2 = { ...m };
      for (let L of X2()) {
        if (!L.statePath || !Object.hasOwn(G2, L.fieldKey) || !(V.has(L.statePath) || Array.from(V).some((Y) => L.statePath.startsWith(`${Y}/`) || Y.startsWith(`${L.statePath}/`)))) continue;
        let q = L.getValue ? L.getValue() : Z(o, L.statePath), z = lt(q, L.rule);
        z.valid ? (delete G2[L.fieldKey], B = true) : z.message && G2[L.fieldKey] !== z.message && (G2[L.fieldKey] = z.message, B = true);
      }
      B && (m = G2), te2(), u?.(o, T);
      let M = he2(a, o);
      for (let L of M) {
        let $2, q;
        try {
          $2 = Z(k, L.watchPath), q = Z(o, L.watchPath);
        } catch (Y) {
          N2({ code: "FORBIDDEN_PROP", elementKey: L.elementKey, message: Y instanceof Error ? Y.message : `Invalid watch pointer "${L.watchPath}".` });
          continue;
        }
        if (ve($2, q)) continue;
        if (I >= 10) {
          N2({ code: "INVALID_SPEC", elementKey: L.elementKey, message: `Watch cascade depth exceeded limit (${10}) on "${L.watchPath}".` });
          continue;
        }
        let z = { path: L.watchPath, value: q, previousValue: $2 };
        for (let Y of L.bindings) ke2(Y, z, I + 1, { elementKey: L.elementKey, eventName: `watch:${L.watchPath}`, repeat: L.repeat });
      }
    }, de2 = (b, T, I = 0, k = false) => {
      let V, B;
      try {
        if (Ie(b), V = Z(o, b), k && w(b), ve(V, T)) return;
        B = Nt(o, b, T);
      } catch (G2) {
        N2({ code: "FORBIDDEN_PROP", message: G2 instanceof Error ? G2.message : `Invalid state pointer "${b}".` });
        return;
      }
      Ce2(B, [{ path: b, previousValue: V, value: T }], I);
    }, Me2 = (b) => {
      Le2();
      let T = X2(), I = Mn(T, (V) => {
        try {
          return Z(o, V);
        } catch {
          return;
        }
      }, b), k = {};
      if (b) for (let [V, B] of Object.entries(m)) {
        let G2 = T.find((M) => M.fieldKey === V);
        G2 && G2.formScopeKey && G2.formScopeKey !== b && (k[V] = B);
      }
      for (let [V, B] of Object.entries(I.errors)) k[V] = B;
      return ve(m, k) || (m = k, te2()), I;
    }, _t = (b) => {
      Le2();
      let T = X2().find((B) => B.fieldKey === b || B.elementKey === b);
      if (!T) return { valid: true };
      let I = T.getValue ? T.getValue() : T.statePath ? Z(o, T.statePath) : void 0, k = lt(I, T.rule), V = { ...m };
      return k.valid ? delete V[T.fieldKey] : V[T.fieldKey] = k.message ?? "Invalid value.", ve(m, V) || (m = V, te2()), k;
    }, ke2 = async (b, T, I = 0, k) => {
      let V = n();
      if (!t.hasAction(b.action)) {
        N2({ code: "UNKNOWN_ACTION", actionName: b.action, elementKey: k?.elementKey, message: `Action "${b.action}" is not declared in catalog "${t.name}".` });
        return;
      }
      let B = t.getActionRisk(b.action) ?? "write", G2 = Rr(B);
      if (b.action === "submitForm" || k?.eventName === "submit") {
        Le2();
        let H = k?.formScopeKey ?? (k?.elementKey && a.elements[k.elementKey]?.type === "Form" ? k.elementKey : void 0);
        if (X2().filter((J) => !H || !J.formScopeKey || J.formScopeKey === H).length > 0) {
          let J = Me2(H);
          if (!J.valid) {
            let W = J.fields.map((ne2) => `${ne2.fieldKey}: ${ne2.message}`);
            N2({ code: "FORM_VALIDATION_FAILED", actionName: b.action, elementKey: k?.elementKey, message: `Form validation failed (${W.length} field error(s)): ${W.join("; ")}`, issues: W }), r.emit("action:dispatch", { timestamp: n(), action: b.action, risk: B, primitiveRisk: G2, elementKey: k?.elementKey, eventName: k?.eventName, params: b.params ?? {}, status: "blocked", durationMs: Math.max(0, n() - V), error: "Form validation failed" });
            return;
          }
        }
      }
      let L = b.params ?? {}, $2 = Fe(L);
      if ($2) {
        N2({ code: "FORBIDDEN_PROP", actionName: b.action, elementKey: k?.elementKey, message: $2 });
        return;
      }
      let q;
      try {
        q = Ee(L, o, { eventPayload: T, repeat: k?.repeat, functions: i });
      } catch (H) {
        N2({ code: "FORBIDDEN_PROP", actionName: b.action, elementKey: k?.elementKey, message: H instanceof Error ? H.message : "Failed to resolve action params." });
        return;
      }
      let z = t.validateActionParams(b.action, q);
      if (!z.ok) {
        N2({ code: z.code, actionName: b.action, elementKey: k?.elementKey, message: z.message, issues: z.issues });
        return;
      }
      if (r.emit("action:dispatch", { timestamp: V, action: b.action, risk: B, primitiveRisk: G2, elementKey: k?.elementKey, eventName: k?.eventName, params: z.data, status: "started" }), B === "destructive") {
        if (p) {
          let H = n(), Q2 = { action: b.action, risk: B, primitiveRisk: G2, params: z.data, description: t.actions[b.action]?.description ?? "", elementKey: k?.elementKey, eventName: k?.eventName, state: o };
          r.emit("approval:request", { timestamp: H, action: b.action, risk: B, primitiveRisk: G2, elementKey: k?.elementKey, eventName: k?.eventName, params: z.data });
          let J;
          try {
            let W = await p(Q2);
            J = Wo(W);
          } catch (W) {
            let ne2 = W instanceof Error ? `Approval gate threw for destructive action "${b.action}": ${W.message}` : `Approval gate failed for destructive action "${b.action}".`;
            r.emit("approval:decision", { timestamp: n(), action: b.action, risk: B, approved: false, reason: ne2, elementKey: k?.elementKey, durationMs: Math.max(0, n() - H) }), N2({ code: "APPROVAL_REJECTED", actionName: b.action, elementKey: k?.elementKey, message: ne2 }), r.emit("action:dispatch", { timestamp: n(), action: b.action, risk: B, primitiveRisk: G2, elementKey: k?.elementKey, eventName: k?.eventName, params: z.data, status: "blocked", durationMs: Math.max(0, n() - V), error: ne2 });
            return;
          }
          if (r.emit("approval:decision", { timestamp: n(), action: b.action, risk: B, approved: J.approved, reason: J.reason, elementKey: k?.elementKey, durationMs: Math.max(0, n() - H) }), !J.approved) {
            let W = J.reason ? `Destructive action "${b.action}" rejected: ${J.reason}` : `Destructive action "${b.action}" was rejected by approval gate.`;
            N2({ code: "APPROVAL_REJECTED", actionName: b.action, elementKey: k?.elementKey, message: W }), r.emit("action:dispatch", { timestamp: n(), action: b.action, risk: B, primitiveRisk: G2, elementKey: k?.elementKey, eventName: k?.eventName, params: z.data, status: "blocked", durationMs: Math.max(0, n() - V), error: W });
            return;
          }
        } else if (!f) {
          N2({ code: "APPROVAL_REQUIRED", actionName: b.action, elementKey: k?.elementKey, message: `Destructive action "${b.action}" was blocked because no onApprovalRequired handler is configured.` }), r.emit("action:dispatch", { timestamp: n(), action: b.action, risk: B, primitiveRisk: G2, elementKey: k?.elementKey, eventName: k?.eventName, params: z.data, status: "blocked", durationMs: Math.max(0, n() - V), error: "APPROVAL_REQUIRED" });
          return;
        }
      }
      let Y = { get state() {
        return o;
      }, getState(H) {
        return H ? Z(o, H) : o;
      }, setState(H, Q2) {
        de2(H, Q2, I, true);
      }, dispatch(H, Q2) {
        return ke2(H, Q2, I + 1, k);
      }, validateForm(H) {
        return Me2(H ?? k?.formScopeKey);
      } };
      try {
        let H = b.action === "resetState" || b.action === "resetForm" || k?.eventName === "reset", Q2 = typeof z.data.statePath == "string" ? z.data.statePath : void 0, J = d?.[b.action];
        if (J) H && F(Q2), await J(z.data, Y);
        else if (b.action === "setState") {
          let W = z.data.statePath;
          de2(W, z.data.value, I, true);
        } else if (b.action === "toggleState") {
          let W = z.data.statePath, ne2 = !!Z(o, W);
          de2(W, !ne2, I, true);
        } else if (b.action === "resetState" || b.action === "resetForm") {
          let W = Q2;
          if (W) {
            F(W);
            let ne2 = z.data.value !== void 0 ? z.data.value : Ye(Z(l, W));
            de2(W, ne2, I, false);
          } else {
            F();
            let ne2 = Ye(l), fe2 = On(o, ne2).map((se2) => ({ path: se2.path, previousValue: Z(o, se2.path), value: se2.kind === "set" ? se2.value : void 0 }));
            Ce2(ne2, fe2, I);
          }
        } else H && F(Q2);
        r.emit("action:dispatch", { timestamp: n(), action: b.action, risk: B, primitiveRisk: G2, elementKey: k?.elementKey, eventName: k?.eventName, params: z.data, status: "completed", durationMs: Math.max(0, n() - V) });
      } catch (H) {
        let Q2 = H instanceof Error ? H.message : "Action handler threw an error.";
        throw r.emit("action:dispatch", { timestamp: n(), action: b.action, risk: B, primitiveRisk: G2, elementKey: k?.elementKey, eventName: k?.eventName, params: z.data, status: "error", durationMs: Math.max(0, n() - V), error: Q2 }), H;
      }
    }, je2 = (b, T, I) => {
      let k = j2.then(() => ke2(b, T, 0, I));
      return j2 = k.catch(() => {
      }), k;
    }, ie2 = (b, T, I, k, V) => (V.push(k), N2(k, true), { instanceKey: b, elementKey: T, type: I, props: {}, bindings: {}, bindPaths: {}, emit: async () => {
    }, children: [], blocked: k }), Le2 = () => {
      if (R) return R;
      let b = [], T = [], I = 0;
      if (!a || typeof a.root != "string" || !U(a.elements)) {
        let M = { code: "INVALID_SPEC", message: "Spec must provide a valid `root` string and `elements` record." };
        return b.push(M), N2(M, true), g = [], R = { version: x, spec: a, state: o, isStreaming: c, tree: null, rootViolation: M, fieldErrors: { ...m }, registeredFields: X2(), violations: b }, R;
      }
      if (a.root === "" || !Object.hasOwn(a.elements, a.root)) {
        if (c) return g = [], R = { version: x, spec: a, state: o, isStreaming: c, tree: null, rootViolation: null, fieldErrors: { ...m }, registeredFields: X2(), violations: b }, R;
        let M = { code: "MISSING_ELEMENT", elementKey: a.root, message: `Element "${a.root}" does not exist in spec.elements.` };
        return b.push(M), N2(M, true), g = [], R = { version: x, spec: a, state: o, isStreaming: c, tree: null, rootViolation: M, fieldErrors: { ...m }, registeredFields: X2(), violations: b }, R;
      }
      let k = null, V = (M, L, $2, q, z, Y, H) => {
        if (I += 1, I > 500) return k || (k = { code: "INVALID_SPEC", elementKey: M, message: `Maximum spec rendered element budget exceeded (limit: ${500}) at "${M}".` }), null;
        if (!Ne($2.visible, o, { repeat: H, functions: i })) return null;
        if (!t.hasComponent($2.type)) return ie2(L, M, $2.type, { code: "UNKNOWN_COMPONENT", elementKey: M, componentType: $2.type, message: `Component "${$2.type}" is not allowed by catalog "${t.name}".` }, b);
        if (!U($2.props)) return ie2(L, M, $2.type, { code: "INVALID_PROPS", elementKey: M, componentType: $2.type, message: `Props for "${M}" (${$2.type}) must be a plain object.` }, b);
        let Q2 = Fe($2.props);
        if (Q2) return ie2(L, M, $2.type, { code: "FORBIDDEN_PROP", elementKey: M, componentType: $2.type, message: Q2 }, b);
        if ($2.validate !== void 0) {
          let ue2 = Cn($2.validate);
          if (ue2) return ie2(L, M, $2.type, { code: "INVALID_VALIDATION_RULE", elementKey: M, componentType: $2.type, message: ue2 }, b);
        }
        let J = {}, W = {}, ne2 = {}, pe;
        for (let [ue2, Pe2] of Object.entries($2.props)) if (Pt(Pe2)) {
          let me = Pe2.$bindState;
          try {
            Ie(me);
          } catch (Ve2) {
            return ie2(L, M, $2.type, { code: "FORBIDDEN_PROP", elementKey: M, componentType: $2.type, message: Ve2 instanceof Error ? Ve2.message : `Invalid $bindState pointer "${me}".` }, b);
          }
          W[ue2] = me, pe || (pe = me), J[ue2] = (Ve2) => {
            de2(me, Ve2, 0, true);
          }, ne2[ue2] = Z(o, me);
        } else try {
          ne2[ue2] = Ee(Pe2, o, { repeat: H, functions: i });
        } catch (me) {
          return ie2(L, M, $2.type, { code: "FORBIDDEN_PROP", elementKey: M, componentType: $2.type, message: me instanceof Error ? me.message : "Failed to resolve dynamic prop binding." }, b);
        }
        let fe2 = t.validateProps($2.type, ne2, { allowDynamicExpressions: false });
        if (!fe2.ok) return ie2(L, M, $2.type, { code: fe2.code, elementKey: M, componentType: $2.type, message: fe2.message, issues: fe2.issues }, b);
        let se2 = $2.type === "Form" ? M : Y;
        $2.validate && T.push({ fieldKey: L, elementKey: M, formScopeKey: se2, statePath: pe, rule: $2.validate });
        let pt2 = H, Kt = $2.on, zt = async (ue2, Pe2) => {
          let me = Kt?.[ue2], Ve2 = Ft(me);
          for (let to of Ve2) await je2(to, Pe2, { elementKey: M, instanceKey: L, eventName: ue2, formScopeKey: se2, repeat: pt2 });
        }, ft2 = [...q, M], Gn = [];
        if (Array.isArray($2.children)) for (let ue2 = 0; ue2 < $2.children.length; ue2 += 1) {
          let Pe2 = $2.children[ue2];
          if (typeof Pe2 != "string") continue;
          let me = B(Pe2, `${L}/${Pe2}#${ue2}`, ft2, z + 1, se2, H);
          for (let Ve2 of me) Gn.push(Ve2);
          if (k) break;
        }
        let jn = Object.hasOwn(m, L) ? m[L] : Object.hasOwn(m, M) ? m[M] : void 0;
        return { instanceKey: L, elementKey: M, type: $2.type, ...$2.slot !== void 0 ? { slot: $2.slot } : {}, ...H !== void 0 ? { repeatKey: H.key, repeatIndex: H.index } : {}, ...se2 !== void 0 ? { formScopeKey: se2 } : {}, props: fe2.data, bindings: J, bindPaths: W, emit: zt, ...jn !== void 0 ? { validationError: jn } : {}, ...$2.validate !== void 0 ? { validateRule: $2.validate } : {}, children: Gn };
      }, B = (M, L, $2, q, z, Y) => {
        if (k) return [];
        if ($2.includes(M)) return [ie2(L, M, "unknown", { code: "CYCLE_DETECTED", elementKey: M, message: `Circular element reference detected at "${M}".` }, b)];
        if (q > 32) return [ie2(L, M, "unknown", { code: "INVALID_SPEC", elementKey: M, message: `Maximum spec render depth exceeded (limit: ${32}) at "${M}".` }, b)];
        if (!Object.hasOwn(a.elements, M)) return c ? [] : [ie2(L, M, "unknown", { code: "MISSING_ELEMENT", elementKey: M, message: `Element "${M}" does not exist in spec.elements.` }, b)];
        let H = a.elements[M];
        if (H.repeat) {
          let J = H.repeat, W;
          try {
            Ie(J.statePath), W = Z(o, J.statePath);
          } catch (pe) {
            return [ie2(L, M, H.type, { code: "FORBIDDEN_PROP", elementKey: M, componentType: H.type, message: pe instanceof Error ? pe.message : `Invalid repeat statePath "${J.statePath}".` }, b)];
          }
          if (J.key !== void 0 && Te(J.key)) return [ie2(L, M, H.type, { code: "FORBIDDEN_PROP", elementKey: M, componentType: H.type, message: `Forbidden repeat key "${J.key}" is blocked.` }, b)];
          if (!Array.isArray(W) || W.length === 0) return [];
          let ne2 = [];
          for (let pe = 0; pe < W.length && !k; pe += 1) {
            let fe2 = W[pe], se2 = J.key, pt2 = se2 && U(fe2) && Object.hasOwn(fe2, se2) && (typeof fe2[se2] == "string" || typeof fe2[se2] == "number") ? String(fe2[se2]) : String(pe), Kt = { item: fe2, index: pe, statePath: J.statePath, itemPointer: `${J.statePath}/${pe}`, key: pt2, parent: Y }, zt = `${L}[${pt2}]`, ft2 = V(M, zt, H, $2, q, z, Kt);
            ft2 && ne2.push(ft2);
          }
          return ne2;
        }
        let Q2 = V(M, L, H, $2, q, z, Y);
        return Q2 ? [Q2] : [];
      }, G2 = B(a.root, a.root, [], 0, void 0, void 0);
      return k ? (b.push(k), N2(k, true), g = T, R = { version: x, spec: a, state: o, isStreaming: c, tree: null, rootViolation: k, fieldErrors: { ...m }, registeredFields: X2(), violations: b }, R) : (g = T, R = { version: x, spec: a, state: o, isStreaming: c, tree: G2[0] ?? null, rootViolation: null, fieldErrors: { ...m }, registeredFields: X2(), violations: b }, R);
    }, tt = (b) => {
      if (s === b) return;
      let T = On(s, b);
      if (s = b, T.length === 0) return;
      let I = o, k = [];
      for (let V of T) if (!Yo(V.path, S)) try {
        let B = Z(I, V.path);
        if (V.kind === "set") {
          if (ve(B, V.value)) continue;
          I = Nt(I, V.path, V.value), k.push({ path: V.path, previousValue: B, value: V.value });
        } else {
          if (B === void 0) continue;
          try {
            I = kn(I, V.path), k.push({ path: V.path, previousValue: B, value: void 0 });
          } catch {
          }
        }
      } catch (B) {
        N2({ code: "FORBIDDEN_PROP", message: B instanceof Error ? B.message : `Invalid spec.state pointer "${V.path}".` });
      }
      k.length > 0 && Ce2(I, k, 0);
    }, De = (b, T) => {
      let I = c;
      T?.isStreaming !== void 0 && (c = T.isStreaming);
      let k = b !== a;
      a = b, (k || I !== c) && (v = /* @__PURE__ */ new Set()), tt(b?.state), te2();
    };
    return { events: r, getSnapshot: Le2, subscribe: (b) => (D.add(b), () => {
      D.delete(b);
    }), setSpec: De, applyPatch: (b) => {
      let T = qe(a, b);
      return De(T), T;
    }, applyPatches: (b) => {
      let T = xn(a, b);
      return De(T), T;
    }, setStreaming: (b) => {
      c !== b && (c = b, v = /* @__PURE__ */ new Set(), te2());
    }, getState: (b) => b ? Z(o, b) : o, setState: (b, T) => {
      de2(b, T, 0, true);
    }, resetDirtyPaths: F, getDirtyPaths: P, dispatchAction: je2, registerField: (b) => (y.set(b.fieldKey, b), te2(), () => {
      if (y.delete(b.fieldKey), Object.hasOwn(m, b.fieldKey)) {
        let T = { ...m };
        delete T[b.fieldKey], m = T;
      }
      te2();
    }), validateField: _t, validateForm: Me2, clearFieldErrors: (b) => {
      if (b) {
        if (!Object.hasOwn(m, b)) return;
        let T = { ...m };
        delete T[b], m = T, te2();
        return;
      }
      Object.keys(m).length !== 0 && (m = {}, te2());
    }, updateOptions: (b) => {
      "actionHandlers" in b && (d = b.actionHandlers), "onStateChange" in b && (u = b.onStateChange), "onApprovalRequired" in b && (p = b.onApprovalRequired), "allowDestructiveWithoutApproval" in b && b.allowDestructiveWithoutApproval !== void 0 && (f = b.allowDestructiveWithoutApproval), "onValidationError" in b && (h = b.onValidationError);
    }, dispose: () => {
      C = true, D.clear(), y.clear(), S.clear();
    } };
  }
  var Kr = ["tone-ui", "json-patch", "jsonl", "tone-spec"];
  function zr() {
    return { root: "", elements: {} };
  }
  function $r(e) {
    return e ? Re(e) : zr();
  }
  function _r(e, t = 0, n = false, r = false) {
    let i = t, a = n, s = r;
    for (let c = 0; c < e.length; c += 1) {
      let o = e[c];
      if (a) {
        s ? s = false : o === "\\" ? s = true : o === '"' && (a = false);
        continue;
      }
      o === '"' ? a = true : o === "{" || o === "[" ? i += 1 : (o === "}" || o === "]") && (i -= 1);
    }
    return { depth: i, inString: a, escaped: s };
  }
  var Xo = /^\{\s*"op"\s*:/;
  var Fn = /^`{3,}\s*([^\s`]*)\s*$/;
  var Ln = /^`{3,}\s*$/;
  var Hr = 0;
  function Br() {
    return Hr += 1, `tone-stream-${Hr}`;
  }
  function Dn(e) {
    let t = e?.format ?? "auto", n = new Set((e?.fenceTags ?? Kr).map((O) => O.toLowerCase())), r = e?.eventBus, i = e?.now ?? (() => Date.now()), a = e?.initialSpec, s = /* @__PURE__ */ new Set(), c = e?.streamId ?? Br(), o = null, l = null, d = 0, u = 0, p = 0, f = $r(a), h = !!(a && (a.root || Object.keys(a.elements).length > 0)), m = [], y = [], g = [], v = false, S = false, w = t === "auto" ? "undecided" : t, F = "", P = false, x = false, C, D = -1, R = 0, j2 = 0, N2 = "", X2 = 0, te2 = 0, he2 = false, Ce2 = false, de2 = [], Me2 = null, _t = () => {
      Me2 = null;
    }, ke2 = (O) => {
      let _ = g[g.length - 1];
      if (_ && _.kind === "markdown") g[g.length - 1] = { ..._, text: `${_.text}
${O}` };
      else {
        j2 += 1;
        let K = { kind: "markdown", id: `md-${j2}`, text: O };
        g.push(K);
      }
    }, je2 = (O) => {
      if (D >= 0 && g[D]?.kind === "spec") return D;
      j2 += 1;
      let K = !g.some((T) => T.kind === "spec") ? f : zr(), b = { kind: "spec", id: `spec-${j2}`, ...O ? { fenceTag: O } : {}, spec: K, patches: [], isComplete: false };
      return g.push(b), D = g.length - 1, R = 0, D;
    }, ie2 = (O, _, K) => {
      let b = je2(C), T = g[b];
      g[b] = { ...T, spec: O, patches: _.length > 0 ? [...T.patches, ..._] : T.patches, isComplete: K ?? T.isComplete };
    }, Le2 = (O, _, K) => {
      let b = je2(C), I = g[b].spec, k = [];
      if (It(O)) {
        try {
          I = qe(I, O), k.push(O), m.push(O), f = I, h = true, R += 1, ie2(I, k);
        } catch (V) {
          y.push({ code: "PATCH_APPLY_ERROR", message: V instanceof Error ? V.message : "Failed to apply JSON Patch.", line: _, raw: K });
        }
        return;
      }
      if (An(O)) {
        try {
          I = Re(O), f = I, h = true, ie2(I, []);
        } catch (V) {
          y.push({ code: "INVALID_SPEC", message: V instanceof Error ? V.message : "Failed to sanitize ToneSpec document.", line: _, raw: K });
        }
        return;
      }
      if (Array.isArray(O)) {
        let V = false;
        for (let B of O) {
          if (!It(B)) {
            y.push({ code: "INVALID_PATCH", message: "Array entry is not a valid RFC 6902 JSON Patch operation.", line: _, raw: K });
            continue;
          }
          try {
            I = qe(I, B), k.push(B), m.push(B), V = true;
          } catch (G2) {
            y.push({ code: "PATCH_APPLY_ERROR", message: G2 instanceof Error ? G2.message : "Failed to apply JSON Patch from array.", line: _, raw: K });
          }
        }
        V && (f = I, h = true, R += k.length, ie2(I, k));
        return;
      }
      y.push({ code: "INVALID_PATCH", message: "JSON object is neither a valid RFC 6902 patch nor a ToneSpec document.", line: _, raw: K });
    }, tt = () => {
      if (!N2) return;
      let O = N2, _ = X2;
      N2 = "", X2 = 0, te2 = 0, he2 = false, Ce2 = false;
      try {
        let K = JSON.parse(O);
        Le2(K, _, O);
      } catch (K) {
        y.push({ code: "INVALID_JSON", message: K instanceof Error ? K.message : "Malformed JSON payload.", line: _, raw: O });
      }
    }, De = (O, _) => {
      let K = O.trim();
      if (N2.length > 0) {
        N2 = `${N2}
${O}`;
        let T = _r(O, te2, he2, Ce2);
        te2 = T.depth, he2 = T.inString, Ce2 = T.escaped, te2 <= 0 && !he2 && tt();
        return;
      }
      if (K.length === 0 || K.startsWith("//")) return;
      if (t === "jsonl" || C === "json-patch" || C === "jsonl" || R > 0 || Xo.test(K)) {
        try {
          let T = JSON.parse(K);
          Le2(T, _, K);
        } catch (T) {
          y.push({ code: "INVALID_JSON", message: T instanceof Error ? T.message : "Malformed JSONL line.", line: _, raw: K });
        }
        return;
      }
      try {
        let T = JSON.parse(K);
        Le2(T, _, K);
        return;
      } catch {
        if (K.startsWith("{") || K.startsWith("[")) {
          let T = _r(K);
          if (T.depth > 0 || T.inString) {
            N2 = O, X2 = _, te2 = T.depth, he2 = T.inString, Ce2 = T.escaped;
            return;
          }
        }
        y.push({ code: "INVALID_JSON", message: "Malformed JSON line.", line: _, raw: K });
      }
    }, Ht = (O) => {
      p += 1;
      let _ = O.trim();
      if (t === "jsonl" || t === "json") {
        if (Fn.test(_) || Ln.test(_)) return;
        De(O, p);
        return;
      }
      if (P) {
        if (Ln.test(_)) {
          if (tt(), D >= 0 && g[D]?.kind === "spec") {
            let b = g[D];
            g[D] = { ...b, isComplete: true };
          }
          P = false, C = void 0, D = -1, R = 0;
          return;
        }
        De(O, p);
        return;
      }
      if (x) {
        ke2(O), Ln.test(_) && (x = false);
        return;
      }
      if (w === "undecided") {
        if (_.length === 0) {
          de2.push(O);
          return;
        }
        let b = Fn.exec(_);
        if (b) {
          let T = (b[1] ?? "").toLowerCase();
          if (n.has(T)) {
            w = "mixed", de2 = [], P = true, C = T, je2(T);
            return;
          }
          w = "mixed";
          for (let I of de2) ke2(I);
          de2 = [], x = true, ke2(O);
          return;
        }
        if (_.startsWith("{") || _.startsWith("[")) {
          w = "jsonl", de2 = [], De(O, p);
          return;
        }
        w = "mixed";
        for (let T of de2) ke2(T);
        de2 = [], ke2(O);
        return;
      }
      if (w === "jsonl" || w === "json") {
        De(O, p);
        return;
      }
      let K = Fn.exec(_);
      if (K) {
        let b = (K[1] ?? "").toLowerCase();
        if (n.has(b)) {
          P = true, C = b, je2(b);
          return;
        }
        x = true, ke2(O);
        return;
      }
      ke2(O);
    }, Bt = () => {
      if (Me2) return Me2;
      let O = g;
      if (!S && w === "mixed" && !P && F.length > 0 && !F.trimStart().startsWith("`")) {
        let K = F.endsWith("\r") ? F.slice(0, -1) : F;
        if (K.length > 0) {
          let b = g[g.length - 1];
          b && b.kind === "markdown" ? O = [...g.slice(0, -1), { ...b, text: `${b.text}
${K}` }] : O = [...g, { kind: "markdown", id: `md-${j2 + 1}`, text: K }];
        }
      }
      let _ = O.filter((K) => K.kind === "markdown").map((K) => K.text).join(`

`);
      return Me2 = { spec: f, patches: [...m], segments: [...O], markdown: _, diagnostics: [...y], isStreaming: v, isSettled: S, hasSpec: h, chunkCount: u, lineCount: p }, Me2;
    }, ut2 = () => {
      _t();
      let O = Bt();
      for (let _ of Array.from(s)) _(O);
      return O;
    };
    return { push: (O) => {
      S && (S = false);
      let _ = i();
      v || (v = true, o = _, r?.emit("stream:start", { timestamp: _, streamId: c, format: t })), O.length > 0 && (u += 1, d += O.length, l === null && o !== null && (l = Math.max(0, _ - o), r?.emit("stream:ttft", { timestamp: _, streamId: c, ttftMs: l, firstChunkBytes: O.length })));
      let K = m.length, b = y.length, T = F + O, I = T.endsWith("\r"), B = (I ? T.slice(0, -1) : T).replace(/\r\n/g, `
`).replace(/\r/g, `
`).split(`
`), G2 = B.pop() ?? "";
      F = I ? `${G2}\r` : G2;
      for (let M of B) Ht(M);
      return O.length > 0 && r?.emit("stream:chunk", { timestamp: _, streamId: c, chunkIndex: u, bytes: O.length, patchCount: m.length - K, diagnosticCount: y.length - b }), ut2();
    }, end: () => {
      let O = i();
      if (o === null && (o = O, r?.emit("stream:start", { timestamp: O, streamId: c, format: t })), F.length > 0) {
        let T = F.replace(/\r\n/g, `
`).replace(/\r/g, "");
        F = "", T.length > 0 && Ht(T);
      }
      if (tt(), P && (y.push({ code: "UNCLOSED_FENCE", message: `Spec fence "\`\`\`${C ?? "tone-ui"}" was not closed before end of stream.`, line: p }), P = false, C = void 0), D >= 0 && g[D]?.kind === "spec") {
        let T = g[D];
        g[D] = { ...T, isComplete: true }, D = -1;
      }
      v = false, S = true;
      let _ = ut2(), K = o !== null ? Math.max(0, O - o) : 0, b = wr(f);
      return r?.emit("stream:settled", { timestamp: O, streamId: c, durationMs: K, ttftMs: l, totalBytes: d, chunkCount: u, patchCount: m.length, errorCount: y.length, diagnostics: [...y], componentUsage: b, elementCount: Object.keys(f.elements ?? {}).length }), _;
    }, reset: (O) => {
      c = e?.streamId ?? Br(), o = null, l = null, d = 0, u = 0, p = 0;
      let _ = O ?? a;
      return f = $r(_), h = !!(_ && (_.root || Object.keys(_.elements).length > 0)), m = [], y = [], g = [], v = false, S = false, w = t === "auto" ? "undecided" : t, F = "", P = false, x = false, C = void 0, D = -1, R = 0, j2 = 0, N2 = "", X2 = 0, te2 = 0, he2 = false, Ce2 = false, de2 = [], ut2();
    }, getSnapshot: Bt, subscribe: (O) => (s.add(O), () => {
      s.delete(O);
    }) };
  }
  var Qo = ["Card", "Stack", "Text", "Label", "Separator", "Collapsible", "Alert", "Callout", "Banner", "Badge", "Progress", "Meter", "Skeleton", "Kbd", "Avatar", "StatusView", "Form", "Button", "Input", "Textarea", "Switch", "Checkbox", "Slider", "Select", "SegmentedControl", "Tabs", "Accordion", "Breadcrumb", "KpiCard", "DataTable", "VirtualDataGrid", "CodeBlock", "Markdown", "Timeline", "ChartCard", "BarChart", "LineAreaChart", "DonutChart", "Sparkline", "BreakdownBar", "ComboChart", "HeatmapGrid", "MatrixHeatmap", "FunnelChart", "RadialGauge", "Dialog", "Sheet", "Drawer", "ConfirmDialog", "ReasoningPanel", "SourcesBar", "DiffViewer", "ToolTrace", "ToolCallCard", "AgentPlanCard", "TokenMeter", "ApprovalCard", "ContextTray"];
  var ea = { setState: { description: "Updates a state path in shared GenUI state.", risk: "write" }, toggleState: { description: "Toggles a boolean state path.", risk: "write" }, resetState: { description: "Resets state to initial snapshot.", risk: "write" }, submitForm: { description: "Submits validated form state to host handler.", risk: "write" }, notify: { description: "Emits a host notification.", risk: "read" }, trackChange: { description: "Reports reactive state changes.", risk: "read" }, navigate: { description: "Requests non-destructive navigation.", risk: "read" }, deleteResource: { description: "Permanently deletes a remote resource.", risk: "destructive" } };
  function ta(e) {
    let t = /* @__PURE__ */ new Set([...Qo, ...e?.extraComponents ?? []]), n = { ...ea };
    if (e?.extraActions) for (let [r, i] of Object.entries(e.extraActions)) Te(r) || (n[r] = { description: i.description, risk: i.risk ?? "write" });
    return { name: "Tone Vanilla GenUI Catalog", version: "1.2.0", actions: n, hasComponent: (r) => t.has(r), hasAction: (r) => Object.hasOwn(n, r), getActionRisk: (r) => n[r]?.risk, validateProps: (r, i) => {
      if (!t.has(r)) return { ok: false, code: "UNKNOWN_COMPONENT", message: `Component "${r}" is not allowed by catalog.`, issues: [] };
      if (!U(i)) return { ok: false, code: "INVALID_PROPS", message: `Props for "${r}" must be a plain object.`, issues: [] };
      let a = Fe(i);
      return a ? { ok: false, code: "FORBIDDEN_PROP", message: a, issues: [a] } : { ok: true, data: i };
    }, validateActionParams: (r, i) => {
      if (!Object.hasOwn(n, r)) return { ok: false, code: "UNKNOWN_ACTION", message: `Action "${r}" is not declared in catalog.`, issues: [] };
      if (!U(i)) return { ok: false, code: "INVALID_ACTION_PARAMS", message: `Action params for "${r}" must be a plain object.`, issues: [] };
      let a = Fe(i);
      return a ? { ok: false, code: "FORBIDDEN_PROP", message: a, issues: [a] } : { ok: true, data: i };
    }, validateSpec: (r) => ({ ok: true, data: r }) };
  }
  var na = "http://www.w3.org/2000/svg";
  function A(e, t = "") {
    return typeof e == "string" ? e : typeof e == "number" || typeof e == "boolean" ? String(e) : t;
  }
  function we(e, t) {
    return typeof e == "number" && Number.isFinite(e) ? e : t;
  }
  function ae(e, t = false) {
    return typeof e == "boolean" ? e : t;
  }
  function be(e) {
    return Array.isArray(e) ? e : [];
  }
  function Qe(e) {
    if (e.validationError) return e.validationError;
    if (typeof e.props.error == "string" && e.props.error.length > 0) return e.props.error;
  }
  function et(e) {
    return !!e.validationError || e.props.error === true || typeof e.props.error == "string";
  }
  function ee(e, t, n) {
    n == null || n === "" ? e.removeAttribute(t) : e.setAttribute(t, n);
  }
  function dt(e, t, n) {
    let r = e.createElementNS(na, t);
    for (let [i, a] of Object.entries(n)) r.setAttribute(i, String(a));
    return r;
  }
  function ra(e) {
    let t = dt(e, "svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.5", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" });
    return t.appendChild(dt(e, "path", { d: "M18 6 6 18" })), t.appendChild(dt(e, "path", { d: "m6 6 12 12" })), t;
  }
  function Se(e, t) {
    let n = new Set(t);
    for (let r of Array.from(e.childNodes)) n.has(r) || e.removeChild(r);
    for (let r = 0; r < t.length; r += 1) {
      let i = t[r], a = e.childNodes[r];
      a !== i && e.insertBefore(i, a ?? null);
    }
  }
  function oa(e, t) {
    let n = e.createElement("div");
    n.className = "tone-alert tone-alert-surface", n.setAttribute("role", "alert"), n.setAttribute("data-tone", "destructive"), n.setAttribute("data-tone-genui-blocked", t.blocked?.code ?? "BLOCKED"), n.setAttribute("data-spec-key", t.elementKey);
    let r = e.createElement("div");
    r.className = "tone-alert-title", r.textContent = `Blocked (${t.blocked?.code ?? "VALIDATION_ERROR"})`, n.appendChild(r);
    let i = e.createElement("div");
    return i.className = "tone-alert-body", i.textContent = t.blocked?.message ?? "Element blocked by Tone GenUI policy.", n.appendChild(i), n;
  }
  var Ur = { xs: "var(--tone-space-1-5, 0.375rem)", sm: "var(--tone-space-2-5, 0.625rem)", md: "var(--tone-space-4, 1rem)", lg: "var(--tone-space-6, 1.5rem)" };
  var aa = { start: "flex-start", center: "center", end: "flex-end", stretch: "stretch" };
  var ia = { start: "flex-start", between: "space-between", end: "flex-end" };
  function sa(e, t, n) {
    let r = [], i = (o) => r.push(o);
    if (t.blocked) {
      let o = oa(e, t);
      return { type: "__blocked__", el: o, nodeRef: t, patch: (l) => {
        let d = o.querySelector(".tone-alert-body");
        d && (d.textContent = l.blocked?.message ?? "Element blocked.");
      }, cleanups: r };
    }
    if (n && Object.hasOwn(n, t.type)) {
      let o = n[t.type], l = e.createElement("div");
      l.setAttribute("data-spec-key", t.elementKey), l.setAttribute("data-tone-custom", t.type);
      let d = { type: t.type, el: l, nodeRef: t, patch: (u, p) => {
        d.nodeRef = u;
        let f = o({ doc: e, node: u, renderChild: p, onCleanup: i });
        Se(l, [f]);
      }, cleanups: r };
      return d;
    }
    let a = t.type;
    if (a === "Input") {
      let o = e.createElement("div");
      o.className = "tone-field", o.setAttribute("data-slot", "field"), o.setAttribute("data-spec-key", t.elementKey);
      let l = e.createElement("label");
      l.className = "tone-label";
      let d = `tone-genui-input-${t.instanceKey.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
      l.htmlFor = d;
      let u = e.createElement("input");
      u.id = d, u.className = "tone-input", u.setAttribute("data-slot", "input");
      let p = e.createElement("p");
      p.className = "tone-field-error", p.setAttribute("role", "alert");
      let f = { type: a, el: o, nodeRef: t, patch: (y) => {
        f.nodeRef = y;
        let g = y.props, v = A(g.label);
        v ? (l.textContent = v, l.parentNode || o.insertBefore(l, u)) : l.parentNode && l.remove();
        let S = A(g.type, "text");
        u.type !== S && (u.type = S), u.placeholder = A(g.placeholder), u.disabled = ae(g.disabled), typeof g.name == "string" && (u.name = g.name), ee(u, "aria-label", typeof g.ariaLabel == "string" ? g.ariaLabel : void 0), ee(u, "data-size", A(g.size, "md"));
        let w = g.value === void 0 || g.value === null ? "" : A(g.value);
        u.value !== w && (u.value = w);
        let F = Qe(y), P = et(y);
        ee(o, "data-invalid", P ? "true" : void 0), ee(u, "data-invalid", P ? "true" : void 0), ee(u, "aria-invalid", P ? "true" : void 0), F ? (p.textContent = F, p.parentNode || o.appendChild(p)) : p.parentNode && p.remove();
      }, cleanups: r }, h = () => {
        let y = u.value;
        f.nodeRef.bindings.value?.(y), f.nodeRef.emit("change", { value: y });
      }, m = (y) => {
        y.key === "Enter" && !y.isComposing && y.keyCode !== 229 && f.nodeRef.emit("submit", { value: u.value });
      };
      return u.addEventListener("input", h), u.addEventListener("keydown", m), i(() => {
        u.removeEventListener("input", h), u.removeEventListener("keydown", m);
      }), o.appendChild(u), f;
    }
    if (a === "Textarea") {
      let o = e.createElement("div");
      o.className = "tone-field", o.setAttribute("data-slot", "field"), o.setAttribute("data-spec-key", t.elementKey);
      let l = e.createElement("label");
      l.className = "tone-label";
      let d = `tone-genui-ta-${t.instanceKey.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
      l.htmlFor = d;
      let u = e.createElement("textarea");
      u.id = d, u.className = "tone-textarea", u.setAttribute("data-slot", "textarea");
      let p = e.createElement("p");
      p.className = "tone-field-error", p.setAttribute("role", "alert");
      let f = { type: a, el: o, nodeRef: t, patch: (m) => {
        f.nodeRef = m;
        let y = m.props, g = A(y.label);
        g ? (l.textContent = g, l.parentNode || o.insertBefore(l, u)) : l.parentNode && l.remove(), u.placeholder = A(y.placeholder), u.rows = we(y.rows, 3), u.disabled = ae(y.disabled), typeof y.maxLength == "number" && (u.maxLength = y.maxLength);
        let v = y.value === void 0 || y.value === null ? "" : A(y.value);
        u.value !== v && (u.value = v);
        let S = Qe(m), w = et(m);
        ee(o, "data-invalid", w ? "true" : void 0), ee(u, "data-invalid", w ? "true" : void 0), ee(u, "aria-invalid", w ? "true" : void 0), S ? (p.textContent = S, p.parentNode || o.appendChild(p)) : p.parentNode && p.remove();
      }, cleanups: r }, h = () => {
        f.nodeRef.bindings.value?.(u.value), f.nodeRef.emit("change", { value: u.value });
      };
      return u.addEventListener("input", h), i(() => u.removeEventListener("input", h)), o.appendChild(u), f;
    }
    if (a === "Select") {
      let o = e.createElement("div");
      o.className = "tone-field", o.setAttribute("data-slot", "field"), o.setAttribute("data-spec-key", t.elementKey);
      let l = e.createElement("label");
      l.className = "tone-label";
      let d = `tone-genui-sel-${t.instanceKey.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
      l.htmlFor = d;
      let u = e.createElement("select");
      u.id = d, u.className = "tone-select-trigger tone-input", u.setAttribute("data-slot", "select");
      let p = e.createElement("p");
      p.className = "tone-field-error", p.setAttribute("role", "alert");
      let f = "", h = { type: a, el: o, nodeRef: t, patch: (y) => {
        h.nodeRef = y;
        let g = y.props, v = A(g.label);
        v ? (l.textContent = v, l.parentNode || o.insertBefore(l, u)) : l.parentNode && l.remove(), u.disabled = ae(g.disabled), ee(u, "aria-label", typeof g.ariaLabel == "string" ? g.ariaLabel : void 0);
        let S = be(g.options), w = A(g.placeholder), F = JSON.stringify({ placeholder: w, opts: S });
        if (F !== f) {
          if (f = F, u.textContent = "", w) {
            let D = e.createElement("option");
            D.value = "", D.textContent = w, D.disabled = true, u.appendChild(D);
          }
          for (let D of S) {
            let R = e.createElement("option");
            R.value = A(D.value), R.textContent = A(D.label, A(D.value)), R.disabled = !!D.disabled, u.appendChild(R);
          }
        }
        let P = A(g.value);
        u.value !== P && (u.value = P);
        let x = Qe(y), C = et(y);
        ee(o, "data-invalid", C ? "true" : void 0), ee(u, "aria-invalid", C ? "true" : void 0), x ? (p.textContent = x, p.parentNode || o.appendChild(p)) : p.parentNode && p.remove();
      }, cleanups: r }, m = () => {
        h.nodeRef.bindings.value?.(u.value), h.nodeRef.emit("change", { value: u.value });
      };
      return u.addEventListener("change", m), i(() => u.removeEventListener("change", m)), o.appendChild(u), h;
    }
    if (a === "Switch") {
      let o = e.createElement("div");
      o.className = "tone-field", o.setAttribute("data-slot", "switch-field"), o.setAttribute("data-spec-key", t.elementKey);
      let l = e.createElement("div");
      l.style.display = "inline-flex", l.style.alignItems = "center", l.style.gap = "var(--tone-space-2, 0.5rem)";
      let d = e.createElement("button");
      d.type = "button", d.className = "tone-switch", d.setAttribute("role", "switch"), d.setAttribute("data-tone-switch", "");
      let u = e.createElement("span");
      u.className = "tone-switch-thumb", d.appendChild(u);
      let p = e.createElement("span");
      p.className = "tone-label";
      let f = e.createElement("p");
      f.className = "tone-field-error", f.setAttribute("role", "alert"), l.appendChild(d), l.appendChild(p), o.appendChild(l);
      let h = ae(t.props.checked), m = () => {
        d.setAttribute("aria-checked", h ? "true" : "false"), d.setAttribute("data-state", h ? "checked" : "unchecked");
      }, y = { type: a, el: o, nodeRef: t, patch: (v) => {
        y.nodeRef = v;
        let S = v.props;
        typeof S.checked == "boolean" && (h = S.checked), d.disabled = ae(S.disabled), ee(d, "data-tone", A(S.tone, "accent")), ee(d, "aria-label", typeof S.ariaLabel == "string" ? S.ariaLabel : A(S.label) || void 0), m(), p.textContent = A(S.label), p.hidden = !S.label;
        let w = Qe(v);
        ee(o, "data-invalid", et(v) ? "true" : void 0), w ? (f.textContent = w, f.parentNode || o.appendChild(f)) : f.parentNode && f.remove();
      }, cleanups: r }, g = () => {
        if (d.disabled) return;
        let v = !h;
        h = v, m(), ge(v ? "toggle-on" : "toggle-off"), y.nodeRef.bindings.checked?.(v), y.nodeRef.emit("change", { checked: v });
      };
      return d.addEventListener("click", g), i(() => d.removeEventListener("click", g)), y;
    }
    if (a === "Checkbox") {
      let o = e.createElement("div");
      o.className = "tone-field", o.setAttribute("data-slot", "checkbox-field"), o.setAttribute("data-spec-key", t.elementKey);
      let l = e.createElement("div");
      l.className = "tone-checkbox";
      let d = e.createElement("button");
      d.type = "button", d.className = "tone-checkbox-box", d.setAttribute("role", "checkbox"), d.setAttribute("data-tone-checkbox", "");
      let u = e.createElement("span");
      u.className = "tone-label";
      let p = e.createElement("p");
      p.className = "tone-field-error", p.setAttribute("role", "alert"), l.appendChild(d), l.appendChild(u), o.appendChild(l);
      let f = t.props.checked === "indeterminate" ? "indeterminate" : ae(t.props.checked), h = () => {
        let g = f === "indeterminate" ? "mixed" : f ? "true" : "false", v = f === "indeterminate" ? "indeterminate" : f ? "checked" : "unchecked";
        d.setAttribute("aria-checked", g), d.setAttribute("data-state", v);
      }, m = { type: a, el: o, nodeRef: t, patch: (g) => {
        m.nodeRef = g;
        let v = g.props;
        (v.checked === "indeterminate" || typeof v.checked == "boolean") && (f = v.checked), d.disabled = ae(v.disabled), ee(d, "aria-label", typeof v.ariaLabel == "string" ? v.ariaLabel : A(v.label) || void 0), h(), u.textContent = A(v.label), u.hidden = !v.label;
        let S = Qe(g);
        ee(o, "data-invalid", et(g) ? "true" : void 0), S ? (p.textContent = S, p.parentNode || o.appendChild(p)) : p.parentNode && p.remove();
      }, cleanups: r }, y = () => {
        if (d.disabled) return;
        let g = f !== true;
        f = g, h(), ge(g ? "toggle-on" : "toggle-off"), m.nodeRef.bindings.checked?.(g), m.nodeRef.emit("change", { checked: g });
      };
      return d.addEventListener("click", y), i(() => d.removeEventListener("click", y)), m;
    }
    if (a === "Slider") {
      let o = e.createElement("div");
      o.className = "tone-field", o.setAttribute("data-slot", "slider-field"), o.setAttribute("data-spec-key", t.elementKey);
      let l = e.createElement("div");
      l.style.display = "flex", l.style.justifyContent = "space-between", l.style.alignItems = "center";
      let d = e.createElement("span");
      d.className = "tone-label";
      let u = e.createElement("span");
      u.style.fontVariantNumeric = "tabular-nums", u.style.color = "var(--tone-ink-secondary)", l.appendChild(d), l.appendChild(u);
      let p = e.createElement("div");
      p.className = "tone-slider";
      let f = e.createElement("input");
      f.type = "range", f.className = "tone-slider-input", p.appendChild(f);
      let h = e.createElement("p");
      h.className = "tone-field-error", h.setAttribute("role", "alert"), o.appendChild(l), o.appendChild(p);
      let m = { type: a, el: o, nodeRef: t, patch: (g) => {
        m.nodeRef = g;
        let v = g.props, S = we(v.min, 0), w = we(v.max, 100), F = we(v.step, 1), P = Array.isArray(v.value) ? we(v.value[0], S) : we(v.value, S);
        d.textContent = A(v.label), u.textContent = v.showValue ? String(P) : "", l.hidden = !v.label && !v.showValue, f.min = String(S), f.max = String(w), f.step = String(F), f.disabled = ae(v.disabled), ee(f, "aria-label", A(v.ariaLabel, A(v.label, "Slider"))), f.setAttribute("aria-valuenow", String(P)), Number(f.value) !== P && (f.value = String(P));
        let x = Qe(g);
        ee(o, "data-invalid", et(g) ? "true" : void 0), x ? (h.textContent = x, h.parentNode || o.appendChild(h)) : h.parentNode && h.remove();
      }, cleanups: r }, y = () => {
        let g = Number(f.value);
        f.setAttribute("aria-valuenow", String(g)), m.nodeRef.bindings.value?.(g), m.nodeRef.emit("change", { value: g });
      };
      return f.addEventListener("input", y), i(() => f.removeEventListener("input", y)), m;
    }
    if (a === "Form") {
      let o = e.createElement("form");
      o.className = "tone-form", o.setAttribute("data-slot", "form"), o.setAttribute("data-spec-key", t.elementKey), o.noValidate = true;
      let l = { type: a, el: o, nodeRef: t, patch: (u, p) => {
        l.nodeRef = u, ee(o, "data-form-id", A(u.props.id ?? u.props.formId) || void 0), Se(o, u.children.map((f) => p(f)));
      }, cleanups: r }, d = (u) => {
        u.preventDefault();
        let p = A(l.nodeRef.props.id ?? l.nodeRef.props.formId, l.nodeRef.elementKey);
        l.nodeRef.emit("submit", { formId: p });
      };
      return o.addEventListener("submit", d), i(() => o.removeEventListener("submit", d)), l;
    }
    if (a === "Button") {
      let o = e.createElement("button");
      o.className = "tone-btn tone-pressable", o.setAttribute("data-slot", "button"), o.setAttribute("data-spec-key", t.elementKey);
      let l = { type: a, el: o, nodeRef: t, patch: (u) => {
        l.nodeRef = u;
        let p = u.props, f = p.type === "submit" || p.type === "reset" ? p.type : "button";
        o.type = f, o.setAttribute("data-variant", A(p.variant, "primary")), o.setAttribute("data-size", A(p.size, "md"));
        let h = ae(p.loading);
        o.disabled = ae(p.disabled) || h, ee(o, "data-loading", h ? "true" : void 0), ee(o, "aria-busy", h ? "true" : void 0), o.textContent = A(p.label, "Button");
      }, cleanups: r }, d = () => {
        o.disabled || (ge("tick"), l.nodeRef.emit("press"));
      };
      return o.addEventListener("click", d), i(() => o.removeEventListener("click", d)), l;
    }
    if (a === "Card") {
      let o = e.createElement("div");
      o.setAttribute("data-slot", "card"), o.setAttribute("data-spec-key", t.elementKey);
      let l = e.createElement("div");
      l.className = "tone-card-header";
      let d = e.createElement("div");
      d.className = "tone-card-title";
      let u = e.createElement("div");
      u.className = "tone-card-description";
      let p = e.createElement("div");
      p.className = "tone-card-body", o.appendChild(p);
      let f = { type: a, el: o, nodeRef: t, patch: (h, m) => {
        f.nodeRef = h;
        let y = h.props, g = A(y.variant, "default");
        o.className = g === "subtle" ? "tone-card tone-card-subtle" : "tone-card", o.setAttribute("data-variant", g), o.setAttribute("data-radius", A(y.radius, "lg")), ee(o, "data-interactive", ae(y.interactive) ? "true" : void 0);
        let v = A(y.title), S = A(y.description);
        v || S ? (l.textContent = "", v && (d.textContent = v, l.appendChild(d)), S && (u.textContent = S, l.appendChild(u)), l.parentNode || o.insertBefore(l, p)) : l.parentNode && l.remove(), Se(p, h.children.map((w) => m(w)));
      }, cleanups: r };
      return f;
    }
    if (a === "Stack") {
      let o = e.createElement("div");
      o.className = "tone-stack", o.setAttribute("data-slot", "tone-stack"), o.setAttribute("data-spec-key", t.elementKey);
      let l = { type: a, el: o, nodeRef: t, patch: (d, u) => {
        l.nodeRef = d;
        let p = d.props, f = p.direction === "horizontal" ? "horizontal" : "vertical", h = A(p.gap, "md"), m = A(p.align, f === "horizontal" ? "center" : "stretch"), y = A(p.justify, "start");
        o.setAttribute("data-direction", f), o.setAttribute("data-gap", h), o.style.display = "flex", o.style.flexDirection = f === "horizontal" ? "row" : "column", o.style.gap = Ur[h] ?? Ur.md, o.style.alignItems = aa[m] ?? "stretch", o.style.justifyContent = ia[y] ?? "flex-start", o.style.flexWrap = ae(p.wrap) ? "wrap" : "nowrap", o.style.minWidth = "0", Se(o, d.children.map((g) => u(g)));
      }, cleanups: r };
      return l;
    }
    if (a === "Text") {
      let o = t.props.as, l = o === "span" || o === "h2" || o === "h3" || o === "p" ? o : "p", d = e.createElement(l);
      d.className = "tone-text", d.setAttribute("data-slot", "tone-text"), d.setAttribute("data-spec-key", t.elementKey);
      let u = { type: a, el: d, nodeRef: t, patch: (p) => {
        u.nodeRef = p;
        let f = p.props, h = A(f.variant, "body");
        d.setAttribute("data-variant", h), d.textContent = A(f.content), d.style.fontFamily = h === "mono" ? "var(--tone-font-mono)" : "var(--tone-font-sans)", d.style.color = h === "muted" ? "var(--tone-ink-muted)" : h === "caption" || h === "mono" ? "var(--tone-ink-secondary)" : "var(--tone-ink)";
      }, cleanups: r };
      return u;
    }
    if (a === "Label") {
      let o = e.createElement("label");
      o.className = "tone-label", o.setAttribute("data-slot", "label"), o.setAttribute("data-spec-key", t.elementKey);
      let l = { type: a, el: o, nodeRef: t, patch: (d) => {
        l.nodeRef = d;
        let u = d.props;
        if (ee(o, "for", typeof u.htmlFor == "string" ? u.htmlFor : void 0), ee(o, "data-disabled", ae(u.disabled) ? "true" : void 0), o.textContent = A(u.text), ae(u.required)) {
          let p = e.createElement("span");
          p.style.color = "var(--tone-danger)", p.textContent = " *", o.appendChild(p);
        }
      }, cleanups: r };
      return l;
    }
    if (a === "Separator") {
      let o = e.createElement("div");
      o.className = "tone-separator", o.setAttribute("data-slot", "separator"), o.setAttribute("data-spec-key", t.elementKey);
      let l = { type: a, el: o, nodeRef: t, patch: (d) => {
        l.nodeRef = d;
        let u = d.props, p = u.orientation === "vertical" ? "vertical" : "horizontal";
        o.setAttribute("data-orientation", p), o.setAttribute("role", ae(u.decorative) ? "none" : "separator"), o.setAttribute("aria-orientation", p), typeof u.label == "string" && u.label.length > 0 ? o.textContent = u.label : o.textContent = "";
      }, cleanups: r };
      return l;
    }
    if (a === "Collapsible") {
      let o = e.createElement("div");
      o.setAttribute("data-slot", "collapsible"), o.setAttribute("data-spec-key", t.elementKey);
      let l = e.createElement("button");
      l.type = "button", l.className = "tone-accordion-trigger";
      let d = e.createElement("div");
      d.className = "tone-collapse";
      let u = e.createElement("div");
      u.className = "tone-collapse-inner", d.appendChild(u), o.appendChild(l), o.appendChild(d);
      let p = ae(t.props.open ?? t.props.defaultOpen), f = () => {
        let y = p ? "open" : "closed";
        o.setAttribute("data-state", y), l.setAttribute("aria-expanded", p ? "true" : "false"), l.setAttribute("data-state", y), d.setAttribute("data-state", y), d.setAttribute("data-open", p ? "true" : "false"), d.hidden = !p;
      }, h = { type: a, el: o, nodeRef: t, patch: (y, g) => {
        h.nodeRef = y;
        let v = y.props;
        typeof v.open == "boolean" && (p = v.open), l.textContent = A(v.trigger, "Details"), f(), Se(u, y.children.map((S) => g(S)));
      }, cleanups: r }, m = () => {
        p = !p, f(), h.nodeRef.bindings.open?.(p), h.nodeRef.emit("change", { open: p });
      };
      return l.addEventListener("click", m), i(() => l.removeEventListener("click", m)), h;
    }
    if (a === "Tabs") {
      let o = e.createElement("div");
      o.className = "tone-tabs", o.setAttribute("data-tone-tabs", ""), o.setAttribute("data-slot", "tabs"), o.setAttribute("data-spec-key", t.elementKey);
      let l = e.createElement("div");
      l.className = "tone-tabs-list", l.setAttribute("role", "tablist"), o.appendChild(l);
      let d = e.createElement("div");
      d.className = "tone-tabs-panels", o.appendChild(d);
      let u = A(t.props.value ?? t.props.defaultValue ?? be(t.props.items)[0]?.value), p = /* @__PURE__ */ new Map(), f = (m) => {
        u = m, h.nodeRef.bindings.value?.(m), h.nodeRef.emit("change", { value: m }), ge("tick");
        for (let y of Array.from(l.querySelectorAll('[role="tab"]'))) {
          let g = y.getAttribute("data-value") === u;
          y.setAttribute("aria-selected", g ? "true" : "false"), y.setAttribute("data-state", g ? "active" : "inactive"), y.tabIndex = g ? 0 : -1;
        }
        for (let [y, g] of p.entries()) {
          let v = y === u;
          g.setAttribute("data-state", v ? "active" : "inactive"), g.hidden = !v;
        }
      }, h = { type: a, el: o, nodeRef: t, patch: (m, y) => {
        h.nodeRef = m;
        let g = m.props, v = be(g.items);
        typeof g.value == "string" && g.value.length > 0 ? u = g.value : !u && v[0] && (u = v[0].value), l.textContent = "";
        let S = v.filter((x) => !x.disabled).map((x) => x.value);
        for (let x of v) {
          let C = e.createElement("button");
          C.type = "button", C.role = "tab", C.className = "tone-tabs-trigger", C.setAttribute("data-value", x.value);
          let D = x.value === u;
          C.setAttribute("aria-selected", D ? "true" : "false"), C.setAttribute("data-state", D ? "active" : "inactive"), C.tabIndex = D ? 0 : -1, C.disabled = !!x.disabled, C.textContent = x.label, C.addEventListener("click", () => {
            x.disabled || f(x.value);
          }), C.addEventListener("keydown", (R) => {
            let j2 = S.indexOf(x.value);
            if (j2 < 0 || S.length === 0) return;
            let N2 = -1;
            R.key === "ArrowRight" ? N2 = (j2 + 1) % S.length : R.key === "ArrowLeft" ? N2 = (j2 - 1 + S.length) % S.length : R.key === "Home" ? N2 = 0 : R.key === "End" && (N2 = S.length - 1), N2 >= 0 && (R.preventDefault(), f(S[N2]));
          }), l.appendChild(C);
        }
        let w = /* @__PURE__ */ new Map(), F = [];
        for (let x of m.children) if (x.slot) {
          let C = w.get(x.slot) ?? [];
          C.push(x), w.set(x.slot, C);
        } else F.push(x);
        let P = [];
        for (let x of v) {
          let C = p.get(x.value);
          C || (C = e.createElement("div"), C.role = "tabpanel", C.className = "tone-tabs-panel", C.setAttribute("data-value", x.value), p.set(x.value, C));
          let D = x.value === u;
          C.setAttribute("data-state", D ? "active" : "inactive"), C.hidden = !D;
          let R = w.get(x.value) ?? [], j2 = [];
          if (typeof x.content == "string" && x.content.length > 0) {
            let N2 = e.createElement("p");
            N2.className = "tone-text", N2.textContent = x.content, j2.push(N2);
          }
          for (let N2 of R) j2.push(y(N2));
          if (D && F.length > 0 && R.length === 0) for (let N2 of F) j2.push(y(N2));
          Se(C, j2), P.push(C);
        }
        Se(d, P);
      }, cleanups: r };
      return h;
    }
    if (a === "SegmentedControl") {
      let o = e.createElement("div");
      o.className = "tone-segmented", o.setAttribute("role", "radiogroup"), o.setAttribute("data-slot", "segmented-control"), o.setAttribute("data-spec-key", t.elementKey);
      let l = A(t.props.value ?? t.props.defaultValue ?? be(t.props.options)[0]?.value), d = { type: a, el: o, nodeRef: t, patch: (u) => {
        d.nodeRef = u;
        let p = u.props;
        ee(o, "aria-label", A(p.ariaLabel, "Segmented control"));
        let f = be(p.options);
        typeof p.value == "string" && (l = p.value), o.textContent = "";
        for (let h of f) {
          let m = e.createElement("button");
          m.type = "button", m.role = "radio", m.className = "tone-segmented-item tone-focus";
          let y = h.value === l;
          m.setAttribute("aria-checked", y ? "true" : "false"), m.setAttribute("data-state", y ? "active" : "inactive"), m.disabled = !!h.disabled, m.textContent = h.label, m.addEventListener("click", () => {
            h.disabled || (l = h.value, ge("tick"), d.nodeRef.bindings.value?.(h.value), d.nodeRef.emit("change", { value: h.value }));
          }), o.appendChild(m);
        }
      }, cleanups: r };
      return d;
    }
    if (a === "Accordion") {
      let o = e.createElement("div");
      o.className = "tone-accordion", o.setAttribute("data-tone-accordion", ""), o.setAttribute("data-slot", "accordion"), o.setAttribute("data-spec-key", t.elementKey);
      let l = new Set(be(t.props.value ?? t.props.defaultValue)), d = { type: a, el: o, nodeRef: t, patch: (u) => {
        d.nodeRef = u;
        let p = u.props, f = p.type === "multiple" || p.multiple === true;
        Array.isArray(p.value) && (l = new Set(p.value.map(String)));
        let h = be(p.items);
        o.textContent = "";
        for (let m of h) {
          let y = A(m.id ?? m.value, m.title), g = l.has(y), v = g ? "open" : "closed", S = e.createElement("div");
          S.className = "tone-accordion-item", S.setAttribute("data-state", v);
          let w = e.createElement("button");
          w.type = "button", w.className = "tone-accordion-trigger", w.setAttribute("aria-expanded", g ? "true" : "false"), w.setAttribute("data-state", v), w.textContent = m.title, w.addEventListener("click", () => {
            l.has(y) ? l.delete(y) : (f || l.clear(), l.add(y));
            let C = Array.from(l);
            ge("tick"), d.nodeRef.bindings.value?.(C), d.nodeRef.emit("change", { value: C }), d.patch(d.nodeRef, () => e.createElement("div"));
          });
          let F = e.createElement("div");
          F.className = "tone-collapse", F.setAttribute("data-state", v), F.setAttribute("data-open", g ? "true" : "false"), F.hidden = !g;
          let P = e.createElement("div");
          P.className = "tone-collapse-inner";
          let x = e.createElement("div");
          x.className = "tone-accordion-panel", x.textContent = A(m.content), P.appendChild(x), F.appendChild(P), S.appendChild(w), S.appendChild(F), o.appendChild(S);
        }
      }, cleanups: r };
      return d;
    }
    if (a === "Breadcrumb") {
      let o = e.createElement("nav");
      o.className = "tone-breadcrumb", o.setAttribute("data-slot", "breadcrumb"), o.setAttribute("data-spec-key", t.elementKey);
      let l = { type: a, el: o, nodeRef: t, patch: (d) => {
        l.nodeRef = d;
        let u = d.props;
        o.setAttribute("aria-label", A(u.ariaLabel, "Breadcrumb"));
        let p = be(u.items);
        o.textContent = "";
        let f = e.createElement("ol");
        f.style.display = "inline-flex", f.style.alignItems = "center", f.style.gap = "var(--tone-space-1-5, 0.375rem)", f.style.listStyle = "none", f.style.padding = "0", f.style.margin = "0", p.forEach((h, m) => {
          let y = e.createElement("li"), g = m === p.length - 1;
          if (!g && h.href && Ze(h.href)) {
            let v = e.createElement("a");
            v.className = "tone-focus", v.href = h.href, v.textContent = h.label, v.addEventListener("click", (S) => {
              S.preventDefault(), l.nodeRef.emit("navigate", { to: h.href, label: h.label });
            }), y.appendChild(v);
          } else {
            let v = e.createElement("span");
            g && v.setAttribute("aria-current", "page"), v.textContent = h.label, y.appendChild(v);
          }
          if (f.appendChild(y), !g) {
            let v = e.createElement("span");
            v.className = "tone-ink-faint", v.setAttribute("aria-hidden", "true"), v.textContent = "/", f.appendChild(v);
          }
        }), o.appendChild(f);
      }, cleanups: r };
      return l;
    }
    if (a === "Alert" || a === "Callout" || a === "Banner") {
      let o = e.createElement("div");
      o.setAttribute("data-slot", a.toLowerCase()), o.setAttribute("data-spec-key", t.elementKey);
      let l = false, d = { type: a, el: o, nodeRef: t, patch: (u, p) => {
        d.nodeRef = u;
        let f = u.props;
        o.hidden = l;
        let h = A(f.tone, "neutral");
        o.setAttribute("data-tone", h), o.className = a === "Alert" ? "tone-alert tone-alert-surface" : a === "Callout" ? "tone-callout tone-alert-surface" : "tone-banner", o.setAttribute("role", a === "Alert" ? "alert" : a === "Callout" ? "note" : "region");
        let m = [];
        if (typeof f.title == "string" && f.title.length > 0) {
          let y = e.createElement("div");
          y.className = a === "Callout" ? "tone-callout-title" : "tone-alert-title", y.textContent = f.title, m.push(y);
        }
        if (typeof f.message == "string" && f.message.length > 0) {
          let y = e.createElement("div");
          y.className = a === "Callout" ? "tone-callout-body" : "tone-alert-body", y.textContent = f.message, m.push(y);
        }
        for (let y of u.children) m.push(p(y));
        if (ae(f.dismissible)) {
          let y = e.createElement("button");
          y.type = "button", y.className = "tone-overlay-close", y.setAttribute("aria-label", "Close"), y.appendChild(ra(e)), y.addEventListener("click", () => {
            l = true, o.hidden = true, d.nodeRef.emit("dismiss");
          }), m.push(y);
        }
        Se(o, m);
      }, cleanups: r };
      return d;
    }
    if (a === "Badge") {
      let o = e.createElement("span");
      o.className = "tone-badge", o.setAttribute("data-slot", "badge"), o.setAttribute("data-spec-key", t.elementKey);
      let l = { type: a, el: o, nodeRef: t, patch: (d) => {
        l.nodeRef = d, o.setAttribute("data-tone", A(d.props.tone, "neutral")), o.textContent = A(d.props.label);
      }, cleanups: r };
      return l;
    }
    if (a === "Progress" || a === "Meter" || a === "TokenMeter") {
      let o = a === "Progress", l = e.createElement("div");
      l.className = "tone-field", l.setAttribute("data-slot", a.toLowerCase()), l.setAttribute("data-spec-key", t.elementKey);
      let d = e.createElement("div");
      d.className = o ? "tone-progress" : "tone-meter", d.setAttribute("role", o ? "progressbar" : "meter");
      let u = e.createElement("div");
      u.className = o ? "tone-progress-bar" : "tone-meter-bar", d.appendChild(u);
      let p = e.createElement("div");
      p.className = "tone-label", l.appendChild(p), l.appendChild(d);
      let f = { type: a, el: l, nodeRef: t, patch: (h) => {
        f.nodeRef = h;
        let m = h.props, y = we(m.min, 0), g = we(m.max ?? m.limit ?? m.budget, 100), v = we(m.value ?? m.used ?? m.tokens, 0), S = g > y ? Math.max(0, Math.min(100, (v - y) / (g - y) * 100)) : 0;
        d.setAttribute("data-tone", A(m.tone, "neutral")), d.setAttribute("aria-valuenow", String(v)), d.setAttribute("aria-valuemin", String(y)), d.setAttribute("aria-valuemax", String(g)), u.style.width = `${S}%`;
        let w = A(m.label);
        p.textContent = a === "TokenMeter" ? `${w || "Tokens"}: ${v} / ${g}` : m.showValue ? `${w ? `${w} ` : ""}${Math.round(S)}%` : w, p.hidden = !p.textContent;
      }, cleanups: r };
      return f;
    }
    if (a === "Skeleton") {
      let o = e.createElement("div");
      return o.className = "tone-skeleton", o.setAttribute("aria-hidden", "true"), o.setAttribute("data-spec-key", t.elementKey), { type: a, el: o, nodeRef: t, patch: (l) => {
        o.setAttribute("data-variant", A(l.props.variant, "default"));
      }, cleanups: r };
    }
    if (a === "Kbd") {
      let o = e.createElement("kbd");
      return o.className = "tone-kbd", o.setAttribute("data-spec-key", t.elementKey), { type: a, el: o, nodeRef: t, patch: (l) => {
        o.textContent = A(l.props.keys);
      }, cleanups: r };
    }
    if (a === "Avatar") {
      let o = e.createElement("span");
      return o.className = "tone-avatar", o.setAttribute("data-slot", "avatar"), o.setAttribute("data-spec-key", t.elementKey), { type: a, el: o, nodeRef: t, patch: (l) => {
        let d = l.props, u = A(d.name, "?"), p = typeof d.src == "string" ? d.src : "";
        if (o.setAttribute("data-size", A(d.size, "md")), o.setAttribute("data-shape", A(d.shape, "circle")), o.textContent = "", p && Ze(p)) {
          let f = e.createElement("img");
          f.src = p, f.alt = u, f.style.width = "100%", f.style.height = "100%", f.style.objectFit = "cover", o.appendChild(f);
        } else {
          let f = u.split(/\s+/).filter(Boolean).slice(0, 2).map((h) => h[0]?.toUpperCase() ?? "").join("");
          o.textContent = f || "?";
        }
      }, cleanups: r };
    }
    if (a === "Dialog" || a === "Sheet" || a === "Drawer" || a === "ConfirmDialog") {
      let o = e.createElement("div");
      o.className = "tone-dialog-backdrop", o.setAttribute("data-slot", a.toLowerCase()), o.setAttribute("data-spec-key", t.elementKey);
      let l = e.createElement("div");
      l.className = a === "Sheet" ? "tone-sheet-content" : a === "Drawer" ? "tone-drawer-content" : "tone-dialog-content", l.setAttribute("role", "dialog"), l.setAttribute("aria-modal", "true"), l.setAttribute("data-tone-glass", "floating");
      let d = e.createElement("h3");
      d.className = "tone-dialog-title";
      let u = e.createElement("p");
      u.className = "tone-text";
      let p = e.createElement("div");
      p.className = "tone-card-body";
      let f = e.createElement("div");
      f.className = "tone-card-footer", l.appendChild(d), l.appendChild(u), l.appendChild(p), l.appendChild(f), o.appendChild(l);
      let h = { type: a, el: o, nodeRef: t, patch: (m, y) => {
        h.nodeRef = m;
        let g = m.props, v = ae(g.open, false), S = v ? "open" : "closed";
        if (o.hidden = !v, o.setAttribute("data-state", S), l.setAttribute("data-state", S), d.textContent = A(g.title), d.hidden = !g.title, u.textContent = A(g.description ?? g.message), u.hidden = !u.textContent, Se(p, m.children.map((w) => y(w))), f.textContent = "", a === "ConfirmDialog") {
          let w = e.createElement("button");
          w.type = "button", w.className = "tone-btn", w.setAttribute("data-variant", "secondary"), w.textContent = A(g.cancelLabel, "Cancel"), w.addEventListener("click", () => {
            h.nodeRef.bindings.open?.(false), h.nodeRef.emit("cancel");
          });
          let F = e.createElement("button");
          F.type = "button", F.className = "tone-btn", F.setAttribute("data-variant", g.tone === "destructive" || g.destructive ? "destructive" : "primary"), F.textContent = A(g.confirmLabel, "Confirm"), F.addEventListener("click", () => {
            h.nodeRef.emit("confirm");
          }), f.appendChild(w), f.appendChild(F), f.hidden = false;
        } else f.hidden = true;
      }, cleanups: r };
      return h;
    }
    let s = e.createElement("div");
    s.setAttribute("data-slot", a.toLowerCase()), s.setAttribute("data-spec-key", t.elementKey);
    let c = { type: a, el: s, nodeRef: t, patch: (o, l) => {
      c.nodeRef = o, la(e, s, o, l);
    }, cleanups: r };
    return c;
  }
  function la(e, t, n, r) {
    let i = n.props;
    switch (t.textContent = "", n.type) {
      case "KpiCard": {
        t.className = "tone-card";
        let a = e.createElement("div");
        a.className = "tone-card-header", a.textContent = A(i.label ?? i.title, "Metric");
        let s = e.createElement("div");
        s.className = "tone-card-body";
        let c = e.createElement("div");
        if (c.style.fontSize = "var(--tone-text-2xl, 1.5rem)", c.style.fontWeight = "600", c.style.fontVariantNumeric = "tabular-nums", c.style.color = "var(--tone-ink)", c.textContent = A(i.value), s.appendChild(c), i.delta !== void 0) {
          let o = e.createElement("span");
          o.className = "tone-badge", o.setAttribute("data-tone", A(i.trendTone ?? i.tone, "neutral")), o.textContent = A(i.delta), s.appendChild(o);
        }
        t.appendChild(a), t.appendChild(s);
        return;
      }
      case "DataTable":
      case "VirtualDataGrid": {
        t.className = "tone-scroll-area tone-scrollbar";
        let a = e.createElement("table");
        a.className = "tone-table", a.style.width = "100%", a.style.borderCollapse = "collapse";
        let c = be(i.columns).map((p, f) => typeof p == "string" ? { key: p, label: p } : { key: A(p.key ?? p.id, String(f)), label: A(p.label ?? p.header ?? p.key, String(f)) }), o = be(i.rows ?? i.data), l = e.createElement("thead"), d = e.createElement("tr");
        for (let p of c) {
          let f = e.createElement("th");
          f.textContent = p.label, f.style.textAlign = "left", f.style.borderBottom = "1px solid var(--tone-border)", f.style.padding = "var(--tone-space-2, 0.5rem)", d.appendChild(f);
        }
        l.appendChild(d), a.appendChild(l);
        let u = e.createElement("tbody");
        for (let p of o) {
          let f = e.createElement("tr");
          for (let h of c) {
            let m = e.createElement("td");
            m.style.padding = "var(--tone-space-2, 0.5rem)", m.style.borderBottom = "1px solid var(--tone-border-subtle, var(--tone-border))";
            let y = !Te(h.key) && U(p) && Object.hasOwn(p, h.key) ? p[h.key] : "";
            m.textContent = A(y), f.appendChild(m);
          }
          u.appendChild(f);
        }
        a.appendChild(u), t.appendChild(a);
        return;
      }
      case "CodeBlock": {
        t.className = "tone-card tone-card-subtle";
        let a = e.createElement("pre");
        a.style.fontFamily = "var(--tone-font-mono)", a.style.margin = "0", a.style.overflowX = "auto";
        let s = e.createElement("code");
        s.textContent = A(i.code ?? i.content), a.appendChild(s), t.appendChild(a);
        return;
      }
      case "Markdown": {
        t.className = "tone-prose";
        let a = A(i.content ?? i.markdown).split(/\n{2,}/);
        for (let s of a) {
          let c = e.createElement("p");
          c.textContent = s.trim(), t.appendChild(c);
        }
        return;
      }
      case "SourcesBar": {
        t.className = "tone-stack", t.style.display = "flex", t.style.flexWrap = "wrap", t.style.gap = "var(--tone-space-1-5, 0.375rem)";
        let a = be(i.sources ?? i.items);
        for (let s of a) {
          let c = A(s.url ?? s.href), o = A(s.title ?? s.label, c || "Source");
          if (c && Ze(c)) {
            let l = e.createElement("a");
            l.className = "tone-badge tone-focus", l.href = c, l.target = "_blank", l.rel = "noopener noreferrer", l.textContent = o, t.appendChild(l);
          } else {
            let l = e.createElement("span");
            l.className = "tone-badge", l.textContent = o, t.appendChild(l);
          }
        }
        return;
      }
      case "ApprovalCard": {
        t.className = "tone-card";
        let a = e.createElement("div");
        a.className = "tone-card-header", a.textContent = A(i.title, "Approval Required");
        let s = e.createElement("div");
        s.className = "tone-card-body", s.textContent = A(i.description ?? i.summary);
        let c = e.createElement("div");
        c.className = "tone-card-footer";
        let o = e.createElement("button");
        o.type = "button", o.className = "tone-btn", o.setAttribute("data-variant", "secondary"), o.textContent = A(i.rejectLabel, "Reject"), o.addEventListener("click", () => void n.emit("reject"));
        let l = e.createElement("button");
        l.type = "button", l.className = "tone-btn", l.setAttribute("data-variant", i.risk === "destructive" ? "destructive" : "primary"), l.textContent = A(i.approveLabel, "Approve"), l.addEventListener("click", () => void n.emit("approve")), c.appendChild(o), c.appendChild(l), t.appendChild(a), t.appendChild(s), t.appendChild(c);
        return;
      }
      case "ChartCard": {
        if (t.className = "tone-card", i.title) {
          let s = e.createElement("div");
          s.className = "tone-card-header", s.textContent = A(i.title), t.appendChild(s);
        }
        let a = e.createElement("div");
        a.className = "tone-card-body";
        for (let s of n.children) a.appendChild(r(s));
        t.appendChild(a);
        return;
      }
      case "BarChart":
      case "LineAreaChart":
      case "DonutChart":
      case "Sparkline":
      case "BreakdownBar":
      case "ComboChart":
      case "HeatmapGrid":
      case "MatrixHeatmap":
      case "FunnelChart":
      case "RadialGauge": {
        t.className = "tone-card tone-card-subtle", t.setAttribute("data-tone-chart", n.type);
        let a = A(i.title ?? i.label);
        if (a) {
          let d = e.createElement("div");
          d.className = "tone-label", d.textContent = a, t.appendChild(d);
        }
        let s = be(i.data ?? i.items ?? i.segments ?? i.values), c = dt(e, "svg", { viewBox: "0 0 240 80", width: "100%", height: "80", role: "img", "aria-label": a || n.type }), o = s.map((d) => typeof d == "number" ? d : we(d.value ?? d.y ?? d.count, 0)), l = Math.max(1, ...o);
        if (o.length > 0) {
          let d = 220 / o.length;
          o.forEach((u, p) => {
            let f = Math.max(2, u / l * 64);
            c.appendChild(dt(e, "rect", { x: 10 + p * d, y: 72 - f, width: Math.max(4, d - 4), height: f, rx: 2, fill: "var(--tone-accent, currentColor)" }));
          });
        }
        t.appendChild(c);
        return;
      }
      default: {
        if (t.className = "tone-card", i.title) {
          let o = e.createElement("div");
          o.className = "tone-card-header", o.textContent = A(i.title), t.appendChild(o);
        }
        let a = e.createElement("div");
        a.className = "tone-card-body";
        let s = A(i.description ?? i.message ?? i.summary ?? i.content);
        if (s) {
          let o = e.createElement("p");
          o.className = "tone-text", o.textContent = s, a.appendChild(o);
        }
        let c = be(i.items ?? i.steps ?? i.traces);
        if (c.length > 0) {
          let o = e.createElement("ul");
          for (let l of c) {
            let d = e.createElement("li");
            d.textContent = typeof l == "string" ? l : A(l.title ?? l.label ?? l.name ?? l.tool, ""), o.appendChild(d);
          }
          a.appendChild(o);
        }
        for (let o of n.children) a.appendChild(r(o));
        t.appendChild(a);
      }
    }
  }
  function Gr(e, t = {}) {
    let n = e.ownerDocument ?? document, r = t.catalog ?? ta(), i = t.spec ?? { root: "", elements: {} }, a = In({ spec: i, catalog: r, initialState: t.initialState, isStreaming: t.isStreaming, actionHandlers: t.actionHandlers, functions: t.functions, onStateChange: t.onStateChange, onApprovalRequired: t.onApprovalRequired, allowDestructiveWithoutApproval: t.allowDestructiveWithoutApproval, onValidationError: t.onValidationError, eventBus: t.eventBus }), s = Dn({ initialSpec: i, format: t.streamFormat, eventBus: a.events }), c = n.createElement("div");
    c.className = "tone-genui-surface", c.setAttribute("data-slot", "genui-surface"), c.setAttribute("data-tone-genui", "vanilla"), e.appendChild(c);
    let o = /* @__PURE__ */ new Map(), l = false, d = (p) => {
      if (l) return;
      c.setAttribute("data-state", p.isStreaming ? "streaming" : "ready");
      let f = /* @__PURE__ */ new Set(), h = (m) => {
        let y = m.blocked ? `${m.instanceKey}::__blocked__` : m.instanceKey;
        f.add(y);
        let g = o.get(y), v = m.blocked ? "__blocked__" : m.type;
        if (!g || g.type !== v) {
          if (g) for (let S of g.cleanups) S();
          g = sa(n, m, t.customRenderers), o.set(y, g);
        }
        return g.patch(m, h), g.el;
      };
      if (p.tree) {
        let m = h(p.tree);
        Se(c, [m]);
      } else if (p.rootViolation && !p.isStreaming) {
        let m = n.createElement("div");
        m.className = "tone-alert tone-alert-surface", m.setAttribute("role", "alert"), m.setAttribute("data-tone", "destructive"), m.setAttribute("data-tone-genui-blocked", p.rootViolation.code), m.textContent = p.rootViolation.message, Se(c, [m]);
      } else Se(c, []);
      for (let [m, y] of Array.from(o.entries())) if (!f.has(m)) {
        for (let g of y.cleanups) g();
        o.delete(m);
      }
    };
    d(a.getSnapshot());
    let u = a.subscribe(() => {
      d(a.getSnapshot());
    });
    return { updateSpec(p, f) {
      l || a.setSpec(p, f);
    }, pushChunk(p) {
      if (l) return s.getSnapshot();
      let f = s.push(p);
      return a.setSpec(f.spec, { isStreaming: true }), f;
    }, finishStream() {
      if (l) return s.getSnapshot();
      let p = s.end();
      return a.setSpec(p.spec, { isStreaming: false }), p;
    }, setStreaming(p) {
      l || a.setStreaming(p);
    }, getState: (p) => a.getState(p), setState: (p, f) => a.setState(p, f), dispatchAction: (p, f) => a.dispatchAction(p, f), validateForm: (p) => a.validateForm(p), validateField: (p) => a.validateField(p), getSnapshot: () => a.getSnapshot(), runtime: a, events: a.events, destroy() {
      if (!l) {
        l = true, u();
        for (let p of o.values()) for (let f of p.cleanups) f();
        o.clear(), a.dispose(), c.remove();
      }
    } };
  }
  function ca(e, t) {
    if (typeof document > "u") return () => {
    };
    let n = t?.variant ?? "default", r = t?.duration ?? 3600, i = document.querySelector(".tone-toast-viewport");
    i || (i = document.createElement("div"), i.className = "tone-toast-viewport", i.setAttribute("aria-live", "polite"), document.body.appendChild(i));
    let a = document.createElement("div");
    a.className = "tone-toast-item", a.setAttribute("role", n === "destructive" ? "alert" : "status"), a.setAttribute("data-variant", n), a.setAttribute("data-state", "open"), a.setAttribute("data-tone-glass", "floating");
    let s = document.createElement("span");
    s.textContent = e, a.appendChild(s);
    let c = false, o = null, l = () => {
      c || (c = true, o?.cancel(), a.setAttribute("data-state", "closed"), o = at(a, { cssDriven: true, onComplete: () => {
        o = null, a.remove();
      } }));
    }, d = document.createElement("button");
    d.type = "button", d.className = "tone-overlay-close", d.setAttribute("aria-label", t?.dismissLabel ?? "Close");
    let u = "http://www.w3.org/2000/svg", p = document.createElementNS(u, "svg");
    p.setAttribute("width", "14"), p.setAttribute("height", "14"), p.setAttribute("viewBox", "0 0 24 24"), p.setAttribute("fill", "none"), p.setAttribute("stroke", "currentColor"), p.setAttribute("stroke-width", "1.5"), p.setAttribute("stroke-linecap", "round"), p.setAttribute("stroke-linejoin", "round"), p.setAttribute("aria-hidden", "true");
    let f = document.createElementNS(u, "path");
    f.setAttribute("d", "M18 6 6 18");
    let h = document.createElementNS(u, "path");
    return h.setAttribute("d", "m6 6 12 12"), p.appendChild(f), p.appendChild(h), d.appendChild(p), d.addEventListener("click", l), a.appendChild(d), i.appendChild(a), r > 0 && window.setTimeout(l, r), l;
  }
  var Vn = /* @__PURE__ */ new WeakSet();
  var $n = /* @__PURE__ */ new WeakSet();
  var _n = /* @__PURE__ */ new WeakSet();
  var Hn = /* @__PURE__ */ new WeakSet();
  var Bn = /* @__PURE__ */ new WeakSet();
  var Kn = /* @__PURE__ */ new WeakSet();
  var jr = /* @__PURE__ */ new WeakMap();
  var Vt = /* @__PURE__ */ new WeakSet();
  var $t = /* @__PURE__ */ new WeakMap();
  var da = 'a[href],area[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';
  function ua(e) {
    let t = $t.get(e);
    t || (t = { count: 0, prevOverflow: "" }, $t.set(e, t)), t.count === 0 && e.body && (t.prevOverflow = e.body.style.overflow, e.body.style.overflow = "hidden"), t.count += 1;
  }
  function Wr(e) {
    let t = $t.get(e);
    !t || t.count <= 0 || (t.count -= 1, t.count === 0 && (e.body && (e.body.style.overflow = t.prevOverflow), $t.delete(e)));
  }
  function Un(e) {
    let t = jr.get(e);
    return t || (t = [], jr.set(e, t)), t;
  }
  function qr(e) {
    let t = e.currentTarget;
    if (!t || e.key !== "Escape" || e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
    let n = Un(t), r = n[n.length - 1];
    r && (e.preventDefault(), r.close());
  }
  function Jr(e, t) {
    let n = Un(e), r = n.indexOf(t);
    r !== -1 && n.splice(r, 1), n.push(t), Vt.has(e) || (Vt.add(e), e.addEventListener("keydown", qr, true));
  }
  function Dt(e, t) {
    let n = Un(e), r = n.indexOf(t);
    r !== -1 && n.splice(r, 1), n.length === 0 && Vt.has(e) && (Vt.delete(e), e.removeEventListener("keydown", qr, true));
  }
  function pa(e, t) {
    e.querySelectorAll("[data-tone-tabs]").forEach((n) => {
      if (Vn.has(n)) return;
      let r = n.querySelector('[role="tablist"], .tone-tabs-list'), i = Array.from(n.querySelectorAll('[role="tab"], .tone-tabs-trigger')), a = Array.from(n.querySelectorAll('[role="tabpanel"], .tone-tabs-panel'));
      if (i.length === 0) return;
      Vn.add(n), t.push(() => Vn.delete(n));
      let s = (l, d = false) => {
        for (let u of i) {
          let f = (u.getAttribute("data-value") ?? u.id) === l;
          u.setAttribute("aria-selected", f ? "true" : "false"), u.setAttribute("data-state", f ? "active" : "inactive"), u.tabIndex = f ? 0 : -1, f && d && u.focus();
        }
        for (let u of a) {
          let f = (u.getAttribute("data-value") ?? u.getAttribute("aria-labelledby")) === l;
          u.setAttribute("data-state", f ? "active" : "inactive"), u.hidden = !f;
        }
      }, c = i.find((l) => l.getAttribute("data-state") === "active" || l.getAttribute("aria-selected") === "true") ?? i[0];
      s(c.getAttribute("data-value") ?? c.id);
      let o = r ? er(r) : null;
      o && t.push(() => o.destroy());
      for (let l = 0; l < i.length; l += 1) {
        let d = i[l], u = () => {
          s(d.getAttribute("data-value") ?? d.id), o?.sync(), ge("tick");
        }, p = (f) => {
          let h = -1;
          if (f.key === "ArrowRight" ? h = (l + 1) % i.length : f.key === "ArrowLeft" ? h = (l - 1 + i.length) % i.length : f.key === "Home" ? h = 0 : f.key === "End" && (h = i.length - 1), h >= 0) {
            f.preventDefault();
            let m = i[h];
            s(m.getAttribute("data-value") ?? m.id, true), o?.sync();
          }
        };
        d.addEventListener("click", u), d.addEventListener("keydown", p), t.push(() => {
          d.removeEventListener("click", u), d.removeEventListener("keydown", p);
        });
      }
    });
  }
  function zn(e, t) {
    let n = e.querySelector(".tone-accordion-trigger"), r = e.querySelector(".tone-collapse"), i = t ? "open" : "closed";
    e.setAttribute("data-state", i), n?.setAttribute("data-state", i), n?.setAttribute("aria-expanded", t ? "true" : "false"), r?.setAttribute("data-state", i), r?.setAttribute("data-open", t ? "true" : "false");
  }
  function fa(e, t) {
    e.querySelectorAll("[data-tone-accordion]").forEach((n) => {
      if ($n.has(n)) return;
      $n.add(n), t.push(() => $n.delete(n));
      let r = n.getAttribute("data-multiple") === "true", i = Array.from(n.querySelectorAll(".tone-accordion-item"));
      for (let a of i) {
        let s = a.querySelector(".tone-accordion-trigger");
        if (!s) continue;
        let c = a.getAttribute("data-state") === "open" || s.getAttribute("aria-expanded") === "true";
        zn(a, c);
        let o = () => {
          let l = a.getAttribute("data-state") === "open";
          if (!r && !l) for (let d of i) d !== a && zn(d, false);
          zn(a, !l), ge("tick");
        };
        s.addEventListener("click", o), t.push(() => s.removeEventListener("click", o));
      }
    });
  }
  function ma(e, t) {
    e.querySelectorAll("[data-tone-switch], [data-tone-checkbox]").forEach((n) => {
      if (_n.has(n)) return;
      _n.add(n), t.push(() => _n.delete(n));
      let r = n.hasAttribute("data-tone-switch");
      n.getAttribute("role") || n.setAttribute("role", r ? "switch" : "checkbox");
      let i = (o) => {
        n.setAttribute("aria-checked", o ? "true" : "false"), n.setAttribute("data-state", o ? "checked" : "unchecked");
      }, a = n.getAttribute("data-state") === "checked" || n.getAttribute("aria-checked") === "true";
      i(a);
      let s = () => {
        if (n.hasAttribute("disabled") || n.getAttribute("data-disabled") === "true") return;
        let o = n.getAttribute("aria-checked") !== "true";
        i(o), ge(o ? "toggle-on" : "toggle-off"), n.dispatchEvent(new CustomEvent("tone:change", { bubbles: true, detail: { checked: o } }));
      }, c = (o) => {
        (o.key === " " || r && o.key === "Enter") && (o.preventDefault(), s());
      };
      n.addEventListener("click", s), n.addEventListener("keydown", c), t.push(() => {
        n.removeEventListener("click", s), n.removeEventListener("keydown", c);
      });
    });
  }
  function ga(e, t) {
    e.querySelectorAll("[data-tone-collapse-trigger]").forEach((n) => {
      if (Hn.has(n)) return;
      let r = n.getAttribute("data-tone-collapse-trigger");
      if (!r) return;
      let i = e.querySelector(`#${CSS.escape(r)}`);
      if (!i) return;
      Hn.add(n), t.push(() => Hn.delete(n));
      let a = (c) => {
        let o = c ? "open" : "closed";
        n.setAttribute("aria-expanded", c ? "true" : "false"), n.setAttribute("data-state", o), i.setAttribute("data-open", c ? "true" : "false"), i.setAttribute("data-state", o);
      };
      a(i.getAttribute("data-open") === "true" || i.getAttribute("data-state") === "open");
      let s = () => {
        let c = i.getAttribute("data-state") !== "open";
        a(c);
      };
      n.addEventListener("click", s), t.push(() => n.removeEventListener("click", s));
    });
  }
  function ya(e, t) {
    e.querySelectorAll("[data-tone-dialog-open]").forEach((n) => {
      if (Bn.has(n)) return;
      let r = n.getAttribute("data-tone-dialog-open");
      if (!r) return;
      let i = e.querySelector(`#${CSS.escape(r)}`);
      if (!i) return;
      Bn.add(n);
      let a = i.ownerDocument ?? document, s = typeof HTMLDialogElement < "u" && i instanceof HTMLDialogElement, c = null, o = false, l = { close: () => f() }, d = (y) => {
        c = null, i.getAttribute("data-state") === "closed" && (s || (i.hidden = true), y && n.isConnected && n.focus());
      }, u = () => {
        if (c?.cancel(), i.setAttribute("data-state", "closed"), Dt(a, l), o && (o = false, Wr(a)), s) {
          n.isConnected && n.focus();
          return;
        }
        c = at(i, { cssDriven: true, onComplete: () => d(true) }), !c.sync && n.isConnected && n.focus();
      }, p = () => {
        c?.cancel(), c = null, i.hidden = false, i.setAttribute("data-state", "open"), s && typeof i.showModal == "function" ? i.open || i.showModal() : (Jr(a, l), o || (o = true, ua(a)), i.hasAttribute("tabindex") || i.setAttribute("tabindex", "-1"), (i.querySelector(da) ?? i).focus()), ge("pop");
      }, f = () => {
        if (s && typeof i.close == "function" && i.open) {
          i.close(), i.getAttribute("data-state") !== "closed" && u();
          return;
        }
        u();
      }, h = () => {
        i.getAttribute("data-state") !== "closed" && u();
      };
      n.addEventListener("click", p), s && i.addEventListener("close", h);
      let m = Array.from(i.querySelectorAll("[data-tone-dialog-close]"));
      for (let y of m) y.addEventListener("click", f);
      t.push(() => {
        c?.cancel(), c = null, o && (o = false, Wr(a)), Bn.delete(n), Dt(a, l), n.removeEventListener("click", p), s && i.removeEventListener("close", h);
        for (let y of m) y.removeEventListener("click", f);
      });
    }), e.querySelectorAll("[data-tone-popover-trigger]").forEach((n) => {
      if (Kn.has(n)) return;
      let r = n.getAttribute("data-tone-popover-trigger");
      if (!r) return;
      let i = e.querySelector(`#${CSS.escape(r)}`);
      if (!i) return;
      Kn.add(n);
      let a = i.ownerDocument ?? document, s = null, c = { close: () => {
        o(false), n.isConnected && n.focus();
      } }, o = (u, p = false) => {
        s?.cancel(), s = null;
        let f = u ? "open" : "closed";
        n.setAttribute("aria-expanded", u ? "true" : "false"), n.setAttribute("data-state", f), i.setAttribute("data-state", f), u ? (i.hidden = false, Jr(a, c)) : (Dt(a, c), p ? i.hidden = true : s = at(i, { cssDriven: true, onComplete: () => {
          s = null, i.getAttribute("data-state") === "closed" && (i.hidden = true);
        } }));
      };
      o(i.getAttribute("data-state") === "open", true);
      let l = (u) => {
        u.stopPropagation(), o(i.getAttribute("data-state") !== "open");
      }, d = (u) => {
        let p = u.target;
        i.getAttribute("data-state") === "open" && p && !i.contains(p) && !n.contains(p) && o(false);
      };
      n.addEventListener("click", l), a.addEventListener("click", d), t.push(() => {
        s?.cancel(), s = null, Kn.delete(n), Dt(a, c), n.removeEventListener("click", l), a.removeEventListener("click", d);
      });
    });
  }
  function Zr(e = document) {
    let t = [];
    return typeof document > "u" ? { destroy: () => {
    } } : (pa(e, t), fa(e, t), ma(e, t), ga(e, t), ya(e, t), { destroy: () => {
      for (let n of t) n();
    } });
  }
  var ba = ["htmx:afterSwap", "htmx:load", "turbo:load", "turbo:frame-load", "turbo:render", "astro:page-load", "astro:after-swap", "phx:update", "phx:page-loading-stop", "livewire:navigated"];
  function ha(e = {}) {
    if (typeof document > "u") return { destroy: () => {
    } };
    let t = e.root ?? document, n = [], r = [], i = (a) => {
      n.push(Zr(a));
    };
    if (document.readyState === "loading") {
      let a = () => i(t);
      document.addEventListener("DOMContentLoaded", a, { once: true }), r.push(() => document.removeEventListener("DOMContentLoaded", a));
    } else i(t);
    if (e.observeSwaps !== false) {
      let a = [...ba, ...e.swapEvents ?? []];
      for (let s of a) {
        let c = (o) => {
          let l = o.detail, d = (l?.elt instanceof Element ? l.elt : null) ?? (l?.target instanceof Element ? l.target : null) ?? (o.target instanceof Element || o.target instanceof Document ? o.target : null) ?? t;
          i(d);
        };
        document.addEventListener(s, c), r.push(() => document.removeEventListener(s, c));
      }
    }
    return { destroy: () => {
      for (let a of r) a();
      for (let a of n) a.destroy();
      r.length = 0, n.length = 0;
    } };
  }
  var va = { getMode: mt, setMode: gt, toggleMode: (e) => {
    let t = mt(e) === "dark" ? "light" : "dark";
    return gt(t, e), t;
  }, getDensity: Ut, setDensity: (e, t) => Gt(e, t), setMotionMode: (e, t) => jt(e, t), setSurfaceMode: (e, t) => Wt(e, t), setFontSize: (e, t) => Jt(e, t) };
  var Ta = { isEnabled: sr, setEnabled: lr, play: ge };
  var Sa = { isSupported: nr, resolveDirection: rr, start: or };
  var ka = { spring: Yt, play: $e, press: gr, enter: yr, exit: at, stagger: br, flip: hr, morphClip: Qt, drag: vr, rubberBand: kt, aspectDelta: Xt };
  var xa = { version: "1.2.0", init: Zr, autoInit: ha, mountSpec: Gr, toast: ca, formatNumber: qt, theme: va, sound: Ta, motion: ka, viewTransition: Sa };
  typeof window < "u" && (window.ToneUI = xa);

  // adapters/shared/tone/tone-sdk.js
  function Ze2(e, t) {
    let n = Object.keys(e), r = Object.keys(t);
    if (n.length !== r.length) return false;
    for (let o of n) if (!Object.is(e[o], t[o])) return false;
    return true;
  }
  function N(e) {
    let t = { ...e }, n = /* @__PURE__ */ new Set(), r = false;
    return { get() {
      return t;
    }, set(o) {
      if (r) return t;
      let a = t, c = typeof o == "function" ? o(a) : o, l = { ...a, ...c };
      if (Ze2(a, l)) return t;
      t = l;
      for (let g of Array.from(n)) g(l, a);
      return t;
    }, subscribe(o) {
      return r ? () => {
      } : (n.add(o), () => {
        n.delete(o);
      });
    }, destroy() {
      r = true, n.clear();
    } };
  }
  var Me = 0;
  function $(e) {
    return Me += 1, `tone-${e}-${Me}`;
  }
  function G(e) {
    let t = e;
    return t.isComposing === true || t.nativeEvent?.isComposing === true || t.key === "Process" || t.keyCode === 229 || t.nativeEvent?.keyCode === 229;
  }
  function j(e) {
    return !!(!e || "disabled" in e && e.disabled || e.getAttribute("aria-disabled") === "true" || e.getAttribute("data-disabled") === "true" || e.getAttribute("data-disabled") === "");
  }
  function Z2(e, t) {
    if (!e || !e.isConnected || e.tagName === "INPUT" && e.type === "hidden") return true;
    let n = e;
    for (; n; ) {
      if (n.hidden || n.hasAttribute("inert") || n.getAttribute("aria-hidden") === "true" || n.style.display === "none" || n.style.visibility === "hidden") return true;
      let r = n.ownerDocument?.defaultView;
      if (r && typeof r.getComputedStyle == "function") {
        let o = r.getComputedStyle(n);
        if (o.display === "none" || o.visibility === "hidden") return true;
      }
      if (n === t) break;
      n = n.parentElement;
    }
    return false;
  }
  var et2 = ["a[href]", "area[href]", "button", "input", "select", "textarea", "summary", "iframe", "[tabindex]", '[contenteditable=""]', '[contenteditable="true"]'].join(",");
  function Le(e, t = {}) {
    let n = t.includeNegativeTabIndex ?? false;
    return Array.from(e.querySelectorAll(et2)).filter((o) => {
      if (j(o) || Z2(o, e)) return false;
      let a = o.getAttribute("tabindex");
      if (a !== null) {
        let c = Number.parseInt(a, 10);
        if (Number.isNaN(c) || !n && c < 0) return false;
      } else if (!n && o.tabIndex < 0) return false;
      return true;
    });
  }
  function Fe2(e) {
    if (!(e instanceof HTMLElement)) return false;
    let t = e.tagName;
    if (t === "INPUT" || t === "TEXTAREA" || t === "SELECT" || e.isContentEditable) return true;
    let n = e.getAttribute("contenteditable");
    if (n === "" || n === "true") return true;
    let r = e.getAttribute("role");
    return r === "textbox" || r === "searchbox" || r === "combobox" ? t === "INPUT" || t === "TEXTAREA" || e.isContentEditable : false;
  }
  function Ve(...e) {
    return e.filter((t) => typeof t == "string" && t.trim().length > 0).join(" ");
  }
  function ee2(e) {
    let t = Object.keys(e.slots);
    function n() {
      return e.options ? typeof e.options == "function" ? e.options() : { ...e.options } : {};
    }
    function r(o) {
      let a = typeof o?.id == "string" && o.id.length > 0 ? o.id : $(e.name), c = { ...n(), ...o }, l = N(e.state(c)), g = /* @__PURE__ */ new Map(), v = /* @__PURE__ */ new Set(), S = false, P = (s, m) => {
        m ? g.set(s, m) : g.delete(s);
      }, k = (s) => g.get(s) ?? null, E2 = { id: a, name: e.name, getOptions: () => c, store: l, getState: () => l.get(), setState: (s) => l.set(s), onCleanup: (s) => {
        v.add(s);
      }, setSlotElement: P, getSlotElement: k }, h = e.api(E2), y = e.agent ? e.agent({ id: a, name: e.name, getOptions: () => c, getState: () => l.get(), api: h, getSlotElement: k }) : null;
      function A2(s, m) {
        let d = e.slots[s];
        if (!d) throw new Error(`Unknown slot "${s}" on Tone primitive "${e.name}".`);
        let i = d({ id: a, name: e.name, options: c, state: l.get(), api: h, getSlotElement: k }, m), u = i.ref, T = i["data-slot"] ?? `${e.name}-${s}`, I = m === void 0;
        return { ...i, "data-slot": T, ref: (b) => {
          I && P(s, b), u?.(b);
        } };
      }
      function R(s) {
        if (S) return;
        let m = c;
        c = { ...c, ...s }, e.syncOptions?.({ options: c, prevOptions: m, api: h, setState: (d) => l.set(d) });
      }
      function p() {
        if (!S) {
          S = true;
          for (let s of Array.from(v)) s();
          v.clear(), g.clear(), l.destroy();
        }
      }
      return { id: a, name: e.name, store: l, api: h, slotNames: t, getOptions: () => c, updateOptions: R, getState: () => l.get(), subscribe(s) {
        return l.subscribe(() => s());
      }, getSlotProps: A2, getSlotElement: k, setSlotElement: P, getAgentDescriptor: () => y, isDestroyed: () => S, destroy: p };
    }
    return { name: e.name, slotNames: t, create: r };
  }
  function Te2(e = {}) {
    let t = N({ records: [] }), n = /* @__PURE__ */ new Map();
    function r(g) {
      return t.get().records.find((v) => v.id === g) ?? null;
    }
    function o(g) {
      let v = g.id ?? $("approval"), S = { id: v, title: g.title, description: g.description, action: g.action, risk: g.risk ?? "confirm", payload: { ...g.payload }, requestedBy: g.requestedBy ?? "agent", status: "pending", createdAt: (/* @__PURE__ */ new Date()).toISOString() };
      return t.set({ records: [...t.get().records, S] }), e.onRequest?.(S), { record: S, wait: () => {
        let P = r(v);
        return P && P.status !== "pending" ? Promise.resolve(P) : new Promise((k) => {
          let E2 = n.get(v) ?? [];
          E2.push(k), n.set(v, E2);
        });
      } };
    }
    function a(g, v, S = {}) {
      let P = t.get().records, k = P.findIndex((R) => R.id === g);
      if (k === -1) return null;
      let E2 = P[k];
      if (E2.status !== "pending") return null;
      let h = { ...E2, status: v, resolvedAt: (/* @__PURE__ */ new Date()).toISOString(), resolvedBy: S.resolvedBy ?? "human", note: S.note }, y = [...P];
      y[k] = h, t.set({ records: y });
      let A2 = n.get(g);
      if (A2) {
        n.delete(g);
        for (let R of A2) R(h);
      }
      return e.onResolve?.(h), h;
    }
    function c() {
      return t.get().records.filter((g) => g.status === "pending");
    }
    function l() {
      let g = c();
      return g[g.length - 1] ?? null;
    }
    return { request: o, approve: (g, v) => a(g, "approved", v), reject: (g, v) => a(g, "rejected", v), approveLatest(g) {
      let v = l();
      return v ? a(v.id, "approved", g) : null;
    }, rejectLatest(g) {
      let v = l();
      return v ? a(v.id, "rejected", g) : null;
    }, get: r, getStatus: (g) => r(g)?.status ?? null, getPending: c, getResolved: () => t.get().records.filter((g) => g.status !== "pending"), getLatestPending: l, getAll: () => t.get().records, subscribe: (g) => t.subscribe((v) => g(v.records)), destroy() {
      for (let g of c()) a(g.id, "rejected", { resolvedBy: "system", note: "Approval gate destroyed before decision." });
      n.clear(), t.destroy();
    } };
  }
  function X(e) {
    let t = e.isEqual ?? Object.is, n = e.value, r = e.getControlledValue?.() ?? n ?? e.defaultValue, o = N({ value: r });
    function a() {
      let S = e.getControlledValue?.();
      return S !== void 0 ? S : n;
    }
    function c() {
      return a() !== void 0;
    }
    function l() {
      let S = a();
      return S !== void 0 ? S : o.get().value;
    }
    function g(S) {
      let P = l(), k = typeof S == "function" ? S(P) : S;
      return t(P, k) ? P : (c() || o.set({ value: k }), e.onChange?.(k, P), l());
    }
    function v(S) {
      n = S, S !== void 0 && !t(o.get().value, S) && o.set({ value: S });
    }
    return { isControlled: c, get: l, set: g, syncControlled: v, subscribe(S) {
      return o.subscribe((P, k) => {
        t(P.value, k.value) || S(P.value, k.value);
      });
    }, destroy() {
      o.destroy();
    } };
  }
  var he = /* @__PURE__ */ new WeakMap();
  var ge2 = /* @__PURE__ */ new WeakSet();
  function ie(e) {
    let t = he.get(e);
    return t || (t = [], he.set(e, t)), t;
  }
  function nt2(e, t) {
    let n = typeof e.composedPath == "function" ? e.composedPath() : [], r = e.target instanceof Node ? e.target : null;
    for (let o of t) if (o && (n.length > 0 && n.includes(o) || r && (o === r || o.contains(r)))) return true;
    return false;
  }
  function Be2(e) {
    let t = e.currentTarget;
    if (!t || e.key !== "Escape" || e.defaultPrevented || G(e)) return;
    let n = ie(t);
    if (n.length === 0) return;
    let r = n[n.length - 1];
    !r || !r.dismissOnEscape || r.shouldDismiss && !r.shouldDismiss("escape", e) || (e.preventDefault(), r.onDismiss("escape", e));
  }
  function He2(e) {
    let t = e.currentTarget;
    if (!t) return;
    let n = ie(t);
    if (n.length === 0) return;
    let r = n[n.length - 1];
    if (!r || !r.dismissOnPointerOutside) return;
    let o = r.getBoundaryElements();
    nt2(e, o) || r.shouldDismiss && !r.shouldDismiss("pointer-outside", e) || r.onDismiss("pointer-outside", e);
  }
  function ot2(e) {
    ge2.has(e) || (ge2.add(e), e.addEventListener("keydown", Be2, true), e.addEventListener("pointerdown", He2, true));
  }
  function rt2(e) {
    let t = he.get(e);
    !t || t.length > 0 || ge2.has(e) && (ge2.delete(e), e.removeEventListener("keydown", Be2, true), e.removeEventListener("pointerdown", He2, true));
  }
  function se(e) {
    let t = e.ownerDocument ?? (typeof document < "u" ? document : void 0), n = [], r = false, o = false, a = t ? { doc: t, onDismiss: e.onDismiss, getBoundaryElements: () => [...e.getBoundaryElements?.() ?? [], ...n], dismissOnEscape: e.dismissOnEscape ?? true, dismissOnPointerOutside: e.dismissOnPointerOutside ?? true, shouldDismiss: e.shouldDismiss } : null;
    function c() {
      if (o || !a || r) return;
      r = true;
      let g = ie(a.doc), v = g.indexOf(a);
      v !== -1 && g.splice(v, 1), g.push(a), ot2(a.doc);
    }
    function l() {
      if (!a || !r) return;
      r = false;
      let g = ie(a.doc), v = g.indexOf(a);
      v !== -1 && g.splice(v, 1), rt2(a.doc);
    }
    return { activate: c, deactivate: l, isActive: () => r, setBoundaryElements(g) {
      n = g;
    }, destroy() {
      l(), o = true, n = [];
    } };
  }
  function te(e) {
    return !(!e || !e.isConnected || Z2(e) || j(e));
  }
  function ne(e, t = false) {
    return e.tabIndex < 0 && !e.hasAttribute("tabindex") && e.setAttribute("tabindex", "-1"), e.focus({ preventScroll: t }), e;
  }
  function ae2(e = {}) {
    let t = e.ownerDocument ?? (typeof document < "u" ? document : void 0), n = null, r = /* @__PURE__ */ new Set();
    function o(v) {
      if (te(v)) return v;
      let S = typeof e.fallbackElement == "function" ? e.fallbackElement() : e.fallbackElement;
      return te(S) ? S : null;
    }
    function a(v) {
      if (v && v.isConnected) return n = v, n;
      let S = t?.activeElement;
      return S instanceof HTMLElement && S !== t?.body && S !== t?.documentElement ? (n = S, n) : (n = o(null), n);
    }
    function c(v = {}) {
      let S = v.preventScroll ?? false, P = n;
      if (n = null, te(P)) return ne(P, S);
      let k = o(v.fallback);
      return k ? ne(k, S) : null;
    }
    function l(v) {
      let { items: S, removedIndex: P, container: k } = v, E2 = Math.max(0, Math.min(P, S.length));
      for (let y = E2; y < S.length; y += 1) {
        let A2 = S[y];
        if (te(A2)) return ne(A2);
      }
      for (let y = Math.min(E2 - 1, S.length - 1); y >= 0; y -= 1) {
        let A2 = S[y];
        if (te(A2)) return ne(A2);
      }
      if (te(k)) return ne(k);
      let h = o(n);
      return h ? ne(h) : null;
    }
    function g(v, S) {
      let P = null, k = -1, E2 = () => Array.from(v.querySelectorAll(S.itemSelector)), h = (R) => {
        let p = R.target;
        if (!(p instanceof HTMLElement)) return;
        let m = E2().indexOf(p);
        m !== -1 && (P = p, k = m);
      };
      v.addEventListener("focusin", h);
      let y = null;
      typeof MutationObserver < "u" && (y = new MutationObserver(() => {
        if (!P || P.isConnected && v.contains(P) && !j(P) && !Z2(P)) return;
        let p = E2(), s = l({ items: p, removedIndex: Math.max(0, k), container: S.getFallback?.() ?? v });
        if (s) {
          let m = p.indexOf(s);
          P = m !== -1 ? s : null, k = m;
        } else P = null, k = -1;
      }), y.observe(v, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "aria-disabled", "data-disabled", "hidden"] }));
      let A2 = () => {
        v.removeEventListener("focusin", h), y?.disconnect(), r.delete(A2);
      };
      return r.add(A2), A2;
    }
    return { capture: a, restore: c, recoverFromRemoval: l, observeContainer: g, getPreviousElement: () => n, destroy() {
      n = null;
      for (let v of Array.from(r)) v();
      r.clear();
    } };
  }
  var Se2 = /* @__PURE__ */ new WeakMap();
  var fe = /* @__PURE__ */ new WeakSet();
  function le2(e) {
    let t = Se2.get(e);
    return t || (t = [], Se2.set(e, t)), t;
  }
  function Ne2(e) {
    let t = e.currentTarget;
    if (!t) return;
    let n = le2(t), r = n[n.length - 1];
    r && r.handleKeyDown(e);
  }
  function Ke2(e) {
    let t = e.currentTarget;
    if (!t) return;
    let n = le2(t), r = n[n.length - 1];
    if (!r || !r.containFocus) return;
    let o = r.resolveContainer();
    if (!o || !o.isConnected) return;
    let a = e.target;
    a instanceof Node && o.contains(a) || r.focusFirst();
  }
  function st2(e) {
    fe.has(e) || (fe.add(e), e.addEventListener("keydown", Ne2, true), e.addEventListener("focusin", Ke2, true));
  }
  function at2(e) {
    let t = Se2.get(e);
    !t || t.length > 0 || fe.has(e) && (fe.delete(e), e.removeEventListener("keydown", Ne2, true), e.removeEventListener("focusin", Ke2, true));
  }
  function Q(e) {
    return e.tabIndex < 0 && !e.hasAttribute("tabindex") && e.setAttribute("tabindex", "-1"), e.focus(), e;
  }
  function Ae2(e = {}) {
    let t = e.autoFocus ?? true, n = e.initialFocus ?? "first", r = e.containFocus ?? true, o = e.ownerDocument ?? (typeof document < "u" ? document : void 0), a = typeof e.container == "function" ? null : e.container ?? null, c = false, l = false, g = null;
    function v() {
      return a && a.isConnected ? a : typeof e.container == "function" ? e.container() ?? null : a;
    }
    function S() {
      let R = v();
      return !R || !R.isConnected ? [] : Le(R);
    }
    function P() {
      let R = v();
      if (!R) return null;
      let s = S()[0] ?? R;
      return Q(s);
    }
    function k() {
      let R = v();
      if (!R) return null;
      let p = S(), s = p[p.length - 1] ?? R;
      return Q(s);
    }
    function E2() {
      let R = v();
      if (R) {
        if (n === "container") {
          Q(R);
          return;
        }
        if (n !== "first") {
          let p = typeof n == "function" ? n() : n;
          if (p && p.isConnected && R.contains(p) && !j(p) && !Z2(p, R)) {
            Q(p);
            return;
          }
        }
        P();
      }
    }
    function h(R) {
      if (!c || R.key !== "Tab" || R.altKey || R.ctrlKey || R.metaKey) return false;
      let p = v();
      if (!p || !p.isConnected) return false;
      let s = S();
      if (s.length === 0) return R.preventDefault(), Q(p), true;
      let m = s[0], d = s[s.length - 1], i = (p.ownerDocument ?? o)?.activeElement, u = i ? s.indexOf(i) : -1;
      return R.shiftKey ? u <= 0 ? (R.preventDefault(), Q(d), true) : (R.preventDefault(), Q(s[u - 1]), true) : u === -1 || u >= s.length - 1 ? (R.preventDefault(), Q(m), true) : (R.preventDefault(), Q(s[u + 1]), true);
    }
    function y() {
      if (l || c) return;
      c = true;
      let R = v()?.ownerDocument ?? o;
      if (R) {
        let p = { doc: R, containFocus: r, resolveContainer: v, handleKeyDown: h, focusFirst: P };
        g = p;
        let s = le2(R), m = s.indexOf(p);
        m !== -1 && s.splice(m, 1), s.push(p), st2(R);
      }
      t && E2();
    }
    function A2() {
      if (c && (c = false, g)) {
        let R = g;
        g = null;
        let p = le2(R.doc), s = p.indexOf(R);
        s !== -1 && p.splice(s, 1), at2(R.doc);
      }
    }
    return { activate: y, deactivate: A2, isActive: () => c, setContainer(R) {
      if (a = R, c && R && t) {
        let p = (R.ownerDocument ?? o)?.activeElement;
        (!(p instanceof Node) || !R.contains(p)) && E2();
      }
    }, getContainer: v, getFocusableElements: S, focusFirst: P, focusLast: k, handleKeyDown: h, destroy() {
      A2(), l = true, a = null;
    } };
  }
  function ct(e, t) {
    let [n, r] = e.split("-");
    return { placement: e, side: n, align: r ?? "center", sideOffset: t };
  }
  function ut(e, t) {
    return t === "center" ? e : `${e}-${t}`;
  }
  function pt(e) {
    switch (e) {
      case "top":
        return "bottom";
      case "bottom":
        return "top";
      case "left":
        return "right";
      case "right":
        return "left";
    }
  }
  function qe2(e, t, n, r, o) {
    let a = 0, c = 0;
    return n === "bottom" || n === "top" ? (c = n === "bottom" ? e.bottom + o : e.top - t.height - o, r === "start" ? a = e.left : r === "end" ? a = e.right - t.width : a = e.left + (e.width - t.width) / 2) : (a = n === "right" ? e.right + o : e.left - t.width - o, r === "start" ? c = e.top : r === "end" ? c = e.bottom - t.height : c = e.top + (e.height - t.height) / 2), { x: a, y: c };
  }
  function Pe(e = {}) {
    let t = e.id ?? $("popup"), n = `${t}-trigger`, r = `${t}-content`, o = e.haspopup ?? "listbox", a = e.placement ?? "bottom-start", c = e.sideOffset ?? 6, l = e.collisionPadding ?? 8, g = e.flip ?? true, v = e.shift ?? true, S = e.strategy ?? "fixed", P = e.restoreFocusOnClose ?? true, k = ct(a, c), E2 = e.ownerDocument ?? (typeof document < "u" ? document : void 0), h = e.open, y = null, A2 = null, R = false, p = null, s = null, m = N({ open: h ?? e.defaultOpen ?? false, x: 0, y: 0, placement: k.placement, side: k.side, align: k.align, flipped: false, shifted: false }), d = ae2({ fallbackElement: () => y, ownerDocument: E2 }), i = se({ dismissOnEscape: e.dismissOnEscape ?? true, dismissOnPointerOutside: e.dismissOnPointerOutside ?? true, shouldDismiss: e.shouldDismiss, getBoundaryElements: () => [y, A2], ownerDocument: E2, onDismiss: (w) => {
      z(w);
    } });
    function u() {
      let w = e.getControlledOpen?.();
      return w !== void 0 ? w : h;
    }
    function T() {
      return u() !== void 0;
    }
    function I() {
      let w = u();
      return w !== void 0 ? w : m.get().open;
    }
    function b() {
      if (e.getViewport) return e.getViewport();
      let w = E2?.defaultView ?? (typeof window < "u" ? window : void 0);
      return { width: w?.innerWidth ?? 1024, height: w?.innerHeight ?? 768 };
    }
    function O() {
      let w = m.get();
      return { x: w.x, y: w.y, placement: w.placement, side: w.side, align: w.align, sideOffset: c, flipped: w.flipped, shifted: w.shifted, strategy: S };
    }
    function D() {
      if (!y || !A2) return O();
      let w = y.getBoundingClientRect(), F = A2.getBoundingClientRect(), V = b(), H = k.side, Y = k.align, ve2 = false, pe = false, q = qe2(w, F, H, Y, c);
      if (g && (H === "bottom" && q.y + F.height > V.height - l || H === "top" && q.y < l || H === "right" && q.x + F.width > V.width - l || H === "left" && q.x < l)) {
        let U2 = pt(H), W = qe2(w, F, U2, Y, c), Je2 = H === "bottom" ? V.height - w.bottom - l : H === "top" ? w.top - l : H === "right" ? V.width - w.right - l : w.left - l;
        (U2 === "bottom" ? V.height - w.bottom - l : U2 === "top" ? w.top - l : U2 === "right" ? V.width - w.right - l : w.left - l) > Je2 && (H = U2, q = W, ve2 = true);
      }
      if (v) if (H === "top" || H === "bottom") {
        let J = l, U2 = Math.max(J, V.width - F.width - l), W = Math.min(Math.max(q.x, J), U2);
        W !== q.x && (q.x = W, pe = true);
      } else {
        let J = l, U2 = Math.max(J, V.height - F.height - l), W = Math.min(Math.max(q.y, J), U2);
        W !== q.y && (q.y = W, pe = true);
      }
      let be2 = Math.round(q.x), ye = Math.round(q.y), De = ut(H, Y);
      return m.set({ x: be2, y: ye, placement: De, side: H, align: Y, flipped: ve2, shifted: pe }), A2.setAttribute("data-placement", De), A2.setAttribute("data-side", H), A2.setAttribute("data-align", Y), ve2 ? A2.setAttribute("data-flipped", "true") : A2.removeAttribute("data-flipped"), pe ? A2.setAttribute("data-shifted", "true") : A2.removeAttribute("data-shifted"), A2.style.position = S, A2.style.left = `${be2}px`, A2.style.top = `${ye}px`, A2.style.setProperty("--tone-popup-x", `${be2}px`), A2.style.setProperty("--tone-popup-y", `${ye}px`), O();
    }
    function f() {
      if (p !== null) {
        let w = E2?.defaultView ?? (typeof window < "u" ? window : void 0);
        w && typeof w.cancelAnimationFrame == "function" ? w.cancelAnimationFrame(p) : typeof cancelAnimationFrame == "function" && cancelAnimationFrame(p), p = null;
      }
    }
    function x() {
      if (R || !I()) return;
      let w = E2?.defaultView ?? (typeof window < "u" ? window : void 0), F = w && typeof w.requestAnimationFrame == "function" ? w.requestAnimationFrame.bind(w) : typeof requestAnimationFrame == "function" ? requestAnimationFrame : null;
      if (!F) {
        D();
        return;
      }
      p === null && (p = F(() => {
        p = null, !R && I() && D();
      }));
    }
    function C() {
      !R && I() && D();
    }
    function M() {
      if (s || !E2) return;
      let w = E2.defaultView ?? (typeof window < "u" ? window : void 0);
      E2.addEventListener("scroll", C, { capture: true, passive: true }), w?.addEventListener("resize", C, { passive: true }), s = () => {
        E2.removeEventListener("scroll", C, true), w?.removeEventListener("resize", C);
      };
    }
    function L() {
      f(), s?.(), s = null;
    }
    function _(w, F) {
      if (w) {
        let V = E2?.activeElement, H = V instanceof HTMLElement && V !== E2?.body ? V : y;
        d.capture(H), i.activate(), D(), x(), M();
      } else if (L(), i.deactivate(), P) {
        let V = E2?.activeElement, H = V instanceof Node && A2 ? A2.contains(V) : false;
        (F !== "pointer-outside" || H || !V || V === E2?.body) && d.restore({ fallback: y });
      }
    }
    function B(w, F) {
      let V = I();
      return V === w ? V : (T() || (m.set({ open: w }), _(w, F)), e.onOpenChange?.(w, F), I());
    }
    function K(w = "programmatic") {
      return B(true, w);
    }
    function z(w = "programmatic") {
      return B(false, w);
    }
    function re2(w = "trigger") {
      return B(!I(), w);
    }
    function Ye2(w) {
      let F = I();
      h = w, w !== void 0 && (m.set({ open: w }), F !== w && _(w, "programmatic"));
    }
    return I() && (i.activate(), M()), { triggerId: n, contentId: r, dismissable: i, focusRecovery: d, isOpen: I, isControlled: T, open: K, close: z, toggle: re2, syncControlled: Ye2, setTriggerElement(w) {
      y = w, w && A2 && I() && D();
    }, setContentElement(w) {
      A2 = w, w && y && I() && D();
    }, getTriggerElement: () => y, getContentElement: () => A2, getPlacementMeta() {
      let w = m.get();
      return { placement: w.placement, side: w.side, align: w.align, sideOffset: c };
    }, updatePosition: D, getPosition: O, getTriggerProps() {
      let w = I(), F = m.get();
      return { id: n, "aria-expanded": w ? "true" : "false", "aria-controls": r, "aria-haspopup": o, "data-state": w ? "open" : "closed", "data-placement": F.placement, onClick: () => {
        re2("trigger");
      } };
    }, getContentProps() {
      let w = I(), F = m.get();
      return { id: r, "aria-labelledby": n, "data-state": w ? "open" : "closed", "data-placement": F.placement, "data-side": F.side, "data-align": F.align, "data-flipped": F.flipped ? "true" : void 0, "data-shifted": F.shifted ? "true" : void 0, style: { position: S, left: `${F.x}px`, top: `${F.y}px`, "--tone-popup-x": `${F.x}px`, "--tone-popup-y": `${F.y}px` }, hidden: !w };
    }, subscribe(w) {
      return m.subscribe((F, V) => {
        F.open !== V.open && w(F.open);
      });
    }, destroy() {
      R = true, L(), i.destroy(), d.destroy(), y = null, A2 = null, m.destroy();
    } };
  }
  function oe2(e) {
    for (let t of e) if (!t.disabled) return t;
    return null;
  }
  function Ge2(e) {
    for (let t = e.length - 1; t >= 0; t -= 1) {
      let n = e[t];
      if (n && !n.disabled) return n;
    }
    return null;
  }
  function de(e = {}) {
    let t = e.orientation ?? "both", n = e.loop ?? true, r = e.focusOnMove ?? true, o = [...e.items ?? []], a = /* @__PURE__ */ new Map(), l = N({ activeId: (() => {
      if (e.initialActiveId) {
        let i = o.find((u) => u.id === e.initialActiveId && !u.disabled);
        if (i) return i.id;
      }
      return oe2(o)?.id ?? null;
    })() });
    function g(i) {
      let u = i ?? oe2(o)?.id ?? null;
      for (let [T, I] of a.entries()) {
        let D = !(o.find((f) => f.id === T)?.disabled ?? j(I)) && T === u;
        I.tabIndex = D ? 0 : -1, I.setAttribute("tabindex", D ? "0" : "-1");
      }
    }
    function v(i) {
      if (!i) return;
      let u = a.get(i);
      u && u.isConnected && !j(u) && u.focus();
    }
    function S(i, u) {
      return l.get().activeId !== i && (l.set({ activeId: i }), e.onActiveChange?.(i)), g(i), u && i && v(i), i;
    }
    function P(i) {
      if (!i) return false;
      let u = o.find((T) => T.id === i);
      return !!(u && !u.disabled);
    }
    function k(i, u) {
      if (o.length === 0) return S(null, false);
      let T = l.get().activeId, I = T ? o.findIndex((O) => O.id === T) : -1;
      if (I === -1) {
        let O = i === 1 ? oe2(o) : Ge2(o);
        return S(O?.id ?? null, u);
      }
      let b = o.length;
      for (let O = 1; O <= b; O += 1) {
        let D = I + i * O;
        if (!n && (D < 0 || D >= b)) return l.get().activeId;
        let f = (D % b + b) % b, x = o[f];
        if (x && !x.disabled) return S(x.id, u);
      }
      return l.get().activeId;
    }
    function E2(i) {
      let u = oe2(o);
      return S(u?.id ?? null, i?.focus ?? r);
    }
    function h(i) {
      let u = Ge2(o);
      return S(u?.id ?? null, i?.focus ?? r);
    }
    function y(i) {
      return k(1, i?.focus ?? r);
    }
    function A2(i) {
      return k(-1, i?.focus ?? r);
    }
    function R(i, u) {
      let T = u?.focus ?? r, I = t === "vertical" || t === "both", b = t === "horizontal" || t === "both";
      return i.key === "ArrowDown" && I ? (i.preventDefault(), y({ focus: T }), true) : i.key === "ArrowUp" && I ? (i.preventDefault(), A2({ focus: T }), true) : i.key === "ArrowRight" && b ? (i.preventDefault(), y({ focus: T }), true) : i.key === "ArrowLeft" && b ? (i.preventDefault(), A2({ focus: T }), true) : i.key === "Home" ? (i.preventDefault(), E2({ focus: T }), true) : i.key === "End" ? (i.preventDefault(), h({ focus: T }), true) : false;
    }
    function p(i) {
      let u = o, T = l.get().activeId, I = T ? u.findIndex((b) => b.id === T) : -1;
      if (o = [...i], T && P(T)) return g(T), T;
      if (I >= 0 && o.length > 0) {
        let b = Math.min(I, o.length - 1);
        for (let O = b; O < o.length; O += 1) {
          let D = o[O];
          if (D && !D.disabled) return S(D.id, false);
        }
        for (let O = b - 1; O >= 0; O -= 1) {
          let D = o[O];
          if (D && !D.disabled) return S(D.id, false);
        }
      }
      return S(oe2(o)?.id ?? null, false);
    }
    function s(i, u) {
      return i === null ? S(null, false) : P(i) ? S(i, u?.focus ?? false) : l.get().activeId;
    }
    function m(i, u) {
      return u ? (a.set(i, u), g(l.get().activeId)) : a.delete(i), () => {
        a.get(i) === u && a.delete(i);
      };
    }
    function d(i) {
      let u = l.get().activeId, I = !!o.find((f) => f.id === i)?.disabled, b = u ?? oe2(o)?.id ?? null;
      return { tabIndex: !I && b === i ? 0 : -1, "data-highlighted": !I && u === i ? "true" : void 0, "data-disabled": I ? "true" : void 0, "aria-disabled": I ? "true" : void 0, onFocus: () => {
        I || s(i, { focus: false });
      }, onKeyDown: (f) => {
        R(f);
      } };
    }
    return { getActiveId: () => l.get().activeId, setActiveId: s, setItems: p, getItems: () => o, registerItem: m, getItemElement: (i) => a.get(i) ?? null, getItemElements: () => o.map((i) => a.get(i.id)).filter((i) => !!(i && i.isConnected)), moveNext: y, movePrev: A2, moveFirst: E2, moveLast: h, handleKeyDown: R, getItemProps: d, subscribe(i) {
      return l.subscribe((u) => i(u.activeId));
    }, destroy() {
      a.clear(), l.destroy();
    } };
  }
  function ce2(e, t) {
    let n = [], r = /* @__PURE__ */ new Set();
    for (let o of e) r.has(o) || (r.add(o), n.push(o));
    return t === "single" ? n.slice(0, 1) : n;
  }
  function _e2(e, t) {
    if (e.length !== t.length) return false;
    for (let n = 0; n < e.length; n += 1) if (e[n] !== t[n]) return false;
    return true;
  }
  function ue(e = {}) {
    let t = e.mode ?? "single", n = e.allowEmpty ?? true, r = [...e.items ?? []], o = e.selected !== void 0 ? ce2(e.selected, t) : void 0, a = ce2(e.defaultSelected ?? [], t), c = o ?? a, l = N({ selected: c, anchorId: c[c.length - 1] ?? null });
    function g(d) {
      if (d) return d;
      let i = e.getOrderedIds?.();
      return i || r;
    }
    function v() {
      let d = e.getControlledSelected?.();
      return d !== void 0 ? ce2(d, t) : o;
    }
    function S() {
      return v() !== void 0;
    }
    function P() {
      let d = v();
      return d !== void 0 ? d : l.get().selected;
    }
    function k(d, i, u) {
      let T = ce2(d, t), I = P();
      return u !== void 0 && l.get().anchorId !== u && l.set({ anchorId: u }), _e2(I, T) ? I : (S() || l.set({ selected: T }), e.onChange?.(T, { ...i, anchorId: l.get().anchorId }), P());
    }
    function E2(d) {
      if (e.isItemDisabled?.(d)) return P();
      let i = P();
      return t === "single" ? k([d], { action: "select", itemId: d }, d) : i.includes(d) ? (l.set({ anchorId: d }), i) : k([...i, d], { action: "select", itemId: d }, d);
    }
    function h(d) {
      let i = P();
      if (!i.includes(d)) return i;
      let u = i.filter((T) => T !== d);
      return !n && u.length === 0 ? i : k(u, { action: "deselect", itemId: d });
    }
    function y(d) {
      if (e.isItemDisabled?.(d)) return P();
      let i = P();
      if (i.includes(d)) {
        let T = i.filter((I) => I !== d);
        return !n && T.length === 0 ? i : k(T, { action: "toggle", itemId: d }, T[T.length - 1] ?? null);
      }
      let u = t === "single" ? [d] : [...i, d];
      return k(u, { action: "toggle", itemId: d }, d);
    }
    function A2(d, i = {}) {
      if (e.isItemDisabled?.(d)) return P();
      if (t === "single") return E2(d);
      let u = g(i.items), T = u.indexOf(d);
      if (T === -1) return E2(d);
      let I = i.fromId ?? l.get().anchorId ?? P()[0] ?? d, b = u.indexOf(I);
      if (b === -1) return E2(d);
      let O = Math.min(b, T), D = Math.max(b, T), f = u.slice(O, D + 1).filter((C) => !e.isItemDisabled?.(C)), x = i.preserveExisting ? [...P(), ...f] : f;
      return k(x, { action: "range", itemId: d }, I);
    }
    function R(d) {
      let i = g(d).filter((T) => !e.isItemDisabled?.(T));
      if (i.length === 0) return P();
      let u = t === "single" ? [i[0]] : i;
      return k(u, { action: "select-all" }, u[0] ?? null);
    }
    function p(d) {
      let i = d.filter((u) => !e.isItemDisabled?.(u));
      return !n && i.length === 0 ? P() : k(i, { action: "replace" }, i[i.length - 1] ?? null);
    }
    function s() {
      return n ? k([], { action: "clear" }, null) : P();
    }
    function m(d) {
      o = d !== void 0 ? ce2(d, t) : void 0, o !== void 0 && l.set({ selected: o });
    }
    return { mode: t, isControlled: S, getSelected: P, getValue: () => P()[0] ?? null, getAnchorId: () => l.get().anchorId, isSelected: (d) => P().includes(d), setItems(d) {
      r = [...d];
    }, select: E2, deselect: h, toggle: y, selectRange: A2, selectAll: R, replace: p, clear: s, syncControlled: m, subscribe(d) {
      return l.subscribe((i, u) => {
        _e2(i.selected, u.selected) || d(i.selected);
      });
    }, destroy() {
      l.destroy();
    } };
  }
  var ft = /* @__PURE__ */ new Set(["?", "!", "@", "#", "$", "%", "^", "&", "*", "(", ")", "_", "+", "{", "}", "|", ":", '"', "<", ">", "~"]);
  function $e2(e) {
    if (e === "mac") return true;
    if (e === "other" || typeof navigator > "u") return false;
    let t = `${navigator.platform ?? ""} ${navigator.userAgent ?? ""}`;
    return /mac|iphone|ipad|ipod/i.test(t);
  }
  function je(e) {
    let t = e.trim().toLowerCase();
    switch (t) {
      case "esc":
      case "escape":
        return "escape";
      case "space":
      case "spacebar":
        return " ";
      case "enter":
      case "return":
        return "enter";
      case "up":
      case "arrowup":
        return "arrowup";
      case "down":
      case "arrowdown":
        return "arrowdown";
      case "left":
      case "arrowleft":
        return "arrowleft";
      case "right":
      case "arrowright":
        return "arrowright";
      default:
        return t;
    }
  }
  function Ue2(e) {
    let t = e.split("+").map((g) => g.trim()).filter((g) => g.length > 0), n = false, r = false, o = false, a = false, c = false, l = "";
    for (let g of t) {
      let v = g.toLowerCase();
      v === "mod" || v === "$mod" ? n = true : v === "ctrl" || v === "control" ? r = true : v === "meta" || v === "cmd" || v === "command" ? o = true : v === "alt" || v === "option" ? a = true : v === "shift" ? c = true : l = g;
    }
    return { key: je(l), mod: n, ctrl: r, meta: o, alt: a, shift: c, isShiftedSymbol: ft.has(l) };
  }
  function mt2(e, t, n) {
    if (je(e.key) !== t.key) return false;
    let o = t.ctrl || t.mod && !n, a = t.meta || t.mod && n;
    return !(e.ctrlKey !== o || e.metaKey !== a || e.altKey !== t.alt || !t.isShiftedSymbol && e.shiftKey !== t.shift);
  }
  function bt2(e = {}) {
    let t = e.target !== void 0 ? e.target : typeof document < "u" ? document : null, n = e.platform ?? "auto", r = e.capture ?? false, o = [], a = e.enabled ?? true, c = false, l = false;
    function g(E2) {
      if (!a || l || E2.defaultPrevented || G(E2)) return false;
      let h = $e2(n), y = Fe2(E2.target);
      for (let A2 of Array.from(o)) {
        let { binding: R, parsed: p } = A2;
        if (!(y && !R.allowInEditable) && !(R.when && !R.when()) && mt2(E2, p, h)) return R.preventDefault !== false && E2.preventDefault(), R.stopPropagation && E2.stopPropagation(), R.handler(E2), true;
      }
      return false;
    }
    let v = (E2) => {
      g(E2);
    };
    function S() {
      !t || c || l || (c = true, t.addEventListener("keydown", v, r));
    }
    function P() {
      !t || !c || (c = false, t.removeEventListener("keydown", v, r));
    }
    function k(E2) {
      let h = { binding: E2, parsed: Ue2(E2.combo) };
      return o.push(h), a && !l && S(), () => {
        let y = o.indexOf(h);
        y !== -1 && o.splice(y, 1), o.length === 0 && P();
      };
    }
    for (let E2 of e.bindings ?? []) k(E2);
    return { register: k, enable() {
      l || (a = true, o.length > 0 && S());
    }, disable() {
      a = false, P();
    }, isEnabled: () => a, handleKeyDown: g, getBindings: () => o.map((E2) => E2.binding), destroy() {
      l = true, a = false, P(), o.length = 0;
    } };
  }
  function ht2(e) {
    return e.trim().toLowerCase();
  }
  function St2(e) {
    if (e.length < 2) return false;
    let t = e[0];
    for (let n = 1; n < e.length; n += 1) if (e[n] !== t) return false;
    return true;
  }
  function xe2(e) {
    let t = e.timeoutMs ?? 500, n = e.normalize ?? ht2, r = "", o = false, a = null;
    function c() {
      a !== null && (clearTimeout(a), a = null);
    }
    function l() {
      c(), r = "";
    }
    function g() {
      c(), a = setTimeout(() => {
        r = "", a = null;
      }, t);
    }
    function v(P, k) {
      let E2 = e.getItems().filter((p) => !p.disabled);
      if (E2.length === 0) return null;
      let h = n(P);
      if (!h) return null;
      let y = e.getActiveId?.() ?? null, A2 = y ? E2.findIndex((p) => p.id === y) : -1, R = A2 === -1 ? 0 : k ? (A2 + 1) % E2.length : A2;
      for (let p = 0; p < E2.length; p += 1) {
        let s = E2[(R + p) % E2.length];
        if (s && n(s.label).startsWith(h)) return s;
      }
      return null;
    }
    function S(P) {
      if (o || G(P) || P.ctrlKey || P.metaKey || P.altKey) return null;
      let { key: k } = P;
      if (k.length !== 1 || k === " " && r.length === 0) return null;
      r += k, g();
      let E2 = v(r, r.length === 1);
      if (E2) return e.onMatch(E2, r), E2;
      if (St2(r)) {
        let h = r[0] ?? "", y = v(h, true);
        if (y) return e.onMatch(y, h), y;
      }
      return null;
    }
    return { handleKeyDown: S, onCompositionStart() {
      o = true, l();
    }, onCompositionEnd() {
      o = false;
    }, isComposing: () => o, getBuffer: () => r, reset: l, destroy() {
      o = false, l();
    } };
  }
  var Et2 = ee2({ name: "dialog", options: () => ({ label: "Dialog", title: "Confirm action", description: "", role: "dialog", defaultOpen: false, dismissOnEscape: true, dismissOnPointerOutside: true, closeOnApprove: true, closeOnReject: true, rejectPendingOnClose: true, triggerLabel: "Open dialog", approveLabel: "Approve", rejectLabel: "Reject", closeLabel: "Close" }), state: (e) => ({ open: e.open ?? e.defaultOpen, title: e.title, description: e.description, approvalStatus: "idle", activeApproval: null, pendingCount: 0 }), api: (e) => {
    let t = e.getOptions(), n = "programmatic", r = ae2({ fallbackElement: () => e.getSlotElement("trigger") }), o = Ae2({ container: () => e.getSlotElement("content"), autoFocus: true, containFocus: true }), a = Te2({ onRequest: (p) => {
      e.setState({ title: p.title, description: p.description ?? e.getOptions().description, approvalStatus: p.status, activeApproval: p, pendingCount: a.getPending().length });
    }, onResolve: (p) => {
      let s = a.getLatestPending();
      e.setState({ approvalStatus: s ? "pending" : p.status, activeApproval: s ?? p, pendingCount: a.getPending().length }), p.status === "approved" ? e.getOptions().onApprove?.(p) : p.status === "rejected" && e.getOptions().onReject?.(p);
    } }), c = se({ dismissOnEscape: t.dismissOnEscape, dismissOnPointerOutside: t.dismissOnPointerOutside, getBoundaryElements: () => [e.getSlotElement("content")], onDismiss: (p) => {
      P(p);
    } }), l = X({ value: t.open, defaultValue: t.defaultOpen, onChange: (p) => {
      e.getOptions().onOpenChange?.(p, n);
    } });
    function g(p, s) {
      if (p) {
        let m = typeof document < "u" ? document.activeElement : null, d = m instanceof HTMLElement && m !== document.body ? m : e.getSlotElement("trigger");
        r.capture(d), c.activate();
        let i = e.getSlotElement("content");
        i && (i.hidden = false, o.setContainer(i)), o.activate();
      } else {
        if (o.deactivate(), c.deactivate(), s !== "approve" && s !== "reject" && e.getOptions().rejectPendingOnClose) {
          let m = a.getLatestPending();
          m && a.reject(m.id, { resolvedBy: "user", note: `Dismissed via ${s}` });
        }
        r.restore({ fallback: e.getSlotElement("trigger") });
      }
    }
    function v(p, s) {
      let m = l.get();
      return m === p ? m : (n = s, l.set(p));
    }
    function S(p = "programmatic") {
      return v(true, p);
    }
    function P(p = "programmatic") {
      return v(false, p);
    }
    function k(p = "trigger") {
      return v(!l.get(), p);
    }
    function E2(p) {
      n = "programmatic", l.syncControlled(p);
    }
    function h(p) {
      let s = a.request(p);
      return S("approval-request"), s;
    }
    function y(p) {
      let s = a.approveLatest(p);
      return s && e.getOptions().closeOnApprove && a.getPending().length === 0 && P("approve"), s;
    }
    function A2(p) {
      let s = a.rejectLatest(p);
      return s && e.getOptions().closeOnReject && a.getPending().length === 0 && P("reject"), s;
    }
    l.get() && (c.activate(), o.activate());
    let R = l.subscribe((p) => {
      e.setState({ open: p }), g(p, n);
    });
    return e.onCleanup(() => {
      R(), o.destroy(), c.destroy(), r.destroy(), a.destroy(), l.destroy();
    }), { focusTrap: o, dismissable: c, focusRecovery: r, approvalGate: a, open: S, close: P, toggle: k, syncControlledOpen: E2, requestApproval: h, approve: y, reject: A2 };
  }, syncOptions: ({ options: e, prevOptions: t, api: n, setState: r }) => {
    e.open !== t.open && n.syncControlledOpen(e.open), e.title !== t.title && !n.approvalGate.getLatestPending() && r({ title: e.title }), e.description !== t.description && !n.approvalGate.getLatestPending() && r({ description: e.description });
  }, slots: { root: ({ state: e }) => ({ className: "tone-dialog", "data-state": e.open ? "open" : "closed", "data-approval-status": e.approvalStatus }), trigger: ({ id: e, state: t, options: n, api: r }) => ({ id: `${e}-trigger`, type: "button", className: "tone-btn tone-pressable", "aria-haspopup": "dialog", "aria-expanded": t.open ? "true" : "false", "aria-controls": `${e}-content`, "data-state": t.open ? "open" : "closed", textContent: n.triggerLabel, onClick: () => {
    r.open("trigger");
  } }), backdrop: ({ state: e, options: t, api: n }) => ({ className: "tone-dialog-backdrop", "data-state": e.open ? "open" : "closed", hidden: !e.open, onPointerDown: () => {
    t.dismissOnPointerOutside && n.close("pointer-outside");
  } }), content: ({ id: e, state: t, options: n, api: r }) => ({ id: `${e}-content`, role: n.role, className: "tone-dialog-content", tabIndex: -1, "aria-modal": "true", "aria-labelledby": `${e}-title`, "aria-describedby": `${e}-description`, "data-state": t.open ? "open" : "closed", "data-approval-status": t.approvalStatus, "data-tone-glass": "floating", hidden: !t.open, ref: (o) => {
    r.focusTrap.setContainer(o);
  } }), title: ({ id: e, state: t }) => ({ id: `${e}-title`, className: "tone-dialog-title", textContent: t.title }), description: ({ id: e, state: t }) => ({ id: `${e}-description`, className: "tone-dialog-description", textContent: t.description }), approve: ({ state: e, options: t, api: n }) => ({ type: "button", className: "tone-btn tone-pressable", "data-variant": "primary", "data-action": "approve", disabled: e.pendingCount === 0, textContent: t.approveLabel, onClick: () => {
    n.approve({ resolvedBy: "user" });
  } }), reject: ({ state: e, options: t, api: n }) => ({ type: "button", className: "tone-btn tone-pressable", "data-variant": "destructive", "data-action": "reject", disabled: e.pendingCount === 0, textContent: t.rejectLabel, onClick: () => {
    n.reject({ resolvedBy: "user" });
  } }), close: ({ options: e, api: t }) => ({ type: "button", className: "tone-btn tone-pressable", "data-variant": "ghost", "aria-label": e.closeLabel, textContent: e.closeLabel, onClick: () => {
    t.close("close-button");
  } }) }, agent: ({ getOptions: e, getState: t, api: n }) => ({ get label() {
    return e().label;
  }, getStatus: () => {
    let r = t();
    return r.open ? r.approvalStatus === "pending" ? "awaiting_approval" : "open" : "closed";
  }, getValue: () => ({ open: t().open, approvalStatus: t().approvalStatus, pendingCount: t().pendingCount, activeApprovalId: t().activeApproval?.id ?? null }), getDisplayValue: () => t().title, actions: { open: { description: "Open the dialog modal", risk: "safe", inputSchema: { type: "object", properties: {} }, execute: () => ({ open: n.open("agent") }) }, close: { description: "Close the dialog modal", risk: "safe", inputSchema: { type: "object", properties: {} }, execute: () => ({ open: n.close("agent") }) }, request_approval: { description: "Open the dialog with a human-in-the-loop approval request", risk: "safe", inputSchema: { type: "object", properties: { title: { type: "string" }, description: { type: "string" }, action: { type: "string" }, risk: { type: "string", enum: ["safe", "confirm", "destructive"] } }, required: ["title", "action"] }, execute: (r) => {
    let o = typeof r.title == "string" ? r.title : e().title, a = typeof r.description == "string" ? r.description : void 0, c = typeof r.action == "string" ? r.action : "confirm_action", l = r.risk === "safe" || r.risk === "confirm" || r.risk === "destructive" ? r.risk : "confirm", g = n.requestApproval({ title: o, description: a, action: c, risk: l });
    return { approvalId: g.record.id, status: g.record.status };
  } }, approve: { description: "Approve the active pending approval request in the dialog", risk: "confirm", inputSchema: { type: "object", properties: { note: { type: "string" } } }, execute: (r) => {
    let o = typeof r.note == "string" ? r.note : void 0, a = n.approve({ resolvedBy: "agent", note: o });
    return { approved: !!a, record: a };
  } }, reject: { description: "Reject the active pending approval request in the dialog", risk: "safe", inputSchema: { type: "object", properties: { note: { type: "string" } } }, execute: (r) => {
    let o = typeof r.note == "string" ? r.note : void 0, a = n.reject({ resolvedBy: "agent", note: o });
    return { rejected: !!a, record: a };
  } } } }) });
  function Rt2(e, t) {
    let n = t.trim().toLowerCase();
    return n ? e.filter((r) => !!(r.label.toLowerCase().includes(n) || r.value.toLowerCase().includes(n) || r.keywords?.some((o) => o.toLowerCase().includes(n)))) : e;
  }
  function Qe2(e) {
    return e.map((t) => ({ id: t.value, disabled: t.disabled }));
  }
  function It2(e) {
    return e.map((t) => ({ id: t.value, label: t.label, disabled: t.disabled }));
  }
  var Ie2 = { slot: "root", tag: "div", children: [{ slot: "trigger", tag: "button", children: [{ slot: "value", tag: "span" }] }, { slot: "clear", tag: "button" }, { slot: "content", tag: "div", children: [{ slot: "input", tag: "input" }, { slot: "list", tag: "div", repeat: { slot: "option", tag: "div", getItems: (e) => e.filteredOptions.map((t) => ({ key: t.value, params: { value: t.value }, label: t.label })) } }, { slot: "empty", tag: "div" }] }] };
  var Ce = ee2({ name: "picker", options: () => ({ label: "Picker", options: [], selectionMode: "single", defaultSelected: [], defaultOpen: false, placement: "bottom-start", placeholder: "Select an option...", searchPlaceholder: "Search options...", emptyMessage: "No matching options", closeOnSelect: true, typeaheadTimeoutMs: 500 }), state: (e) => {
    let t = e.selected ?? e.defaultSelected, n = t.find((r) => e.options.some((o) => o.value === r && !o.disabled)) ?? e.options.find((r) => !r.disabled)?.value ?? null;
    return { open: e.open ?? e.defaultOpen, query: "", selected: [...t], highlightedValue: n, options: [...e.options], filteredOptions: [...e.options], composing: false };
  }, api: (e) => {
    let t = e.getOptions(), n = (b) => `${e.id}-option-${b}`, r = (b) => {
      let O = e.getState().options.find((D) => D.value === b);
      return !O || !!O.disabled;
    }, o = ue({ mode: t.selectionMode, items: t.options.map((b) => b.value), defaultSelected: t.defaultSelected, selected: t.selected, isItemDisabled: r, onChange: (b) => {
      e.setState({ selected: [...o.getSelected()] }), e.getOptions().onSelectedChange?.(b);
    } }), a = de({ items: Qe2(e.getState().filteredOptions), initialActiveId: e.getState().highlightedValue, orientation: "vertical", loop: true, focusOnMove: true, onActiveChange: (b) => {
      e.setState({ highlightedValue: b });
    } }), c = xe2({ getItems: () => It2(e.getState().filteredOptions), getActiveId: () => a.getActiveId(), timeoutMs: t.typeaheadTimeoutMs, onMatch: (b) => {
      let O = l.isOpen() && typeof document < "u" && e.getSlotElement("list")?.contains(document.activeElement);
      a.setActiveId(b.id, { focus: !!O });
    } }), l = Pe({ id: e.id, defaultOpen: t.defaultOpen, open: t.open, placement: t.placement, haspopup: "listbox", shouldDismiss: (b, O) => !c.isComposing() && !e.getState().composing && !G(O), onOpenChange: (b, O) => {
      if (e.setState({ open: b }), b) {
        let D = o.getValue() ?? e.getState().filteredOptions.find((f) => !f.disabled)?.value ?? null;
        D && e.getState().filteredOptions.some((f) => f.value === D && !f.disabled) && a.setActiveId(D, { focus: false });
      } else c.reset();
      e.getOptions().onOpenChange?.(b, O);
    } }), g = l.subscribe((b) => {
      e.setState({ open: b });
    }), v = o.subscribe((b) => {
      e.setState({ selected: [...b] });
    }), S = a.subscribe((b) => {
      e.setState({ highlightedValue: b });
    });
    e.onCleanup(() => {
      g(), v(), S(), l.destroy(), a.destroy(), c.destroy(), o.destroy();
    });
    function P(b, O) {
      let D = e.getState().filteredOptions, f = a.getActiveId(), x = f ? a.getItemElement(f) : null, C = typeof document < "u" && x !== null && document.activeElement === x, M = f ? D.findIndex((B) => B.value === f) : -1, L = Rt2(b, O);
      o.setItems(b.map((B) => B.value));
      let _ = a.setItems(Qe2(L));
      if (e.setState({ options: b, query: O, filteredOptions: L, highlightedValue: _ }), C && f && !L.some((B) => B.value === f)) {
        let B = L.map((K) => a.getItemElement(K.value)).filter((K) => !!(K && K.isConnected));
        l.focusRecovery.recoverFromRemoval({ items: B, removedIndex: Math.max(0, M), container: e.getSlotElement("input") ?? e.getSlotElement("list") });
      }
    }
    function k(b = "programmatic") {
      return l.open(b);
    }
    function E2(b = "programmatic") {
      return l.close(b);
    }
    function h(b = "trigger") {
      return l.toggle(b);
    }
    function y(b) {
      P(e.getState().options, b), e.getOptions().onQueryChange?.(b);
    }
    function A2(b, O = "selection") {
      if (r(b)) return o.getSelected();
      let D = o.select(b);
      return e.setState({ selected: [...o.getSelected()] }), o.mode === "single" && e.getOptions().closeOnSelect && l.close(O), D;
    }
    function R(b) {
      let O = o.deselect(b);
      return e.setState({ selected: [...o.getSelected()] }), O;
    }
    function p(b) {
      if (r(b)) return o.getSelected();
      let O = o.toggle(b);
      return e.setState({ selected: [...o.getSelected()] }), o.mode === "single" && e.getOptions().closeOnSelect && O.length > 0 && l.close("selection"), O;
    }
    function s() {
      o.clear(), y(""), e.setState({ selected: [...o.getSelected()] });
    }
    function m(b, O) {
      return a.setActiveId(b, O);
    }
    function d() {
      let b = a.getActiveId();
      return b ? o.mode === "multiple" ? p(b) : A2(b, "selection") : o.getSelected();
    }
    function i(b) {
      P([...b], e.getState().query);
    }
    function u() {
      return e.getState().filteredOptions;
    }
    function T() {
      let b = new Set(o.getSelected());
      return e.getState().options.filter((O) => b.has(O.value));
    }
    function I() {
      let b = T();
      return b.length === 0 ? e.getOptions().placeholder : b.map((O) => O.label).join(", ");
    }
    return { popup: l, dismissable: l.dismissable, focusRecovery: l.focusRecovery, rovingFocus: a, typeahead: c, selection: o, open: k, close: E2, toggle: h, setQuery: y, select: A2, deselect: R, toggleValue: p, clear: s, highlight: m, moveNext: (b) => a.moveNext(b), movePrev: (b) => a.movePrev(b), moveFirst: (b) => a.moveFirst(b), moveLast: (b) => a.moveLast(b), selectHighlighted: d, setOptions: i, getFilteredOptions: u, getSelectedOptions: T, getDisplayValue: I, getOptionDomId: n };
  }, syncOptions: ({ options: e, prevOptions: t, api: n }) => {
    e.selected !== t.selected && n.selection.syncControlled(e.selected), e.open !== t.open && n.popup.syncControlled(e.open), e.options !== t.options && n.setOptions(e.options);
  }, slots: { root: ({ state: e, options: t }) => ({ className: "tone-picker", "data-state": e.open ? "open" : "closed", "data-selection-mode": t.selectionMode }), trigger: ({ state: e, options: t, api: n }) => {
    let r = n.popup.getTriggerProps(), o = e.open && e.highlightedValue ? n.getOptionDomId(e.highlightedValue) : void 0;
    return { ...r, type: "button", role: "combobox", className: "tone-select-trigger tone-pressable", "aria-label": t.label, "aria-activedescendant": o, ref: (a) => {
      n.popup.setTriggerElement(a);
    }, onCompositionStart: () => {
      n.typeahead.onCompositionStart();
    }, onCompositionEnd: () => {
      n.typeahead.onCompositionEnd();
    }, onKeyDown: (a) => {
      if (!(n.typeahead.isComposing() || G(a))) {
        if (a.key === "ArrowDown") {
          a.preventDefault(), e.open ? n.moveNext({ focus: false }) : (n.open("trigger"), n.moveFirst({ focus: false }));
          return;
        }
        if (a.key === "ArrowUp") {
          a.preventDefault(), e.open ? n.movePrev({ focus: false }) : (n.open("trigger"), n.moveLast({ focus: false }));
          return;
        }
        if (a.key === "Home" && e.open) {
          a.preventDefault(), n.moveFirst({ focus: false });
          return;
        }
        if (a.key === "End" && e.open) {
          a.preventDefault(), n.moveLast({ focus: false });
          return;
        }
        if (a.key === "Enter") {
          a.preventDefault(), e.open ? n.selectHighlighted() : n.open("trigger");
          return;
        }
        if (a.key === " " && n.typeahead.getBuffer().length === 0) {
          a.preventDefault(), n.toggle("trigger");
          return;
        }
        n.typeahead.handleKeyDown(a);
      }
    } };
  }, value: ({ state: e, api: t }) => ({ className: "tone-picker-value", "data-placeholder": e.selected.length === 0 ? "true" : void 0, textContent: t.getDisplayValue() }), clear: ({ state: e, api: t }) => ({ type: "button", className: "tone-btn tone-pressable", "data-variant": "ghost", "data-size": "xs", "aria-label": "Clear selection", hidden: e.selected.length === 0 && e.query.length === 0, textContent: "Clear", onClick: (n) => {
    n.stopPropagation(), t.clear();
  } }), content: ({ api: e }) => ({ ...e.popup.getContentProps(), className: "tone-popover-content tone-select-content", "data-tone-glass": "floating", ref: (n) => {
    e.popup.setContentElement(n);
  } }), input: ({ state: e, options: t, api: n }) => ({ type: "search", role: "searchbox", className: "tone-input", value: e.query, placeholder: t.searchPlaceholder, "aria-label": `Search ${t.label}`, "aria-controls": `${n.popup.contentId}-list`, "aria-activedescendant": e.highlightedValue ? n.getOptionDomId(e.highlightedValue) : void 0, onCompositionStart: () => {
    n.typeahead.onCompositionStart();
  }, onCompositionEnd: () => {
    n.typeahead.onCompositionEnd();
  }, onInput: (r) => {
    let o = r.currentTarget ?? r.target;
    o && n.setQuery(o.value);
  }, onKeyDown: (r) => {
    if (!(n.typeahead.isComposing() || G(r))) {
      if (r.key === "ArrowDown" || r.key === "ArrowUp" || r.key === "Home" || r.key === "End") {
        n.rovingFocus.handleKeyDown(r, { focus: false });
        return;
      }
      r.key === "Enter" && (r.preventDefault(), n.selectHighlighted());
    }
  } }), list: ({ options: e, api: t }) => ({ id: `${t.popup.contentId}-list`, role: "listbox", className: "tone-picker-list", "aria-label": e.label, "aria-multiselectable": e.selectionMode === "multiple" ? "true" : void 0, onCompositionStart: () => {
    t.typeahead.onCompositionStart();
  }, onCompositionEnd: () => {
    t.typeahead.onCompositionEnd();
  }, onKeyDown: (n) => {
    if (!(t.typeahead.isComposing() || G(n)) && !t.rovingFocus.handleKeyDown(n, { focus: true })) {
      if (n.key === "Enter" || n.key === " " && t.typeahead.getBuffer().length === 0) {
        n.preventDefault(), t.selectHighlighted();
        return;
      }
      t.typeahead.handleKeyDown(n);
    }
  } }), option: ({ state: e, api: t }, n) => {
    let r = e.options.find((l) => l.value === n.value), o = !r || !!r.disabled, a = t.selection.isSelected(n.value), c = t.rovingFocus.getItemProps(n.value);
    return { id: t.getOptionDomId(n.value), role: "option", className: "tone-select-item", tabIndex: c.tabIndex, "aria-selected": a ? "true" : "false", "aria-disabled": o ? "true" : void 0, "data-value": n.value, "data-state": a ? "checked" : "unchecked", "data-highlighted": c["data-highlighted"], "data-disabled": o ? "true" : void 0, textContent: r?.label ?? n.value, ref: (l) => {
      t.rovingFocus.registerItem(n.value, l);
    }, onFocus: c.onFocus, onPointerEnter: () => {
      o || t.highlight(n.value, { focus: false });
    }, onClick: () => {
      o || (t.selection.mode === "multiple" ? t.toggleValue(n.value) : t.select(n.value, "selection"));
    } };
  }, empty: ({ state: e, options: t }) => ({ role: "status", className: "tone-picker-empty", hidden: e.filteredOptions.length > 0, "data-state": e.filteredOptions.length === 0 ? "visible" : "hidden", textContent: t.emptyMessage }) }, agent: ({ getOptions: e, getState: t, api: n }) => ({ get label() {
    return e().label;
  }, getStatus: () => t().open ? "open" : "closed", getValue: () => {
    let r = n.selection.getSelected();
    return e().selectionMode === "multiple" ? [...r] : r[0] ?? null;
  }, getDisplayValue: () => n.getDisplayValue(), getOptions: () => {
    let r = t();
    return r.filteredOptions.map((o) => ({ value: o.value, label: o.label, disabled: o.disabled, selected: n.selection.isSelected(o.value), highlighted: r.highlightedValue === o.value }));
  }, actions: { open: { description: "Open the picker popup surface", risk: "safe", inputSchema: { type: "object", properties: {} }, execute: () => ({ open: n.open("agent") }) }, close: { description: "Close the picker popup surface", risk: "safe", inputSchema: { type: "object", properties: {} }, execute: () => ({ open: n.close("agent") }) }, search: { description: "Filter available picker options by search query", risk: "safe", inputSchema: { type: "object", properties: { query: { type: "string", description: "Search filter string" } }, required: ["query"] }, execute: (r) => {
    let o = typeof r.query == "string" ? r.query : "";
    return n.setQuery(o), { query: o, matchCount: n.getFilteredOptions().length };
  } }, select: { description: "Select a picker option by value", risk: "safe", inputSchema: { type: "object", properties: { value: { type: "string", description: "Option value to select" } }, required: ["value"] }, execute: (r) => {
    let o = typeof r.value == "string" ? r.value : "";
    return { selected: [...n.select(o, "agent")], displayValue: n.getDisplayValue() };
  } }, toggle: { description: "Toggle a picker option by value", risk: "safe", inputSchema: { type: "object", properties: { value: { type: "string", description: "Option value to toggle" } }, required: ["value"] }, execute: (r) => {
    let o = typeof r.value == "string" ? r.value : "";
    return { selected: [...n.toggleValue(o)], displayValue: n.getDisplayValue() };
  } }, clear: { description: "Clear all selected values and search query", risk: "confirm", inputSchema: { type: "object", properties: {} }, execute: () => (n.clear(), { selected: [], query: "" }) } } }) });
  function ke(e) {
    return e.find((t) => !t.disabled)?.value ?? null;
  }
  var Mt2 = ee2({ name: "tabs", options: () => ({ label: "Tabs", tabs: [], orientation: "horizontal", activationMode: "automatic", loop: true }), state: (e) => {
    let t = e.value ?? e.defaultValue ?? ke(e.tabs);
    return { value: t, highlightedValue: t, tabs: [...e.tabs], orientation: e.orientation };
  }, api: (e) => {
    let t = e.getOptions(), n = t.value ?? t.defaultValue ?? ke(t.tabs), r = (h) => `${e.id}-tab-${h}`, o = (h) => `${e.id}-panel-${h}`, a = (h) => {
      let y = e.getState().tabs.find((A2) => A2.value === h);
      return !y || !!y.disabled;
    }, c = X({ value: t.value, defaultValue: n, onChange: (h) => {
      h !== null && e.getOptions().onValueChange?.(h);
    } }), l = ue({ mode: "single", allowEmpty: false, items: t.tabs.map((h) => h.value), defaultSelected: n ? [n] : [], selected: t.value !== void 0 ? [t.value] : void 0, isItemDisabled: a }), g = de({ items: t.tabs.map((h) => ({ id: h.value, disabled: h.disabled })), initialActiveId: n, orientation: t.orientation, loop: t.loop, focusOnMove: true, onActiveChange: (h) => {
      e.setState({ highlightedValue: h });
    } });
    function v(h) {
      if (a(h)) return c.get();
      l.select(h);
      let y = c.set(h);
      return y !== null && (g.setActiveId(y, { focus: false }), e.setState({ value: y, highlightedValue: g.getActiveId() })), y;
    }
    function S(h) {
      return h && e.getOptions().activationMode === "automatic" && v(h), h;
    }
    let P = c.subscribe((h) => {
      h !== null && (l.syncControlled(c.isControlled() ? [h] : void 0), c.isControlled() || l.select(h), g.setActiveId(h, { focus: false })), e.setState({ value: h });
    }), k = g.subscribe((h) => {
      e.setState({ highlightedValue: h });
    });
    e.onCleanup(() => {
      P(), k(), c.destroy(), l.destroy(), g.destroy();
    });
    function E2(h) {
      let y = [...h];
      l.setItems(y.map((m) => m.value));
      let A2 = g.setItems(y.map((m) => ({ id: m.value, disabled: m.disabled }))), R = c.get(), p = R !== null && y.some((m) => m.value === R && !m.disabled), s = p ? R : ke(y);
      !p && s !== null && (c.set(s), l.select(s)), e.setState({ tabs: y, value: c.get(), highlightedValue: A2 });
    }
    return { rovingFocus: g, selection: l, controllable: c, select: v, moveNext: (h) => S(g.moveNext(h)), movePrev: (h) => S(g.movePrev(h)), moveFirst: (h) => S(g.moveFirst(h)), moveLast: (h) => S(g.moveLast(h)), setTabs: E2, getTabDomId: r, getPanelDomId: o };
  }, syncOptions: ({ options: e, prevOptions: t, api: n, setState: r }) => {
    e.tabs !== t.tabs && n.setTabs(e.tabs), e.value !== t.value && (n.controllable.syncControlled(e.value), n.selection.syncControlled(e.value !== void 0 ? [e.value] : void 0), e.value !== void 0 && (n.rovingFocus.setActiveId(e.value, { focus: false }), r({ value: e.value, highlightedValue: e.value }))), e.orientation !== t.orientation && r({ orientation: e.orientation });
  }, slots: { root: ({ state: e }) => ({ className: "tone-tabs", "data-orientation": e.orientation, "data-value": e.value ?? void 0 }), list: ({ state: e, options: t }) => ({ role: "tablist", className: "tone-tabs-list", "aria-label": t.label, "aria-orientation": e.orientation, "data-orientation": e.orientation }), tab: ({ state: e, options: t, api: n }, r) => {
    let o = e.tabs.find((g) => g.value === r.value), a = !o || !!o.disabled, c = e.value === r.value, l = n.rovingFocus.getItemProps(r.value);
    return { id: n.getTabDomId(r.value), type: "button", role: "tab", className: "tone-tabs-trigger tone-pressable", tabIndex: l.tabIndex, disabled: a, "aria-selected": c ? "true" : "false", "aria-controls": n.getPanelDomId(r.value), "aria-disabled": a ? "true" : void 0, "data-value": r.value, "data-state": c ? "active" : "inactive", "data-highlighted": l["data-highlighted"], "data-disabled": a ? "true" : void 0, textContent: o?.label ?? r.value, ref: (g) => {
      n.rovingFocus.registerItem(r.value, g);
    }, onFocus: () => {
      l.onFocus();
    }, onClick: () => {
      a || n.select(r.value);
    }, onKeyDown: (g) => {
      if (n.rovingFocus.handleKeyDown(g, { focus: true })) {
        if (t.activationMode === "automatic") {
          let S = n.rovingFocus.getActiveId();
          S && n.select(S);
        }
        return;
      }
      (g.key === "Enter" || g.key === " ") && (g.preventDefault(), a || n.select(r.value));
    } };
  }, panels: () => ({ className: "tone-tabs-panels" }), panel: ({ state: e, api: t }, n) => {
    let r = e.tabs.find((a) => a.value === n.value), o = e.value === n.value;
    return { id: t.getPanelDomId(n.value), role: "tabpanel", className: "tone-tabs-panel", tabIndex: o ? 0 : -1, "aria-labelledby": t.getTabDomId(n.value), "data-value": n.value, "data-state": o ? "active" : "inactive", hidden: !o, textContent: r?.content ?? "" };
  } }, agent: ({ getOptions: e, getState: t, api: n }) => ({ get label() {
    return e().label;
  }, getStatus: () => t().value ? "active" : "empty", getValue: () => t().value, getDisplayValue: () => {
    let r = t().value;
    return t().tabs.find((a) => a.value === r)?.label ?? "";
  }, getOptions: () => {
    let r = t();
    return r.tabs.map((o) => ({ value: o.value, label: o.label, disabled: o.disabled, selected: r.value === o.value, highlighted: r.highlightedValue === o.value }));
  }, actions: { select_tab: { description: "Activate a tab by its value", risk: "safe", inputSchema: { type: "object", properties: { value: { type: "string", description: "Tab value to activate" } }, required: ["value"] }, execute: (r) => {
    let o = typeof r.value == "string" ? r.value : "";
    return { value: n.select(o) };
  } }, next_tab: { description: "Move to and activate the next enabled tab", risk: "safe", inputSchema: { type: "object", properties: {} }, execute: () => {
    let r = n.rovingFocus.moveNext({ focus: false });
    return r && n.select(r), { value: t().value };
  } }, prev_tab: { description: "Move to and activate the previous enabled tab", risk: "safe", inputSchema: { type: "object", properties: {} }, execute: () => {
    let r = n.rovingFocus.movePrev({ focus: false });
    return r && n.select(r), { value: t().value };
  } } } }) });
  var Lt2 = [{ prop: "onClick", domEvent: "click" }, { prop: "onKeyDown", domEvent: "keydown" }, { prop: "onKeyUp", domEvent: "keyup" }, { prop: "onInput", domEvent: "input" }, { prop: "onChange", domEvent: "change" }, { prop: "onFocus", domEvent: "focus" }, { prop: "onBlur", domEvent: "blur" }, { prop: "onPointerDown", domEvent: "pointerdown" }, { prop: "onPointerMove", domEvent: "pointermove" }, { prop: "onPointerUp", domEvent: "pointerup" }, { prop: "onPointerEnter", domEvent: "pointerenter" }, { prop: "onCompositionStart", domEvent: "compositionstart" }, { prop: "onCompositionEnd", domEvent: "compositionend" }];
  function ze2(e) {
    let t = [];
    for (let { prop: n, domEvent: r } of Lt2) {
      let o = (a) => {
        let c = e.latestProps[n];
        c?.(a);
      };
      e.element.addEventListener(r, o), t.push({ domEvent: r, listener: o });
    }
    return () => {
      for (let { domEvent: n, listener: r } of t) e.element.removeEventListener(n, r);
    };
  }
  function We2(e, t, n) {
    let r = e.element;
    e.latestProps = t, t.id !== void 0 && (r.id = t.id), t.role !== void 0 ? r.setAttribute("role", t.role) : r.removeAttribute("role");
    let o = Ve(t.className, e.extraClassName);
    if (r.className !== o && (r.className = o), t.style) for (let [c, l] of Object.entries(t.style)) l !== void 0 && (c.startsWith("--") ? r.style.setProperty(c, String(l)) : r.style[c] = String(l));
    if (t.tabIndex !== void 0 && (r.tabIndex = t.tabIndex, r.setAttribute("tabindex", String(t.tabIndex))), r.hidden = !!t.hidden, "disabled" in r && (r.disabled = !!t.disabled), t.type !== void 0 && "type" in r && r.setAttribute("type", t.type), t.placeholder !== void 0 && "placeholder" in r && (r.placeholder = t.placeholder), t.value !== void 0 && "value" in r) {
      let c = r;
      c.value !== t.value && (c.value = t.value);
    }
    let a = /* @__PURE__ */ new Set();
    for (let [c, l] of Object.entries(t)) {
      if (!c.startsWith("data-") && !c.startsWith("aria-") || l === void 0 || l === false) continue;
      let g = l === true ? "true" : String(l);
      a.add(c), r.getAttribute(c) !== g && r.setAttribute(c, g);
    }
    for (let c of e.managedDynamicAttrs) a.has(c) || r.removeAttribute(c);
    if (e.managedDynamicAttrs = a, !e.hasElementChildren) {
      let c = e.explicitText ?? t.textContent ?? n;
      c !== void 0 && r.textContent !== c && (r.textContent = c);
    }
  }
  function Ft2(e, t, n) {
    let r = t.ownerDocument ?? document, o = e.create(n.options), a = [], c = /* @__PURE__ */ new Map(), l = [];
    function g(y) {
      let A2 = r.createElement(y.tag), R = !!(y.children && y.children.length > 0 || y.repeat), p = { element: A2, slot: y.slot, extraClassName: y.className, explicitText: y.text, hasElementChildren: R, latestProps: {}, managedDynamicAttrs: /* @__PURE__ */ new Set(), unbindEvents: () => {
      } };
      if (p.unbindEvents = ze2(p), a.push(p), c.set(y.slot, A2), y.children) for (let s of y.children) A2.appendChild(g(s));
      return y.repeat && l.push({ parentElement: A2, config: y.repeat, itemRecords: /* @__PURE__ */ new Map() }), A2;
    }
    let v = g(n.tree);
    t.appendChild(v);
    for (let y of a) o.getSlotProps(y.slot).ref?.(y.element);
    function S() {
      let y = o.getState();
      for (let A2 of l) {
        let R = A2.config.getItems(y, o.api), p = new Set(R.map((s) => s.key));
        for (let [s, m] of Array.from(A2.itemRecords.entries())) p.has(s) || (m.latestProps.ref?.(null), m.unbindEvents(), m.element.remove(), A2.itemRecords.delete(s));
        R.forEach((s, m) => {
          let d = A2.itemRecords.get(s.key), i = o.getSlotProps(A2.config.slot, s.params);
          d || (d = { element: r.createElement(A2.config.tag), slot: A2.config.slot, extraClassName: A2.config.className, hasElementChildren: false, latestProps: i, managedDynamicAttrs: /* @__PURE__ */ new Set(), unbindEvents: () => {
          } }, d.unbindEvents = ze2(d), A2.itemRecords.set(s.key, d)), We2(d, i, s.label), i.ref?.(d.element);
          let u = A2.parentElement.children[m] ?? null;
          u !== d.element && A2.parentElement.insertBefore(d.element, u);
        });
      }
    }
    function P() {
      if (!o.isDestroyed()) {
        for (let y of a) {
          let A2 = o.getSlotProps(y.slot);
          We2(y, A2);
        }
        S();
      }
    }
    P();
    let k = o.subscribe(() => {
      P();
    }), E2 = n.agent ? n.agent.attach(o, { ref: n.agentRef, label: n.agentLabel, framework: "vanilla", getRootElement: () => v }) : null, h = false;
    return { instance: o, root: v, getElement(y) {
      return c.get(y) ?? null;
    }, getRepeatedElements(y) {
      let A2 = [];
      for (let R of l) if (R.config.slot === y) for (let p of R.itemRecords.values()) A2.push(p.element);
      return A2;
    }, sync: P, destroy() {
      if (!h) {
        h = true, E2?.(), k();
        for (let y of l) {
          for (let A2 of y.itemRecords.values()) A2.latestProps.ref?.(null), A2.unbindEvents(), A2.element.remove();
          y.itemRecords.clear();
        }
        for (let y of a) y.latestProps.ref?.(null), y.unbindEvents();
        o.destroy(), v.remove();
      }
    } };
  }
  function no2(e, t = {}) {
    let { agent: n, agentRef: r, agentLabel: o, ...a } = t;
    return Ft2(Ce, e, { options: a, tree: Ie2, agent: n, agentRef: r, agentLabel: o });
  }

  // adapters/shared/tone-ui.js
  var transitions = /* @__PURE__ */ new WeakMap();
  function enter(node, y = 6, duration = 180) {
    transitions.get(node)?.cancel();
    transitions.delete(node);
    node.hidden = false;
    node.inert = false;
    if (Ae() !== "normal") {
      node.style.removeProperty("transform");
      node.style.removeProperty("opacity");
      return;
    }
    const handle = yr(node, { y, duration, scale: 1 });
    transitions.set(node, handle);
    handle.finished.then(() => {
      if (transitions.get(node) !== handle) return;
      transitions.delete(node);
      node.style.removeProperty("transform");
      node.style.removeProperty("opacity");
    });
  }
  function exit(node, done) {
    transitions.get(node)?.cancel();
    node.inert = true;
    const hide = () => {
      node.hidden = true;
      node.style.removeProperty("transform");
      node.style.removeProperty("opacity");
      transitions.delete(node);
      done?.();
    };
    if (Ae() !== "normal") return hide();
    const handle = at(node, { duration: 120, to: { opacity: 0, transform: "scale(.99)" } });
    transitions.set(node, handle);
    handle.finished.then(() => {
      if (transitions.get(node) === handle) hide();
    });
  }
  function control(node) {
    const c = node.classList;
    if (c.contains("button") || c.contains("tx-option")) {
      c.add("tone-btn");
      node.dataset.variant = c.contains("primary") || c.contains("is-allow") ? "primary" : "secondary";
      node.dataset.size = c.contains("small") || c.contains("tx-option") ? "sm" : "md";
    } else if (c.contains("icon-button") || c.contains("tx-action")) {
      c.add("tone-btn");
      node.dataset.variant = "ghost";
      node.dataset.size = "icon";
    } else if (c.contains("badge")) c.add("tone-badge");
    else if (c.contains("row-button") || c.contains("attach-menu-item")) c.add("tone-menu-item");
    else if (c.contains("attach-menu")) c.add("tone-popover-content");
    else if (c.contains("card") || c.contains("tx-permission") || c.contains("tx-plan")) c.add("tone-card");
    else if (c.contains("input") || node.matches("input[type=search],input[type=text]")) {
      c.add(node.localName === "textarea" ? "tone-textarea" : "tone-input");
      node.dataset.size = "sm";
    } else if (c.contains("switch-track")) {
      c.add("tone-switch");
      const thumb = document.createElement("span");
      thumb.className = "tone-switch-thumb";
      node.replaceChildren(thumb);
    }
    return node;
  }
  function init() {
    document.documentElement.dataset.toneVersion = xa.version;
    document.querySelectorAll(".button,.icon-button,.card,.input,.switch-track,.badge,input[type=text]").forEach(control);
    document.querySelectorAll(".segments").forEach((el) => {
      el.classList.add("tone-segmented");
      el.querySelectorAll("label").forEach((label) => label.classList.add("tone-segmented-item"));
    });
    document.querySelectorAll("#send,#pickElement,#attach,#historyButton,#newChat,#settings,#theme,#openAgent").forEach((el) => gr(el, { scale: 0.93 }));
  }
  var pickers = /* @__PURE__ */ new WeakMap();
  var tr2 = (zh, en2, value) => (document.documentElement.lang === "en" ? en2 : zh).replace("{0}", () => value);
  function syncSelect(select) {
    const picker = pickers.get(select);
    if (!picker) return;
    const options = Array.from(select.options, (o) => ({ label: o.label, value: `v:${o.value}`, disabled: o.disabled }));
    const signature = JSON.stringify([options, select.value, select.disabled]);
    if (signature === picker.signature) return;
    picker.signature = signature;
    if (picker.instance.getState().open) picker.instance.api.close();
    picker.instance.updateOptions({ options, selected: options.length ? [`v:${select.value}`] : [] });
    picker.getElement("trigger").disabled = select.disabled;
    picker.getElement("trigger").title = select.selectedOptions[0]?.label ?? "";
  }
  function bindSelect(select) {
    const previous = pickers.get(select);
    if (previous) {
      for (const field of previous.fields) field.htmlFor = select.id;
      const content2 = previous.getElement("content");
      previous.destroy();
      content2.remove();
      previous.host.remove();
    }
    const host = document.createElement("span");
    host.className = "picker-host";
    host.dataset.select = select.id;
    const label = select.getAttribute("aria-label") || select.labels[0]?.querySelector(".row-title,span")?.textContent.trim() || select.id;
    const picker = no2(host, {
      id: `picker-${select.id}`,
      label,
      selected: [],
      placeholder: tr2("\u8BF7\u9009\u62E9", "Select"),
      searchPlaceholder: tr2("\u641C\u7D22\u9009\u9879", "Search options"),
      emptyMessage: tr2("\u6CA1\u6709\u5339\u914D\u7684\u9009\u9879", "No matches"),
      onSelectedChange: ([value]) => {
        if (!value || select.disabled || select.value === value.slice(2)) return;
        select.value = value.slice(2);
        select.dispatchEvent(new Event("change", { bubbles: true }));
      },
      onOpenChange(open) {
        if (!open) {
          picker.instance.api.setQuery("");
          return;
        }
        const width = trigger.getBoundingClientRect().width;
        content.style.minWidth = `${Math.max(160, width)}px`;
        picker.instance.api.popup.updatePosition();
        enter(content, 3, 120);
        if (!search.hidden) search.focus({ preventScroll: true });
        reveal();
      }
    });
    const trigger = picker.getElement("trigger"), content = picker.getElement("content"), search = picker.getElement("input");
    const reveal = () => content.querySelector("[data-highlighted=true]")?.scrollIntoView({ block: "nearest" });
    const parent = select.parentElement;
    const wrapper = parent.classList.contains("select") ? parent : select;
    picker.instance.subscribe(() => {
      search.hidden = select.options.length < 8;
      search.setAttribute("aria-label", tr2("\u641C\u7D22{0}", "Search {0}", label));
      trigger.disabled = select.disabled;
    });
    picker.getElement("clear").remove();
    document.body.append(content);
    picker.host = host;
    picker.fields = [...select.labels];
    for (const field of picker.fields) field.htmlFor = trigger.id;
    select.hidden = true;
    wrapper.after(host);
    if (wrapper !== select) wrapper.hidden = true;
    for (const node of [trigger, content]) node.addEventListener("keydown", (event) => {
      if (event.key === "Tab") picker.instance.api.close();
      else if (["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) reveal();
    });
    if (!previous) select.addEventListener("change", () => syncSelect(select));
    pickers.set(select, picker);
    syncSelect(select);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
  return __toCommonJS(tone_ui_exports);
})();
