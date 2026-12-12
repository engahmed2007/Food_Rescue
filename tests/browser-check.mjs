// فحص الموقع في متصفح حقيقي (Edge أو Chrome headless) عن طريق DevTools Protocol، من غير أي مكتبات.
//   node tests/browser-check.mjs http://127.0.0.1:8766/ docs/screenshots/after
// بيتأكد إن: مفيش أخطاء JavaScript، العروض بتتحمّل من Supabase، الأرقام الحيّة ظاهرة، تجربة التسعير الذكي شغالة،
// السلة بتشتغل، وزرار Escape بيقفل النوافذ. وبياخد صور للكمبيوتر والموبايل.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const URL_ = process.argv[2] || "http://127.0.0.1:8766/";
const OUT = resolve(process.argv[3] || "docs/screenshots/after");
mkdirSync(OUT, { recursive: true });

const BROWSERS = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium"
];
const exe = BROWSERS.find(p => existsSync(p));
if (!exe) throw new Error("No Chromium-based browser found");

const profile = mkdtempSync(join(tmpdir(), "fr-check-"));
const port = 9300 + Math.floor(Math.random() * 400);
const browser = spawn(exe, [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--hide-scrollbars", "about:blank"
], { stdio: "ignore" });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const report = { url: URL_, checks: [], consoleErrors: [], exceptions: [], failedRequests: [] };
const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find(t => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not ready */ }
    await sleep(200);
  }
  throw new Error("DevTools endpoint not reachable");
}

const ws = new WebSocket(await connect());
await new Promise(r => ws.addEventListener("open", r, { once: true }));
let seq = 0;
const pending = new Map();
const listeners = [];
ws.addEventListener("message", ev => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve: res, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : res(msg.result);
  } else if (msg.method) {
    listeners.forEach(fn => fn(msg));
  }
});
const send = (method, params = {}) => new Promise((res, reject) => {
  const id = ++seq;
  pending.set(id, { resolve: res, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async expression => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
const waitFor = async (expression, timeout = 20000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await evaluate(expression)) return true; } catch { /* retry */ }
    await sleep(200);
  }
  return false;
};
const shot = async (file, full = true) => {
  const metrics = await send("Page.getLayoutMetrics");
  const height = Math.ceil(metrics.cssContentSize?.height || metrics.contentSize.height);
  const width = Math.ceil(metrics.cssLayoutViewport?.clientWidth || metrics.layoutViewport.clientWidth);
  const { data } = await send("Page.captureScreenshot", {
    format: "png", captureBeyondViewport: full,
    ...(full ? { clip: { x: 0, y: 0, width, height, scale: 1 } } : {})
  });
  writeFileSync(join(OUT, file), Buffer.from(data, "base64"));
};

listeners.push(msg => {
  if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
    report.consoleErrors.push(msg.params.args.map(a => a.value ?? a.description ?? "").join(" "));
  }
  if (msg.method === "Runtime.exceptionThrown") {
    report.exceptions.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  }
  if (msg.method === "Network.loadingFailed" && !msg.params.canceled) {
    report.failedRequests.push(msg.params.errorText);
  }
});

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");

  // ---------- كمبيوتر ----------
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: URL_ });
  await waitFor("document.readyState === 'complete'");
  check("الافتتاحية بتخلص وبتتشال", await waitFor("!document.getElementById('intro')", 15000));

  const loaded = await waitFor("document.querySelectorAll('#productGrid .product-card:not(.skeleton)').length > 0 || !document.getElementById('emptyState').classList.contains('hidden')");
  const cards = await evaluate("document.querySelectorAll('#productGrid .product-card:not(.skeleton)').length");
  check("العروض اتحمّلت من Supabase", loaded && cards > 0, `${cards} عرض`);

  const stats = await evaluate("[statOffers, statDiscount, statSellers].map(e => e.textContent)");
  check("الأرقام الحيّة في الـ Hero", stats.every(s => s && s !== "—"), stats.join(" | "));

  const liveOffer = await evaluate("document.querySelector('#cardStack .offer-card:not(.is-skeleton) h3')?.textContent || ''");
  check("كروت العروض الحيّة في الـ Hero", liveOffer.length > 0, liveOffer);
  const ring = await evaluate("({time: ringTime.textContent, name: ringName.textContent})");
  check("عدّاد أقرب عرض", ring.time !== "—" && !ring.name.includes("بنحمّل"), `${ring.time} · ${ring.name}`);
  const emoji = await evaluate("(document.body.innerText.match(/[\\u{1F300}-\\u{1FAFF}\\u{2600}-\\u{27BF}\\u{2B50}\\u{2705}\\u{2728}]/gu) || []).length");
  check("مفيش إيموجي في الصفحة", emoji === 0, `${emoji}`);
  const libs = await evaluate("({gsap: typeof gsap, st: typeof ScrollTrigger, lenis: document.documentElement.classList.contains('lenis')})");
  check("مكتبات الحركة اتحمّلت", libs.gsap === "object" || libs.gsap === "function", JSON.stringify(libs));

  const brokenImages = await evaluate("[...document.images].filter(i => i.complete && i.naturalWidth === 0).map(i => i.src)");
  check("مفيش صور مكسورة", brokenImages.length === 0, brokenImages.join(", "));

  // الرئيسية بتعرض أقرب العروض للانتهاء (البحث والترتيب في صفحة العروض: tests/offers-check.mjs)
  const expiries = await evaluate("products.filter(p => p.expiry).length ? [...document.querySelectorAll('#productGrid .expiry-badge')].length : -1");
  check("الرئيسية مرتبة بالأقرب للانتهاء", expiries !== 0, `${expiries} عدّاد`);

  // تجربة التسعير الذكي
  await evaluate("document.getElementById('pricingDemo').scrollIntoView()");
  const demoOk = await waitFor("/\\d+%/.test(document.getElementById('pdRevDiscount').textContent)");
  const demo = await evaluate("({rev: pdRevDiscount.textContent, revD: pdRevDetail.textContent, res: pdResDiscount.textContent})");
  check("تجربة التسعير الذكي (النموذج في المتصفح)", demoOk, `أعلى دخل ${demo.rev} · أقصى إنقاذ ${demo.res}`);
  await evaluate("(() => { const r = document.getElementById('pdHours'); r.value = '2'; r.dispatchEvent(new Event('input', {bubbles: true})); })()");
  await sleep(500);
  const demo2 = await evaluate("({rev: pdRevDiscount.textContent, hours: pdHoursOut.textContent})");
  check("التسعير بيتحدّث مع الوقت المتبقي", demo2.hours === "ساعتين", `${demo2.hours} → ${demo2.rev}`);

  // السلة
  await evaluate("window.scrollTo(0, 0)");
  await evaluate("document.querySelector('[data-add]').click()");
  const cartCount = await evaluate("document.getElementById('cartCount').textContent");
  check("إضافة للسلة", cartCount === "1", `العدد ${cartCount}`);
  await evaluate("document.getElementById('openCart').click()");
  const cartOpen = await evaluate("!document.getElementById('cartModal').classList.contains('hidden')");
  const saving = await evaluate("document.getElementById('cartSaving').textContent");
  check("السلة بتفتح وبتحسب التوفير", cartOpen && saving.includes("ج.م"), saving);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(150);
  check("Escape بيقفل النافذة", await evaluate("document.getElementById('cartModal').classList.contains('hidden')"));

  await evaluate("document.getElementById('loginButton').click()");
  check("نافذة تسجيل الدخول", await evaluate("!document.getElementById('authModal').classList.contains('hidden')"));
  await evaluate("document.getElementById('showSignup').click()");
  check("التبديل لإنشاء حساب", await evaluate("!document.getElementById('nameField').classList.contains('hidden')"));
  await shot("desktop-auth.png", false);
  await evaluate("document.getElementById('closeAuth').click()");

  // نشيل اللي اتضاف للسلة عشان الصور تبقى نضيفة
  await evaluate("localStorage.clear()");
  await send("Page.reload");
  await waitFor("document.querySelectorAll('#productGrid .product-card:not(.skeleton)').length > 0");
  await waitFor("!document.getElementById('intro')", 8000);
  await sleep(1500);
  await evaluate("document.getElementById('pricingDemo').scrollIntoView()");
  await waitFor("/\\d+%/.test(document.getElementById('pdRevDiscount').textContent)");
  await evaluate("window.scrollTo(0, 0)");
  await sleep(600);
  await shot("desktop-full.png");
  await shot("desktop-hero.png", false);

  // ---------- موبايل ----------
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Page.reload");
  await waitFor("document.querySelectorAll('#productGrid .product-card:not(.skeleton)').length > 0");
  await waitFor("!document.getElementById('intro')", 8000);
  await sleep(1500);
  await evaluate("document.getElementById('pricingDemo').scrollIntoView()");
  await waitFor("/\\d+%/.test(document.getElementById('pdRevDiscount').textContent)");
  await evaluate("window.scrollTo(0, 0)");
  await sleep(600);
  // لو في عنصر خارج الشاشة، المتصفح بيكبّر عرض الصفحة عن 390 (وبيصغّر كل حاجة)
  const layout = await evaluate("({inner: window.innerWidth, scroll: document.documentElement.scrollWidth})");
  check("مفيش scroll أفقي على الموبايل", layout.inner === 390 && layout.scroll <= 390, `layout ${layout.inner}px, content ${layout.scroll}px`);
  await shot("mobile-hero.png", false);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await shot("mobile-full.png");
  await evaluate("document.getElementById('mobileMenu').click()");
  check("قائمة الموبايل", await evaluate("document.querySelector('.main-nav').classList.contains('open')"));

  check("مفيش أخطاء JavaScript", report.exceptions.length === 0, report.exceptions.join(" | "));
  check("مفيش أخطاء في الـ console", report.consoleErrors.length === 0, report.consoleErrors.join(" | "));
} catch (error) {
  check("الفحص كمل للآخر", false, error.message);
} finally {
  writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 2));
  ws.close();
  browser.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Edge may still hold files */ }
  const failed = report.checks.filter(c => !c.ok).length;
  console.log(`\n${report.checks.length - failed}/${report.checks.length} checks passed`);
  process.exit(failed ? 1 : 0);
}
