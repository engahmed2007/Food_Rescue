-- =====================================================================
-- Food Rescue: علاقات القاعدة (جزء أحمد ممدوح)
-- إزاي تشغّله: Supabase ← SQL Editor ← الصق استعلام واحد ← Run.
-- الاستعلامين دول قراءة بس، ما بيعدّلوش أي حاجة في القاعدة.
-- =====================================================================


-- 1) كل المفاتيح الأجنبية: مين بيشاور على مين
--    child_table = الابن (فيه المفتاح) · parent_table = الأب · on_delete = إيه اللي بيحصل لو الأب اتمسح
select
  tc.table_name   as child_table,
  kcu.column_name as fk_column,
  ccu.table_name  as parent_table,
  ccu.column_name as parent_column,
  rc.delete_rule  as on_delete
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu
  on kcu.constraint_name = tc.constraint_name and kcu.table_schema = tc.table_schema
join information_schema.constraint_column_usage ccu
  on ccu.constraint_name = tc.constraint_name
join information_schema.referential_constraints rc
  on rc.constraint_name = tc.constraint_name and rc.constraint_schema = tc.table_schema
where tc.constraint_type = 'FOREIGN KEY'
  and tc.table_schema = 'public'
order by child_table, fk_column;


-- 2) آخر طلب ماشي على الجداول: طلب واحد ← طلب فرعي لكل محل ← سطر لكل منتج
--    (لو ظهر خطأ في اسم عمود، شوف اسمه الصح من نتيجة الاستعلام الأول)
select
  o.order_number,
  so.seller_order_id,
  s.business_name,
  so.fulfillment_status,
  p.product_name,
  oi.quantity,
  oi.unit_price
from public.orders o
join public.seller_orders so on so.order_id = o.order_id
join public.sellers s        on s.seller_id = so.seller_id
join public.order_items oi   on oi.seller_order_id = so.seller_order_id
join public.products p       on p.product_id = oi.product_id
where o.order_id = (select max(order_id) from public.orders)
order by so.seller_order_id, p.product_name;
