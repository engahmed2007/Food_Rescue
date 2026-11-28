"""
توليد بيانات تاريخية واقعية لمشروع Food Rescue (محاكاة).

ليه محاكاة؟ المنصة جديدة ومفيش عندنا سنوات من البيانات الفعلية. فبنبني بيانات تحاكي سلوك
المحلات الحقيقية، وبنكتب الكود بحيث يشتغل بنفس الشكل على البيانات الفعلية لما تتجمع
(الأعمدة هي نفسها اللي هنطلعها من جداول orders و products).

اللي بتعتمد عليه المحاكاة:
  - الطلب بيتأثر بيوم الأسبوع (الجمعة والسبت أعلى طلب)، والموسم، ورمضان والعيد والإجازات، والطقس.
  - التاجر بيحضّر كمية بناءً على مبيعات الأسبوع اللي فات + هامش أمان، ومبيعات الأسبوع اللي فات
    ما بتعرفش الأحداث المفاجئة، فبيتبقى فائض.
  - الفائض = الكمية المجهّزة - المبيعات (الباقي في آخر اليوم واللي كان هيترمي).
"""
import datetime as dt

import numpy as np
import pandas as pd
from hijridate import Gregorian

SEED = 2026
START = dt.date(2024, 11, 21)
END = dt.date(2026, 11, 20)

CATEGORIES = {"Bakery": 1, "Vegetables": 2, "Fruits": 3, "Dairy": 4}
ALL = list(CATEGORIES)

# (seller_id, الاسم، النوع، حجم النشاط، الأصناف اللي بيبيعها) - نفس تجار قاعدة البيانات
SELLERS = [
    (1, "Ahmed Bakery", "Bakery", 0.9, ["Bakery", "Dairy"]),
    (2, "Fresh Market", "Grocery Store", 1.0, ["Fruits", "Vegetables"]),
    (13, "Al Amal Bakery", "Bakery", 1.2, ALL),
    (14, "Green Valley Grocery", "Grocery Store", 1.1, ALL),
    (15, "Cairo Fresh Market", "Supermarket", 1.8, ALL),
    (16, "Sunrise Cafe", "Cafe", 0.8, ALL),
    (17, "Nile Dairy Shop", "Dairy Shop", 1.0, ALL),
    (18, "Golden Oven", "Bakery", 1.4, ALL),
    (19, "Baladi Bites", "Restaurant", 1.2, ALL),
    (20, "City Supermarket", "Supermarket", 2.0, ALL),
    (21, "Fruit Garden", "Grocery Store", 0.9, ALL),
]

# الكمية اليومية المعتادة لكل نوع نشاط وصنف (قبل ضرب حجم النشاط)
BASE = {
    "Bakery":        {"Bakery": 120, "Dairy": 15, "Fruits": 10, "Vegetables": 8},
    "Grocery Store": {"Bakery": 25, "Dairy": 35, "Fruits": 60, "Vegetables": 70},
    "Supermarket":   {"Bakery": 50, "Dairy": 80, "Fruits": 90, "Vegetables": 100},
    "Cafe":          {"Bakery": 45, "Dairy": 30, "Fruits": 15, "Vegetables": 6},
    "Dairy Shop":    {"Bakery": 10, "Dairy": 100, "Fruits": 8, "Vegetables": 5},
    "Restaurant":    {"Bakery": 40, "Dairy": 15, "Fruits": 12, "Vegetables": 55},
}

# تأثير يوم الأسبوع على الطلب (الاثنين = 0 ... الأحد = 6)
WEEKDAY = {
    "Bakery":        [0.95, 0.95, 0.95, 1.10, 1.25, 1.10, 0.95],
    "Grocery Store": [0.92, 0.92, 0.95, 1.10, 1.25, 1.15, 0.95],
    "Supermarket":   [0.90, 0.90, 0.95, 1.10, 1.30, 1.20, 0.95],
    "Cafe":          [0.85, 0.85, 0.90, 1.15, 1.45, 1.30, 0.90],
    "Dairy Shop":    [0.95, 0.95, 0.95, 1.05, 1.15, 1.05, 0.95],
    "Restaurant":    [0.85, 0.85, 0.90, 1.20, 1.50, 1.30, 0.90],
}

HOLIDAYS = {(1, 7), (1, 25), (4, 25), (5, 1), (6, 30), (7, 23), (10, 6)}  # إجازات رسمية ثابتة


def calendar_row(d: dt.date) -> dict:
    """معلومات التقويم والطقس ليوم واحد (نفس الدالة بتشتغل للماضي والمستقبل)."""
    h = Gregorian(d.year, d.month, d.day).to_hijri()
    ramadan = h.month == 9
    eid_fitr = h.month == 10 and h.day <= 3
    eid_adha = h.month == 12 and 10 <= h.day <= 13
    pre_fitr = h.month == 9 and h.day >= 27
    pre_adha = h.month == 12 and 6 <= h.day <= 9

    # الطقس: درجة حرارة موسمية للقاهرة + عشوائية ثابتة لكل تاريخ
    rng = np.random.default_rng(SEED * 1000 + d.toordinal())
    doy = d.timetuple().tm_yday
    temp = 22 + 9 * np.sin(2 * np.pi * (doy - 110) / 365) + rng.normal(0, 2.0)
    if rng.random() < 0.02 and 5 <= d.month <= 9:   # موجة حر نادرة
        temp += 5
    p_rain = 0.10 if d.month in (12, 1, 2) else 0.04 if d.month in (3, 4, 10, 11) else 0.0
    return {
        "date": d, "dow": d.weekday(), "month": d.month, "day_of_month": d.day,
        "is_weekend": int(d.weekday() in (4, 5)),               # الجمعة والسبت
        "is_ramadan": int(ramadan),
        "is_pre_eid": int(pre_fitr or pre_adha),
        "is_eid": int(eid_fitr or eid_adha),
        "is_holiday": int((d.month, d.day) in HOLIDAYS),
        "temp_c": round(float(temp), 1),
        "rain": int(rng.random() < p_rain),
    }


def demand_multiplier(row: dict, stype: str, cat: str, t: int) -> float:
    m = WEEKDAY[stype][row["dow"]]
    if row["month"] in (6, 7, 8):
        m *= {"Fruits": 1.25, "Dairy": 0.92}.get(cat, 1.0)
    if row["month"] in (12, 1, 2):
        m *= {"Fruits": 0.85, "Vegetables": 1.05}.get(cat, 1.0)
    if row["is_ramadan"]:
        m *= {"Bakery": 1.15, "Vegetables": 1.10, "Fruits": 1.25, "Dairy": 1.20}[cat]
        if stype in ("Cafe", "Restaurant"):
            m *= 0.85
    if row["is_pre_eid"]:
        m *= {"Bakery": 1.6, "Dairy": 1.35, "Fruits": 1.2, "Vegetables": 1.1}[cat]
        if stype in ("Cafe", "Restaurant"):
            m *= 0.9
    if row["is_eid"]:
        if stype in ("Cafe", "Restaurant"):
            m *= 1.4
        elif stype in ("Grocery Store", "Supermarket"):
            m *= 0.6
        else:
            m *= 0.7
    if row["is_holiday"]:
        m *= 1.15 if stype in ("Cafe", "Restaurant") else 1.05
    if row["temp_c"] > 34:
        m *= {"Fruits": 1.12, "Dairy": 0.95, "Bakery": 0.95}.get(cat, 1.0)
    if row["rain"]:
        m *= 0.8 if stype in ("Cafe", "Restaurant") else 0.95
    return m * (1 + 0.0002 * t)          # نمو بطيء في عدد الزبائن


def generate() -> pd.DataFrame:
    rng = np.random.default_rng(SEED)
    days = [START + dt.timedelta(days=i) for i in range((END - START).days + 1)]
    cal = [calendar_row(d) for d in days]

    rows = []
    for sid, name, stype, scale, cats in SELLERS:
        for cat in cats:
            base = BASE[stype][cat] * scale
            buffer = rng.uniform(0.08, 0.20)           # هامش الأمان اللي التاجر بيزوّده
            sold_hist: list[int] = []
            for t, c in enumerate(cal):
                # الطلب الحقيقي (اللي التاجر ما يعرفوش مسبقًا)
                noise = rng.lognormal(0, 0.14)
                if rng.random() < 0.025:               # أيام شاذة (ظرف مفاجئ)
                    noise *= rng.choice([0.55, 1.7])
                expected = base * demand_multiplier(c, stype, cat, t)
                demand = max(0, int(round(expected * noise)))

                # خطة التاجر: متوسط بين مبيعات نفس اليوم الأسبوع اللي فات وآخر 7 أيام + هامش أمان
                if t >= 7:
                    plan = 0.5 * sold_hist[t - 7] + 0.5 * np.mean(sold_hist[t - 7:t])
                else:
                    plan = base * WEEKDAY[stype][c["dow"]]
                produced = max(1, int(round(plan * (1 + buffer))))
                sold = min(produced, demand)
                sold_hist.append(sold)

                rows.append({
                    **c, "seller_id": sid, "seller_name": name, "seller_type": stype,
                    "category": cat, "category_id": CATEGORIES[cat],
                    "produced": produced, "sold": sold, "surplus": produced - sold,
                    "expected_demand": round(expected, 2),
                })
    df = pd.DataFrame(rows)
    df["surplus_rate"] = (df["surplus"] / df["produced"]).round(4)
    return df.sort_values(["seller_id", "category_id", "date"]).reset_index(drop=True)


if __name__ == "__main__":
    df = generate()
    df.to_csv("data/surplus_history.csv", index=False)
    print(f"rows: {len(df):,} | sellers: {df.seller_id.nunique()} | series: {df.groupby(['seller_id','category']).ngroups}")
    print(f"period: {df.date.min()} -> {df.date.max()}")
    print(f"mean surplus rate: {df.surplus.sum() / df.produced.sum():.1%}  | mean daily surplus per series: {df.surplus.mean():.1f} units")
    print(df.groupby("seller_type").apply(lambda g: g.surplus.sum() / g.produced.sum(), include_groups=False).round(3).to_string())
