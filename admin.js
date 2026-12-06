import {auth,db,firebaseConfigured,NEIGHBORHOODS,CENTER,onAuthStateChanged,signInWithEmailAndPassword,signOut,collection,doc,getDoc,getDocs,addDoc,setDoc,updateDoc,deleteDoc,query,where,serverTimestamp,writeBatch,damascusDateKey,formatDate,WEEKDAYS,resetPassword,SQUARES,STREETS,fillOptions,ensureOption} from "./firebase-init.js";
const $=id=>document.getElementById(id);let admin=false,pharmacies=[],map,marker;
function say(t,err=false){$("message").textContent=t;$("message").className="notice"+(err?" error":"");}
function show(id,on){$(id).classList.toggle("hidden",!on);}
fillOptions($("neighborhood"),NEIGHBORHOODS,"اختر الحي");fillOptions($("square"),SQUARES,"— بدون —");fillOptions($("street"),STREETS,"— بدون —");
$("scheduleDate").value=damascusDateKey();
if(window.L){map=L.map("adminMap").setView([CENTER.lat,CENTER.lng],CENTER.zoom);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);map.on("click",e=>setPoint(e.latlng.lat,e.latlng.lng));}
function setPoint(lat,lng){$("lat").value=Number(lat).toFixed(6);$("lng").value=Number(lng).toFixed(6);if(map){if(marker)marker.setLatLng([lat,lng]);else{marker=L.marker([lat,lng],{draggable:true}).addTo(map);marker.on("dragend",()=>{const p=marker.getLatLng();$("lat").value=p.lat.toFixed(6);$("lng").value=p.lng.toFixed(6);});}}}
$("loginForm").onsubmit=async e=>{e.preventDefault();if(!firebaseConfigured)return say("أكمل إعداد Firebase أولاً.",true);try{await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);}catch(err){say("تعذر تسجيل الدخول.",true);console.error(err);}};
$("logout").onclick=()=>signOut(auth);
onAuthStateChanged(auth,async user=>{if(!user){show("login",true);show("dashboard",false);return;}try{const a=await getDoc(doc(db,"admins",user.uid));if(!a.exists()||a.data().active!==true)throw new Error("هذا الحساب غير مربوط كمدير بعد. انسخ هذا المعرّف (UID) وأنشئ به وثيقة في admins: "+user.uid);admin=true;show("login",false);show("dashboard",true);await loadAll();await loadApplications();}catch(e){say(e.message,true);await signOut(auth);}});
async function loadAll(){const s=await getDocs(collection(db,"pharmacies"));pharmacies=s.docs.map(d=>({id:d.id,...d.data()}));renderRows();await loadSchedules();renderStats();}
async function loadApplications(){
 const s=await getDocs(query(collection(db,"pharmacyApplications"),where("status","==","pending")));$("statPending").textContent=s.size;
 const host=$("applicationRows");host.replaceChildren();
 if(!s.size){host.textContent="لا توجد طلبات بانتظار الموافقة.";return;}
 for(const d of s.docs){
  const a=d.data(),card=document.createElement("article");card.className="pharmacy";
  const title=document.createElement("h3");title.textContent=a.name||"طلب صيدلية";
  const details=document.createElement("div");details.className="meta";details.textContent=[a.neighborhood,a.street,a.square?"قرب "+a.square:"",a.address,a.phone,a.email,`المناوبة: ${WEEKDAYS[a.dutyWeekday]||"غير محدد"}`,`الدوام: ${a.hours?.open||"—"} - ${a.hours?.close||"—"}`,`الموقع: ${a.lat}, ${a.lng}`].join(" · ");
  const actions=document.createElement("div");actions.className="actions";
  const approve=document.createElement("button");approve.className="btn green";approve.textContent="موافقة وتفعيل";
  approve.onclick=async()=>{approve.disabled=true;try{
   const pharmacyRef=doc(collection(db,"pharmacies"));const pharmacyId=pharmacyRef.id;
   const batch=writeBatch(db);
   batch.set(pharmacyRef,{name:a.name,phone:a.phone,neighborhood:a.neighborhood,square:a.square||"",street:a.street||"",address:a.address,dutyWeekday:a.dutyWeekday,hours:a.hours,lat:a.lat,lng:a.lng,override:"auto",active:true,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
   batch.set(doc(db,"pharmacists",a.uid),{pharmacyId,email:a.email,active:true,createdAt:serverTimestamp()});
   batch.update(doc(db,"pharmacyApplications",d.id),{status:"approved",approvedAt:serverTimestamp(),approvedBy:auth.currentUser.uid,pharmacyId});
   await batch.commit();
   say("تمت الموافقة وتفعيل حساب الصيدلية.");await loadAll();await loadApplications();
  }catch(e){approve.disabled=false;say("تعذرت الموافقة. تحقق من قواعد Firestore.",true);console.error(e);}};
  const reject=document.createElement("button");reject.className="btn red";reject.textContent="رفض الطلب";
  reject.onclick=async()=>{if(!confirm("تأكيد رفض طلب التسجيل؟"))return;try{await updateDoc(doc(db,"pharmacyApplications",d.id),{status:"rejected",rejectedAt:serverTimestamp(),rejectedBy:auth.currentUser.uid});await loadApplications();}catch(e){say("تعذر رفض الطلب.",true);}};
  const loc=document.createElement("a");loc.className="btn secondary";loc.target="_blank";loc.rel="noopener";loc.href=`https://www.openstreetmap.org/?mlat=${a.lat}&mlon=${a.lng}#map=17/${a.lat}/${a.lng}`;loc.textContent="مراجعة الموقع";
  actions.append(approve,reject,loc);card.append(title,details,actions);host.append(card);
 }
}
function renderRows(){$("pharmacyRows").replaceChildren();for(const p of pharmacies){const tr=document.createElement("tr");const vals=[p.name,p.neighborhood,WEEKDAYS[p.dutyWeekday]||"—",p.active?"فعالة":"متوقفة"];for(const v of vals){const td=document.createElement("td");td.textContent=v;tr.append(td);}const td=document.createElement("td");const edit=document.createElement("button");edit.className="btn secondary";edit.textContent="تعديل";edit.onclick=()=>fillForm(p);const toggle=document.createElement("button");toggle.className="btn "+(p.active?"red":"green");toggle.textContent=p.active?"إيقاف":"تفعيل";toggle.onclick=()=>toggleActive(p);const del=document.createElement("button");del.className="btn red";del.textContent="حذف";del.onclick=()=>removePharmacy(p);td.append(edit,toggle,del);tr.append(td);$("pharmacyRows").append(tr);}}
function fillForm(p){$("editId").value=p.id;$("name").value=p.name||"";$("phone").value=p.phone||"";ensureOption($("neighborhood"),p.neighborhood);ensureOption($("square"),p.square);ensureOption($("street"),p.street);$("neighborhood").value=p.neighborhood||"";$("square").value=p.square||"";$("street").value=p.street||"";$("address").value=p.address||"";$("dutyWeekday").value=String(p.dutyWeekday??"");$("openTime").value=p.hours?.open||"";$("closeTime").value=p.hours?.close||"";$("lat").value=p.lat??"";$("lng").value=p.lng??"";if(p.lat&&p.lng){setPoint(p.lat,p.lng);if(map)map.setView([p.lat,p.lng],16);}}
$("reset").onclick=()=>{$("pharmacyForm").reset();$("editId").value="";if(marker&&map){map.removeLayer(marker);marker=null;}};
$("pharmacyForm").onsubmit=async e=>{e.preventDefault();const id=$("editId").value;const data={name:$("name").value.trim(),phone:$("phone").value.trim(),neighborhood:$("neighborhood").value,square:$("square").value,street:$("street").value,address:$("address").value.trim(),dutyWeekday:Number($("dutyWeekday").value),lat:Number($("lat").value),lng:Number($("lng").value),hours:{open:$("openTime").value,close:$("closeTime").value},override:"auto",active:true,updatedAt:serverTimestamp()};if(!data.name||!data.neighborhood||!Number.isFinite(data.lat)||!Number.isFinite(data.lng)||!Number.isInteger(data.dutyWeekday))return say("يرجى إكمال الحقول المطلوبة.",true);try{if(id){delete data.active;delete data.override;await updateDoc(doc(db,"pharmacies",id),data);}else{data.createdAt=serverTimestamp();await addDoc(collection(db,"pharmacies"),data);}say("تم حفظ بيانات الصيدلية.");$("reset").click();await loadAll();}catch(err){say("فشل الحفظ. تحقق من صلاحيات المدير وقواعد Firestore.",true);console.error(err);}};
async function toggleActive(p){try{await updateDoc(doc(db,"pharmacies",p.id),{active:!p.active,updatedAt:serverTimestamp()});await loadAll();await loadApplications();}catch(e){say("تعذر تعديل الحالة.",true);}}
async function removePharmacy(p){if(!confirm(`هل تريد حذف ${p.name}؟`))return;try{await deleteDoc(doc(db,"pharmacies",p.id));await loadAll();await loadApplications();}catch(e){say("تعذر الحذف.",true);}}
$("scheduleDate").onchange=loadSchedules;
async function loadSchedules(){if(!admin)return;try{const date=$("scheduleDate").value;const s=await getDocs(query(collection(db,"dutySchedules"),where("date","==",date)));const rows=s.docs.map(d=>d.data());$("scheduleRows").replaceChildren();for(const p of pharmacies){const r=rows.find(x=>x.pharmacyId===p.id);const tr=document.createElement("tr");[p.name,p.neighborhood,r?.status==="confirmed"?"أكد المناوبة":r?.status==="declined"?"لن يناوب":"بانتظار التأكيد",r?.updatedAt?.toDate?r.updatedAt.toDate().toLocaleString("ar-SY"):"—"].forEach(v=>{const td=document.createElement("td");td.textContent=v;tr.append(td);});$("scheduleRows").append(tr);}}catch(e){say("تعذر تحميل جدول المناوبات.",true);console.error(e);}}
if(!firebaseConfigured)say("إعداد Firebase غير مكتمل. راجع README.",true);

function renderStats(){$("statPharmacies").textContent=pharmacies.length;$("statActive").textContent=pharmacies.filter(p=>p.active).length;}
$("forgot").onclick=async()=>{const r=await resetPassword($("email").value.trim());say(r.text,!r.ok);};
