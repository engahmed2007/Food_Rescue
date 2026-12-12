<div dir="rtl">

# Food Rescue: أنقذ وجبة

منصة مصرية بتوصّل الأكل الفائض الطازج من المخابز والمطاعم والسوبرماركت للناس القريبة منهم بخصم، قبل ما يترمي.
وفيها أدوات ذكاء اصطناعي للتاجر: **توقع الفائض** للأيام الجاية، و**التسعير الذكي** اللي بيقترح نسبة الخصم.

## المكوّنات

| الفولدر | إيه هو | بيشتغل إزاي |
|---------|--------|-------------|
| `web/` | الموقع (زبون، تاجر، سائق، إدارة) | HTML/CSS/JS من غير build، متصل بـ Supabase مباشرة. نموذج التسعير الذكي شغال جوه المتصفح. الحركة بـ GSAP + ScrollTrigger + Lenis (من CDN، والموقع بيشتغل عادي لو ما اتحمّلوش). الأيقونات Lucide كـ sprite جوه `index.html` (بيتولّد من `tools/build-icons.mjs`) |
| `api/` | واجهة برمجية FastAPI للتطبيق | كل طلب بتوكن المستخدم نفسه، والصلاحيات بتتحدد بـ RLS في القاعدة |
| `ml/` | نموذجين التعلّم الآلي + البيانات | تدريب وتقييم وتصدير، وتحديث التوقعات يوميًا |
| `tests/` | فحص الموقع في متصفح حقيقي | Edge أو Chrome headless من غير مكتبات (`browser-check.mjs`، `seller-dashboard-check.mjs`، ولقطات بـ `shot.mjs` و`sections.mjs`) |
| `tools/` | أدوات البناء | `build-icons.mjs` بيبني sprite الأيقونات من ملفات Lucide SVG |
| `.github/workflows/` | CI + تحديث التوقعات يوميًا | GitHub Actions |

قاعدة البيانات Supabase شغالة (`bwveumzokoapdsyytfrn`). الموقع بيستخدم المفتاح **العام** بس، والأمان كله معتمد على سياسات RLS.

## التشغيل محليًا

**الموقع** (من فولدر المشروع الرئيسي):

```bash
node tools/serve.mjs            # وافتح http://127.0.0.1:8766/
```

السيرفر ده بيقول للمتصفح ما يحتفظش بنسخة قديمة، فأي تعديل بيبان بعد Refresh عادي.
وبعد أي تعديل في الملفات شغّل `node tools/build-pages.mjs`: بيحدّث `offers.html`، وبيحط رقم نسخة على كل ملف CSS و JS
(`app.js?v=...`)، عشان الزوار ما يشوفوش نسخة قديمة من الكاش بعد النشر.

**الـ API:**

```bash
cd api
python -m venv .venv && .venv\Scripts\activate      # على ماك/لينكس: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env                               # وحط المفتاح العام (publishable)
uvicorn app.main:app --reload                        # http://localhost:8000/docs
```

**الذكاء الاصطناعي:**

```bash
cd ml
pip install -r requirements.txt
python refresh_forecasts.py          # توقعات الـ 7 أيام الجاية من النهارده → results/forecast_next7.sql
python export_pricing_model.py       # تصدير نموذج التسعير للموقع (web/models/pricing-model.json)
```

> النموذج المحفوظ محتاج `scikit-learn==1.9.1` بالظبط (نفس النسخة اللي اتحفظ بيها).

## الاختبارات

| الأمر | بيختبر إيه |
|-------|-----------|
| `cd api && pytest -q` | 40 اختبار للـ API (الحسابات، العروض، الطلبات، التاجر، السائق، الإدارة، الذكاء الاصطناعي) |
| `node --test web/tests/pricing-parity.test.cjs` | نسخة JavaScript من نموذج التسعير بتطلع **نفس** أرقام scikit-learn (400 عرض عشوائي + 120 اقتراح) |
| `node tests/browser-check.mjs http://127.0.0.1:8080/ docs/screenshots/after` | الصفحة الرئيسية في متصفح حقيقي: العروض، الأرقام الحيّة، التسعير، السلة، الموبايل، ومفيش أخطاء |
| `node tests/seller-dashboard-check.mjs http://127.0.0.1:8080/ docs/screenshots/after` | لوحة التاجر والتسعير الذكي والتوقعات وصفحة حسابي (بحساب وهمي، ومن غير أي كتابة في القاعدة) |

## النشر

- **الموقع:** ارفع `dist/food-rescue-web.zip` (أو محتوى `web/` من غير `tests` و`pages` و`preview-catalog.js`) على أي استضافة static زي Netlify أو Vercel أو GitHub Pages أو Cloudflare Pages.
  ولازم تضيف رابط الموقع في Supabase → Authentication → URL Configuration عشان رسايل تأكيد الإيميل.
- **الـ API:** فيه `api/Dockerfile` جاهز لأي خدمة Docker (Render, Railway, Fly.io). المتغيرات المطلوبة:
  `SUPABASE_URL` و`SUPABASE_ANON_KEY` و`CORS_ORIGINS`.
- **التوقعات:** `.github/workflows/refresh-forecasts.yml` بيحدّثها كل يوم الساعة 5 الصبح. ضيف secret اسمه
  `SUPABASE_DB_URL` (رابط اتصال قاعدة البيانات) عشان يرفعها لوحده. ومن غيره، نزّل ملف الـ SQL والصقه في SQL Editor.

## حاجات لازم تتعمل في Supabase (مرة واحدة)

1. **العروض بالعربي والصور:** الصق `supabase/fill_offers_ar.sql` في SQL Editor وشغّله. بيدّي العروض التجريبية (68 عرض)
   أسماء ووصف بالعربي، وصورة حقيقية لكل عرض، وأسعار واقعية، ومواعيد انتهاء من 3 ساعات لـ 5 أيام.
   آمن لو اتشغّل تاني، وكل مرة بيجدّد المواعيد، فشغّله قبل أي عرض تقديمي. بيتولّد من `supabase/catalog/items.json`
   بالأمر `node tools/build-catalog.mjs`. ولحد ما يتشغّل، الموقع على جهازك بيعرض نفس البيانات كمعاينة محلية.
2. **التوقعات:** الصق `ml/results/forecast_next7.sql` في SQL Editor وشغّله (أو فعّل الـ workflow).
3. **صلاحية قراءة التوقعات:** لازم يكون فيه سياسة RLS على `surplus_forecasts` بتسمح للتاجر يقرأ صفوفه بس.
   ملفات تعريف القاعدة (الجداول والسياسات والدوال) مش موجودة في المشروع. يُفضّل تصديرها وحفظها في `supabase/`.

## صفحات الموقع

- `index.html`: الرئيسية، وفيها أقرب 8 عروض للانتهاء وزرار "اعرض كل العروض".
- `offers.html`: صفحة كل العروض (بحث، وتصنيفات، وترتيب، والأقرب ليّا، و"عرض المزيد" 12 بـ 12).
  **الصفحة دي بتتولّد** من `index.html` + `pages/offers.main.html` بالأمر `node tools/build-pages.mjs`، فبعد أي تعديل
  في الهيدر أو النوافذ عدّل `index.html` بس وشغّل الأمر. والـ CI بيتأكد إنها متحدّثة.
- `credits.html`: مصادر الصور وتراخيصها (Unsplash و Wikimedia Commons).
- القوائم المنسدلة كلها بتتصمّم أوتوماتيك بـ `select.js`، والـ `<select>` الأصلي بيفضل موجود ومخفي، فأي كود بيقرأ قيمته شغال زي ما هو.

## تنبيه أمانة

كل بيانات التدريب **محاكاة** لحد ما تتجمع بيانات بيع فعلية. الأرقام بتثبت إن الطريقة شغالة، ومش وعد بدقة معيّنة في السوق.
الموقع بيقول كده للتاجر جوه لوحته، وإعادة التدريب على البيانات الحقيقية هي أهم خطوة جاية.

</div>
