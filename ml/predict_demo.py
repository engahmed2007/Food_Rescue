"""مثال استخدام النماذج المحفوظة: توقع الفائض واقتراح الخصم (من غير إعادة تدريب)."""
import joblib
import pandas as pd

import pricing            # لازم يتستورد قبل تحميل النموذج المحفوظ
import train_forecast     # نفس الشيء

forecast = pd.read_csv("results/forecast_next7.csv", parse_dates=["date"])
print("== توقع فائض مخبز الأمل (رقم 13) - صنف المخبوزات، الأسبوع الجاي ==")
print(forecast[(forecast.seller_id == 13) & (forecast.category == "Bakery")][["date", "predicted", "low", "high"]].to_string(index=False))

pm = joblib.load("models/pricing_model.joblib")
offer = dict(seller_id=13, seller_type="Bakery", category="Bakery", original_price=28.0, quantity=30,
             hours_left=5.0, dow=4, is_weekend=1, is_ramadan=0, rain=0, temp_c=24.0)
print("\n== اقتراح الخصم لعرض: 30 وحدة مخبوزات بسعر 28 ج.م، متبقي 5 ساعات (جمعة) ==")
print("أعلى دخل     :", pm.recommend(offer, "revenue"))
print("أقصى إنقاذ   :", pm.recommend(offer, "rescue"))
