import {
  DEMO_MODE, getFirebase, getStatus, getNow, esc, directionsUrl, todayHoursText,
  makeMap, pinIcon, STATUS_COLORS, distanceKm, formatDistance, whatsappUrl,
} from "./common.js";
import { demoPharmacies } from "./demo-data.js";

const $ = (s) => document.querySelector(s);
let all = [];
let filter = "all";
let markers = {};
let userPos = null; // [lat, lng] بعد الضغط على زر "أقرب صيدلية"
let nearestId = null;
const map = makeMap("map");
const layer = L.layerGroup().addTo(map);
const userLayer = L.layerGroup().addTo(map);

async function load() {
  if (DEMO_MODE) {
    $("#demoNotice").classList.remove("hidden");
    return demoPharmacies();
  }
  const { db, fs } = await getFirebase();
  const snap = await fs.getDocs(
    fs.query(fs.collection(db, "pharmacies"), fs.where("approved", "==", true))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

const rank = { duty: 0, open: 1, closed: 2 };
const distOf = (p) =>
  userPos && typeof p.lat === "number" ? distanceKm(userPos[0], userPos[1], p.lat, p.lng) : null;

function visible() {
  const q = $("#q").value.trim().toLowerCase();
  const now = getNow();
  return all
    .map((p) => ({ p, s: getStatus(p, now), d: distOf(p) }))
    .filter(({ p, s }) => {
      if (filter === "open" && !s.open) return false;
      if (filter === "closed" && s.open) return false;
      if (filter === "duty" && s.key !== "duty") return false;
      if (q && !(`${p.name} ${p.address}`.toLowerCase().includes(q))) return false;
      return true;
    })
    .sort(
      (a, b) =>
        rank[a.s.key] - rank[b.s.key] ||
        (userPos ? (a.d ?? 1e9) - (b.d ?? 1e9) : a.p.name.localeCompare(b.p.name, "ar"))
    );
}

function counts() {
  const now = getNow();
  const st = all.map((p) => getStatus(p, now));
  $("#c-all").textContent = st.length;
  $("#c-open").textContent = st.filter((s) => s.open).length;
  $("#c-duty").textContent = st.filter((s) => s.key === "duty").length;
  $("#c-closed").textContent = st.filter((s) => !s.open).length;
}

function render() {
  counts();
  const items = visible();
  layer.clearLayers();
  markers = {};

  $("#list").innerHTML = items.length
    ? items
        .map(({ p, s, d }) => {
          const wa = whatsappUrl(p);
          return `
      <article class="card ${s.key} ${p.id === nearestId ? "hl" : ""}" data-id="${esc(p.id)}">
        <h3><span>${esc(p.name)}${p.id === nearestId ? '<span class="tag-near">الأقرب</span>' : ""}</span>
          <span class="badge ${s.key}">${s.label}</span></h3>
        <p class="muted">📍 ${esc(p.address || "—")}${d != null ? ` • 📏 ${formatDistance(d)}` : ""}</p>
        <p class="muted">🕒 اليوم: ${todayHoursText(p, getNow())} • ${esc(s.detail)}</p>
        <div class="actions">
          <a class="btn" href="${directionsUrl(p)}" target="_blank" rel="noopener">🧭 سير</a>
          ${p.phone ? `<a class="btn ghost" href="tel:${esc(p.phone)}">📞 اتصال</a>` : ""}
          ${wa ? `<a class="btn wa" href="${esc(wa)}" target="_blank" rel="noopener">💬 واتساب</a>` : ""}
          <button class="btn ghost" data-show="${esc(p.id)}">🗺️ على الخريطة</button>
        </div>
      </article>`;
        })
        .join("")
    : `<div class="empty">لا توجد صيدليات مطابقة حالياً.</div>`;

  items.forEach(({ p, s }) => {
    if (typeof p.lat !== "number" || typeof p.lng !== "number") return;
    const m = L.marker([p.lat, p.lng], { icon: pinIcon(STATUS_COLORS[s.key]) }).addTo(layer);
    m.bindPopup(
      `<b>${esc(p.name)}</b><br>${s.label} • ${esc(s.detail)}<br>
       <a href="${directionsUrl(p)}" target="_blank" rel="noopener">🧭 سير</a>`
    );
    markers[p.id] = m;
  });
}

// ---------- أقرب صيدلية مفتوحة ----------
let noteTimer;
function note(text) {
  const el = $("#geoMsg");
  el.textContent = text;
  el.classList.remove("hidden");
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => el.classList.add("hidden"), 7000);
}

function showUser() {
  userLayer.clearLayers();
  if (!userPos) return;
  L.circleMarker(userPos, {
    radius: 9, color: "#fff", weight: 3, fillColor: "#1a73e8", fillOpacity: 1,
  }).addTo(userLayer).bindTooltip("موقعك");
}

function findNearestOpen() {
  const now = getNow();
  return all
    .filter((p) => typeof p.lat === "number" && getStatus(p, now).open)
    .map((p) => ({ p, d: distanceKm(userPos[0], userPos[1], p.lat, p.lng) }))
    .sort((a, b) => a.d - b.d)[0];
}

$("#nearBtn").addEventListener("click", () => {
  const btn = $("#nearBtn");
  if (!navigator.geolocation) return note("متصفحك لا يدعم تحديد الموقع.");
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = "⏳ جاري تحديد موقعك...";

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      btn.disabled = false;
      btn.textContent = label;
      userPos = [pos.coords.latitude, pos.coords.longitude];
      showUser();

      const best = findNearestOpen();
      if (!best) {
        nearestId = null;
        render();
        map.setView(userPos, 14);
        return note("لا توجد صيدلية مفتوحة حالياً.");
      }
      nearestId = best.p.id;
      // نُظهر كل الصيدليات حتى لا يخفيها فلتر أو بحث سابق
      filter = "all";
      $("#q").value = "";
      document.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c.dataset.f === "all"));
      render();

      const m = markers[best.p.id];
      if (m) {
        map.fitBounds(L.latLngBounds([userPos, m.getLatLng()]), { padding: [60, 60], maxZoom: 17 });
        m.openPopup();
      }
      $("#list").scrollTo({ top: 0, behavior: "smooth" });
      $("#map").scrollIntoView({ behavior: "smooth", block: "center" });
      note(`أقرب صيدلية مفتوحة: ${best.p.name} (على بعد ${formatDistance(best.d)})`);
    },
    (err) => {
      btn.disabled = false;
      btn.textContent = label;
      note(
        err.code === 1
          ? "لم تسمح بالوصول إلى موقعك. فعّل إذن الموقع للمتصفح ثم أعد المحاولة."
          : "تعذّر تحديد موقعك. تأكد من تشغيل GPS وحاول مرة أخرى."
      );
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
  );
});

document.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (chip) {
    document.querySelectorAll(".chip").forEach((c) => c.classList.remove("on"));
    chip.classList.add("on");
    filter = chip.dataset.f;
    render();
    return;
  }
  const show = e.target.closest("[data-show]");
  if (show) {
    const m = markers[show.dataset.show];
    if (m) {
      map.flyTo(m.getLatLng(), 17);
      m.openPopup();
      $("#map").scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }
});
$("#q").addEventListener("input", render);

(async function init() {
  try {
    all = await load();
  } catch (err) {
    console.error(err);
    $("#list").innerHTML = `<div class="empty">تعذّر تحميل البيانات. تحقق من إعدادات Firebase وقواعد الأمان.</div>`;
    return;
  }
  render();
  setInterval(render, 60000); // تحديث الحالة كل دقيقة
})();
