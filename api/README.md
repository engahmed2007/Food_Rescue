# Food Surplus API

واجهة برمجية (FastAPI) لمشروع الفائض الغذائي، بتقعد بين الموقع والتطبيق وقاعدة بيانات Supabase.

**مبدأ مهم:** كل طلب بيمشي بتوكن المستخدم نفسه، فالقاعدة (RLS) هي اللي بتقرر مين يشوف إيه. الـ API **ما بيستخدمش المفتاح السري (service_role) خالص.**

## التشغيل

```bash
python -m venv .venv
source .venv/bin/activate          # على ويندوز: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # وبعدين حط المفتاح العام (publishable) في SUPABASE_ANON_KEY
uvicorn app.main:app --reload
```

- التوثيق التفاعلي: http://localhost:8000/docs (سجّل دخول من `/auth/login`، وبعدين Authorize والصق `access_token`)
- الاختبارات: `pytest -q`

المفتاح العام من: Supabase، ثم Project Settings، ثم API Keys، وانسخ الـ **publishable** (مش secret).

## المسارات

| المجموعة | المسار | الصلاحية |
|----------|--------|----------|
| النظام | `GET /health` | أي حد |
| الحسابات | `POST /auth/signup` · `POST /auth/login` · `POST /auth/refresh` · `GET /auth/me` · `PATCH /auth/me` (الاسم والموبايل) · `POST /auth/email` · `POST /auth/password` | أي حد / مسجل |
| العروض | `GET /categories` · `GET /offers` · `GET /offers/{id}` | أي حد |
| العناوين | `GET/POST /addresses` · `PATCH/DELETE /addresses/{id}` | مسجل |
| الطلبات | `POST /orders` · `GET /orders` · `GET /orders/{id}` · `POST /orders/{id}/cancel` | مسجل |
| التقييم | `POST /reviews` · `GET /sellers/{id}/reviews` | مسجل / أي حد |
| التاجر | `POST /seller/apply` (زبون) · `GET/PATCH /seller/me` · `GET/POST /seller/locations` · `GET/POST /seller/offers` · `PATCH/DELETE /seller/offers/{id}` · `GET /seller/orders` · `PATCH /seller/orders/{id}/status` | Seller |
| السواق | `POST /driver/apply` (زبون) · `GET/PATCH /driver/me` · `GET /driver/deliveries` · `PATCH /driver/deliveries/{id}/status` | Driver |
| الذكاء الاصطناعي | `GET /seller/forecast` (توقع الفائض) · `POST /seller/offers/recommend-discount` (اقتراح الخصم) | Seller |
| الأدمن | `GET /admin/sellers` · `POST /admin/sellers/{id}/review` · `GET /admin/drivers` · `POST /admin/drivers/{id}/review` · `GET /admin/deliveries` · `POST /admin/deliveries/{id}/assign` · `GET /admin/stats` · `GET /admin/refunds` · `POST /admin/refunds/{id}/complete` | Admin |

### بحث العروض `GET /offers`

`q` (اسم المنتج) · `category_id` · `max_price` · `city` · `sort` (`expiry` أو `price` أو `newest`) · `lat` + `lng` + `radius_km` (البحث القريب، بيرجع `distance_km`) · `limit` · `offset`

## الرحلة الكاملة

1. زبون يسجّل (`/auth/signup`) ويدخل (`/auth/login`).
2. يعمل عنوان (`/addresses`) ويحجز (`/orders`)، ويقدر يلغي قبل ما التاجر يبدأ التجهيز.
3. التاجر: `/seller/apply`، والأدمن يوثّقه، فدوره يبقى Seller تلقائيًا. بعدها يضيف فرع وعروض.
4. التاجر يحرّك الطلب: Preparing ثم Ready ثم Completed. حالة طلب الزبون بتتحدث لوحدها، والدفع الكاش بيتسجل Paid عند الإكمال.
5. طلبات التوصيل: الأدمن يعيّن سواق (`/admin/deliveries/{id}/assign`)، والسواق يحدّث الحالة، وعند Delivered يكتمل الطلب الفرعي تلقائيًا.
6. بعد اكتمال الطلب الزبون يقيّم (`/reviews`).

## الأدوار

الحساب الواحد ممكن يكون زبون وبائع وسائق في نفس الوقت. فمسارات `/seller/*` و`/driver/*` بتتأكد من **وجود ملف موثّق** (بائع أو سائق) مش من حقل `role`. أما `/admin/*` فبتشترط `role = Admin`.

## ملاحظات

- لو في Supabase مفعّل **تأكيد الإيميل**، التسجيل مش هيرجّع توكن لحد ما المستخدم يأكد (`needs_email_confirmation: true`).
- العروض المنتهية بتتحول لـ `Expired` كل 5 دقايق بمهمة مجدولة في القاعدة.
- الحذف في العروض هو "إخفاء" عشان تاريخ الطلبات يفضل سليم.
- لا تنشر ملف `.env` على GitHub.

## الذكاء الاصطناعي (ML)

- **`GET /seller/forecast?days=7&category_id=`**: بيقرأ جدول `surplus_forecasts` للتاجر نفسه (من النهارده)، ويرجّع لكل صنف الرقم المتوقع ونطاقه (`low`/`high`). التوقعات بتتولّد برّه الـ API بسكريبت التدريب وتتحمّل في الجدول (`forecasts_to_sql.py`). لو مفيش توقعات للأيام دي بيرجّع `items` فاضية ومعاها `message`.
- **`POST /seller/offers/recommend-discount`**: بياخد `category_id` و`original_price` و`quantity` و`expiry_datetime` (واختياري `rain` و`temp_c`) ويرجّع اقتراحين: `max_revenue` (أعلى دخل) و`max_rescue` (أقصى إنقاذ للأكل)، مع `notes` بحدود النموذج. ما بيعملش عرض، التاجر هو اللي يقرر.
- ملفات النموذج في `ml_models/` (`pricing.py` و`pricing_model.joblib`). لازم `pricing.py` يفضل جنب الملف، لأن النموذج المحفوظ بيشاور عليه.
- **نسخة scikit-learn مثبّتة على `1.9.1`** في `requirements.txt`: دي النسخة اللي النموذج اتحفظ بيها، وأي نسخة تانية ممكن تكسر التحميل.
- **نوع النشاط بالعربي:** الموقع بيسجّل `business_type` بالعربي ("مخبز"، "محل ألبان"...)، والـ API بيحوّله للأنواع اللي النموذج يعرفها (`normalize_seller_type`). قبل كده كان كل التجار بيتعاملوا كـ "نوع غير معروف".
- الموقع نفسه مش محتاج الـ API عشان التسعير: نفس النموذج متصدّر لـ `web/models/pricing-model.json` وشغال في المتصفح. الـ endpoint ده للتطبيق.

## النشر بـ Docker

```bash
docker build -t food-surplus-api .
docker run -p 8000:8000 -e SUPABASE_URL=https://bwveumzokoapdsyytfrn.supabase.co \
  -e SUPABASE_ANON_KEY=<publishable key> -e CORS_ORIGINS=https://<your-site> food-surplus-api
```

بيشتغل على Render و Railway و Fly.io و Cloud Run، والبورت بيتاخد من متغير `PORT` لو موجود.
- **صلاحية القراءة:** لازم في جدول `surplus_forecasts` سياسة RLS تسمح للتاجر يقرأ صفوفه بس، وإلا الـ endpoint هيرجّع فاضي أو 403.
- **تنبيه:** النموذج متدرّب على بيانات محاكاة، و`seller_id` اللي اتدرّب عليها (1, 2, 13...) غالبًا مش نفس أرقام التجار الحقيقيين. للتاجر الجديد النموذج بيشتغل بسلوك عام وبيقولك ده في `notes`. أعد التدريب لما بيانات `products` و`order_items` الفعلية تتجمع.
