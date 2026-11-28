"""
حد الدقة الأقصى الممكن في المحاكاة.

بما إننا اللي مولّدين البيانات، نعرف مستوى الطلب الحقيقي قبل العشوائية. فنحسب أفضل توقع ممكن
لمتنبّئ "خارق" عارف الكمية المجهّزة ومستوى الطلب الحقيقي (وما يعرفش بس العشوائية اللي بتحصل
في اليوم نفسه). أي نموذج حقيقي مستحيل يعدّي الحد ده، فبنعرف ده فاضل لنا قد إيه نتحسّن.
"""
import json
import numpy as np
import pandas as pd

df = pd.read_csv("data/surplus_history.csv", parse_dates=["date"])
last = df.date.max()
test = df[df.date >= last - pd.Timedelta(days=89)].reset_index(drop=True)

rng = np.random.default_rng(7)
n = 4000
noise = rng.lognormal(0, 0.14, size=(n, 1))
shock = rng.random((n, 1)) < 0.025
noise = noise * np.where(shock, rng.choice([0.55, 1.7], size=(n, 1)), 1.0)

exp = test["expected_demand"].values[None, :]
prod = test["produced"].values[None, :]
demand = np.maximum(0, np.round(exp * noise))
sim_surplus = np.maximum(prod - demand, 0)
oracle_median = np.median(sim_surplus, axis=0)
oracle_mean = sim_surplus.mean(axis=0)

y = test["surplus"].values
res = {
    "oracle_MAE_median_predictor": round(float(np.abs(y - oracle_median).mean()), 3),
    "oracle_MAE_mean_predictor": round(float(np.abs(y - oracle_mean).mean()), 3),
}
m = json.load(open("results/metrics.json", encoding="utf-8"))
model_mae = m["test_normal"]["التعزيز المتدرّج"]["MAE"]
naive = m["test_normal"]["التخمين البسيط: نفس اليوم الأسبوع اللي فات"]["MAE"]
res["model_MAE"] = model_mae
res["naive_MAE"] = naive
res["share_of_possible_gain_captured_%"] = round(100 * (naive - model_mae) / (naive - res["oracle_MAE_median_predictor"]), 1)
m["oracle_bound"] = res
json.dump(m, open("results/metrics.json", "w"), ensure_ascii=False, indent=2)
print(json.dumps(res, ensure_ascii=False, indent=2))
