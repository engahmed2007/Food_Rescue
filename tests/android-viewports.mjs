// بيفحص المقاسات على شاشات أندرويد حقيقية (لمس + User-Agent التطبيق):
//   node tests/android-viewports.mjs http://127.0.0.1:8766/ docs/screenshots/android
// لكل جهاز: مفيش scroll أفقي، الهيدر متّسع، مفيش عنصر طالع برّه الشاشة، الأزرار كبيرة كفاية للمس،
// النوافذ (السلة، تسجيل الدخول) داخل الشاشة، القوايم المنسدلة بتفتح جوه الشاشة.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { startBrowser, reporter, sleep } from "./lib/cdp.mjs";

const BASE = (process.argv[2] || "http://127.0.0.1:8766/").replace(/\/?$/, "/");
const OUT = resolve(process.argv[3] || "docs/screenshots/android");
mkdirSync(OUT, { recursive: true });

const DEVICES = [
  { name: "small-360x640", w: 360, h: 640, dpr: 2 },
  { name: "galaxy-360x780", w: 360, h: 780, dpr: 3 },
  { name: "redmi-393x873", w: 393, h: 873, dpr: 2.75 },
  { name: "pixel-412x915", w: 412, h: 915, dpr: 2.625 },
  { name: "tablet-800x1280", w: 800, h: 1280, dpr: 2 },
  { name: "landscape-915x412", w: 915, h: 412, dpr: 2.625 }
];
const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 FoodRescueApp/1.0.0";

const { check, summary } = reporter();
const b = await startBrowser();
const errors = [];
b.on(m => { if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
await b.send("Page.enable"); await b.send("Runtime.enable");
await b.send("Emulation.setUserAgentOverride", { userAgent: UA, platform: "Linux armv8l" });
await b.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await b.send("Emulation.setEmitTouchEventsForMouse", { enabled: true, configuration: "mobile" });

const cards = "document.querySelectorAll('#productGrid .product-card:not(.skeleton)').length";

// عناصر ظاهرة طالعة برّه عرض الشاشة (بنستثني الحاجات اللي متعمّلة تتحرك برّه: الشريط، الرحلة، الخلفيات)
const OFFSCREEN = `(() => {
  const W = innerWidth, bad = [];
  const skip = el => el.closest('.ribbon,.footer-marquee,.how-track,.aurora,.cursor-glow,.hidden,[hidden],.fs-native,.skip-link,.hero-grid,.category-filters,.fs-list,.impact-glow,.cta-beam,.hero::before');
  document.querySelectorAll('body *').forEach(el => {
    if (skip(el)) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed' && el.id === 'toast') return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (r.right > W + 1 || r.left < -1) bad.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + [...el.classList].join('.')) + ' ' + Math.round(r.left) + '→' + Math.round(r.right));
  });
  return [...new Set(bad)].slice(0, 6);
})()`;

async function load(url, d) {
  await b.send("Emulation.setDeviceMetricsOverride", { width: d.w, height: d.h, deviceScaleFactor: d.dpr, mobile: true, screenWidth: d.w, screenHeight: d.h });
  await b.send("Page.navigate", { url });
  await b.waitFor("document.readyState === 'complete' && !document.getElementById('intro')", 20000);
  await b.waitFor(`${cards} > 0`, 30000);
  await sleep(1800);
  await b.evaluate("document.getElementById('previewPill')?.remove()");
}

try {
  for (const d of DEVICES) {
    const tag = d.name;
    // ---------- الرئيسية ----------
    await load(BASE, d);
    check(`${tag}: كلاس التطبيق اتفعّل`, await b.evaluate("document.documentElement.classList.contains('in-app')"));
    const layout = await b.evaluate("({inner: innerWidth, scroll: document.documentElement.scrollWidth})");
    check(`${tag}: الرئيسية من غير scroll أفقي`, layout.inner === d.w && layout.scroll <= d.w, `${layout.scroll}px`);

    const header = await b.evaluate(`(() => {
      const ids = ['.brand', '#openCart', '#loginButton', '#mobileMenu'];
      const rects = ids.map(s => document.querySelector('.site-header ' + s)).filter(e => e && e.offsetParent !== null).map(e => e.getBoundingClientRect());
      const inside = rects.every(r => r.left >= 0 && r.right <= innerWidth);
      let overlap = false;
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i], c = rects[j];
        if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) overlap = true;
      }
      return { count: rects.length, inside, overlap };
    })()`);
    check(`${tag}: الهيدر متّسع ومفيش تداخل`, header.inside && !header.overlap, JSON.stringify(header));

    const titleOk = await b.evaluate("(() => { const t = document.querySelector('.hero-title'); const r = t.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })()");
    check(`${tag}: عنوان الـ Hero جوه الشاشة`, titleOk);
    await b.shot(join(OUT, `${tag}-home.png`), false);

    // نمسح الصفحة كلها ونتأكد مفيش عنصر طالع برّه
    const total = await b.evaluate("document.documentElement.scrollHeight");
    let off = [];
    for (let y = 0; y < total; y += Math.round(d.h * 0.8)) {
      await b.evaluate(`scrollTo(0, ${y})`);
      await sleep(140);
      off = off.concat(await b.evaluate(OFFSCREEN));
    }
    off = [...new Set(off)];
    check(`${tag}: مفيش عنصر طالع برّه الشاشة في الرئيسية`, off.length === 0, off.slice(0, 4).join(" | "));

    // أزرار صغيرة على اللمس
    const small = await b.evaluate(`[...document.querySelectorAll('main button, main a.button, .site-header button, .product-card button')].filter(e => e.offsetParent !== null).map(e => e.getBoundingClientRect()).filter(r => r.height < 34 || r.width < 34).length`);
    check(`${tag}: الأزرار مناسبة للمس (34px+)`, small === 0, `${small} زرار صغير`);

    // الكروت في الصفحة الرئيسية
    await b.evaluate("document.getElementById('products').scrollIntoView()");
    await sleep(900);
    const cardW = await b.evaluate("Math.round(document.querySelector('#productGrid .product-card').getBoundingClientRect().width)");
    check(`${tag}: عرض الكارت مقروء`, cardW >= 150, `${cardW}px`);
    await b.shot(join(OUT, `${tag}-offers-preview.png`), false);

    // السلة
    await b.evaluate("document.querySelector('[data-add]').click()");
    await b.evaluate("document.getElementById('openCart').click()");
    await sleep(500);
    const cart = await b.evaluate(`(() => { const m = document.querySelector('#cartModal .modal').getBoundingClientRect(); const btn = document.getElementById('checkoutButton').getBoundingClientRect();
      return { inside: m.left >= 0 && m.right <= innerWidth && m.top >= 0 && m.bottom <= innerHeight + 1, btnVisible: btn.bottom <= innerHeight + 1 && btn.top >= 0 }; })()`);
    check(`${tag}: نافذة السلة جوه الشاشة وزرار التأكيد ظاهر`, cart.inside && cart.btnVisible, JSON.stringify(cart));
    // القايمة المنسدلة جوه السلة
    await b.evaluate("document.getElementById('fulfillmentMethod').closest('.fs').querySelector('.fs-trigger').click()");
    await sleep(350);
    const dd = await b.evaluate("(() => { const l = [...document.querySelectorAll('.fs-list')].find(x => !x.hidden); if (!l) return null; const r = l.getBoundingClientRect(); return { inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight + 1 }; })()");
    check(`${tag}: القايمة المنسدلة بتفتح جوه الشاشة`, dd && dd.inside, JSON.stringify(dd));
    await b.shot(join(OUT, `${tag}-cart.png`), false);
    // زرار الرجوع بتاع التطبيق: يقفل القايمة، وبعدين النافذة
    const back1 = await b.evaluate("window.frHandleBack()");
    const back2 = await b.evaluate("window.frHandleBack()");
    const back3 = await b.evaluate("window.frHandleBack()");
    const closed = await b.evaluate("document.getElementById('cartModal').classList.contains('hidden')");
    check(`${tag}: زرار الرجوع بيقفل القايمة ثم النافذة`, back1 === true && back2 === true && back3 === false && closed, `${back1},${back2},${back3}`);
    await b.evaluate("localStorage.removeItem('food_rescue_cart_v1')");

    // تسجيل الدخول
    await b.evaluate("document.getElementById('loginButton').click()");
    await sleep(400);
    const auth = await b.evaluate("(() => { const m = document.querySelector('#authModal .modal').getBoundingClientRect(); return m.left >= 0 && m.right <= innerWidth && m.top >= 0 && m.bottom <= innerHeight + 1; })()");
    check(`${tag}: نافذة تسجيل الدخول جوه الشاشة`, auth);
    await b.evaluate("window.frHandleBack()");

    // قايمة الموبايل
    const hasMenu = await b.evaluate("getComputedStyle(document.getElementById('mobileMenu')).display !== 'none'");
    if (hasMenu) {
      await b.evaluate("scrollTo(0, 0)"); await sleep(200);
      await b.evaluate("document.getElementById('mobileMenu').click()");
      await sleep(250);
      const nav = await b.evaluate("(() => { const r = document.getElementById('mainNav').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })()");
      check(`${tag}: قايمة الموبايل جوه الشاشة`, nav);
      await b.shot(join(OUT, `${tag}-menu.png`), false);
      await b.evaluate("window.frHandleBack()");
    }

    // ---------- صفحة العروض ----------
    await load(BASE + "offers.html", d);
    const offers = await b.evaluate("({inner: innerWidth, scroll: document.documentElement.scrollWidth})");
    check(`${tag}: صفحة العروض من غير scroll أفقي`, offers.scroll <= d.w, `${offers.scroll}px`);
    await b.evaluate("document.getElementById('catalog').scrollIntoView()");
    await sleep(700);
    const offOffers = await b.evaluate(OFFSCREEN);
    check(`${tag}: مفيش عنصر طالع برّه الشاشة في العروض`, offOffers.length === 0, offOffers.join(" | "));
    await b.shot(join(OUT, `${tag}-catalog.png`), false);
  }
  check("مفيش أخطاء JavaScript", errors.length === 0, errors.slice(0, 3).join(" | "));
} catch (e) {
  check("الفحص كمل للآخر", false, e.message);
} finally {
  await b.close();
  process.exit(summary() ? 1 : 0);
}
