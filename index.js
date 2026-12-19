import { db, collection, query, where, onSnapshot } from "./firebase-init.js";
import {
  $, el, say, mountChrome, fillNeighborhoods, makeMap, clock, getStatus, hoursText,
  haversineKm, inBounds, directionsUrl, telUrl, waUrl, share, pharmacyShareText, offLabel
} from "./shared.js";

mountChrome("home");
fillNeighborhoods($("area"), "كل الأحياء");
fillNeighborhoods($("dutyArea"), "كل الأحياء");
$("dutyDate").value = clock().night;

let pharmacies = [], userPos = null, filter = "all", dutyList = [];
const map = makeMap("map");
const layer = map && L.layerGroup().addTo(map);
const markers = new Map();
const dist = p => userPos ? haversineKm(userPos, p) : null;
const byDistance = (a, b) => userPos ? dist(a) - dist(b) : a.name.localeCompare(b.name, "ar");

function card(p) {
  const st = getStatus(p), d = dist(p), hrs = hoursText(p), off = offLabel(p);
  const q = $("search").value.trim().toLowerCase();
  const meds = q ? (p.medicines || []).filter(m => m.toLowerCase().includes(q)) : [];
  const wa = waUrl(p, meds[0] ? `السلام عليكم، هل يتوفر عندكم ${meds[0]}؟` : undefined);
  return el("article", { class: "pharmacy" + (st.open ? " is-open" : "") },
    el("div", { class: "pharmacy-head" },
      el("h3", { text: p.name }),
      el("span", { class: `status ${st.cls}`, text: st.label })),
    el("div", { class: "meta" },
      el("span", { text: [p.neighborhood, p.address].filter(Boolean).join(" · ") }),
      d != null && el("span", { class: "dist", text: `تبعد ${d.toFixed(1)} كم` }),
      hrs && el("span", { text: `الدوام: ${hrs}` }),
      off && el("span", { text: `العطلة: ${off}` })),
    meds.length > 0 && el("div", { class: "meds", text: `💊 يتوفر لدينا: ${meds.join("، ")}` }),
    st.duty && el("span", { class: "status duty", text: "مناوبة الليلة · 9 م – 1 ص" }),
    el("div", { class: "actions" },
      p.phone && el("a", { class: "btn primary", href: telUrl(p), text: "اتصال" }),
      wa && el("a", { class: "btn wa", href: wa, target: "_blank", rel: "noopener", text: "واتساب" }),
      el("a", { class: "btn soft", href: directionsUrl(p), target: "_blank", rel: "noopener", text: "الاتجاهات" }),
      el("button", { class: "btn ghost", type: "button", text: "مشاركة", onclick: () => share(p.name, pharmacyShareText(p)) }),
      map && el("button", { class: "btn ghost", type: "button", onclick: () => focusOnMap(p), text: "على الخريطة" })));
}

const fill = (id, items, emptyText) =>
  $(id).replaceChildren(...(items.length ? items.map(card) : [el("p", { class: "empty", text: emptyText })]));

function render() {
  const q = $("search").value.trim().toLowerCase(), area = $("area").value;
  const matches = p => (!area || p.neighborhood === area) &&
    (!q || [p.name, p.address, p.neighborhood, ...(p.medicines || [])].join(" ").toLowerCase().includes(q));
  const sorted = [...pharmacies].sort(byDistance);
  const list = sorted.filter(matches).filter(p => filter === "all" || getStatus(p)[filter]);

  $("statTotal").textContent = pharmacies.length;
  $("statOpen").textContent = pharmacies.filter(p => getStatus(p).open).length;
  $("statDuty").textContent = pharmacies.filter(p => getStatus(p).duty).length;
  $("countInfo").textContent = `${list.length} نتيجة` + (userPos ? " · مرتبة حسب القرب منك" : "");
  fill("pharmacyResults", list, "لا توجد نتائج مطابقة.");

  const date = $("dutyDate").value, dArea = $("dutyArea").value;
  dutyList = sorted.filter(p => p.dutyNights?.includes(date) && (!dArea || p.neighborhood === dArea));
  fill("dutyResults", dutyList, "لا توجد صيدليات مناوبة مسجلة لهذه الليلة حتى الآن.");

  $("nearby").classList.toggle("hidden", !userPos);
  if (userPos) fill("nearbyResults", sorted.filter(p => getStatus(p).open).slice(0, 3),
    "لا توجد صيدليات مفتوحة الآن. جرّب مناوبة الليلة.");

  if (layer) drawMarkers();
}

function drawMarkers() {
  layer.clearLayers(); markers.clear();
  for (const p of pharmacies) {
    const icon = L.divIcon({ className: "", iconSize: [18, 18], iconAnchor: [9, 18],
      html: `<span class="pin${getStatus(p).open ? " on" : ""}"></span>` });
    const popup = el("div", {}, el("b", { text: p.name }), el("br"), el("span", { text: p.neighborhood || "" }));
    markers.set(p.id, L.marker([p.lat, p.lng], { icon }).addTo(layer).bindPopup(popup));
  }
}

function focusOnMap(p) {
  map.setView([p.lat, p.lng], 17);
  markers.get(p.id)?.openPopup();
  $("map").scrollIntoView({ behavior: "smooth", block: "center" });
}

function locate() {
  if (!navigator.geolocation) return say("المتصفح لا يدعم تحديد الموقع.", "error");
  navigator.geolocation.getCurrentPosition(pos => {
    userPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    const inside = inBounds(userPos.lat, userPos.lng);
    $("locationInfo").textContent = inside ? "حسب موقعك الحالي" : "يبدو أنك خارج جرمانا؛ المسافات تقريبية بخط مستقيم.";
    if (map && inside) map.setView([userPos.lat, userPos.lng], 15);
    render();
    $("nearby").scrollIntoView({ behavior: "smooth" });
  }, () => say("لم يُسمح بتحديد الموقع. يمكنك التصفح حسب الحي.", "warn"),
  { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}

for (const id of ["search"]) $(id).oninput = render;
for (const id of ["area", "dutyArea", "dutyDate"]) $(id).onchange = render;
$("locate").onclick = $("locate2").onclick = locate;
$("shareDuty").onclick = () => dutyList.length
  ? share("مناوبة الليلة في جرمانا", `🌙 صيدليات المناوبة (9 م – 1 ص) في جرمانا:\n\n${dutyList.map(pharmacyShareText).join("\n\n")}`)
  : say("لا توجد صيدليات مناوبة لمشاركتها.", "warn");
document.querySelectorAll(".chip").forEach(c => c.onclick = () => {
  filter = c.dataset.filter;
  document.querySelectorAll(".chip").forEach(x => x.classList.toggle("on", x === c));
  render();
});

onSnapshot(query(collection(db, "pharmacies"), where("active", "==", true)), snap => {
  pharmacies = snap.docs.map(d => ({ id: d.id, ...d.data() }))
    .filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  render();
}, e => { say("تعذر تحميل الصيدليات. تحقق من الاتصال وقواعد Firestore.", "error"); console.error(e); });

setInterval(render, 60000); // تحديث الحالات مع مرور الوقت (إغلاق 9 م، نهاية المناوبة 1 ص)
