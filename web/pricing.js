// ================================================
// التسعير الذكي جوه المتصفح
// نفس نموذج Python (HistGradientBoostingRegressor) بعد تصديره لـ JSON بسكريبت ml/export_pricing_model.py
// بيتوقع نسبة المباع لكل خصم من 10% لـ 80%، وبيختار:
//   - revenue: الخصم اللي يجيب أعلى دخل متوقع
//   - rescue : أقل خصم يوصل لنسبة بيع 90% (أو أعلى نسبة ممكنة لو مفيش)
// مفيش أي بيانات بتخرج من المتصفح.
// ================================================
(function () {
  "use strict";

  const MODEL_URL = "models/pricing-model.json";
  const TRAINED_HOURS = [2, 12];
  const RESCUE_TARGET = 0.9;

  const CATEGORY_ALIASES = {
    bakery: "Bakery", bread: "Bakery", "مخبوزات": "Bakery", "مخبز": "Bakery",
    vegetables: "Vegetables", veggies: "Vegetables", "خضروات": "Vegetables", "خضار": "Vegetables",
    fruits: "Fruits", fruit: "Fruits", "فاكهة": "Fruits", "فواكه": "Fruits",
    dairy: "Dairy", "dairy products": "Dairy", "ألبان": "Dairy", "البان": "Dairy"
  };

  const SELLER_TYPE_ALIASES = {
    "مخبز": "Bakery", bakery: "Bakery",
    "مطعم": "Restaurant", restaurant: "Restaurant",
    "كافيه": "Cafe", cafe: "Cafe",
    "سوبرماركت": "Supermarket", supermarket: "Supermarket",
    "محل بقالة": "Grocery Store", "بقالة": "Grocery Store", "grocery store": "Grocery Store",
    "محل ألبان": "Dairy Shop", "dairy shop": "Dairy Shop"
  };

  let modelPromise = null;

  function load() {
    if (!modelPromise) {
      modelPromise = fetch(MODEL_URL, { cache: "force-cache" })
        .then(response => {
          if (!response.ok) throw new Error(`Model HTTP ${response.status}`);
          return response.json();
        })
        .then(prepare)
        .catch(error => {
          modelPromise = null; // نسمح بمحاولة تانية
          throw error;
        });
    }
    return modelPromise;
  }

  function prepare(m) {
    // known categories: Set لكل feature تصنيفي
    m.known = {};
    Object.entries(m.known_categories).forEach(([idx, values]) => {
      m.known[idx] = new Set(values);
    });
    m.catIndex = new Set(m.categorical_idx);
    return m;
  }

  function inBitset(bitset, value) {
    const v = value & 255;
    return ((bitset[v >>> 5] >>> (v & 31)) & 1) === 1;
  }

  // نفس منطق sklearn: _predict_one_from_raw_data
  function predictTree(m, tree, x) {
    let i = 0;
    for (;;) {
      const f = tree.f[i];
      if (f < 0) return tree.v[i];

      const value = x[f];
      let goLeft;

      if (value === null || Number.isNaN(value)) {
        goLeft = tree.m[i] === 1;
      } else if (m.catIndex.has(f)) {
        if (value < 0) {
          goLeft = tree.m[i] === 1;
        } else if (inBitset(tree.b[tree.t[i]], value)) {
          goLeft = true;
        } else if (m.known[f].has(value)) {
          goLeft = false;
        } else {
          goLeft = tree.m[i] === 1; // تصنيف مش معروف = قيمة ناقصة
        }
      } else {
        goLeft = value <= tree.t[i];
      }

      i = goLeft ? tree.l[i] : tree.r[i];
    }
  }

  function encode(m, offer, discount) {
    return m.features.map(name => {
      if (name === "discount") return discount;
      const raw = offer[name];
      if (m.maps[name]) {
        const code = m.maps[name][String(raw)];
        return code === undefined ? -1 : code;
      }
      return Number(raw);
    });
  }

  function predictSellThrough(m, offer, discount) {
    const x = encode(m, offer, discount);
    let raw = m.baseline;
    for (const tree of m.trees) raw += predictTree(m, tree, x);
    return Math.min(1, Math.max(0, raw));
  }

  // نفس تقريب numpy (round half to even) عشان الأرقام تطابق Python بالظبط: 21.05 → 21.0
  function round(value, digits) {
    const p = 10 ** digits;
    const x = value * p;
    const r = Math.abs(x % 1) === 0.5 ? 2 * Math.round(x / 2) : Math.round(x);
    return r / p;
  }

  // نفس PricingModel.recommend في ml/pricing.py
  function recommend(m, offer, mode) {
    const grid = m.discounts.map(d => {
      const st = predictSellThrough(m, offer, d);
      return { d, st, rev: offer.quantity * st * offer.original_price * (1 - d) };
    });

    let best;
    if (mode === "revenue") {
      best = grid.reduce((a, b) => (b.rev > a.rev ? b : a), grid[0]);
    } else {
      best = grid.find(g => g.st >= RESCUE_TARGET) ||
        grid.reduce((a, b) => (b.st > a.st ? b : a), grid[0]);
    }

    return {
      discount_percent: Math.round(best.d * 100),
      price: round(offer.original_price * (1 - best.d), 1),
      expected_sell_through: round(best.st, 3),
      expected_revenue: round(best.rev, 1),
      curve: grid
    };
  }

  // ---------- مدخلات الوقت (توقيت القاهرة زي الـ API) ----------
  const WEEKDAYS = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

  function cairoWeekday(date) {
    try {
      const name = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Cairo", weekday: "short" }).format(date);
      return WEEKDAYS[name] ?? (date.getDay() + 6) % 7;
    } catch {
      return (date.getDay() + 6) % 7;
    }
  }

  function isRamadan(date) {
    try {
      const month = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { timeZone: "Africa/Cairo", month: "numeric" }).format(date);
      return parseInt(month, 10) === 9 ? 1 : 0;
    } catch {
      return 0;
    }
  }

  function normalizeCategory(name) {
    const key = String(name || "").trim().toLowerCase();
    return CATEGORY_ALIASES[key] || CATEGORY_ALIASES[String(name || "").trim()] || null;
  }

  function normalizeSellerType(name) {
    const raw = String(name || "").trim();
    return SELLER_TYPE_ALIASES[raw] || SELLER_TYPE_ALIASES[raw.toLowerCase()] || null;
  }

  /**
   * اقتراح الخصم لعرض.
   * input: { sellerId, sellerType, category, originalPrice, quantity, expiry (Date) | hoursLeft, rain, tempC, now }
   * بيرجّع نفس شكل رد الـ API: { hours_left, max_revenue, max_rescue, notes }
   */
  async function suggest(input) {
    const m = await load();
    const now = input.now || new Date();

    const hoursLeft = input.hoursLeft != null
      ? Number(input.hoursLeft)
      : Math.max(0, (input.expiry.getTime() - now.getTime()) / 3600000);

    const category = normalizeCategory(input.category);
    const sellerType = normalizeSellerType(input.sellerType);
    const sellerKnown = input.sellerId != null && m.maps.seller_id[String(input.sellerId)] !== undefined;
    const dow = cairoWeekday(now);

    const notes = [];
    if (!category) notes.push("الصنف ده مش من الأصناف اللي النموذج اتدرّب عليها، فالاقتراح أقل دقة.");
    if (input.sellerId != null && !sellerKnown) notes.push("لسه مفيش سجل بيع لمحلك في النموذج، فالاقتراح مبني على السلوك العام للمحلات.");
    if (input.sellerType && !sellerType) notes.push("نوع النشاط مش من الأنواع اللي النموذج يعرفها.");
    if (hoursLeft < TRAINED_HOURS[0] || hoursLeft > TRAINED_HOURS[1]) {
      notes.push(`الوقت المتبقي (${round(hoursLeft, 1)} ساعة) برّه المدى اللي النموذج اتعلّم منه (من 2 لـ 12 ساعة).`);
    }

    const offer = {
      seller_id: input.sellerId != null ? input.sellerId : "__unknown__",
      seller_type: sellerType || "",
      category: category || "",
      original_price: Number(input.originalPrice),
      quantity: Math.round(Number(input.quantity)),
      hours_left: round(hoursLeft, 2),
      dow,
      is_weekend: dow === 4 || dow === 5 ? 1 : 0,
      is_ramadan: isRamadan(now),
      rain: input.rain ? 1 : 0,
      temp_c: input.tempC != null ? Number(input.tempC) : 24
    };

    return {
      model_version: m.version,
      hours_left: offer.hours_left,
      max_revenue: recommend(m, offer, "revenue"),
      max_rescue: recommend(m, offer, "rescue"),
      notes
    };
  }

  if (typeof window !== "undefined") {
    window.FRPricing = { load, suggest };
  }

  // للاختبار من Node (web/tests/pricing-parity.test.cjs)
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { prepare, predictSellThrough, recommend, cairoWeekday, isRamadan };
  }
})();
