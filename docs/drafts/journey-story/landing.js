// ================================================
// الصفحة الرئيسية: الحركة والموشن
// GSAP + ScrollTrigger + MotionPath + Lenis (كلهم اختياريين: لو ما اتحمّلوش الصفحة بتشتغل عادي من غير حركة)
// بيعتمد على: app.js (escapeHtml, money, timeLeft, productVisualHtml, frOnProductsLoaded) و pricing.js (FRPricing)
// ================================================
(function () {
  "use strict";

  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const hasGsap = typeof window.gsap !== "undefined";
  const motion = hasGsap && !reduceMotion;

  // لو مكتبة الحركة ما اتحمّلتش: كل حاجة تظهر على طول
  if (!motion) {
    root.classList.remove("js-motion", "intro-pending");
  } else {
    gsap.registerPlugin(ScrollTrigger);
    if (window.MotionPathPlugin) gsap.registerPlugin(MotionPathPlugin);
    gsap.defaults({ ease: "power3.out" });
  }

  // ---------- السكرول الناعم (Lenis) ----------
  let lenis = null;
  if (motion && window.Lenis && finePointer) {
    lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);

    // نوقف السكرول لما أي نافذة أو صفحة حسابي تفتح
    const sync = () => {
      const open = document.querySelector(".modal-backdrop:not(.hidden)") || !$("accountPage").classList.contains("hidden");
      open ? lenis.stop() : lenis.start();
    };
    const observer = new MutationObserver(sync);
    document.querySelectorAll(".modal-backdrop, #accountPage").forEach(el => observer.observe(el, { attributes: true, attributeFilter: ["class"] }));
  }

  const scrollTo = (target, offset = -84) => {
    const el = typeof target === "string" ? document.querySelector(target) : target;
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset, duration: 1.2 });
    else window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + offset, behavior: reduceMotion ? "auto" : "smooth" });
  };

  document.addEventListener("click", event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || link.getAttribute("href").length < 2) return;
    const target = document.querySelector(link.getAttribute("href"));
    if (!target) return;
    event.preventDefault();
    scrollTo(target);
    history.replaceState(null, "", link.getAttribute("href"));
  });

  // ---------- الافتتاحية ----------
  function playIntro() {
    const intro = $("intro");
    if (!root.classList.contains("intro-pending")) { intro.remove(); return Promise.resolve(); }
    try { sessionStorage.setItem("fr_intro", "1"); } catch { /* ignore */ }

    return new Promise(resolve => {
      const tl = gsap.timeline({ onComplete: () => { intro.remove(); root.classList.remove("intro-pending"); resolve(); } });
      tl.to(".intro-leaf path", { strokeDashoffset: 0, duration: .9, ease: "power2.inOut" })
        .to(".intro-leaf path", { fill: "#d4f07a", duration: .35 }, "-=.2")
        .to(".intro-word", { opacity: 1, y: 0, duration: .4 }, "-=.3")
        .to(".intro-mark", { scale: .9, opacity: 0, duration: .35, ease: "power2.in" }, "+=.25")
        .to(intro, { yPercent: -100, duration: .7, ease: "expo.inOut" }, "-=.2");
    });
  }

  // ---------- الهيدر ----------
  const header = $("siteHeader");
  const catalogBar = $("catalogBar");
  const onScroll = () => {
    header.classList.toggle("scrolled", window.scrollY > 40);
    if (catalogBar) catalogBar.classList.toggle("stuck", catalogBar.getBoundingClientRect().top <= 90);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const nav = $("mainNav");
  const navLinks = [...nav.querySelectorAll("a[href^='#']")];
  const pill = nav.querySelector(".nav-pill");

  function movePill(link) {
    if (!pill || !link || window.innerWidth <= 1000) return;
    const n = nav.getBoundingClientRect(), r = link.getBoundingClientRect();
    pill.style.width = `${r.width}px`;
    pill.style.transform = `translateX(${r.right - n.right + 0}px)`;
    pill.classList.add("on");
  }
  function setActive(id) {
    navLinks.forEach(a => a.classList.toggle("active", a.getAttribute("href") === id));
    movePill(nav.querySelector("a.active"));
  }
  window.addEventListener("resize", () => movePill(nav.querySelector("a.active")));
  movePill(nav.querySelector("a.active"));

  if ("IntersectionObserver" in window) {
    const sections = navLinks.map(a => document.querySelector(a.getAttribute("href"))).filter(Boolean);
    const spy = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) setActive(`#${e.target.id}`); });
    }, { rootMargin: "-40% 0px -55% 0px" });
    sections.forEach(s => spy.observe(s));
  }

  // ---------- الـ Aurora (canvas) ----------
  function aurora() {
    const canvas = $("aurora");
    if (!canvas || reduceMotion) return;
    const ctx = canvas.getContext("2d");
    const blobs = [
      { x: .75, y: .35, r: .55, c: "rgba(19,105,74,.95)", s: .00022, p: 0 },
      { x: .25, y: .7, r: .5, c: "rgba(212,240,122,.28)", s: .00018, p: 2 },
      { x: .55, y: .9, r: .45, c: "rgba(47,138,98,.7)", s: .00026, p: 4 },
      { x: .1, y: .15, r: .4, c: "rgba(15,61,46,.9)", s: .0002, p: 1 }
    ];
    let w, h, raf, visible = true;
    const resize = () => { w = canvas.width = Math.ceil(canvas.clientWidth / 3); h = canvas.height = Math.ceil(canvas.clientHeight / 3); };
    resize();
    window.addEventListener("resize", resize);
    const draw = t => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      blobs.forEach(b => {
        const x = (b.x + Math.sin(t * b.s + b.p) * .12) * w;
        const y = (b.y + Math.cos(t * b.s * 1.3 + b.p) * .1) * h;
        const r = b.r * Math.max(w, h);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, b.c); g.addColorStop(1, "rgba(7,29,21,0)");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      });
      if (visible && !document.hidden) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(draw); if (!visible) { cancelAnimationFrame(raf); raf = 0; } }).observe(canvas);
    document.addEventListener("visibilitychange", () => { if (!document.hidden && visible && !raf) raf = requestAnimationFrame(draw); });
    canvas.style.filter = "blur(28px)";
  }

  // ---------- توهّج المؤشر على الأقسام الغامقة ----------
  if (motion && finePointer) {
    const glow = document.createElement("div");
    glow.className = "cursor-glow";
    document.body.appendChild(glow);
    const x = gsap.quickTo(glow, "x", { duration: .5 }), y = gsap.quickTo(glow, "y", { duration: .5 });
    window.addEventListener("pointermove", e => {
      x(e.clientX); y(e.clientY);
      const dark = e.target.closest(".hero, .impact, .seller-cta, .site-footer");
      glow.style.opacity = dark ? 1 : 0;
    }, { passive: true });
  }

  // ---------- أزرار مغناطيسية ----------
  if (motion && finePointer) {
    document.querySelectorAll(".magnetic").forEach(btn => {
      const toX = gsap.quickTo(btn, "x", { duration: .4 }), toY = gsap.quickTo(btn, "y", { duration: .4 });
      btn.addEventListener("pointermove", e => {
        const r = btn.getBoundingClientRect();
        toX((e.clientX - r.left - r.width / 2) * .25); toY((e.clientY - r.top - r.height / 2) * .35);
      });
      btn.addEventListener("pointerleave", () => { toX(0); toY(0); });
    });
  }

  // الصفحة الرئيسية فيها الـ Hero والرحلة والأثر. صفحة العروض فيها الكتالوج بس
  const IS_HOME = Boolean($("heroArt"));

  // ---------- الـ Hero ----------
  function heroIn() {
    if (!motion || !IS_HOME) return;
    const tl = gsap.timeline({ defaults: { duration: 1, ease: "expo.out" } });
    tl.fromTo("[data-hero='eyebrow']", { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: .7 })
      .fromTo(".hero-title .word", { yPercent: 110, opacity: 0, rotate: 4 }, { yPercent: 0, opacity: 1, rotate: 0, stagger: .09, duration: 1.1 }, "-=.4")
      .fromTo("[data-hero='lead']", { y: 24, opacity: 0 }, { y: 0, opacity: 1 }, "-=.7")
      .fromTo("[data-hero='actions']", { y: 20, opacity: 0 }, { y: 0, opacity: 1 }, "-=.8")
      .fromTo("[data-hero='stats']", { y: 20, opacity: 0 }, { y: 0, opacity: 1 }, "-=.8")
      .fromTo(".hero-art", { opacity: 0, y: 60, rotateY: -14 }, { opacity: 1, y: 0, rotateY: 0, duration: 1.4 }, "-=1.1")
      .fromTo(".float-chip", { scale: .6, opacity: 0 }, { scale: 1, opacity: 1, stagger: .15, duration: .6, ease: "back.out(2)", clearProps: "scale,opacity" }, "-=.6");

    // بارالاكس بالماوس على الكروت
    if (finePointer) {
      const art = $("heroArt"), stack = $("cardStack");
      const rx = gsap.quickTo(stack, "rotationX", { duration: .8 }), ry = gsap.quickTo(stack, "rotationY", { duration: .8 });
      $("home").addEventListener("pointermove", e => {
        const r = art.getBoundingClientRect();
        const dx = (e.clientX - r.left) / r.width - .5, dy = (e.clientY - r.top) / r.height - .5;
        ry(dx * 14); rx(-dy * 10);
      });
      $("home").addEventListener("pointerleave", () => { rx(0); ry(0); });
    }
    gsap.to(".hero-art", { y: -60, ease: "none", scrollTrigger: { trigger: "#home", start: "top top", end: "bottom top", scrub: true } });
    gsap.to(".hero-copy", { y: -30, opacity: .3, ease: "none", scrollTrigger: { trigger: "#home", start: "40% top", end: "bottom top", scrub: true } });
  }

  // ---------- الكروت الحيّة + عدّاد أقرب عرض ----------
  let liveProducts = [];
  let ringTarget = null;
  let impactSeen = false;   // بيتعرّف هنا لأن frOnProductsLoaded ممكن يتنادى فورًا

  function offerCardHtml(p) {
    const discount = p.oldPrice > 0 ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
    const left = typeof timeLeft === "function" ? timeLeft(p.expiry) : null;
    return `
      <div class="oc-art">${productVisualHtml(p)}
        ${discount > 0 ? `<span class="oc-badge">خصم ${discount}%</span>` : ""}
        ${left ? `<span class="oc-timer"><svg class="ic"><use href="#i-timer"/></svg>${escapeHtml(left.text)}</span>` : `<span class="oc-timer"><svg class="ic"><use href="#i-clock"/></svg>متاح النهارده</span>`}
      </div>
      <div class="oc-body">
        <h3>${escapeHtml(p.name)}</h3>
        <small><svg class="ic"><use href="#i-store"/></svg>${escapeHtml(p.seller)}${p.place ? ` · ${escapeHtml(p.place)}` : ""}</small>
        <div class="oc-price"><strong>${escapeHtml(money(p.price))}</strong>${p.oldPrice > p.price ? `<s>${escapeHtml(money(p.oldPrice))}</s>` : ""}</div>
      </div>`;
  }

  function fillStack(offers) {
    const stack = $("cardStack");
    const cards = [...stack.children];
    if (!offers.length) {
      cards.forEach((c, i) => { c.classList.remove("is-skeleton"); c.innerHTML = i ? "" : `<div class="oc-art">${productVisualHtml({ image: "", category: "", name: "" })}</div><div class="oc-body"><h3>العروض بتنزل طول اليوم</h3><small>ارجع بعد شوية</small></div>`; });
      return;
    }
    cards.forEach((c, i) => {
      const p = offers[i % offers.length];
      c.classList.remove("is-skeleton");
      c.innerHTML = offerCardHtml(p);
      c.dataset.id = p.id;
    });
  }

  let cycleTimer = null;
  function cycleStack() {
    clearInterval(cycleTimer);
    if (!motion || liveProducts.length < 2) return;
    cycleTimer = setInterval(() => {
      if (document.hidden) return;
      const stack = $("cardStack");
      const front = stack.firstElementChild;
      gsap.to(front, { y: 40, scale: .94, opacity: 0, duration: .45, ease: "power2.in", onComplete: () => {
        stack.appendChild(front);
        gsap.set(front, { x: 0, rotate: 0, opacity: 1, clearProps: "all" });
        const next = liveProducts[(Number(front.dataset.idx || 0) + 3) % liveProducts.length];
        if (next) { front.innerHTML = offerCardHtml(next); front.dataset.id = next.id; }
        gsap.fromTo(stack.children, { y: i => -22 * i - 22, scale: i => .94 - i * .06 }, { y: i => -22 * i, scale: i => 1 - i * .06, duration: .7, ease: "expo.out", clearProps: "transform" });
      } });
    }, 4200);
  }

  function pickRing(offers) {
    const timed = offers.filter(p => p.expiry && Date.parse(p.expiry) > Date.now());
    if (!timed.length) return null;
    return timed.sort((a, b) => Date.parse(a.expiry) - Date.parse(b.expiry))[0];
  }

  function tickRing() {
    const t = $("ringTime"), n = $("ringName"), fg = $("ringFg");
    if (!t) return;
    if (!ringTarget) {
      t.textContent = liveProducts.length ? "النهارده" : "—";
      n.textContent = liveProducts.length ? `${liveProducts.length} عروض متاحة دلوقتي` : "بنحمّل العروض…";
      fg.style.strokeDashoffset = liveProducts.length ? 0.25 : 1;
      return;
    }
    const ms = Date.parse(ringTarget.expiry) - Date.now();
    if (ms <= 0) { ringTarget = pickRing(liveProducts); return tickRing(); }
    const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000);
    t.textContent = h >= 24 ? `${Math.floor(h / 24)} يوم ${h % 24} س` : h ? `${h} س ${String(m).padStart(2, "0")} د` : `${m}:${String(s).padStart(2, "0")}`;
    n.textContent = ringTarget.name;
    const total = 12 * 3600000; // نعتبر 12 ساعة = دايرة كاملة
    fg.style.strokeDashoffset = String(1 - Math.min(1, ms / total));
    fg.classList.toggle("urgent", ms < 3 * 3600000);
  }
  setInterval(tickRing, 1000);

  // ---------- أرقام حيّة ----------
  function countTo(el, value, suffix = "") {
    const end = Number(value) || 0;
    if (!motion) { el.textContent = `${end}${suffix}`; return; }
    const obj = { v: Number(String(el.textContent).replace(/[^\d.]/g, "")) || 0 };
    gsap.to(obj, { v: end, duration: 1.4, ease: "expo.out", onUpdate: () => { el.textContent = `${Math.round(obj.v)}${suffix}`; } });
  }

  window.frOnProductsLoaded = list => {
    liveProducts = (list || []).slice();
    const sellers = new Set(liveProducts.map(p => p.seller));
    const discounts = liveProducts.filter(p => p.oldPrice > 0 && p.price < p.oldPrice).map(p => (1 - p.price / p.oldPrice) * 100);
    const avg = discounts.length ? Math.round(discounts.reduce((a, b) => a + b, 0) / discounts.length) : 0;
    if ($("statOffers")) countTo($("statOffers"), liveProducts.length);
    if ($("statDiscount")) $("statDiscount").textContent = avg ? `${avg}%` : "—";
    if ($("statSellers")) countTo($("statSellers"), sellers.size);
    if (!IS_HOME) return;

    const units = liveProducts.reduce((s, p) => s + p.stock, 0);
    const saving = liveProducts.reduce((s, p) => s + p.stock * Math.max(0, p.oldPrice - p.price), 0);
    $("impactUnits").dataset.value = units;
    $("impactMoney").dataset.value = Math.round(saving);
    if (impactSeen) { countTo($("impactUnits"), units); countTo($("impactMoney"), Math.round(saving)); }

    // الكروت: الأقرب للانتهاء الأول، وبعدين الأكبر خصم
    const sorted = [...liveProducts].sort((a, b) => {
      const ea = a.expiry ? Date.parse(a.expiry) : Infinity, eb = b.expiry ? Date.parse(b.expiry) : Infinity;
      if (ea !== eb) return ea - eb;
      return (b.oldPrice - b.price) / (b.oldPrice || 1) - (a.oldPrice - a.price) / (a.oldPrice || 1);
    });
    liveProducts = sorted;
    fillStack(sorted);
    [...$("cardStack").children].forEach((c, i) => { c.dataset.idx = i; });
    ringTarget = pickRing(sorted);
    tickRing();
    cycleStack();
  };
  if (typeof productsLoaded !== "undefined" && productsLoaded) window.frOnProductsLoaded(products);

  // ---------- ظهور الأقسام مع السكرول ----------
  function reveals() {
    if (!motion) return;
    ScrollTrigger.batch("[data-reveal]", {
      start: "top 88%",
      onEnter: batch => gsap.fromTo(batch, { y: 36, opacity: 0 }, { y: 0, opacity: 1, duration: .9, stagger: .1, ease: "expo.out", overwrite: true }),
      once: true
    });
    gsap.utils.toArray("[data-count]").forEach(el => {
      ScrollTrigger.create({ trigger: el, start: "top 90%", once: true, onEnter: () => {
        const v = el.dataset.value ?? el.textContent;
        countTo(el, v, el.dataset.suffix || "");
      } });
    });
    if (IS_HOME) ScrollTrigger.create({ trigger: "#impact", start: "top 70%", once: true, onEnter: () => {
      impactSeen = true;
      // GSAP بيحوّل stroke-dashoffset لـ px وبيبوّظ القيمة مع pathLength=1، فبنحرّك رقم وسيط ونكتب القيمة بنفسنا
      const ring = $("impactRing"), rp = { v: 1 };
      ring.style.opacity = "1";
      gsap.to(rp, { v: 1 - 1 / 3, duration: 1.8, ease: "expo.out", onUpdate: () => { ring.style.strokeDashoffset = String(rp.v); } });
      gsap.fromTo(".impact-number strong", { scale: .7, opacity: 0 }, { scale: 1, opacity: 1, duration: 1, ease: "back.out(1.6)" });
      countTo($("impactUnits"), $("impactUnits").dataset.value || 0);
      countTo($("impactMoney"), $("impactMoney").dataset.value || 0);
    } });
    if (IS_HOME) ScrollTrigger.create({ trigger: "#miniChart", start: "top 85%", once: true, onEnter: () => {
      gsap.fromTo("#miniChart div", { scaleY: .05 }, { scaleY: 1, duration: 1.1, stagger: .08, ease: "expo.out" });
    } });
    ScrollTrigger.batch(".product-card:not(.skeleton)", { start: "top 92%", once: true,
      onEnter: b => gsap.fromTo(b, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: .8, stagger: .07, ease: "expo.out", clearProps: "transform" }) });
  }

  // ---------- "من الرف لبيتك": المشهد (بيشتغل حتى من غير حركة) ----------
  // المشهد متصمم على 520×580 وبيتصغّر على قد المسرح، وعدّاد العرض بيعدّ فعلًا طول ما القسم ظاهر.
  function journeyScene() {
    const stage = $("jrStage"), scene = $("jrScene"), timer = $("jrTimer");
    if (!stage || !scene) return;
    const fit = () => {
      const r = stage.getBoundingClientRect();
      if (r.width && r.height) scene.style.setProperty("--jr-s", Math.min(r.width / 520, r.height / 580).toFixed(4));
    };
    fit();
    if ("ResizeObserver" in window) new ResizeObserver(fit).observe(stage);
    else window.addEventListener("resize", fit);

    let left = 2 * 3600 + 59 * 60 + 41, tick = null;
    const pad = n => String(n).padStart(2, "0");
    const draw = () => { timer.textContent = `${Math.floor(left / 3600)}:${pad(Math.floor(left / 60) % 60)}:${pad(left % 60)}`; };
    const run = on => { clearInterval(tick); tick = on ? setInterval(() => { left = left > 0 ? left - 1 : 3 * 3600; draw(); }, 1000) : null; };
    if (timer && "IntersectionObserver" in window) new IntersectionObserver(es => run(es[0].isIntersecting)).observe(stage);
  }

  // ---------- "من الرف لبيتك": قصة بتتحكي مع السكرول ----------
  // القسم بيفضل ثابت (sticky) والمشهد بيمشي مع السكرول: محلات بتظهر ← عرض ← يتحجز ← يتوصّل للبيت.
  // على الشاشات القصيرة (أقل من 561px طول) القسم بيفضل ثابت بكل خطواته (نفس الـ CSS).
  function journey() {
    if (!motion || !$("jrScene")) return;
    const mm = gsap.matchMedia();
    mm.add({ story: "(min-height: 561px)", mobile: "(max-width: 1000px)" }, ctx => {
      if (!ctx.conditions.story) return;
      const scene = $("jrScene");
      const q = sel => [...scene.querySelectorAll(sel)];
      const steps = [...document.querySelectorAll(".jr-step")];
      const bars = [...document.querySelectorAll(".jr-bar i")];
      const list = $("jrSteps");
      const map = scene.querySelector(".jr-map");
      const shops = q(".jr-shop"), main = shops[0], others = shops.slice(1);
      const home = $("jrHome"), bag = $("jrBag"), eta = $("jrEta"), offer = $("jrOffer"), sheet = $("jrSheet");
      const rider = $("jrRider"), done = $("jrDone"), btn = $("jrBtn"), etaMin = $("jrEtaMin");
      const stock = offer.querySelector(".jr-stock"), bagCount = bag.querySelector(".jr-swap"), etaSwap = eta.querySelector(".jr-swap");
      const first = el => el.querySelector("em"), second = el => el.querySelector("em + em");
      const sheetRows = q(".jr-line, .jr-chips, .jr-save"), stars = q(".jr-stars .ic");
      const route = $("jrRoute").getAttribute("d");
      const START = { x: 92, y: 128 }, END = { x: 300, y: 440 };
      const cx = el => el.offsetLeft + el.offsetWidth / 2, cy = el => el.offsetTop + el.offsetHeight / 2;
      const ox = cx(offer), oy = cy(offer);

      // البداية: المسرح فاضي
      gsap.set(map, { opacity: .25, scale: 1.06, transformOrigin: "50% 50%" });
      gsap.set(shops, { autoAlpha: 0, y: -24, scale: .5 });
      gsap.set(home, { autoAlpha: 0, scale: .6 });
      gsap.set([bag, eta], { autoAlpha: 0, y: -10 });
      gsap.set(offer, { autoAlpha: 0, scale: .2, x: START.x - ox, y: START.y - oy });   // الكارت بيطلع من الفرن
      gsap.set(".jr-off", { scale: 0 });
      gsap.set([btn, stock, bagCount, etaSwap].map(second), { autoAlpha: 0, y: 8 });
      gsap.set(sheet, { autoAlpha: 0, yPercent: 120 });
      gsap.set(sheetRows, { autoAlpha: 0, y: 12 });
      gsap.set(q(".jr-check circle, .jr-check path"), { strokeDashoffset: 1 });
      gsap.set("#jrRoute", { opacity: 0 });
      gsap.set("#jrRouteFill", { strokeDashoffset: 1 });
      gsap.set(rider, { autoAlpha: 0, x: START.x, y: START.y });
      gsap.set(done, { autoAlpha: 0, y: 14, scale: .92 });
      gsap.set(stars, { color: "#d7ddd9" });

      const etaState = { m: 12 };
      const tl = gsap.timeline({ defaults: { ease: "power2.out" } });
      // 1) اكتشف (0 → 3.3)
      tl.to(map, { opacity: 1, scale: 1, duration: 1 }, 0)
        .to(home, { autoAlpha: 1, scale: 1, duration: .5, ease: "back.out(2)" }, .25)
        .to(shops, { autoAlpha: 1, y: 0, scale: 1, duration: .6, ease: "back.out(2.2)", stagger: .2 }, .45)
        .to(bag, { autoAlpha: 1, y: 0, duration: .4 }, 1)
        .to(others, { opacity: .4, duration: .4 }, 1.5)
        .to(main, { scale: 1.12, duration: .4 }, 1.5)
        .to(offer, { autoAlpha: 1, scale: 1, x: 0, y: 0, duration: 1.1, ease: "expo.out" }, 1.6)
        .to(".jr-off", { scale: 1, duration: .4, ease: "back.out(3)" }, 2.4)
      // 2) احجز (3.3 → 6.6)
        .to(btn, { scale: .94, duration: .15, ease: "power1.inOut" }, 3.4)
        .to(btn, { scale: 1, backgroundColor: "#d4f07a", duration: .25 }, 3.55)
        .to(first(btn), { autoAlpha: 0, y: -8, duration: .2 }, 3.5)
        .to(second(btn), { autoAlpha: 1, y: 0, duration: .2 }, 3.6)
        .to(first(stock), { autoAlpha: 0, y: -6, duration: .2 }, 3.65)
        .to(second(stock), { autoAlpha: 1, y: 0, duration: .2 }, 3.7)
        .to(offer, { x: cx(bag) - ox, y: cy(bag) - oy, scale: .08, rotation: -10, autoAlpha: 0, duration: .9, ease: "power3.in" }, 4)
        .to(bag, { scale: 1.16, duration: .15 }, 4.85)
        .to(bag, { scale: 1, duration: .3 }, 5)
        .to(first(bagCount), { autoAlpha: 0, y: -8, duration: .15 }, 4.85)
        .to(second(bagCount), { autoAlpha: 1, y: 0, duration: .15 }, 4.9)
        .to(map, { opacity: .45, duration: .4 }, 4.9)
        .to(others, { opacity: 0, duration: .3 }, 4.9)
        .to(sheet, { autoAlpha: 1, yPercent: 0, duration: .8, ease: "expo.out" }, 5)
        .to(q(".jr-check circle"), { strokeDashoffset: 0, duration: .45 }, 5.35)
        .to(q(".jr-check path"), { strokeDashoffset: 0, duration: .3 }, 5.75)
        .to(sheetRows, { autoAlpha: 1, y: 0, duration: .3, stagger: .12 }, 5.5)
      // 3) استلم (6.6 → 10)
        .to(sheet, { autoAlpha: 0, yPercent: 120, duration: .6, ease: "power2.in" }, 6.6)
        .to(map, { opacity: 1, duration: .4 }, 6.95)
        .to(main, { scale: 1, duration: .3 }, 6.95)
        .to(others, { opacity: .4, duration: .3 }, 6.95)
        .to("#jrRoute", { opacity: 1, duration: .3 }, 7)
        .to(eta, { autoAlpha: 1, y: 0, duration: .3 }, 7)
        .to(rider, { autoAlpha: 1, duration: .2 }, 7.1)
        .to("#jrRouteFill", { strokeDashoffset: 0, duration: 2, ease: "none" }, 7.2)
        .to(rider, window.MotionPathPlugin ? { motionPath: { path: route }, duration: 2, ease: "none" } : { x: END.x, y: END.y, duration: 2, ease: "none" }, 7.2)
        .to(etaState, { m: 0, duration: 2, ease: "none", onUpdate: () => { etaMin.textContent = Math.max(1, Math.ceil(etaState.m)); } }, 7.2)
        .to(first(etaSwap), { autoAlpha: 0, y: -8, duration: .2 }, 9.2)
        .to(second(etaSwap), { autoAlpha: 1, y: 0, duration: .2 }, 9.25)
        .to(rider, { scale: 0, autoAlpha: 0, duration: .25 }, 9.3)
        .to(home, { scale: 1.22, duration: .2 }, 9.3)
        .to(home, { scale: 1, duration: .35 }, 9.5)
        .to(done, { autoAlpha: 1, y: 0, scale: 1, duration: .5, ease: "back.out(1.8)" }, 9.35)
        .to(stars, { color: "#f0a63a", duration: .15, stagger: .08 }, 9.6)
        .to({}, { duration: .4 }, 9.9);

      // الخطوة الظاهرة في النص ماشية مع المشهد نفسه (مش مع السكرول) عشان يفضلوا متزامنين
      let current = -1;
      const sync = () => {
        const p = tl.progress(), i = p < .33 ? 0 : p < .66 ? 1 : 2;
        if (i !== current) { current = i; steps.forEach((s, k) => s.classList.toggle("is-active", k === i)); }
        list.style.setProperty("--p", p.toFixed(4));
        bars.forEach((b, k) => b.style.setProperty("--f", Math.min(1, Math.max(0, p * 3 - k)).toFixed(3)));
      };
      tl.eventCallback("onUpdate", sync);
      // بيبدأ يتبني وهو داخل الشاشة، ويخلص مع آخر القسم
      ScrollTrigger.create({ trigger: "#how-it-works", start: "top 55%", end: "bottom bottom", animation: tl, scrub: ctx.conditions.mobile ? .5 : .8 });
      sync();
      return () => {
        steps.forEach((s, k) => s.classList.toggle("is-active", k === 0));
        list.style.removeProperty("--p");
        bars.forEach(b => b.style.removeProperty("--f"));
      };
    });
  }

  // ---------- أي زرار "انضم كتاجر" ----------
  document.addEventListener("click", e => { if (e.target.closest("[data-open-seller]")) window.frOpenSellerFlow?.(); });

  // ---------- تجربة التسعير الذكي + منحنى الدخل ----------
  function pricingDemo() {
    const demo = $("pricingDemo");
    if (!demo) return;
    const f = { category: $("pdCategory"), price: $("pdPrice"), qty: $("pdQty"), hours: $("pdHours"), hoursOut: $("pdHoursOut") };
    const out = { rev: $("pdRevDiscount"), revD: $("pdRevDetail"), res: $("pdResDiscount"), resD: $("pdResDetail") };
    const chart = { line: $("pdLine"), area: $("pdArea"), dRev: $("pdDotRev"), dRes: $("pdDotRes") };
    const hoursText = h => (h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h <= 10 ? `${h} ساعات` : `${h} ساعة`);
    const pct = v => `${Math.round(v * 100)}%`;
    const fmt = v => `${Number(v).toFixed(1).replace(/\.0$/, "")} ج.م`;
    const detail = r => `السعر ${fmt(r.price)} · هيتباع حوالي ${pct(r.expected_sell_through)} · دخل متوقع ${fmt(r.expected_revenue)}`;

    const W = 320, H = 120, PAD = 10;
    let curY = null;
    function render(ys, iRev, iRes) {
      const n = ys.length, xs = ys.map((_, i) => PAD + (i / (n - 1)) * (W - PAD * 2));
      const d = ys.map((y, i) => `${i ? "L" : "M"}${xs[i].toFixed(1)} ${y.toFixed(1)}`).join(" ");
      chart.line.setAttribute("d", d);
      chart.area.setAttribute("d", `${d} L${xs[n - 1]} ${H} L${xs[0]} ${H} Z`);
      chart.dRev.setAttribute("cx", xs[iRev]); chart.dRev.setAttribute("cy", ys[iRev]);
      chart.dRes.setAttribute("cx", xs[iRes]); chart.dRes.setAttribute("cy", ys[iRes]);
    }
    function drawCurve(curve, iRev, iRes) {
      const max = Math.max(...curve.map(c => c.rev)) || 1;
      const target = curve.map(c => H - PAD - (c.rev / max) * (H - PAD * 2));
      if (!motion || !curY) { curY = target; render(curY, iRev, iRes); return; }
      const from = curY.slice();
      const obj = { t: 0 };
      gsap.to(obj, { t: 1, duration: .7, ease: "expo.out", onUpdate: () => { curY = from.map((y, i) => y + (target[i] - y) * obj.t); render(curY, iRev, iRes); } });
    }
    function numTo(el, value) {
      if (!motion) { el.textContent = `${value}%`; return; }
      const o = { v: Number(el.textContent.replace(/[^\d]/g, "")) || 0 };
      gsap.to(o, { v: value, duration: .6, ease: "expo.out", onUpdate: () => { el.textContent = `${Math.round(o.v)}%`; } });
    }

    let timer = null, ready = false, retries = 0;
    async function update() {
      const hours = Number(f.hours.value);
      f.hoursOut.textContent = hoursText(hours);
      const price = Number(f.price.value), qty = Number(f.qty.value);
      if (!(price > 0) || !(qty >= 1)) { out.revD.textContent = "اكتب سعر وكمية صحيحين."; out.resD.textContent = ""; return; }
      try {
        const r = await window.FRPricing.suggest({ sellerId: null, sellerType: null, category: f.category.value, originalPrice: Math.min(price, 2000), quantity: Math.min(Math.round(qty), 500), hoursLeft: hours });
        ready = true;
        numTo(out.rev, r.max_revenue.discount_percent); out.revD.textContent = detail(r.max_revenue);
        numTo(out.res, r.max_rescue.discount_percent); out.resD.textContent = detail(r.max_rescue);
        const curve = r.max_revenue.curve;
        const iRev = curve.findIndex(c => Math.round(c.d * 100) === r.max_revenue.discount_percent);
        const iRes = curve.findIndex(c => Math.round(c.d * 100) === r.max_rescue.discount_percent);
        drawCurve(curve, Math.max(0, iRev), Math.max(0, iRes));
        retries = 0;
      } catch (error) {
        // النت ممكن يقطع لحظة (موبايل أو أول زيارة): نحاول تاني لوحدنا 3 مرات قبل ما نطلب من الزائر يحدّث الصفحة
        if (retries < 3) { retries += 1; out.revD.textContent = "بنحمّل النموذج…"; setTimeout(update, 1200 * retries); return; }
        console.error("Pricing demo error:", error);
        out.revD.textContent = "تعذر تحميل النموذج. حدّث الصفحة وجرّب تاني.";
      }
    }
    const schedule = () => { clearTimeout(timer); timer = setTimeout(update, ready ? 100 : 0); };
    demo.addEventListener("input", schedule);
    demo.addEventListener("change", schedule);
    $("pdForm").addEventListener("submit", e => e.preventDefault());
    let started = false;
    const start = () => { if (window.FRPricing) update(); else setTimeout(start, 150); };
    const begin = () => { if (!started) { started = true; start(); } };
    if ("IntersectionObserver" in window) {
      const lazy = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { lazy.disconnect(); begin(); } }, { rootMargin: "500px 0px" });
      lazy.observe(demo);
      // احتياطي: لو الزائر نط للقسم مرة واحدة (لينك أو سكرول برمجي) ممكن المراقب ما يلحقش، فنجهّز النموذج بعد ما الصفحة تهدى
      const later = () => setTimeout(begin, 4000);
      if (document.readyState === "complete") later(); else window.addEventListener("load", later, { once: true });
    } else begin();
  }

  // ---------- تشغيل ----------
  aurora();
  pricingDemo();
  journeyScene();
  if (motion) {
    playIntro().then(() => { heroIn(); reveals(); journey(); ScrollTrigger.refresh(); });
    window.addEventListener("load", () => ScrollTrigger.refresh());

    // العروض بتوصل من القاعدة بعد ما الحركة اتحسبت، فالصفحة بتطول والأقسام اللي تحت بتنزل.
    // أي تغيير في طول الأقسام اللي قبل "إزاي بنشتغل" لازم يعيد حساب نقطة التثبيت، وإلا القسم يركب على العروض.
    if ("ResizeObserver" in window) {
      let timer = null;
      const heights = new Map();
      const watched = ["home", "products"].map($).concat([...document.querySelectorAll(".ribbon")]).filter(Boolean);
      const ro = new ResizeObserver(entries => {
        const changed = entries.some(e => {
          const h = Math.round(e.contentRect.height);
          const before = heights.get(e.target);
          heights.set(e.target, h);
          return before !== undefined && Math.abs(before - h) > 1;
        });
        if (!changed) return;
        clearTimeout(timer);
        timer = setTimeout(() => ScrollTrigger.refresh(), 60);
      });
      watched.forEach(el => ro.observe(el));
    }
  }
})();
