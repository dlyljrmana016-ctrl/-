import {
  DEMO_MODE, getFirebase, authErrorText, DAYS, defaultHours, esc,
  JARAMANA, makeMap, pinIcon, STATUS_COLORS, normalizeWhatsapp,
  getStatus, currentDutyNight,
} from "./common.js";

const $ = (s) => document.querySelector(s);
const show = (el, on) => el.classList.toggle("hidden", !on);
const say = (el, text, cls = "err") => (el.innerHTML = text ? `<div class="msg ${cls}">${esc(text)}</div>` : "");

let mode = "login";
let fb, uid, data, map, marker;

if (DEMO_MODE) {
  show($("#demoNotice"), true);
  show($("#authBox"), false);
} else {
  init();
}

async function init() {
  fb = await getFirebase();
  fb.authM.onAuthStateChanged(fb.auth, async (user) => {
    if (!user) {
      show($("#authBox"), true);
      show($("#dash"), false);
      return;
    }
    uid = user.uid;
    await loadDashboard();
  });
}

// ---------- تبويبات الدخول / التسجيل ----------
document.querySelectorAll("[data-tab]").forEach((b) =>
  b.addEventListener("click", () => {
    mode = b.dataset.tab;
    document.querySelectorAll("[data-tab]").forEach((x) => x.classList.toggle("on", x === b));
    show($("#regFields"), mode === "register");
    $("#authBtn").textContent = mode === "register" ? "إنشاء الحساب" : "دخول";
    say($("#authMsg"), "");
  })
);

$("#authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!fb) return;
  const email = $("#email").value.trim();
  const pass = $("#pass").value;
  $("#authBtn").disabled = true;
  say($("#authMsg"), "");
  try {
    if (mode === "register") {
      const name = $("#rName").value.trim();
      if (!name) throw { message: "اكتب اسم الصيدلية" };
      const cred = await fb.authM.createUserWithEmailAndPassword(fb.auth, email, pass);
      const doc = {
        name,
        phone: $("#rPhone").value.trim(),
        whatsapp: "",
        address: "",
        lat: JARAMANA[0],
        lng: JARAMANA[1],
        hours: defaultHours(),
        mode: "auto",
        dutyNight: null,
        approved: false,
        createdAt: Date.now(),
      };
      await fb.fs.setDoc(fb.fs.doc(fb.db, "pharmacies", cred.user.uid), doc);
    } else {
      await fb.authM.signInWithEmailAndPassword(fb.auth, email, pass);
    }
  } catch (err) {
    say($("#authMsg"), err.code ? authErrorText(err) : err.message);
  } finally {
    $("#authBtn").disabled = false;
  }
});

$("#logout").addEventListener("click", () => fb.authM.signOut(fb.auth));

// ---------- لوحة التحكم ----------
async function loadDashboard() {
  const ref = fb.fs.doc(fb.db, "pharmacies", uid);
  let snap = await fb.fs.getDoc(ref);
  // قد لا يكتمل إنشاء المستند لحظة التسجيل مباشرة
  for (let i = 0; i < 3 && !snap.exists(); i++) {
    await new Promise((r) => setTimeout(r, 600));
    snap = await fb.fs.getDoc(ref);
  }
  if (!snap.exists()) {
    show($("#authBox"), true);
    show($("#dash"), false);
    say($("#authMsg"), "هذا الحساب غير مرتبط بصيدلية.");
    return;
  }
  data = snap.data();
  show($("#authBox"), false);
  show($("#dash"), true);
  fillForm();
}

function fillForm() {
  $("#dName").textContent = data.name;
  $("#dState").textContent = data.approved ? "✅ حسابك موافَق عليه وظاهر للزوار" : "⏳ بانتظار الموافقة";
  show($("#pending"), !data.approved);
  $("#fName").value = data.name || "";
  $("#fPhone").value = data.phone || "";
  $("#fWa").value = data.whatsapp ? "+" + data.whatsapp : "";
  $("#fAddr").value = data.address || "";

  // جدول الدوام
  const hours = data.hours || defaultHours();
  $("#hoursTable").innerHTML = DAYS.map((d) => {
    const h = hours[d.k] || { open: "09:00", close: "22:00", closed: false };
    return `<tr data-day="${d.k}">
      <td><b>${d.n}</b></td>
      <td><input type="time" class="ho" value="${h.open}"></td>
      <td><input type="time" class="hc" value="${h.close}"></td>
      <td><label class="switch"><input type="checkbox" class="hx" ${h.closed ? "checked" : ""}> عطلة</label></td>
    </tr>`;
  }).join("");

  // الخريطة
  if (!map) {
    map = makeMap("pmap");
    map.on("click", (e) => setPoint(e.latlng.lat, e.latlng.lng));
  }
  setPoint(data.lat, data.lng, true);
  setTimeout(() => map.invalidateSize(), 150);

  updateModeUI();
}

function setPoint(lat, lng, center = false) {
  if (!marker) {
    marker = L.marker([lat, lng], { draggable: true, icon: pinIcon(STATUS_COLORS.open) }).addTo(map);
    marker.on("dragend", () => {
      const p = marker.getLatLng();
      setPoint(p.lat, p.lng);
    });
  } else {
    marker.setLatLng([lat, lng]);
  }
  data.lat = +lat.toFixed(6);
  data.lng = +lng.toFixed(6);
  $("#coords").textContent = `${data.lat}, ${data.lng}`;
  if (center) map.setView([lat, lng], 16);
}

// ---------- أزرار الحالة: مفتوحة / مغلقة / مناوبة ----------
function updateModeUI() {
  const m = data.mode || "auto";
  document.querySelectorAll(".mode").forEach((b) => b.classList.toggle("on", b.dataset.mode === m));
  show($("#dutyBox"), m === "duty");
  $("#dutyNight").value = data.dutyNight || currentDutyNight();
  $("#autoMode").classList.toggle("hidden", m === "auto");

  const hints = {
    auto: "الوضع الحالي: تلقائي حسب ساعات الدوام. اضغط أحد الأزرار للتحكم اليدوي.",
    open: "الوضع الحالي: مفتوحة يدوياً. تبقى كذلك حتى تغيّرها أو ترجع للتلقائي.",
    closed: "الوضع الحالي: مغلقة يدوياً. تبقى كذلك حتى تغيّرها أو ترجع للتلقائي.",
    duty: "الوضع الحالي: مناوبة. تظهر كمناوبة من 9 م إلى 1 ص، وخارجها حسب الدوام العادي.",
  };
  $("#modeHint").textContent = hints[m];

  const s = getStatus(data);
  $("#liveStatus").innerHTML = `<span class="badge ${s.key}">${s.label}</span> <span class="muted">${esc(s.detail)}</span>`;
}

async function saveStatus(patch) {
  try {
    await fb.fs.updateDoc(fb.fs.doc(fb.db, "pharmacies", uid), patch);
    data = { ...data, ...patch };
    updateModeUI();
    say($("#modeMsg"), "تم تحديث الحالة ✅", "ok");
  } catch (err) {
    say($("#modeMsg"), authErrorText(err));
  }
}

document.querySelectorAll(".mode").forEach((b) =>
  b.addEventListener("click", () => {
    const m = b.dataset.mode;
    const patch = { mode: m };
    if (m === "duty") patch.dutyNight = $("#dutyNight").value || currentDutyNight();
    saveStatus(patch);
  })
);

$("#autoMode").addEventListener("click", () => saveStatus({ mode: "auto" }));

$("#dutyNight").addEventListener("change", () => {
  if ((data.mode || "auto") !== "duty") return;
  if (!$("#dutyNight").value) return;
  saveStatus({ dutyNight: $("#dutyNight").value });
});

$("#copyHours").addEventListener("click", () => {
  const first = document.querySelector("#hoursTable tr");
  const o = first.querySelector(".ho").value;
  const c = first.querySelector(".hc").value;
  document.querySelectorAll("#hoursTable tr").forEach((tr) => {
    tr.querySelector(".ho").value = o;
    tr.querySelector(".hc").value = c;
  });
});

// ---------- حفظ بيانات الصيدلية والدوام ----------
$("#dataForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const hours = {};
  document.querySelectorAll("#hoursTable tr").forEach((tr) => {
    hours[tr.dataset.day] = {
      open: tr.querySelector(".ho").value || "09:00",
      close: tr.querySelector(".hc").value || "22:00",
      closed: tr.querySelector(".hx").checked,
    };
  });

  const waRaw = $("#fWa").value.trim();
  const whatsapp = normalizeWhatsapp(waRaw);
  if (waRaw && !whatsapp) return say($("#saveMsg"), "رقم الواتساب غير صحيح. مثال: 0991234567");

  const update = {
    name: $("#fName").value.trim(),
    phone: $("#fPhone").value.trim(),
    whatsapp,
    address: $("#fAddr").value.trim(),
    lat: data.lat,
    lng: data.lng,
    hours,
    approved: data.approved, // القواعد تمنع تغييرها
  };
  try {
    await fb.fs.updateDoc(fb.fs.doc(fb.db, "pharmacies", uid), update);
    data = { ...data, ...update };
    $("#dName").textContent = data.name;
    updateModeUI();
    say($("#saveMsg"), "تم الحفظ بنجاح ✅", "ok");
  } catch (err) {
    say($("#saveMsg"), authErrorText(err));
  }
});
