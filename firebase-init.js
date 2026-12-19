// Firebase: الإعداد والتصدير فقط. كل المنطق المشترك موجود في shared.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, signOut, deleteUser
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc,
  deleteDoc, query, where, onSnapshot, serverTimestamp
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

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, deleteUser,
  collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc,
  query, where, onSnapshot, serverTimestamp
};
