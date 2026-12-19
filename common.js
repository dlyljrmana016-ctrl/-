import { firebaseConfig, DEMO_MODE } from "./firebase-config.js";
export { DEMO_MODE };

// مركز مدينة جرمانا تقريباً
export const JARAMANA = [33.4905, 36.3485];

export const DAYS = [
  { k: "sun", n: "الأحد" },
  { k: "mon", n: "الإثنين" },
  { k: "tue", n: "الثلاثاء" },
  { k: "wed", n: "الأربعاء" },
  { k: "thu", n: "الخميس" },
  { k: "fri", n: "الجمعة" },
  { k: "sat", n: "السبت" },
];

export const STATUS_COLORS = { open: "#0f9d58", closed: "#d93025", duty: "#1a73e8" };

export function defaultHours(open = "09:00", close = "22:00", closedDays = []) {
  const h = {};
  DAYS.forEach((d) => (h[d.k] = { open, close, closed: closedDays.includes(d.k) }));
  return h;
}

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}

const pad = (n) => String(n).padStart(2, "0");

// "2026-12-19T14:30" بالتوقيت المحلي للجهاز
export function localStamp(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const toMin = (t) => {
  const [h, m] = String(t || "0:0").split(":").map(Number);
  return h * 60 + (m || 0);
};

// للتجربة فقط في الوضع التجريبي: أضف ?now=2026-12-19T22:00 لرابط الصفحة لمحاكاة وقت معيّن
export function getNow() {
  if (DEMO_MODE && typeof location !== "undefined") {
    const t = new URLSearchParams(location.search).get("now");
    const d = t ? new Date(t) : null;
    if (d && !isNaN(d)) return d;
  }
  return new Date();
}

export function todayHoursText(p, now = new Date()) {
  const h = p.hours && p.hours[DAYS[now.getDay()].k];
  if (!h || h.closed) return "عطلة اليوم";
  return `${h.open} - ${h.close}`;
}

// الحالة التلقائية حسب ساعات دوام اليوم
function autoStatus(p, now) {
  const h = p.hours && p.hours[DAYS[now.getDay()].k];
  if (!h || h.closed) {
    return { key: "closed", open: false, label: "مغلقة", detail: "عطلة اليوم" };
  }
  const m = now.getHours() * 60 + now.getMinutes();
  const o = toMin(h.open);
  const c = toMin(h.close);
  // إذا كان الإغلاق بعد منتصف الليل (أو 24 ساعة) نتعامل مع الفترة كدوام ليلي
  const isOpen = c > o ? m >= o && m < c : m >= o || m < c;
  return isOpen
    ? { key: "open", open: true, label: "مفتوحة", detail: `تغلق ${h.close}` }
    : { key: "closed", open: false, label: "مغلقة", detail: `دوام اليوم ${h.open} - ${h.close}` };
}

// ---------- المناوبة: كل ليلة من 9 مساءً حتى 1 ليلاً ----------
export const DUTY_LABEL = "من 9 م إلى 1 ص";

// نافذة المناوبة لليلة معيّنة "YYYY-MM-DD": من 21:00 ذلك اليوم حتى 01:00 اليوم التالي
function dutyWindow(night) {
  const [y, m, d] = String(night).split("-").map(Number);
  return [new Date(y, m - 1, d, 21, 0), new Date(y, m - 1, d + 1, 1, 0)];
}

// تاريخ ليلة المناوبة الحالية أو القادمة: قبل الساعة 1 ص ما زلنا ضمن ليلة أمس
export function currentDutyNight(now = new Date()) {
  const d = new Date(now);
  if (d.getHours() < 1) d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * حالة الصيدلية الآن. الحقل mode يضبطه الصيدلاني بزر:
 *  - "closed" ← مغلقة (يدوياً)
 *  - "duty"   ← مناوبة فقط ضمن نافذة 9 م - 1 ص لليلة dutyNight، وخارجها تُحسب بالدوام العادي
 *  - "open"   ← مفتوحة (يدوياً)
 *  - "auto"   ← حسب ساعات الدوام
 */
export function getStatus(p, now = new Date()) {
  const mode = p.mode || "auto";
  if (mode === "closed") {
    return { key: "closed", open: false, label: "مغلقة", detail: "أغلقتها الصيدلية" };
  }

  let dutyNote = "";
  if (mode === "duty" && p.dutyNight) {
    const [start, end] = dutyWindow(p.dutyNight);
    if (now >= start && now < end) {
      return { key: "duty", open: true, label: "مناوبة", detail: "مناوبة حتى 1 ص" };
    }
    if (now < start) {
      const tonight = start.toDateString() === now.toDateString();
      dutyNote = tonight
        ? ` • مناوبة الليلة ${DUTY_LABEL}`
        : ` • مناوبة ليلة ${p.dutyNight} ${DUTY_LABEL}`;
    }
  }

  if (mode === "open") {
    return { key: "open", open: true, label: "مفتوحة", detail: "مفتوحة الآن" + dutyNote };
  }

  const s = autoStatus(p, now);
  return { ...s, detail: s.detail + dutyNote };
}

export function directionsUrl(p) {
  return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
}

// المسافة بالكيلومتر بين نقطتين (صيغة هافرساين)
export function distanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function formatDistance(km) {
  return km < 1 ? `${Math.round(km * 1000)} م` : `${km.toFixed(1)} كم`;
}

// يحوّل رقماً محلياً سورياً (09xxxxxxxx) أو دولياً إلى صيغة wa.me (أرقام فقط مع رمز الدولة).
// يرجع "" إذا كان الرقم غير صالح.
export function normalizeWhatsapp(input) {
  let d = String(input || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "963" + d.slice(1);
  else if (d.length === 9 && d.startsWith("9")) d = "963" + d; // 9xxxxxxxx بدون صفر
  return d.length >= 10 && d.length <= 15 ? d : "";
}

export function whatsappUrl(p) {
  return p.whatsapp ? `https://wa.me/${p.whatsapp}` : "";
}

// ---------- Firebase (يُحمَّل عند الحاجة فقط) ----------
let _fb;
export async function getFirebase() {
  if (_fb) return _fb;
  const V = "10.12.2";
  const base = `https://www.gstatic.com/firebasejs/${V}/`;
  const [appM, authM, fs] = await Promise.all([
    import(base + "firebase-app.js"),
    import(base + "firebase-auth.js"),
    import(base + "firebase-firestore.js"),
  ]);
  const app = appM.initializeApp(firebaseConfig);
  _fb = { app, auth: authM.getAuth(app), db: fs.getFirestore(app), authM, fs };
  return _fb;
}

export function authErrorText(e) {
  const c = e && e.code;
  const map = {
    "auth/invalid-email": "البريد الإلكتروني غير صحيح",
    "auth/invalid-credential": "البريد أو كلمة المرور غير صحيحة",
    "auth/wrong-password": "كلمة المرور غير صحيحة",
    "auth/user-not-found": "لا يوجد حساب بهذا البريد",
    "auth/email-already-in-use": "هذا البريد مسجّل مسبقاً",
    "auth/weak-password": "كلمة المرور ضعيفة (6 أحرف على الأقل)",
    "auth/too-many-requests": "محاولات كثيرة، حاول لاحقاً",
    "permission-denied": "لا تملك صلاحية لهذا الإجراء",
  };
  return map[c] || "حدث خطأ: " + (c || (e && e.message) || "غير معروف");
}

// ---------- خريطة OpenStreetMap ----------
export function pinIcon(color) {
  return L.divIcon({
    className: "pin",
    html: `<span style="background:${color}"></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 26],
    popupAnchor: [0, -24],
  });
}

export function makeMap(el) {
  const map = L.map(el).setView(JARAMANA, 14);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  return map;
}
