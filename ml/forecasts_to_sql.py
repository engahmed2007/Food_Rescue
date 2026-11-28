"""
بيحوّل results/forecast_next7.csv لأوامر SQL تقدر تلصقها في Supabase (SQL Editor) أو تشغّلها بأي طريقة.
ما بيحتاجش أي مفتاح سري. التشغيل المتكرر آمن: لو التوقع موجود بيتحدّث (upsert).

    python forecasts_to_sql.py  >  results/forecast_next7.sql
"""
import pandas as pd

MODEL_VERSION = "gbm-poisson-v1"
df = pd.read_csv("results/forecast_next7.csv")
rows = ",\n".join(
    f"({r.seller_id},{r.category_id},'{r.date}',{r.predicted},{r.low},{r.high},'{MODEL_VERSION}')"
    for r in df.itertuples()
)
print(f"""insert into public.surplus_forecasts (seller_id, category_id, forecast_date, predicted, low, high, model_version)
values
{rows}
on conflict (seller_id, category_id, forecast_date) do update
  set predicted = excluded.predicted, low = excluded.low, high = excluded.high,
      model_version = excluded.model_version, generated_at = now();""")
