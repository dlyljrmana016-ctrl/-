import {auth,db,firebaseConfigured,onAuthStateChanged,signInWithEmailAndPassword,signOut,doc,getDoc,setDoc,updateDoc,collection,query,where,getDocs,serverTimestamp,nextDutyDates,formatDate,WEEKDAYS,resetPassword} from "./firebase-init.js";
const $=id=>document.getElementById(id);let currentUser=null, pharmacy=null, profile=null;
function say(t,err=false){$("message").textContent=t;$("message").className="notice"+(err?" error":"");}
function show(el,on){$(el).classList.toggle("hidden",!on);}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();if(!firebaseConfigured)return say("يجب إعداد Firebase أولاً.",true);try{await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);}catch(err){say("تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور أو تفعيل Email/Password في Firebase.",true);console.error(err);}});
$("logout").addEventListener("click",()=>signOut(auth));
onAuthStateChanged(auth,async user=>{
 currentUser=user;if(!user){show("login",true);show("dashboard",false);return;}
 try{
  const ps=await getDoc(doc(db,"pharmacists",user.uid));
  if(!ps.exists()){const ap=await getDoc(doc(db,"pharmacyApplications",user.uid));const st=ap.exists()?ap.data().status:null;throw new Error(st==="pending"?"طلب تسجيلك قيد المراجعة من الإدارة. سيتم تفعيل حسابك بعد الموافقة.":st==="rejected"?"تم رفض طلب التسجيل. تواصل مع الإدارة لمعرفة السبب.":"لا يوجد ربط لهذا الحساب بصيدلية. راجع المدير.");}
  profile=ps.data();const ph=await getDoc(doc(db,"pharmacies",profile.pharmacyId));
  if(!ph.exists())throw new Error("الصيدلية المرتبطة بالحساب غير موجودة.");
  pharmacy={id:ph.id,...ph.data()};show("login",false);show("dashboard",true);
  $("pharmacyName").textContent=pharmacy.name;$("pharmacyDay").textContent="يوم المناوبة المعتاد: "+(WEEKDAYS[Number(pharmacy.dutyWeekday)]||"غير محدد");
  showOverride();await renderDates();
 }catch(e){say(e.message||"تعذر تحميل بيانات الصيدلية.",true);await signOut(auth);}
});
async function renderDates(){
 const dates=nextDutyDates(pharmacy.dutyWeekday,8);const ids=dates.map(d=>`${pharmacy.id}_${d}`);
 const snap=await getDocs(query(collection(db,"dutySchedules"),where("pharmacyId","==",pharmacy.id),where("date","in",dates)));
 const byDate=new Map(snap.docs.map(d=>[d.data().date,d.data()]));
 $("dates").replaceChildren();
 for(const date of dates){
  const data=byDate.get(date),state=data?.status||"pending",row=document.createElement("div");row.className="day-row";
  const info=document.createElement("div");const title=document.createElement("strong");title.textContent=formatDate(date);const badge=document.createElement("div");badge.className="status "+(state==="confirmed"?"success":state==="declined"?"danger":"warning");badge.textContent=state==="confirmed"?"أكدت المناوبة":state==="declined"?"لن يناوب":"بانتظار التأكيد";info.append(title,badge);
  const actions=document.createElement("div");actions.className="day-actions";
  const yes=document.createElement("button");yes.className="btn green";yes.textContent="رح أكون مناوب";yes.disabled=state==="confirmed";
  const no=document.createElement("button");no.className="btn red";no.textContent="لن أكون مناوب";no.disabled=state==="declined";
  yes.onclick=()=>saveDuty(date,"confirmed");no.onclick=()=>saveDuty(date,"declined");actions.append(yes,no);row.append(info,actions);$("dates").append(row);
 }
}
async function saveDuty(date,status){
 try{const id=`${pharmacy.id}_${date}`;await setDoc(doc(db,"dutySchedules",id),{pharmacyId:pharmacy.id,date,status,updatedAt:serverTimestamp(),updatedBy:currentUser.uid},{merge:true});say(status==="confirmed"?"تم تسجيل تأكيد المناوبة.":"تم تسجيل الاعتذار عن المناوبة.");await renderDates();}
 catch(e){say("لم يتم حفظ القرار. تحقق من قواعد Firestore.",true);console.error(e);}
}
async function setOverride(value){try{await updateDoc(doc(db,"pharmacies",pharmacy.id),{override:value,updatedAt:serverTimestamp()});pharmacy.override=value;showOverride();say("تم تحديث حالة الصيدلية.");}catch(e){say("لا تملك صلاحية تعديل حالة الصيدلية أو حدث خطأ.",true);console.error(e);}}
function showOverride(){const t={auto:"الدوام التلقائي حسب الساعات",open:"مفتوحة يدوياً",closed:"مغلقة يدوياً"}[pharmacy?.override||"auto"];$("overrideState").textContent="الحالة الحالية: "+t+(pharmacy?.override&&pharmacy.override!=="auto"?" — تذكير: ارجع للدوام التلقائي عند انتهاء الحاجة.":"");}
$("setOpen").onclick=()=>setOverride("open");$("setClosed").onclick=()=>setOverride("closed");$("setAuto").onclick=()=>setOverride("auto");
if(!firebaseConfigured)say("إعدادات Firebase غير مكتملة. أكمل الخطوات في README.",true);

$("forgot").addEventListener("click",async()=>{const r=await resetPassword($("email").value.trim());say(r.text,!r.ok);});
