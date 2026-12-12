// ================================================
// لوحة الإدارة: إحصائيات الأثر، توثيق التجار والسواقين،
// تعيين السواقين على التوصيلات، ومراجعة الاستردادات
// بتظهر للحسابات اللي دورها Admin بس، والقاعدة بترفض أي حد غيرهم.
// بيعتمد على: window.db, showToast, escapeHtml, friendlyError (من app.js)
// ================================================
(function () {
  "use strict";

  const $ = id => document.getElementById(id);
  const icon = window.frIcon;

  const adminButton = $("openAdmin");
  const adminModal = $("adminModal");

  const fmtMoney = value =>
    `${Number(value || 0).toFixed(2).replace(/\.?0+$/, "")} ج.م`;

  const fmtNumber = value => Number(value || 0).toLocaleString("ar-EG-u-nu-latn");

  const fmtDate = value => {
    const d = new Date(value);
    return isNaN(d)
      ? ""
      : d.toLocaleString("ar-EG-u-nu-latn", { dateStyle: "medium", timeStyle: "short" });
  };

  const STATUS_LABEL = { Pending: "قيد المراجعة", Verified: "موثّق", Rejected: "مرفوض" };

  let stats = null;
  let currentTab = "overview";
  let sellerFilter = "Pending";
  let driverFilter = "Pending";

  // ---------- إظهار الزر للأدمن فقط ----------
  async function checkAdmin() {
    adminButton.classList.add("hidden");

    const { data: auth } = await window.db.auth.getUser();
    if (!auth?.user) return;

    const { data } = await window.db
      .from("users")
      .select("role")
      .eq("auth_id", auth.user.id)
      .limit(1);

    if (data && data[0] && data[0].role === "Admin") {
      adminButton.classList.remove("hidden");
    }
  }

  window.db.auth.getSession().then(() => checkAdmin());
  window.db.auth.onAuthStateChange(() => {
    // نأجل الاستعلام لحد ما يخلص تغيير حالة الدخول
    setTimeout(checkAdmin, 0);
  });

  // ---------- فتح وإغلاق ----------
  async function openAdmin() {
    adminModal.classList.remove("hidden");
    await loadStats();
    switchTab("overview");
  }

  function closeAdmin() {
    adminModal.classList.add("hidden");
  }

  adminButton.addEventListener("click", openAdmin);
  $("closeAdmin").addEventListener("click", closeAdmin);
  adminModal.addEventListener("click", event => {
    if (event.target === adminModal) closeAdmin();
  });

  const TABS = ["overview", "sellers", "drivers", "deliveries", "refunds"];

  function switchTab(name) {
    currentTab = name;

    document.querySelectorAll("#adminTabs [data-admin-tab]").forEach(tab => {
      tab.classList.toggle("active", tab.dataset.adminTab === name);
    });

    TABS.forEach(section => {
      $(`admin-${section}`).classList.toggle("hidden", section !== name);
    });

    if (name === "overview") renderOverview();
    if (name === "sellers") loadSellers();
    if (name === "drivers") loadDrivers();
    if (name === "deliveries") loadDeliveries();
    if (name === "refunds") loadRefunds();
  }

  $("adminTabs").addEventListener("click", event => {
    const tab = event.target.closest("[data-admin-tab]");
    if (tab) switchTab(tab.dataset.adminTab);
  });

  // ---------- الإحصائيات ----------
  async function loadStats() {
    const { data, error } = await window.db.rpc("admin_impact_stats");

    if (error) {
      console.error("Stats error:", error);
      showToast(friendlyError(error, "تعذر تحميل الإحصائيات."), "error");
      return;
    }

    stats = data;
    updateBadges();
  }

  function setBadge(id, count) {
    const badge = $(id);
    badge.textContent = fmtNumber(count);
    badge.classList.toggle("hidden", !count);
  }

  function updateBadges() {
    if (!stats) return;
    setBadge("badgeSellers", stats.pending_sellers);
    setBadge("badgeDrivers", stats.pending_drivers);
    setBadge("badgeDeliveries", stats.unassigned_deliveries);
    setBadge("badgeRefunds", stats.pending_refunds);
  }

  function kpi(name, value, text) {
    return `
      <div class="kpi">
        <span class="kpi-icon" aria-hidden="true">${icon(name)}</span>
        <strong>${escapeHtml(value)}</strong>
        <small>${escapeHtml(text)}</small>
      </div>`;
  }

  function renderOverview() {
    const box = $("admin-overview");

    if (!stats) {
      box.innerHTML = '<p class="orders-empty">تعذر تحميل الإحصائيات.</p>';
      return;
    }

    const days = stats.daily_orders || [];
    const max = Math.max(1, ...days.map(d => Number(d.orders)));

    const bars = days.map(d => {
      const height = Math.round((Number(d.orders) / max) * 100);
      const day = new Date(d.day + "T00:00:00").toLocaleDateString("ar-EG-u-nu-latn", { weekday: "short" });

      return `
        <div class="bar">
          <span class="bar-value">${fmtNumber(d.orders)}</span>
          <div class="bar-track"><div class="bar-fill" style="height:${Math.max(2, height)}%"></div></div>
          <small>${escapeHtml(day)}</small>
        </div>`;
    }).join("");

    const todo = [
      [stats.pending_sellers, "طلب انضمام تاجر", "sellers"],
      [stats.pending_drivers, "طلب انضمام سائق", "drivers"],
      [stats.unassigned_deliveries, "توصيلة بدون سائق", "deliveries"],
      [stats.pending_refunds, "استرداد ينتظر المراجعة", "refunds"]
    ].filter(item => Number(item[0]) > 0);

    box.innerHTML = `
      <h3 class="admin-title">الأثر</h3>
      <div class="kpi-grid">
        ${kpi("utensils", fmtNumber(stats.items_rescued), "قطعة أكل اتنقذت (طلبات مكتملة)")}
        ${kpi("wallet", fmtMoney(stats.money_saved), "وفّرها الزبائن")}
        ${kpi("circle-check", fmtNumber(stats.orders_completed), "طلب مكتمل")}
        ${kpi("tag", fmtNumber(stats.active_offers), "عرض متاح دلوقتي")}
        ${kpi("store", fmtNumber(stats.verified_sellers), "تاجر موثّق")}
        ${kpi("users", fmtNumber(stats.customers), "عميل")}
      </div>

      <div class="kpi-grid kpi-grid-small">
        ${kpi("hourglass", fmtNumber(stats.orders_active), "طلب جاري")}
        ${kpi("ban", fmtNumber(stats.orders_cancelled), "طلب ملغي")}
        ${kpi("package", fmtNumber(stats.items_reserved), "قطعة محجوزة")}
        ${kpi("star", stats.avg_rating ? Number(stats.avg_rating).toLocaleString("ar-EG-u-nu-latn") : "—",
              `متوسط التقييم (${fmtNumber(stats.reviews_count)} تقييم)`)}
      </div>

      <h3 class="admin-title">الطلبات في آخر 7 أيام</h3>
      <div class="bar-chart" role="img" aria-label="عدد الطلبات في آخر 7 أيام">${bars}</div>

      <h3 class="admin-title">محتاج انتباهك</h3>
      ${todo.length
        ? `<div class="todo-list">${todo.map(([count, text, tab]) => `
            <button type="button" class="todo-item" data-goto="${tab}">
              <b>${fmtNumber(count)}</b> ${escapeHtml(text)} <span aria-hidden="true">←</span>
            </button>`).join("")}</div>`
        : '<p class="orders-empty">كل حاجة تمام، مفيش حاجة معلّقة</p>'}
    `;
  }

  $("admin-overview").addEventListener("click", event => {
    const item = event.target.closest("[data-goto]");
    if (item) switchTab(item.dataset.goto);
  });

  // ---------- مراجعة التجار والسواقين ----------
  function filterChips(selected, kind) {
    return `<div class="dash-tabs">${["Pending", "Verified", "Rejected"].map(s => `
      <button type="button" class="filter-chip ${s === selected ? "active" : ""}"
              data-filter-${kind}="${s}">${STATUS_LABEL[s]}</button>`).join("")}</div>`;
  }

  function reviewButtons(kind, id, status) {
    const attrs = `data-review-${kind}="${Number(id)}"`;
    const approve = `<button class="button button-small button-primary" type="button" ${attrs} data-to="Verified">توثيق</button>`;
    const reject = `<button class="button button-small button-danger" type="button" ${attrs} data-to="Rejected">رفض</button>`;

    if (status === "Pending") return approve + reject;
    if (status === "Verified") return reject.replace(">رفض<", ">إلغاء التوثيق<");
    return approve;
  }

  async function loadSellers() {
    const box = $("admin-sellers");
    box.innerHTML = filterChips(sellerFilter, "seller") + '<p class="orders-empty">جاري التحميل...</p>';

    const { data, error } = await window.db
      .from("sellers")
      .select(`
        seller_id, business_name, business_type, description, verification_status, created_at,
        users ( full_name, email, phone )
      `)
      .eq("verification_status", sellerFilter)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error("Sellers error:", error);
      box.innerHTML = filterChips(sellerFilter, "seller") + '<p class="orders-empty">تعذر تحميل التجار.</p>';
      return;
    }

    const rows = data.map(s => `
      <article class="offer-row">
        <div class="offer-main">
          <strong>${icon("store")} ${escapeHtml(s.business_name)}</strong>
          <small>${escapeHtml(s.business_type || "")}${s.description ? " · " + escapeHtml(s.description) : ""}</small>
          <small>${icon("user")} ${escapeHtml(s.users?.full_name || "")} · ${escapeHtml(s.users?.email || "")} ${s.users?.phone ? "· " + escapeHtml(s.users.phone) : ""}</small>
          <small>${escapeHtml(fmtDate(s.created_at))}</small>
        </div>
        <span class="badge badge-${s.verification_status === "Verified" ? "completed" : s.verification_status === "Rejected" ? "cancelled" : "pending"}">
          ${escapeHtml(STATUS_LABEL[s.verification_status] || s.verification_status)}
        </span>
        <div class="offer-actions">${reviewButtons("seller", s.seller_id, s.verification_status)}</div>
      </article>`).join("");

    box.innerHTML = filterChips(sellerFilter, "seller") +
      (rows ? `<div class="orders-list">${rows}</div>` : '<p class="orders-empty">مفيش طلبات في القسم ده.</p>');
  }

  async function loadDrivers() {
    const box = $("admin-drivers");
    box.innerHTML = filterChips(driverFilter, "driver") + '<p class="orders-empty">جاري التحميل...</p>';

    const { data, error } = await window.db
      .from("delivery_drivers")
      .select(`
        driver_id, full_name, phone, vehicle_type, availability_status, verification_status,
        users ( email )
      `)
      .eq("verification_status", driverFilter)
      .order("driver_id", { ascending: false })
      .limit(100);

    if (error) {
      console.error("Drivers error:", error);
      box.innerHTML = filterChips(driverFilter, "driver") + '<p class="orders-empty">تعذر تحميل السواقين.</p>';
      return;
    }

    const rows = data.map(d => `
      <article class="offer-row">
        <div class="offer-main">
          <strong>${icon("bike")} ${escapeHtml(d.full_name)}</strong>
          <small>${escapeHtml(d.phone || "")} · ${escapeHtml(d.vehicle_type || "")}</small>
          <small>${escapeHtml(d.users?.email || "")}</small>
        </div>
        <span class="badge badge-${d.verification_status === "Verified" ? "completed" : d.verification_status === "Rejected" ? "cancelled" : "pending"}">
          ${escapeHtml(STATUS_LABEL[d.verification_status] || d.verification_status)}
        </span>
        <div class="offer-actions">${reviewButtons("driver", d.driver_id, d.verification_status)}</div>
      </article>`).join("");

    box.innerHTML = filterChips(driverFilter, "driver") +
      (rows ? `<div class="orders-list">${rows}</div>` : '<p class="orders-empty">مفيش سواقين في القسم ده.</p>');
  }

  async function review(kind, id, status) {
    const verb = status === "Verified" ? "توثيق" : "رفض أو إلغاء توثيق";

    if (!window.confirm(`متأكد إنك عايز ${verb} الطلب ده؟`)) return;

    const { error } = await window.db.rpc(
      kind === "seller" ? "admin_review_seller" : "admin_review_driver",
      kind === "seller"
        ? { p_seller_id: id, p_status: status }
        : { p_driver_id: id, p_status: status }
    );

    if (error) {
      console.error("Review error:", error);
      showToast(friendlyError(error, "تعذر تنفيذ العملية."), "error");
      return;
    }

    if (status === "Verified") showToast("تم التوثيق", "ok"); else showToast("تم الرفض");
    await loadStats();
    if (kind === "seller") loadSellers(); else loadDrivers();
  }

  $("admin-sellers").addEventListener("click", event => {
    const chip = event.target.closest("[data-filter-seller]");
    if (chip) { sellerFilter = chip.dataset.filterSeller; loadSellers(); return; }

    const button = event.target.closest("[data-review-seller]");
    if (button) review("seller", Number(button.dataset.reviewSeller), button.dataset.to);
  });

  $("admin-drivers").addEventListener("click", event => {
    const chip = event.target.closest("[data-filter-driver]");
    if (chip) { driverFilter = chip.dataset.filterDriver; loadDrivers(); return; }

    const button = event.target.closest("[data-review-driver]");
    if (button) review("driver", Number(button.dataset.reviewDriver), button.dataset.to);
  });

  // ---------- تعيين السواقين ----------
  async function loadDeliveries() {
    const box = $("admin-deliveries");
    box.innerHTML = '<p class="orders-empty">جاري التحميل...</p>';

    const [deliveries, drivers] = await Promise.all([
      window.db
        .from("deliveries")
        .select(`
          delivery_id, seller_order_id,
          addresses ( city, district, street, building_number ),
          seller_orders ( fulfillment_status, orders ( order_number ), sellers ( business_name ) )
        `)
        .eq("delivery_status", "Unassigned")
        .order("delivery_id", { ascending: true })
        .limit(100),
      window.db
        .from("delivery_drivers")
        .select("driver_id, full_name, availability_status")
        .eq("verification_status", "Verified")
        .order("full_name", { ascending: true })
    ]);

    if (deliveries.error || drivers.error) {
      console.error("Deliveries error:", deliveries.error || drivers.error);
      box.innerHTML = '<p class="orders-empty">تعذر تحميل التوصيلات.</p>';
      return;
    }

    const open = deliveries.data.filter(d => d.seller_orders?.fulfillment_status !== "Cancelled");

    if (!open.length) {
      box.innerHTML = '<p class="orders-empty">مفيش توصيلات مستنية سائق</p>';
      return;
    }

    if (!drivers.data.length) {
      box.innerHTML = '<p class="orders-empty">مفيش سواقين موثّقين. وثّق سائق الأول من تبويب السواقين.</p>';
      return;
    }

    const options = drivers.data.map(d => `
      <option value="${Number(d.driver_id)}">${escapeHtml(d.full_name)}${d.availability_status !== "Available" ? " (مش متاح)" : ""}</option>`).join("");

    box.innerHTML = `<div class="orders-list">${open.map(d => {
      const a = d.addresses || {};
      return `
        <article class="offer-row">
          <div class="offer-main">
            <strong>${escapeHtml(d.seller_orders?.orders?.order_number || "")}</strong>
            <small>${icon("store")} من: ${escapeHtml(d.seller_orders?.sellers?.business_name || "")}</small>
            <small>${icon("map-pin")} إلى: ${escapeHtml([a.city, a.district, a.street, a.building_number].filter(Boolean).join(" - "))}</small>
          </div>
          <select aria-label="اختار السائق" data-driver-for="${Number(d.delivery_id)}">${options}</select>
          <button class="button button-small button-primary" type="button" data-assign="${Number(d.delivery_id)}">تعيين</button>
        </article>`;
    }).join("")}</div>`;
  }

  $("admin-deliveries").addEventListener("click", async event => {
    const button = event.target.closest("[data-assign]");
    if (!button) return;

    const deliveryId = Number(button.dataset.assign);
    const select = $("admin-deliveries").querySelector(`[data-driver-for="${deliveryId}"]`);

    button.disabled = true;

    const { error } = await window.db.rpc("admin_assign_driver", {
      p_delivery_id: deliveryId,
      p_driver_id: Number(select.value)
    });

    if (error) {
      console.error("Assign error:", error);
      showToast(friendlyError(error, "تعذر تعيين السائق."), "error");
      button.disabled = false;
      return;
    }

    showToast("تم تعيين السائق", "ok");
    await loadStats();
    loadDeliveries();
  });

  // ---------- الاستردادات ----------
  async function loadRefunds() {
    const box = $("admin-refunds");
    box.innerHTML = '<p class="orders-empty">جاري التحميل...</p>';

    const { data, error } = await window.db
      .from("refunds")
      .select(`
        refund_id, amount, reason, created_at,
        payments ( payment_method, orders ( order_number ) )
      `)
      .eq("refund_status", "Pending")
      .order("created_at", { ascending: true })
      .limit(100);

    if (error) {
      console.error("Refunds error:", error);
      box.innerHTML = '<p class="orders-empty">تعذر تحميل الاستردادات.</p>';
      return;
    }

    if (!data.length) {
      box.innerHTML = '<p class="orders-empty">مفيش استردادات معلّقة</p>';
      return;
    }

    box.innerHTML = `<div class="orders-list">${data.map(r => `
      <article class="offer-row">
        <div class="offer-main">
          <strong>${escapeHtml(r.payments?.orders?.order_number || "")}</strong>
          <small>${fmtMoney(r.amount)} · ${escapeHtml(r.payments?.payment_method || "")}</small>
          <small>${escapeHtml(r.reason || "")} · ${escapeHtml(fmtDate(r.created_at))}</small>
        </div>
        <button class="button button-small button-primary" type="button" data-refund="${Number(r.refund_id)}">تم رد المبلغ</button>
      </article>`).join("")}</div>`;
  }

  $("admin-refunds").addEventListener("click", async event => {
    const button = event.target.closest("[data-refund]");
    if (!button) return;

    if (!window.confirm("اتأكد إنك رديت المبلغ للزبون فعلًا قبل ما تأكد.")) return;

    button.disabled = true;

    const { error } = await window.db.rpc("admin_complete_refund", {
      p_refund_id: Number(button.dataset.refund)
    });

    if (error) {
      console.error("Refund error:", error);
      showToast(friendlyError(error, "تعذر تأكيد الاسترداد."), "error");
      button.disabled = false;
      return;
    }

    showToast("تم تأكيد الاسترداد", "ok");
    await loadStats();
    loadRefunds();
  });
})();
