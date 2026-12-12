"""
بيحوّل results/forecast_next7.csv لأوامر SQL تقدر تلصقها في Supabase (SQL Editor) أو تشغّلها بأي طريقة.
ما بيحتاجش أي مفتاح سري. التشغيل المتكرر آمن: لو التوقع موجود بيتحدّث (upsert).

    python forecasts_to_sql.py  >  results/forecast_next7.sql

(refresh_forecasts.py بيكتب ملف الـ SQL لوحده، فالسكريبت ده للحالات اليدوية بس.)
"""
import sys

import pandas as pd

MODEL_VERSION = "gbm-poisson-v1"


def to_sql(df: pd.DataFrame, model_version: str = MODEL_VERSION) -> str:
    rows = ",\n".join(
        f"({int(r.seller_id)},{int(r.category_id)},'{r.date}',{r.predicted},{r.low},{r.high},'{model_version}')"
        for r in df.itertuples()
    )
    return f"""insert into public.surplus_forecasts (seller_id, category_id, forecast_date, predicted, low, high, model_version)
values
{rows}
on conflict (seller_id, category_id, forecast_date) do update
  set predicted = excluded.predicted, low = excluded.low, high = excluded.high,
      model_version = excluded.model_version, generated_at = now();"""


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(to_sql(pd.read_csv("results/forecast_next7.csv")))
