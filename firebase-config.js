// ============================================================
//  إعدادات Firebase
//  1) أنشئ مشروعاً على https://console.firebase.google.com
//  2) أضف تطبيق ويب (Web app) وانسخ القيم هنا
//  3) فعّل Authentication (Email/Password) و Firestore Database
//  طالما القيم تبدأ بـ YOUR_ يعمل الموقع بوضع تجريبي ببيانات وهمية.
// ============================================================
export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID",
};

export const DEMO_MODE = firebaseConfig.apiKey.startsWith("YOUR_");
