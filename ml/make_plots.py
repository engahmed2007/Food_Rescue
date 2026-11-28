"""رسومات للتقرير والعرض (عناوين بالعربي)."""
import json
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

plt.rcParams["font.family"] = "DejaVu Sans"
plt.rcParams["axes.unicode_minus"] = False
GREEN, DARK, ORANGE, GRAY, RED = "#1f7a4c", "#123f28", "#e08a1e", "#9aa5a0", "#c0392b"


def ar(text: str) -> str:
    # matplotlib الحديث (مع raqm) بيعرض العربي ويتعامل مع اتجاه الكتابة لوحده
    return text


m = json.load(open("results/metrics.json", encoding="utf-8"))
hist = pd.read_csv("data/surplus_history.csv", parse_dates=["date"])

NAMES = {
    "التخمين البسيط: نفس اليوم الأسبوع اللي فات": "تخمين بسيط\n(نفس اليوم الأسبوع اللي فات)",
    "متوسط آخر 4 أسابيع لنفس اليوم": "متوسط 4 أسابيع",
    "متوسط التاريخ لنفس اليوم": "متوسط التاريخ\nلنفس اليوم",
    "الانحدار الخطي (ريدج)": "الانحدار الخطي",
    "الغابة العشوائية": "الغابة العشوائية",
    "التعزيز المتدرّج": "التعزيز المتدرّج\n(النموذج المختار)",
}

# 1) مقارنة النماذج
fig, ax = plt.subplots(figsize=(11, 5.2))
order = list(NAMES)
x = np.arange(len(order)); w = 0.38
a = [m["test_normal"][k]["MAE"] for k in order]
b = [m["test_events"][k]["MAE"] for k in order]
r1 = ax.bar(x - w / 2, a, w, color=GREEN, label=ar("فترة عادية (آخر 90 يوم)"))
r2 = ax.bar(x + w / 2, b, w, color=ORANGE, label=ar("رمضان والعيد 2026 (اختبار ضغط)"))
for r in list(r1) + list(r2):
    ax.text(r.get_x() + r.get_width() / 2, r.get_height() + 0.15, f"{r.get_height():.1f}", ha="center", fontsize=9)
ax.set_xticks(x); ax.set_xticklabels([ar(NAMES[k].replace("\n", " ")) if False else "\n".join(ar(p) for p in NAMES[k].split("\n")) for k in order], fontsize=8.5)
ax.set_ylabel(ar("متوسط الخطأ المطلق (وحدة) - كل ما قلّ كان أحسن"))
ax.set_title(ar("مقارنة النماذج بالتخمينات البسيطة"), fontsize=14, color=DARK)
ax.legend(); ax.spines[["top", "right"]].set_visible(False)
plt.tight_layout(); plt.savefig("results/01_model_comparison.png", dpi=150); plt.close()

# 2) فعلي مقابل متوقع + النطاق
p = pd.read_csv("results/predictions_test.csv", parse_dates=["date"])
s = p[(p.seller_id == 13) & (p.category == "Bakery")].tail(45)
fig, ax = plt.subplots(figsize=(11, 4.8))
ax.fill_between(s.date, s.low, s.high, color=GREEN, alpha=0.15, label=ar("النطاق المتوقع (حوالي 80%)"))
ax.plot(s.date, s.surplus, color=DARK, marker="o", ms=4, lw=1.4, label=ar("الفائض الفعلي"))
ax.plot(s.date, s.predicted, color=ORANGE, lw=2, label=ar("توقع النموذج"))
ax.set_title(ar("مخبز الأمل - المخبوزات: الفائض الفعلي مقابل المتوقع (آخر 45 يوم)"), fontsize=13, color=DARK)
ax.set_ylabel(ar("وحدات فائضة في اليوم")); ax.legend(); ax.spines[["top", "right"]].set_visible(False)
fig.autofmt_xdate(); plt.tight_layout(); plt.savefig("results/02_actual_vs_predicted.png", dpi=150); plt.close()

# 3) أهم الميزات
FN = {"sold_lag_7": "مبيعات نفس اليوم الأسبوع اللي فات", "is_weekend": "يوم عطلة (جمعة/سبت)", "dow": "يوم الأسبوع",
      "same_dow_mean_4": "متوسط فائض نفس اليوم (4 أسابيع)", "roll_std_28": "تذبذب الفائض (28 يوم)",
      "seller_type": "نوع النشاط", "rate_mean_28": "نسبة الفائض المعتادة", "sold_same_dow_mean_4": "متوسط مبيعات نفس اليوم",
      "produced_mean_28": "متوسط الكمية المجهّزة", "sold_mean_28": "حجم المبيعات المعتاد"}
imp = pd.read_csv("results/feature_importance.csv", index_col=0).iloc[:, 0].head(10)[::-1]
fig, ax = plt.subplots(figsize=(10, 5))
ax.barh([ar(FN.get(k, k)) for k in imp.index], imp.values, color=GREEN)
ax.set_title(ar("إيه اللي بيأثر أكتر على توقع الفائض؟"), fontsize=14, color=DARK)
ax.set_xlabel(ar("زيادة الخطأ لو شلنا المعلومة دي (وحدة)")); ax.spines[["top", "right"]].set_visible(False)
plt.tight_layout(); plt.savefig("results/03_feature_importance.png", dpi=150); plt.close()

# 4) نمط الفائض حسب اليوم ونوع النشاط
DAYS = ["الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"]
TYPES = {"Bakery": "مخبز", "Grocery Store": "بقالة", "Supermarket": "سوبرماركت", "Cafe": "كافيه", "Dairy Shop": "ألبان", "Restaurant": "مطعم"}
piv = hist.assign(rate=hist.surplus / hist.produced).groupby(["seller_type", "dow"]).rate.mean().unstack() * 100
fig, ax = plt.subplots(figsize=(10, 4.8))
im = ax.imshow(piv.values, cmap="YlOrRd", aspect="auto")
ax.set_xticks(range(7)); ax.set_xticklabels([ar(d) for d in DAYS])
ax.set_yticks(range(len(piv))); ax.set_yticklabels([ar(TYPES[t]) for t in piv.index])
for i in range(piv.shape[0]):
    for j in range(7):
        ax.text(j, i, f"{piv.values[i, j]:.0f}%", ha="center", va="center", fontsize=9)
ax.set_title(ar("نسبة الفائض من الكمية المجهّزة حسب اليوم ونوع النشاط"), fontsize=13, color=DARK)
plt.colorbar(im, ax=ax, label=ar("% فائض")); plt.tight_layout(); plt.savefig("results/04_surplus_pattern.png", dpi=150); plt.close()

# 5) اختبار الضغط: رمضان والعيد
e = pd.read_csv("results/predictions_event_test.csv", parse_dates=["date"])
tot = e.groupby("date")[["surplus", "predicted", "baseline_lag7"]].sum()
fig, ax = plt.subplots(figsize=(11, 4.8))
ax.plot(tot.index, tot.surplus, color=DARK, lw=2, label=ar("الفائض الفعلي (كل التجار)"))
ax.plot(tot.index, tot.predicted, color=ORANGE, lw=2, label=ar("توقع النموذج"))
ax.plot(tot.index, tot.baseline_lag7, color=GRAY, lw=1.5, ls="--", label=ar("تخمين بسيط (نفس اليوم الأسبوع اللي فات)"))
ax.axvspan(pd.Timestamp("2026-03-17"), pd.Timestamp("2026-03-19"), color=RED, alpha=0.08)
ax.axvspan(pd.Timestamp("2026-03-20"), pd.Timestamp("2026-03-22"), color=GREEN, alpha=0.10)
ax.text(pd.Timestamp("2026-03-17"), tot.surplus.max() * 0.95, ar("قبل العيد"), fontsize=9, color=RED)
ax.text(pd.Timestamp("2026-03-20"), tot.surplus.max() * 0.95, ar("العيد"), fontsize=9, color=GREEN)
ax.set_title(ar("اختبار الضغط: رمضان وعيد الفطر 2026 (النموذج ماشافش غير سنة واحدة)"), fontsize=13, color=DARK)
ax.set_ylabel(ar("إجمالي الفائض اليومي (وحدة)")); ax.legend(); ax.spines[["top", "right"]].set_visible(False)
fig.autofmt_xdate(); plt.tight_layout(); plt.savefig("results/05_events_stress_test.png", dpi=150); plt.close()
print("plots done")
