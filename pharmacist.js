import {
  auth, db, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  doc, getDoc, onSnapshot, updateDoc, serverTimestamp
} from "./firebase-init.js";
import {
  $, el, say, mountChrome, mountWelcome, fillWeeklyOff, parseMedicines, clock, addDays, getStatus,
  formatDate, toMin, hoursText, offLabel, cutoffMs, nightEndMs, REMINDER_START, DUTY_END, HOUR
} from "./shared.js";

mountChrome("pharmacist");
mountWelcome("welcome", "أهلاً بك في بوابة الصيدلي",
  ["افتح وأغلق صيدليتك بضغطة زر", "فعّل مناوبة الليلة بسهولة", "أهالي جرمانا يجدونك الأقرب"]);
fillWeeklyOff($("weeklyOff"));

let ref = null, pharmacy = null, unsub = null, dismissedNight = null;
const notified = new Set();
const show = (id, on) => $(id).classList.toggle("hidden", !on);
const save = async patch => {
  try { await updateDoc(ref, { ...patch, updatedAt: serverTimestamp() }); say("تم الحفظ."); }
  catch (e) { say("تعذر الحفظ. تحقق من الصلاحيات أو الاتصال.", "error"); console.error(e); }
};

/* ---------- الدخول ---------- */
$("loginForm").onsubmit = async e => {
  e.preventDefault();
  try { await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value); }
  catch (err) { say("تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور.", "error"); console.error(err); }
};
$("logout").onclick = () => signOut(auth);

onAuthStateChanged(auth, async user => {
  unsub?.(); unsub = null;
  show("login", !user); show("dashboard", false);
  if (!user) return;
  try {
    const profile = await getDoc(doc(db, "pharmacists", user.uid));
    if (!profile.exists()) throw new Error("حسابك غير مرتبط بصيدلية. بانتظار موافقة الإدارة أو راجع المدير.");
    if (profile.data().active !== true) throw new Error("تم تعطيل هذا الحساب من الإدارة.");
    ref = doc(db, "pharmacies", profile.data().pharmacyId);
    unsub = onSnapshot(ref, snap => {
      if (!snap.exists()) { say("الصيدلية المرتبطة بالحساب غير موجودة.", "error"); return signOut(auth); }
      pharmacy = { id: snap.id, ...snap.data() };
      show("login", false); show("dashboard", true);
      paintStatic(); paintLive();
    }, e => { say("تعذر قراءة بيانات الصيدلية (قد يكون الحساب معطلاً).", "error"); console.error(e); signOut(auth); });
  } catch (e) { say(e.message || "تعذر تحميل الحساب.", "error"); await signOut(auth); }
});

/* ---------- الوضع الحالي: مفتوح / مغلق / مناوب / تلقائي ---------- */
function currentMode() {
  const ms = Date.now();
  if (pharmacy.override === "open" && ms < pharmacy.overrideUntil) return "open";
  if (pharmacy.override === "closed" && ms < pharmacy.overrideUntil) return "closed";
  return pharmacy.dutyNights?.includes(clock().night) ? "duty" : "auto";
}

const SUB = {
  open: "فتح يدوي · يُغلق تلقائياً عند 9 م",
  closed: "إغلاق يدوي مؤقت · يعود للجدول تلقائياً",
  duty: "مناوب الليلة · يفتح 9 م ويُغلق 1 ص تلقائياً",
  auto: () => [hoursText(pharmacy) && `الدوام ${hoursText(pharmacy)}`, offLabel(pharmacy) && `العطلة ${offLabel(pharmacy)}`].filter(Boolean).join(" · ") || "حسب ساعات الدوام"
};

function setMode(m) {
  if (m === currentMode()) return;
  const c = clock(), nights = new Set(pharmacy.dutyNights || []);
  const nightsPatch = () => ({ dutyNights: [...nights].filter(k => k >= c.night).sort() });
  if (m === "duty") { nights.add(c.night); save({ ...nightsPatch(), override: "auto", overrideUntil: 0 }); }
  else if (m === "auto") { nights.delete(c.night); save({ ...nightsPatch(), override: "auto", overrideUntil: 0 }); }
  else {
    // الفتح اليدوي ينتهي عند 9 م، والإغلاق ينتهي بنهاية الفترة الحالية (أو التمديد)
    const until = m === "open" ? cutoffMs(c.key)
      : c.nm >= 21 * 60 ? Math.max(nightEndMs(c.night), pharmacy.extendUntil || 0) : cutoffMs(c.key);
    save({ override: m, overrideUntil: until });
  }
}

function extend() {
  const c = clock(), base = Math.max(pharmacy.extendUntil || 0, nightEndMs(c.night));
  if (base >= nightEndMs(c.night) + 3 * HOUR) return say("وصلت الحد الأقصى للتمديد (3 ساعات).", "warn");
  save({ extendUntil: base + HOUR, override: "auto", overrideUntil: 0 });
}

/* ---------- العرض ---------- */
function paintStatic() {
  $("pharmacyName").textContent = pharmacy.name;
  $("pharmacyMeta").textContent = [pharmacy.neighborhood, pharmacy.address].filter(Boolean).join(" · ");
  $("openTime").value = pharmacy.hours?.open || "";
  $("closeTime").value = pharmacy.hours?.close || "";
  $("weeklyOff").value = String(pharmacy.weeklyOff ?? -1);
  if (document.activeElement !== $("medicines")) $("medicines").value = (pharmacy.medicines || []).join("\n");
  const c = clock();
  $("nights").replaceChildren(...Array.from({ length: 7 }, (_, i) => addDays(c.night, i)).map((key, i) => {
    const on = pharmacy.dutyNights?.includes(key);
    return el("button", { class: "night" + (on ? " on" : ""), type: "button", "aria-pressed": on,
      onclick: () => toggleNight(key), text: `${i === 0 ? "الليلة" : formatDate(key)}${on ? " ✓" : ""}` });
  }));
  if ("Notification" in window && Notification.permission === "default") show("notifyBtn", true);
}

/** كل 30 ثانية: الحالة الحية، الأزرار، وتنبيه التمديد */
function paintLive() {
  if (!pharmacy) return;
  const st = getStatus(pharmacy), c = clock(), ms = Date.now(), m = currentMode(), after = c.nm >= 21 * 60;
  const dutyNow = st.open && st.duty && after;
  $("orb").className = "orb " + (dutyNow ? "duty" : st.cls);
  $("orb").replaceChildren(el("span", { text: dutyNow ? "🌙" : st.open ? "✓" : st.cls === "neutral" ? "…" : "✕" }));
  $("liveLabel").textContent = st.label;
  $("liveSub").textContent = typeof SUB[m] === "function" ? SUB[m]() : SUB[m];
  document.querySelectorAll(".mode-btn").forEach(b => b.classList.toggle("on", b.dataset.mode === m));
  $("mode-open").disabled = after;
  $("modeHint").textContent = after
    ? "بعد 9 م يكون الفتح عبر «مناوب» فقط، ويُغلق تلقائياً عند 1 ص."
    : "الفتح اليدوي يُغلق تلقائياً عند 9 م، فلا تقلق إن نسيت.";
  show("extendNow", st.duty && after);
  const inReminder = dutyNow && c.nm >= REMINDER_START && c.nm < DUTY_END && !(pharmacy.extendUntil > ms) && dismissedNight !== c.night;
  show("reminder", inReminder);
  if (inReminder && !notified.has(c.night)) {
    notified.add(c.night);
    if ("Notification" in window && Notification.permission === "granted")
      new Notification("دليل صيدليات جرمانا", { body: "المناوبة تنتهي الساعة 1 ص. هل تريد التمديد؟", icon: "logo-daleel-germana.png" });
  }
}
setInterval(paintLive, 30000);

/* ---------- الأحداث ---------- */
function toggleNight(key) {
  const set = new Set(pharmacy.dutyNights || []);
  set.has(key) ? set.delete(key) : set.add(key);
  save({ dutyNights: [...set].filter(k => k >= clock().night).sort() });
}

document.querySelectorAll(".mode-btn").forEach(b => b.onclick = () => setMode(b.dataset.mode));
$("extend").onclick = $("extendNow").onclick = extend;
$("dismiss").onclick = () => { dismissedNight = clock().night; paintLive(); };
$("notifyBtn").onclick = async () => { await Notification.requestPermission(); show("notifyBtn", false); };

$("hoursForm").onsubmit = e => {
  e.preventDefault();
  const open = $("openTime").value, close = $("closeTime").value;
  if (toMin(close) > 21 * 60) return say("نهاية الدوام يجب ألا تتجاوز 9 مساءً.", "error");
  if (toMin(open) >= toMin(close)) return say("بداية الدوام يجب أن تكون قبل نهايته.", "error");
  save({ hours: { open, close }, weeklyOff: Number($("weeklyOff").value) });
};
$("medForm").onsubmit = e => { e.preventDefault(); save({ medicines: parseMedicines($("medicines").value) }); };
