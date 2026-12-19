import {
  auth, db, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc, serverTimestamp
} from "./firebase-init.js";
import {
  $, el, say, mountChrome, fillNeighborhoods, fillWeeklyOff, offLabel, makePicker, getStatus, clock, hoursText, toMin, directionsUrl
} from "./shared.js";

mountChrome("admin");
fillNeighborhoods($("neighborhood"), "اختر الحي");
fillWeeklyOff($("weeklyOff"));

let apps = [], pharmacies = [], point = null;
const ts = serverTimestamp;
const show = (id, on) => $(id).classList.toggle("hidden", !on);

const picker = makePicker("adminMap", (lat, lng) => {
  point = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
  $("locState").textContent = `✓ ${point.lat}, ${point.lng}`;
  $("locState").className = "status success";
});

/* ---------- الدخول ---------- */
$("loginForm").onsubmit = async e => {
  e.preventDefault();
  try { await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value); }
  catch (err) { say("تعذر تسجيل الدخول.", "error"); console.error(err); }
};
$("logout").onclick = () => signOut(auth);

onAuthStateChanged(auth, async user => {
  show("login", !user); show("dashboard", false);
  if (!user) return;
  try {
    const a = await getDoc(doc(db, "admins", user.uid));
    if (!a.exists() || a.data().active !== true) throw new Error("هذا الحساب غير مخوّل كمدير.");
    show("login", false); show("dashboard", true);
    await loadAll();
  } catch (e) { say(e.message || "تعذر التحقق من الصلاحية.", "error"); await signOut(auth); }
});

/* ---------- التحميل والعرض ---------- */
async function loadAll() {
  const [a, p] = await Promise.all([getDocs(collection(db, "pharmacyApplications")), getDocs(collection(db, "pharmacies"))]);
  apps = a.docs.map(d => ({ id: d.id, ...d.data() }));
  pharmacies = p.docs.map(d => ({ id: d.id, ...d.data() }));
  renderStats(); renderApps(); renderPharmacies();
}

/** ينفذ إجراءً ثم يعيد التحميل برسالة نجاح/فشل موحدة */
async function run(action, ok, fail) {
  try { await action(); say(ok); await loadAll(); }
  catch (e) { say(fail, "error"); console.error(e); }
}

function renderStats() {
  const night = clock().night;
  $("sPending").textContent = apps.filter(a => a.status === "pending").length;
  $("sActive").textContent = pharmacies.filter(p => p.active).length;
  $("sDisabled").textContent = pharmacies.filter(p => !p.active).length;
  $("sDuty").textContent = pharmacies.filter(p => p.active && p.dutyNights?.includes(night)).length;
}

function renderApps() {
  const status = $("appFilter").value, list = apps.filter(a => a.status === status);
  $("applicationRows").replaceChildren(...(list.length ? list.map(appCard)
    : [el("p", { class: "empty", text: status === "pending" ? "لا توجد طلبات بانتظار الموافقة." : "لا توجد طلبات مرفوضة." })]));
}

function appCard(a) {
  return el("article", { class: "pharmacy" },
    el("div", { class: "pharmacy-head" }, el("h3", { text: a.name || "طلب صيدلية" }),
      el("span", { class: "status warning", text: a.status === "pending" ? "بانتظار الموافقة" : "مرفوض" })),
    el("div", { class: "meta" },
      ...[a.neighborhood, a.address, a.phone, a.email, hoursText(a) && `الدوام: ${hoursText(a)}`, offLabel(a) && `العطلة: ${offLabel(a)}`]
        .filter(Boolean).map(t => el("span", { text: t }))),
    el("div", { class: "actions" },
      el("button", { class: "btn primary", type: "button", text: "موافقة وتفعيل", onclick: () => approve(a) }),
      a.status === "pending" && el("button", { class: "btn danger", type: "button", text: "رفض", onclick: () => reject(a) }),
      el("a", { class: "btn soft", href: directionsUrl(a), target: "_blank", rel: "noopener", text: "مراجعة الموقع" })));
}

const approve = a => run(async () => {
  // معرّف الصيدلية = uid صاحبها، فلا يمكن أن تتكرر الموافقة على نفس الطلب
  await setDoc(doc(db, "pharmacies", a.uid), {
    name: a.name, phone: a.phone, neighborhood: a.neighborhood, address: a.address, hours: a.hours, weeklyOff: a.weeklyOff ?? -1, medicines: [],
    lat: a.lat, lng: a.lng, ownerUid: a.uid, active: true,
    override: "auto", overrideUntil: 0, dutyNights: [], extendUntil: 0, createdAt: ts(), updatedAt: ts()
  });
  await setDoc(doc(db, "pharmacists", a.uid), { pharmacyId: a.uid, email: a.email, active: true, createdAt: ts() });
  await updateDoc(doc(db, "pharmacyApplications", a.uid), { status: "approved", approvedAt: ts(), approvedBy: auth.currentUser.uid });
}, "تمت الموافقة وتفعيل حساب الصيدلية.", "تعذرت الموافقة. تحقق من قواعد Firestore.");

const reject = a => confirm("تأكيد رفض الطلب؟") && run(
  () => updateDoc(doc(db, "pharmacyApplications", a.uid), { status: "rejected", rejectedAt: ts(), rejectedBy: auth.currentUser.uid }),
  "تم رفض الطلب.", "تعذر رفض الطلب.");

function renderPharmacies() {
  const q = $("pSearch").value.trim(), f = $("pFilter").value;
  const list = pharmacies.filter(p => (!q || p.name?.includes(q)) &&
    (!f || (f === "active") === !!p.active));
  $("pharmacyRows").replaceChildren(...(list.length ? list.map(row)
    : [el("tr", {}, el("td", { colspan: 4, class: "muted", text: "لا توجد صيدليات." }))]));
}

function row(p) {
  const st = getStatus(p);
  return el("tr", {},
    el("td", {}, el("strong", { text: p.name }), el("br"), el("span", { class: "muted small", text: p.phone || "" })),
    el("td", { text: p.neighborhood || "—" }),
    el("td", {}, p.active ? el("span", { class: `status ${st.cls}`, text: st.label }) : el("span", { class: "status danger", text: "معطلة" })),
    el("td", {}, el("div", { class: "actions" },
      el("button", { class: "btn ghost", type: "button", text: "تعديل", onclick: () => edit(p) }),
      el("button", { class: p.active ? "btn danger" : "btn primary", type: "button", text: p.active ? "تعطيل" : "تفعيل", onclick: () => toggle(p) }),
      el("button", { class: "btn danger", type: "button", text: "حذف", onclick: () => remove(p) }))));
}

// التعطيل يوقف ظهور الصيدلية للزوار ويمنع حساب الصيدلي من لوحته
const toggle = p => run(async () => {
  const active = !p.active;
  await updateDoc(doc(db, "pharmacies", p.id), { active, updatedAt: ts() });
  if (p.ownerUid) await updateDoc(doc(db, "pharmacists", p.ownerUid), { active });
}, p.active ? "تم تعطيل الصيدلية وحسابها." : "تم تفعيل الصيدلية وحسابها.", "تعذر تغيير الحالة.");

// حذف حساب الدخول نفسه (Authentication) يتم يدوياً من Firebase Console
const remove = p => confirm(`حذف «${p.name}» نهائياً مع بيانات حسابها؟`) && run(async () => {
  await deleteDoc(doc(db, "pharmacies", p.id));
  if (p.ownerUid) {
    await deleteDoc(doc(db, "pharmacists", p.ownerUid));
    await deleteDoc(doc(db, "pharmacyApplications", p.ownerUid));
  }
}, "تم حذف الصيدلية.", "تعذر الحذف.");

/* ---------- نموذج الإضافة والتعديل ---------- */
function edit(p) {
  setTab("form");
  $("formTitle").textContent = "تعديل صيدلية";
  $("editId").value = p.id;
  for (const k of ["name", "phone", "neighborhood", "address"]) $(k).value = p[k] || "";
  $("openTime").value = p.hours?.open || ""; $("closeTime").value = p.hours?.close || "";
  $("weeklyOff").value = String(p.weeklyOff ?? -1);
  picker?.set(p.lat, p.lng, 17);
}

function resetForm() {
  $("pharmacyForm").reset(); $("editId").value = ""; $("formTitle").textContent = "إضافة صيدلية";
  picker?.clear(); point = null;
  $("locState").textContent = "لم يُحدد الموقع"; $("locState").className = "status neutral";
}
$("reset").onclick = resetForm;

$("pharmacyForm").onsubmit = e => {
  e.preventDefault();
  const open = $("openTime").value, close = $("closeTime").value;
  if (!point) return say("حدد موقع الصيدلية داخل جرمانا.", "error");
  if (close && toMin(close) > 21 * 60) return say("نهاية الدوام يجب ألا تتجاوز 9 مساءً.", "error");
  const id = $("editId").value;
  const data = {
    name: $("name").value.trim(), phone: $("phone").value.trim(), neighborhood: $("neighborhood").value,
    address: $("address").value.trim(), hours: { open, close }, weeklyOff: Number($("weeklyOff").value), ...point, updatedAt: ts()
  };
  run(async () => {
    if (id) await updateDoc(doc(db, "pharmacies", id), data);
    else await addDoc(collection(db, "pharmacies"), {
      ...data, active: true, override: "auto", overrideUntil: 0, dutyNights: [], medicines: [], extendUntil: 0, createdAt: ts()
    });
    resetForm();
  }, "تم حفظ الصيدلية.", "فشل الحفظ. تحقق من الصلاحيات وقواعد Firestore.");
};

/* ---------- التبويبات والفلاتر ---------- */
function setTab(name) {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("on", t.dataset.tab === name));
  for (const t of ["requests", "pharmacies", "form"]) show(`tab-${t}`, t === name);
  if (name === "form") setTimeout(() => picker?.map.invalidateSize(), 50); // الخريطة كانت مخفية
}
document.querySelectorAll(".tab[data-tab]").forEach(t => t.onclick = () => setTab(t.dataset.tab));
$("appFilter").onchange = renderApps;
$("pSearch").oninput = $("pFilter").onchange = renderPharmacies;
