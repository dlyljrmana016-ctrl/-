// أدوات مشتركة بين كل الصفحات: الثوابت، الوقت، حالة الصيدلية، الخرائط، عناصر الواجهة.

/* ---------- الثوابت ---------- */
export const NEIGHBORHOODS = [
  "جناين", "تربة", "نسيم", "ساحة السيوف", "ساحة الكرامة", "القوس", "نهضة",
  "البلدية", "الروضة", "دف الصخر", "قريات", "الوحدة", "كرم صمادة", "كورنيش المزارع"
];
export const CENTER = { lat: 33.4875, lng: 36.35, zoom: 14 };
export const BOUNDS = { south: 33.465, west: 36.32, north: 33.512, east: 36.385 }; // حدود جرمانا
const TZ = "+03:00";                 // توقيت دمشق ثابت
const CUTOFF = 21 * 60;              // 9 م: إغلاق الدوام العادي تلقائياً
export const DUTY_END = 25 * 60;     // 1 ص: نهاية المناوبة (بالدقائق منذ منتصف ليل يوم المناوبة)
export const REMINDER_START = 24 * 60 + 45; // 12:45 ص: بداية تنبيه التمديد
export const HOUR = 3600000;

/* ---------- DOM ---------- */
export const $ = id => document.getElementById(id);

/** ينشئ عنصراً بأمان (textContent فقط، بدون innerHTML). المفاتيح: class, text, on* وأي attribute. */
export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n[k] = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  n.append(...kids.filter(k => k != null && k !== false));
  return n;
}

export function say(text, type = "info") {
  const m = $("message");
  if (!m) return;
  m.textContent = text;
  m.className = `notice ${type}`;
  clearTimeout(say.timer);
  if (type !== "error") say.timer = setTimeout(() => m.classList.add("hidden"), 6000);
}

export function fillNeighborhoods(select, placeholder) {
  select.replaceChildren(el("option", { value: "", text: placeholder }),
    ...NEIGHBORHOODS.map(n => el("option", { value: n, text: n })));
}

export function mountChrome(active) {
  const nav = [["index.html", "الدليل", "home"], ["pharmacy-register.html", "تسجيل صيدلية", "register"],
    ["pharmacist.html", "دخول الصيدلية", "pharmacist"], ["about.html", "من نحن", "about"]];
  $("siteHeader").className = "site-header";
  $("siteHeader").innerHTML = `<div class="container header-inner">
    <a class="brand" href="index.html"><img src="logo-daleel-germana.png" alt="شعار دليل صيدليات جرمانا">
      <span><strong>دليل صيدليات جرمانا</strong><small>الأقرب إليك ومناوبة الليلة</small></span></a>
    <nav aria-label="القائمة الرئيسية">${nav.map(([h, t, k]) =>
      `<a href="${h}"${k === active ? ' class="active"' : ""}>${t}</a>`).join("")}</nav></div>`;
  $("siteFooter").className = "site-footer";
  $("siteFooter").innerHTML = `<div class="container footer-inner">
    <p>دليل معلوماتي لا يقدم خدمة طبية ولا يغني عن استشارة الصيدلي أو الطبيب. يُفضّل الاتصال بالصيدلية للتأكد من توفر الخدمة قبل التوجه إليها.</p>
    <span class="footer-links"><a href="about.html">من نحن</a><a href="admin.html">لوحة الإدارة</a></span></div>
    <div class="container copyright">© ${new Date().getFullYear()} جميع الحقوق محفوظة لمنصة <strong>FOX H TECHNOLOGY</strong></div>`;
}

/* ---------- الوقت (دمشق) ---------- */
function damascusParts(ms) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Damascus", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date(ms));
  const g = t => f.find(p => p.type === t).value;
  return { key: `${g("year")}-${g("month")}-${g("day")}`, mins: Number(g("hour")) * 60 + Number(g("minute")) };
}

export function addDays(key, n) {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** night = "ليلة" المناوبة الحالية (قبل 4 ص تتبع اليوم السابق). nm = الدقائق ضمن الليلة (تتجاوز 1440 بعد منتصف الليل). */
export function clock(ms = Date.now()) {
  const { key, mins } = damascusParts(ms);
  const early = mins < 240; // قبل 4 ص ما زلنا ضمن ليلة اليوم السابق (يتسع لأقصى تمديد)
  return { key, mins, night: early ? addDays(key, -1) : key, nm: early ? mins + 1440 : mins };
}

const atDamascus = (key, hhmm) => Date.parse(`${key}T${hhmm}:00${TZ}`);
export const cutoffMs = key => atDamascus(key, "21:00");
export const nightEndMs = night => atDamascus(addDays(night, 1), "01:00");
export const toMin = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };

export const formatDate = key => new Intl.DateTimeFormat("ar-SY", {
  timeZone: "UTC", weekday: "long", day: "numeric", month: "long"
}).format(new Date(`${key}T12:00:00Z`));

export const fmtTime = t => new Intl.DateTimeFormat("ar-SY", {
  timeZone: "UTC", hour: "numeric", minute: "2-digit", hour12: true
}).format(new Date(`1970-01-01T${t}:00Z`));

/* ---------- حالة الصيدلية ---------- */
/**
 * الأولوية: إغلاق/فتح يدوي (ينتهي تلقائياً) ← تمديد المناوبة ← مناوبة 9م–1ص ← الدوام العادي (يُقصّ عند 9م).
 * لا حاجة لأن يتذكر الصيدلي الإغلاق: كل حالة تنتهي وحدها بحسب الوقت.
 */
export function getStatus(p, ms = Date.now()) {
  const c = clock(ms);
  const duty = !!p.dutyNights?.includes(c.night);
  const res = (open, label, cls) => ({ open, label, cls, duty });
  if (p.override && p.override !== "auto" && ms < (p.overrideUntil || 0))
    return p.override === "open" ? res(true, "مفتوحة الآن", "success") : res(false, "مغلقة مؤقتاً", "danger");
  if (duty && p.extendUntil && ms < p.extendUntil) return res(true, "مفتوحة · مناوبة ممددة", "success");
  if (duty && c.nm >= CUTOFF && c.nm < DUTY_END) return res(true, "مناوبة · مفتوحة حتى 1 ص", "success");
  const weekday = new Date(`${c.key}T12:00:00Z`).getUTCDay();
  if ((p.weeklyOff ?? -1) === weekday && c.nm < 1440) return res(false, "عطلة أسبوعية", "neutral");
  if (!p.hours?.open || !p.hours?.close) return res(false, "ساعات العمل غير محددة", "neutral");
  const open = c.nm >= toMin(p.hours.open) && c.nm < Math.min(toMin(p.hours.close), CUTOFF);
  return open ? res(true, "مفتوحة الآن", "success") : res(false, "مغلقة الآن", "danger");
}

/* العطلة الأسبوعية: -1 بدون، 5 الجمعة، 0 الأحد */
const OFF_DAYS = { 5: "الجمعة", 0: "الأحد" };
export const offLabel = p => OFF_DAYS[p.weeklyOff] || "";
export function fillWeeklyOff(select) {
  select.replaceChildren(el("option", { value: "-1", text: "بدون عطلة أسبوعية" }),
    ...Object.entries(OFF_DAYS).reverse().map(([v, t]) => el("option", { value: v, text: t })));
}

/** قائمة الأدوية الاختيارية: سطر أو فاصلة لكل دواء، حتى 100 */
export const parseMedicines = s =>
  [...new Set(s.split(/[\n,،]+/).map(x => x.trim().slice(0, 40)).filter(Boolean))].slice(0, 100);

export const hoursText = p => p.hours?.open && p.hours?.close
  ? `${fmtTime(p.hours.open)} – ${fmtTime(p.hours.close)}` : "";

/* ---------- الموقع والخرائط ---------- */
export const inBounds = (lat, lng) =>
  lat >= BOUNDS.south && lat <= BOUNDS.north && lng >= BOUNDS.west && lng <= BOUNDS.east;

export function haversineKm(a, b) {
  const rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export const directionsUrl = p => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
export const telUrl = p => "tel:" + String(p.phone).replace(/[^\d+]/g, "");

/** خريطة مقيّدة بحدود جرمانا */
export function makeMap(id) {
  if (!window.L) return null;
  const pad = 0.02;
  const map = L.map(id, {
    minZoom: 13, maxBoundsViscosity: 1,
    maxBounds: [[BOUNDS.south - pad, BOUNDS.west - pad], [BOUNDS.north + pad, BOUNDS.east + pad]]
  }).setView([CENTER.lat, CENTER.lng], CENTER.zoom);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
  return map;
}

/** منتقي موقع (دبوس قابل للسحب) يرفض أي نقطة خارج جرمانا */
export function makePicker(mapId, onChange) {
  const map = makeMap(mapId);
  if (!map) return null;
  let marker = null, last = null;
  const set = (lat, lng, zoom) => {
    if (!inBounds(lat, lng)) return false;
    last = [lat, lng];
    if (!marker) {
      marker = L.marker(last, { draggable: true }).addTo(map);
      marker.on("dragend", () => {
        const p = marker.getLatLng();
        inBounds(p.lat, p.lng) ? set(p.lat, p.lng) : marker.setLatLng(last);
      });
    } else marker.setLatLng(last);
    onChange(lat, lng);
    if (zoom) map.setView(last, zoom);
    return true;
  };
  map.on("click", e => { if (!set(e.latlng.lat, e.latlng.lng)) say("هذه النقطة خارج حدود جرمانا.", "error"); });
  return { map, set, clear() { marker?.remove(); marker = null; } };
}

export function useMyLocation(picker) {
  if (!navigator.geolocation) return say("المتصفح لا يدعم تحديد الموقع.", "error");
  navigator.geolocation.getCurrentPosition(
    pos => { if (!picker.set(pos.coords.latitude, pos.coords.longitude, 18)) say("موقعك الحالي خارج حدود جرمانا. ثبّت الدبوس يدوياً على الخريطة.", "error"); },
    () => say("تعذر تحديد موقعك. اسمح بالوصول للموقع أو ثبّت الدبوس يدوياً.", "error"),
    { enableHighAccuracy: true, timeout: 12000 });
}

/* ---------- واتساب والمشاركة ---------- */
/** يرجع رابط واتساب إن كان الرقم موبايل سوري (09…)، وإلا null */
export function waUrl(p, text = "السلام عليكم، أستفسر عن توفر دواء:") {
  let n = String(p.phone || "").replace(/\D/g, "");
  if (n.startsWith("00")) n = n.slice(2); else if (n.startsWith("0")) n = "963" + n.slice(1);
  return /^9639\d{8}$/.test(n) ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null;
}

export const pharmacyShareText = p =>
  [`💊 ${p.name} – ${p.neighborhood}`, p.address, p.phone && `📞 ${p.phone}`, `📍 ${directionsUrl(p)}`]
    .filter(Boolean).join("\n");

export async function share(title, text) {
  const url = new URL("index.html", location.href).href;
  try {
    if (navigator.share) return await navigator.share({ title, text, url });
    await navigator.clipboard.writeText(`${text}\n\nدليل صيدليات جرمانا: ${url}`);
    say("تم نسخ المعلومات، الصقها في أي محادثة.");
  } catch (e) { if (e.name !== "AbortError") say("تعذرت المشاركة.", "error"); }
}
