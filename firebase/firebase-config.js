import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";
import { getFunctions } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";

const firebaseConfig = {
  apiKey: "AIzaSyBy5I1S5oaoD7B7S0Bv29i5JQeOmx1DqGg",
  authDomain: "medical-lab-56625.firebaseapp.com",
  projectId: "medical-lab-56625",
  storageBucket: "medical-lab-56625.firebasestorage.app",
  messagingSenderId: "199316784944",
  appId: "1:199316784944:web:84d2ec5e1c26636964aaf5"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const functions = getFunctions(app);
