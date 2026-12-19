import { db, collection, query, where, onSnapshot } from "./firebase-init.js";
import {
  $, el, say, mountChrome, fillNeighborhoods, makeMap, clock, getStatus, hoursText, offLabel,
  haversineKm, inBounds, directionsUrl, telUrl, waUrl, share, pharmacyShareText, BOUNDS
} from "./shared.js";

mountChrome("home");
fillNeighborhoods($("area"), "كل الأحياء");
$("dutyDate").value = clock().night;

const MODES = ["nearby", "open", "duty", "all"];
let pharmacies = [], shown = [], userPos = null, mode = "nearby", selectedId = null, firstLoad = true;
const map = makeMap("map");
const layer = map && L.layerGroup().addTo(map);
const userLayer = map && L.layerGroup().addTo(map);
const markers = new Map();
const dist = p => userPos ? haversineKm(userPos, p) : null;

/* ---------- البيانات المعروضة ---------- */
function visible() {
  const q = $("search").value.trim().toLowerCase(), area = $("area").value, date = $("dutyDate").value;
  return pharmacies
    .filter(p => (!area || p.neighborhood === area) &&
      (!q || [p.name, p.address, p.neighborhood, ...(p.medicines || [])].join(" ").toLowerCase().includes(q)))
    .filter(p => mode === "open" ? getStatus(p).open : mode === "duty" ? p.dutyNights?.includes(date) : true)
    .sort((a, b) => userPos ? dist(a) - dist(b) : a.name.localeCompare(b.name, "ar"));
}

const EMPTY = { open: "لا توجد صيدليات مفتوحة الآن. جرّب «مناوبة الليلة».", duty: "لا توجد صيدليات مناوبة مسجلة لهذه الليلة بعد." };

function render({ fit = true } = {}) {
  shown = visible();
  $("count-open").textContent = pharmacies.filter(p => getStatus(p).open).length;
  $("count-duty").textContent = pharmacies.filter(p => getStatus(p).duty).length;
  $("count-all").textContent = pharmacies.length;
  $("sub-nearby").textContent = userPos ? "✓ مرتبة حسب القرب" : "اضغط لتحديد موقعك";
  $("resultCount").textContent = `${shown.length} صيدلية`;
  $("sortInfo").textContent = userPos ? "· مرتبة حسب القرب منك" : "· مرتبة أبجدياً";
  $("locPrompt").classList.toggle("hidden", !(mode === "nearby" && !userPos));
  $("pharmacyResults").replaceChildren(...(shown.length ? shown.map(card)
    : [el("p", { class: "empty", text: EMPTY[mode] || "لا توجد نتائج مطابقة." })]));
  if (map) drawMap(fit);
}

function card(p) {
  const st = getStatus(p), d = dist(p), hrs = hoursText(p), off = offLabel(p);
  const q = $("search").value.trim().toLowerCase();
  const meds = q ? (p.medicines || []).filter(m => m.toLowerCase().includes(q)) : [];
  const wa = waUrl(p, meds[0] ? `السلام عليكم، هل يتوفر عندكم ${meds[0]}؟` : undefined);
  return el("article", {
    class: "pharmacy" + (st.open ? " is-open" : "") + (p.id === selectedId ? " selected" : ""), "data-id": p.id,
    onclick: e => { if (!e.target.closest("a,button")) select(p.id, { fly: true }); }
  },
    el("div", { class: "pharmacy-head" },
      el("h3", { text: p.name }),
      el("span", { class: `status ${st.cls}`, text: st.label })),
    el("div", { class: "meta" },
      el("span", { text: [p.neighborhood, p.address].filter(Boolean).join(" · ") }),
      d != null && el("span", { class: "dist", text: `تبعد ${d.toFixed(1)} كم` }),
      hrs && el("span", { text: `الدوام: ${hrs}` }),
      off && el("span", { text: `العطلة: ${off}` })),
    meds.length > 0 && el("div", { class: "meds", text: `💊 يتوفر لدينا: ${meds.join("، ")}` }),
    (st.duty || mode === "duty") && el("span", { class: "status duty", text: "مناوبة · 9 م – 1 ص" }),
    el("div", { class: "actions" },
      p.phone && el("a", { class: "btn primary", href: telUrl(p), text: "اتصال" }),
      wa && el("a", { class: "btn wa", href: wa, target: "_blank", rel: "noopener", text: "واتساب" }),
      el("a", { class: "btn soft", href: directionsUrl(p), target: "_blank", rel: "noopener", text: "الاتجاهات" }),
      el("button", { class: "btn ghost", type: "button", text: "مشاركة", onclick: () => share(p.name, pharmacyShareText(p)) }),
      map && el("button", { class: "btn ghost", type: "button", text: "على الخريطة", onclick: () => { setView("map"); select(p.id, { fly: true }); } })));
}

/* ---------- الخريطة والتحديد المتبادل ---------- */
const iconFor = (p, sel) => {
  const st = getStatus(p);
  const kind = st.duty && st.open ? "duty-now" : st.duty ? "duty-night" : st.open ? "open" : "closed";
  return L.divIcon({
    className: "pharmacy-marker", iconSize: sel ? [38, 46] : [32, 40],
    iconAnchor: sel ? [19, 43] : [16, 38], popupAnchor: [0, -36],
    html: `<span class="pin ${kind}${sel ? " sel" : ""}"><span>✚</span></span>`
  });
};

function popup(p) {
  const st = getStatus(p);
  return el("div", {}, el("b", { text: p.name }), el("br"),
    el("span", { class: `status ${st.cls}`, text: st.label }), el("br"),
    p.phone && el("a", { href: telUrl(p), text: "📞 اتصال" }));
}

function drawMap(fit) {
  layer.clearLayers(); userLayer.clearLayers(); markers.clear();
  for (const p of shown.filter(x => inBounds(x.lat, x.lng))) {
    const m = L.marker([p.lat, p.lng], { icon: iconFor(p, p.id === selectedId) }).addTo(layer).bindPopup(() => popup(p));
    m.on("click", () => select(p.id, { scroll: true }));
    markers.set(p.id, m);
  }
  if (userPos && inBounds(userPos.lat, userPos.lng)) L.circleMarker([userPos.lat, userPos.lng], { radius: 8, color: "#fff", weight: 3, fillColor: "#2563eb", fillOpacity: 1 })
    .addTo(userLayer).bindTooltip("موقعك");
  if (fit) fitMap();
}

function fitMap() {
  const pool = (mode === "nearby" && userPos ? shown.slice(0, 5) : shown).filter(p => inBounds(p.lat, p.lng));
  const pts = pool.map(p => [p.lat, p.lng]);
  if (userPos && inBounds(userPos.lat, userPos.lng)) pts.push([userPos.lat, userPos.lng]);
  if (!pts.length) map.fitBounds([[BOUNDS.south, BOUNDS.west], [BOUNDS.north, BOUNDS.east]], { padding: [8, 8] });
  else if (pts.length === 1) map.setView(pts[0], 16);
  else map.fitBounds(pts, { padding: [28, 28], maxZoom: 16 });
}

/** تحديد صيدلية: يظلل البطاقة والدبوس معاً، ويحرك الخريطة أو القائمة عند الحاجة */
function select(id, { fly = false, scroll = false } = {}) {
  const prev = selectedId; selectedId = id;
  document.querySelectorAll(".pharmacy").forEach(c => c.classList.toggle("selected", c.dataset.id === id));
  for (const pid of [prev, id]) {
    const p = shown.find(x => x.id === pid);
    if (p && markers.has(pid)) markers.get(pid).setIcon(iconFor(p, pid === id));
  }
  const p = shown.find(x => x.id === id);
  if (fly && map && p && inBounds(p.lat, p.lng)) { map.flyTo([p.lat, p.lng], 17, { duration: 0.6 }); markers.get(id)?.openPopup(); }
  if (scroll) document.querySelector(`.pharmacy[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function setView(v) {
  $("results").dataset.view = v;
  document.querySelectorAll(".view-toggle button").forEach(b => b.classList.toggle("on", b.dataset.view === v));
  if (v === "map" && map) setTimeout(() => { map.invalidateSize(); fitMap(); }, 60);
}

/* ---------- الأوضاع والموقع ---------- */
function setMode(m, { scroll = false, hash = true } = {}) {
  mode = m;
  document.querySelectorAll(".mode-card").forEach(b => {
    const on = b.dataset.mode === m; b.classList.toggle("on", on); b.setAttribute("aria-selected", on);
  });
  $("dutyBar").classList.toggle("hidden", m !== "duty");
  if (hash) history.replaceState(null, "", `#${m}`);
  render();
  if (scroll) $("finder").scrollIntoView({ behavior: "smooth", block: "start" });
}

function locate(silent = false) {
  if (!navigator.geolocation) return silent || say("المتصفح لا يدعم تحديد الموقع.", "error");
  const btn = $("locate"); btn.disabled = true; btn.textContent = "جارٍ التحديد…";
  navigator.geolocation.getCurrentPosition(pos => {
    userPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    btn.disabled = false; btn.textContent = "⌖ موقعي";
    if (mode !== "nearby" && !silent) setMode("nearby"); else render();
    if (!inBounds(userPos.lat, userPos.lng)) say("يبدو أنك خارج جرمانا؛ المسافات تقريبية بخط مستقيم.", "warn");
  }, () => {
    btn.disabled = false; btn.textContent = "⌖ موقعي";
    if (!silent) say("لم يُسمح بتحديد الموقع. يمكنك التصفح حسب الحي أو الاسم.", "warn");
  }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}

function fromHash(scroll) {
  const m = location.hash.slice(1);
  if (!MODES.includes(m)) return false;
  setMode(m, { scroll, hash: false });
  if (m === "nearby" && !userPos && scroll) locate();
  return true;
}

document.querySelectorAll(".mode-card").forEach(b => b.onclick = () => {
  setMode(b.dataset.mode);
  if (b.dataset.mode === "nearby" && !userPos) locate();
});
document.querySelectorAll(".view-toggle button").forEach(b => b.onclick = () => setView(b.dataset.view));
$("search").oninput = () => render();
$("area").onchange = $("dutyDate").onchange = () => render();
$("locate").onclick = $("locate2").onclick = () => locate();
$("shareDuty").onclick = () => shown.length
  ? share("مناوبة الليلة في جرمانا", `🌙 صيدليات المناوبة (9 م – 1 ص) في جرمانا:\n\n${shown.map(pharmacyShareText).join("\n\n")}`)
  : say("لا توجد صيدليات مناوبة لمشاركتها.", "warn");
addEventListener("hashchange", () => fromHash(true));

/* ---------- التشغيل ---------- */
if (!fromHash(true)) setMode("nearby", { hash: false });
navigator.permissions?.query({ name: "geolocation" }).then(r => r.state === "granted" && locate(true)).catch(() => {});

onSnapshot(query(collection(db, "pharmacies"), where("active", "==", true)), snap => {
  pharmacies = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  render({ fit: firstLoad }); firstLoad = false;
}, e => { say("تعذر تحميل الصيدليات. تحقق من الاتصال وقواعد Firestore.", "error"); console.error(e); });

setInterval(() => render({ fit: false }), 60000); // تحديث الحالات مع الوقت (9 م، 1 ص)
