// بيولّد من supabase/catalog/items.json + snapshot.json:
//   1) supabase/fill_offers_ar.sql : أسماء عربي + أسعار واقعية + صور + مواعيد انتهاء متنوعة (بيتشغّل مرة في Supabase SQL Editor، وآمن لو اتعاد)
//   2) web/preview-catalog.js      : نفس البيانات كمعاينة محلية لحد ما الـ SQL يتشغّل (بيشتغل على localhost بس)
//   3) web/credits.html            : مصادر الصور وتراخيصها
//   node tools/build-catalog.mjs
import { readFileSync, writeFileSync } from "node:fs";

const src = JSON.parse(readFileSync("supabase/catalog/items.json", "utf8"));
const snapshot = JSON.parse(readFileSync("supabase/catalog/snapshot.json", "utf8"));

const url = ref => {
  const [kind, id] = [ref.slice(0, 1), ref.slice(2)];
  return src.images[kind].replace("{id}", id);
};
const sql = s => `'${String(s).replace(/'/g, "''")}'`;

// خصم ثابت لكل عرض (25%..53%) ووقت انتهاء من 3 لـ 122 ساعة، محسوبين من رقم العرض عشان النتيجة ثابتة
const discountOf = id => [0.25, 0.32, 0.39, 0.46, 0.53][(id * 13) % 5];
const hoursOf = id => ((id * 37) % 120) + 3;
// السعر بيتغيّر ±10% بين المحلات عشان العروض المتكررة ما تبقاش نسخة واحدة
const priceOf = (base, id) => Math.round(base * (0.9 + ((id * 7) % 5) * 0.05));

const rows = [];
const imgCount = {};
for (const p of snapshot) {
  const item = src.items[p.product_name];
  if (item) {
    const n = imgCount[p.product_name] = (imgCount[p.product_name] ?? -1) + 1;
    const original = priceOf(item.price, p.product_id);
    const discounted = Math.round(original * (1 - discountOf(p.product_id)));
    rows.push({ id: p.product_id, from: p.product_name, name: item.ar, desc: item.desc, original, discounted,
      hours: hoursOf(p.product_id), image: url(item.img[n % item.img.length]) });
  } else if (src.extra_images[p.product_name]) {
    rows.push({ id: p.product_id, imageOnly: true, image: url(src.extra_images[p.product_name]) });
  }
}

// ---------- SQL ----------
const updates = rows.filter(r => !r.imageOnly).map(r =>
  `update public.products set product_name = ${sql(r.name)}, description = ${sql(r.desc)},
  original_price = ${r.original}, discounted_price = ${r.discounted}, status = 'Available',
  expiry_datetime = now() + interval '${r.hours} hours', pickup_deadline = now() + interval '${r.hours} hours' - interval '30 minutes'
where product_id = ${r.id} and product_name in (${sql(r.from)}, ${sql(r.name)});`).join("\n");

const ids = rows.map(r => r.id).join(", ");
const images = rows.map(r => `(${r.id}, ${sql(r.image)})`).join(",\n  ");

const sqlText = `-- =====================================================================
-- Food Rescue: عروض بالعربي + صور حقيقية + أسعار واقعية
-- اتولّد أوتوماتيك من supabase/catalog/items.json بـ tools/build-catalog.mjs (ما تعدّلش هنا)
--
-- إزاي تشغّله: Supabase ← SQL Editor ← الصق الملف كله ← Run.
-- آمن لو اتشغّل أكتر من مرة: كل مرة بيجدّد مواعيد الانتهاء (من 3 ساعات لـ 5 أيام من وقت التشغيل)،
-- فشغّله تاني قبل أي عرض تقديمي عشان العروض ترجع "متاحة" والعدّادات تشتغل.
-- بيعدّل ${rows.filter(r => !r.imageOnly).length} عرض تجريبي بس (بالرقم والاسم القديم أو الجديد)، وما بيلمسش أي عرض تاني.
-- =====================================================================

begin;

-- 1) الأسماء والوصف والأسعار ومواعيد الانتهاء
${updates}

-- 2) الصور: بنشيل صور الـ placeholder القديمة، وبنضيف صورة حقيقية لأي عرض ملوش صورة
delete from public.product_images
where product_id in (${ids})
  and (image_url like 'https://placehold.co/%' or image_url like 'https://via.placeholder.com/%');

insert into public.product_images (product_id, image_url, is_primary)
select v.product_id, v.image_url, true
from (values
  ${images}
) as v(product_id, image_url)
where not exists (select 1 from public.product_images i where i.product_id = v.product_id);

-- 3) الزوار لازم يقدروا يقروا روابط الصور (لو الجدول عليه RLS). سياسة قراءة بس، ما بتسمحش بأي تعديل.
drop policy if exists "Public can read product images" on public.product_images;
create policy "Public can read product images" on public.product_images for select using (true);

commit;

-- للتأكد بعد التشغيل:
-- select p.product_id, p.product_name, p.discounted_price, p.expiry_datetime, i.image_url
-- from public.products p left join public.product_images i on i.product_id = p.product_id
-- where p.product_id in (${ids}) order by p.product_id;
`;
writeFileSync("supabase/fill_offers_ar.sql", sqlText);

// ---------- المعاينة المحلية ----------
const preview = {};
rows.forEach(r => {
  preview[r.id] = r.imageOnly ? { image: r.image } : { from: r.from, name: r.name, desc: r.desc, original: r.original, discounted: r.discounted, hours: r.hours, image: r.image };
});
writeFileSync("web/preview-catalog.js", `// اتولّد أوتوماتيك بـ tools/build-catalog.mjs. معاينة محلية بس (localhost):
// بتعرض الأسماء العربي والصور والأسعار الجديدة لحد ما supabase/fill_offers_ar.sql يتشغّل في القاعدة.
// بعد التشغيل، العروض بتيجي من القاعدة بالشكل ده أصلًا، والملف ده ما بيعملش حاجة.
window.FR_PREVIEW_CATALOG = ${JSON.stringify(preview)};
`);

// ---------- مصادر الصور ----------
const usedUnsplash = [...new Set(rows.map(r => r.image).filter(u => u.includes("unsplash")))].length;
const credits = src.credits.map(c => `<li><a href="${c.page}" target="_blank" rel="noopener">${c.title}</a> · ${c.author} · ${c.license}</li>`).join("\n      ");
writeFileSync("web/credits.html", `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>مصادر الصور | Food Rescue</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;800&display=swap" rel="stylesheet">
  <style>
    body{margin:0;background:#f6f7f2;color:#0b1a13;font-family:'Cairo',system-ui,sans-serif;line-height:1.9;padding:48px max(20px,calc((100% - 760px)/2))}
    a{color:#13694a} h1{font-size:30px;margin:0 0 8px} ul{padding-right:20px} .back{display:inline-block;margin-bottom:24px;font-weight:800}
  </style>
</head>
<body>
  <a class="back" href="index.html">← رجوع للموقع</a>
  <h1>مصادر الصور</h1>
  <p>صور العروض التجريبية مأخوذة من مصادر مفتوحة. الصور دي للعرض بس، وكل محل يقدر يرفع صور منتجاته الحقيقية من لوحة التاجر.</p>
  <h2>Unsplash</h2>
  <p>${usedUnsplash} صورة من <a href="https://unsplash.com" target="_blank" rel="noopener">Unsplash</a> تحت <a href="https://unsplash.com/license" target="_blank" rel="noopener">رخصة Unsplash</a> (مسموح استخدامها مجانًا).</p>
  <h2>Wikimedia Commons</h2>
  <ul>
      ${credits}
  </ul>
</body>
</html>
`);

console.log(`rows: ${rows.length} (updated ${rows.filter(r => !r.imageOnly).length}, image-only ${rows.filter(r => r.imageOnly).length}), skipped: ${snapshot.length - rows.length}`);
const missing = [...new Set(snapshot.map(p => p.product_name))].filter(n => !src.items[n] && !src.extra_images[n]);
if (missing.length) console.log("no mapping for:", missing.join(", "));
