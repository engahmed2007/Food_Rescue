import json
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import joblib
import pandas as pd
import pricing as P

plt.rcParams["font.family"] = "DejaVu Sans"
GREEN, DARK, ORANGE, GRAY, RED = "#1f7a4c", "#123f28", "#e08a1e", "#9aa5a0", "#c0392b"
pm = joblib.load("models/pricing_model.joblib")
res = json.load(open("results/pricing_metrics.json", encoding="utf-8"))
CAT_AR = {"Bakery": "مخبوزات", "Vegetables": "خضروات", "Fruits": "فواكه", "Dairy": "ألبان"}

def true_st(cat, price, d, T, qty, pop=1.0, dow_f=1.0):
    rng = np.random.default_rng(3)
    mu = P.mu_true(cat, price, d, T, pop, dow_f, 0, 0, rng.lognormal(0, 0.2, 2000))
    return np.minimum(qty, rng.poisson(mu)).mean() / qty

# 6) منحنى الاتباع مقابل الخصم (النموذج مقابل الحقيقة)
fig, axes = plt.subplots(1, 4, figsize=(15, 3.8), sharey=True)
for ax, cat in zip(axes, P.BASE_PRICE):
    base = dict(seller_id=15, seller_type="Supermarket", category=cat, original_price=P.BASE_PRICE[cat], quantity=20,
                hours_left=6.0, dow=1, is_weekend=0, is_ramadan=0, rain=0, temp_c=24.0)
    grid = pd.DataFrame([{**base, "discount": d} for d in P.DISCOUNTS])
    ax.plot(P.DISCOUNTS * 100, pm.predict(grid), color=ORANGE, lw=2.5, label="النموذج")
    ax.plot(P.DISCOUNTS * 100, [true_st(cat, base["original_price"], d, 6.0, 20, P.POP[15]) for d in P.DISCOUNTS],
            color=DARK, ls="--", lw=1.6, label="الحقيقة (المحاكاة)")
    ax.set_title(CAT_AR[cat], color=DARK); ax.set_xlabel("نسبة الخصم %"); ax.spines[["top", "right"]].set_visible(False)
axes[0].set_ylabel("نسبة اللي اتباع من العرض"); axes[0].legend()
fig.suptitle("النموذج اتعلّم إزاي الزبون بيستجيب للخصم (20 وحدة، 6 ساعات متبقية)", fontsize=13, color=DARK)
plt.tight_layout(); plt.savefig("results/06_sellthrough_vs_discount.png", dpi=150); plt.close()

# 7) منحنى الدخل لعرض مثال
offer = dict(seller_id=13, seller_type="Bakery", category="Bakery", original_price=28.0, quantity=30,
             hours_left=5.0, dow=4, is_weekend=1, is_ramadan=0, rain=0, temp_c=24.0)
grid = pd.DataFrame([{**offer, "discount": d} for d in P.DISCOUNTS])
st = pm.predict(grid); rev = offer["quantity"] * st * offer["original_price"] * (1 - P.DISCOUNTS)
r1, r2 = pm.recommend(offer, "revenue"), pm.recommend(offer, "rescue")
fig, ax = plt.subplots(figsize=(10, 4.8)); ax2 = ax.twinx()
ax.plot(P.DISCOUNTS * 100, rev, color=GREEN, lw=2.5, label="الدخل المتوقع (ج.م)")
ax2.plot(P.DISCOUNTS * 100, st * 100, color=ORANGE, lw=2, ls="--", label="نسبة اللي هيتباع %")
ax.scatter([r1["discount"] * 100], [r1["expected_revenue"]], s=120, color=GREEN, zorder=5)
ax.annotate(f"أعلى دخل: خصم {r1['discount']*100:.0f}%", (r1["discount"] * 100, r1["expected_revenue"]), xytext=(10, 15), textcoords="offset points", color=GREEN, fontsize=11)
ax2.scatter([r2["discount"] * 100], [r2["expected_sell_through"] * 100], s=120, color=ORANGE, zorder=5)
ax2.annotate(f"أقصى إنقاذ: خصم {r2['discount']*100:.0f}%", (r2["discount"] * 100, r2["expected_sell_through"] * 100), xytext=(-125, -28), textcoords="offset points", color=ORANGE, fontsize=11)
ax.set_xlabel("نسبة الخصم %"); ax.set_ylabel("الدخل المتوقع (ج.م)"); ax2.set_ylabel("نسبة المباع %")
ax.set_title("مثال: 30 وحدة مخبوزات، سعرها 28 ج.م، متبقي 5 ساعات (يوم جمعة)", fontsize=13, color=DARK)
ax.spines[["top"]].set_visible(False); ax2.spines[["top"]].set_visible(False)
h1, l1 = ax.get_legend_handles_labels(); h2, l2 = ax2.get_legend_handles_labels(); ax.legend(h1 + h2, l1 + l2, loc="upper center")
plt.tight_layout(); plt.savefig("results/07_revenue_curve_example.png", dpi=150); plt.close()

# 8) مقارنة القرارات
pol = res["policies_on_1200_test_offers"]
names = list(pol)
fig, axes = plt.subplots(1, 2, figsize=(14, 5))
cols = [GRAY, GRAY, GRAY, GREEN, ORANGE, DARK]
for ax, key, title in ((axes[0], "revenue_per_offer", "متوسط الدخل لكل عرض (ج.م)"), (axes[1], "units_rescued_%", "نسبة الأكل اللي اتنقذ %")):
    vals = [pol[n][key] for n in names]
    bars = ax.barh(range(len(names)), vals, color=cols)
    ax.set_yticks(range(len(names))); ax.set_yticklabels(names, fontsize=9); ax.invert_yaxis()
    for b, v in zip(bars, vals):
        ax.text(v + max(vals) * 0.01, b.get_y() + b.get_height() / 2, f"{v:.1f}", va="center", fontsize=9)
    ax.set_title(title, color=DARK); ax.spines[["top", "right"]].set_visible(False)
fig.suptitle("مقارنة قرارات التسعير على 1200 عرض اختبار", fontsize=14, color=DARK)
plt.tight_layout(); plt.savefig("results/08_pricing_policies.png", dpi=150); plt.close()
print("pricing plots done", r1, r2)
