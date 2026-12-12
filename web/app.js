// نموذج واجهة تجريبي متصل بـ Supabase

let products = [];

// ================================================
// حماية الصفحة: تنظيف النصوص القادمة من قاعدة البيانات
// (اسم المنتج والبائع والتصنيف ممكن يكتبها أي بائع)
// ================================================
const PLACEHOLDER_IMAGE = "";

// الصفحة الحالية: "home" (الرئيسية) أو "offers" (صفحة كل العروض)
const PAGE = document.documentElement.dataset.page || "home";
const HOME_LIMIT = 8;     // عدد العروض في الرئيسية
const PAGE_SIZE = 12;     // عدد العروض في كل دفعة في صفحة العروض

// صورة لكل صنف: بتظهر لو المنتج ملوش صورة، أو لو صورته فشلت في التحميل
const unsplash = (id, w = 800) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=72`;
const CATEGORY_PHOTO = {
  "مخبوزات": "1623334044303-241021148842",
  "خضروات": "1597362925123-77861d3fbac7",
  "فواكه": "1610832958506-aa56368176cf",
  "ألبان": "1550583724-b2692b85b150"
};
const DEFAULT_PHOTO = "1542838132-92c53300491e";
const categoryPhoto = (category, w = 800) => unsplash(CATEGORY_PHOTO[category] || DEFAULT_PHOTO, w);
window.frCategoryPhoto = categoryPhoto;

// صور Unsplash بتتطلب بالمقاس المناسب للمكان
function sizedImage(url, w) {
  return /images\.unsplash\.com/.test(url) ? url.replace(/([?&])w=\d+/, `$1w=${w}`) : url;
}

// أيقونة من الـ sprite اللي في أول الصفحة (Lucide). الاسم بيتحوّل لـ #i-<name>
function icon(name, cls = "") {
  return `<svg class="ic ${cls}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;
}
window.frIcon = icon;

function isPlaceholderImage(url) {
  if (!url) return true;
  try {
    const host = new URL(url).hostname;
    return /(^|\.)placehold\.co$|(^|\.)placeholder\.com$|(^|\.)via\.placeholder\.com$|(^|\.)dummyimage\.com$/i.test(host);
  } catch {
    return true;
  }
}

// صورة المنتج: صورته الحقيقية لو موجودة، وإلا صورة الصنف
function productVisualHtml(p, extraClass = "", width = 700) {
  const src = p.image ? sizedImage(p.image, width) : categoryPhoto(p.category, width);
  return `<img class="${extraClass}" src="${escapeHtml(src)}" alt="${escapeHtml(p.name || p.category || "منتج")}" loading="lazy" decoding="async" data-cat="${escapeHtml(p.category || "")}">`;
}

// لو الصورة فشلت: صورة الصنف، ولو فشلت هي كمان: خلفية بالاسم
document.addEventListener("error", event => {
  const img = event.target;
  if (!img || img.tagName !== "IMG" || !img.dataset || !("cat" in img.dataset)) return;
  if (!img.dataset.fallback) {
    img.dataset.fallback = "1";
    img.src = categoryPhoto(img.dataset.cat, 700);
  } else {
    img.outerHTML = `<div class="product-fallback ${img.className}">${escapeHtml(img.dataset.cat || "Food Rescue")}</div>`;
  }
}, true);

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// يقبل روابط الصور http/https فقط (يمنع javascript: وغيرها)
function safeImageUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.href
      : PLACEHOLDER_IMAGE;
  } catch {
    return PLACEHOLDER_IMAGE;
  }
}

// ================================================
// رسائل الأخطاء بالعربي بدل رسائل قاعدة البيانات الإنجليزية
// ================================================
const errorTranslations = [
  [/unavailable or has insufficient stock/i, "أحد المنتجات لم يعد متاحًا أو الكمية المطلوبة أكبر من المتاح. حدّث الصفحة وجرّب تاني."],
  [/has expired/i, "أحد العروض انتهى وقته."],
  [/is not verified/i, "البائع غير موثّق حاليًا، لا يمكن الطلب منه."],
  [/location .* is inactive/i, "فرع البائع غير نشط حاليًا."],
  [/Choose a delivery address/i, "اختار عنوان التوصيل أولًا."],
  [/address does not belong/i, "العنوان المختار غير صالح، اختار عنوانًا من عناوينك."],
  [/cart is empty/i, "السلة فارغة."],
  [/Too many items/i, "عدد المنتجات في السلة كبير جدًا (الحد الأقصى 50)."],
  [/limited to 100/i, "الحد الأقصى 100 قطعة من كل منتج."],
  [/Notes are too long/i, "الملاحظات طويلة جدًا (الحد الأقصى 500 حرف)."],
  [/Duplicate products/i, "في منتج مكرر في السلة."],
  [/Please sign in/i, "سجّل الدخول أولًا لإتمام الطلب."],
  [/customer account not found/i, "لم يتم العثور على حسابك. سجّل الخروج وادخل من جديد."],
  [/Product \d+ was not found/i, "أحد المنتجات لم يعد موجودًا."],
  [/Invalid login credentials/i, "الإيميل أو كلمة المرور غير صحيحة."],
  [/User already registered/i, "الإيميل ده مسجّل قبل كده، جرّب تسجيل الدخول."],
  [/Email not confirmed/i, "أكّد بريدك الإلكتروني الأول من الرسالة اللي وصلتك."],
  [/Password should be|weak password|at least \d+ characters/i, "كلمة المرور ضعيفة أو قصيرة، اختار كلمة أقوى."],
  [/valid email|invalid format/i, "اكتب إيميل صحيح."],
  [/no longer be cancelled/i, "الطلب ده لا يمكن إلغاؤه دلوقتي."],
  [/already started preparing/i, "البائع بدأ تجهيز الطلب، مش هينفع الإلغاء."],
  [/Order not found/i, "الطلب غير موجود."],
  [/duplicate key|23505|already exists/i, "العملية دي اتعملت قبل كده."],
  [/driver not found or not verified/i, "السائق غير موجود أو غير موثّق."],
  [/delivery not found or already in progress/i, "التوصيلة اتعيّنت قبل كده أو بدأت بالفعل."],
  [/refund not found or already processed/i, "الاسترداد تم قبل كده أو غير موجود."],
  [/seller not found|driver not found/i, "العنصر غير موجود."],
  [/Invalid delivery status change/i, "مش ممكن تغيّر الحالة بالشكل ده."],
  [/violates foreign key|23503/i, "ده مرتبط ببيانات تانية (زي طلب قديم) فمش ممكن يتحذف."],
  [/same password|different from the old/i, "كلمة المرور الجديدة لازم تختلف عن القديمة."],
  [/rate limit|too many requests/i, "محاولات كتير، استنى شوية وجرّب تاني."],
  [/row-level security|permission denied|42501/i, "مش مسموحلك بالعملية دي."],
  [/Failed to fetch|NetworkError|network/i, "في مشكلة في الاتصال بالإنترنت، جرّب تاني."]
];

function friendlyError(error, fallback = "حصل خطأ. حاول مرة أخرى.") {
  const text = `${error?.message || ""} ${error?.code || ""}`;
  const match = errorTranslations.find(([pattern]) => pattern.test(text));
  return match ? match[1] : fallback;
}

const categoryTranslations = {
  "Bakery": "مخبوزات",
  "Baked Goods": "مخبوزات",
  "Dairy": "ألبان",
  "Vegetables": "خضروات",
  "Fruits": "فواكه",
  "مخبوزات": "مخبوزات",
  "ألبان": "ألبان",
  "خضروات": "خضروات",
  "فواكه": "فواكه"
};

// تحميل عناوين العميل
async function loadCustomerAddresses() {
  const addressSelect = document.getElementById("deliveryAddress");
  const addressMessage = document.getElementById("addressMessage");

  addressSelect.innerHTML =
    '<option value="">جاري التحميل...</option>';

  addressMessage.textContent = "";

  const { data: authData, error: authError } =
    await window.db.auth.getUser();

  if (authError || !authData.user) {
    addressSelect.innerHTML =
      '<option value="">سجّل الدخول أولًا</option>';

    addressMessage.textContent =
      "يجب تسجيل الدخول لعرض عناوينك.";

    return;
  }

  const { data: customer, error: customerError } =
    await window.db
      .from("users")
      .select("user_id")
      .eq("auth_id", authData.user.id)
      .maybeSingle();

  if (customerError || !customer) {
    addressSelect.innerHTML =
      '<option value="">تعذر العثور على حساب العميل</option>';

    addressMessage.textContent =
      "تأكد من وجود حساب مرتبط بالمستخدم الحالي.";

    return;
  }

  const { data: addresses, error } = await window.db
    .from("addresses")
    .select(
      "address_id, address_label, city, district, street, building_number, floor_number, apartment_number"
    )
    .eq("user_id", customer.user_id)
    .order("address_id", { ascending: false });

  if (error) {
    console.error("Address loading error:", error);

    addressSelect.innerHTML =
      '<option value="">تعذر تحميل العناوين</option>';

    addressMessage.textContent =
      "حصل خطأ أثناء تحميل العناوين المحفوظة.";

    return;
  }

  addressSelect.innerHTML = "";

  if (!addresses || addresses.length === 0) {
    addressSelect.innerHTML =
      '<option value="">لا توجد عناوين محفوظة</option>';

    addressMessage.textContent =
      "أضف عنوانًا في حسابك أولًا، ثم ارجع لإتمام الطلب.";

    return;
  }

  addressSelect.add(
    new Option("اختار عنوان التوصيل", "")
  );

  addresses.forEach((address) => {
    const parts = [
      address.address_label,
      address.city,
      address.district,
      address.street,
      address.building_number
        ? `مبنى ${address.building_number}`
        : null,
      address.floor_number
        ? `دور ${address.floor_number}`
        : null,
      address.apartment_number
        ? `شقة ${address.apartment_number}`
        : null
    ].filter(Boolean);

    addressSelect.add(
      new Option(parts.join(" - "), address.address_id)
    );
  });

  addressMessage.textContent = "";
}

// تحميل المنتجات من Supabase
async function loadProducts() {
  const { data, error } = await window.db
    .from("products")
    .select(`
      product_id,
      product_name,
      description,
      original_price,
      discounted_price,
      quantity_available,
      expiry_datetime,
      pickup_deadline,
      status,
      categories(category_name),
      sellers(business_name),
      seller_locations(location_name, city, district, latitude, longitude),
      product_images(image_url, is_primary)
    `)
    .eq("status", "Available")
    .gt("quantity_available", 0)
    .or(`expiry_datetime.is.null,expiry_datetime.gt.${new Date().toISOString()}`)
    .order("expiry_datetime", { ascending: true, nullsFirst: false })
    .limit(300);

  if (error) {
    console.error("Error loading products:", error.message);
    showToast(friendlyError(error, "حصل خطأ أثناء تحميل العروض."), "error");
    productsLoaded = true;
    grid.setAttribute("aria-busy", "false");
    grid.innerHTML = "";
    emptyState.classList.remove("hidden");
    emptyState.querySelector("h3").textContent = "تعذر تحميل العروض";
    emptyState.querySelector("p").textContent = "اتأكد من الاتصال بالإنترنت وحدّث الصفحة.";
    return;
  }

  previewCount = 0;
  products = (data || []).map(p => {
    const originalPrice = Number(p.original_price || 0);
    const discountedPrice = Number(p.discounted_price);

    const price =
      p.discounted_price != null &&
      discountedPrice < originalPrice
        ? discountedPrice
        : originalPrice;

    const images = p.product_images || [];

    const primaryImage =
      images.find(img => img.is_primary && img.image_url) ||
      images.find(img => img.image_url);

    const categoryName = p.categories?.category_name || "";

    const item = {
      id: p.product_id,
      name: p.product_name,
      seller: p.sellers?.business_name || "بائع",
      category: categoryTranslations[categoryName] || categoryName,
      price,
      oldPrice: originalPrice,
      stock: Number(p.quantity_available || 0),
      image: isPlaceholderImage(primaryImage?.image_url) ? "" : safeImageUrl(primaryImage.image_url),
      description: p.description || "",
      expiry: p.expiry_datetime || null,
      pickup: p.pickup_deadline || null,
      place: [p.seller_locations?.district, p.seller_locations?.city]
        .filter(Boolean)
        .join("، "),
      lat: p.seller_locations?.latitude != null ? Number(p.seller_locations.latitude) : null,
      lng: p.seller_locations?.longitude != null ? Number(p.seller_locations.longitude) : null
    };

    return applyPreview(item, p.product_name);
  }).filter(p => !p.expiry || Date.parse(p.expiry) > Date.now());

  if (previewCount) showPreviewPill();

  // أول تحميل: نسترجع السلة المحفوظة. بعد كده: نحدّث بيانات المنتجات اللي في السلة (السعر والمخزون)
  if (!cartRestored) {
    restoreCart();
  } else {
    syncCartWithProducts();
  }

  productsLoaded = true;
  grid.setAttribute("aria-busy", "false");

  renderProducts();
  renderCart();

  if (typeof window.frOnProductsLoaded === "function") window.frOnProductsLoaded(products);
}

let productsLoaded = false;

// ================================================
// معاينة محلية (localhost بس): بتعرض الأسماء العربي والصور والأسعار من supabase/fill_offers_ar.sql
// لحد ما الملف يتشغّل في القاعدة. بعد التشغيل الأسماء بتيجي من القاعدة جاهزة، فالمعاينة ما بتعملش حاجة.
// ================================================
const IS_LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const PREVIEW_T0 = Date.now();
let previewCount = 0;

function applyPreview(item, dbName) {
  const preview = IS_LOCAL && window.FR_PREVIEW_CATALOG ? window.FR_PREVIEW_CATALOG[item.id] : null;
  if (!preview) return item;

  if (!item.image && preview.image) item.image = preview.image;

  // بنطبّق الاسم والسعر بس لو القاعدة لسه فيها الاسم الإنجليزي القديم
  if (preview.from && dbName === preview.from) {
    previewCount++;
    item.name = preview.name;
    item.description = preview.desc;
    item.oldPrice = preview.original;
    item.price = preview.discounted;
    item.expiry = new Date(PREVIEW_T0 + preview.hours * 3600000).toISOString();
    item.pickup = new Date(PREVIEW_T0 + preview.hours * 3600000 - 1800000).toISOString();
  }
  return item;
}

function showPreviewPill() {
  if (document.getElementById("previewPill")) return;
  const pill = document.createElement("button");
  pill.type = "button";
  pill.id = "previewPill";
  pill.className = "preview-pill";
  pill.title = "الأسماء والصور دي من supabase/fill_offers_ar.sql، ولسه ما اتحمّلتش في القاعدة. دوس عشان تخفي الرسالة.";
  pill.innerHTML = `<span>معاينة محلية · ${previewCount} عرض لسه مش في القاعدة</span><b aria-hidden="true">×</b>`;
  pill.addEventListener("click", () => pill.remove());
  document.body.appendChild(pill);
}

// بعد إعادة تحميل المنتجات: السلة تاخد آخر سعر ومخزون، واللي خلص يتشال
function syncCartWithProducts() {
  let removed = 0;

  Object.keys(state.cart).forEach(id => {
    const fresh = products.find(p => p.id === Number(id));
    if (!fresh) {
      delete state.cart[id];
      removed++;
      return;
    }
    state.cart[id].product = fresh;
    if (state.cart[id].quantity > fresh.stock) state.cart[id].quantity = fresh.stock;
    if (state.cart[id].quantity <= 0) {
      delete state.cart[id];
      removed++;
    }
  });

  if (removed) showToast("في عرض من سلتك خلص أو انتهى وقته، فشلناه.");
}

// حالة الموقع
const state = {
  category: "الكل",
  search: "",
  sort: "expiry",
  visible: PAGE_SIZE,   // عدد العروض الظاهرة في صفحة العروض (بيزيد مع "عرض المزيد")
  cart: {},
  userPos: null,   // موقع الزبون لما يفعّل "الأقرب ليّا"
  radius: 0        // 0 = كل المسافات
};

// ================================================
// الوقت المتبقي، موعد الاستلام، والمسافة
// ================================================
function timeLeft(expiryIso) {
  if (!expiryIso) return null;

  const ms = new Date(expiryIso).getTime() - Date.now();

  if (isNaN(ms)) return null;
  if (ms <= 0) return { text: "انتهى العرض", level: "urgent", expired: true };

  const minutes = Math.floor(ms / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;

  let text;
  if (days >= 1) text = `ينتهي بعد ${days} يوم${hours ? ` و${hours} س` : ""}`;
  else if (hours >= 1) text = `ينتهي بعد ${hours} س${mins ? ` و${mins} د` : ""}`;
  else if (minutes >= 1) text = `ينتهي بعد ${minutes} د`;
  else text = "ينتهي حالًا";

  const level = minutes < 180 ? "urgent" : minutes < 720 ? "soon" : "calm";

  return { text, level, expired: false };
}

function pickupText(pickupIso) {
  if (!pickupIso) return "";

  const d = new Date(pickupIso);
  if (isNaN(d)) return "";

  return "الاستلام قبل " + d.toLocaleString("ar-EG-u-nu-latn", {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit"
  });
}

function distanceKm(lat1, lng1, lat2, lng2) {
  const rad = x => (x * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) *
    Math.sin(rad(lng2 - lng1) / 2) ** 2;

  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

function distanceText(km) {
  if (km == null) return "";
  return km < 1
    ? `على بعد ${Math.round(km * 1000)} م`
    : `على بعد ${km.toFixed(1)} كم`;
}

const grid = document.getElementById("productGrid");
const emptyState = document.getElementById("emptyState");
const cartModal = document.getElementById("cartModal");
const toast = document.getElementById("toast");

let toastTimer;

// تنسيق الأسعار
const money = value =>
  `${Number(value).toFixed(2).replace(/\.?0+$/, "")} ج.م`;

// العدد بالعربي: 1 قطعة واحدة، 2 قطعتين، 3-10 قطع، 11+ قطعة
function arCount(n, forms) {
  const [one, two, few, many] = forms;
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}
const PIECES = ["قطعة واحدة", "قطعتين", "قطع", "قطعة"];
const OFFERS = ["عرض واحد", "عرضين", "عروض", "عرض"];

const discountOf = p =>(p.oldPrice > 0 ? Math.round((1 - p.price / p.oldPrice) * 100) : 0);

const SORTERS = {
  expiry: (a, b) => (a.expiry ? Date.parse(a.expiry) : Infinity) - (b.expiry ? Date.parse(b.expiry) : Infinity),
  discount: (a, b) => discountOf(b) - discountOf(a),
  price: (a, b) => a.price - b.price
};

// عرض المنتجات
function renderProducts() {
  if (!productsLoaded) return;

  let shown = products
    .filter(p =>
      (state.category === "الكل" ||
        p.category === state.category) &&
      `${p.name} ${p.seller} ${p.category} ${p.place}`
        .toLowerCase()
        .includes(state.search.toLowerCase())
    )
    .map(p => ({
      ...p,
      distance:
        state.userPos && p.lat != null && p.lng != null
          ? distanceKm(state.userPos.lat, state.userPos.lng, p.lat, p.lng)
          : null
    }));

  if (state.userPos) {
    // لو حدد مسافة، نستبعد البعيد وكمان اللي من غير موقع
    if (state.radius > 0) {
      shown = shown.filter(p => p.distance !== null && p.distance <= state.radius);
    }

    shown.sort((a, b) =>
      (a.distance ?? Infinity) - (b.distance ?? Infinity)
    );
  } else {
    shown.sort(SORTERS[state.sort] || SORTERS.expiry);
  }

  // الرئيسية: أول 8 عروض بس. صفحة العروض: دفعات بزرار "عرض المزيد"
  const total = shown.length;
  const limit = PAGE === "home" ? HOME_LIMIT : state.visible;
  const previouslyShown = grid.querySelectorAll(".product-card:not(.skeleton)").length;
  const appending = PAGE !== "home" && grid.dataset.signature === listSignature() && limit > previouslyShown;
  grid.dataset.signature = listSignature();
  shown = shown.slice(0, limit);

  grid.innerHTML = shown.map((p, index) => {
    const discount = discountOf(p);
    const left = timeLeft(p.expiry);
    const pickup = pickupText(p.pickup);
    const where = [p.place, distanceText(p.distance)].filter(Boolean).join(" · ");
    const lowStock = p.stock <= 3;

    return `
      <article class="product-card${appending && index >= previouslyShown ? " is-new" : ""}">
        <div class="product-image">
          ${productVisualHtml(p)}
          ${discount > 0 ? `<span class="discount-badge">خصم ${discount}%</span>` : ""}
          ${left
            ? `<span class="expiry-badge expiry-${left.level}" data-expiry="${escapeHtml(p.expiry)}">${icon("timer")} ${escapeHtml(left.text)}</span>`
            : ""}
        </div>

        <div class="product-content">
          <span class="product-category">${escapeHtml(p.category)}</span>
          <h3>${escapeHtml(p.name)}</h3>
          <div class="product-seller">${icon("store")} ${escapeHtml(p.seller)}</div>
          ${where ? `<div class="product-place">${icon("map-pin")} ${escapeHtml(where)}</div>` : ""}
          ${p.description ? `<p class="product-desc">${escapeHtml(p.description)}</p>` : ""}
          ${pickup ? `<div class="product-pickup">${icon("clock")} ${escapeHtml(pickup)}</div>` : ""}

          <div class="product-bottom">
            <div class="product-prices">
              <span class="current-price">${money(p.price)}</span>
              ${discount > 0 ? `<span class="old-price">${money(p.oldPrice)}</span>` : ""}
            </div>
            <button
              class="add-button"
              type="button"
              data-add="${p.id}"
              aria-label="أضف ${escapeHtml(p.name)} للسلة"
            >${icon("plus")} أضف</button>
          </div>
          <div class="product-meta">
            <span class="stock${lowStock ? " low" : ""}">${lowStock ? `فاضل ${arCount(p.stock, PIECES)} بس!` : `متبقي ${arCount(p.stock, PIECES)}`}</span>
          </div>
        </div>
      </article>
    `;
  }).join("");

  emptyState.classList.toggle("hidden", shown.length !== 0);

  const counter = document.getElementById("resultsCount");
  if (counter) {
    counter.textContent = !products.length
      ? ""
      : total === products.length
        ? `متاح دلوقتي: ${arCount(total, OFFERS)}`
        : `${arCount(total, OFFERS)} من ${products.length} مطابقين للبحث`;
  }

  // زرار "اعرض كل العروض" في الرئيسية
  const seeAll = document.getElementById("seeAllOffers");
  if (seeAll) {
    const params = new URLSearchParams();
    if (state.category !== "الكل") params.set("cat", state.category);
    seeAll.href = `offers.html${params.toString() ? `?${params}` : ""}`;
    seeAll.querySelector("[data-num]").textContent = total;
    seeAll.closest(".home-more").classList.toggle("hidden", total === 0);
  }

  // زرار "عرض المزيد" في صفحة العروض
  const more = document.getElementById("loadMore");
  if (more) {
    const left = total - shown.length;
    more.closest(".load-more").classList.toggle("hidden", left <= 0);
    more.querySelector("[data-num]").textContent = Math.min(PAGE_SIZE, left);
    document.getElementById("loadMoreNote").textContent = `بيظهر ${shown.length} من ${total}`;
  }
}

// علامة للفلاتر الحالية: لو اتغيّرت بنرسم من الأول، ولو زي ما هي يبقى "عرض المزيد" بيضيف كروت بس
function listSignature() {
  return [state.category, state.search, state.sort, state.radius, Boolean(state.userPos)].join("|");
}

// أي فلتر جديد يرجّع صفحة العروض لأول دفعة
function resetPaging() {
  state.visible = PAGE_SIZE;
}

// رسائل التنبيه: kind = "ok" | "error" | "info" (بيحدد الأيقونة)
function showToast(message, kind = "info") {
  const icons = { ok: "circle-check", error: "circle-x", info: "info" };
  toast.innerHTML = `${icon(icons[kind] || icons.info)}<span></span>`;
  toast.lastElementChild.textContent = message;
  toast.className = `toast show ${kind}`;

  clearTimeout(toastTimer);

  toastTimer = setTimeout(
    () => toast.classList.remove("show"),
    2600
  );
}

// حساب عدد المنتجات في السلة
function cartQuantity() {
  return Object.values(state.cart).reduce(
    (sum, item) => sum + item.quantity,
    0
  );
}

// حساب إجمالي السلة
function cartTotal() {
  return Object.values(state.cart).reduce(
    (sum, item) => sum + item.quantity * item.product.price,
    0
  );
}

// حفظ السلة في المتصفح (بتفضل موجودة لو الصفحة اتحدّثت)
const CART_KEY = "food_rescue_cart_v1";
let cartRestored = false;

function saveCart() {
  // ما نحفظش قبل ما نسترجع السلة المحفوظة، عشان ما نمسحهاش بالغلط
  if (!cartRestored) return;

  try {
    const saved = {};
    Object.entries(state.cart).forEach(([id, item]) => {
      saved[id] = item.quantity;
    });
    localStorage.setItem(CART_KEY, JSON.stringify(saved));
  } catch {
    // التخزين غير متاح: نكمل من غير حفظ
  }
}

function restoreCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY) || "{}");

    Object.entries(saved).forEach(([id, qty]) => {
      const product = products.find(p => p.id === Number(id));
      const quantity = Math.min(Number(qty) || 0, product ? product.stock : 0);

      if (product && quantity > 0) {
        state.cart[product.id] = { product, quantity };
      }
    });
  } catch {
    // بيانات تالفة: نتجاهلها
  }

  cartRestored = true;
}

// تحديث عداد السلة
function updateCartCount() {
  const badge = document.getElementById("cartCount");
  const count = cartQuantity();

  if (String(count) !== badge.textContent) {
    badge.textContent = count;
    badge.classList.remove("bump");
    void badge.offsetWidth; // نعيد تشغيل الحركة
    badge.classList.add("bump");
  }

  saveCart();
}

// إضافة منتج إلى السلة
function addToCart(id) {
  const product = products.find(p => p.id === id);

  if (!product) return;

  const inCart = state.cart[id] ? state.cart[id].quantity : 0;

  if (inCart >= product.stock) {
    showToast(`المتاح من ${product.name} ${product.stock} قطع فقط`);
    return;
  }

  if (state.cart[id]) {
    state.cart[id].quantity++;
  } else {
    state.cart[id] = {
      product,
      quantity: 1
    };
  }

  updateCartCount();
  renderCart();

  showToast(`اتضاف ${product.name} للسلة`, "ok");
}

// تغيير كمية المنتج
function changeQuantity(id, delta) {
  if (!state.cart[id]) return;

  const item = state.cart[id];

  if (delta > 0 && item.quantity + delta > item.product.stock) {
    showToast(`المتاح من ${item.product.name} ${item.product.stock} قطع فقط`);
    return;
  }

  state.cart[id].quantity += delta;

  if (state.cart[id].quantity <= 0) {
    delete state.cart[id];
  }

  updateCartCount();
  renderCart();
}

// عرض محتويات السلة
function renderCart() {
  const container = document.getElementById("cartItems");
  const entries = Object.entries(state.cart);

  if (!entries.length) {
    container.innerHTML = `
      <div class="empty-cart">
        ${icon("shopping-bag")}
        <strong>السلة لسه فاضية</strong>
        <p>ضيف منتج يعجبك وارجع هنا.</p>
      </div>
    `;
  } else {
    container.innerHTML = entries.map(([id, item]) => `
      <div class="cart-row">
        ${productVisualHtml(item.product, "cart-thumb", 160)}

        <div class="cart-row-main">
          <strong>${escapeHtml(item.product.name)}</strong>
          <small>${money(item.product.price)} للقطعة · ${escapeHtml(item.product.seller)}</small>
        </div>

        <div class="quantity-controls">
          <button
            data-change="${id}"
            data-delta="-1"
            aria-label="تقليل الكمية"
          >−</button>

          <span>${item.quantity}</span>

          <button
            data-change="${id}"
            data-delta="1"
            aria-label="زيادة الكمية"
          >+</button>
        </div>
      </div>
    `).join("");
  }

  document.getElementById("cartTotal").textContent =
    money(cartTotal());

  const saved = Object.values(state.cart).reduce(
    (sum, item) => sum + item.quantity * Math.max(0, item.product.oldPrice - item.product.price),
    0
  );
  const savingBox = document.getElementById("cartSaving");
  if (savingBox) {
    savingBox.innerHTML = saved > 0 ? `${icon("sprout")} هتوفّر ${escapeHtml(money(saved))} مع الطلب ده` : "";
    savingBox.classList.toggle("hidden", !(saved > 0));
  }

  document.getElementById("checkoutButton").disabled =
    !entries.length;

  updateCartCount();
}

// اختيار التصنيف
function setCategory(category) {
  state.category = category;
  document.querySelectorAll("#categoryFilters .filter-chip").forEach(chip => {
    chip.classList.toggle("active", chip.dataset.category === category);
  });
  resetPaging();
  renderProducts();
}

document.getElementById("categoryFilters")?.addEventListener("click", event => {
  const button = event.target.closest("[data-category]");
  if (button) setCategory(button.dataset.category);
});

// البحث عن المنتجات
document.getElementById("searchInput")?.addEventListener("input", event => {
  state.search = event.target.value;
  resetPaging();
  renderProducts();
});

// "عرض المزيد" في صفحة العروض
document.getElementById("loadMore")?.addEventListener("click", () => {
  state.visible += PAGE_SIZE;
  renderProducts();
});

// صفحة العروض بتفتح على التصنيف أو البحث اللي جاي في الرابط (offers.html?cat=فواكه&q=لبن)
if (PAGE === "offers") {
  const params = new URLSearchParams(location.search);
  const cat = params.get("cat");
  const q = params.get("q");
  if (cat && document.querySelector(`#categoryFilters [data-category="${CSS.escape(cat)}"]`)) {
    state.category = cat;
    document.querySelectorAll("#categoryFilters .filter-chip").forEach(chip => {
      chip.classList.toggle("active", chip.dataset.category === cat);
    });
  }
  if (q && document.getElementById("searchInput")) {
    state.search = q;
    document.getElementById("searchInput").value = q;
  }
}

// إضافة المنتجات للسلة
grid.addEventListener("click", event => {
  const button = event.target.closest("[data-add]");

  if (button) {
    addToCart(Number(button.dataset.add));
  }
});

// تغيير كمية المنتج من السلة
document.getElementById("cartItems")
  .addEventListener("click", event => {
    const button = event.target.closest("[data-change]");

    if (button) {
      changeQuantity(
        Number(button.dataset.change),
        Number(button.dataset.delta)
      );
    }
  });

// فتح السلة
document.getElementById("openCart")
  .addEventListener("click", () => {
    renderCart();
    cartModal.classList.remove("hidden");
  });

// إغلاق السلة
document.getElementById("closeCart")
  .addEventListener("click", () => {
    cartModal.classList.add("hidden");
  });

cartModal.addEventListener("click", event => {
  if (event.target === cartModal) {
    cartModal.classList.add("hidden");
  }
});

// ================================================
// إتمام الطلب - الكود المعدل في الخطوة رقم 4
// ================================================

document.getElementById("checkoutButton")
  .addEventListener("click", async () => {
    const checkoutButton =
      document.getElementById("checkoutButton");

    // التأكد من أن السلة ليست فارغة
    if (!cartQuantity()) {
      showToast("السلة فارغة!");
      return;
    }

    // التأكد من الاتصال بقاعدة البيانات
    if (!window.db) {
      showToast("الاتصال بقاعدة البيانات غير جاهز.");
      return;
    }

    // قراءة خيارات العميل
    const fulfillmentMethod =
      document.getElementById("fulfillmentMethod").value;

    const paymentMethod =
      document.getElementById("paymentMethod").value;

    const addressValue =
      document.getElementById("deliveryAddress").value;

    const customerNotes =
      document.getElementById("customerNotes").value.trim();

    // تحديد عنوان التوصيل
    let deliveryAddressId = null;

    if (fulfillmentMethod === "Delivery") {
      if (!addressValue) {
        showToast("اختار عنوان التوصيل أولًا");
        return;
      }

      deliveryAddressId = Number(addressValue);
    }

    checkoutButton.disabled = true;

    try {
      // التأكد من تسجيل دخول العميل
      const { data: userData, error: userError } =
        await window.db.auth.getUser();

      if (userError) throw userError;

      if (!userData.user) {
        showToast("سجّل الدخول أولًا لإتمام الطلب.");
        openAuthModal("login");
        return;
      }

      // تحويل السلة إلى المنتجات والكميات
      const items = Object.values(state.cart).map(item => ({
        product_id: Number(item.product.id),
        quantity: Number(item.quantity)
      }));

      // إرسال الطلب إلى Supabase
      const { data, error } = await window.db.rpc(
        "create_marketplace_order",
        {
          p_items: items,
          p_fulfillment_method: fulfillmentMethod,
          p_address_id: deliveryAddressId,
          p_customer_notes: customerNotes || null,
          p_payment_method: paymentMethod
        }
      );

      if (error) throw error;

      if (!data || data.success !== true) {
        throw new Error("لم يتم تأكيد حفظ الطلب.");
      }

      // تفريغ السلة بعد نجاح إنشاء الطلب
      state.cart = {};

      updateCartCount();
      renderCart();

      document.getElementById("customerNotes").value = "";
      cartModal.classList.add("hidden");

      showToast(
        `تم تسجيل الطلب بنجاح. رقم الطلب: ${data.order_number}`, "ok"
      );

      // المخزون اتغيّر: نحدّث العروض، ونفتح "طلباتي" عشان يتابع الطلب
      loadProducts();
      setTimeout(() => document.getElementById("openOrders").click(), 900);

    } catch (error) {
      console.error("Checkout error details:", {
        message: error.message,
        code: error.code,
        details: error.details,
        hint: error.hint
      });

      showToast(friendlyError(error, "تعذر تسجيل الطلب."), "error");

    } finally {
      checkoutButton.disabled = false;
    }
  });

// مسح كل الفلاتر (صفحة العروض)
document.getElementById("showAll")?.addEventListener("click", event => {
  event.preventDefault();
  state.search = "";
  const search = document.getElementById("searchInput");
  if (search) search.value = "";
  setCategory("الكل");
});

// قائمة الهاتف
const mobileMenuButton = document.getElementById("mobileMenu");

mobileMenuButton.addEventListener("click", () => {
  const open = document.querySelector(".main-nav").classList.toggle("open");
  mobileMenuButton.setAttribute("aria-expanded", String(open));
});

document.querySelectorAll(".main-nav a").forEach(link => {
  link.addEventListener("click", () => {
    document.querySelector(".main-nav").classList.remove("open");
    mobileMenuButton.setAttribute("aria-expanded", "false");
  });
});

// ترتيب العروض
document.getElementById("sortSelect")?.addEventListener("change", event => {
  state.sort = event.target.value;
  resetPaging();
  renderProducts();
});

// زرار Escape بيقفل آخر نافذة مفتوحة
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  const open = [...document.querySelectorAll(".modal-backdrop:not(.hidden)")].pop();
  if (open) {
    open.classList.add("hidden");
    // ما نسيبش account.js يقفل صفحة حسابي كمان في نفس الضغطة
    event.stopImmediatePropagation();
    return;
  }
  const nav = document.querySelector(".main-nav.open");
  if (nav) {
    nav.classList.remove("open");
    mobileMenuButton.setAttribute("aria-expanded", "false");
  }
});

// زرار الرجوع في تطبيق الأندرويد: بيقفل أعلى حاجة مفتوحة (قايمة منسدلة، نافذة، صفحة حسابي، قايمة الموبايل).
// بيرجّع true لو قفل حاجة، و false لو مفيش حاجة مفتوحة (ساعتها التطبيق يرجع صفحة أو يخرج).
window.frHandleBack = function () {
  const list = [...document.querySelectorAll(".fs-list")].find(l => !l.hidden);
  if (list) {
    list.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    return true;
  }
  const modal = [...document.querySelectorAll(".modal-backdrop:not(.hidden)")].pop();
  if (modal) {
    modal.classList.add("hidden");
    return true;
  }
  const account = document.getElementById("accountPage");
  if (account && !account.classList.contains("hidden")) {
    document.getElementById("accountBack").click();
    return true;
  }
  const nav = document.querySelector(".main-nav.open");
  if (nav) {
    nav.classList.remove("open");
    mobileMenuButton.setAttribute("aria-expanded", "false");
    return true;
  }
  return false;
};

// جوه التطبيق: كلاس على الصفحة عشان أي تعديل خاص بالتطبيق
if (/FoodRescueApp\//.test(navigator.userAgent)) document.documentElement.classList.add("in-app");

// السنة الحالية
document.getElementById("year").textContent =
  new Date().getFullYear();

// بدء تحميل المنتجات والسلة
// ================================================
// العروض الأقرب ليّا
// ================================================
const nearbyButton = document.getElementById("nearbyButton");
const radiusSelect = document.getElementById("radiusSelect");

function disableNearby() {
  state.userPos = null;
  nearbyButton.innerHTML = `${icon("locate-fixed")} الأقرب ليّا`;
  nearbyButton.classList.remove("active");
  radiusSelect.classList.add("hidden");
  resetPaging();
  renderProducts();
}

nearbyButton?.addEventListener("click", () => {
  if (state.userPos) {
    disableNearby();
    return;
  }

  if (!navigator.geolocation) {
    showToast("المتصفح مش بيدعم تحديد الموقع.");
    return;
  }

  nearbyButton.disabled = true;

  navigator.geolocation.getCurrentPosition(
    position => {
      state.userPos = {
        lat: position.coords.latitude,
        lng: position.coords.longitude
      };

      nearbyButton.disabled = false;
      nearbyButton.innerHTML = `${icon("x")} إلغاء الأقرب`;
      nearbyButton.classList.add("active");
      radiusSelect.classList.remove("hidden");
      resetPaging();
      renderProducts();
    },
    () => {
      nearbyButton.disabled = false;
      showToast("ما قدرناش نحدد موقعك. اسمح للموقع بالوصول لمكانك من إعدادات المتصفح.");
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
  );
});

radiusSelect?.addEventListener("change", () => {
  state.radius = Number(radiusSelect.value) || 0;
  resetPaging();
  renderProducts();
});

// ================================================
// تحديث عدّاد الوقت كل نص دقيقة من غير ما نعيد رسم الصفحة
// ================================================
function refreshCountdowns() {
  let anyExpired = false;

  document.querySelectorAll(".expiry-badge[data-expiry]").forEach(badge => {
    const left = timeLeft(badge.dataset.expiry);
    if (!left) return;

    if (left.expired) anyExpired = true;

    badge.innerHTML = `${icon("timer")} ${escapeHtml(left.text)}`;
    badge.className = `expiry-badge expiry-${left.level}`;
  });

  // عرض انتهى وقته: نحمّل القايمة من جديد عشان يختفي
  if (anyExpired) loadProducts();
}

setInterval(refreshCountdowns, 30000);

// على الجهاز المحلي بس: نحمّل ملف المعاينة الأول (لو موجود)، وبعدين العروض
function loadPreviewCatalog() {
  if (!IS_LOCAL || window.FR_PREVIEW_CATALOG) return Promise.resolve();
  return new Promise(resolve => {
    const s = document.createElement("script");
    s.src = `preview-catalog.js?t=${Date.now()}`;
    s.onload = s.onerror = () => resolve();
    document.head.appendChild(s);
  });
}

loadPreviewCatalog().then(loadProducts);
renderCart();

// ================================================
// Supabase Authentication
// ================================================

const authModal = document.getElementById("authModal");
const authForm = document.getElementById("authForm");
const authTitle = document.getElementById("authTitle");
const authName = document.getElementById("authName");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const nameField = document.getElementById("nameField");
const authMessage = document.getElementById("authMessage");
const authSubmit = document.getElementById("authSubmit");
const showLogin = document.getElementById("showLogin");
const showSignup = document.getElementById("showSignup");
const loginButton = document.getElementById("loginButton");

let authMode = "login";
let currentUser = null;

// تغيير وضع المصادقة
function setAuthMode(mode) {
  authMode = mode;

  const isSignup = mode === "signup";

  authTitle.textContent = isSignup
    ? "إنشاء حساب جديد"
    : "تسجيل الدخول";

  authSubmit.textContent = isSignup
    ? "إنشاء الحساب"
    : "تسجيل الدخول";

  nameField.classList.toggle("hidden", !isSignup);
  authName.required = isSignup;

  authPassword.autocomplete = isSignup
    ? "new-password"
    : "current-password";

  showLogin.classList.toggle("active", !isSignup);
  showSignup.classList.toggle("active", isSignup);

  authMessage.textContent = "";
}

// فتح نافذة تسجيل الدخول
function openAuthModal(mode = "login") {
  authForm.reset();
  setAuthMode(mode);
  authModal.classList.remove("hidden");
}

// إغلاق نافذة تسجيل الدخول
function closeAuthModal() {
  authModal.classList.add("hidden");
}

// تحديث واجهة المستخدم
let displayName = "";   // الاسم المعروض جنب صورة الحساب

function renderLoginButton() {
  if (!currentUser) {
    loginButton.className = "button button-outline";
    loginButton.textContent = "تسجيل الدخول";
    loginButton.removeAttribute("aria-label");
    return;
  }

  const name =
    displayName ||
    currentUser.user_metadata?.full_name ||
    (currentUser.email || "").split("@")[0] ||
    "حسابي";

  loginButton.className = "button button-outline avatar-button";
  loginButton.setAttribute("aria-label", "حسابي");
  loginButton.innerHTML =
    `<span class="avatar">${escapeHtml(Array.from(name.trim())[0] || "؟")}</span>` +
    `<span class="avatar-name">${escapeHtml(name)}</span>`;
}

function setDisplayName(name) {
  displayName = name || "";
  renderLoginButton();
}

function updateAuthUI(user) {
  currentUser = user || null;

  if (!currentUser) displayName = "";

  renderLoginButton();
}

// اختيار تسجيل الدخول
showLogin.addEventListener("click", () => {
  setAuthMode("login");
});

// اختيار إنشاء حساب
showSignup.addEventListener("click", () => {
  setAuthMode("signup");
});

// زر إغلاق نافذة المصادقة
document.getElementById("closeAuth")
  .addEventListener("click", closeAuthModal);

// إغلاق النافذة عند الضغط خارجها
authModal.addEventListener("click", event => {
  if (event.target === authModal) {
    closeAuthModal();
  }
});

// تسجيل الدخول والخروج
loginButton.addEventListener("click", () => {
  if (currentUser) {
    // مسجّل دخول: نفتح صفحة حسابي (تسجيل الخروج جواها)
    if (typeof window.openAccountPage === "function") window.openAccountPage();
  } else {
    openAuthModal("login");
  }
});

// إرسال نموذج تسجيل الدخول أو إنشاء الحساب
authForm.addEventListener("submit", async event => {
  event.preventDefault();

  if (!window.db) {
    authMessage.textContent =
      "الاتصال بقاعدة البيانات غير جاهز.";
    return;
  }

  const email = authEmail.value.trim();
  const password = authPassword.value;
  const fullName = authName.value.trim();

  if (authMode === "signup" && !fullName) {
    authMessage.textContent = "اكتب اسمك الكامل.";
    return;
  }

  authSubmit.disabled = true;
  authSubmit.textContent = "جاري التنفيذ...";
  authMessage.textContent = "";
  authMessage.classList.remove("ok");

  try {
    if (authMode === "signup") {
      const { data, error } = await window.db.auth.signUp({
        email: email,
        password: password,
        options: {
          data: {
            full_name: fullName
          }
        }
      });

      if (error) throw error;

      if (data.session) {
        updateAuthUI(data.user);
        closeAuthModal();
        showToast("تم إنشاء الحساب بنجاح", "ok");
      } else {
        authMessage.textContent =
          "تم إنشاء الحساب. راجع بريدك الإلكتروني لتأكيده، وبعدها سجّل الدخول.";
        authMessage.classList.add("ok");
      }

    } else {
      const { data, error } =
        await window.db.auth.signInWithPassword({
          email: email,
          password: password
        });

      if (error) throw error;

      updateAuthUI(data.user);
      closeAuthModal();
      showToast("تم تسجيل الدخول بنجاح", "ok");
    }

  } catch (error) {
    console.error("Authentication error:", error);

    authMessage.textContent =
      friendlyError(error, "حصل خطأ. حاول مرة أخرى.");

  } finally {
    authSubmit.disabled = false;

    authSubmit.textContent =
      authMode === "signup"
        ? "إنشاء الحساب"
        : "تسجيل الدخول";
  }
});

// استعادة جلسة تسجيل الدخول الحالية
async function checkCurrentSession() {
  const { data, error } = await window.db.auth.getSession();

  if (error) {
    console.error("Session error:", error.message);
    return;
  }

  updateAuthUI(data.session?.user || null);
}

checkCurrentSession();

// متابعة تغييرات جلسة المصادقة
window.db.auth.onAuthStateChange((_event, session) => {
  updateAuthUI(session?.user || null);
});

// ================================================
// اختيار طريقة الاستلام وتحميل العناوين
// ================================================

const fulfillmentSelect =
  document.getElementById("fulfillmentMethod");

const addressSection =
  document.getElementById("deliveryAddressSection");

fulfillmentSelect.addEventListener("change", async () => {
  const isDelivery = fulfillmentSelect.value === "Delivery";

  addressSection.hidden = !isDelivery;

  if (isDelivery) {
    await loadCustomerAddresses();
  }
});

const addressForm = document.getElementById("addressForm");

addressForm.addEventListener("submit", async (event) => {
  event.preventDefault();


  const message = document.getElementById("saveAddressMessage");
  message.textContent = "";
  message.classList.remove("ok");

  try {
    // التأكد من تسجيل الدخول
    const { data: authData, error: authError } =
      await window.db.auth.getUser();

    if (authError) throw authError;

    if (!authData.user) {
      message.textContent = "سجّل الدخول أولًا لإضافة عنوان.";
      return;
    }

    // العثور على حساب العميل
    const { data: customer, error: customerError } =
      await window.db
        .from("users")
        .select("user_id")
        .eq("auth_id", authData.user.id)
        .maybeSingle();

    if (customerError) throw customerError;

    if (!customer) {
      message.textContent = "لم يتم العثور على حساب العميل.";
      return;
    }

    // تجهيز بيانات العنوان
    const address = {
      user_id: customer.user_id,
      address_label:
        document.getElementById("addressLabel").value.trim() || null,
      city: document.getElementById("addressCity").value.trim(),
      district:
        document.getElementById("addressDistrict").value.trim() || null,
      street:
        document.getElementById("addressStreet").value.trim() || null,
      building_number:
        document.getElementById("addressBuilding").value.trim() || null,
      floor_number:
        document.getElementById("addressFloor").value.trim() || null,
      apartment_number:
        document.getElementById("addressApartment").value.trim() || null,
      delivery_notes:
        document.getElementById("addressNotes").value.trim() || null
    };

    if (!address.city) {
      message.textContent = "اكتب اسم المدينة أو المحافظة.";
      return;
    }

    // حفظ العنوان
    const { error: insertError } = await window.db
      .from("addresses")
      .insert(address);

    if (insertError) throw insertError;

    addressForm.reset();
    message.textContent = "تم حفظ العنوان بنجاح.";
    message.classList.add("ok");

    // تحديث قائمة العناوين في صفحة حسابي
    if (typeof window.frRefreshAddresses === "function") window.frRefreshAddresses();

    // تحديث قائمة العناوين المستخدمة في صفحة الشراء
    if (
      document.getElementById("fulfillmentMethod").value === "Delivery"
    ) {
      await loadCustomerAddresses();
    }

  } catch (error) {
    console.error("Address saving error:", error);
    message.textContent = "تعذر حفظ العنوان: " + friendlyError(error, "حاول مرة أخرى.");
  }
});
