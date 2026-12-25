import { db, auth } from "../../firebase/firebase-config.js";
import {
  getRecycleBinItems,
  restoreItem,
  permanentDeleteItem
} from "../../firebase/firestore.js";
import {
  collection,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getSessionState, applyRoleVisibility } from "../../assets/js/auth-guard.js";
import { openConfirmModal, showToast, formatTime12h } from "../../assets/js/ui-helpers.js";
import { t } from "../../assets/js/i18n.js";

const COL_TO_ROUTE = {
  specimens: "specimens",
  tubes: "tubes",
  manual_tools: "manual-tools",
  equipment: "equipment",
  tests: "tests",
  safety: "safety"
};

let deletedItems = [];
let currentFilter = "all";
let searchTerm = "";

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function logAdminAction(action, section, itemId, itemName) {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await addDoc(collection(db, "activity_logs"), {
      action,
      section,
      itemId,
      itemName: itemName || "",
      actorUid: user.uid,
      actorEmail: user.email || "",
      createdAt: serverTimestamp()
    });
  } catch {
    // Ignore log failure if rules block it
  }
}

function renderRecycleList() {
  const list = document.getElementById("recycle-list");
  if (!list) return;

  const session = getSessionState();
  if (!session.isAdmin) {
    list.innerHTML = `<div class="glass-card p-6 text-sm text-amber-300 col-span-full text-center">سلة المحذوفات متاحة لمدير النظام فقط.</div>`;
    return;
  }

  const filtered = deletedItems
    .filter((item) => (currentFilter === "all" ? true : item.section === currentFilter))
    .filter((item) => {
      if (!searchTerm) return true;
      const hay = `${item.nameAr || ""} ${item.nameEn || ""} ${item.section || ""}`.toLowerCase();
      return hay.includes(searchTerm);
    })
    .sort((a, b) => (b.deletedAt?.toMillis?.() || 0) - (a.deletedAt?.toMillis?.() || 0));

  if (!filtered.length) {
    list.innerHTML = `<div class="glass-card p-6 text-sm opacity-75 col-span-full text-center">سلة المحذوفات فارغة.</div>`;
    return;
  }

  list.innerHTML = filtered
    .map((item) => {
      const route = COL_TO_ROUTE[item.section] || "dashboard";
      const deletedTime = formatTime12h(item.deletedAt || item.updatedAt);

      return `
        <article class="glass-card p-5 flex flex-col justify-between gap-4 border-rose-400/25">
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-400/30">
                ${t(`sections.${route}`)}
              </span>
              <span class="text-[11px] opacity-60">${deletedTime}</span>
            </div>
            <h3 class="text-base font-bold">${escapeHtml(item.nameAr || item.nameEn || "عنصر")}</h3>
            <p class="sci-term text-xs opacity-75">${escapeHtml(item.nameEn || "")}</p>
          </div>

          <div class="flex items-center justify-end gap-2 pt-2 border-t border-current/10" data-admin-only>
            <button type="button" data-restore="${item.section}" data-id="${item.id}" class="px-3 py-1.5 rounded-lg bg-emerald-600/80 hover:bg-emerald-500 text-white text-xs font-semibold">
              استعادة
            </button>
            <button type="button" data-purge="${item.section}" data-id="${item.id}" class="px-3 py-1.5 rounded-lg border border-rose-400/50 text-rose-300 text-xs">
              حذف نهائي
            </button>
          </div>
        </article>
      `;
    })
    .join("");

  applyRoleVisibility(list);

  list.querySelectorAll("[data-restore]").forEach((btn) => {
    btn.addEventListener("click", () =>
      handleRestore(btn.getAttribute("data-restore"), btn.getAttribute("data-id"))
    );
  });

  list.querySelectorAll("[data-purge]").forEach((btn) => {
    btn.addEventListener("click", () =>
      handlePermanentDelete(btn.getAttribute("data-purge"), btn.getAttribute("data-id"))
    );
  });
}

async function loadDeletedItems() {
  const list = document.getElementById("recycle-list");
  if (list) {
    list.innerHTML = `<div class="glass-card p-5 text-xs opacity-70 col-span-full">جاري تحميل سلة المحذوفات...</div>`;
  }

  try {
    deletedItems = await getRecycleBinItems();
    renderRecycleList();
  } catch (err) {
    if (list) {
      list.innerHTML = `<div class="glass-card p-5 text-xs text-rose-300 col-span-full">تعذر تحميل سلة المحذوفات: ${escapeHtml(err.message)}</div>`;
    }
  }
}

async function handleRestore(section, id) {
  const item = deletedItems.find((x) => x.id === id && x.section === section);
  const confirmed = await openConfirmModal({
    title: "استعادة العنصر",
    message: "سيتم إرجاع هذا العنصر إلى قسمه الأصلي في الموسوعة.",
    confirmText: "استعادة"
  });
  if (!confirmed) return;

  try {
    await restoreItem(section, id);
    await logAdminAction("restore", section, id, item?.nameAr || item?.nameEn);
    showToast("تمت استعادة العنصر بنجاح", "success");
    await loadDeletedItems();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handlePermanentDelete(section, id) {
  const item = deletedItems.find((x) => x.id === id && x.section === section);
  const confirmed = await openConfirmModal({
    title: "حذف نهائي",
    message: "تحذير: سيتم حذف العنصر نهائياً من قاعدة البيانات ولا يمكن التراجع.",
    confirmText: "حذف نهائي",
    danger: true
  });
  if (!confirmed) return;

  try {
    await permanentDeleteItem(section, id);
    await logAdminAction("permanent_delete", section, id, item?.nameAr || item?.nameEn);
    showToast("تم الحذف النهائي", "success");
    await loadDeletedItems();
  } catch (err) {
    showToast(err.message, "error");
  }
}

export async function initSection() {
  const root = document.getElementById("section-outlet");
  if (root) applyRoleVisibility(root);

  document.getElementById("recycle-filter")?.addEventListener("change", (e) => {
    currentFilter = e.target.value;
    renderRecycleList();
  });

  document.getElementById("recycle-search")?.addEventListener("input", (e) => {
    searchTerm = e.target.value.trim().toLowerCase();
    renderRecycleList();
  });

  document.getElementById("recycle-refresh-btn")?.addEventListener("click", () => loadDeletedItems());

  await loadDeletedItems();
}
