import { auth, db, createUserWithEmailAndPassword, deleteUser, signOut, doc, setDoc, serverTimestamp } from "./firebase-init.js";
import { $, say, mountChrome, fillNeighborhoods, fillWeeklyOff, makePicker, useMyLocation, toMin } from "./shared.js";

mountChrome("register");
fillNeighborhoods($("neighborhood"), "اختر الحي");
fillWeeklyOff($("weeklyOff"));

let point = null;
const picker = makePicker("registerMap", (lat, lng) => {
  point = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
  $("locState").textContent = "✓ تم تحديد الموقع";
  $("locState").className = "status success";
});
$("myLocation").onclick = () => picker && useMyLocation(picker);

$("registerForm").onsubmit = async e => {
  e.preventDefault();
  if ($("password").value !== $("password2").value) return say("كلمتا المرور غير متطابقتين.", "error");
  if (!point) return say("حدد موقع الصيدلية على الخريطة أولاً.", "error");
  const open = $("openTime").value, close = $("closeTime").value;
  if (toMin(close) > 21 * 60) return say("نهاية الدوام يجب ألا تتجاوز 9 مساءً.", "error");
  if (toMin(open) >= toMin(close)) return say("بداية الدوام يجب أن تكون قبل نهايته.", "error");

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
      hours: { open, close }, weeklyOff: Number($("weeklyOff").value), ...point
    });
    await signOut(auth);
    $("registerForm").reset(); picker?.clear(); point = null;
    $("locState").textContent = "لم يُحدد الموقع بعد"; $("locState").className = "status neutral";
    say("وصل طلبك بنجاح وهو بانتظار موافقة الإدارة. لن تتمكن من الدخول قبل التفعيل.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (err) {
    console.error(err);
    if (user) await deleteUser(user).catch(() => {}); // لا نترك حساباً يتيماً بدون طلب
    say({
      "auth/email-already-in-use": "هذا البريد مستخدم مسبقاً. استخدم بريداً آخر أو سجّل الدخول.",
      "auth/weak-password": "كلمة المرور ضعيفة؛ استخدم 8 أحرف على الأقل.",
      "auth/invalid-email": "صيغة البريد الإلكتروني غير صحيحة."
    }[err.code] || "تعذر إرسال الطلب. تحقق من الاتصال وحاول مجدداً.", "error");
  } finally {
    btn.disabled = false; btn.textContent = "إرسال طلب التسجيل";
  }
};
