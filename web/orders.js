// ================================================
// طلباتي: عرض الطلبات، إلغاء الطلب، وتقييم البائع
// بيعتمد على: window.db, showToast, escapeHtml, friendlyError, openAuthModal, loadProducts (من app.js)
// ================================================
(function () {
  "use strict";

  const $ = id => document.getElementById(id);
  const icon = window.frIcon;

  const ordersModal = $("ordersModal");
  const ordersList = $("ordersList");
  const reviewModal = $("reviewModal");
  const reviewForm = $("reviewForm");
  const openOrdersButton = $("openOrders");

  const ORDER_STATUS = {
    Pending: "قيد الانتظار",
    Confirmed: "تم التأكيد",
    Processing: "قيد التجهيز",
    Completed: "مكتمل",
    Cancelled: "ملغي"
  };

  const PAYMENT_STATUS = {
    Pending: "لم يُدفع بعد",
    Paid: "مدفوع",
    Failed: "لم يتم الدفع",
    Refunded: "تم الاسترداد"
  };

  const FULFILLMENT_STATUS = {
    Pending: "في انتظار البائع",
    Preparing: "قيد التحضير",
    Ready: "جاهز",
    Completed: "تم",
    Cancelled: "ملغي"
  };

  const DELIVERY_STATUS = {
    Unassigned: "في انتظار تعيين سائق",
    Assigned: "تم تعيين سائق",
    "Picked Up": "السائق استلم الطلب",
    "In Transit": "في الطريق إليك",
    Delivered: "تم التوصيل",
    Failed: "تعذر التوصيل"
  };

  const METHOD = { Pickup: "استلام من البائع", Delivery: "توصيل" };

  const label = (map, key) => map[key] || key || "";

  const fmtMoney = value =>
    `${Number(value || 0).toFixed(2).replace(/\.?0+$/, "")} ج.م`;

  const fmtDate = value => {
    const d = new Date(value);
    return isNaN(d)
      ? ""
      : d.toLocaleString("ar-EG-u-nu-latn", { dateStyle: "medium", timeStyle: "short" });
  };

  // ---------- هوية المستخدم الحالي (user_id في جدول users) ----------
  let cached = { authId: null, userId: null };

  async function currentUserId() {
    const { data } = await window.db.auth.getUser();
    const user = data?.user;

    if (!user) return null;
    if (cached.authId === user.id) return cached.userId;

    const { data: rows, error } = await window.db
      .from("users")
      .select("user_id")
      .eq("auth_id", user.id)
      .limit(1);

    if (error || !rows || !rows.length) return null;

    cached = { authId: user.id, userId: rows[0].user_id };
    return cached.userId;
  }

  // بيستخدمها seller.js
  window.frUserId = currentUserId;

  // ---------- إظهار زر "طلباتي" للمسجلين فقط ----------
  function setLoggedIn(isLoggedIn) {
    openOrdersButton.classList.toggle("hidden", !isLoggedIn);
    if (!isLoggedIn) closeOrders();
  }

  window.db.auth.getSession().then(({ data }) => {
    setLoggedIn(Boolean(data?.session));
  });

  window.db.auth.onAuthStateChange((_event, session) => {
    cached = { authId: null, userId: null };
    setLoggedIn(Boolean(session));
  });

  // ---------- تحميل الطلبات ----------
  const ORDER_SELECT = `
    order_id, order_number, order_date, total_amount, discount_amount,
    order_status, payment_status,
    seller_orders (
      seller_order_id, seller_id, fulfillment_method, fulfillment_status,
      sellers ( business_name ),
      order_items ( quantity, unit_price, products ( product_name ) ),
      deliveries ( delivery_status )
    )
  `;

  async function loadOrders() {
    ordersList.innerHTML = '<p class="orders-empty">جاري تحميل طلباتك...</p>';

    const userId = await currentUserId();

    if (!userId) {
      ordersList.innerHTML =
        '<p class="orders-empty">سجّل الدخول لعرض طلباتك.</p>';
      return;
    }

    const { data: orders, error } = await window.db
      .from("orders")
      .select(ORDER_SELECT)
      .eq("customer_id", userId)
      .order("order_date", { ascending: false })
      .limit(50);

    if (error) {
      console.error("Orders loading error:", error);
      ordersList.innerHTML =
        '<p class="orders-empty">تعذر تحميل الطلبات. جرّب تاني.</p>';
      return;
    }

    if (!orders || !orders.length) {
      ordersList.innerHTML =
        '<p class="orders-empty">لسه ما عملتش أي طلب. اختار منتج وابدأ!</p>';
      return;
    }

    // التقييمات اللي اتعملت قبل كده
    const reviewed = new Set();
    const completedIds = orders
      .filter(o => o.order_status === "Completed")
      .map(o => o.order_id);

    if (completedIds.length) {
      const { data: reviews } = await window.db
        .from("reviews")
        .select("order_id, seller_id")
        .eq("customer_id", userId)
        .in("order_id", completedIds);

      (reviews || []).forEach(r => reviewed.add(`${r.order_id}:${r.seller_id}`));
    }

    ordersList.innerHTML = orders.map(o => orderCard(o, reviewed)).join("");
  }

  function orderCard(order, reviewed) {
    const sellerOrders = order.seller_orders || [];

    const cancellable =
      ["Pending", "Confirmed"].includes(order.order_status) &&
      sellerOrders.length > 0 &&
      sellerOrders.every(so => so.fulfillment_status === "Pending");

    const sellersHtml = sellerOrders.map(so => {
      const name = so.sellers?.business_name || "بائع";

      const items = (so.order_items || []).map(item => `
        <li>
          <span>${escapeHtml(item.products?.product_name || "منتج")} × ${Number(item.quantity)}</span>
          <b>${fmtMoney(Number(item.unit_price) * Number(item.quantity))}</b>
        </li>
      `).join("");

      let deliveryLine = "";
      if (so.fulfillment_method === "Delivery") {
        const delivery = (so.deliveries || [])[0];
        deliveryLine = `<div class="order-line">${icon("truck")} ${escapeHtml(
          label(DELIVERY_STATUS, delivery?.delivery_status || "Unassigned")
        )}</div>`;
      }

      let reviewHtml = "";
      if (order.order_status === "Completed" && so.fulfillment_status === "Completed") {
        reviewHtml = reviewed.has(`${order.order_id}:${so.seller_id}`)
          ? `<span class="reviewed">${icon("circle-check")} تم تقييم البائع</span>`
          : `<button class="button button-small button-outline" type="button"
               data-review data-order="${Number(order.order_id)}"
               data-seller="${Number(so.seller_id)}"
               data-name="${escapeHtml(name)}">${icon("star")} قيّم ${escapeHtml(name)}</button>`;
      }

      return `
        <div class="order-seller">
          <div class="order-seller-head">
            <strong>${icon("store")} ${escapeHtml(name)}</strong>
            <span class="mini-status">${escapeHtml(label(FULFILLMENT_STATUS, so.fulfillment_status))}</span>
          </div>
          <div class="order-line">${escapeHtml(label(METHOD, so.fulfillment_method))}</div>
          ${deliveryLine}
          <ul class="order-items">${items}</ul>
          ${reviewHtml}
        </div>
      `;
    }).join("");

    const saving = Number(order.discount_amount || 0);

    return `
      <article class="order-card">
        <header class="order-head">
          <div>
            <strong>${escapeHtml(order.order_number)}</strong>
            <small>${escapeHtml(fmtDate(order.order_date))}</small>
          </div>
          <span class="badge badge-${escapeHtml(String(order.order_status).toLowerCase())}">
            ${escapeHtml(label(ORDER_STATUS, order.order_status))}
          </span>
        </header>

        ${sellersHtml}

        <footer class="order-foot">
          <div>
            <div>الإجمالي: <b>${fmtMoney(order.total_amount)}</b></div>
            <small>الدفع: ${escapeHtml(label(PAYMENT_STATUS, order.payment_status))}</small>
            ${saving > 0 ? `<small class="saving">${icon("sprout")} وفّرت ${fmtMoney(saving)}</small>` : ""}
          </div>
          ${cancellable
            ? `<button class="button button-small button-danger" type="button"
                 data-cancel="${Number(order.order_id)}">إلغاء الطلب</button>`
            : ""}
        </footer>
      </article>
    `;
  }

  // ---------- فتح وإغلاق النافذة ----------
  async function openOrders() {
    const userId = await currentUserId();

    if (!userId) {
      showToast("سجّل الدخول الأول عشان تشوف طلباتك.");
      openAuthModal("login");
      return;
    }

    ordersModal.classList.remove("hidden");
    loadOrders();
  }

  function closeOrders() {
    ordersModal.classList.add("hidden");
  }

  openOrdersButton.addEventListener("click", openOrders);
  $("closeOrders").addEventListener("click", closeOrders);

  ordersModal.addEventListener("click", event => {
    if (event.target === ordersModal) closeOrders();
  });

  // ---------- إلغاء طلب ----------
  async function cancelOrder(orderId, button) {
    if (!window.confirm("متأكد إنك عايز تلغي الطلب ده؟")) return;

    button.disabled = true;

    const { data, error } = await window.db.rpc("cancel_order", {
      p_order_id: orderId
    });

    if (error) {
      console.error("Cancel order error:", error);
      showToast(friendlyError(error, "تعذر إلغاء الطلب."), "error");
      button.disabled = false;
      return;
    }

    showToast(
      data?.refund_requested
        ? "تم إلغاء الطلب، وهتتم مراجعة استرداد المبلغ."
        : "تم إلغاء الطلب."
    );

    await loadOrders();

    // المخزون رجع، فنحدّث المنتجات
    if (typeof loadProducts === "function") loadProducts();
  }

  // ---------- تقييم البائع ----------
  const stars = [...document.querySelectorAll("#starInput [data-rating]")];
  const reviewMessage = $("reviewMessage");
  const reviewTarget = {orderId: null, sellerId: null, rating: 0};

  function paintStars() {
    stars.forEach(star => {
      const active = Number(star.dataset.rating) <= reviewTarget.rating;
      star.classList.toggle("active", active);
      star.setAttribute("aria-checked", String(Number(star.dataset.rating) === reviewTarget.rating));
    });
  }

  function openReview(orderId, sellerId, name) {
    reviewTarget.orderId = orderId;
    reviewTarget.sellerId = sellerId;
    reviewTarget.rating = 0;

    $("reviewSellerName").textContent = name;
    $("reviewComment").value = "";
    reviewMessage.textContent = "";
    paintStars();

    reviewModal.classList.remove("hidden");
  }

  function closeReview() {
    reviewModal.classList.add("hidden");
  }

  stars.forEach(star => {
    star.addEventListener("click", () => {
      reviewTarget.rating = Number(star.dataset.rating);
      paintStars();
    });
  });

  $("closeReview").addEventListener("click", closeReview);

  reviewModal.addEventListener("click", event => {
    if (event.target === reviewModal) closeReview();
  });

  reviewForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!reviewTarget.rating) {
      reviewMessage.textContent = "اختار عدد النجوم الأول.";
      return;
    }

    const submit = $("reviewSubmit");
    submit.disabled = true;
    reviewMessage.textContent = "";

    try {
      const userId = await currentUserId();
      if (!userId) throw new Error("Please sign in");

      const comment = $("reviewComment").value.trim();

      const { error } = await window.db.from("reviews").insert({
        customer_id: userId,
        seller_id: reviewTarget.sellerId,
        order_id: reviewTarget.orderId,
        rating: reviewTarget.rating,
        comment: comment || null
      });

      if (error) throw error;

      closeReview();
      showToast("شكرًا على تقييمك!", "ok");
      loadOrders();

    } catch (error) {
      console.error("Review error:", error);
      reviewMessage.textContent = friendlyError(error, "تعذر حفظ التقييم.");
    } finally {
      submit.disabled = false;
    }
  });

  // ---------- أزرار داخل قائمة الطلبات ----------
  ordersList.addEventListener("click", event => {
    const cancelButton = event.target.closest("[data-cancel]");
    if (cancelButton) {
      cancelOrder(Number(cancelButton.dataset.cancel), cancelButton);
      return;
    }

    const reviewButton = event.target.closest("[data-review]");
    if (reviewButton) {
      openReview(
        Number(reviewButton.dataset.order),
        Number(reviewButton.dataset.seller),
        reviewButton.dataset.name
      );
    }
  });
})();
