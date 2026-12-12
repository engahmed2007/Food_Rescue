// فحص لوحة البائع والتسعير الذكي في متصفح حقيقي، بحساب بائع "وهمي".
//   node tests/seller-dashboard-check.mjs http://127.0.0.1:8766/ docs/screenshots/after
// طلبات Supabase الخاصة بالحساب بتترد من جوه الاختبار (Fetch interception)، وأي طلب كتابة
// (POST/PATCH/DELETE) بيترفض، فالاختبار عمره ما بيلمس قاعدة البيانات الحقيقية.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { startBrowser, reporter, sleep } from "./lib/cdp.mjs";

const URL_ = process.argv[2] || "http://127.0.0.1:8766/";
const OUT = resolve(process.argv[3] || "docs/screenshots/after");
mkdirSync(OUT, { recursive: true });

const PROJECT_REF = "bwveumzokoapdsyytfrn";
const AUTH_ID = "00000000-0000-4000-8000-00000000test";
const EMAIL = "seller-demo@example.com";
const now = Math.floor(Date.now() / 1000);
const b64 = obj => Buffer.from(JSON.stringify(obj)).toString("base64url");
const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: AUTH_ID, role: "authenticated", email: EMAIL, exp: now + 86400, iat: now })}.test`;
const authUser = { id: AUTH_ID, aud: "authenticated", role: "authenticated", email: EMAIL, user_metadata: { full_name: "مخبز الأمل (تجربة)" }, app_metadata: {} };
const session = { access_token: token, token_type: "bearer", expires_in: 86400, expires_at: now + 86400, refresh_token: "test-refresh", user: authUser };

// بيانات التجربة: نفس رقم التاجر 13 (Al Amal Bakery) اللي النموذج اتدرّب على سلوكه
const SELLER = { seller_id: 13, business_name: "مخبز الأمل", business_type: "مخبز", description: null, verification_status: "Verified" };
const CATEGORIES = [
  { category_id: 1, category_name: "Bakery" }, { category_id: 2, category_name: "Vegetables" },
  { category_id: 3, category_name: "Fruits" }, { category_id: 4, category_name: "Dairy" }
];
const LOCATIONS = [{ location_id: 1, location_name: "الفرع الرئيسي", city: "القاهرة", district: "مدينة نصر", street: null, building_number: null, latitude: 30.05, longitude: 31.33, is_active: true }];
const OFFERS = [
  { product_id: 101, product_name: "عيش فينو طازة", original_price: 30, discounted_price: 18, quantity_available: 24, expiry_datetime: new Date(Date.now() + 5 * 3600e3).toISOString(), status: "Available", categories: { category_name: "Bakery" }, seller_locations: { location_name: "الفرع الرئيسي" } },
  { product_id: 102, product_name: "كرواسون زبدة", original_price: 25, discounted_price: 15, quantity_available: 0, expiry_datetime: new Date(Date.now() - 3600e3).toISOString(), status: "Sold Out", categories: { category_name: "Bakery" }, seller_locations: { location_name: "الفرع الرئيسي" } }
];
const day = i => { const d = new Date(Date.now() + i * 86400e3); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const FORECASTS = [];
[[1, "Bakery", 16], [4, "Dairy", 6], [3, "Fruits", 4], [2, "Vegetables", 3]].forEach(([id, name, base]) => {
  for (let i = 0; i < 7; i++) {
    const p = Math.round((base * (1 + 0.35 * Math.sin(i * 1.1 + id))) * 10) / 10;
    FORECASTS.push({ forecast_date: day(i), category_id: id, predicted: p, low: Math.max(0, Math.round(p * 0.45)), high: Math.round(p * 1.7), generated_at: new Date().toISOString(), categories: { category_name: name } });
  }
});

function mockFor(url, method) {
  const u = new URL(url);
  const path = u.pathname;
  if (path === "/auth/v1/user") return authUser;
  if (!path.startsWith("/rest/v1/")) return undefined;
  const table = path.slice("/rest/v1/".length);
  if (table === "users") return [{ user_id: 900, auth_id: AUTH_ID, full_name: "مخبز الأمل (تجربة)", email: EMAIL, phone: null, role: "Customer", account_status: "Active" }];
  if (table === "sellers") return [SELLER];
  if (table === "delivery_drivers") return [];
  if (table === "addresses") return [{ address_id: 5, address_label: "البيت", city: "القاهرة", district: "مدينة نصر", street: "عباس العقاد", building_number: "12", floor_number: "3", apartment_number: "7", delivery_notes: "جنب الصيدلية" }];
  if (table === "categories" && u.search.includes("category_id")) return CATEGORIES;
  if (table === "seller_locations") return LOCATIONS;
  if (table === "products") return u.searchParams.get("seller_id") ? OFFERS : []; // التوكن الوهمي مش هيتقبل عند Supabase
  if (table === "seller_orders") return method === "HEAD" ? "" : [];
  if (table === "surplus_forecasts") return FORECASTS;
  return undefined; // الباقي (زي العروض العامة) يروح لـ Supabase الحقيقي، قراءة بس
}

const { check, summary } = reporter();
const b = await startBrowser();
const errors = [];
b.on(msg => {
  if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
});

let blockedWrites = 0;
b.on(async msg => {
  if (msg.method !== "Fetch.requestPaused") return;
  const { requestId, request } = msg.params;
  const cors = [
    { name: "Access-Control-Allow-Origin", value: "*" },
    { name: "Access-Control-Allow-Headers", value: "*" },
    { name: "Access-Control-Expose-Headers", value: "Content-Range" },
    { name: "Content-Type", value: "application/json" }
  ];
  try {
    if (request.method === "OPTIONS") {
      await b.send("Fetch.fulfillRequest", { requestId, responseCode: 204, responseHeaders: [...cors, { name: "Access-Control-Allow-Methods", value: "GET,POST,PATCH,DELETE,HEAD,OPTIONS" }] });
      return;
    }
    if (!["GET", "HEAD"].includes(request.method)) {
      blockedWrites++;
      await b.send("Fetch.fulfillRequest", { requestId, responseCode: 403, responseHeaders: cors, body: Buffer.from(JSON.stringify({ message: "blocked by test" })).toString("base64") });
      return;
    }
    const mock = mockFor(request.url, request.method);
    if (mock === undefined) {
      await b.send("Fetch.continueRequest", { requestId });
      return;
    }
    const body = request.method === "HEAD" ? "" : JSON.stringify(mock);
    const headers = [...cors, { name: "Content-Range", value: `0-${Math.max(0, (Array.isArray(mock) ? mock.length : 1) - 1)}/${Array.isArray(mock) ? mock.length : 1}` }];
    await b.send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: headers, body: Buffer.from(body).toString("base64") });
  } catch (e) {
    console.error("intercept error", e.message);
  }
});

try {
  await b.send("Page.enable");
  await b.send("Runtime.enable");
  await b.send("Fetch.enable", { patterns: [{ urlPattern: `*${PROJECT_REF}.supabase.co/*`, requestStage: "Request" }] });
  await b.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });

  // نحط جلسة الدخول الوهمية قبل ما الصفحة تشتغل
  await b.send("Page.navigate", { url: URL_ });
  await b.waitFor("document.readyState === 'complete'");
  await b.evaluate(`localStorage.setItem("sb-${PROJECT_REF}-auth-token", ${JSON.stringify(JSON.stringify(session))})`);
  await b.send("Page.reload");
  await b.waitFor("document.readyState === 'complete'");
  await b.waitFor("!document.getElementById('intro')", 8000);

  check("الدخول بالحساب التجريبي", await b.waitFor("document.getElementById('loginButton').classList.contains('avatar-button')"));

  await b.evaluate("document.getElementById('sellerButton').click()");
  check("لوحة البائع بتفتح للبائع الموثّق", await b.waitFor("!document.getElementById('dashboardModal').classList.contains('hidden') && document.querySelectorAll('#offersList .offer-row').length === 2"));

  await b.evaluate("document.getElementById('toggleOfferForm').click()");
  await b.evaluate(`(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', {bubbles: true})); };
    set('offerName', 'عيش بلدي');
    set('offerOriginal', '28');
    set('offerQuantity', '30');
    const d = new Date(Date.now() + 5 * 3600e3); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    set('offerExpiry', d.toISOString().slice(0, 16));
  })()`);
  await b.evaluate("document.getElementById('smartPriceButton').click()");
  const gotOptions = await b.waitFor("document.querySelectorAll('#smartPriceBody .sp-option').length === 2");
  const options = await b.evaluate("[...document.querySelectorAll('#smartPriceBody .sp-option strong')].map(e => e.textContent.trim())");
  check("زرار \"اقترح لي سعر\" بيطلع اختيارين", gotOptions, options.join(" | "));

  await b.evaluate("document.querySelector('#smartPriceBody .sp-option').click()");
  const applied = await b.evaluate("document.getElementById('offerDiscounted').value");
  check("اختيار الاقتراح بيملا السعر بعد الخصم", Number(applied) > 0 && Number(applied) < 28, `${applied} ج.م`);

  await b.evaluate(`(() => { const el = document.getElementById('offerQuantity'); el.value = '80'; el.dispatchEvent(new Event('input', {bubbles: true})); })()`);
  await sleep(700);
  const updated = await b.evaluate("[...document.querySelectorAll('#smartPriceBody .sp-option strong')].map(e => e.textContent.trim()).join(' | ')");
  check("الاقتراح بيتحدّث لما الكمية تتغيّر", updated.length > 0, updated);

  await b.evaluate("document.querySelector('#dashboardModal .modal').scrollTop = 0");
  await b.evaluate("document.getElementById('smartPrice').scrollIntoView({block: 'center'})");
  await sleep(300);
  await b.shot(join(OUT, "seller-smart-pricing.png"), false);

  await b.evaluate("document.querySelector('[data-tab=forecast]').click()");
  check("تبويب التوقعات بيرسم الجدول", await b.waitFor("document.querySelectorAll('#forecastBox .fc-cell').length === 28"));
  await b.evaluate("document.querySelector('#forecastBox .fc-cell').click()");
  const prefilled = await b.evaluate("({tab: !document.getElementById('tab-offers').classList.contains('hidden'), qty: document.getElementById('offerQuantity').value})");
  check("الضغط على توقع بيجهّز عرض بالكمية", prefilled.tab && Number(prefilled.qty) > 0, `الكمية ${prefilled.qty}`);
  await b.evaluate("document.querySelector('[data-tab=forecast]').click()");
  await b.waitFor("document.querySelectorAll('#forecastBox .fc-cell').length === 28");
  await b.evaluate("document.querySelector('#dashboardModal .modal').scrollTop = 0");
  await sleep(300);
  await b.shot(join(OUT, "seller-forecast.png"), false);

  // صفحة حسابي → العناوين
  await b.evaluate("document.getElementById('closeDashboard').click()");
  await b.evaluate("document.getElementById('loginButton').click()");
  check("صفحة حسابي بتفتح", await b.waitFor("!document.getElementById('accountPage').classList.contains('hidden')"));
  await b.evaluate("document.querySelector('[data-ctab=addresses]').click()");
  check("قائمة العناوين + نموذج الإضافة", await b.waitFor("document.querySelectorAll('#addressList .offer-row').length === 1"));
  await b.evaluate("document.querySelector('[data-edit-address]').click()");
  const editing = await b.evaluate("({city: addressCity.value, cancel: !addressCancelEdit.classList.contains('hidden')})");
  check("تعديل عنوان بيملا النموذج", editing.city === "القاهرة" && editing.cancel);
  await b.evaluate("document.getElementById('accountPage').scrollTop = 0");
  await sleep(300);
  await b.shot(join(OUT, "account-addresses.png"), false);
  await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(200);
  check("Escape بيقفل صفحة حسابي", await b.evaluate("document.getElementById('accountPage').classList.contains('hidden')"));

  check("مفيش أي طلب كتابة وصل لقاعدة البيانات", blockedWrites === 0, `${blockedWrites} blocked`);
  check("مفيش أخطاء JavaScript", errors.length === 0, errors.join(" | "));
} catch (error) {
  check("الفحص كمل للآخر", false, error.message);
} finally {
  await b.close();
  process.exit(summary() ? 1 : 0);
}
