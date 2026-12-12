// ================================================
// صفحة حسابي: بياناتي، الأمان، العناوين، وضع البائع، وضع السائق
// بتفتح لما العميل يضغط على صورته/اسمه في الأعلى.
// بيعتمد على: window.db, showToast, escapeHtml, friendlyError, openAuthModal,
// updateAuthUI, setDisplayName, loadCustomerAddresses (من app.js)
// ================================================
(function () {
  "use strict";

  const $ = id => document.getElementById(id);
  const icon = window.frIcon;

  const page = $("accountPage");

  let authUser = null;
  let profile = null;   // { user_id, full_name, phone, email, role }
  let seller = null;
  let driver = null;
  let driverFilter = "active";
  let editingAddress = null;

  const SELLER_TYPES = ["مخبز", "مطعم", "كافيه", "سوبرماركت", "محل بقالة", "محل ألبان", "أخرى"];

  const VEHICLES = [
    ["Motorcycle", "دراجة نارية"],
    ["Bicycle", "دراجة هوائية"],
    ["Car", "سيارة"],
    ["Other", "أخرى"]
  ];

  const VERIFY_LABEL = { Pending: "قيد المراجعة", Verified: "موثّق", Rejected: "مرفوض" };

  const DELIVERY_LABEL = {
    Assigned: "جاهز للاستلام من البائع",
    "Picked Up": "استلمت الطلب",
    "In Transit": "في الطريق للزبون",
    Delivered: "تم التسليم",
    Failed: "تعذر التوصيل"
  };

  const say = (element, text, ok = false) => {
    element.textContent = text || "";
    element.classList.toggle("ok", Boolean(ok));
  };

  const fmtDate = value => {
    const d = new Date(value);
    return isNaN(d)
      ? ""
      : d.toLocaleString("ar-EG-u-nu-latn", { dateStyle: "medium", timeStyle: "short" });
  };

  const options = (list, selected) => list.map(item => {
    const [value, text] = Array.isArray(item) ? item : [item, item];
    return `<option value="${escapeHtml(value)}"${value === selected ? " selected" : ""}>${escapeHtml(text)}</option>`;
  }).join("");

  // ================================================
  // تحميل بيانات الحساب
  // ================================================
  async function loadProfile() {
    const { data: auth } = await window.db.auth.getUser();
    authUser = auth?.user || null;

    if (!authUser) return null;

    const { data, error } = await window.db
      .from("users")
      .select("user_id, full_name, phone, email, role")
      .eq("auth_id", authUser.id)
      .limit(1);

    if (error || !data || !data.length) return null;

    profile = data[0];
    setDisplayName(profile.full_name);
    return profile;
  }

  function fillHeader() {
    $("accountName").textContent = profile.full_name;
    $("accountEmail").textContent = profile.email;
    $("accountAvatar").textContent = Array.from(profile.full_name.trim())[0] || "؟";

    $("profileName").value = profile.full_name;
    $("profilePhone").value = profile.phone || "";
    $("profileEmailShown").value = profile.email;

    const pending = authUser?.new_email;
    say($("emailMessage"), pending ? `في تغيير إيميل معلّق إلى ${pending}. لازم تأكده من الرسالة اللي وصلتك.` : "", true);

    $("modeAdmin").classList.toggle("hidden", profile.role !== "Admin");
  }

  // ================================================
  // فتح وإغلاق الصفحة
  // ================================================
  async function openAccountPage() {
    const loaded = await loadProfile();

    if (!loaded) {
      showToast("سجّل الدخول الأول.");
      openAuthModal("login");
      return;
    }

    fillHeader();

    page.classList.remove("hidden");
    document.body.classList.add("no-scroll");

    if (window.location.hash !== "#account") {
      window.history.pushState(null, "", "#account");
    }

    setMode("customer");
    setCustomerTab("profile");
    loadModeStatuses();
  }

  function closeAccountPage() {
    page.classList.add("hidden");
    document.body.classList.remove("no-scroll");

    if (window.location.hash === "#account") {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }

  window.openAccountPage = openAccountPage;

  $("accountBack").addEventListener("click", closeAccountPage);

  window.addEventListener("hashchange", () => {
    if (window.location.hash !== "#account") {
      page.classList.add("hidden");
      document.body.classList.remove("no-scroll");
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || page.classList.contains("hidden")) return;
    if (document.querySelector(".modal-backdrop:not(.hidden)")) return;
    closeAccountPage();
  });

  $("accountLogout").addEventListener("click", async () => {
    const { error } = await window.db.auth.signOut();

    if (error) {
      showToast("تعذر تسجيل الخروج");
      return;
    }

    updateAuthUI(null);
    closeAccountPage();
    showToast("تم تسجيل الخروج");
  });

  // ================================================
  // الأوضاع: زبون / بائع / سائق / إدارة
  // ================================================
  function setMode(mode) {
    document.querySelectorAll("#modeSwitch [data-mode]").forEach(button => {
      button.classList.toggle("active", button.dataset.mode === mode);
    });

    document.querySelectorAll("[data-mode-panel]").forEach(panel => {
      panel.classList.toggle("hidden", panel.dataset.modePanel !== mode);
    });

    if (mode === "seller") renderSellerPanel();
    if (mode === "driver") renderDriverPanel();
  }

  $("modeSwitch").addEventListener("click", event => {
    const button = event.target.closest("[data-mode]");
    if (button) setMode(button.dataset.mode);
  });

  function setBadge(id, text) {
    const badge = $(id);
    badge.textContent = text || "";
    badge.classList.toggle("hidden", !text);
  }

  async function fetchSeller() {
    const { data, error } = await window.db
      .from("sellers")
      .select("seller_id, business_name, business_type, description, verification_status")
      .eq("user_id", profile.user_id)
      .limit(1);

    if (error) throw error;
    return data && data.length ? data[0] : null;
  }

  async function fetchDriver() {
    const { data, error } = await window.db
      .from("delivery_drivers")
      .select("driver_id, full_name, phone, vehicle_type, availability_status, verification_status")
      .eq("user_id", profile.user_id)
      .limit(1);

    if (error) throw error;
    return data && data.length ? data[0] : null;
  }

  async function loadModeStatuses() {
    try {
      [seller, driver] = await Promise.all([fetchSeller(), fetchDriver()]);
      setBadge("sellerModeStatus", seller ? VERIFY_LABEL[seller.verification_status] : "");
      setBadge("driverModeStatus", driver ? VERIFY_LABEL[driver.verification_status] : "");
    } catch (error) {
      console.error("Mode status error:", error);
    }
  }

  // ================================================
  // وضع الزبون: التبويبات
  // ================================================
  const CUSTOMER_TABS = ["profile", "security", "addresses", "orders"];

  function setCustomerTab(name) {
    document.querySelectorAll("#customerTabs [data-ctab]").forEach(tab => {
      tab.classList.toggle("active", tab.dataset.ctab === name);
    });

    CUSTOMER_TABS.forEach(section => {
      $(`cust-${section}`).classList.toggle("hidden", section !== name);
    });

    if (name === "addresses") loadAddressList();
  }

  $("customerTabs").addEventListener("click", event => {
    const tab = event.target.closest("[data-ctab]");
    if (tab) setCustomerTab(tab.dataset.ctab);
  });

  // ---------- بياناتي ----------
  $("profileForm").addEventListener("submit", async event => {
    event.preventDefault();

    const message = $("profileMessage");
    const submit = $("profileSubmit");
    const name = $("profileName").value.trim();
    const phone = $("profilePhone").value.trim();

    say(message, "");

    if (name.length < 2) {
      say(message, "اكتب اسمك (حرفين على الأقل).");
      return;
    }
    if (phone && !/^[0-9+\s-]{7,20}$/.test(phone)) {
      say(message, "رقم الموبايل غير صحيح.");
      return;
    }

    submit.disabled = true;

    try {
      const { data, error } = await window.db
        .from("users")
        .update({ full_name: name, phone: phone || null })
        .eq("user_id", profile.user_id)
        .select("user_id");

      if (error) throw error;
      if (!data || !data.length) throw new Error("not saved");

      profile.full_name = name;
      profile.phone = phone || null;
      setDisplayName(name);
      fillHeader();
      say(message, "تم حفظ بياناتك", true);

    } catch (error) {
      console.error("Profile error:", error);
      say(message, friendlyError(error, "تعذر حفظ البيانات."));
    } finally {
      submit.disabled = false;
    }
  });

  // ---------- تغيير الإيميل ----------
  $("emailForm").addEventListener("submit", async event => {
    event.preventDefault();

    const message = $("emailMessage");
    const submit = $("emailSubmit");
    const email = $("newEmail").value.trim().toLowerCase();

    say(message, "");

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      say(message, "اكتب إيميل صحيح.");
      return;
    }
    if (email === String(authUser.email).toLowerCase()) {
      say(message, "ده نفس إيميلك الحالي.");
      return;
    }

    submit.disabled = true;

    try {
      const { error } = await window.db.auth.updateUser(
        { email },
        { emailRedirectTo: window.location.origin }
      );

      if (error) throw error;

      $("newEmail").value = "";
      say(message, "بعتنالك رسالة تأكيد على الإيميل الجديد. الإيميل بيتغيّر بعد ما تضغط على الرابط اللي فيها.", true);

    } catch (error) {
      console.error("Email change error:", error);
      say(message, friendlyError(error, "تعذر تغيير الإيميل."));
    } finally {
      submit.disabled = false;
    }
  });

  // ---------- تغيير كلمة المرور ----------
  $("passwordForm").addEventListener("submit", async event => {
    event.preventDefault();

    const message = $("passwordMessage");
    const submit = $("passwordSubmit");
    const current = $("pwCurrent").value;
    const next = $("pwNew").value;
    const confirmation = $("pwConfirm").value;

    say(message, "");

    if (next.length < 8) {
      say(message, "كلمة المرور الجديدة لازم تكون 8 حروف على الأقل.");
      return;
    }
    if (next !== confirmation) {
      say(message, "تأكيد كلمة المرور مش مطابق.");
      return;
    }
    if (next === current) {
      say(message, "اختار كلمة مرور مختلفة عن الحالية.");
      return;
    }

    submit.disabled = true;

    try {
      // نتأكد إنه صاحب الحساب فعلًا قبل التغيير
      const { error: checkError } = await window.db.auth.signInWithPassword({
        email: authUser.email,
        password: current
      });

      if (checkError) {
        say(message, "كلمة المرور الحالية غير صحيحة.");
        return;
      }

      const { error } = await window.db.auth.updateUser({ password: next });
      if (error) throw error;

      $("passwordForm").reset();
      say(message, "تم تغيير كلمة المرور", true);

    } catch (error) {
      console.error("Password error:", error);
      say(message, friendlyError(error, "تعذر تغيير كلمة المرور."));
    } finally {
      submit.disabled = false;
    }
  });

  // ---------- العناوين ----------
  const addressForm = $("addressForm");

  function addressLine(a) {
    return [
      a.city, a.district, a.street,
      a.building_number ? `مبنى ${a.building_number}` : null,
      a.floor_number ? `دور ${a.floor_number}` : null,
      a.apartment_number ? `شقة ${a.apartment_number}` : null
    ].filter(Boolean).join(" - ");
  }

  let addresses = [];

  async function loadAddressList() {
    const list = $("addressList");
    list.innerHTML = '<p class="orders-empty">جاري التحميل...</p>';

    const { data, error } = await window.db
      .from("addresses")
      .select("address_id, address_label, city, district, street, building_number, floor_number, apartment_number, delivery_notes")
      .eq("user_id", profile.user_id)
      .order("address_id", { ascending: false });

    if (error) {
      console.error("Address list error:", error);
      list.innerHTML = '<p class="orders-empty">تعذر تحميل العناوين.</p>';
      return;
    }

    addresses = data || [];

    if (!addresses.length) {
      list.innerHTML = '<p class="orders-empty">لسه ما أضفتش عناوين.</p>';
      return;
    }

    list.innerHTML = addresses.map(a => `
      <article class="offer-row">
        <div class="offer-main">
          <strong>${icon("house")} ${escapeHtml(a.address_label || "عنوان")}</strong>
          <small>${escapeHtml(addressLine(a))}</small>
          ${a.delivery_notes ? `<small>${icon("notebook-pen")} ${escapeHtml(a.delivery_notes)}</small>` : ""}
        </div>
        <div class="offer-actions">
          <button class="button button-small button-outline" type="button" data-edit-address="${Number(a.address_id)}">تعديل</button>
          <button class="button button-small button-danger" type="button" data-delete-address="${Number(a.address_id)}">حذف</button>
        </div>
      </article>`).join("");
  }

  // بتستدعيها app.js بعد إضافة عنوان جديد
  window.frRefreshAddresses = () => {
    if (!page.classList.contains("hidden")) loadAddressList();
  };

  function resetAddressEditing() {
    editingAddress = null;
    addressForm.reset();
    $("addressCancelEdit").classList.add("hidden");
    addressForm.querySelector('button[type="submit"]').textContent = "حفظ العنوان";
    $("addressFormTitle").textContent = "إضافة عنوان";
    say($("saveAddressMessage"), "");
  }

  $("addressCancelEdit").addEventListener("click", resetAddressEditing);

  $("addressList").addEventListener("click", async event => {
    const edit = event.target.closest("[data-edit-address]");

    if (edit) {
      const a = addresses.find(x => x.address_id === Number(edit.dataset.editAddress));
      if (!a) return;

      editingAddress = a.address_id;
      $("addressLabel").value = a.address_label || "";
      $("addressCity").value = a.city || "";
      $("addressDistrict").value = a.district || "";
      $("addressStreet").value = a.street || "";
      $("addressBuilding").value = a.building_number || "";
      $("addressFloor").value = a.floor_number || "";
      $("addressApartment").value = a.apartment_number || "";
      $("addressNotes").value = a.delivery_notes || "";
      $("addressCancelEdit").classList.remove("hidden");
      addressForm.querySelector('button[type="submit"]').textContent = "حفظ التعديل";
      $("addressFormTitle").textContent = `تعديل العنوان: ${a.address_label || a.city || ""}`;
      if (addressForm.scrollIntoView) {
        addressForm.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

    const del = event.target.closest("[data-delete-address]");

    if (del) {
      if (!window.confirm("متأكد إنك عايز تحذف العنوان ده؟")) return;

      const { data, error } = await window.db
        .from("addresses")
        .delete()
        .eq("address_id", Number(del.dataset.deleteAddress))
        .eq("user_id", profile.user_id)
        .select("address_id");

      if (error) {
        console.error("Address delete error:", error);
        showToast(friendlyError(error, "تعذر حذف العنوان."), "error");
        return;
      }

      if (!data || !data.length) {
        showToast("العنوان مش موجود.");
        return;
      }

      showToast("تم حذف العنوان");
      if (editingAddress === Number(del.dataset.deleteAddress)) resetAddressEditing();
      loadAddressList();
      if (typeof loadCustomerAddresses === "function") loadCustomerAddresses();
    }
  });

  // لما نكون في وضع التعديل، نحفظ التعديل بدل إضافة عنوان جديد
  // (بنسمع في مرحلة الـ capture عشان نسبق المعالج القديم في app.js)
  page.addEventListener("submit", async event => {
    if (event.target !== addressForm || editingAddress === null) return;

    event.preventDefault();
    event.stopPropagation();

    const message = $("saveAddressMessage");
    const city = $("addressCity").value.trim();

    if (!city) {
      say(message, "اكتب اسم المدينة أو المحافظة.");
      return;
    }

    const values = {
      address_label: $("addressLabel").value.trim() || null,
      city,
      district: $("addressDistrict").value.trim() || null,
      street: $("addressStreet").value.trim() || null,
      building_number: $("addressBuilding").value.trim() || null,
      floor_number: $("addressFloor").value.trim() || null,
      apartment_number: $("addressApartment").value.trim() || null,
      delivery_notes: $("addressNotes").value.trim() || null
    };

    const { data, error } = await window.db
      .from("addresses")
      .update(values)
      .eq("address_id", editingAddress)
      .eq("user_id", profile.user_id)
      .select("address_id");

    if (error || !data || !data.length) {
      console.error("Address update error:", error);
      say(message, "تعذر حفظ التعديل: " + (error ? friendlyError(error, "حاول مرة أخرى.") : "العنوان مش موجود."));
      return;
    }

    resetAddressEditing();
    say(message, "تم حفظ التعديل", true);
    loadAddressList();
    if (typeof loadCustomerAddresses === "function") loadCustomerAddresses();
  }, true);

  // ---------- طلباتي والإدارة (بيفتحوا النوافذ الموجودة) ----------
  $("accountOpenOrders").addEventListener("click", () => $("openOrders").click());
  $("accountOpenAdmin").addEventListener("click", () => $("openAdmin").click());

  // ================================================
  // وضع البائع
  // ================================================
  async function renderSellerPanel() {
    const box = $("sellerPanel");
    box.innerHTML = '<p class="orders-empty">جاري التحميل...</p>';

    try {
      seller = await fetchSeller();
    } catch (error) {
      console.error("Seller panel error:", error);
      box.innerHTML = '<p class="orders-empty">تعذر تحميل بيانات البائع.</p>';
      return;
    }

    setBadge("sellerModeStatus", seller ? VERIFY_LABEL[seller.verification_status] : "");

    if (!seller) {
      box.innerHTML = `
        <form class="account-card" id="acSellerApply">
          <h3>انضم كبائع</h3>
          <p class="hint">املا بيانات نشاطك، والإدارة هتراجع الطلب. بعد الموافقة هتقدر تنشر عروض الفائض وتستلم الطلبات.</p>
          <label for="acSellerName">اسم النشاط</label>
          <input id="acSellerName" type="text" maxlength="120" required placeholder="مثال: مخبز الأمل">
          <label for="acSellerType">نوع النشاط</label>
          <select id="acSellerType">${options(SELLER_TYPES)}</select>
          <label for="acSellerDesc">وصف مختصر (اختياري)</label>
          <textarea id="acSellerDesc" rows="3" maxlength="500"></textarea>
          <p class="form-message" id="acSellerMsg" role="status" aria-live="polite"></p>
          <button class="button button-primary" type="submit">إرسال طلب الانضمام</button>
        </form>`;
      return;
    }

    const status = seller.verification_status;
    const banner = status === "Verified"
      ? `<p class="status-banner ok">${icon("circle-check")} حسابك كبائع موثّق.</p>`
      : status === "Rejected"
        ? '<p class="status-banner bad">للأسف تم رفض طلب الانضمام. تواصل مع الإدارة لمعرفة التفاصيل.</p>'
        : `<p class="status-banner wait">${icon("hourglass")} طلبك قيد المراجعة من الإدارة. هتقدر تفتح لوحة البائع بعد الموافقة.</p>`;

    const types = SELLER_TYPES.includes(seller.business_type) || !seller.business_type
      ? SELLER_TYPES
      : [seller.business_type, ...SELLER_TYPES];

    box.innerHTML = `
      ${banner}
      <form class="account-card" id="acSellerEdit">
        <h3>بيانات النشاط</h3>
        <label for="acSellerName">اسم النشاط</label>
        <input id="acSellerName" type="text" maxlength="120" required value="${escapeHtml(seller.business_name)}">
        <label for="acSellerType">نوع النشاط</label>
        <select id="acSellerType">${options(types, seller.business_type)}</select>
        <label for="acSellerDesc">الوصف</label>
        <textarea id="acSellerDesc" rows="3" maxlength="500">${escapeHtml(seller.description || "")}</textarea>
        <p class="form-message" id="acSellerMsg" role="status" aria-live="polite"></p>
        <button class="button button-primary" type="submit">حفظ البيانات</button>
      </form>
      ${status === "Verified"
        ? `<button class="button button-primary full-width" type="button" id="acOpenDashboard">${icon("store")} فتح لوحة البائع (العروض والفروع والطلبات)</button>`
        : ""}`;
  }

  $("sellerPanel").addEventListener("submit", async event => {
    event.preventDefault();

    const form = event.target;
    const message = $("acSellerMsg");
    const name = $("acSellerName").value.trim();

    say(message, "");

    if (name.length < 2) {
      say(message, "اكتب اسم النشاط.");
      return;
    }

    const values = {
      business_name: name,
      business_type: $("acSellerType").value || null,
      description: $("acSellerDesc").value.trim() || null
    };

    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;

    try {
      if (form.id === "acSellerApply") {
        const { error } = await window.db
          .from("sellers")
          .insert({ ...values, user_id: profile.user_id });

        if (error) throw error;

        showToast("تم إرسال طلب الانضمام", "ok");
        await renderSellerPanel();

      } else {
        const { data, error } = await window.db
          .from("sellers")
          .update(values)
          .eq("seller_id", seller.seller_id)
          .select("seller_id");

        if (error) throw error;
        if (!data || !data.length) throw new Error("not saved");

        say(message, "تم حفظ البيانات", true);
      }
    } catch (error) {
      console.error("Seller form error:", error);
      say(message, friendlyError(error, "تعذر حفظ البيانات."));
    } finally {
      submit.disabled = false;
    }
  });

  $("sellerPanel").addEventListener("click", event => {
    if (event.target.closest("#acOpenDashboard")) window.frOpenSellerFlow();
  });

  // ================================================
  // وضع السائق
  // ================================================
  async function renderDriverPanel() {
    const box = $("driverPanel");
    box.innerHTML = '<p class="orders-empty">جاري التحميل...</p>';

    try {
      driver = await fetchDriver();
    } catch (error) {
      console.error("Driver panel error:", error);
      box.innerHTML = '<p class="orders-empty">تعذر تحميل بيانات السائق.</p>';
      return;
    }

    setBadge("driverModeStatus", driver ? VERIFY_LABEL[driver.verification_status] : "");

    if (!driver) {
      box.innerHTML = `
        <form class="account-card" id="acDriverApply">
          <h3>انضم كسائق توصيل</h3>
          <p class="hint">املا بياناتك، والإدارة هتراجع الطلب. بعد الموافقة هتظهرلك التوصيلات اللي بتتعيّن عليك هنا.</p>
          <label for="acDriverName">الاسم</label>
          <input id="acDriverName" type="text" maxlength="100" required value="${escapeHtml(profile.full_name)}">
          <label for="acDriverPhone">رقم الموبايل (للتواصل)</label>
          <input id="acDriverPhone" type="tel" inputmode="tel" maxlength="20" required value="${escapeHtml(profile.phone || "")}">
          <label for="acDriverVehicle">وسيلة التوصيل</label>
          <select id="acDriverVehicle">${options(VEHICLES, "Motorcycle")}</select>
          <p class="form-message" id="acDriverMsg" role="status" aria-live="polite"></p>
          <button class="button button-primary" type="submit">إرسال طلب الانضمام</button>
        </form>`;
      return;
    }

    const status = driver.verification_status;

    if (status !== "Verified") {
      box.innerHTML = status === "Rejected"
        ? '<p class="status-banner bad">للأسف تم رفض طلب الانضمام كسائق. تواصل مع الإدارة لمعرفة التفاصيل.</p>'
        : `<p class="status-banner wait">${icon("hourglass")} طلب انضمامك كسائق قيد المراجعة من الإدارة.</p>`;
      return;
    }

    box.innerHTML = `
      <p class="status-banner ok">${icon("circle-check")} حسابك كسائق موثّق.</p>
      <div class="account-card">
        <h3>حالتي</h3>
        <label for="acAvailability">أنا دلوقتي</label>
        <select id="acAvailability">
          ${options([["Available", "متاح للتوصيل"], ["Busy", "مشغول"], ["Unavailable", "مش متاح"]], driver.availability_status)}
        </select>
      </div>
      <div class="dash-tabs" id="driverFilters">
        <button type="button" class="filter-chip ${driverFilter === "active" ? "active" : ""}" data-dfilter="active">الجارية</button>
        <button type="button" class="filter-chip ${driverFilter === "done" ? "active" : ""}" data-dfilter="done">المنتهية</button>
      </div>
      <div id="driverDeliveries" class="orders-list"></div>`;

    loadDeliveries();
  }

  $("driverPanel").addEventListener("submit", async event => {
    if (event.target.id !== "acDriverApply") return;

    event.preventDefault();

    const message = $("acDriverMsg");
    const name = $("acDriverName").value.trim();
    const phone = $("acDriverPhone").value.trim();

    say(message, "");

    if (name.length < 2) {
      say(message, "اكتب اسمك.");
      return;
    }
    if (!/^[0-9+\s-]{7,20}$/.test(phone)) {
      say(message, "اكتب رقم موبايل صحيح.");
      return;
    }

    const submit = event.target.querySelector('button[type="submit"]');
    submit.disabled = true;

    try {
      const { error } = await window.db.from("delivery_drivers").insert({
        user_id: profile.user_id,
        full_name: name,
        phone,
        vehicle_type: $("acDriverVehicle").value
      });

      if (error) throw error;

      showToast("تم إرسال طلب الانضمام كسائق", "ok");
      await renderDriverPanel();

    } catch (error) {
      console.error("Driver apply error:", error);
      say(message, friendlyError(error, "تعذر إرسال الطلب."));
    } finally {
      submit.disabled = false;
    }
  });

  $("driverPanel").addEventListener("change", async event => {
    if (event.target.id !== "acAvailability") return;

    const { data, error } = await window.db
      .from("delivery_drivers")
      .update({ availability_status: event.target.value })
      .eq("driver_id", driver.driver_id)
      .select("driver_id");

    if (error || !data || !data.length) {
      console.error("Availability error:", error);
      showToast(error ? friendlyError(error, "تعذر تحديث الحالة.") : "ما اتحدثتش الحالة.", "error");
      event.target.value = driver.availability_status;
      return;
    }

    driver.availability_status = event.target.value;
    showToast("تم تحديث حالتك");
  });

  async function loadDeliveries() {
    const list = $("driverDeliveries");
    list.innerHTML = '<p class="orders-empty">جاري التحميل...</p>';

    const { data, error } = await window.db
      .from("deliveries")
      .select(`
        delivery_id, delivery_status, assigned_at, picked_up_at, delivered_at,
        addresses ( city, district, street, building_number, floor_number, apartment_number, delivery_notes ),
        seller_orders (
          sellers ( business_name ),
          seller_locations ( location_name, city, district, street )
        )
      `)
      .eq("driver_id", driver.driver_id)
      .order("delivery_id", { ascending: false })
      .limit(100);

    if (error) {
      console.error("Deliveries error:", error);
      list.innerHTML = '<p class="orders-empty">تعذر تحميل التوصيلات.</p>';
      return;
    }

    const activeStates = ["Assigned", "Picked Up", "In Transit"];
    const shown = data.filter(d =>
      driverFilter === "active" ? activeStates.includes(d.delivery_status) : !activeStates.includes(d.delivery_status)
    );

    if (!shown.length) {
      list.innerHTML = driverFilter === "active"
        ? '<p class="orders-empty">مفيش توصيلات جارية دلوقتي. أول ما الإدارة تعيّنلك توصيلة هتظهر هنا.</p>'
        : '<p class="orders-empty">مفيش توصيلات منتهية لسه.</p>';
      return;
    }

    list.innerHTML = shown.map(d => {
      const from = d.seller_orders?.seller_locations;
      const fromLine = [from?.location_name, from?.district, from?.city, from?.street].filter(Boolean).join(" - ");

      let actions = "";
      if (d.delivery_status === "Assigned") {
        actions = btn(d, "Picked Up", "استلمت الطلب من البائع", "primary");
      } else if (d.delivery_status === "Picked Up") {
        actions = btn(d, "In Transit", "أنا في الطريق", "outline") + btn(d, "Delivered", "تم التسليم", "primary");
      } else if (d.delivery_status === "In Transit") {
        actions = btn(d, "Delivered", "تم التسليم", "primary") + btn(d, "Failed", "تعذر التوصيل", "danger");
      }

      return `
        <article class="order-card">
          <header class="order-head">
            <div><strong>توصيلة #${Number(d.delivery_id)}</strong><small>${escapeHtml(fmtDate(d.assigned_at))}</small></div>
            <span class="badge badge-${d.delivery_status === "Delivered" ? "completed" : d.delivery_status === "Failed" ? "cancelled" : "processing"}">
              ${escapeHtml(DELIVERY_LABEL[d.delivery_status] || d.delivery_status)}
            </span>
          </header>
          <div class="order-line">${icon("store")} استلم من: <b>${escapeHtml(d.seller_orders?.sellers?.business_name || "")}</b>${fromLine ? ` — ${escapeHtml(fromLine)}` : ""}</div>
          <div class="order-line">${icon("map-pin")} سلّم إلى: ${escapeHtml(d.addresses ? addressLine(d.addresses) : "")}</div>
          ${d.addresses?.delivery_notes ? `<div class="order-line">${icon("notebook-pen")} ${escapeHtml(d.addresses.delivery_notes)}</div>` : ""}
          ${actions ? `<footer class="order-foot"><div class="offer-actions">${actions}</div></footer>` : ""}
        </article>`;
    }).join("");
  }

  function btn(d, to, text, kind) {
    return `<button class="button button-small button-${kind}" type="button"
      data-delivery="${Number(d.delivery_id)}" data-to="${escapeHtml(to)}">${escapeHtml(text)}</button>`;
  }

  $("driverPanel").addEventListener("click", async event => {
    const filter = event.target.closest("[data-dfilter]");

    if (filter) {
      driverFilter = filter.dataset.dfilter;
      document.querySelectorAll("#driverFilters [data-dfilter]").forEach(chip => {
        chip.classList.toggle("active", chip === filter);
      });
      loadDeliveries();
      return;
    }

    const button = event.target.closest("[data-delivery]");
    if (!button) return;

    const to = button.dataset.to;

    if (to === "Delivered" && !window.confirm("اتأكد إنك سلّمت الطلب للزبون.")) return;
    if (to === "Failed" && !window.confirm("هتسجّل إن التوصيل ما تمش. متأكد؟")) return;

    button.disabled = true;

    const { data, error } = await window.db
      .from("deliveries")
      .update({ delivery_status: to })
      .eq("delivery_id", Number(button.dataset.delivery))
      .eq("driver_id", driver.driver_id)
      .select("delivery_id");

    if (error || !data || !data.length) {
      console.error("Delivery update error:", error);
      showToast(error ? friendlyError(error, "تعذر تحديث التوصيلة.") : "ما اتحدثتش التوصيلة.", "error");
      button.disabled = false;
      return;
    }

    showToast("تم تحديث التوصيلة", "ok");
    loadDeliveries();
  });
})();
