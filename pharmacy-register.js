import {auth,db,firebaseConfigured,NEIGHBORHOODS,CENTER,SQUARES,STREETS,fillOptions,createUserWithEmailAndPassword,signOut,collection,doc,setDoc,serverTimestamp} from "./firebase-init.js";
const $=id=>document.getElementById(id);
const say=(t,err=false)=>{$("message").textContent=t;$("message").className="notice"+(err?" error":"");};
fillOptions($("neighborhood"),NEIGHBORHOODS,"اختر الحي");fillOptions($("square"),SQUARES,"— بدون —");fillOptions($("street"),STREETS,"— بدون —");
let map,marker;
if(window.L){
 map=L.map("registerMap").setView([CENTER.lat,CENTER.lng],CENTER.zoom);
 L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);
 map.on("click",e=>setPoint(e.latlng.lat,e.latlng.lng));
}
function setPoint(lat,lng){
 $("lat").value=Number(lat).toFixed(6);$("lng").value=Number(lng).toFixed(6);
 if(marker)marker.setLatLng([lat,lng]);else{marker=L.marker([lat,lng],{draggable:true}).addTo(map);marker.on("dragend",()=>{const p=marker.getLatLng();$("lat").value=p.lat.toFixed(6);$("lng").value=p.lng.toFixed(6);});}
}
$("myLocation").onclick=()=>{
 if(!navigator.geolocation)return say("تحديد الموقع غير مدعوم في هذا المتصفح.",true);
 navigator.geolocation.getCurrentPosition(p=>{setPoint(p.coords.latitude,p.coords.longitude);map.setView([p.coords.latitude,p.coords.longitude],17);},()=>say("لم نتمكن من تحديد موقعك. اسمح بالوصول للموقع أو حدد الدبوس يدوياً.",true),{enableHighAccuracy:true,timeout:12000});
};
$("registerForm").onsubmit=async e=>{
 e.preventDefault();
 if(!firebaseConfigured)return say("إعداد Firebase غير مكتمل. أكمل الخطوات في دليل التشغيل.",true);
 if($("password").value!==$("password2").value)return say("كلمتا المرور غير متطابقتين.",true);
 const lat=Number($("lat").value),lng=Number($("lng").value);
 if(!Number.isFinite(lat)||!Number.isFinite(lng))return say("حدد موقع الصيدلية على الخريطة أولاً.",true);
 const btn=$("submitBtn");btn.disabled=true;btn.textContent="جارٍ إرسال الطلب…";
 let createdUser=null;
 try{
  const cred=await createUserWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);createdUser=cred.user;
  const payload={
   uid:createdUser.uid,name:$("name").value.trim(),phone:$("phone").value.trim(),
   neighborhood:$("neighborhood").value,square:$("square").value,street:$("street").value,address:$("address").value.trim(),
   dutyWeekday:Number($("dutyWeekday").value),hours:{open:$("openTime").value,close:$("closeTime").value},
   lat,lng,email:$("email").value.trim().toLowerCase(),status:"pending",
   submittedAt:serverTimestamp()
  };
  await setDoc(doc(db,"pharmacyApplications",createdUser.uid),payload);
  await signOut(auth);
  $("registerForm").reset();$("lat").value="";$("lng").value="";
  say("وصل طلب تسجيل الصيدلية بنجاح. الحساب الآن بانتظار مراجعة وموافقة الإدارة. لن تتمكن من الدخول قبل التفعيل.");
 }catch(err){
  console.error(err);
  const message=err.code==="auth/email-already-in-use"?"هذا البريد مستخدم مسبقاً. جرّب تسجيل الدخول أو استخدم بريداً آخر.":err.code==="auth/weak-password"?"كلمة المرور ضعيفة؛ استخدم 8 أحرف على الأقل.":createdUser?"تم إنشاء حساب الدخول لكن تعذر حفظ الطلب. تواصل مع الإدارة لإكمال ربط الطلب.":"تعذر إرسال الطلب. تحقق من الاتصال وإعدادات Firebase.";
  say(message,true);
 }finally{btn.disabled=false;btn.textContent="إرسال طلب التسجيل";}
};
