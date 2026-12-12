"""
تحديث توقعات الفائض للأيام الجاية (من النهارده) من غير ما نعيد تدريب النموذج.

ليه؟ النموذج بيستخدم مبيعات وفائض آخر 7 أيام فأكتر. فعشان نتوقع الأسبوع الجاي، لازم يكون عندنا
بيانات لحد امبارح. البيانات التاريخية (المحاكاة) بتقف عند END في generate_data.py، فالسكريبت ده:
  1) بيكمّل السجل لحد امبارح بنفس قواعد المحاكاة (بعشوائية ثابتة لكل يوم، فالتشغيل المتكرر بيطلع نفس الأرقام)،
     وبيحفظ الأيام دي في data/surplus_live.csv عشان تبقى واضحة ومنفصلة عن بيانات التدريب.
  2) بيحسب الخصائص لكل يوم من الـ 7 أيام الجاية، وبيتوقع بالنموذج المحفوظ (models/surplus_model.joblib).
  3) بيكتب results/forecast_next7.csv و results/forecast_next7.sql (upsert جاهز للصق في Supabase).

لما بيانات البيع الفعلية تتجمع (products و order_items)، الخطوة (1) تتبدّل بقراءة المبيعات الفعلية لحد امبارح.

    python refresh_forecasts.py                     # من النهارده (توقيت القاهرة)
    python refresh_forecasts.py --start 2026-12-01  # من يوم معيّن
"""
from __future__ import annotations

import argparse
import datetime as dt
import sys
import warnings
from zoneinfo import ZoneInfo

import joblib
import numpy as np
import pandas as pd

import train_forecast  # noqa: F401  (النموذج المحفوظ محتاج الكلاس OrdinalHGB من الوحدة دي)
from forecasts_to_sql import to_sql
from generate_data import BASE, CATEGORIES, SEED, SELLERS, START, WEEKDAY, calendar_row, demand_multiplier
from train_forecast import FEATURES, HORIZON, add_features

warnings.filterwarnings("ignore")
COLUMNS = ["date", "dow", "month", "day_of_month", "is_weekend", "is_ramadan", "is_pre_eid", "is_eid",
           "is_holiday", "temp_c", "rain", "seller_id", "seller_name", "seller_type", "category",
           "category_id", "produced", "sold", "surplus", "expected_demand", "surplus_rate"]


def cairo_today() -> dt.date:
    try:
        return dt.datetime.now(ZoneInfo("Africa/Cairo")).date()
    except Exception:          # ويندوز من غير tzdata
        return (dt.datetime.utcnow() + dt.timedelta(hours=2)).date()


def estimate_buffer(g: pd.DataFrame) -> float:
    """هامش الأمان اللي التاجر بيزوّده على خطته، محسوب من آخر 120 يوم في السجل."""
    sold = g["sold"].to_numpy(dtype=float)
    produced = g["produced"].to_numpy(dtype=float)
    ratios = []
    for t in range(max(7, len(sold) - 120), len(sold)):
        plan = 0.5 * sold[t - 7] + 0.5 * sold[t - 7:t].mean()
        if plan > 0:
            ratios.append(produced[t] / plan - 1)
    return float(np.clip(np.median(ratios), 0.08, 0.20)) if ratios else 0.14


def extend_history(hist: pd.DataFrame, until: dt.date) -> pd.DataFrame:
    """بيكمّل المحاكاة يوم بيوم من بعد آخر تاريخ لحد until (شاملًا)."""
    last = hist["date"].max().date()
    if last >= until:
        return hist.iloc[0:0][COLUMNS]

    days = [last + dt.timedelta(days=i) for i in range(1, (until - last).days + 1)]
    cal = {d: calendar_row(d) for d in days}
    meta = {sid: (name, stype, scale) for sid, name, stype, scale, _ in SELLERS}
    rows = []

    for (sid, cat), g in hist.sort_values("date").groupby(["seller_id", "category"], sort=False):
        name, stype, scale = meta[sid]
        base = BASE[stype][cat] * scale
        buffer = estimate_buffer(g)
        sold_hist = g["sold"].astype(int).tolist()

        for d in days:
            c = cal[d]
            t = (d - START).days
            rng = np.random.default_rng([SEED, int(sid), CATEGORIES[cat], d.toordinal()])
            noise = rng.lognormal(0, 0.14)
            if rng.random() < 0.025:
                noise *= rng.choice([0.55, 1.7])
            expected = base * demand_multiplier(c, stype, cat, t)
            demand = max(0, int(round(expected * noise)))
            plan = 0.5 * sold_hist[-7] + 0.5 * np.mean(sold_hist[-7:])
            produced = max(1, int(round(plan * (1 + buffer))))
            sold = min(produced, demand)
            sold_hist.append(sold)
            rows.append({**c, "seller_id": sid, "seller_name": name, "seller_type": stype, "category": cat,
                         "category_id": CATEGORIES[cat], "produced": produced, "sold": sold,
                         "surplus": produced - sold, "expected_demand": round(expected, 2),
                         "surplus_rate": round((produced - sold) / produced, 4)})

    out = pd.DataFrame(rows)
    out["date"] = pd.to_datetime(out["date"])
    return out[COLUMNS]


def forecast(start: dt.date) -> tuple[pd.DataFrame, int]:
    hist = pd.read_csv("data/surplus_history.csv", parse_dates=["date"])
    live = extend_history(hist, start - dt.timedelta(days=1))
    if len(live):
        live.assign(date=live["date"].dt.date).to_csv("data/surplus_live.csv", index=False)
    full = pd.concat([hist[COLUMNS], live], ignore_index=True)

    series = full[["seller_id", "seller_name", "seller_type", "category", "category_id"]].drop_duplicates()
    future = []
    for h in range(HORIZON):
        c = calendar_row(start + dt.timedelta(days=h))
        for s in series.to_dict("records"):
            future.append({**c, **s, "produced": np.nan, "sold": np.nan, "surplus": np.nan,
                           "expected_demand": np.nan, "surplus_rate": np.nan})
    fut = pd.DataFrame(future)
    fut["date"] = pd.to_datetime(fut["date"])

    comb = add_features(pd.concat([full, fut], ignore_index=True))
    fut_f = comb[comb["date"] >= pd.Timestamp(start)].copy()
    assert fut_f[FEATURES].isna().sum().sum() == 0, "future features have gaps"

    bundle = joblib.load("models/surplus_model.joblib")
    fut_f["predicted"] = np.clip(bundle["model"].predict(fut_f), 0, None).round(1)
    fut_f["low"] = np.clip(bundle["low"].predict(fut_f), 0, None).round(1)
    fut_f["high"] = np.clip(np.maximum(bundle["high"].predict(fut_f), fut_f["predicted"]), 0, None).round(1)
    fut_f["low"] = np.minimum(fut_f["low"], fut_f["predicted"])
    fut_f["date"] = fut_f["date"].dt.date.astype(str)

    cols = ["date", "seller_id", "seller_name", "category", "category_id", "predicted", "low", "high"]
    return fut_f[cols].sort_values(["seller_id", "category_id", "date"]).reset_index(drop=True), len(live)


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="تحديث توقعات الفائض للأيام الجاية")
    parser.add_argument("--start", type=dt.date.fromisoformat, default=None, help="أول يوم (YYYY-MM-DD)، الافتراضي النهارده")
    args = parser.parse_args()
    start = args.start or cairo_today()

    df, extended = forecast(start)
    df.to_csv("results/forecast_next7.csv", index=False)
    with open("results/forecast_next7.sql", "w", encoding="utf-8") as f:
        f.write(to_sql(df) + "\n")

    print(f"history extended by {extended // max(1, df.groupby(['seller_id', 'category_id']).ngroups)} day(s) "
          f"({extended} rows → data/surplus_live.csv)")
    print(f"forecasts: {len(df)} rows, {df.date.min()} → {df.date.max()}, sellers: {df.seller_id.nunique()}")
    print("wrote results/forecast_next7.csv and results/forecast_next7.sql")
    print("الخطوة الجاية: افتح Supabase → SQL Editor والصق محتوى results/forecast_next7.sql وشغّله.")


if __name__ == "__main__":
    main()
