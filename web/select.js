// ================================================
// قوائم منسدلة بتصميم البراند بدل قائمة الويندوز
// الـ <select> الأصلي بيفضل موجود ومخفي (هو مصدر القيمة)، فكل الكود القديم اللي بيقرأ .value
// أو بيسمع لـ change بيفضل شغال. القوائم اللي بتتضاف بعدين (لوحة التاجر، الإدارة، حسابي) بتتحوّل لوحدها.
// كيبورد: الأسهم، Home/End، Enter/Space، Escape، والكتابة للبحث السريع.
// ================================================
(function () {
  "use strict";

  const proto = HTMLSelectElement.prototype;
  const descriptors = ["value", "selectedIndex"].map(p => [p, Object.getOwnPropertyDescriptor(proto, p)]);
  let uid = 0;
  let openInstance = null;

  function labelFor(select) {
    if (select.id) {
      const l = document.querySelector(`label[for="${CSS.escape(select.id)}"]`);
      if (l) return l;
    }
    return select.closest("label");
  }

  class FancySelect {
    constructor(select) {
      this.select = select;
      this.id = `fs${++uid}`;
      this.active = -1;
      this.typed = "";
      this.typedAt = 0;

      const wrap = this.wrap = document.createElement("div");
      wrap.className = "fs";
      select.parentNode.insertBefore(wrap, select);
      wrap.appendChild(select);
      select.classList.add("fs-native");
      select.tabIndex = -1;
      select.setAttribute("aria-hidden", "true");

      const trigger = this.trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "fs-trigger";
      trigger.setAttribute("aria-haspopup", "listbox");
      trigger.setAttribute("aria-expanded", "false");
      trigger.setAttribute("aria-controls", `${this.id}-list`);
      trigger.innerHTML = `<span class="fs-value"></span><svg class="fs-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
      wrap.appendChild(trigger);

      const label = labelFor(select);
      if (label) {
        if (!label.id) label.id = `${this.id}-label`;
        trigger.setAttribute("aria-labelledby", `${label.id} ${this.id}-value`);
        trigger.querySelector(".fs-value").id = `${this.id}-value`;
        // الضغط على الـ label يفتح القائمة بدل ما يركّز على الـ select المخفي
        label.addEventListener("click", e => {
          if (e.target === label || e.target.closest(".fs") !== wrap) {
            if (!wrap.contains(e.target)) { e.preventDefault(); trigger.focus(); }
          }
        });
      } else if (select.getAttribute("aria-label")) {
        trigger.setAttribute("aria-label", select.getAttribute("aria-label"));
      }

      const list = this.list = document.createElement("ul");
      list.className = "fs-list";
      list.id = `${this.id}-list`;
      list.setAttribute("role", "listbox");
      list.setAttribute("data-lenis-prevent", "");   // السكرول جوه القايمة ما يحرّكش الصفحة
      list.tabIndex = -1;
      list.hidden = true;
      document.body.appendChild(list);

      // أي تغيير في القيمة من الكود (select.value = ...) لازم يتعكس على الزرار
      for (const [prop, d] of descriptors) {
        Object.defineProperty(select, prop, {
          configurable: true,
          get() { return d.get.call(this); },
          set: v => { d.set.call(select, v); this.syncLabel(); }
        });
      }

      trigger.addEventListener("click", () => (this.isOpen() ? this.close() : this.open()));
      trigger.addEventListener("keydown", e => this.onTriggerKey(e));
      list.addEventListener("keydown", e => this.onListKey(e));
      list.addEventListener("click", e => {
        const li = e.target.closest("[data-index]");
        if (li && li.getAttribute("aria-disabled") !== "true") this.choose(Number(li.dataset.index));
      });
      list.addEventListener("mousemove", e => {
        const li = e.target.closest("[data-index]");
        if (li) this.setActive(Number(li.dataset.index), false);
      });
      select.addEventListener("change", () => this.syncLabel());
      select.form?.addEventListener("reset", () => setTimeout(() => this.syncLabel(), 0));

      new MutationObserver(() => this.sync()).observe(select, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["disabled", "class"] });
      this.sync();
    }

    options() { return [...this.select.options]; }
    isOpen() { return !this.list.hidden; }

    sync() {
      this.wrap.classList.toggle("hidden", this.select.classList.contains("hidden"));
      this.wrap.classList.toggle("is-disabled", this.select.disabled);
      this.trigger.disabled = this.select.disabled;
      this.list.innerHTML = this.options().map((o, i) => `
        <li role="option" id="${this.id}-o${i}" data-index="${i}" aria-selected="${o.selected}"${o.disabled ? ' aria-disabled="true"' : ""}>
          <span>${escape(o.textContent.trim())}</span>
          <svg class="fs-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
        </li>`).join("");
      this.syncLabel();
    }

    syncLabel() {
      const o = this.select.options[this.select.selectedIndex];
      this.trigger.querySelector(".fs-value").textContent = o ? o.textContent.trim() : "";
      this.list.querySelectorAll("[role=option]").forEach((li, i) => li.setAttribute("aria-selected", String(i === this.select.selectedIndex)));
    }

    open() {
      if (this.select.disabled || !this.options().length) return;
      if (openInstance && openInstance !== this) openInstance.close(false);
      openInstance = this;
      this.list.hidden = false;
      this.wrap.classList.add("is-open");
      this.trigger.setAttribute("aria-expanded", "true");
      this.place();
      this.setActive(Math.max(0, this.select.selectedIndex), true);
      this.list.focus({ preventScroll: true });
      requestAnimationFrame(() => this.list.classList.add("show"));
    }

    close(focusTrigger = true) {
      if (!this.isOpen()) return;
      this.list.classList.remove("show");
      this.list.hidden = true;
      this.wrap.classList.remove("is-open");
      this.trigger.setAttribute("aria-expanded", "false");
      if (openInstance === this) openInstance = null;
      if (focusTrigger) this.trigger.focus({ preventScroll: true });
    }

    // القائمة بتتحط فوق كل حاجة (حتى جوه النوافذ اللي فيها scroll)، وبتطلع لفوق لو مفيش مساحة تحت
    place() {
      const r = this.trigger.getBoundingClientRect();
      const listH = Math.min(this.list.scrollHeight || 280, 300);
      const below = window.innerHeight - r.bottom;
      const up = below < listH + 12 && r.top > below;
      this.list.style.width = `${r.width}px`;
      this.list.style.left = `${r.left}px`;
      this.list.style.top = up ? "" : `${r.bottom + 6}px`;
      this.list.style.bottom = up ? `${window.innerHeight - r.top + 6}px` : "";
      this.list.classList.toggle("up", up);
    }

    setActive(i, scroll) {
      const items = this.list.querySelectorAll("[role=option]");
      if (!items.length) return;
      i = Math.max(0, Math.min(items.length - 1, i));
      this.active = i;
      items.forEach((li, k) => li.classList.toggle("active", k === i));
      this.list.setAttribute("aria-activedescendant", `${this.id}-o${i}`);
      if (scroll) items[i].scrollIntoView({ block: "nearest" });
    }

    move(delta) {
      const opts = this.options();
      let i = this.active;
      for (let step = 0; step < opts.length; step++) {
        i = (i + delta + opts.length) % opts.length;
        if (!opts[i].disabled) break;
      }
      this.setActive(i, true);
    }

    choose(i) {
      const changed = this.select.selectedIndex !== i;
      this.select.selectedIndex = i;
      this.close();
      if (changed) {
        this.select.dispatchEvent(new Event("input", { bubbles: true }));
        this.select.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }

    typeahead(ch) {
      const now = Date.now();
      this.typed = now - this.typedAt > 700 ? ch : this.typed + ch;
      this.typedAt = now;
      const i = this.options().findIndex(o => !o.disabled && o.textContent.trim().startsWith(this.typed));
      if (i >= 0) this.isOpen() ? this.setActive(i, true) : this.choose(i);
    }

    onTriggerKey(e) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); this.open(); }
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) this.typeahead(e.key);
    }

    onListKey(e) {
      if (e.key === "ArrowDown") { e.preventDefault(); this.move(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); this.move(-1); }
      else if (e.key === "Home") { e.preventDefault(); this.setActive(0, true); }
      else if (e.key === "End") { e.preventDefault(); this.setActive(this.options().length - 1, true); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!this.options()[this.active]?.disabled) this.choose(this.active); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.close(); }
      else if (e.key === "Tab") { this.close(false); }
      else if (e.key.length === 1) this.typeahead(e.key);
    }
  }

  function escape(s) {
    return s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function enhance(root = document) {
    root.querySelectorAll("select:not(.fs-native):not([multiple]):not([data-native])").forEach(s => {
      if (!s.__fs) s.__fs = new FancySelect(s);
    });
  }

  // نقفل القائمة لو ضغطت برّه أو الصفحة اتحركت
  document.addEventListener("pointerdown", e => {
    if (openInstance && !openInstance.list.contains(e.target) && !openInstance.wrap.contains(e.target)) openInstance.close(false);
  }, true);
  window.addEventListener("resize", () => openInstance?.close(false));
  // مع السكرول (حتى السكرول الناعم) القايمة بتمشي مع الزرار، وبتتقفل بس لو الزرار خرج برّه الشاشة
  document.addEventListener("scroll", e => {
    if (!openInstance || openInstance.list.contains(e.target)) return;
    const r = openInstance.trigger.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) openInstance.close(false);
    else openInstance.place();
  }, true);

  enhance();
  new MutationObserver(muts => {
    if (muts.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.tagName === "SELECT" || n.querySelector?.("select"))))) enhance();
  }).observe(document.body, { childList: true, subtree: true });

  window.frEnhanceSelects = enhance;
})();
