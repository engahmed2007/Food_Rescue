
const SUPABASE_URL = "https://bwveumzokoapdsyytfrn.supabase.co";
const SUPABASE_KEY = "sb_publishable_-VyvYpfS8IRCOULDMRyE_w_P2BM9y_2";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

window.db = db;
async function loadProductsFromSupabase() {
  const { data, error } = await db
    .from("products")
    .select(`
      product_id,
      product_name,
      description,
      original_price,
      discounted_price,
      quantity_available,
      status,
      categories(category_name),
      sellers(business_name),
      product_images(image_url, is_primary)
    `)
    .eq("status", "Available")
    .gt("quantity_available", 0);

  if (error) {
    console.error("Error loading products:", error.message);
    return [];
  }

  console.log("Real products:", data);
  return data;
}

