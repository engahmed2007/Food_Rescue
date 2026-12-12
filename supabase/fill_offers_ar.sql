-- =====================================================================
-- Food Rescue: عروض بالعربي + صور حقيقية + أسعار واقعية
-- اتولّد أوتوماتيك من supabase/catalog/items.json بـ tools/build-catalog.mjs (ما تعدّلش هنا)
--
-- إزاي تشغّله: Supabase ← SQL Editor ← الصق الملف كله ← Run.
-- آمن لو اتشغّل أكتر من مرة: كل مرة بيجدّد مواعيد الانتهاء (من 3 ساعات لـ 5 أيام من وقت التشغيل)،
-- فشغّله تاني قبل أي عرض تقديمي عشان العروض ترجع "متاحة" والعدّادات تشتغل.
-- بيعدّل 68 عرض تجريبي بس (بالرقم والاسم القديم أو الجديد)، وما بيلمسش أي عرض تاني.
-- =====================================================================

begin;

-- 1) الأسماء والوصف والأسعار ومواعيد الانتهاء
update public.products set product_name = 'عيش فينو طازة (10 أرغفة)', description = 'عيش فينو طري من خبيز النهارده، فاضل من آخر الوردية.',
  original_price = 30, discounted_price = 16, status = 'Available',
  expiry_datetime = now() + interval '40 hours', pickup_deadline = now() + interval '40 hours' - interval '30 minutes'
where product_id = 1 and product_name in ('Fresh Bread', 'عيش فينو طازة (10 أرغفة)');
update public.products set product_name = 'لبن كامل الدسم (1 لتر)', description = 'لبن طازة تاريخه قرّب، لازم يتشرب خلال يومين.',
  original_price = 50, discounted_price = 34, status = 'Available',
  expiry_datetime = now() + interval '77 hours', pickup_deadline = now() + interval '77 hours' - interval '30 minutes'
where product_id = 2 and product_name in ('Milk Pack', 'لبن كامل الدسم (1 لتر)');
update public.products set product_name = 'طماطم بلدي (1 كيلو)', description = 'طماطم حمرا طازة من السوق المحلي.',
  original_price = 24, discounted_price = 11, status = 'Available',
  expiry_datetime = now() + interval '114 hours', pickup_deadline = now() + interval '114 hours' - interval '30 minutes'
where product_id = 3 and product_name in ('Fresh Tomatoes', 'طماطم بلدي (1 كيلو)');
update public.products set product_name = 'تفاح أحمر (1 كيلو)', description = 'تفاح أحمر مقرمش، مقاسات مختلفة بنفس الطعم.',
  original_price = 95, discounted_price = 58, status = 'Available',
  expiry_datetime = now() + interval '31 hours', pickup_deadline = now() + interval '31 hours' - interval '30 minutes'
where product_id = 4 and product_name in ('Fresh Apples', 'تفاح أحمر (1 كيلو)');
update public.products set product_name = 'عيش بلدي (كيس 10 أرغفة)', description = 'عيش بلدي سخن من الفرن، أحسن من إنه يترمي آخر اليوم.',
  original_price = 14, discounted_price = 11, status = 'Available',
  expiry_datetime = now() + interval '68 hours', pickup_deadline = now() + interval '68 hours' - interval '30 minutes'
where product_id = 5 and product_name in ('Baladi Bread Pack', 'عيش بلدي (كيس 10 أرغفة)');
update public.products set product_name = 'طماطم بلدي (1 كيلو)', description = 'طماطم حمرا طازة، شكلها مش مثالي بس طعمها ممتاز.',
  original_price = 25, discounted_price = 14, status = 'Available',
  expiry_datetime = now() + interval '105 hours', pickup_deadline = now() + interval '105 hours' - interval '30 minutes'
where product_id = 6 and product_name in ('Tomatoes 1kg', 'طماطم بلدي (1 كيلو)');
update public.products set product_name = 'زبادي (علبة 6 قطع)', description = 'زبادي طبيعي، تاريخه قرّب بس حالته ممتازة.',
  original_price = 57, discounted_price = 27, status = 'Available',
  expiry_datetime = now() + interval '59 hours', pickup_deadline = now() + interval '59 hours' - interval '30 minutes'
where product_id = 8 and product_name in ('Yogurt Pack', 'زبادي (علبة 6 قطع)');
update public.products set product_name = 'خيار بلدي (1 كيلو)', description = 'خيار بلدي مقرمش، فاضل من توريد امبارح.',
  original_price = 27, discounted_price = 20, status = 'Available',
  expiry_datetime = now() + interval '13 hours', pickup_deadline = now() + interval '13 hours' - interval '30 minutes'
where product_id = 10 and product_name in ('Cucumbers 1kg', 'خيار بلدي (1 كيلو)');
update public.products set product_name = 'موز بلدي (1 كيلو)', description = 'موز مستوي ومسكّر، مثالي للأكل أو العصير.',
  original_price = 40, discounted_price = 22, status = 'Available',
  expiry_datetime = now() + interval '50 hours', pickup_deadline = now() + interval '50 hours' - interval '30 minutes'
where product_id = 11 and product_name in ('Bananas 1kg', 'موز بلدي (1 كيلو)');
update public.products set product_name = 'جبنة بيضا (نص كيلو)', description = 'جبنة بيضا طرية من إنتاج الأسبوع.',
  original_price = 77, discounted_price = 52, status = 'Available',
  expiry_datetime = now() + interval '87 hours', pickup_deadline = now() + interval '87 hours' - interval '30 minutes'
where product_id = 12 and product_name in ('White Cheese 500g', 'جبنة بيضا (نص كيلو)');
update public.products set product_name = 'قطع كيك شوكولاتة (4 قطع)', description = 'كيك شوكولاتة بالكريمة، فاضل من عرض النهارده.',
  original_price = 114, discounted_price = 54, status = 'Available',
  expiry_datetime = now() + interval '4 hours', pickup_deadline = now() + interval '4 hours' - interval '30 minutes'
where product_id = 13 and product_name in ('Cake Slice Pack', 'قطع كيك شوكولاتة (4 قطع)');
update public.products set product_name = 'بطاطس (2 كيلو)', description = 'بطاطس نضيفة للطبيخ والقلي.',
  original_price = 42, discounted_price = 26, status = 'Available',
  expiry_datetime = now() + interval '41 hours', pickup_deadline = now() + interval '41 hours' - interval '30 minutes'
where product_id = 14 and product_name in ('Potatoes 2kg', 'بطاطس (2 كيلو)');
update public.products set product_name = 'برتقال بلدي (2 كيلو)', description = 'برتقال عصير من الموسم.',
  original_price = 45, discounted_price = 34, status = 'Available',
  expiry_datetime = now() + interval '78 hours', pickup_deadline = now() + interval '78 hours' - interval '30 minutes'
where product_id = 15 and product_name in ('Oranges 2kg', 'برتقال بلدي (2 كيلو)');
update public.products set product_name = 'لبنة (نص كيلو)', description = 'لبنة كريمي بالنعناع، تتاكل خلال يومين.',
  original_price = 80, discounted_price = 43, status = 'Available',
  expiry_datetime = now() + interval '115 hours', pickup_deadline = now() + interval '115 hours' - interval '30 minutes'
where product_id = 16 and product_name in ('Labneh 500g', 'لبنة (نص كيلو)');
update public.products set product_name = 'علبة سلطة خضرا مشكلة', description = 'خضار مقطّع ومغسول جاهز، اتجهّز النهارده.',
  original_price = 43, discounted_price = 20, status = 'Available',
  expiry_datetime = now() + interval '69 hours', pickup_deadline = now() + interval '69 hours' - interval '30 minutes'
where product_id = 18 and product_name in ('Mixed Salad Pack', 'علبة سلطة خضرا مشكلة');
update public.products set product_name = 'جبنة كريمي (علبة)', description = 'جبنة كريمي للفطار والسندوتشات.',
  original_price = 50, discounted_price = 38, status = 'Available',
  expiry_datetime = now() + interval '23 hours', pickup_deadline = now() + interval '23 hours' - interval '30 minutes'
where product_id = 20 and product_name in ('Cream Cheese', 'جبنة كريمي (علبة)');
update public.products set product_name = 'صينية بسبوسة بالمكسرات', description = 'بسبوسة بالسمن والمكسرات، صينية كاملة بسعر أقل.',
  original_price = 150, discounted_price = 81, status = 'Available',
  expiry_datetime = now() + interval '60 hours', pickup_deadline = now() + interval '60 hours' - interval '30 minutes'
where product_id = 21 and product_name in ('Basbousa Tray', 'صينية بسبوسة بالمكسرات');
update public.products set product_name = 'جزر (1 كيلو)', description = 'جزر طازة، ينفع للسلطة والعصير والطبيخ.',
  original_price = 28, discounted_price = 19, status = 'Available',
  expiry_datetime = now() + interval '97 hours', pickup_deadline = now() + interval '97 hours' - interval '30 minutes'
where product_id = 22 and product_name in ('Carrots 1kg', 'جزر (1 كيلو)');
update public.products set product_name = 'مانجة (1 كيلو)', description = 'مانجة مستوية، لازم تتاكل خلال يومين.',
  original_price = 76, discounted_price = 36, status = 'Available',
  expiry_datetime = now() + interval '14 hours', pickup_deadline = now() + interval '14 hours' - interval '30 minutes'
where product_id = 23 and product_name in ('Mangoes 1kg', 'مانجة (1 كيلو)');
update public.products set product_name = 'زبدة (250 جرام)', description = 'زبدة طبيعي للخبيز والطبخ.',
  original_price = 95, discounted_price = 58, status = 'Available',
  expiry_datetime = now() + interval '51 hours', pickup_deadline = now() + interval '51 hours' - interval '30 minutes'
where product_id = 24 and product_name in ('Butter 250g', 'زبدة (250 جرام)');
update public.products set product_name = 'عيش كايزر (6 قطع)', description = 'عيش كايزر مقرمش من بره وطري من جوه، مناسب للسندوتشات.',
  original_price = 41, discounted_price = 31, status = 'Available',
  expiry_datetime = now() + interval '88 hours', pickup_deadline = now() + interval '88 hours' - interval '30 minutes'
where product_id = 25 and product_name in ('Kaiser Rolls', 'عيش كايزر (6 قطع)');
update public.products set product_name = 'كوسة (1 كيلو)', description = 'كوسة طازة للمحشي أو الصينية.',
  original_price = 35, discounted_price = 19, status = 'Available',
  expiry_datetime = now() + interval '5 hours', pickup_deadline = now() + interval '5 hours' - interval '30 minutes'
where product_id = 26 and product_name in ('Zucchini 1kg', 'كوسة (1 كيلو)');
update public.products set product_name = 'لبن كامل الدسم (1 لتر)', description = 'لبن طازة تاريخه قرّب، لازم يتشرب خلال يومين.',
  original_price = 43, discounted_price = 20, status = 'Available',
  expiry_datetime = now() + interval '79 hours', pickup_deadline = now() + interval '79 hours' - interval '30 minutes'
where product_id = 28 and product_name in ('Milk 1L', 'لبن كامل الدسم (1 لتر)');
update public.products set product_name = 'طماطم بلدي (1 كيلو)', description = 'طماطم حمرا طازة، شكلها مش مثالي بس طعمها ممتاز.',
  original_price = 23, discounted_price = 17, status = 'Available',
  expiry_datetime = now() + interval '33 hours', pickup_deadline = now() + interval '33 hours' - interval '30 minutes'
where product_id = 30 and product_name in ('Tomatoes 1kg', 'طماطم بلدي (1 كيلو)');
update public.products set product_name = 'تفاح أحمر (1 كيلو)', description = 'تفاح أحمر مقرمش، مقاسات مختلفة بنفس الطعم.',
  original_price = 90, discounted_price = 49, status = 'Available',
  expiry_datetime = now() + interval '70 hours', pickup_deadline = now() + interval '70 hours' - interval '30 minutes'
where product_id = 31 and product_name in ('Apples 1kg', 'تفاح أحمر (1 كيلو)');
update public.products set product_name = 'زبادي (علبة 6 قطع)', description = 'زبادي طبيعي، تاريخه قرّب بس حالته ممتازة.',
  original_price = 66, discounted_price = 45, status = 'Available',
  expiry_datetime = now() + interval '107 hours', pickup_deadline = now() + interval '107 hours' - interval '30 minutes'
where product_id = 32 and product_name in ('Yogurt Pack', 'زبادي (علبة 6 قطع)');
update public.products set product_name = 'علبة كرواسون زبدة (6 قطع)', description = 'كرواسون بالزبدة الفرنساوي من إنتاج الصبح.',
  original_price = 114, discounted_price = 54, status = 'Available',
  expiry_datetime = now() + interval '24 hours', pickup_deadline = now() + interval '24 hours' - interval '30 minutes'
where product_id = 33 and product_name in ('Croissant Box', 'علبة كرواسون زبدة (6 قطع)');
update public.products set product_name = 'خيار بلدي (1 كيلو)', description = 'خيار بلدي مقرمش، فاضل من توريد امبارح.',
  original_price = 32, discounted_price = 20, status = 'Available',
  expiry_datetime = now() + interval '61 hours', pickup_deadline = now() + interval '61 hours' - interval '30 minutes'
where product_id = 34 and product_name in ('Cucumbers 1kg', 'خيار بلدي (1 كيلو)');
update public.products set product_name = 'موز بلدي (1 كيلو)', description = 'موز مستوي ومسكّر، مثالي للأكل أو العصير.',
  original_price = 36, discounted_price = 27, status = 'Available',
  expiry_datetime = now() + interval '98 hours', pickup_deadline = now() + interval '98 hours' - interval '30 minutes'
where product_id = 35 and product_name in ('Bananas 1kg', 'موز بلدي (1 كيلو)');
update public.products set product_name = 'جبنة بيضا (نص كيلو)', description = 'جبنة بيضا طرية من إنتاج الأسبوع.',
  original_price = 70, discounted_price = 38, status = 'Available',
  expiry_datetime = now() + interval '15 hours', pickup_deadline = now() + interval '15 hours' - interval '30 minutes'
where product_id = 36 and product_name in ('White Cheese 500g', 'جبنة بيضا (نص كيلو)');
update public.products set product_name = 'بطاطس (2 كيلو)', description = 'بطاطس نضيفة للطبيخ والقلي.',
  original_price = 38, discounted_price = 18, status = 'Available',
  expiry_datetime = now() + interval '89 hours', pickup_deadline = now() + interval '89 hours' - interval '30 minutes'
where product_id = 38 and product_name in ('Potatoes 2kg', 'بطاطس (2 كيلو)');
update public.products set product_name = 'لبنة (نص كيلو)', description = 'لبنة كريمي بالنعناع، تتاكل خلال يومين.',
  original_price = 72, discounted_price = 54, status = 'Available',
  expiry_datetime = now() + interval '43 hours', pickup_deadline = now() + interval '43 hours' - interval '30 minutes'
where product_id = 40 and product_name in ('Labneh 500g', 'لبنة (نص كيلو)');
update public.products set product_name = 'فطير مشلتت بالسمن البلدي', description = 'فطير مشلتت طبقات بالسمن البلدي، يتسخّن ويتاكل بالعسل أو الجبنة.',
  original_price = 140, discounted_price = 76, status = 'Available',
  expiry_datetime = now() + interval '80 hours', pickup_deadline = now() + interval '80 hours' - interval '30 minutes'
where product_id = 41 and product_name in ('Feteer Meshaltet', 'فطير مشلتت بالسمن البلدي');
update public.products set product_name = 'علبة سلطة خضرا مشكلة', description = 'خضار مقطّع ومغسول جاهز، اتجهّز النهارده.',
  original_price = 50, discounted_price = 34, status = 'Available',
  expiry_datetime = now() + interval '117 hours', pickup_deadline = now() + interval '117 hours' - interval '30 minutes'
where product_id = 42 and product_name in ('Mixed Salad Pack', 'علبة سلطة خضرا مشكلة');
update public.products set product_name = 'عنب (نص كيلو)', description = 'عنب طازة متغسّل وجاهز.',
  original_price = 43, discounted_price = 20, status = 'Available',
  expiry_datetime = now() + interval '34 hours', pickup_deadline = now() + interval '34 hours' - interval '30 minutes'
where product_id = 43 and product_name in ('Grapes 500g', 'عنب (نص كيلو)');
update public.products set product_name = 'جبنة كريمي (علبة)', description = 'جبنة كريمي للفطار والسندوتشات.',
  original_price = 58, discounted_price = 35, status = 'Available',
  expiry_datetime = now() + interval '71 hours', pickup_deadline = now() + interval '71 hours' - interval '30 minutes'
where product_id = 44 and product_name in ('Cream Cheese', 'جبنة كريمي (علبة)');
update public.products set product_name = 'صينية بسبوسة بالمكسرات', description = 'بسبوسة بالسمن والمكسرات، صينية كاملة بسعر أقل.',
  original_price = 135, discounted_price = 101, status = 'Available',
  expiry_datetime = now() + interval '108 hours', pickup_deadline = now() + interval '108 hours' - interval '30 minutes'
where product_id = 45 and product_name in ('Basbousa Tray', 'صينية بسبوسة بالمكسرات');
update public.products set product_name = 'جزر (1 كيلو)', description = 'جزر طازة، ينفع للسلطة والعصير والطبيخ.',
  original_price = 25, discounted_price = 14, status = 'Available',
  expiry_datetime = now() + interval '25 hours', pickup_deadline = now() + interval '25 hours' - interval '30 minutes'
where product_id = 46 and product_name in ('Carrots 1kg', 'جزر (1 كيلو)');
update public.products set product_name = 'زبدة (250 جرام)', description = 'زبدة طبيعي للخبيز والطبخ.',
  original_price = 86, discounted_price = 40, status = 'Available',
  expiry_datetime = now() + interval '99 hours', pickup_deadline = now() + interval '99 hours' - interval '30 minutes'
where product_id = 48 and product_name in ('Butter 250g', 'زبدة (250 جرام)');
update public.products set product_name = 'كوسة (1 كيلو)', description = 'كوسة طازة للمحشي أو الصينية.',
  original_price = 32, discounted_price = 24, status = 'Available',
  expiry_datetime = now() + interval '53 hours', pickup_deadline = now() + interval '53 hours' - interval '30 minutes'
where product_id = 50 and product_name in ('Zucchini 1kg', 'كوسة (1 كيلو)');
update public.products set product_name = 'علبة فراولة', description = 'فراولة طازة من توريد الصبح.',
  original_price = 60, discounted_price = 32, status = 'Available',
  expiry_datetime = now() + interval '90 hours', pickup_deadline = now() + interval '90 hours' - interval '30 minutes'
where product_id = 51 and product_name in ('Strawberry Box', 'علبة فراولة');
update public.products set product_name = 'لبن كامل الدسم (1 لتر)', description = 'لبن طازة تاريخه قرّب، لازم يتشرب خلال يومين.',
  original_price = 50, discounted_price = 34, status = 'Available',
  expiry_datetime = now() + interval '7 hours', pickup_deadline = now() + interval '7 hours' - interval '30 minutes'
where product_id = 52 and product_name in ('Milk 1L', 'لبن كامل الدسم (1 لتر)');
update public.products set product_name = 'عيش بلدي (كيس 10 أرغفة)', description = 'عيش بلدي سخن من الفرن، أحسن من إنه يترمي آخر اليوم.',
  original_price = 14, discounted_price = 7, status = 'Available',
  expiry_datetime = now() + interval '44 hours', pickup_deadline = now() + interval '44 hours' - interval '30 minutes'
where product_id = 53 and product_name in ('Baladi Bread Pack', 'عيش بلدي (كيس 10 أرغفة)');
update public.products set product_name = 'طماطم بلدي (1 كيلو)', description = 'طماطم حمرا طازة، شكلها مش مثالي بس طعمها ممتاز.',
  original_price = 26, discounted_price = 16, status = 'Available',
  expiry_datetime = now() + interval '81 hours', pickup_deadline = now() + interval '81 hours' - interval '30 minutes'
where product_id = 54 and product_name in ('Tomatoes 1kg', 'طماطم بلدي (1 كيلو)');
update public.products set product_name = 'تفاح أحمر (1 كيلو)', description = 'تفاح أحمر مقرمش، مقاسات مختلفة بنفس الطعم.',
  original_price = 81, discounted_price = 61, status = 'Available',
  expiry_datetime = now() + interval '118 hours', pickup_deadline = now() + interval '118 hours' - interval '30 minutes'
where product_id = 55 and product_name in ('Apples 1kg', 'تفاح أحمر (1 كيلو)');
update public.products set product_name = 'زبادي (علبة 6 قطع)', description = 'زبادي طبيعي، تاريخه قرّب بس حالته ممتازة.',
  original_price = 60, discounted_price = 32, status = 'Available',
  expiry_datetime = now() + interval '35 hours', pickup_deadline = now() + interval '35 hours' - interval '30 minutes'
where product_id = 56 and product_name in ('Yogurt Pack', 'زبادي (علبة 6 قطع)');
update public.products set product_name = 'خيار بلدي (1 كيلو)', description = 'خيار بلدي مقرمش، فاضل من توريد امبارح.',
  original_price = 29, discounted_price = 14, status = 'Available',
  expiry_datetime = now() + interval '109 hours', pickup_deadline = now() + interval '109 hours' - interval '30 minutes'
where product_id = 58 and product_name in ('Cucumbers 1kg', 'خيار بلدي (1 كيلو)');
update public.products set product_name = 'جبنة بيضا (نص كيلو)', description = 'جبنة بيضا طرية من إنتاج الأسبوع.',
  original_price = 63, discounted_price = 47, status = 'Available',
  expiry_datetime = now() + interval '63 hours', pickup_deadline = now() + interval '63 hours' - interval '30 minutes'
where product_id = 60 and product_name in ('White Cheese 500g', 'جبنة بيضا (نص كيلو)');
update public.products set product_name = 'قطع كيك شوكولاتة (4 قطع)', description = 'كيك شوكولاتة بالكريمة، فاضل من عرض النهارده.',
  original_price = 120, discounted_price = 65, status = 'Available',
  expiry_datetime = now() + interval '100 hours', pickup_deadline = now() + interval '100 hours' - interval '30 minutes'
where product_id = 61 and product_name in ('Cake Slice Pack', 'قطع كيك شوكولاتة (4 قطع)');
update public.products set product_name = 'بطاطس (2 كيلو)', description = 'بطاطس نضيفة للطبيخ والقلي.',
  original_price = 44, discounted_price = 30, status = 'Available',
  expiry_datetime = now() + interval '17 hours', pickup_deadline = now() + interval '17 hours' - interval '30 minutes'
where product_id = 62 and product_name in ('Potatoes 2kg', 'بطاطس (2 كيلو)');
update public.products set product_name = 'برتقال بلدي (2 كيلو)', description = 'برتقال عصير من الموسم.',
  original_price = 48, discounted_price = 23, status = 'Available',
  expiry_datetime = now() + interval '54 hours', pickup_deadline = now() + interval '54 hours' - interval '30 minutes'
where product_id = 63 and product_name in ('Oranges 2kg', 'برتقال بلدي (2 كيلو)');
update public.products set product_name = 'لبنة (نص كيلو)', description = 'لبنة كريمي بالنعناع، تتاكل خلال يومين.',
  original_price = 84, discounted_price = 51, status = 'Available',
  expiry_datetime = now() + interval '91 hours', pickup_deadline = now() + interval '91 hours' - interval '30 minutes'
where product_id = 64 and product_name in ('Labneh 500g', 'لبنة (نص كيلو)');
update public.products set product_name = 'فطير مشلتت بالسمن البلدي', description = 'فطير مشلتت طبقات بالسمن البلدي، يتسخّن ويتاكل بالعسل أو الجبنة.',
  original_price = 126, discounted_price = 95, status = 'Available',
  expiry_datetime = now() + interval '8 hours', pickup_deadline = now() + interval '8 hours' - interval '30 minutes'
where product_id = 65 and product_name in ('Feteer Meshaltet', 'فطير مشلتت بالسمن البلدي');
update public.products set product_name = 'علبة سلطة خضرا مشكلة', description = 'خضار مقطّع ومغسول جاهز، اتجهّز النهارده.',
  original_price = 45, discounted_price = 24, status = 'Available',
  expiry_datetime = now() + interval '45 hours', pickup_deadline = now() + interval '45 hours' - interval '30 minutes'
where product_id = 66 and product_name in ('Mixed Salad Pack', 'علبة سلطة خضرا مشكلة');
update public.products set product_name = 'جبنة كريمي (علبة)', description = 'جبنة كريمي للفطار والسندوتشات.',
  original_price = 52, discounted_price = 24, status = 'Available',
  expiry_datetime = now() + interval '119 hours', pickup_deadline = now() + interval '119 hours' - interval '30 minutes'
where product_id = 68 and product_name in ('Cream Cheese', 'جبنة كريمي (علبة)');
update public.products set product_name = 'جزر (1 كيلو)', description = 'جزر طازة، ينفع للسلطة والعصير والطبيخ.',
  original_price = 23, discounted_price = 17, status = 'Available',
  expiry_datetime = now() + interval '73 hours', pickup_deadline = now() + interval '73 hours' - interval '30 minutes'
where product_id = 70 and product_name in ('Carrots 1kg', 'جزر (1 كيلو)');
update public.products set product_name = 'مانجة (1 كيلو)', description = 'مانجة مستوية، لازم تتاكل خلال يومين.',
  original_price = 80, discounted_price = 43, status = 'Available',
  expiry_datetime = now() + interval '110 hours', pickup_deadline = now() + interval '110 hours' - interval '30 minutes'
where product_id = 71 and product_name in ('Mangoes 1kg', 'مانجة (1 كيلو)');
update public.products set product_name = 'زبدة (250 جرام)', description = 'زبدة طبيعي للخبيز والطبخ.',
  original_price = 99, discounted_price = 67, status = 'Available',
  expiry_datetime = now() + interval '27 hours', pickup_deadline = now() + interval '27 hours' - interval '30 minutes'
where product_id = 72 and product_name in ('Butter 250g', 'زبدة (250 جرام)');
update public.products set product_name = 'عيش كايزر (6 قطع)', description = 'عيش كايزر مقرمش من بره وطري من جوه، مناسب للسندوتشات.',
  original_price = 43, discounted_price = 20, status = 'Available',
  expiry_datetime = now() + interval '64 hours', pickup_deadline = now() + interval '64 hours' - interval '30 minutes'
where product_id = 73 and product_name in ('Kaiser Rolls', 'عيش كايزر (6 قطع)');
update public.products set product_name = 'كوسة (1 كيلو)', description = 'كوسة طازة للمحشي أو الصينية.',
  original_price = 37, discounted_price = 23, status = 'Available',
  expiry_datetime = now() + interval '101 hours', pickup_deadline = now() + interval '101 hours' - interval '30 minutes'
where product_id = 74 and product_name in ('Zucchini 1kg', 'كوسة (1 كيلو)');
update public.products set product_name = 'علبة فراولة', description = 'فراولة طازة من توريد الصبح.',
  original_price = 54, discounted_price = 41, status = 'Available',
  expiry_datetime = now() + interval '18 hours', pickup_deadline = now() + interval '18 hours' - interval '30 minutes'
where product_id = 75 and product_name in ('Strawberry Box', 'علبة فراولة');
update public.products set product_name = 'لبن كامل الدسم (1 لتر)', description = 'لبن طازة تاريخه قرّب، لازم يتشرب خلال يومين.',
  original_price = 45, discounted_price = 24, status = 'Available',
  expiry_datetime = now() + interval '55 hours', pickup_deadline = now() + interval '55 hours' - interval '30 minutes'
where product_id = 76 and product_name in ('Milk 1L', 'لبن كامل الدسم (1 لتر)');
update public.products set product_name = 'طماطم بلدي (1 كيلو)', description = 'طماطم حمرا طازة، شكلها مش مثالي بس طعمها ممتاز.',
  original_price = 24, discounted_price = 11, status = 'Available',
  expiry_datetime = now() + interval '9 hours', pickup_deadline = now() + interval '9 hours' - interval '30 minutes'
where product_id = 78 and product_name in ('Tomatoes 1kg', 'طماطم بلدي (1 كيلو)');
update public.products set product_name = 'زبادي (علبة 6 قطع)', description = 'زبادي طبيعي، تاريخه قرّب بس حالته ممتازة.',
  original_price = 54, discounted_price = 41, status = 'Available',
  expiry_datetime = now() + interval '83 hours', pickup_deadline = now() + interval '83 hours' - interval '30 minutes'
where product_id = 80 and product_name in ('Yogurt Pack', 'زبادي (علبة 6 قطع)');
update public.products set product_name = 'علبة كرواسون زبدة (6 قطع)', description = 'كرواسون بالزبدة الفرنساوي من إنتاج الصبح.',
  original_price = 120, discounted_price = 65, status = 'Available',
  expiry_datetime = now() + interval '120 hours', pickup_deadline = now() + interval '120 hours' - interval '30 minutes'
where product_id = 81 and product_name in ('Croissant Box', 'علبة كرواسون زبدة (6 قطع)');
update public.products set product_name = 'خيار بلدي (1 كيلو)', description = 'خيار بلدي مقرمش، فاضل من توريد امبارح.',
  original_price = 33, discounted_price = 22, status = 'Available',
  expiry_datetime = now() + interval '37 hours', pickup_deadline = now() + interval '37 hours' - interval '30 minutes'
where product_id = 82 and product_name in ('Cucumbers 1kg', 'خيار بلدي (1 كيلو)');
update public.products set product_name = 'موز بلدي (1 كيلو)', description = 'موز مستوي ومسكّر، مثالي للأكل أو العصير.',
  original_price = 38, discounted_price = 18, status = 'Available',
  expiry_datetime = now() + interval '74 hours', pickup_deadline = now() + interval '74 hours' - interval '30 minutes'
where product_id = 83 and product_name in ('Bananas 1kg', 'موز بلدي (1 كيلو)');
update public.products set product_name = 'جبنة بيضا (نص كيلو)', description = 'جبنة بيضا طرية من إنتاج الأسبوع.',
  original_price = 74, discounted_price = 45, status = 'Available',
  expiry_datetime = now() + interval '111 hours', pickup_deadline = now() + interval '111 hours' - interval '30 minutes'
where product_id = 84 and product_name in ('White Cheese 500g', 'جبنة بيضا (نص كيلو)');

-- 2) الصور: بنشيل صور الـ placeholder القديمة، وبنضيف صورة حقيقية لأي عرض ملوش صورة
delete from public.product_images
where product_id in (1, 2, 3, 4, 5, 6, 8, 10, 11, 12, 13, 14, 15, 16, 18, 20, 21, 22, 23, 24, 25, 26, 28, 30, 31, 32, 33, 34, 35, 36, 38, 40, 41, 42, 43, 44, 45, 46, 48, 50, 51, 52, 53, 54, 55, 56, 58, 60, 61, 62, 63, 64, 65, 66, 68, 70, 71, 72, 73, 74, 75, 76, 78, 80, 81, 82, 83, 84, 87)
  and (image_url like 'https://placehold.co/%' or image_url like 'https://via.placeholder.com/%');

insert into public.product_images (product_id, image_url, is_primary)
select v.product_id, v.image_url, true
from (values
  (1, 'https://images.unsplash.com/photo-1549931319-a545dcf3bc73?auto=format&fit=crop&w=900&q=72'),
  (2, 'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=900&q=72'),
  (3, 'https://images.unsplash.com/photo-1546094096-0df4bcaaa337?auto=format&fit=crop&w=900&q=72'),
  (4, 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=900&q=72'),
  (5, 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f2/Breakfast_in_Cairo.jpg/960px-Breakfast_in_Cairo.jpg'),
  (6, 'https://images.unsplash.com/photo-1561136594-7f68413baa99?auto=format&fit=crop&w=900&q=72'),
  (8, 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=900&q=72'),
  (10, 'https://images.unsplash.com/photo-1449300079323-02e209d9d3a6?auto=format&fit=crop&w=900&q=72'),
  (11, 'https://images.unsplash.com/photo-1603833665858-e61d17a86224?auto=format&fit=crop&w=900&q=72'),
  (12, 'https://images.unsplash.com/photo-1559561853-08451507cbe7?auto=format&fit=crop&w=900&q=72'),
  (13, 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=900&q=72'),
  (14, 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=900&q=72'),
  (15, 'https://images.unsplash.com/photo-1582979512210-99b6a53386f9?auto=format&fit=crop&w=900&q=72'),
  (16, 'https://images.unsplash.com/photo-1571212515416-fef01fc43637?auto=format&fit=crop&w=900&q=72'),
  (18, 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=72'),
  (20, 'https://images.unsplash.com/photo-1634487359989-3e90c9432133?auto=format&fit=crop&w=900&q=72'),
  (21, 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/82/Basboosa.jpg/960px-Basboosa.jpg'),
  (22, 'https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?auto=format&fit=crop&w=900&q=72'),
  (23, 'https://images.unsplash.com/photo-1601493700631-2b16ec4b4716?auto=format&fit=crop&w=900&q=72'),
  (24, 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/84/Butter_block.JPG/960px-Butter_block.JPG'),
  (25, 'https://images.unsplash.com/photo-1608198093002-ad4e005484ec?auto=format&fit=crop&w=900&q=72'),
  (26, 'https://images.unsplash.com/photo-1563252722-6434563a985d?auto=format&fit=crop&w=900&q=72'),
  (28, 'https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=900&q=72'),
  (30, 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=900&q=72'),
  (31, 'https://images.unsplash.com/photo-1567306226416-28f0efdc88ce?auto=format&fit=crop&w=900&q=72'),
  (32, 'https://images.unsplash.com/photo-1571212515416-fef01fc43637?auto=format&fit=crop&w=900&q=72'),
  (33, 'https://images.unsplash.com/photo-1623334044303-241021148842?auto=format&fit=crop&w=900&q=72'),
  (34, 'https://images.unsplash.com/photo-1604977042946-1eecc30f269e?auto=format&fit=crop&w=900&q=72'),
  (35, 'https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?auto=format&fit=crop&w=900&q=72'),
  (36, 'https://images.unsplash.com/photo-1559561853-08451507cbe7?auto=format&fit=crop&w=900&q=72'),
  (38, 'https://images.unsplash.com/photo-1590165482129-1b8b27698780?auto=format&fit=crop&w=900&q=72'),
  (40, 'https://images.unsplash.com/photo-1571212515416-fef01fc43637?auto=format&fit=crop&w=900&q=72'),
  (41, 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/26/Egyptian-food-16.jpg/960px-Egyptian-food-16.jpg'),
  (42, 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=900&q=72'),
  (43, 'https://images.unsplash.com/photo-1596363505729-4190a9506133?auto=format&fit=crop&w=900&q=72'),
  (44, 'https://images.unsplash.com/photo-1634487359989-3e90c9432133?auto=format&fit=crop&w=900&q=72'),
  (45, 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/82/Basboosa.jpg/960px-Basboosa.jpg'),
  (46, 'https://images.unsplash.com/photo-1447175008436-054170c2e979?auto=format&fit=crop&w=900&q=72'),
  (48, 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/84/Butter_block.JPG/960px-Butter_block.JPG'),
  (50, 'https://images.unsplash.com/photo-1563252722-6434563a985d?auto=format&fit=crop&w=900&q=72'),
  (51, 'https://images.unsplash.com/photo-1464965911861-746a04b4bca6?auto=format&fit=crop&w=900&q=72'),
  (52, 'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=900&q=72'),
  (53, 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=900&q=72'),
  (54, 'https://images.unsplash.com/photo-1546094096-0df4bcaaa337?auto=format&fit=crop&w=900&q=72'),
  (55, 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=900&q=72'),
  (56, 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=900&q=72'),
  (58, 'https://images.unsplash.com/photo-1568584711271-6c929fb49b60?auto=format&fit=crop&w=900&q=72'),
  (60, 'https://images.unsplash.com/photo-1559561853-08451507cbe7?auto=format&fit=crop&w=900&q=72'),
  (61, 'https://images.unsplash.com/photo-1565958011703-44f9829ba187?auto=format&fit=crop&w=900&q=72'),
  (62, 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=900&q=72'),
  (63, 'https://images.unsplash.com/photo-1547514701-42782101795e?auto=format&fit=crop&w=900&q=72'),
  (64, 'https://images.unsplash.com/photo-1571212515416-fef01fc43637?auto=format&fit=crop&w=900&q=72'),
  (65, 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/26/Egyptian-food-16.jpg/960px-Egyptian-food-16.jpg'),
  (66, 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=72'),
  (68, 'https://images.unsplash.com/photo-1634487359989-3e90c9432133?auto=format&fit=crop&w=900&q=72'),
  (70, 'https://images.unsplash.com/photo-1445282768818-728615cc910a?auto=format&fit=crop&w=900&q=72'),
  (71, 'https://images.unsplash.com/photo-1601493700631-2b16ec4b4716?auto=format&fit=crop&w=900&q=72'),
  (72, 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/84/Butter_block.JPG/960px-Butter_block.JPG'),
  (73, 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/63/Kaiser_roll.JPG/960px-Kaiser_roll.JPG'),
  (74, 'https://images.unsplash.com/photo-1563252722-6434563a985d?auto=format&fit=crop&w=900&q=72'),
  (75, 'https://images.unsplash.com/photo-1587393855524-087f83d95bc9?auto=format&fit=crop&w=900&q=72'),
  (76, 'https://images.unsplash.com/photo-1559598467-f8b76c8155d0?auto=format&fit=crop&w=900&q=72'),
  (78, 'https://images.unsplash.com/photo-1561136594-7f68413baa99?auto=format&fit=crop&w=900&q=72'),
  (80, 'https://images.unsplash.com/photo-1571212515416-fef01fc43637?auto=format&fit=crop&w=900&q=72'),
  (81, 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=900&q=72'),
  (82, 'https://images.unsplash.com/photo-1449300079323-02e209d9d3a6?auto=format&fit=crop&w=900&q=72'),
  (83, 'https://images.unsplash.com/photo-1603833665858-e61d17a86224?auto=format&fit=crop&w=900&q=72'),
  (84, 'https://images.unsplash.com/photo-1559561853-08451507cbe7?auto=format&fit=crop&w=900&q=72'),
  (87, 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=900&q=72')
) as v(product_id, image_url)
where not exists (select 1 from public.product_images i where i.product_id = v.product_id);

-- 3) الزوار لازم يقدروا يقروا روابط الصور (لو الجدول عليه RLS). سياسة قراءة بس، ما بتسمحش بأي تعديل.
drop policy if exists "Public can read product images" on public.product_images;
create policy "Public can read product images" on public.product_images for select using (true);

commit;

-- للتأكد بعد التشغيل:
-- select p.product_id, p.product_name, p.discounted_price, p.expiry_datetime, i.image_url
-- from public.products p left join public.product_images i on i.product_id = p.product_id
-- where p.product_id in (1, 2, 3, 4, 5, 6, 8, 10, 11, 12, 13, 14, 15, 16, 18, 20, 21, 22, 23, 24, 25, 26, 28, 30, 31, 32, 33, 34, 35, 36, 38, 40, 41, 42, 43, 44, 45, 46, 48, 50, 51, 52, 53, 54, 55, 56, 58, 60, 61, 62, 63, 64, 65, 66, 68, 70, 71, 72, 73, 74, 75, 76, 78, 80, 81, 82, 83, 84, 87) order by p.product_id;
