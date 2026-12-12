// فحص صفحة العروض + القوائم المنسدلة + الصور في متصفح حقيقي:
//   node tests/offers-check.mjs http://127.0.0.1:8766/ docs/screenshots/v3
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { startBrowser, reporter, sleep } from "./lib/cdp.mjs";

const BASE = (process.argv[2] || "http://127.0.0.1:8766/").replace(/\/?$/, "/");
const OUT = resolve(process.argv[3] || "docs/screenshots/v3");
mkdirSync(OUT, { recursive: true });

const { check, summary } = reporter();
const b = await startBrowser();
const errors = [];
b.on(msg => {
  if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") errors.push("console: " + msg.params.args.map(a => a.value ?? a.description ?? "").join(" "));
});
const cards = "document.querySelectorAll('#productGrid .product-card:not(.skeleton)').length";

try {
  await b.send("Page.enable"); await b.send("Runtime.enable");
  await b.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  // ---------- الرئيسية: معاينة 8 عروض + زرار لصفحة العروض ----------
  await b.send("Page.navigate", { url: BASE });
  await b.waitFor("document.readyState === 'complete' && !document.getElementById('intro')", 20000);
  await b.waitFor(`${cards} > 0`, 20000);
  const home = await b.evaluate(`({cards: ${cards}, total: document.querySelector('#seeAllOffers [data-num]').textContent, href: document.getElementById('seeAllOffers').getAttribute('href')})`);
  check("الرئيسية بتعرض 8 عروض بس", home.cards === 8, `${home.cards} كارت`);
  check("زرار \"اعرض كل العروض\" بالعدد", Number(home.total) > 8 && home.href === "offers.html", `${home.total} عرض → ${home.href}`);

  const imgs = await b.evaluate("(async () => { const list = [...document.querySelectorAll('#productGrid img')]; await Promise.all(list.map(i => i.decode().catch(() => {}))); return {all: list.length, ok: list.filter(i => i.naturalWidth > 0).length, icons: document.querySelectorAll('#productGrid .product-art .ic').length}; })()");
  check("كروت العروض بصور حقيقية (مش أيقونات)", imgs.all === 8 && imgs.ok === 8 && imgs.icons === 0, `${imgs.ok}/${imgs.all} صورة`);
  const names = await b.evaluate("[...document.querySelectorAll('#productGrid h3')].map(h => h.textContent)");
  check("أسماء العروض بالعربي", names.every(n => /[؀-ۿ]/.test(n)), names.slice(0, 3).join(" · "));

  await b.evaluate("document.querySelector('#categoryFilters [data-category=\"فواكه\"]').click()");
  await sleep(200);
  const fruit = await b.evaluate("({href: document.getElementById('seeAllOffers').getAttribute('href'), cats: [...document.querySelectorAll('#productGrid .product-category')].map(c => c.textContent)})");
  check("فلتر الصنف في الرئيسية + الزرار بياخد الصنف", fruit.cats.every(c => c === "فواكه") && fruit.href.includes("cat="), fruit.href);

  // القائمة المنسدلة المصمّمة (تجربة التسعير)
  await b.evaluate("document.getElementById('pricingDemo').scrollIntoView({block: 'center'})");
  await sleep(1200);
  const fs = await b.evaluate("({wrapped: !!document.querySelector('#pdCategory').closest('.fs'), nativeHidden: getComputedStyle(document.getElementById('pdCategory')).opacity === '0'})");
  check("القايمة المنسدلة متصمّمة (مش قايمة الويندوز)", fs.wrapped && fs.nativeHidden);
  await b.evaluate("document.querySelector('#pdCategory').closest('.fs').querySelector('.fs-trigger').click()");
  await sleep(300);
  const open = await b.evaluate("(() => { const l = [...document.querySelectorAll('.fs-list')].find(x => !x.hidden); return l ? {items: l.querySelectorAll('li').length, text: l.textContent.replace(/\\s+/g, ' ').trim()} : null; })()");
  check("القايمة بتفتح بالخيارات", open && open.items === 4, open?.text);
  await b.shot(join(OUT, "dropdown-open.png"), false);
  await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowDown", code: "ArrowDown", windowsVirtualKeyCode: 40 });
  await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await sleep(700);
  const picked = await b.evaluate("({value: pdCategory.value, label: pdCategory.closest('.fs').querySelector('.fs-value').textContent, open: [...document.querySelectorAll('.fs-list')].some(x => !x.hidden)})");
  check("الاختيار بالكيبورد بيغيّر القيمة ويقفل", picked.value === "Vegetables" && picked.label === "خضروات" && !picked.open, `${picked.value} / ${picked.label}`);
  const demo = await b.evaluate("pdRevDiscount.textContent");
  check("التسعير اتحدّث بعد تغيير الصنف", /\d+%/.test(demo), demo);

  await b.evaluate("window.scrollTo(0, 0)"); await sleep(800);
  await b.shot(join(OUT, "home-desktop.png"), false);
  const prodY = await b.evaluate("document.getElementById('products').getBoundingClientRect().top + scrollY - 70");
  await b.evaluate(`window.scrollTo(0, ${prodY})`); await sleep(1500);
  await b.shot(join(OUT, "home-offers-preview.png"), false);
  const howY = await b.evaluate("document.getElementById('how-it-works').getBoundingClientRect().top + scrollY");
  for (let i = 1; i <= 10; i++) { await b.evaluate(`window.scrollTo(0, ${howY + i * 60})`); await sleep(60); }
  await sleep(1200);
  await b.shot(join(OUT, "home-steps.png"), false);

  // ---------- صفحة العروض ----------
  await b.send("Page.navigate", { url: BASE + "offers.html" });
  await b.waitFor("document.readyState === 'complete'", 20000);
  await b.waitFor(`${cards} > 0`, 20000);
  await sleep(1200);
  const page = await b.evaluate(`({cards: ${cards}, more: !document.querySelector('.load-more').classList.contains('hidden'), note: loadMoreNote.textContent, active: document.querySelector('.main-nav a.active')?.textContent})`);
  check("صفحة العروض بتبدأ بـ 12 عرض", page.cards === 12, `${page.cards} كارت · ${page.note}`);
  check("التاب النشط في القايمة \"العروض\"", page.active === "العروض", page.active);
  check("زرار \"عرض المزيد\" ظاهر", page.more);
  await b.shot(join(OUT, "offers-desktop.png"), false);

  await b.evaluate("document.getElementById('loadMore').click()");
  await sleep(500);
  const after = await b.evaluate(`({cards: ${cards}, isNew: document.querySelectorAll('.product-card.is-new').length})`);
  check("\"عرض المزيد\" بيضيف 12 كمان", after.cards === 24 && after.isNew === 12, `${after.cards} كارت (${after.isNew} جديد)`);

  await b.evaluate("(() => { const s = document.getElementById('sortSelect'); s.value = 'price'; s.dispatchEvent(new Event('change', {bubbles: true})); })()");
  await sleep(300);
  const sorted = await b.evaluate(`({cards: ${cards}, prices: [...document.querySelectorAll('.current-price')].map(e => parseFloat(e.textContent)), label: document.getElementById('sortSelect').closest('.fs').querySelector('.fs-value').textContent})`);
  check("الترتيب بيرجّع لأول دفعة وبيرتّب صح", sorted.cards === 12 && sorted.prices.every((p, i, a) => i === 0 || a[i - 1] <= p), `${sorted.label}: ${sorted.prices.slice(0, 5).join(" ≤ ")}`);

  await b.evaluate("(() => { const i = document.getElementById('searchInput'); i.value = 'جبنة'; i.dispatchEvent(new Event('input', {bubbles: true})); })()");
  await sleep(300);
  const search = await b.evaluate(`({cards: ${cards}, names: [...document.querySelectorAll('#productGrid h3')].map(h => h.textContent)})`);
  check("البحث بالعربي", search.cards > 0 && search.names.every(n => n.includes("جبنة")), `${search.cards} نتيجة`);

  await b.send("Page.navigate", { url: BASE + "offers.html?cat=" + encodeURIComponent("ألبان") });
  await b.waitFor(`${cards} > 0`, 20000);
  await sleep(500);
  const deep = await b.evaluate("({active: document.querySelector('#categoryFilters .filter-chip.active')?.dataset.category, cats: [...new Set([...document.querySelectorAll('.product-category')].map(c => c.textContent))]})");
  check("رابط الصنف من الرئيسية بيفتح على الصنف", deep.active === "ألبان" && deep.cats.join() === "ألبان", deep.cats.join());

  // موبايل
  await b.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await b.send("Page.navigate", { url: BASE + "offers.html" });
  await b.waitFor(`${cards} > 0`, 20000);
  await sleep(1500);
  const layout = await b.evaluate("({inner: innerWidth, scroll: document.documentElement.scrollWidth})");
  check("صفحة العروض على الموبايل من غير scroll أفقي", layout.inner === 390 && layout.scroll <= 390, `${layout.scroll}px`);
  await b.shot(join(OUT, "offers-mobile.png"), false);

  check("مفيش أخطاء JavaScript", errors.length === 0, errors.join(" | "));
} catch (error) {
  check("الفحص كمل للآخر", false, error.message);
} finally {
  await b.close();
  process.exit(summary() ? 1 : 0);
}
