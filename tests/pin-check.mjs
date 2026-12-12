// بيعيد حالة "الزيارة التانية": من غير افتتاحية، والعروض بتوصل متأخرة من Supabase،
// وبيتأكد إن قسم "إزاي بنشتغل" المثبّت ما بيركبش فوق العروض.
//   node tests/pin-check.mjs http://127.0.0.1:8766/ docs/screenshots/v3
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { startBrowser, reporter, sleep } from "./lib/cdp.mjs";

const URL_ = process.argv[2] || "http://127.0.0.1:8766/";
const OUT = resolve(process.argv[3] || "docs/screenshots/v3");
mkdirSync(OUT, { recursive: true });
const { check, summary } = reporter();
const b = await startBrowser();
const errors = [];
b.on(m => { if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });

// نأخّر طلب العروض 3 ثواني (زي نت بطيء)
b.on(async m => {
  if (m.method !== "Fetch.requestPaused") return;
  const { requestId, request } = m.params;
  if (/\/rest\/v1\/products/.test(request.url) && request.method === "GET") await sleep(3000);
  b.send("Fetch.continueRequest", { requestId }).catch(() => {});
});

try {
  await b.send("Page.enable"); await b.send("Runtime.enable");
  await b.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await b.send("Page.navigate", { url: URL_ });
  await b.waitFor("document.readyState === 'complete'");
  await b.evaluate("sessionStorage.setItem('fr_intro', '1')");   // زيارة تانية: من غير افتتاحية
  await b.send("Fetch.enable", { patterns: [{ urlPattern: "*supabase.co/rest/v1/products*", requestStage: "Request" }] });
  await b.send("Page.reload");
  await b.waitFor("document.readyState === 'complete'");
  check("مفيش افتتاحية (زيارة تانية)", await b.evaluate("!document.documentElement.classList.contains('intro-pending')"));
  await b.waitFor("document.querySelectorAll('#productGrid .product-card:not(.skeleton)').length > 0", 20000);
  await sleep(1500);

  // نسكرول بالتدريج لحد آخر العروض، وفي كل خطوة نتأكد إن القسم المثبّت مش راكب عليها
  const productsBottom = await b.evaluate("document.getElementById('products').getBoundingClientRect().bottom + scrollY");
  let worst = 0, overlapAt = null;
  for (let y = 0; y <= productsBottom - 200; y += 250) {
    await b.evaluate(`scrollTo(0, ${y})`);
    await sleep(120);
    const o = await b.evaluate(`(() => {
      const pin = document.getElementById('howPin').getBoundingClientRect();
      const grid = document.getElementById('products').getBoundingClientRect();
      return Math.max(0, Math.min(grid.bottom, innerHeight) - Math.max(pin.top, 0));
    })()`);
    if (o > worst) { worst = o; overlapAt = y; }
  }
  check("القسم المثبّت ما بيركبش على العروض", worst <= 2, worst ? `تداخل ${Math.round(worst)}px عند scroll ${overlapAt}` : "");
  if (overlapAt !== null) { await b.evaluate(`scrollTo(0, ${overlapAt})`); await sleep(300); await b.shot(join(OUT, "pin-overlap.png"), false); }

  // القسم بيتثبّت فعلًا لما نوصله، وخلفيته مش شفافة
  const howTop = await b.evaluate("document.getElementById('how-it-works').getBoundingClientRect().top + scrollY");
  await b.evaluate(`scrollTo(0, ${howTop + 600})`);
  await sleep(600);
  const pinned = await b.evaluate("({pos: getComputedStyle(document.getElementById('howPin')).position, bg: getComputedStyle(document.getElementById('howPin')).backgroundColor, top: Math.round(document.getElementById('howPin').getBoundingClientRect().top)})");
  check("القسم بيتثبّت في أعلى الشاشة", ["fixed", "sticky"].includes(pinned.pos) && Math.abs(pinned.top) <= 2, JSON.stringify(pinned));
  check("خلفية القسم المثبّت مش شفافة", pinned.bg !== "rgba(0, 0, 0, 0)", pinned.bg);
  await b.shot(join(OUT, "pin-ok.png"), false);
  check("مفيش أخطاء JavaScript", errors.length === 0, errors.join(" | "));
} catch (e) {
  check("الفحص كمل للآخر", false, e.message);
} finally {
  await b.close();
  process.exit(summary() ? 1 : 0);
}
