import { storage } from "./firebase-config.js";
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";

export async function uploadSectionImage(section, itemId, file) {
  if (!file) throw new Error("No file selected");
  const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const path = `encyclopedia/${section}/${itemId}/${safeName}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file);
  const url = await getDownloadURL(storageRef);
  return { url, path };
}

export async function deleteSectionImage(path) {
  if (!path) return;
  await deleteObject(ref(storage, path));
}
