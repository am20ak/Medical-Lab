import { db, auth } from "../../firebase/firebase-config.js";
import {
  collection,
  query,
  where,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { openConfirmModal, showToast, formatTime12h } from "../../assets/js/ui-helpers.js";

const COLLECTION_NAME = "notes";
let unsubscribe = null;
let allNotes = [];
let currentFilter = "all";
let searchTerm = "";

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderNotes() {
  const grid = document.getElementById("notes-grid");
  if (!grid) return;

  const filtered = allNotes
    .filter((n) => (currentFilter === "all" ? true : n.section === currentFilter))
    .filter((n) => {
      if (!searchTerm) return true;
      const hay = `${n.title || ""} ${n.content || ""} ${n.section || ""}`.toLowerCase();
      return hay.includes(searchTerm);
    })
    .sort((a, b) => {
      if (Boolean(b.isPinned) !== Boolean(a.isPinned)) {
        return Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
      }
      const tA = a.updatedAt?.toMillis?.() || 0;
      const tB = b.updatedAt?.toMillis?.() || 0;
      return tB - tA;
    });

  if (!filtered.length) {
    grid.innerHTML = `<div class="glass-card p-6 text-sm opacity-75 col-span-full text-center">لا توجد ملاحظات مطابقة.</div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((note) => {
      const time = formatTime12h(note.updatedAt || note.createdAt);
      return `
        <article class="glass-card p-5 flex flex-col justify-between gap-4 ${
          note.isPinned ? "border-sky-400/50" : ""
        }">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/30 sci-term">
                ${escapeHtml(note.section || "general")}
              </span>
              <span class="text-[11px] opacity-60">${time}</span>
            </div>
            <h3 class="text-base font-bold flex items-center gap-1.5">
              ${note.isPinned ? "<span>📌</span>" : ""}
              <span>${escapeHtml(note.title || "")}</span>
            </h3>
            <p class="text-xs opacity-85 whitespace-pre-line leading-relaxed">${escapeHtml(note.content || "")}</p>
          </div>

          <div class="flex items-center justify-end gap-1.5 pt-2 border-t border-current/10">
            <button type="button" data-pin="${note.id}" class="px-2.5 py-1.5 rounded-lg border border-current/20 text-xs">
              ${note.isPinned ? "إلغاء التثبيت" : "تثبيت"}
            </button>
            <button type="button" data-edit="${note.id}" class="px-2.5 py-1.5 rounded-lg border border-current/20 text-xs">تعديل</button>
            <button type="button" data-delete="${note.id}" class="px-2.5 py-1.5 rounded-lg border border-rose-400/40 text-rose-300 text-xs">حذف</button>
          </div>
        </article>
      `;
    })
    .join("");

  grid.querySelectorAll("[data-pin]").forEach((btn) => {
    btn.addEventListener("click", () => togglePin(btn.getAttribute("data-pin")));
  });

  grid.querySelectorAll("[data-edit]").forEach((btn) => {
    btn.addEventListener("click", () => openFormModal(btn.getAttribute("data-edit")));
  });

  grid.querySelectorAll("[data-delete]").forEach((btn) => {
    btn.addEventListener("click", () => handleDelete(btn.getAttribute("data-delete")));
  });
}

function openFormModal(editId = null) {
  const modal = document.getElementById("note-form-modal");
  const titleEl = document.getElementById("note-form-title");
  const form = document.getElementById("note-form");
  form.reset();
  document.getElementById("note-id").value = "";

  if (editId) {
    const note = allNotes.find((n) => n.id === editId);
    if (!note) return;
    titleEl.textContent = "تعديل الملاحظة";
    document.getElementById("note-id").value = note.id;
    document.getElementById("note-title").value = note.title || "";
    document.getElementById("note-section").value = note.section || "general";
    document.getElementById("note-pinned").checked = Boolean(note.isPinned);
    document.getElementById("note-content").value = note.content || "";
  } else {
    titleEl.textContent = "ملاحظة جديدة";
  }

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

async function togglePin(id) {
  const note = allNotes.find((n) => n.id === id);
  if (!note) return;
  try {
    await updateDoc(doc(db, COLLECTION_NAME, id), {
      isPinned: !note.isPinned,
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handleDelete(id) {
  const confirmed = await openConfirmModal({
    title: "حذف الملاحظة",
    message: "هل تريد حذف هذه الملاحظة نهائياً؟",
    danger: true
  });
  if (!confirmed) return;

  try {
    await deleteDoc(doc(db, COLLECTION_NAME, id));
    showToast("تم حذف الملاحظة", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

export async function initSection() {
  const user = auth.currentUser;
  const grid = document.getElementById("notes-grid");
  if (!user) {
    if (grid) grid.innerHTML = `<div class="glass-card p-6 text-xs opacity-75 text-center">يرجى تسجيل الدخول لعرض ملاحظاتك.</div>`;
    return;
  }

  document.getElementById("notes-filter")?.addEventListener("change", (e) => {
    currentFilter = e.target.value;
    renderNotes();
  });

  document.getElementById("notes-search")?.addEventListener("input", (e) => {
    searchTerm = e.target.value.trim().toLowerCase();
    renderNotes();
  });

  document.getElementById("notes-add-btn")?.addEventListener("click", () => openFormModal());

  const formModal = document.getElementById("note-form-modal");
  const closeForm = () => {
    formModal.classList.add("hidden");
    formModal.classList.remove("flex");
  };
  document.getElementById("close-note-form")?.addEventListener("click", closeForm);
  document.getElementById("cancel-note-form")?.addEventListener("click", closeForm);

  document.getElementById("note-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("note-id").value;
    const payload = {
      title: document.getElementById("note-title").value.trim(),
      section: document.getElementById("note-section").value,
      isPinned: document.getElementById("note-pinned").checked,
      content: document.getElementById("note-content").value.trim(),
      updatedAt: serverTimestamp()
    };

    try {
      if (id) {
        await updateDoc(doc(db, COLLECTION_NAME, id), payload);
        showToast("تم تحديث الملاحظة", "success");
      } else {
        await addDoc(collection(db, COLLECTION_NAME), {
          ...payload,
          userId: user.uid,
          createdAt: serverTimestamp()
        });
        showToast("تم حفظ الملاحظة", "success");
      }
      closeForm();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  if (unsubscribe) unsubscribe();
  const q = query(collection(db, COLLECTION_NAME), where("userId", "==", user.uid));
  unsubscribe = onSnapshot(q, (snap) => {
    allNotes = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderNotes();
  });
}
