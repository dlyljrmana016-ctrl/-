// Firebase setup: Daleel Germana Web
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc,
  deleteDoc, query, where, orderBy, onSnapshot, serverTimestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCE9g3ftMgO0P8WNWwibTCs5p5z0hUeoRE",
  authDomain: "dlyljrmana016.firebaseapp.com",
  projectId: "dlyljrmana016",
  storageBucket: "dlyljrmana016.firebasestorage.app",
  messagingSenderId: "233879352852",
  appId: "1:233879352852:web:9f64569f9d3448db969901",
  measurementId: "G-034DSRD5YE"
};

export const firebaseConfigured = !Object.values(firebaseConfig).some(v => String(v).startsWith("YOUR_"));
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut,
  collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc,
  query, where, orderBy, onSnapshot, serverTimestamp, writeBatch
};

export const CENTER = { lat: 33.486, lng: 36.348, zoom: 14 };
export const NEIGHBORHOODS = [
  "البلدة القديمة (الضيعة)", "حي الروضة", "حي القريات", "حي الوحدة", "حي التربة",
  "حي النهضة", "حي الجناين (البساتين، جناين الورد، جناين البيدر)",
  "منطقة كشكول", "منطقة النسيم", "منطقة دف الصخر", "منطقة الدخانية",
  "منطقة الحمصي", "منطقة المعمل (معمل الكبريت / معمل الزجاج)",
  "منطقة المزارع (مزارع المليحة، مزارع كفر بطنا)", "أحياء أخرى"
];
export const SQUARES = ["ساحة السيوف", "ساحة الكرامة", "ساحة الخضر", "ساحة البيدر", "ساحة النجمة"];
export const STREETS = [
  "شارع الفارس", "شارع الروضة", "شارع البلدية", "شارع القريات", "شارع الحمصي",
  "شارع الجناين", "شارع الوحدة", "شارع النهضة", "شارع الخضر", "شارع التربة",
  "شارع كشكول الرئيسي", "شارع النسيم", "شارع الكورنيش (كورنيش جرمانا)",
  "شارع الفرن الآلي", "شارع البيدر", "شارع جمعية الوفاء / الجمعيات"
];

export function fillOptions(select, items, placeholder) {
  select.replaceChildren();
  if (placeholder !== undefined) {
    const o = document.createElement("option"); o.value = ""; o.textContent = placeholder; select.append(o);
  }
  for (const n of items) { const o = document.createElement("option"); o.value = n; o.textContent = n; select.append(o); }
}

// Keeps old saved values (e.g. an old neighborhood name) selectable when editing.
export function ensureOption(select, value) {
  if (value && ![...select.options].some(o => o.value === value)) {
    const o = document.createElement("option"); o.value = value; o.textContent = value; select.append(o);
  }
}

export function damascusDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Damascus", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const get = type => parts.find(p => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function weekdayFromDateKey(key) {
  // Noon UTC avoids date rollover when converting the calendar date.
  return new Date(`${key}T12:00:00Z`).getUTCDay();
}

export function nextDutyDates(weekday, count = 8, from = new Date()) {
  const start = damascusDateKey(from);
  const cursor = new Date(`${start}T12:00:00Z`);
  const dates = [];
  for (let i = 0; i < 22 && dates.length < count; i++) {
    const d = new Date(cursor);
    d.setUTCDate(cursor.getUTCDate() + i);
    if (d.getUTCDay() === Number(weekday)) dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

export function formatDate(key) {
  return new Intl.DateTimeFormat("ar-SY", {
    timeZone: "UTC", weekday: "long", day: "numeric", month: "long"
  }).format(new Date(`${key}T12:00:00Z`));
}

export function haversineKm(a, b) {
  const rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export async function resetPassword(email) {
  // Sends Firebase's built-in reset email; returns an Arabic message for the UI.
  if (!email) return { ok: false, text: "اكتب بريدك الإلكتروني أولاً ثم اضغط «نسيت كلمة المرور»." };
  try {
    await sendPasswordResetEmail(auth, email);
    return { ok: true, text: "إذا كان البريد مسجلاً، أرسلنا رابط إعادة تعيين كلمة المرور." };
  } catch (e) {
    return { ok: false, text: "تعذر إرسال رابط إعادة التعيين. تحقق من البريد وحاول لاحقاً." };
  }
}
