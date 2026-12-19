import { auth, db, createUserWithEmailAndPassword, deleteUser, signOut, doc, setDoc, serverTimestamp } from "./firebase-init.js";
import {
  $, el, say, mountChrome, mountWelcome, fillNeighborhoods, fillWeeklyOff, makePicker, useMyLocation,
  toMin, hoursText, offLabel
} from "./shared.js";

mountChrome("register");
mountWelcome("welcome", "أهلاً بك في دليل صيدليات جرمانا",
  ["سجّل صيدليتك وكن الأقرب لأهلك", "مناوبتك بضغطة زر", "إدارة دوامك وعطلتك بسهولة", "ظهور مجاني على الخريطة"]);
fillNeighborhoods($("neighborhood"), "اختر الحي");
fillWeeklyOff($("weeklyOff"));

const TOTAL = 3;
let step = 1, point = null, picker = null;
const stepEl = n => document.querySelector(`.step[data-step="${n}"]`);
const fail = msg => (say(msg, "error"), false);

function onPick(lat, lng) {
  point = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
  $("locState").textContent = "✓ تم تحديد الموقع";
  $("locState").className = "status success";
}

function go(n) {
  step = n;
  document.querySelectorAll(".step").forEach(s => s.classList.toggle("hidden", Number(s.dataset.step) !== n));
  document.querySelectorAll("#steps li").forEach((li, i) => { li.classList.toggle("on", i + 1 === n); li.classList.toggle("done", i + 1 < n); });
  $("steps").style.setProperty("--p", (n - 1) / (TOTAL - 1));
  $("prev").classList.toggle("hidden", n === 1);
  $("next").classList.toggle("hidden", n === TOTAL);
  $("submitBtn").classList.toggle("hidden", n !== TOTAL);
  if (n === 2) { picker ??= makePicker("registerMap", onPick); setTimeout(() => picker?.map.invalidateSize(), 80); }
  if (n === TOTAL) fillSummary();
  $("wizardHead").scrollIntoView({ behavior: "smooth", block: "start" });
}

function valid(n) {
  for (const f of stepEl(n).querySelectorAll("input,select")) if (!f.reportValidity()) return false;
  if (n === 2) {
    if (toMin($("closeTime").value) > 21 * 60) return fail("نهاية الدوام يجب ألا تتجاوز 9 مساءً.");
    if (toMin($("openTime").value) >= toMin($("closeTime").value)) return fail("بداية الدوام يجب أن تكون قبل نهايته.");
    if (!point) return fail("حدد موقع الصيدلية على الخريطة أولاً.");
  }
  if (n === 3 && $("password").value !== $("password2").value) return fail("كلمتا المرور غير متطابقتين.");
  return true;
}

function fillSummary() {
  const hours = { hours: { open: $("openTime").value, close: $("closeTime").value } };
  const rows = [["الصيدلية", $("name").value], ["الحي", $("neighborhood").value], ["الدوام", hoursText(hours)],
    ["العطلة", offLabel({ weeklyOff: Number($("weeklyOff").value) }) || "بدون"]];
  $("summary").replaceChildren(...rows.map(([k, v]) => el("div", { class: "sum-row" }, el("span", { text: k }), el("strong", { text: v }))));
}

$("password").oninput = () => {
  const v = $("password").value;
  const s = (v.length >= 8) + (/\d/.test(v) && /[A-Za-z\u0600-\u06FF]/.test(v)) + (v.length >= 12 || /[^\w\s]/.test(v));
  $("meterBar").style.width = `${(s / 3) * 100}%`; $("meterBar").dataset.level = s;
  $("meterText").textContent = v ? ["ضعيفة جداً", "ضعيفة", "جيدة", "قوية"][s] : "";
};
$("myLocation").onclick = () => { picker ??= makePicker("registerMap", onPick); picker && useMyLocation(picker); };
$("next").onclick = () => valid(step) && go(step + 1);
$("prev").onclick = () => go(step - 1);

$("registerForm").onsubmit = async e => {
  e.preventDefault();
  if (step < TOTAL) return $("next").click();
  if (!valid(3)) return;
  const btn = $("submitBtn");
  btn.disabled = true; btn.textContent = "جارٍ إرسال الطلب…";
  let user = null;
  try {
    const email = $("email").value.trim().toLowerCase();
    user = (await createUserWithEmailAndPassword(auth, email, $("password").value)).user;
    await setDoc(doc(db, "pharmacyApplications", user.uid), {
      uid: user.uid, email, status: "pending", submittedAt: serverTimestamp(),
      name: $("name").value.trim(), phone: $("phone").value.trim(),
      neighborhood: $("neighborhood").value, address: $("address").value.trim(),
      hours: { open: $("openTime").value, close: $("closeTime").value },
      weeklyOff: Number($("weeklyOff").value), ...point
    });
    await signOut(auth);
    for (const id of ["registerForm", "steps", "wizardHead"]) $(id).classList.add("hidden");
    $("done").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (err) {
    console.error(err);
    if (user) await deleteUser(user).catch(() => {}); // لا نترك حساباً يتيماً بدون طلب
    fail({
      "auth/email-already-in-use": "هذا البريد مستخدم مسبقاً. استخدم بريداً آخر أو سجّل الدخول.",
      "auth/weak-password": "كلمة المرور ضعيفة؛ استخدم 8 أحرف على الأقل.",
      "auth/invalid-email": "صيغة البريد الإلكتروني غير صحيحة."
    }[err.code] || "تعذر إرسال الطلب. تحقق من الاتصال وحاول مجدداً.");
  } finally {
    btn.disabled = false; btn.textContent = "إرسال طلب التسجيل";
  }
};
