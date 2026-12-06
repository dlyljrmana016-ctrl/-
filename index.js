import {db,firebaseConfigured,CENTER,NEIGHBORHOODS,collection,query,where,onSnapshot,getDocs,haversineKm,damascusDateKey} from "./firebase-init.js";
const $=id=>document.getElementById(id);
const msg=(t,err=false)=>{$("message").textContent=t;$("message").className="notice"+(err?" error":"");};
const today=damascusDateKey();$("dutyDate").value=today;
for(const id of ["area","dutyArea"])for(const n of NEIGHBORHOODS){const o=document.createElement("option");o.value=n;o.textContent=n;$(id).append(o);}
let pharmacies=[],confirmed=[],userPos=null,map=null,markers=[],userMarker=null;
if(window.L){map=L.map("map").setView([CENTER.lat,CENTER.lng],CENTER.zoom);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);}
function operating(p){
 if(p.override==="open")return["مفتوحة الآن","success"];
 if(p.override==="closed")return["مغلقة الآن","danger"];
 if(!p.hours?.open||!p.hours?.close)return["ساعات العمل غير محددة","neutral"];
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Damascus",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date()).split(":").map(Number);
 const now=parts[0]*60+parts[1],[oh,om]=p.hours.open.split(":").map(Number),[ch,cm]=p.hours.close.split(":").map(Number),start=oh*60+om,end=ch*60+cm;
 const open=end<start?(now>=start||now<end):(now>=start&&now<end);
 return[open?"مفتوحة الآن":"مغلقة الآن",open?"success":"danger"];
}
function pharmacyCard(p,isDuty=false){
 const [st,cl]=operating(p),el=document.createElement("article");el.className="pharmacy";
 const head=document.createElement("div");head.className="pharmacy-head";const h=document.createElement("h3");h.textContent=p.name||"صيدلية";const badge=document.createElement("span");badge.className="status "+cl;badge.textContent=st;head.append(h,badge);
 const meta=document.createElement("div");meta.className="meta";const area=document.createElement("span");area.textContent=[p.neighborhood,p.street,p.square?"قرب "+p.square:"",p.address].filter(Boolean).join(" · ");const distance=document.createElement("span");if(userPos&&Number.isFinite(p.lat)&&Number.isFinite(p.lng))distance.textContent=`تبعد ${haversineKm(userPos,{lat:p.lat,lng:p.lng}).toFixed(1)} كم`;meta.append(area,distance);
 const actions=document.createElement("div");actions.className="actions";
 if(isDuty){const duty=document.createElement("span");duty.className="status success";duty.textContent="أكدت مناوبة اليوم";head.append(duty);}
 if(p.phone){const tel=document.createElement("a");tel.className="btn green";tel.href="tel:"+p.phone;tel.textContent="اتصال";actions.append(tel);}
 if(Number.isFinite(p.lat)&&Number.isFinite(p.lng)){const loc=document.createElement("a");loc.className="btn secondary";loc.href=`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=17/${p.lat}/${p.lng}`;loc.target="_blank";loc.rel="noopener";loc.textContent="عرض الموقع";actions.append(loc);const dir=document.createElement("a");dir.className="btn secondary";dir.href=`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;dir.target="_blank";dir.rel="noopener";dir.textContent="اتجاهات";actions.append(dir);}
 el.append(head,meta,actions);return el;
}
function render(){
 const q=$("search").value.trim().toLowerCase(),area=$("area").value;
 const onlyOpen=$("openNow")?.checked;const list=pharmacies.filter(p=>(!area||p.neighborhood===area)&&(!q||[p.name,p.address,p.neighborhood,p.street,p.square].join(" ").toLowerCase().includes(q))&&(!onlyOpen||operating(p)[1]==="success"));
 list.sort((a,b)=>{if(!userPos)return 0;const da=Number.isFinite(a.lat)&&Number.isFinite(a.lng)?haversineKm(userPos,{lat:a.lat,lng:a.lng}):Infinity;const dbb=Number.isFinite(b.lat)&&Number.isFinite(b.lng)?haversineKm(userPos,{lat:b.lat,lng:b.lng}):Infinity;return da-dbb;});
 $("pharmacyResults").replaceChildren(...(list.length?list.map(p=>pharmacyCard(p)):[Object.assign(document.createElement("p"),{className:"muted",textContent:"لا توجد صيدليات مسجلة حالياً."})]));
 const dArea=$("dutyArea").value,dlist=confirmed.filter(p=>!dArea||p.neighborhood===dArea);
 $("dutyResults").replaceChildren(...(dlist.length?dlist.map(p=>pharmacyCard(p,true)):[Object.assign(document.createElement("p"),{className:"muted",textContent:"لا توجد صيدليات أكدت المناوبة لهذا اليوم حتى الآن."})]));
 markers.forEach(m=>m.remove());markers=[];
 if(map)pharmacies.forEach(p=>{if(Number.isFinite(p.lat)&&Number.isFinite(p.lng)){const m=L.marker([p.lat,p.lng]).addTo(map).bindPopup(`<b>${esc(p.name||"صيدلية")}</b><br>${esc(p.neighborhood||"")}`);markers.push(m);}});
}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function loadDuty(){
 if(!firebaseConfigured)return;
 try{
  const d=$("dutyDate").value;
  const snap=await getDocs(query(collection(db,"dutySchedules"),where("date","==",d),where("status","==","confirmed")));
  const ids=snap.docs.map(x=>x.data().pharmacyId);confirmed=pharmacies.filter(p=>ids.includes(p.id));render();
 }catch(e){msg("تعذر تحميل المناوبات. تحقق من قواعد Firestore.",true);console.error(e);}
}
$("search").oninput=render;if($("openNow"))$("openNow").onchange=render;$("area").onchange=render;$("dutyArea").onchange=render;$("dutyDate").onchange=loadDuty;
function locate(silent=false){
 if(!navigator.geolocation){if(!silent)$("locationInfo").textContent="المتصفح لا يدعم تحديد الموقع.";return;}
 $("locationInfo").textContent="جارٍ تحديد موقعك…";
 navigator.geolocation.getCurrentPosition(pos=>{userPos={lat:pos.coords.latitude,lng:pos.coords.longitude};$("locationInfo").textContent="تم ترتيب الصيدليات حسب قربها منك.";render();if(map){map.setView([userPos.lat,userPos.lng],15);if(userMarker)userMarker.setLatLng([userPos.lat,userPos.lng]);else userMarker=L.circleMarker([userPos.lat,userPos.lng],{radius:9,color:"#fff",weight:3,fillColor:"#087e75",fillOpacity:1}).addTo(map).bindPopup("موقعك الحالي");}},()=>{$("locationInfo").textContent="لم يُسمح بتحديد الموقع؛ يمكنك تصفح الصيدليات حسب الحي.";},{enableHighAccuracy:true,timeout:12000,maximumAge:60000});
}
$("locate").onclick=()=>locate(false);
if(!firebaseConfigured){msg("الدليل يعمل كواجهة زائر، لكن يلزم ربط Firebase لعرض بيانات الصيدليات الحقيقية.",true);$("pharmacyResults").textContent="بانتظار ربط قاعدة البيانات.";$("dutyResults").textContent="بانتظار ربط قاعدة البيانات.";}
else{
 onSnapshot(query(collection(db,"pharmacies"),where("active","==",true)),snap=>{pharmacies=snap.docs.map(d=>({id:d.id,...d.data()}));render();loadDuty();},e=>{msg("تعذر قراءة الصيدليات. تحقق من قواعد Firestore.",true);console.error(e);});
 locate(true);
}
