(() => {
  // adapters/shared/overlay-controller.js
  var visualMessage = "emao_overlay_action";
  var synchronizedActions = /* @__PURE__ */ new Set(["click", "hover", "fill", "type", "insert_text", "clear", "select", "check", "download"]);
  function notifyVisual(a, element) {
    if (!a.overlayToken) return;
    const rect = element?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return;
    let box = { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, w = window;
    while (w !== w.top) {
      const owner = w.frameElement;
      if (!owner) break;
      const b = owner.getBoundingClientRect();
      const sx = b.width / (owner.offsetWidth || b.width || 1), sy = b.height / (owner.offsetHeight || b.height || 1);
      box = {
        x: b.x + (box.x + owner.clientLeft) * sx,
        y: b.y + (box.y + owner.clientTop) * sy,
        width: box.width * sx,
        height: box.height * sy
      };
      w = w.parent;
    }
    const top = w === w.top;
    if (!top) box = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const wait = synchronizedActions.has(a.action) && a.overlayMotion !== "off" && !document.hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const api = globalThis.browser ?? globalThis.chrome;
    const sent = api.runtime.sendMessage({ type: visualMessage, token: a.overlayToken, top, point, box, wait });
    if (!wait) {
      void sent.catch(() => {
      });
      return;
    }
    return sent.catch(() => false).then((ready) => {
      if (ready !== true) throw Error("\u64CD\u4F5C\u5DF2\u53D6\u6D88\u3002");
      const current = element.getBoundingClientRect();
      if (!element.isConnected || Math.hypot(
        current.x + current.width / 2 - rect.x - rect.width / 2,
        current.y + current.height / 2 - rect.y - rect.height / 2
      ) > 3) throw Error("STALE_TARGET\uFF1A\u6307\u9488\u79FB\u52A8\u671F\u95F4\u76EE\u6807\u4F4D\u7F6E\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u89C2\u5BDF\u3002");
    });
  }

  // adapters/shared/page-tools.js
  (() => {
    if (globalThis.__EMAO_PAGE_TOOLS__) return;
    const refs = /* @__PURE__ */ new Map(), elementRefs = /* @__PURE__ */ new WeakMap(), nativeOperations = /* @__PURE__ */ new Map(), frameOperations = /* @__PURE__ */ new Map();
    let sequence = 0;
    const ax = globalThis.EmaoA11y;
    if (!ax) throw Error("ACCESSIBILITY_ASSET_MISSING\uFF1A\u8BF7\u8FD0\u884C npm run build\u3002");
    const doc = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join("");
    const clean = (s, n = 180) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);
    const parent = (el) => el.assignedSlot || el.parentElement || el.getRootNode()?.host;
    const overlayNode = (el) => el?.matches("emao-overlay,[data-emao-overlay]");
    function insideOverlay(el) {
      for (let p = el; p; p = parent(p)) if (overlayNode(p)) return true;
      return false;
    }
    function visible(el) {
      if (!el?.isConnected || !el.getClientRects().length) return false;
      for (let p = el; p; p = parent(p)) {
        if (overlayNode(p)) return false;
        const css = getComputedStyle(p);
        if (p.hidden || p.getAttribute("aria-hidden") === "true" || css.visibility === "hidden" || css.display === "none") return false;
      }
      return true;
    }
    const role = (el) => ax.getRole(el) || (el.type === "password" ? "textbox" : el.isContentEditable ? "textbox" : el.localName === "summary" ? "button" : el.localName === "iframe" ? "iframe" : el.tabIndex >= 0 || el.hasAttribute("onclick") ? "generic" : null);
    const name = (el) => clean(ax.computeAccessibleName(el, { computedStyleSupportsPseudoElements: false }));
    const groups = /* @__PURE__ */ new Set(["main", "navigation", "region", "form", "group", "dialog", "alertdialog", "table", "row", "listitem", "article", "tabpanel"]);
    function context(el) {
      const result = [];
      for (let p = parent(el); p && result.length < 4; p = parent(p)) {
        const r = role(p);
        if (groups.has(r)) result.unshift({ role: r, name: name(p) || clean(p.querySelector("legend,caption,h1,h2,h3,h4")?.textContent) || (["row", "listitem"].includes(r) ? clean(p.innerText) : "") });
      }
      return result;
    }
    const signature = (el) => JSON.stringify([role(el), name(el), el.type, el.getAttribute("href"), context(el), interactive(el) ? null : clean(el.textContent)]);
    function refFor(el) {
      const sig = signature(el), old = elementRefs.get(el);
      if (old && refs.get(old)?.signature === sig) return old;
      if (old) refs.delete(old);
      const ref = doc + "-e" + ++sequence;
      refs.set(ref, { el, signature: sig });
      elementRefs.set(el, ref);
      return ref;
    }
    function walk(root = document) {
      const nodes = [], seen = /* @__PURE__ */ new Set(), stack = [...root.children].reverse();
      let scanned = 0;
      while (stack.length && scanned++ < 2e4) {
        const el = stack.pop();
        if (seen.has(el) || overlayNode(el)) continue;
        seen.add(el);
        nodes.push(el);
        const assigned = el.localName === "slot" ? el.assignedElements({ flatten: true }) : [];
        stack.push(...[...assigned.length ? assigned : el.shadowRoot?.children || el.children].reverse());
      }
      return { nodes, truncated: !!stack.length };
    }
    const interactive = (el) => el.matches("a[href],button,input:not([type=hidden]),textarea,select,summary,iframe,frame,[contenteditable=true],[onclick],[tabindex]") || ["button", "link", "textbox", "searchbox", "checkbox", "radio", "switch", "combobox", "listbox", "option", "tab", "menuitem", "menuitemcheckbox", "menuitemradio", "slider", "spinbutton", "treeitem"].includes(role(el));
    const placeholder = (el) => el.placeholder || el.getAttribute("aria-placeholder") || el.getAttribute("data-placeholder") || "";
    const readValue = (el) => String(el.isContentEditable ? el.textContent : el.value ?? "").replace(/\r\n?/g, "\n");
    const measured = (el) => el.isContentEditable ? readValue(el).replace(/\n/g, "") : readValue(el);
    const count = (s) => Array.from(s).length;
    function insertionState(el, raw = false) {
      const length = (text) => (raw ? text.replace(/\r\n?/g, "\n") : text.replace(/\r|\n/g, "")).length;
      const value = raw ? readValue(el) : measured(el);
      let start = value.length, end = start;
      const active = el.getRootNode().activeElement || document.activeElement;
      if (active === el) {
        if (typeof el.selectionStart === "number") {
          start = el.selectionStart;
          end = el.selectionEnd;
        } else if (el.isContentEditable) {
          const selection = getSelection();
          if (selection.rangeCount) {
            const r = selection.getRangeAt(0);
            if (el.contains(r.startContainer) && el.contains(r.endContainer)) {
              const before = r.cloneRange();
              before.selectNodeContents(el);
              before.setEnd(r.startContainer, r.startOffset);
              start = length(before.toString());
              end = start + length(r.toString());
            }
          }
        }
      }
      return { value, start, end };
    }
    function states(el) {
      const result = { disabled: ax.isDisabled(el) || el.matches(":disabled"), readOnly: !!el.readOnly || el.getAttribute("aria-readonly") === "true", required: !!el.required || el.getAttribute("aria-required") === "true" };
      for (const key of ["checked", "selected", "expanded", "pressed", "invalid", "busy", "current"]) if (el.hasAttribute("aria-" + key)) result[key] = el.getAttribute("aria-" + key);
      if (el.type === "checkbox" || el.type === "radio") result.checked = el.indeterminate ? "mixed" : el.checked;
      if (el.localName === "option") result.selected = el.selected;
      return result;
    }
    function describe(el) {
      const r = role(el) || el.localName, n = name(el), state = states(el), box = el.getBoundingClientRect();
      const result = {
        ref: refFor(el),
        role: r,
        name: n,
        tag: el.localName,
        type: el.type || void 0,
        context: context(el),
        states: { ...state, visible: visible(el) },
        inViewport: box.bottom > 0 && box.right > 0 && box.top < document.documentElement.clientHeight && box.left < document.documentElement.clientWidth
      };
      const description = clean(ax.computeAccessibleDescription(el));
      if (description) result.description = description;
      if (placeholder(el)) result.placeholder = clean(placeholder(el));
      if (!n) result.nameMissing = true;
      if (el.matches("iframe,frame")) {
        result.frameTarget = true;
        result.frameUrl = el.getAttribute("src") || "about:blank";
        result.frameHint = "\u4F7F\u7528 frameRef:" + result.ref + " \u8FDB\u5165\u6B64\u6846\u67B6\uFF1B\u539F frameId \u53EF\u6307\u5B9A\u7236\u6846\u67B6\u3002";
      }
      if (el.href) result.href = el.href;
      if (el.type === "password") {
        result.value = "[redacted]";
        result.sensitive = true;
      } else if ("value" in el && el.type !== "file" && !["button", "submit", "reset"].includes(el.type)) result.value = clean(el.value, 300);
      if (el.isContentEditable) result.value = clean(el.textContent, 300);
      if (el instanceof HTMLSelectElement) {
        result.options = [...el.options].slice(0, 60).map((o) => ({ value: o.value, name: o.label, selected: o.selected, disabled: o.disabled || o.parentElement?.disabled === true }));
        result.optionsTruncated = el.options.length > 60;
      }
      result.actions = [];
      if (interactive(el) && !state.disabled) {
        if (visible(el)) {
          result.actions.push("click", "hover");
          if (!state.readOnly && (el.isContentEditable || el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "reset", "file", "hidden", "range", "color"].includes(el.type))) result.actions.push("fill", "type", "insert_text", "clear");
          if (el instanceof HTMLSelectElement) result.actions.push("select");
          if (["checkbox", "radio"].includes(el.type)) result.actions.push("check");
          result.actions.push("press");
        }
        if (el.type === "file") result.actions.push("upload");
      }
      return result;
    }
    function locate(a) {
      const allowed = (el) => visible(el) || a.action === "upload" && el.matches("input[type=file]") && !insideOverlay(el);
      if (a.ref) {
        const record = refs.get(a.ref), el = record?.el;
        if (!el?.isConnected || signature(el) !== record.signature) throw Error("STALE_REF\uFF1A\u5F15\u7528\u5DF2\u5931\u6548\u6216\u5143\u7D20\u542B\u4E49\u5DF2\u6539\u53D8\uFF0C\u8BF7\u91CD\u65B0 snapshot/find\uFF1B\u4E0D\u8981\u76F2\u76EE\u91CD\u8BD5\u539F\u64CD\u4F5C\u3002");
        if (!allowed(el)) throw Error("TARGET_HIDDEN\uFF1A\u76EE\u6807\u5DF2\u9690\u85CF\uFF0C\u8BF7\u91CD\u65B0 snapshot\u3002");
        return el;
      }
      let matches = [];
      if (a.selector) matches = [...document.querySelectorAll(a.selector)];
      else if (a.role) {
        matches = walk().nodes.filter((el) => role(el) === a.role);
        if (a.name !== void 0) matches = matches.filter((el) => name(el) === a.name);
      }
      matches = matches.filter(allowed);
      if (matches.length !== 1) throw Error(matches.length ? "AMBIGUOUS_TARGET\uFF1A\u5339\u914D\u5230 " + matches.length + " \u4E2A\u5143\u7D20\u3002\u8BF7 snapshot/find\uFF0C\u6839\u636E context \u9009\u62E9\u7CBE\u786E ref\u3002" : "TARGET_NOT_FOUND\uFF1A\u6CA1\u6709\u627E\u5230\u76EE\u6807\u5143\u7D20\uFF0C\u8BF7 snapshot/find \u540E\u91CD\u8BD5\u3002");
      return matches[0];
    }
    function edit(el, value) {
      if (states(el).disabled || states(el).readOnly) throw Error("TARGET_NOT_EDITABLE\uFF1A\u76EE\u6807\u8F93\u5165\u6846\u4E0D\u53EF\u7F16\u8F91\u3002");
      el.focus();
      if (el.isContentEditable) throw Error("NATIVE_INPUT_REQUIRED\uFF1A\u5BCC\u6587\u672C\u5FC5\u987B\u4F7F\u7528\u539F\u751F\u8F93\u5165\u3002");
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (!setter) throw Error("\u76EE\u6807\u4E0D\u662F\u6587\u672C\u8F93\u5165\u6846\u3002");
      setter.call(el, value);
      el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    function editInFirefox(el, a, before) {
      if (!before.actions.includes(a.action)) throw Error("TARGET_NOT_EDITABLE\uFF1A\u76EE\u6807\u4E0D\u662F\u53EF\u7F16\u8F91\u7684\u6587\u672C\u63A7\u4EF6\u3002");
      const text = a.action === "clear" ? "" : String(a.text ?? "").replace(/\r\n?/g, "\n");
      const replace = a.action === "fill" || a.action === "clear";
      const { value, start, end } = insertionState(el, true);
      const inputType = a.action === "clear" ? "deleteContentBackward" : "insertText";
      const input = { bubbles: true, composed: true, inputType, data: a.action === "clear" ? null : text };
      const range = document.createRange(), selection = getSelection();
      if (el.isContentEditable) {
        range.selectNodeContents(el);
        if (!replace) {
          const selected = (el.getRootNode().activeElement ?? document.activeElement) === el && selection.rangeCount ? selection.getRangeAt(0) : null;
          if (selected && el.contains(selected.startContainer) && el.contains(selected.endContainer)) {
            range.setStart(selected.startContainer, selected.startOffset);
            range.setEnd(selected.endContainer, selected.endOffset);
          } else range.collapse(false);
        }
      }
      el.focus();
      const expected = replace ? text : value.slice(0, start) + text + value.slice(end);
      if (!el.dispatchEvent(new InputEvent("beforeinput", { ...input, cancelable: true }))) return { expected };
      if (el.isContentEditable) {
        range.deleteContents();
        if (text) {
          const node = document.createTextNode(text);
          range.insertNode(node);
          range.setStartAfter(node);
        }
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
      } else {
        const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, "value").set.call(el, expected);
        if (typeof el.selectionStart === "number") {
          const caret = (replace ? 0 : start) + text.length;
          el.setSelectionRange(caret, caret);
        }
      }
      el.dispatchEvent(new InputEvent("input", input));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return { expected };
    }
    function pressInFirefox(el, chord) {
      const parts = String(chord ?? "").split("+");
      const key = parts.pop();
      if (!key) throw Error("\u8BF7\u6307\u5B9A\u6309\u952E\u540D\u79F0\u3002\u4F8B\u5982 Enter \u6216 Control+A\u3002");
      const options = {
        key,
        bubbles: true,
        composed: true,
        cancelable: true,
        ctrlKey: parts.includes("Control"),
        shiftKey: parts.includes("Shift"),
        altKey: parts.includes("Alt"),
        metaKey: parts.includes("Meta")
      };
      el.focus();
      el.dispatchEvent(new KeyboardEvent("keydown", options));
      el.dispatchEvent(new KeyboardEvent("keyup", options));
    }
    async function run(a) {
      if (a.action === "snapshot" || a.action === "find") return snapshot(a);
      if (a.action === "inspect_target") {
        const el2 = locate(a);
        return { name: name(el2), url: location.href, ref: refFor(el2) };
      }
      if (a.action === "frame_prepare") {
        const el2 = locate(a);
        if (!el2.matches("iframe,frame")) throw Error("TARGET_NOT_FRAME\uFF1AframeRef \u5FC5\u987B\u6307\u5411\u5DF2\u89C2\u5BDF\u5230\u7684 iframe\u3002");
        let child;
        try {
          child = el2.contentDocument;
        } catch {
        }
        if (!child?.documentElement) throw Error("FRAME_ACCESS_DENIED\uFF1A\u65E0\u6CD5\u4ECE\u7236\u9875\u9762\u8BFB\u53D6\u6B64\u6846\u67B6\uFF0C\u8BF7\u4F7F\u7528 frames \u4E2D\u7684 frameId\u3002");
        const attribute = "data-emao-frame-" + crypto.randomUUID().replaceAll("-", ""), token = crypto.randomUUID();
        child.documentElement.setAttribute(attribute, token);
        frameOperations.set(token, { child, attribute });
        return { attribute, token };
      }
      if (a.action === "frame_release") {
        const record = frameOperations.get(a.operationId);
        if (record) record.child.documentElement?.removeAttribute(record.attribute);
        frameOperations.delete(a.operationId);
        return { ok: true };
      }
      if (a.action === "native_prepare") {
        const action = a.nativeAction, hasTarget = a.ref || a.selector || a.role;
        const el2 = action === "evaluate" ? null : hasTarget ? locate({ ...a, action }) : action === "press" && !insideOverlay(document.activeElement) ? document.activeElement : null;
        if (action !== "evaluate" && !el2) throw Error("EXPLICIT_TARGET_REQUIRED\uFF1A\u8BF7\u6307\u5B9A\u8F93\u5165\u76EE\u6807\u7684 ref \u6216 selector\u3002");
        const before2 = el2 ? describe(el2) : null;
        if (before2?.states.disabled) throw Error("TARGET_DISABLED\uFF1A\u76EE\u6807\u5904\u4E8E\u7981\u7528\u72B6\u6001\u3002");
        if (action === "fill" && !el2.isContentEditable) return { needsNative: false };
        if (["type", "insert_text", "clear", "fill"].includes(action) && !before2.actions.includes(action)) throw Error("TARGET_NOT_EDITABLE\uFF1A\u76EE\u6807\u4E0D\u662F\u53EF\u7F16\u8F91\u7684\u6587\u672C\u63A7\u4EF6\u3002");
        if (action === "upload" && el2.type !== "file") throw Error("\u76EE\u6807\u4E0D\u662F\u6587\u4EF6\u4E0A\u4F20\u6846\u3002");
        const originalSignature = el2 ? signature(el2) : null;
        if (a.approachNative && a.overlayToken && visible(el2)) {
          el2.scrollIntoView({ block: "center", inline: "nearest" });
          const approach2 = notifyVisual({ ...a, action }, el2);
          if (approach2) {
            await approach2;
            if (!el2.isConnected || signature(el2) !== originalSignature || states(el2).disabled) throw Error("STALE_TARGET\uFF1A\u539F\u751F\u64CD\u4F5C\u76EE\u6807\u5DF2\u53D8\u5316\u3002");
          }
        }
        const attribute = "data-emao-native-" + crypto.randomUUID().replaceAll("-", ""), operationId = crypto.randomUUID();
        document.documentElement.setAttribute(attribute, doc);
        el2?.setAttribute(attribute, operationId);
        nativeOperations.set(operationId, { el: el2, before: before2, attribute, action, signature: originalSignature, insertion: el2 && ["type", "insert_text", "fill", "clear"].includes(action) ? insertionState(el2) : null });
        return { needsNative: true, proof: { attribute, operationId, documentId: doc } };
      }
      if (a.action === "native_release" || a.action === "native_finish") {
        const record = nativeOperations.get(a.operationId);
        if (!record) throw Error("STALE_TARGET\uFF1A\u539F\u751F\u64CD\u4F5C\u6587\u6863\u5DF2\u5931\u6548\u3002");
        nativeOperations.delete(a.operationId);
        document.documentElement.removeAttribute(record.attribute);
        record.el?.removeAttribute(record.attribute);
        if (a.action === "native_release") return { ok: true };
        const { el: el2, before: before2, action, insertion } = record, targetReplaced = !!el2 && !el2.isConnected;
        const replacements = targetReplaced ? walk().nodes.filter((n) => visible(n) && signature(n) === record.signature) : [];
        const current = el2?.isConnected ? el2 : replacements.length === 1 ? replacements[0] : null, after2 = current ? describe(current) : null;
        let verified2 = null, writeVerification;
        if (insertion) {
          const text = el2.isContentEditable ? String(a.text || "").replace(/\r|\n/g, "") : String(a.text || "").replace(/\r\n?/g, "\n");
          const expected = action === "clear" ? "" : action === "fill" ? text : insertion.value.slice(0, insertion.start) + text + insertion.value.slice(insertion.end), actual = current ? measured(current) : null;
          verified2 = actual !== null && actual === expected;
          writeVerification = { expectedCharacters: count(action === "clear" ? "" : text), actualCharacters: actual === null ? null : action === "clear" || action === "fill" ? count(actual) : Math.max(0, count(actual) - count(insertion.value) + count(insertion.value.slice(insertion.start, insertion.end))), matched: verified2, targetReplaced };
        }
        const failure = verified2 === false ? { code: targetReplaced ? "TARGET_REPLACED_DURING_INPUT" : "WRITE_MISMATCH", reason: targetReplaced ? "\u8F93\u5165\u671F\u95F4\u7F16\u8F91\u5668\u8282\u70B9\u88AB\u66FF\u6362\uFF0C\u5199\u5165\u7ED3\u679C\u672A\u5B8C\u6574\u5339\u914D\u3002" : "\u7F16\u8F91\u5668\u5F53\u524D\u503C\u4E0E\u9884\u671F\u4E0D\u4E00\u81F4\uFF0C\u53EF\u80FD\u62D2\u7EDD\u8F93\u5165\u6216\u81EA\u884C\u6539\u5199\u5185\u5BB9\u3002" } : void 0;
        return { ok: true, action, inputSource: "firefox-webdriver", outcome: verified2 === true ? "state_verified" : "dispatched", stateChangeVerified: verified2, writeVerification, verificationFailure: failure, target: before2 ? { ref: before2.ref, role: before2.role, name: before2.name, context: before2.context } : null, before: before2, after: after2, businessOutcome: "unverified", next: failure ? "\u8BF7\u5148\u91CD\u8BFB snapshot \u6838\u5BF9\u5DF2\u6709\u5185\u5BB9\uFF1B\u8BE5\u7F16\u8F91\u5668\u5EFA\u8BAE clear + insert_text\uFF0C\u6216 clipboard_write \u540E\u539F\u751F Control+V\u3002\u4E0D\u8981\u76F4\u63A5\u91CD\u8BD5\u8FFD\u52A0\uFF0C\u4EE5\u514D\u91CD\u590D\u3002" : "\u5DF2\u6D3E\u53D1\u539F\u751F\u8F93\u5165\uFF1B\u8BF7\u6838\u5BF9 observation\u3001\u7F16\u8F91\u5668\u5B57\u6570\u548C\u81EA\u52A8\u4FDD\u5B58\uFF0C\u5FC5\u8981\u65F6\u5237\u65B0\u9A8C\u8BC1\u6301\u4E45\u5316\u3002" };
      }
      if (a.action === "dimensions") return { width: Math.max(innerWidth, document.documentElement.scrollWidth), height: Math.max(innerHeight, document.documentElement.scrollHeight) };
      if (a.action === "exists") {
        try {
          return !!locate(a);
        } catch (e) {
          if (/TARGET_NOT_FOUND|TARGET_HIDDEN|STALE_REF/.test(e.message)) return false;
          throw e;
        }
      }
      if (a.action === "scroll") {
        scrollBy({ left: a.x || 0, top: a.y ?? 600, behavior: "instant" });
        return { ok: true };
      }
      if (!a.domInput && ["press", "type", "insert_text", "clear"].includes(a.action)) throw Error("NATIVE_INPUT_REQUIRED\uFF1A\u8BF7\u901A\u8FC7\u539F\u751F\u6D4F\u89C8\u5668\u670D\u52A1\u6267\u884C\u8F93\u5165\u3002");
      const el = a.action === "press" && !a.ref && !a.selector && !a.role ? document.activeElement : locate(a);
      if (!el || insideOverlay(el)) throw Error("EXPLICIT_TARGET_REQUIRED\uFF1A\u8BF7\u6307\u5B9A\u7F51\u9875\u5185\u7684\u63A7\u4EF6\u3002");
      const before = describe(el);
      if (before.states.disabled) throw Error("TARGET_DISABLED\uFF1A\u76EE\u6807\u5904\u4E8E\u7981\u7528\u72B6\u6001\u3002");
      el.scrollIntoView({ block: "center", inline: "nearest" });
      const approach = notifyVisual(a, el);
      if (approach) {
        await approach;
        if (!el.isConnected || locate({ ...a, ref: before.ref }) !== el || states(el).disabled) throw Error("STALE_TARGET\uFF1A\u9875\u9762\u64CD\u4F5C\u76EE\u6807\u5DF2\u53D8\u5316\u3002");
      }
      let domEdit;
      if (a.action === "click") {
        el.focus();
        el.click();
      } else if (a.domInput && ["fill", "type", "insert_text", "clear"].includes(a.action)) domEdit = editInFirefox(el, a, before);
      else if (a.action === "fill") edit(el, a.text || "");
      else if (a.action === "press") pressInFirefox(el, a.key);
      else if (a.action === "select") {
        if (!(el instanceof HTMLSelectElement)) throw Error("\u76EE\u6807\u4E0D\u662F\u4E0B\u62C9\u6846\u3002");
        const option = [...el.options].find((o) => o.value === a.text || o.label === a.text);
        if (!option) throw Error("\u672A\u627E\u5230\u76EE\u6807\u9009\u9879\u3002");
        if (option.disabled || option.parentElement?.disabled) throw Error("OPTION_DISABLED\uFF1A\u9009\u9879\u4E0D\u53EF\u7528\u3002");
        el.value = option.value;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      } else if (a.action === "check") {
        if (el.type !== "checkbox" && el.type !== "radio") throw Error("\u76EE\u6807\u4E0D\u662F\u52FE\u9009\u6846\u3002");
        if (el.type === "radio" && a.checked === false) throw Error("RADIO_CANNOT_UNCHECK\uFF1A\u8BF7\u9009\u62E9\u540C\u7EC4\u5176\u4ED6\u5355\u9009\u9879\u3002");
        if (el.checked !== (a.checked ?? true)) el.click();
      } else if (a.action === "hover") {
        for (const type of ["pointerover", "pointerenter", "mouseover", "mouseenter"]) {
          const EventType = a.domInput && type.startsWith("pointer") ? PointerEvent : MouseEvent;
          el.dispatchEvent(new EventType(type, { bubbles: !a.domInput || type.endsWith("over"), pointerType: "mouse" }));
        }
      } else if (a.action === "upload") {
        if (el.type !== "file") throw Error("\u76EE\u6807\u4E0D\u662F\u6587\u4EF6\u4E0A\u4F20\u6846\u3002");
        const data = new DataTransfer();
        for (const f of a.filesData || []) {
          const bytes = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
          data.items.add(new File([bytes], f.name, { type: f.mimeType || "application/octet-stream" }));
        }
        el.files = data.files;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      } else throw Error("\u4E0D\u652F\u6301\u7684\u9875\u9762\u64CD\u4F5C\uFF1A" + a.action);
      const after = el.isConnected ? describe(el) : null;
      const verified = domEdit ? !!after && readValue(el) === domEdit.expected : a.action === "fill" ? !!after && (el.isContentEditable ? el.textContent : el.value) === (a.text || "") : a.action === "check" ? el.checked === (a.checked ?? true) : a.action === "select" ? [...el.selectedOptions].some((o) => o.value === a.text || o.label === a.text) : null;
      const mismatch = a.domInput ? "\u64CD\u4F5C\u672A\u8FBE\u5230\u9884\u671F\uFF0C\u8BF7\u91CD\u8BFB snapshot \u6838\u5BF9\u5F53\u524D\u503C\uFF0C\u518D\u51B3\u5B9A\u540E\u7EED\u52A8\u4F5C\u3002" : "\u586B\u5199\u672A\u8FBE\u5230\u9884\u671F\uFF0C\u8BF7\u91CD\u8BFB snapshot\uFF1B\u5BCC\u6587\u672C\u5EFA\u8BAE clear + insert_text\uFF0C\u6216 clipboard_write \u540E Control+V\u3002";
      return { ok: true, action: a.action, ...a.domInput && { inputSource: "dom" }, outcome: verified === true ? "state_verified" : "dispatched", stateChangeVerified: verified, writeVerification: a.action === "fill" || domEdit ? { expectedCharacters: count(domEdit?.expected ?? (a.text || "")), actualCharacters: after ? count(domEdit ? readValue(el) : measured(el)) : null, matched: verified, targetReplaced: !after } : void 0, verificationFailure: verified === false ? { code: after ? "WRITE_MISMATCH" : "TARGET_REPLACED_DURING_INPUT", reason: after ? "\u5F53\u524D\u5B57\u6BB5\u503C\u672A\u8FBE\u5230\u9884\u671F\uFF0C\u9875\u9762\u53EF\u80FD\u62D2\u7EDD\u6216\u6539\u5199\u4E86\u586B\u5199\u5185\u5BB9\u3002" : "\u586B\u5199\u8FC7\u7A0B\u4E2D\u76EE\u6807\u8282\u70B9\u88AB\u66FF\u6362\uFF0C\u539F\u5F15\u7528\u5DF2\u5931\u6548\u3002" } : void 0, target: { ref: before.ref, role: before.role, name: before.name, context: before.context }, before, after, businessOutcome: "unverified", next: verified === false ? mismatch : "\u6839\u636E observation \u4E2D\u7684\u9875\u9762\u72B6\u6001\u786E\u8BA4\u7ED3\u679C\uFF1B\u5F02\u6B65\u4FDD\u5B58\u672A\u5B8C\u6210\u65F6\u4F7F\u7528 wait \u6216 snapshot\uFF0C\u4E0D\u8981\u56E0\u6CA1\u6709\u62A5\u9519\u5C31\u5BA3\u79F0\u6210\u529F\u3002" };
    }
    function snapshot(a = {}) {
      if (a.action === "find" && !a.query) throw Error("QUERY_REQUIRED\uFF1Afind \u9700\u8981 query\u3002");
      for (const [id, record] of refs) if (!record.el.isConnected) refs.delete(id);
      const root = a.ref || a.selector || a.role ? locate(a) : document, walked = walk(root), nodes = root.nodeType === 1 ? [root, ...walked.nodes] : walked.nodes, all = nodes.filter(visible);
      const query = clean(a.query, 200).toLowerCase(), candidates = nodes.filter((el) => interactive(el) && (visible(el) || el.matches("input[type=file]") || a.includeHidden === true));
      const semantic = query ? candidates.filter((el) => [role(el), name(el), el.localName, el.type, ax.computeAccessibleDescription(el), placeholder(el), JSON.stringify(context(el))].join(" ").toLowerCase().includes(query)) : candidates;
      const textMatches = query ? all.filter((el) => !interactive(el) && !el.matches("script,style,noscript") && clean(el.innerText || el.textContent, 4e3).toLowerCase().includes(query) && ![...el.children].some((c) => visible(c) && clean(c.innerText || c.textContent, 4e3).toLowerCase().includes(query))) : [];
      const matched = [.../* @__PURE__ */ new Set([...semantic, ...textMatches])];
      const offset = Math.max(0, Math.floor(a.offset || 0)), limit = Math.max(1, Math.min(500, Math.floor(a.limit || 150))), maxText = Math.max(0, Math.min(3e4, a.maxText ?? 8e3));
      const controls = matched.slice(offset, offset + limit).map((el) => {
        const d = describe(el), textMatch = textMatches.includes(el);
        const result = { ...d, text: textMatch ? clean(el.innerText || el.textContent) : d.name, disabled: d.states.disabled, ...textMatch ? { matchKind: "visible_text", actions: ["click", "hover"] } : {} };
        if (!a.compact) return result;
        return { ref: d.ref, role: d.role, name: d.name || void 0, text: textMatch ? result.text : void 0, type: d.type, states: Object.fromEntries(Object.entries(d.states).filter(([key, value]) => value !== false || ["visible", "checked", "selected"].includes(key))), value: d.value?.slice(0, 120), placeholder: d.placeholder, actions: result.actions, context: d.context.length ? d.context.slice(-1) : void 0, frameTarget: d.frameTarget, matchKind: result.matchKind };
      });
      const structure = all.filter((el) => groups.has(role(el)) || ["heading", "alert", "status", "columnheader", "rowheader"].includes(role(el))).slice(0, 100).map((el) => ({ ref: refFor(el), role: role(el), name: name(el) || clean(el.innerText, 250), context: context(el) }));
      const text = (root === document ? document.body?.innerText : root.innerText) || "", textLimit = a.compact && a.maxText === void 0 ? 0 : maxText;
      return {
        schemaVersion: 2,
        source: "dom-accessibility",
        documentId: doc,
        title: document.title,
        url: location.href,
        readyState: document.readyState,
        outputMode: a.compact ? "compact" : "full",
        text: query ? "" : text.slice(0, textLimit),
        controls,
        structure: a.compact ? void 0 : structure,
        alerts: all.filter((el) => ["alert", "status", "alertdialog"].includes(role(el)) || el.hasAttribute("aria-live")).slice(0, 20).map((el) => ({ role: role(el) || "live", text: clean(el.innerText, 500) })),
        pagination: { offset, limit, total: matched.length, nextOffset: offset + limit < matched.length ? offset + limit : null },
        truncated: { scan: walked.truncated, controls: offset + limit < matched.length, text: !query && text.length > textLimit, structure: !a.compact && all.filter((el) => groups.has(role(el)) || ["heading", "alert", "status", "columnheader", "rowheader"].includes(role(el))).length > 100 },
        limitations: ["DOM \u8BED\u4E49\u8FD1\u4F3C\uFF0C\u4E0D\u662F\u6D4F\u89C8\u5668\u5B8C\u6574\u65E0\u969C\u788D\u6811\uFF1B\u65E0\u6807\u7B7E\u63A7\u4EF6\u4E0D\u4F1A\u63A8\u6D4B\u540D\u79F0\u3002", "\u652F\u6301\u5F00\u653E Shadow DOM\uFF1Biframe \u7528 frames \u7684 frameId \u5355\u72EC\u8BFB\u53D6\uFF1B\u5C01\u95ED Shadow DOM\u3001Canvas \u9700\u622A\u56FE\u6216\u539F\u6709\u5DE5\u5177\u3002"]
      };
    }
    globalThis.__EMAO_PAGE_TOOLS__ = { run, notifyVisual, hit: (x, y) => document.elementsFromPoint(x, y).find((el) => !insideOverlay(el)) };
  })();
})();
