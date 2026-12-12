// بيتأكد إن نسخة JavaScript من نموذج التسعير بتطلع نفس أرقام scikit-learn بالظبط.
//   node --test web/tests/
// ملف المقارنة بيتولّد من: python ml/export_pricing_model.py --fixture
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const pricing = require("../pricing.js");
const model = pricing.prepare(JSON.parse(fs.readFileSync(path.join(__dirname, "../models/pricing-model.json"), "utf8")));
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "pricing-fixture.json"), "utf8"));

// المدخلات زي ما Python بيستقبلها (seller_id رقم، والباقي كما هو)
const toOffer = row => ({ ...row, seller_id: String(row.seller_id) });

test("sell-through predictions match scikit-learn (400 random offers, incl. unknown sellers/categories)", () => {
  let worst = 0;
  for (const row of fixture.predictions) {
    const js = pricing.predictSellThrough(model, toOffer(row), row.discount);
    worst = Math.max(worst, Math.abs(js - row.expected));
  }
  assert.ok(worst < 1e-6, `max abs difference ${worst}`);
});

test("discount recommendations match PricingModel.recommend (both modes)", () => {
  for (const { offer, revenue, rescue } of fixture.recommendations) {
    const o = toOffer(offer);
    for (const [mode, expected] of [["revenue", revenue], ["rescue", rescue]]) {
      const js = pricing.recommend(model, o, mode);
      assert.strictEqual(js.discount_percent, Math.round(expected.discount * 100), `${mode} discount for ${JSON.stringify(offer)}`);
      assert.ok(Math.abs(js.price - expected.price) < 0.051, `${mode} price`);
      assert.ok(Math.abs(js.expected_sell_through - expected.expected_sell_through) < 0.0011, `${mode} sell-through`);
      assert.ok(Math.abs(js.expected_revenue - expected.expected_revenue) < 0.11, `${mode} revenue`);
    }
  }
});

test("Cairo calendar helpers", () => {
  // 2026-11-28 is a Saturday → dow 5 (Monday = 0, like Python's weekday())
  assert.strictEqual(pricing.cairoWeekday(new Date("2026-11-28T10:00:00Z")), 5);
  // 2026-02-20 falls in Ramadan 1447; 2026-11-28 does not
  assert.strictEqual(pricing.isRamadan(new Date("2026-02-20T10:00:00Z")), 1);
  assert.strictEqual(pricing.isRamadan(new Date("2026-11-28T10:00:00Z")), 0);
});
