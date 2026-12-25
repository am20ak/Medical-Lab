import { db, auth } from "../../firebase/firebase-config.js";
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  arrayUnion,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { applyRoleVisibility } from "../../assets/js/auth-guard.js";
import { navigateTo } from "../../assets/js/router.js";
import { openConfirmModal, showToast, formatTime12h } from "../../assets/js/ui-helpers.js";
import { t } from "../../assets/js/i18n.js";

const COLLECTION_NAME = "notifications";
let unsubscribe = null;
let allNotifications = [];
let currentFilter = "all";

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderNotifications() {
  const list = document.getElementById("notif-list");
  if (!list) return;

  const uid = auth.currentUser?.uid;
  const filtered = allNotifications.filter((n) => {
    const isRead = uid ? Array.isArray(n.readBy) && n.readBy.includes(uid) : true;
    if (currentFilter === "unread") return !isRead;
    if (currentFilter === "urgent") return n.priority === "urgent";
    return true;
  });

  if (!filtered.length) {
    list.innerHTML = `<div class="glass-card p-6 text-sm opacity-75 text-center">لا توجد إشعارات مطابقة للفلتر الحالي.</div>`;
    return;
  }

  list.innerHTML = filtered
    .map((n) => {
      const isRead = uid ? Array.isArray(n.readBy) && n.readBy.includes(uid) : true;
      const isUrgent = n.priority === "urgent";
      const time = formatTime12h(n.createdAt);

      return `
        <article class="glass-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isUrgent ? "border-rose-400/50" : !isRead ? "border-sky-400/50" : ""
        }">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-[11px] px-2 py-0.5 rounded-full ${
                isUrgent
                  ? "bg-rose-500/20 text-rose-300 border border-rose-400/40"
                  : "bg-sky-500/20 text-sky-300 border border-sky-400/30"
              } sci-term">${escapeHtml(n.priority || "normal")}</span>
              ${!isRead ? `<span class="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">جديد</span>` : ""}
              <span class="text-[11px] opacity-60">${time}</span>
            </div>
            <h3 class="font-bold text-sm">${escapeHtml(n.title || "")}</h3>
            <p class="text-xs opacity-85 leading-relaxed">${escapeHtml(n.message || "")}</p>
          </div>

          <div class="flex flex-wrap items-center gap-1.5 shrink-0">
            ${
              n.section
                ? `<button type="button" data-route="${escapeHtml(n.section)}" class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs">فتح القسم</button>`
                : ""
            }
            ${
              !isRead
                ? `<button type="button" data-read="${n.id}" class="px-2.5 py-1.5 rounded-lg border border-emerald-400/40 text-emerald-300 text-xs">تعليم كمقروء</button>`
                : ""
            }
            <button type="button" data-delete="${n.id}" data-admin-only class="hidden px-2.5 py-1.5 rounded-lg border border-rose-400/40 text-rose-300 text-xs">حذف</button>
          </div>
        </article>
      `;
    })
    .join("");

  applyRoleVisibility(list);

  list.querySelectorAll("[data-route]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const route = btn.getAttribute("data-route");
      const titleEl = document.getElementById("current-section-title");
      if (titleEl) titleEl.textContent = t(`sections.${route}`);
      navigateTo(route);
    });
  });

  list.querySelectorAll("[data-read]").forEach((btn) => {
    btn.addEventListener("click", () => markAsRead(btn.getAttribute("data-read")));
  });

  list.querySelectorAll("[data-delete]").forEach((btn) => {
    btn.addEventListener("click", () => handleDelete(btn.getAttribute("data-delete")));
  });
}

async function markAsRead(id) {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try {
    await updateDoc(doc(db, COLLECTION_NAME, id), {
      readBy: arrayUnion(uid)
    });
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handleDelete(id) {
  const confirmed = await openConfirmModal({
    title: "حذف الإشعار",
    message: "هل تريد حذف هذا الإشعار نهائياً؟",
    danger: true
  });
  if (!confirmed) return;

  try {
    await deleteDoc(doc(db, COLLECTION_NAME, id));
    showToast("تم حذف الإشعار", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

export async function initSection() {
  const root = document.getElementById("section-outlet");
  if (root) applyRoleVisibility(root);

  document.getElementById("notif-filter")?.addEventListener("change", (e) => {
    currentFilter = e.target.value;
    renderNotifications();
  });

  const modal = document.getElementById("notif-form-modal");
  const closeModal = () => {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  };

  document.getElementById("notif-add-btn")?.addEventListener("click", () => {
    document.getElementById("notif-form").reset();
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  });

  document.getElementById("close-notif-form")?.addEventListener("click", closeModal);
  document.getElementById("cancel-notif-form")?.addEventListener("click", closeModal);

  document.getElementById("notif-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const user = auth.currentUser;
    const payload = {
      title: document.getElementById("notif-title").value.trim(),
      priority: document.getElementById("notif-priority").value,
      section: document.getElementById("notif-section").value,
      message: document.getElementById("notif-message").value.trim(),
      readBy: user ? [user.uid] : [],
      createdBy: user ? user.uid : null,
      createdAt: serverTimestamp()
    };

    try {
      await addDoc(collection(db, COLLECTION_NAME), payload);
      showToast("تم إرسال الإشعار", "success");
      closeModal();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  if (unsubscribe) unsubscribe();
  const q = query(collection(db, COLLECTION_NAME), orderBy("createdAt", "desc"));
  unsubscribe = onSnapshot(
    q,
    (snap) => {
      allNotifications = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderNotifications();
    },
    (err) => {
      const list = document.getElementById("notif-list");
      if (list) {
        list.innerHTML = `<div class="glass-card p-5 text-xs text-rose-300">تعذر تحميل الإشعارات: ${escapeHtml(err.message)}</div>`;
      }
    }
  );
}
