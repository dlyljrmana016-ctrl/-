import {
  auth, db, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  doc, getDoc, onSnapshot, updateDoc, serverTimestamp
} from "./firebase-init.js";
import {
  $, el, say, mountChrome, clock, addDays, getStatus, formatDate, toMin, fillWeeklyOff, parseMedicines,
  cutoffMs, nightEndMs, REMINDER_START, DUTY_END, HOUR
} from "./shared.js";

mountChrome("pharmacist");
fillWeeklyOff($("weeklyOff"));
let ref = null, pharmacy = null, unsub = null, dismissedNight = null;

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

/* ---------- العرض ---------- */
function paintStatic() {
  $("pharmacyName").textContent = pharmacy.name;
  $("pharmacyMeta").textContent = [pharmacy.neighborhood, pharmacy.address].filter(Boolean).join(" · ");
  $("openTime").value = pharmacy.hours?.open || "";
  $("closeTime").value = pharmacy.hours?.close || "";
  $("weeklyOff").value = String(pharmacy.weeklyOff ?? -1);
  if (document.activeElement !== $("medicines")) $("medicines").value = (pharmacy.medicines || []).join("\n");
  const c = clock(), nights = Array.from({ length: 7 }, (_, i) => addDays(c.night, i));
  $("nights").replaceChildren(...nights.map((key, i) => {
    const on = pharmacy.dutyNights?.includes(key);
    return el("button", { class: "night" + (on ? " on" : ""), type: "button", "aria-pressed": on,
      onclick: () => toggleNight(key),
      text: `${i === 0 ? "الليلة" : formatDate(key)}${on ? " ✓" : ""}` });
  }));
  if ("Notification" in window && Notification.permission === "default") show("notifyBtn", true);
}

/** يُستدعى كل 30 ثانية: الحالة الحية وتنبيه التمديد */
function paintLive() {
  if (!pharmacy) return;
  const st = getStatus(pharmacy), c = clock(), ms = Date.now();
  $("liveStatus").className = `status ${st.cls}`;
  $("liveStatus").textContent = st.label;
  const afterCutoff = c.nm >= 21 * 60;
  $("setOpen").disabled = afterCutoff;
  show("openHint", afterCutoff);
  const dutyNow = st.duty && afterCutoff;
  show("extendNow", dutyNow);
  const inReminder = dutyNow && c.nm >= REMINDER_START && c.nm < DUTY_END && !(pharmacy.extendUntil > ms) && dismissedNight !== c.night;
  show("reminder", inReminder);
  if (inReminder && !paintLive.notified?.has(c.night)) {
    (paintLive.notified ??= new Set()).add(c.night);
    if ("Notification" in window && Notification.permission === "granted")
      new Notification("دليل صيدليات جرمانا", { body: "المناوبة تنتهي الساعة 1 ص. هل تريد التمديد؟", icon: "logo-daleel-germana.png" });
  }
}
setInterval(paintLive, 30000);

/* ---------- الإجراءات ---------- */
function toggleNight(key) {
  const set = new Set(pharmacy.dutyNights || []);
  set.has(key) ? set.delete(key) : set.add(key);
  const today = clock().night; // نحذف الليالي القديمة حتى لا تكبر القائمة
  save({ dutyNights: [...set].filter(k => k >= today).sort() });
}

function setOverride(value) {
  const c = clock();
  const until = value === "open" ? cutoffMs(c.key) : c.nm >= 21 * 60 ? Math.max(nightEndMs(c.night), pharmacy.extendUntil || 0) : cutoffMs(c.key);
  save({ override: value, overrideUntil: value === "auto" ? 0 : until });
}

function extend() {
  const c = clock(), base = Math.max(pharmacy.extendUntil || 0, nightEndMs(c.night));
  if (base >= nightEndMs(c.night) + 3 * HOUR) return say("وصلت الحد الأقصى للتمديد (3 ساعات).", "warn");
  save({ extendUntil: base + HOUR, override: "auto", overrideUntil: 0 });
}

$("setOpen").onclick = () => setOverride("open");
$("setClosed").onclick = () => setOverride("closed");
$("setAuto").onclick = () => setOverride("auto");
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
