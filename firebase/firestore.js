import { db, auth } from "./firebase-config.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export const CONTENT_COLLECTIONS = [
  "specimens",
  "tubes",
  "manual_tools",
  "equipment",
  "tests",
  "safety"
];

export function subscribeCollection(colName, callback, { includeDeleted = false } = {}) {
  const q = query(collection(db, colName), orderBy("updatedAt", "desc"));
  return onSnapshot(q, (snapshot) => {
    const items = snapshot.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((item) => (includeDeleted ? true : item.isDeleted !== true));
    callback(items);
  });
}

export async function getItemById(colName, id) {
  const snap = await getDoc(doc(db, colName, id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function addContentItem(colName, data) {
  const user = auth.currentUser;
  const payload = {
    ...data,
    isDeleted: false,
    deletedAt: null,
    deletedBy: null,
    originalSection: colName,
    createdBy: user ? user.uid : null,
    updatedBy: user ? user.uid : null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  const ref = await addDoc(collection(db, colName), payload);
  return ref.id;
}

export async function updateContentItem(colName, id, data) {
  const user = auth.currentUser;
  await updateDoc(doc(db, colName, id), {
    ...data,
    updatedBy: user ? user.uid : null,
    updatedAt: serverTimestamp()
  });
}

export async function softDeleteItem(colName, id) {
  const user = auth.currentUser;
  await updateDoc(doc(db, colName, id), {
    isDeleted: true,
    originalSection: colName,
    deletedBy: user ? user.uid : null,
    deletedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

export async function restoreItem(colName, id) {
  const user = auth.currentUser;
  await updateDoc(doc(db, colName, id), {
    isDeleted: false,
    deletedAt: null,
    deletedBy: null,
    updatedBy: user ? user.uid : null,
    updatedAt: serverTimestamp()
  });
}

export async function permanentDeleteItem(colName, id) {
  await deleteDoc(doc(db, colName, id));
}

export async function getUserProfile(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function saveUserPreferences(uid, prefs) {
  await setDoc(
    doc(db, "users", uid),
    { preferences: prefs, updatedAt: serverTimestamp() },
    { merge: true }
  );
}

export async function getRelatedItems(colName, ids = []) {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const results = await Promise.all(ids.map((id) => getItemById(colName, id)));
  return results.filter((item) => item && item.isDeleted !== true);
}

export async function getRecycleBinItems() {
  const all = [];
  for (const colName of CONTENT_COLLECTIONS) {
    const q = query(collection(db, colName), where("isDeleted", "==", true));
    const snap = await getDocs(q);
    snap.docs.forEach((d) => {
      all.push({ id: d.id, section: colName, ...d.data() });
    });
  }
  return all;
}
