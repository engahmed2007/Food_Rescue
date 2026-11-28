"""
نموذج توقع الفائض: بيتوقع كام وحدة هتفضل من كل صنف عند كل تاجر في كل يوم من الـ 7 أيام الجاية.

الفكرة المهمة (عشان النموذج يتطبق فعلًا مش بس يتجرّب):
  بنستخدم بس معلومات عمرها 7 أيام أو أكتر (lag >= 7) + معلومات معروفة مسبقًا (التقويم والطقس المتوقع)،
  فنقدر نتوقع أي يوم لحد 7 أيام قدّام بنفس النموذج، من غير ما نحتاج نتوقع الأيام اللي في النص.

التقييم بيتم بالترتيب الزمني (بنتوقع المستقبل من الماضي بس) عشان ما نغشّش.
"""
import json
import datetime as dt
import warnings

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.inspection import permutation_importance
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from generate_data import END, calendar_row

warnings.filterwarnings("ignore")
RNG = 42
HORIZON = 7

CAT_COLS = ["seller_type", "category"]
CAL_COLS = ["dow", "month", "day_of_month", "is_weekend", "is_ramadan", "is_pre_eid",
            "is_eid", "is_holiday", "temp_c", "rain"]
LAG_COLS = ["lag_7", "lag_14", "lag_21", "lag_28", "same_dow_mean_4",
            "roll_mean_28", "roll_std_28", "sold_mean_28", "rate_mean_28",
            "sold_lag_7", "sold_same_dow_mean_4", "produced_mean_28", "buffer_est"]
FEATURES = CAT_COLS + CAL_COLS + LAG_COLS


# ---------------------------------------------------------------- الميزات
def add_features(df: pd.DataFrame) -> pd.DataFrame:
    """كل الميزات محسوبة من أيام عمرها 7 أيام فأكتر (shift >= 7)."""
    df = df.sort_values(["seller_id", "category_id", "date"]).copy()
    g = df.groupby(["seller_id", "category_id"], sort=False)
    for k in (7, 14, 21, 28):
        df[f"lag_{k}"] = g["surplus"].shift(k)
    df["same_dow_mean_4"] = df[["lag_7", "lag_14", "lag_21", "lag_28"]].mean(axis=1)
    s7 = g["surplus"].shift(HORIZON)
    df["roll_mean_28"] = s7.groupby([df.seller_id, df.category_id]).transform(lambda x: x.rolling(28).mean())
    df["roll_std_28"] = s7.groupby([df.seller_id, df.category_id]).transform(lambda x: x.rolling(28).std())
    sold7 = g["sold"].shift(HORIZON)
    df["sold_mean_28"] = sold7.groupby([df.seller_id, df.category_id]).transform(lambda x: x.rolling(28).mean())
    rate7 = g["surplus_rate"].shift(HORIZON)
    df["rate_mean_28"] = rate7.groupby([df.seller_id, df.category_id]).transform(lambda x: x.rolling(28).mean())
    # مبيعات نفس اليوم الأسبوع وهامش الأمان اللي التاجر بيزوّده (من الكمية المجهّزة)
    for k in (7, 14, 21, 28):
        df[f"_sold_{k}"] = g["sold"].shift(k)
    df["sold_lag_7"] = df["_sold_7"]
    df["sold_same_dow_mean_4"] = df[["_sold_7", "_sold_14", "_sold_21", "_sold_28"]].mean(axis=1)
    df = df.drop(columns=[f"_sold_{k}" for k in (7, 14, 21, 28)])
    prod7 = g["produced"].shift(HORIZON)
    df["produced_mean_28"] = prod7.groupby([df.seller_id, df.category_id]).transform(lambda x: x.rolling(28).mean())
    df["buffer_est"] = df["produced_mean_28"] / df["sold_mean_28"].clip(lower=1) - 1
    return df


def metrics(y, p):
    y, p = np.asarray(y, float), np.asarray(p, float)
    return {
        "MAE": round(float(mean_absolute_error(y, p)), 3),
        "RMSE": round(float(np.sqrt(mean_squared_error(y, p))), 3),
        "WAPE_%": round(float(np.abs(y - p).sum() / max(y.sum(), 1e-9) * 100), 2),
        "R2": round(float(r2_score(y, p)), 4),
    }


# ---------------------------------------------------------------- النماذج
def make_ridge():
    pre = ColumnTransformer([
        ("cat", OneHotEncoder(handle_unknown="ignore"), CAT_COLS),
        ("num", StandardScaler(), CAL_COLS + LAG_COLS),
    ])
    return make_pipeline(pre, Ridge(alpha=3.0))


# ملحوظة تصميم: جرّبنا دالة الخطأ المطلق، وطلعت بتقلل متوسط الخطأ لكنها بتقدّر الإجمالي أقل من الحقيقي
# (متحيّزة لتحت بحوالي 2.5 وحدة/يوم) فبتبوّظ توقع إجمالي الأسبوع. دالة بواسون (مخصوصة للأعداد) أدق وغير متحيّزة.
class OrdinalHGB:
    """غلاف بسيط: بيحوّل النوع والصنف لأرقام ويشغّل نموذج التعزيز المتدرّج."""
    def __init__(self, **kw):
        self.kw = kw
        self.maps = {}
        self.model = None

    def _x(self, X):
        X = X[FEATURES].copy()
        for c in CAT_COLS:
            X[c] = X[c].map(self.maps[c]).fillna(-1).astype(int)
        return X

    def fit(self, X, y):
        for c in CAT_COLS:
            self.maps[c] = {v: i for i, v in enumerate(sorted(X[c].unique()))}
        mask = [c in CAT_COLS for c in FEATURES]
        self.model = HistGradientBoostingRegressor(categorical_features=mask, random_state=RNG, **self.kw)
        self.model.fit(self._x(X), y)
        return self

    def predict(self, X):
        return self.model.predict(self._x(X))


def make_rf():
    pre = ColumnTransformer([("cat", OneHotEncoder(handle_unknown="ignore"), CAT_COLS)], remainder="passthrough")
    return make_pipeline(pre, RandomForestRegressor(n_estimators=250, min_samples_leaf=4, n_jobs=-1, random_state=RNG))


def fit_all(train, val=None):
    """بيدرّب كل النماذج. لو في بيانات تحقق (val) بيختار أحسن إعدادات للتعزيز المتدرّج."""
    Xtr, ytr = train[FEATURES], train["surplus"]
    models = {"الانحدار الخطي (ريدج)": make_ridge().fit(Xtr, ytr),
              "الغابة العشوائية": make_rf().fit(Xtr, ytr)}
    best = None
    grid = [dict(loss=l, learning_rate=lr, max_depth=d, max_iter=it, l2_regularization=1.0)
            for l in ("squared_error", "poisson") for lr in (0.03, 0.05)
            for d in (4, 6) for it in (300, 500)]
    if val is not None:
        for kw in grid:
            m = OrdinalHGB(**kw).fit(train, ytr)
            mae = mean_absolute_error(val["surplus"], m.predict(val))
            if best is None or mae < best[0]:
                best = (mae, kw)
        kw = best[1]
    else:
        kw = dict(loss="poisson", learning_rate=0.03, max_depth=4, max_iter=500, l2_regularization=1.0)
    models["التعزيز المتدرّج"] = OrdinalHGB(**kw).fit(train, ytr)
    return models, kw


def baselines(df, train):
    seg = train.groupby(["seller_id", "category_id", "dow"])["surplus"].mean().rename("seg_mean")
    d = df.join(seg, on=["seller_id", "category_id", "dow"])
    return {
        "التخمين البسيط: نفس اليوم الأسبوع اللي فات": d["lag_7"].values,
        "متوسط آخر 4 أسابيع لنفس اليوم": d["same_dow_mean_4"].values,
        "متوسط التاريخ لنفس اليوم": d["seg_mean"].fillna(d["roll_mean_28"]).values,
    }


def evaluate(models, base_preds, test):
    out = {}
    for name, p in base_preds.items():
        out[name] = {"type": "baseline", **metrics(test["surplus"], np.nan_to_num(p))}
    for name, m in models.items():
        out[name] = {"type": "model", **metrics(test["surplus"], np.clip(m.predict(test), 0, None))}
    return out


# ---------------------------------------------------------------- التشغيل
def main():
    df = pd.read_csv("data/surplus_history.csv", parse_dates=["date"])
    df = add_features(df).dropna(subset=FEATURES).reset_index(drop=True)
    last = df["date"].max()

    # الاختبار (أ): آخر 90 يوم (فترة عادية)، والتحقق: الـ 60 يوم اللي قبلها
    t0 = last - pd.Timedelta(days=89)
    v0 = t0 - pd.Timedelta(days=60)
    train_a, val_a, test_a = df[df.date < v0], df[(df.date >= v0) & (df.date < t0)], df[df.date >= t0]

    models_a, best_kw = fit_all(train_a, val_a)
    base_a = baselines(test_a, train_a)
    res_a = evaluate(models_a, base_a, test_a)

    # الاختبار (ب): اختبار الضغط على رمضان والعيد 2026 (النموذج ما شافش إلا رمضان وعيد 2025)
    ev_start, ev_end = pd.Timestamp("2026-02-18"), pd.Timestamp("2026-03-22")
    train_b = df[df.date < ev_start - pd.Timedelta(days=HORIZON)]
    test_b = df[(df.date >= ev_start) & (df.date <= ev_end)]
    models_b, _ = fit_all(train_b)
    res_b = evaluate(models_b, baselines(test_b, train_b), test_b)

    # نطاق التوقع: بنختار زوج الكوانتايل اللي تغطيته أقرب لـ 80% على بيانات التحقق (مش الاختبار)
    def quant(q, data):
        return OrdinalHGB(loss="quantile", quantile=q, learning_rate=0.05, max_depth=6, max_iter=300).fit(data, data["surplus"])

    pair, best_gap = None, 9
    for ql, qh in ((0.10, 0.90), (0.15, 0.85), (0.20, 0.80)):
        lo_v, hi_v = quant(ql, train_a), quant(qh, train_a)
        cov_v = ((val_a["surplus"] >= np.clip(lo_v.predict(val_a), 0, None)) & (val_a["surplus"] <= hi_v.predict(val_a))).mean()
        if abs(cov_v - 0.80) < best_gap:
            pair, best_gap = (ql, qh), abs(cov_v - 0.80)
    train_val = df[df.date < t0]
    lo, hi = quant(pair[0], train_val), quant(pair[1], train_val)
    lo_p, hi_p = np.clip(lo.predict(test_a), 0, None), hi.predict(test_a)
    coverage = float(((test_a["surplus"] >= lo_p) & (test_a["surplus"] <= hi_p)).mean() * 100)

    # أهمية الميزات
    best_model = models_a["التعزيز المتدرّج"]
    sample = test_a.sample(min(1500, len(test_a)), random_state=RNG)
    imp = permutation_importance(best_model.model, best_model._x(sample), sample["surplus"],
                                 scoring="neg_mean_absolute_error", n_repeats=5, random_state=RNG)
    importance = (pd.Series(imp.importances_mean, index=FEATURES).sort_values(ascending=False))

    # التقييم على مستوى أكبر: إجمالي فائض التاجر في اليوم، وإجماليه في الأسبوع
    pa = np.clip(best_model.predict(test_a), 0, None)
    best_base = base_a["متوسط التاريخ لنفس اليوم"]
    agg = {}
    for label, key in (("seller_day", test_a["date"]), ("seller_week", test_a["date"].dt.to_period("W"))):
        d = pd.DataFrame({"k": key.values, "seller": test_a["seller_id"].values, "y": test_a["surplus"].values,
                          "model": pa, "base": np.nan_to_num(best_base)}).groupby(["seller", "k"]).sum()
        agg[label] = {"model": metrics(d["y"], d["model"]), "best_baseline": metrics(d["y"], d["base"])}

    # أخطاء حسب القطاع
    pa = np.clip(best_model.predict(test_a), 0, None)
    seg_type = test_a.assign(err=np.abs(test_a.surplus - pa)).groupby("seller_type").err.mean().round(2).to_dict()
    seg_dow = test_a.assign(err=np.abs(test_a.surplus - pa)).groupby("dow").err.mean().round(2).to_dict()

    # ---------------- التدريب النهائي على كل البيانات + توقع 7 أيام جاية
    final_models, _ = fit_all(df, None)
    final = OrdinalHGB(**best_kw).fit(df, df["surplus"])
    lo_f, hi_f = quant(pair[0], df), quant(pair[1], df)

    raw = pd.read_csv("data/surplus_history.csv", parse_dates=["date"])
    series = raw[["seller_id", "seller_name", "seller_type", "category", "category_id"]].drop_duplicates()
    future = []
    for h in range(1, HORIZON + 1):
        d = END + dt.timedelta(days=h)
        c = calendar_row(d)
        for _, s in series.iterrows():
            future.append({**c, **s.to_dict(), "produced": np.nan, "sold": np.nan, "surplus": np.nan, "surplus_rate": np.nan})
    fut = pd.DataFrame(future)
    fut["date"] = pd.to_datetime(fut["date"])
    comb = add_features(pd.concat([raw, fut], ignore_index=True))
    fut_f = comb[comb["date"] > pd.Timestamp(END)].copy()
    assert fut_f[FEATURES].isna().sum().sum() == 0, "future features have gaps"
    fut_f["predicted"] = np.clip(final.predict(fut_f), 0, None).round(1)
    fut_f["low"] = np.clip(lo_f.predict(fut_f), 0, None).round(1)
    fut_f["high"] = np.clip(np.maximum(hi_f.predict(fut_f), fut_f["predicted"]), 0, None).round(1)
    fut_f["low"] = np.minimum(fut_f["low"], fut_f["predicted"])
    cols = ["date", "seller_id", "seller_name", "category", "category_id", "predicted", "low", "high"]
    fut_f[cols].to_csv("results/forecast_next7.csv", index=False)

    # حفظ
    joblib.dump({"features": FEATURES, "model": final, "low": lo_f, "high": hi_f, "trained_until": str(last.date())},
                "models/surplus_model.joblib")
    test_out = test_a[["date", "seller_id", "seller_name", "category", "surplus"]].copy()
    test_out["predicted"] = pa.round(2)
    test_out["low"], test_out["high"] = lo_p.round(2), hi_p.round(2)
    test_out.to_csv("results/predictions_test.csv", index=False)
    test_b_out = test_b[["date", "seller_id", "seller_name", "category", "surplus"]].copy()
    test_b_out["predicted"] = np.clip(models_b["التعزيز المتدرّج"].predict(test_b), 0, None).round(2)
    test_b_out["baseline_lag7"] = test_b["lag_7"].values
    test_b_out.to_csv("results/predictions_event_test.csv", index=False)
    importance.to_csv("results/feature_importance.csv", header=["importance_mae_increase"])

    summary = {
        "rows_after_feature_building": int(len(df)),
        "split": {"train": f"< {v0.date()}", "validation": f"{v0.date()} → {(t0 - pd.Timedelta(days=1)).date()}",
                  "test_normal_90d": f"{t0.date()} → {last.date()}",
                  "test_events": f"{ev_start.date()} → {ev_end.date()} (رمضان + عيد الفطر 2026)"},
        "best_hyperparameters": best_kw,
        "test_normal": res_a,
        "test_events": res_b,
        "interval_quantiles": list(pair),
        "interval_coverage_test_%": round(coverage, 1),
        "aggregated": agg,
        "mae_by_seller_type": seg_type,
        "mae_by_weekday": seg_dow,
        "top_features": importance.head(10).round(3).to_dict(),
    }
    json.dump(summary, open("results/metrics.json", "w"), ensure_ascii=False, indent=2)
    return summary


if __name__ == "__main__":
    import train_forecast  # نفس السبب: عشان النموذج المحفوظ يتحمّل بعدين من أي ملف
    s = train_forecast.main()
    for title, key in (("الفترة العادية (آخر 90 يوم)", "test_normal"), ("اختبار الضغط: رمضان والعيد 2026", "test_events")):
        print(f"\n== {title} ==")
        print(pd.DataFrame(s[key]).T.drop(columns="type").to_string())
    for label, v in s["aggregated"].items():
        print(f"\n== مستوى {label} ==")
        print(pd.DataFrame(v).T.to_string())
    print("\nالنطاق المتوقع: كوانتايل", s["interval_quantiles"], "| التغطية الفعلية على الاختبار:", s["interval_coverage_test_%"], "%")
    print("أهم الميزات:", s["top_features"])
