"""
التسعير الذكي: بيقترح نسبة الخصم اللي تخلّي العرض يتباع قبل ما ينتهي بأعلى دخل ممكن.

الخطوات:
  1) محاكاة سجل عروض: كل فائض بيتحوّل لعرض بخصم اختاره التاجر (بتفاوت زي الواقع) وبنحسب اتباع منه كام.
  2) تدريب نموذج بيتوقع نسبة المباع (sell-through) من: الصنف، السعر، الكمية، الخصم، الوقت المتبقي، اليوم...
  3) الاقتراح: بنجرّب كل الخصومات الممكنة (من 10% لـ 80%) وبنختار اللي نتوقع إنه يدّي أعلى دخل.
  4) التقييم: بنقارن قراره بقرارات التجار الفعلية وبقواعد ثابتة (30% و50%) وبالحل المثالي.

تنبيه أمانة: بيئة الاتباع هنا محاكاة (مفيش عروض كفاية لسه). الكود نفسه هيتدرّب على بيانات العروض
الفعلية من جداول products و order_items لما تتجمع، والتقييم الحقيقي هيكون بتجربة A/B.
"""
import json
import warnings

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, r2_score

warnings.filterwarnings("ignore")
SEED = 2026
DISCOUNTS = np.round(np.arange(0.10, 0.801, 0.05), 2)

BASE_PRICE = {"Bakery": 25, "Vegetables": 20, "Fruits": 30, "Dairy": 35}       # جنيه للوحدة
LAMBDA = {"Bakery": 4.0, "Vegetables": 2.5, "Fruits": 3.0, "Dairy": 3.0}       # زبائن/ساعة عند الخصم الأساسي
ELASTIC = {"Bakery": 1.3, "Vegetables": 1.5, "Fruits": 1.4, "Dairy": 1.2}      # حساسية الزبون للخصم
POP = {1: 0.8, 2: 0.9, 13: 1.1, 14: 1.0, 15: 1.5, 16: 0.9, 17: 1.0, 18: 1.2, 19: 1.1, 20: 1.4, 21: 0.8}  # شعبية التاجر


def mu_true(cat, price, d, T, pop, dow_f, ramadan, rain, noise=1.0):
    """متوسط الوحدات اللي ممكن تتباع لو المخزون مفتوح (الحقيقة اللي بنخفيها عن النموذج)."""
    h = 0.25 + 2.2 * np.power(d, ELASTIC[cat]) * np.power(price / 30.0, 0.3)   # أثر الخصم
    lam = LAMBDA[cat] * pop * dow_f * (1.2 if ramadan else 1.0) * (0.85 if rain else 1.0) * noise
    return lam * np.power(T, 0.75) * h


def simulate_offers() -> pd.DataFrame:
    rng = np.random.default_rng(SEED + 1)
    hist = pd.read_csv("data/surplus_history.csv", parse_dates=["date"])
    hist = hist[hist.surplus >= 3].reset_index(drop=True)          # بنعمل عرض لما الفائض 3 وحدات فأكتر
    n = len(hist)
    cat = hist["category"].values
    price = np.array([BASE_PRICE[c] for c in cat]) * hist["seller_id"].map(
        {s: rng.uniform(0.85, 1.25) for s in hist.seller_id.unique()}).values * rng.uniform(0.9, 1.1, n)
    price = np.round(price, 1)
    qty = hist["surplus"].values
    T = rng.choice([2, 3, 4, 6, 8, 10, 12], size=n, p=[.10, .12, .16, .22, .20, .12, .08]).astype(float)
    # خصم التاجر: عادة شخصية لكل تاجر + عشوائية
    habit = hist["seller_id"].map({s: rng.uniform(0.25, 0.55) for s in hist.seller_id.unique()}).values
    d = np.clip(np.round((habit + rng.normal(0, 0.12, n)) / 0.05) * 0.05, 0.10, 0.80)
    dow_f = np.where(hist["dow"].isin([3, 4, 5]), 1.25, 1.0)
    pop = hist["seller_id"].map(POP).values
    noise = rng.lognormal(0, 0.2, n)                                # عوامل خفية بتأثر على اليوم
    mu = np.array([mu_true(c, p, dd, t, pp, df_, r, ra, nz) for c, p, dd, t, pp, df_, r, ra, nz in
                   zip(cat, price, d, T, pop, dow_f, hist.is_ramadan, hist.rain, noise)])
    sold = np.minimum(qty, rng.poisson(mu))
    out = pd.DataFrame({
        "date": hist["date"], "seller_id": hist["seller_id"], "seller_type": hist["seller_type"],
        "category": cat, "original_price": price, "quantity": qty, "discount": d, "hours_left": T,
        "dow": hist["dow"], "is_weekend": hist["is_weekend"], "is_ramadan": hist["is_ramadan"],
        "rain": hist["rain"], "temp_c": hist["temp_c"], "sold": sold,
    })
    out["sell_through"] = (out["sold"] / out["quantity"]).round(4)
    out["revenue"] = (out["sold"] * out["original_price"] * (1 - out["discount"])).round(2)
    out["_pop"], out["_dow_f"], out["_noise"] = pop, dow_f, noise            # للتقييم فقط (مش بتدخل النموذج)
    return out


FEATS = ["seller_id", "seller_type", "category", "original_price", "quantity", "discount", "hours_left",
         "dow", "is_weekend", "is_ramadan", "rain", "temp_c"]
CATS = ["seller_id", "seller_type", "category"]


class PricingModel:
    def __init__(self):
        self.maps = {}
        self.model = None

    def _x(self, X):
        X = X[FEATS].copy()
        for c in CATS:
            X[c] = X[c].map(self.maps[c]).fillna(-1).astype(int)
        return X

    def fit(self, X, y):
        for c in CATS:
            self.maps[c] = {v: i for i, v in enumerate(sorted(X[c].unique()))}
        self.model = HistGradientBoostingRegressor(
            categorical_features=[f in CATS for f in FEATS], learning_rate=0.05, max_depth=5,
            max_iter=400, l2_regularization=1.0, random_state=42)
        self.model.fit(self._x(X), y)
        return self

    def predict(self, X):
        return np.clip(self.model.predict(self._x(X)), 0, 1)

    def recommend(self, offer: dict, mode="revenue", target=0.9):
        """offer: dict فيه (seller_id, seller_type, category, original_price, quantity, hours_left, dow, ...)"""
        grid = pd.DataFrame([{**offer, "discount": d} for d in DISCOUNTS])
        st = self.predict(grid)
        rev = offer["quantity"] * st * offer["original_price"] * (1 - DISCOUNTS)
        if mode == "revenue":
            i = int(np.argmax(rev))
        else:                                                        # أقل خصم يوصل لنسبة إنقاذ مستهدفة
            ok = np.where(st >= target)[0]
            i = int(ok[0]) if len(ok) else int(np.argmax(st))
        return {"discount": float(DISCOUNTS[i]), "price": round(offer["original_price"] * (1 - DISCOUNTS[i]), 1),
                "expected_sell_through": round(float(st[i]), 3), "expected_revenue": round(float(rev[i]), 1)}


def policy_eval(test: pd.DataFrame, discount_fn, draws=300, seed=5):
    """بنحسب الدخل ونسبة المباع المتوقعين لقرار خصم معين، باستخدام بيئة المحاكاة الحقيقية."""
    rng = np.random.default_rng(seed)
    d = discount_fn(test)
    cat, price, T, qty = test["category"].values, test["original_price"].values, test["hours_left"].values, test["quantity"].values
    noise = rng.lognormal(0, 0.2, size=(draws, len(test)))
    mu = np.array([mu_true(c, p, dd, t, pp, df_, r, ra, noise[:, i]) for i, (c, p, dd, t, pp, df_, r, ra) in
                   enumerate(zip(cat, price, d, T, test["_pop"], test["_dow_f"], test["is_ramadan"], test["rain"]))]).T
    sold = np.minimum(qty, rng.poisson(mu))
    return {"revenue_per_offer": float((sold * price * (1 - d)).mean()), "units_rescued_%": float(sold.mean(axis=0).sum() / qty.sum() * 100)}


def main():
    offers = simulate_offers()
    offers.drop(columns=["_pop", "_dow_f", "_noise"]).to_csv("data/offers_history.csv", index=False)
    last = offers["date"].max(); t0 = last - pd.Timedelta(days=89)
    train, test = offers[offers.date < t0], offers[offers.date >= t0].reset_index(drop=True)

    pm = PricingModel().fit(train, train["sell_through"])
    pred = pm.predict(test)
    # خطوط أساس للتوقع
    by_bucket = train.assign(b=(train.discount * 20).round()).groupby("b").sell_through.mean()
    base_bucket = test.assign(b=(test.discount * 20).round()).b.map(by_bucket).fillna(train.sell_through.mean())
    acc = {
        "model": {"MAE": round(mean_absolute_error(test.sell_through, pred), 4), "R2": round(r2_score(test.sell_through, pred), 4)},
        "baseline_mean_by_discount": {"MAE": round(mean_absolute_error(test.sell_through, base_bucket), 4),
                                      "R2": round(r2_score(test.sell_through, base_bucket), 4)},
        "baseline_global_mean": {"MAE": round(mean_absolute_error(test.sell_through, np.full(len(test), train.sell_through.mean())), 4), "R2": 0.0},
    }

    # تقييم القرارات
    def rec_fn(mode):
        def f(df):
            out = []
            for _, r in df.iterrows():
                out.append(pm.recommend(r[FEATS].to_dict(), mode)["discount"])
            return np.array(out)
        return f

    def oracle(df):
        best = []
        for _, r in df.iterrows():
            revs = []
            for d in DISCOUNTS:
                mu = mu_true(r.category, r.original_price, d, r.hours_left, r._pop, r._dow_f, r.is_ramadan, r.rain)
                revs.append(np.mean(np.minimum(r.quantity, np.random.default_rng(1).poisson(mu * np.random.default_rng(2).lognormal(0, .2, 300)))) * r.original_price * (1 - d))
            best.append(DISCOUNTS[int(np.argmax(revs))])
        return np.array(best)

    sample = test.sample(min(1200, len(test)), random_state=1).reset_index(drop=True)
    policies = {
        "خصم التاجر الفعلي (في السجل)": lambda df: df["discount"].values,
        "خصم ثابت 30%": lambda df: np.full(len(df), 0.30),
        "خصم ثابت 50%": lambda df: np.full(len(df), 0.50),
        "اقتراح النموذج: أعلى دخل": rec_fn("revenue"),
        "اقتراح النموذج: أقصى إنقاذ للأكل (90%)": rec_fn("rescue"),
        "الحل المثالي (حد أقصى نظري)": oracle,
    }
    pol = {name: {k: round(v, 2) for k, v in policy_eval(sample, fn).items()} for name, fn in policies.items()}

    joblib.dump(pm, "models/pricing_model.joblib")
    res = {"test_window": f"{t0.date()} → {last.date()}", "offers_train": int(len(train)), "offers_test": int(len(test)),
           "sell_through_accuracy": acc, "policies_on_1200_test_offers": pol}
    json.dump(res, open("results/pricing_metrics.json", "w"), ensure_ascii=False, indent=2)
    return res, pm, test


if __name__ == "__main__":
    import pricing  # نستورد الملف نفسه عشان النموذج يتحفظ باسم الوحدة الصحيح (مش __main__) ويتحمّل بعدين
    res, pm, test = pricing.main()
    print("آخر دقة لتوقع نسبة المباع:"); print(json.dumps(res["sell_through_accuracy"], ensure_ascii=False, indent=1))
    print("\nمقارنة القرارات (على 1200 عرض اختبار):")
    print(pd.DataFrame(res["policies_on_1200_test_offers"]).T.to_string())
