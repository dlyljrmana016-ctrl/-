import { DEMO_MODE, getFirebase, authErrorText, esc } from "./common.js";

const $ = (s) => document.querySelector(s);
const show = (el, on) => el.classList.toggle("hidden", !on);
const say = (el, text, cls = "err") => (el.innerHTML = text ? `<div class="msg ${cls}">${esc(text)}</div>` : "");

let fb;

if (DEMO_MODE) {
  show($("#demoNotice"), true);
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
    // التحقق أن المستخدم أدمن: وجود المستند admins/{uid}
    try {
      const a = await fb.fs.getDoc(fb.fs.doc(fb.db, "admins", user.uid));
      if (!a.exists()) throw new Error("not-admin");
      show($("#authBox"), false);
      show($("#dash"), true);
      await refresh();
    } catch (e) {
      await fb.authM.signOut(fb.auth);
      show($("#authBox"), true);
      show($("#dash"), false);
      say($("#authMsg"), "هذا الحساب ليس أدمن.");
    }
  });
}

$("#authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!fb) return;
  say($("#authMsg"), "");
  try {
    await fb.authM.signInWithEmailAndPassword(fb.auth, $("#email").value.trim(), $("#pass").value);
  } catch (err) {
    say($("#authMsg"), authErrorText(err));
  }
});
$("#logout").addEventListener("click", () => fb.authM.signOut(fb.auth));

function row(id, p, approved) {
  return `<div class="admin-item">
    <div>
      <b>${esc(p.name)}</b>
      <div class="muted" dir="ltr" style="text-align:right">${esc(p.phone || "—")}</div>
      <div class="muted">${esc(p.address || "لم يحدد العنوان بعد")}</div>
    </div>
    <div class="actions" style="margin:0">
      ${
        approved
          ? `<button class="btn red sm" data-act="revoke" data-id="${esc(id)}">إيقاف</button>`
          : `<button class="btn sm" data-act="approve" data-id="${esc(id)}">✅ موافقة</button>`
      }
      <button class="btn red sm" data-act="delete" data-id="${esc(id)}">🗑️ حذف</button>
    </div>
  </div>`;
}

async function refresh() {
  const snap = await fb.fs.getDocs(fb.fs.collection(fb.db, "pharmacies"));
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const pend = items.filter((p) => !p.approved);
  const appr = items.filter((p) => p.approved);
  $("#nPending").textContent = `(${pend.length})`;
  $("#nApproved").textContent = `(${appr.length})`;
  $("#pendingList").innerHTML = pend.length ? pend.map((p) => row(p.id, p, false)).join("") : `<p class="muted">لا يوجد طلبات.</p>`;
  $("#approvedList").innerHTML = appr.length ? appr.map((p) => row(p.id, p, true)).join("") : `<p class="muted">لا توجد صيدليات بعد.</p>`;
}

document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const ref = fb.fs.doc(fb.db, "pharmacies", b.dataset.id);
  try {
    if (b.dataset.act === "approve") await fb.fs.updateDoc(ref, { approved: true });
    if (b.dataset.act === "revoke") await fb.fs.updateDoc(ref, { approved: false });
    if (b.dataset.act === "delete") {
      if (!confirm("حذف هذه الصيدلية نهائياً؟")) return;
      await fb.fs.deleteDoc(ref);
    }
    say($("#msg"), "تم ✅", "ok");
    await refresh();
  } catch (err) {
    say($("#msg"), authErrorText(err));
  }
});
