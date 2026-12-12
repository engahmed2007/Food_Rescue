// ================================================
// لوحة البائع: الانضمام كبائع، العروض، الفروع، والطلبات
// بيعتمد على: window.db, window.frUserId (orders.js), showToast, escapeHtml,
// friendlyError, openAuthModal, categoryTranslations, loadProducts (من app.js)
// ================================================
(function () {
  "use strict";

  const $ = id => document.getElementById(id);
  const icon = window.frIcon;

  const sellerButton = $("sellerButton");
  const applyModal = $("sellerApplyModal");
  const dashboardModal = $("dashboardModal");

  const OFFER_STATUS = {
    Available: "متاح",
    "Sold Out": "نفدت الكمية",
    Expired: "انتهى",
    Hidden: "مخفي"
  };

  const FULFILLMENT = {
    Pending: "جديد",
    Preparing: "قيد التحضير",
    Ready: "جاهز",
    Completed: "تم التسليم",
    Cancelled: "ملغي"
  };

  const label = (map, key) => map[key] || key || "";

  const fmtMoney = value =>
    `${Number(value || 0).toFixed(2).replace(/\.?0+$/, "")} ج.م`;

  const fmtDate = value => {
    const d = new Date(value);
    return isNaN(d)
      ? ""
      : d.toLocaleString("ar-EG-u-nu-latn", { dateStyle: "medium", timeStyle: "short" });
  };

  let seller = null;      // { seller_id, business_name, verification_status }
  let categories = [];
  let locations = [];

  // ================================================
  // الانضمام كبائع
  // ================================================
  async function fetchSeller() {
    const userId = await window.frUserId();
    if (!userId) return null;

    const { data, error } = await window.db
      .from("sellers")
      .select("seller_id, business_name, business_type, verification_status")
      .eq("user_id", userId)
      .order("seller_id", { ascending: true })
      .limit(1);

    if (error) throw error;
    return data && data.length ? data[0] : null;
  }

  function showApply(existing) {
    const form = $("sellerApplyForm");
    const box = $("sellerStatusBox");

    box.textContent = "";
    $("sellerApplyMessage").textContent = "";

    if (!existing) {
      form.classList.remove("hidden");
    } else {
      form.classList.add("hidden");
      box.textContent =
        existing.verification_status === "Rejected"
          ? "للأسف تم رفض طلب الانضمام. تواصل مع الإدارة لمعرفة التفاصيل."
          : `طلب انضمام "${existing.business_name}" قيد المراجعة من الإدارة. هتقدر تفتح لوحة البائع بعد الموافقة.`;
    }

    applyModal.classList.remove("hidden");
  }

  function closeApply() {
    applyModal.classList.add("hidden");
  }

  $("closeSellerApply").addEventListener("click", closeApply);
  applyModal.addEventListener("click", event => {
    if (event.target === applyModal) closeApply();
  });

  // مسار "انضم كبائع / افتح لوحة البائع": بيتنادى من زرار الصفحة الرئيسية ومن صفحة حسابي (في أي صفحة)
  async function openSellerFlow() {
    const userId = await window.frUserId();

    if (!userId) {
      showToast("سجّل الدخول الأول عشان تنضم كبائع.");
      openAuthModal("login");
      return;
    }

    if (sellerButton) sellerButton.disabled = true;

    try {
      seller = await fetchSeller();

      if (!seller) {
        showApply(null);
      } else if (seller.verification_status === "Verified") {
        await openDashboard();
      } else {
        showApply(seller);
      }
    } catch (error) {
      console.error("Seller lookup error:", error);
      showToast(friendlyError(error, "تعذر تحميل بيانات البائع."), "error");
    } finally {
      if (sellerButton) sellerButton.disabled = false;
    }
  }

  window.frOpenSellerFlow = openSellerFlow;
  sellerButton?.addEventListener("click", openSellerFlow);

  $("sellerApplyForm").addEventListener("submit", async event => {
    event.preventDefault();

    const message = $("sellerApplyMessage");
    const submit = $("sellerApplySubmit");
    const name = $("sellerName").value.trim();

    message.textContent = "";

    if (name.length < 2) {
      message.textContent = "اكتب اسم النشاط.";
      return;
    }

    submit.disabled = true;

    try {
      const userId = await window.frUserId();
      if (!userId) throw new Error("Please sign in");

      const { error } = await window.db.from("sellers").insert({
        user_id: userId,
        business_name: name,
        business_type: $("sellerType").value || null,
        description: $("sellerDescription").value.trim() || null
      });

      if (error) throw error;

      seller = await fetchSeller();
      showApply(seller);
      showToast("تم إرسال طلب الانضمام", "ok");

    } catch (error) {
      console.error("Seller apply error:", error);
      message.textContent = friendlyError(error, "تعذر إرسال الطلب.");
    } finally {
      submit.disabled = false;
    }
  });

  // ================================================
  // لوحة البائع
  // ================================================
  async function openDashboard() {
    $("dashboardSeller").textContent = seller.business_name;

    dashboardModal.classList.remove("hidden");
    closeApply();

    await Promise.all([loadCategories(), loadLocations()]);
    switchTab("offers");
    refreshOrdersBadge();
  }

  function closeDashboard() {
    dashboardModal.classList.add("hidden");
  }

  $("closeDashboard").addEventListener("click", closeDashboard);
  dashboardModal.addEventListener("click", event => {
    if (event.target === dashboardModal) closeDashboard();
  });

  function switchTab(name) {
    document.querySelectorAll("#dashboardTabs [data-tab]").forEach(tab => {
      tab.classList.toggle("active", tab.dataset.tab === name);
    });

    ["offers", "orders", "forecast", "locations"].forEach(section => {
      $(`tab-${section}`).classList.toggle("hidden", section !== name);
    });

    if (name === "offers") loadOffers();
    if (name === "orders") loadSellerOrders();
    if (name === "forecast") loadForecast();
    if (name === "locations") renderLocations();
  }

  $("dashboardTabs").addEventListener("click", event => {
    const tab = event.target.closest("[data-tab]");
    if (tab) switchTab(tab.dataset.tab);
  });

  async function loadCategories() {
    const { data } = await window.db
      .from("categories")
      .select("category_id, category_name")
      .order("category_name", { ascending: true });

    categories = data || [];

    $("offerCategory").innerHTML = categories.map(c => {
      const name = categoryTranslations[c.category_name] || c.category_name;
      return `<option value="${Number(c.category_id)}">${escapeHtml(name)}</option>`;
    }).join("");
  }

  async function loadLocations() {
    const { data, error } = await window.db
      .from("seller_locations")
      .select("location_id, location_name, city, district, street, building_number, latitude, longitude, is_active")
      .eq("seller_id", seller.seller_id)
      .order("location_id", { ascending: true });

    if (error) {
      console.error("Locations error:", error);
      showToast(friendlyError(error, "تعذر تحميل الفروع."), "error");
      return;
    }

    locations = data || [];

    $("offerLocation").innerHTML = locations
      .filter(l => l.is_active)
      .map(l => `<option value="${Number(l.location_id)}">${escapeHtml(l.location_name || l.city)}</option>`)
      .join("");
  }

  // ---------------- العروض ----------------
  async function loadOffers() {
    const list = $("offersList");
    list.innerHTML = '<p class="orders-empty">جاري التحميل...</p>';

    const { data, error } = await window.db
      .from("products")
      .select(`
        product_id, product_name, original_price, discounted_price,
        quantity_available, expiry_datetime, status,
        categories ( category_name ),
        seller_locations ( location_name )
      `)
      .eq("seller_id", seller.seller_id)
      .order("product_id", { ascending: false })
      .limit(100);

    if (error) {
      console.error("Offers error:", error);
      list.innerHTML = '<p class="orders-empty">تعذر تحميل العروض.</p>';
      return;
    }

    if (!data.length) {
      list.innerHTML =
        '<p class="orders-empty">لسه ما أضفتش عروض. دوس "عرض جديد" وابدأ.</p>';
      return;
    }

    const now = Date.now();

    list.innerHTML = data.map(p => {
      const expired = p.expiry_datetime && new Date(p.expiry_datetime).getTime() <= now;
      const canShow = p.status === "Hidden" && !expired && p.quantity_available > 0;

      return `
        <article class="offer-row">
          <div class="offer-main">
            <strong>${escapeHtml(p.product_name)}</strong>
            <small>
              ${escapeHtml(p.categories?.category_name ? (categoryTranslations[p.categories.category_name] || p.categories.category_name) : "")}
              · ${escapeHtml(p.seller_locations?.location_name || "")}
            </small>
            <small>
              ${fmtMoney(p.discounted_price)} بدل ${fmtMoney(p.original_price)}
              · متبقي ${Number(p.quantity_available)}
              ${p.expiry_datetime ? `· ينتهي ${escapeHtml(fmtDate(p.expiry_datetime))}` : ""}
            </small>
          </div>
          <span class="badge badge-offer-${escapeHtml(String(p.status).toLowerCase().replace(" ", "-"))}">
            ${escapeHtml(label(OFFER_STATUS, p.status))}
          </span>
          <div class="offer-actions">
            <button class="button button-small button-outline" type="button"
                    data-qty="${Number(p.product_id)}"
                    data-current="${Number(p.quantity_available)}"
                    data-status="${escapeHtml(p.status)}"
                    data-expired="${expired ? "1" : "0"}">الكمية</button>
            ${p.status === "Available"
              ? `<button class="button button-small button-outline" type="button" data-hide="${Number(p.product_id)}">إخفاء</button>`
              : ""}
            ${canShow
              ? `<button class="button button-small button-outline" type="button" data-show="${Number(p.product_id)}">إظهار</button>`
              : ""}
          </div>
        </article>
      `;
    }).join("");
  }

  async function updateOffer(productId, values, okMessage) {
    const { data, error } = await window.db
      .from("products")
      .update(values)
      .eq("product_id", productId)
      .eq("seller_id", seller.seller_id)
      .select("product_id");

    if (error) {
      console.error("Offer update error:", error);
      showToast(friendlyError(error, "تعذر تعديل العرض."), "error");
      return;
    }

    if (!data || !data.length) {
      showToast("ما اتعدلش العرض. جرّب تاني.");
      return;
    }

    showToast(okMessage);
    await loadOffers();
    if (typeof loadProducts === "function") loadProducts();
  }

  $("offersList").addEventListener("click", event => {
    const hide = event.target.closest("[data-hide]");
    if (hide) {
      updateOffer(Number(hide.dataset.hide), { status: "Hidden" }, "تم إخفاء العرض");
      return;
    }

    const show = event.target.closest("[data-show]");
    if (show) {
      updateOffer(Number(show.dataset.show), { status: "Available" }, "تم إظهار العرض");
      return;
    }

    const qty = event.target.closest("[data-qty]");
    if (qty) {
      const answer = window.prompt("الكمية الجديدة:", qty.dataset.current);
      if (answer === null) return;

      const value = Number(answer);

      if (!Number.isInteger(value) || value < 0 || value > 10000) {
        showToast("اكتب رقم صحيح من 0 إلى 10000.");
        return;
      }

      const values = { quantity_available: value };

      if (value === 0) {
        values.status = "Sold Out";
      } else if (qty.dataset.status === "Sold Out" && qty.dataset.expired !== "1") {
        values.status = "Available";
      }

      updateOffer(Number(qty.dataset.qty), values, "تم تعديل الكمية");
    }
  });

  // نموذج عرض جديد
  const offerForm = $("offerForm");

  $("toggleOfferForm").addEventListener("click", () => {
    if (!locations.some(l => l.is_active)) {
      showToast("أضف فرعًا الأول من تبويب الفروع.");
      switchTab("locations");
      return;
    }

    // أقل وقت انتهاء = دلوقتي
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    $("offerExpiry").min = now.toISOString().slice(0, 16);
    $("offerPickup").min = $("offerExpiry").min;

    offerForm.classList.toggle("hidden");
    resetSmartPrice();
  });

  // ---------------- التسعير الذكي (نموذج تعلّم آلة جوه المتصفح: pricing.js) ----------------
  const smartBody = $("smartPriceBody");
  const smartButton = $("smartPriceButton");
  let smartTimer = null;

  function resetSmartPrice() {
    smartBody.innerHTML = "";
    smartBody.classList.add("hidden");
  }

  function smartOption(kind, title, r) {
    return `
      <button type="button" class="sp-option" data-sp-price="${Number(r.price)}" data-sp-kind="${kind}">
        <span>${title}</span>
        <strong>خصم ${Number(r.discount_percent)}% ← ${fmtMoney(r.price)}</strong>
        <small>متوقع يتباع ${Math.round(r.expected_sell_through * 100)}% من الكمية · دخل حوالي ${fmtMoney(Math.round(r.expected_revenue))}</small>
      </button>`;
  }

  async function runSmartPrice({ quiet = false } = {}) {
    const original = Number($("offerOriginal").value);
    const quantity = Number($("offerQuantity").value);
    const expiry = new Date($("offerExpiry").value);
    const category = categories.find(c => Number(c.category_id) === Number($("offerCategory").value));

    if (!(original > 0) || !(quantity >= 1) || isNaN(expiry)) {
      if (!quiet) {
        smartBody.classList.remove("hidden");
        smartBody.innerHTML = '<p class="hint">اكتب السعر الأصلي والكمية ووقت الانتهاء الأول.</p>';
      }
      return;
    }

    if (!window.FRPricing) {
      smartBody.classList.remove("hidden");
      smartBody.innerHTML = '<p class="hint">النموذج مش متاح دلوقتي. حدّث الصفحة وجرّب تاني.</p>';
      return;
    }

    smartButton.disabled = true;
    smartBody.classList.remove("hidden");
    if (!smartBody.innerHTML.trim()) smartBody.innerHTML = '<p class="hint">النموذج بيحسب…</p>';

    try {
      const result = await window.FRPricing.suggest({
        sellerId: seller.seller_id,
        sellerType: seller.business_type,
        category: category?.category_name,
        originalPrice: original,
        quantity: Math.min(Math.round(quantity), 10000),
        expiry
      });

      const current = Number($("offerDiscounted").value);
      smartBody.innerHTML = `
        <div class="sp-options">
          ${smartOption("revenue", `${icon("wallet")} أعلى دخل`, result.max_revenue)}
          ${smartOption("rescue", `${icon("sprout")} أقصى إنقاذ للأكل`, result.max_rescue)}
        </div>
        <ul class="sp-notes">
          ${result.notes.map(n => `<li>${escapeHtml(n)}</li>`).join("")}
          <li>دوس على أي اختيار عشان يتحط في "السعر بعد الخصم". القرار في الآخر ليك.</li>
        </ul>`;

      smartBody.querySelectorAll("[data-sp-price]").forEach(button => {
        button.classList.toggle("selected", Number(button.dataset.spPrice) === current);
      });
    } catch (error) {
      console.error("Smart pricing error:", error);
      smartBody.innerHTML = '<p class="hint">تعذر تشغيل التسعير الذكي دلوقتي. جرّب تاني.</p>';
    } finally {
      smartButton.disabled = false;
    }
  }

  smartButton.addEventListener("click", () => runSmartPrice());

  smartBody.addEventListener("click", event => {
    const option = event.target.closest("[data-sp-price]");
    if (!option) return;

    $("offerDiscounted").value = Number(option.dataset.spPrice).toFixed(2).replace(/\.?0+$/, "");
    smartBody.querySelectorAll("[data-sp-price]").forEach(b => b.classList.toggle("selected", b === option));
    showToast(option.dataset.spKind === "revenue" ? "اتحط السعر اللي يجيب أعلى دخل" : "اتحط السعر اللي يبيع أكبر كمية", "ok");
  });

  // لو الاقتراح ظاهر وغيّرت السعر أو الكمية أو الوقت أو الصنف: نحدّثه
  ["offerOriginal", "offerQuantity", "offerExpiry", "offerCategory"].forEach(id => {
    $(id).addEventListener("input", () => {
      if (smartBody.classList.contains("hidden")) return;
      clearTimeout(smartTimer);
      smartTimer = setTimeout(() => runSmartPrice({ quiet: true }), 300);
    });
  });

  offerForm.addEventListener("submit", async event => {
    event.preventDefault();

    const message = $("offerMessage");
    const submit = $("offerSubmit");
    message.textContent = "";

    const name = $("offerName").value.trim();
    const original = Number($("offerOriginal").value);
    const discounted = Number($("offerDiscounted").value);
    const quantity = Number($("offerQuantity").value);
    const expiry = new Date($("offerExpiry").value);
    const pickupValue = $("offerPickup").value;
    const pickup = pickupValue ? new Date(pickupValue) : null;
    const imageUrl = $("offerImage").value.trim();

    if (name.length < 2) {
      message.textContent = "اكتب اسم المنتج.";
      return;
    }
    if (!(original > 0)) {
      message.textContent = "السعر الأصلي لازم يكون أكبر من صفر.";
      return;
    }
    if (!(discounted >= 0) || discounted > original) {
      message.textContent = "السعر بعد الخصم لازم يكون أقل من أو يساوي السعر الأصلي.";
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000) {
      message.textContent = "الكمية لازم تكون رقم صحيح من 1 إلى 10000.";
      return;
    }
    if (isNaN(expiry) || expiry.getTime() <= Date.now()) {
      message.textContent = "وقت الانتهاء لازم يكون في المستقبل.";
      return;
    }
    if (pickup && (isNaN(pickup) || pickup.getTime() > expiry.getTime())) {
      message.textContent = "آخر موعد للاستلام لازم يكون قبل وقت الانتهاء.";
      return;
    }
    if (imageUrl) {
      try {
        const url = new URL(imageUrl);
        if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
      } catch {
        message.textContent = "رابط الصورة لازم يبدأ بـ https://";
        return;
      }
    }

    submit.disabled = true;

    try {
      const { data: product, error } = await window.db
        .from("products")
        .insert({
          seller_id: seller.seller_id,
          location_id: Number($("offerLocation").value),
          category_id: Number($("offerCategory").value),
          product_name: name,
          description: $("offerDescription").value.trim() || null,
          original_price: original,
          discounted_price: discounted,
          quantity_available: quantity,
          expiry_datetime: expiry.toISOString(),
          pickup_deadline: pickup ? pickup.toISOString() : null,
          status: "Available"
        })
        .select("product_id")
        .single();

      if (error) throw error;

      if (imageUrl) {
        const { error: imageError } = await window.db
          .from("product_images")
          .insert({ product_id: product.product_id, image_url: imageUrl, is_primary: true });

        if (imageError) {
          console.error("Image error:", imageError);
          showToast("اتضاف العرض، لكن الصورة ما اتحفظتش.");
        }
      }

      offerForm.reset();
      offerForm.classList.add("hidden");
      resetSmartPrice();
      showToast("تم نشر العرض", "ok");

      await loadOffers();
      if (typeof loadProducts === "function") loadProducts();

    } catch (error) {
      console.error("Offer create error:", error);
      message.textContent = friendlyError(error, "تعذر نشر العرض.");
    } finally {
      submit.disabled = false;
    }
  });


  // ---------------- توقعات الفائض (نموذج تعلّم آلة) ----------------
  // البيانات بتتحمّل من جدول surplus_forecasts (بيتحدّث بسكريبت التوقع، والتاجر بيقرأ توقعاته بس)
  const todayIso = () => {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };

  const dayLabel = iso =>
    new Date(`${iso}T12:00:00`).toLocaleDateString("ar-EG-u-nu-latn", { weekday: "short", day: "numeric", month: "numeric" });

  async function loadForecast() {
    const box = $("forecastBox");
    box.innerHTML = '<p class="orders-empty">جاري التحميل...</p>';

    const { data, error } = await window.db
      .from("surplus_forecasts")
      .select("forecast_date, category_id, predicted, low, high, generated_at, categories ( category_name )")
      .eq("seller_id", seller.seller_id)
      .gte("forecast_date", todayIso())
      .order("forecast_date", { ascending: true })
      .limit(100);

    if (error) {
      console.error("Forecast error:", error);
      box.innerHTML = '<p class="orders-empty">تعذر تحميل التوقعات.</p>';
      return;
    }

    if (!data.length) {
      box.innerHTML = `
        <div class="account-card">
          <h3>توقعات الفائض</h3>
          <p class="hint">مفيش توقعات لنشاطك لسه. بتظهر بعد ما يتجمع سجل مبيعات كفاية (أسابيع من البيانات)،
          والنموذج بيتحدّث بشكل دوري. أول ما تتوفر هتلاقيها هنا: كام وحدة متوقع تفضل عندك من كل صنف في الأسبوع الجاي.</p>
        </div>`;
      return;
    }

    const dates = [...new Set(data.map(r => r.forecast_date))].sort();
    const cats = new Map();

    data.forEach(r => {
      if (!cats.has(r.category_id)) {
        const raw = r.categories?.category_name || "";
        cats.set(r.category_id, { id: r.category_id, name: categoryTranslations[raw] || raw, rows: {}, total: 0 });
      }
      const c = cats.get(r.category_id);
      c.rows[r.forecast_date] = r;
      c.total += Number(r.predicted);
    });

    const totals = dates.map(d =>
      data.filter(r => r.forecast_date === d).reduce((sum, r) => sum + Number(r.predicted), 0));
    const weekTotal = totals.reduce((a, b) => a + b, 0);
    const peakIndex = totals.indexOf(Math.max(...totals));
    const topCat = [...cats.values()].sort((a, b) => b.total - a.total)[0];
    const maxTotal = Math.max(1, ...totals);
    const maxCell = Math.max(1, ...data.map(r => Number(r.predicted)));
    const updated = fmtDate(data.reduce((m, r) => (r.generated_at > m ? r.generated_at : m), data[0].generated_at));

    const bars = dates.map((d, i) => `
      <div class="bar">
        <span class="bar-value">${Math.round(totals[i])}</span>
        <div class="bar-track"><div class="bar-fill" style="height:${Math.max(3, Math.round((totals[i] / maxTotal) * 100))}%"></div></div>
        <small>${escapeHtml(dayLabel(d))}</small>
      </div>`).join("");

    const header = dates.map(d => `<th>${escapeHtml(dayLabel(d))}</th>`).join("");

    const rows = [...cats.values()].map(c => `
      <tr>
        <th scope="row">${escapeHtml(c.name)}</th>
        ${dates.map(d => {
          const r = c.rows[d];
          if (!r) return "<td>—</td>";
          const alpha = (0.08 + (Number(r.predicted) / maxCell) * 0.5).toFixed(2);
          return `<td><button type="button" class="fc-cell" style="background:rgba(31,122,76,${alpha})"
                    data-fc-cat="${Number(c.id)}" data-fc-date="${escapeHtml(d)}" data-fc-qty="${Number(r.predicted)}"
                    title="المتوقع بين ${Math.round(r.low)} و${Math.round(r.high)} وحدة">${Math.round(r.predicted)}</button></td>`;
        }).join("")}
      </tr>`).join("");

    box.innerHTML = `
      <div class="kpi-grid kpi-grid-small">
        <div class="kpi"><span class="kpi-icon" aria-hidden="true">${icon("package")}</span>
          <strong>${Math.round(weekTotal)}</strong><small>وحدة فائض متوقعة خلال الفترة</small></div>
        <div class="kpi"><span class="kpi-icon" aria-hidden="true">${icon("calendar")}</span>
          <strong>${escapeHtml(dayLabel(dates[peakIndex]))}</strong><small>أعلى يوم متوقع (${Math.round(totals[peakIndex])} وحدة)</small></div>
        <div class="kpi"><span class="kpi-icon" aria-hidden="true">${icon("croissant")}</span>
          <strong>${escapeHtml(topCat.name)}</strong><small>أكتر صنف متوقع يفيض</small></div>
      </div>

      <h3 class="admin-title">الفائض المتوقع كل يوم (كل الأصناف)</h3>
      <div class="bar-chart" role="img" aria-label="الفائض المتوقع كل يوم">${bars}</div>

      <h3 class="admin-title">تفصيل الأصناف</h3>
      <p class="hint">دوس على أي رقم وهنجهّز لك نموذج عرض بالكمية دي. ومرّر المؤشر على الرقم لتشوف النطاق المتوقع (يغطي حوالي 80% من الحالات).</p>
      <div class="fc-scroll">
        <table class="fc-table">
          <thead><tr><th></th>${header}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <p class="hint">آخر تحديث للتوقعات: ${escapeHtml(updated)}. هي تقدير إحصائي مش وعد، ومبني حاليًا على بيانات تجريبية.</p>`;
  }

  function prefillOffer(categoryId, quantity, dateIso) {
    if (!locations.some(l => l.is_active)) {
      showToast("أضف فرعًا الأول من تبويب الفروع.");
      switchTab("locations");
      return;
    }

    switchTab("offers");

    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    $("offerExpiry").min = now.toISOString().slice(0, 16);
    $("offerPickup").min = $("offerExpiry").min;

    // نقترح الانتهاء الساعة 10 مساءً في اليوم المتوقع، ولو فات نخليه بعد 3 ساعات
    let expiry = new Date(`${dateIso}T22:00:00`);
    if (isNaN(expiry) || expiry.getTime() < Date.now() + 30 * 60000) expiry = new Date(Date.now() + 3 * 3600000);
    expiry.setMinutes(expiry.getMinutes() - expiry.getTimezoneOffset());

    offerForm.classList.remove("hidden");
    resetSmartPrice();
    $("offerCategory").value = String(categoryId);
    $("offerQuantity").value = String(Math.min(10000, Math.max(1, Math.round(quantity))));
    $("offerExpiry").value = expiry.toISOString().slice(0, 16);

    showToast("جهّزنا نموذج العرض بالكمية المتوقعة. اكتب السعر ودوس \"اقترح لي سعر\".");
    if (offerForm.scrollIntoView) offerForm.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  $("forecastBox").addEventListener("click", event => {
    const cell = event.target.closest("[data-fc-cat]");
    if (!cell) return;
    prefillOffer(Number(cell.dataset.fcCat), Number(cell.dataset.fcQty), cell.dataset.fcDate);
  });

  // ---------------- الفروع ----------------
  function renderLocations() {
    const list = $("locationsList");

    if (!locations.length) {
      list.innerHTML =
        '<p class="orders-empty">لسه ما أضفتش فروع. أضف فرعك الأول من النموذج.</p>';
      return;
    }

    list.innerHTML = locations.map(l => `
      <article class="offer-row">
        <div class="offer-main">
          <strong>${icon("map-pin")} ${escapeHtml(l.location_name || l.city)}</strong>
          <small>${escapeHtml([l.city, l.district, l.street, l.building_number].filter(Boolean).join(" - "))}</small>
          <small>${l.latitude != null && l.longitude != null ? `${icon("circle-check")} الموقع على الخريطة محدد` : "من غير إحداثيات"}</small>
        </div>
        <span class="badge ${l.is_active ? "badge-completed" : "badge-cancelled"}">
          ${l.is_active ? "نشط" : "غير نشط"}
        </span>
      </article>
    `).join("");
  }

  $("locGeo").addEventListener("click", () => {
    if (!navigator.geolocation) {
      showToast("المتصفح مش بيدعم تحديد الموقع.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      pos => {
        $("locLat").value = pos.coords.latitude.toFixed(6);
        $("locLng").value = pos.coords.longitude.toFixed(6);
        showToast("تم تحديد موقعك");
      },
      () => showToast("ما قدرناش نحدد موقعك. اكتب الإحداثيات بإيدك أو سيبها فاضية.")
    );
  });

  $("locationForm").addEventListener("submit", async event => {
    event.preventDefault();

    const message = $("locMessage");
    const submit = $("locSubmit");
    message.textContent = "";

    const name = $("locName").value.trim();
    const city = $("locCity").value.trim();
    const latText = $("locLat").value.trim();
    const lngText = $("locLng").value.trim();
    const lat = latText === "" ? null : Number(latText);
    const lng = lngText === "" ? null : Number(lngText);

    if (name.length < 2 || city.length < 2) {
      message.textContent = "اكتب اسم الفرع والمدينة.";
      return;
    }
    if ((lat === null) !== (lng === null)) {
      message.textContent = "اكتب خط العرض وخط الطول مع بعض، أو سيبهم فاضيين.";
      return;
    }
    if (lat !== null && (!(lat >= -90 && lat <= 90) || !(lng >= -180 && lng <= 180))) {
      message.textContent = "الإحداثيات غير صحيحة.";
      return;
    }

    submit.disabled = true;

    try {
      const { error } = await window.db.from("seller_locations").insert({
        seller_id: seller.seller_id,
        location_name: name,
        city: city,
        district: $("locDistrict").value.trim() || null,
        street: $("locStreet").value.trim() || null,
        building_number: $("locBuilding").value.trim() || null,
        latitude: lat,
        longitude: lng,
        is_active: true
      });

      if (error) throw error;

      $("locationForm").reset();
      showToast("تم إضافة الفرع", "ok");

      await loadLocations();
      renderLocations();

    } catch (error) {
      console.error("Location error:", error);
      message.textContent = friendlyError(error, "تعذر حفظ الفرع.");
    } finally {
      submit.disabled = false;
    }
  });

  // ---------------- طلبات البائع ----------------
  const NEXT_STEP = {
    Pending: { to: "Preparing", text: "ابدأ التجهيز" },
    Preparing: { to: "Ready", text: "الطلب جاهز" }
  };

  async function refreshOrdersBadge() {
    const { count } = await window.db
      .from("seller_orders")
      .select("seller_order_id", { count: "exact", head: true })
      .eq("seller_id", seller.seller_id)
      .eq("fulfillment_status", "Pending");

    const badge = $("ordersBadge");
    badge.textContent = count || 0;
    badge.classList.toggle("hidden", !count);
  }

  async function loadSellerOrders() {
    const list = $("sellerOrdersList");
    list.innerHTML = '<p class="orders-empty">جاري التحميل...</p>';

    const { data, error } = await window.db
      .from("seller_orders")
      .select(`
        seller_order_id, fulfillment_method, fulfillment_status,
        items_subtotal, delivery_fee, created_at,
        orders ( order_number, customer_notes ),
        order_items ( quantity, unit_price, products ( product_name ) ),
        addresses ( city, district, street, building_number, floor_number, apartment_number, delivery_notes )
      `)
      .eq("seller_id", seller.seller_id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      console.error("Seller orders error:", error);
      list.innerHTML = '<p class="orders-empty">تعذر تحميل الطلبات.</p>';
      return;
    }

    if (!data.length) {
      list.innerHTML = '<p class="orders-empty">لسه مفيش طلبات.</p>';
      return;
    }

    list.innerHTML = data.map(so => {
      const items = (so.order_items || []).map(item => `
        <li>
          <span>${escapeHtml(item.products?.product_name || "منتج")} × ${Number(item.quantity)}</span>
          <b>${fmtMoney(Number(item.unit_price) * Number(item.quantity))}</b>
        </li>
      `).join("");

      const isDelivery = so.fulfillment_method === "Delivery";
      const a = so.addresses;

      const addressLine = isDelivery && a
        ? `<div class="order-line">${icon("map-pin")} ${escapeHtml(
            [a.city, a.district, a.street,
             a.building_number ? `مبنى ${a.building_number}` : null,
             a.floor_number ? `دور ${a.floor_number}` : null,
             a.apartment_number ? `شقة ${a.apartment_number}` : null]
              .filter(Boolean).join(" - "))}
           ${a.delivery_notes ? `<br><small>${escapeHtml(a.delivery_notes)}</small>` : ""}</div>`
        : "";

      const notes = so.orders?.customer_notes
        ? `<div class="order-line">${icon("notebook-pen")} ${escapeHtml(so.orders.customer_notes)}</div>`
        : "";

      let action = "";
      const step = NEXT_STEP[so.fulfillment_status];

      if (step) {
        action = `<button class="button button-small button-primary" type="button"
                    data-advance="${Number(so.seller_order_id)}"
                    data-to="${step.to}">${step.text}</button>`;
      } else if (so.fulfillment_status === "Ready") {
        action = isDelivery
          ? '<small class="saving">في انتظار السائق، والطلب هيكتمل أوتوماتيك بعد التوصيل.</small>'
          : `<button class="button button-small button-primary" type="button"
               data-advance="${Number(so.seller_order_id)}"
               data-to="Completed">تم تسليم الطلب للزبون</button>`;
      }

      return `
        <article class="order-card">
          <header class="order-head">
            <div>
              <strong>${escapeHtml(so.orders?.order_number || "")}</strong>
              <small>${escapeHtml(fmtDate(so.created_at))}</small>
            </div>
            <span class="badge badge-seller-${escapeHtml(String(so.fulfillment_status).toLowerCase())}">
              ${escapeHtml(label(FULFILLMENT, so.fulfillment_status))}
            </span>
          </header>
          <div class="order-line">${isDelivery ? `${icon("truck")} توصيل` : `${icon("store")} استلام من الفرع`}</div>
          ${addressLine}
          ${notes}
          <ul class="order-items">${items}</ul>
          <footer class="order-foot">
            <div>الإجمالي: <b>${fmtMoney(Number(so.items_subtotal || 0) + Number(so.delivery_fee || 0))}</b></div>
            ${action}
          </footer>
        </article>
      `;
    }).join("");
  }

  $("sellerOrdersList").addEventListener("click", async event => {
    const button = event.target.closest("[data-advance]");
    if (!button) return;

    button.disabled = true;

    const { data, error } = await window.db
      .from("seller_orders")
      .update({ fulfillment_status: button.dataset.to })
      .eq("seller_order_id", Number(button.dataset.advance))
      .eq("seller_id", seller.seller_id)
      .select("seller_order_id");

    if (error || !data || !data.length) {
      console.error("Advance order error:", error);
      showToast(error ? friendlyError(error, "تعذر تحديث الطلب.") : "ما اتحدثش الطلب.", "error");
      button.disabled = false;
      return;
    }

    showToast("تم تحديث حالة الطلب", "ok");
    await loadSellerOrders();
    refreshOrdersBadge();
  });
})();
