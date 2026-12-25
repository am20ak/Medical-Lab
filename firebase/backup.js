import { db } from "./firebase-config.js";
import {
  collection,
  getDocs,
  doc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { CONTENT_COLLECTIONS } from "./firestore.js";

export async function exportEncyclopediaBackup() {
  const backup = {
    exportedAt: new Date().toISOString(),
    collections: {}
  };

  for (const colName of CONTENT_COLLECTIONS) {
    const snap = await getDocs(collection(db, colName));
    backup.collections[colName] = snap.docs.map((d) => ({
      id: d.id,
      ...d.data()
    }));
  }

  return backup;
}

export function downloadBackupJson(backupObj, filename = "medical-lab-backup.json") {
  const blob = new Blob([JSON.stringify(backupObj, null, 2)], {
    type: "application/json"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function restoreEncyclopediaBackup(backupObj) {
  if (!backupObj || !backupObj.collections) {
    throw new Error("Invalid backup file format");
  }

  for (const colName of CONTENT_COLLECTIONS) {
    const items = backupObj.collections[colName] || [];
    for (const item of items) {
      const { id, ...data } = item;
      if (!id) continue;
      await setDoc(
        doc(db, colName, id),
        { ...data, restoredAt: serverTimestamp() },
        { merge: true }
      );
    }
  }
}
