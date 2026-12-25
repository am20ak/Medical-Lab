import { db, auth } from "../../firebase/firebase-config.js";
import {
  collection,
  query,
  where,
  onSnapshot,
  deleteDoc,
  doc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { navigateTo } from "../../assets/js/router.js";
import { openConfirmModal, showToast, formatTime12h } from "../../assets/js/ui-helpers.js";
import { t } from "../../assets/js/i18n.js";

const COLLECTION_NAME = "favorites";
const COL_TO_ROUTE = {
  specimens: "specimens",
  tubes: "tubes",
  manual_tools: "manual-tools",
  equipment: "equipment",
  tests: "tests",
  safety: "safety"
};

let unsubscribe = null;
let allFavorites = [];
let currentFilter = "all";
let searchTerm = "";

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderFavorites() {
  const grid = document.getElementById("favorites-grid");
  if (!grid) return;

  const filtered = allFavorites
    .filter((fav) => (currentFilter === "all" ? true : fav.collection === currentFilter))
    .filter((fav) => {
      if (!searchTerm) return true;
      const hay = `${fav.nameAr || ""} ${fav.nameEn || ""} ${fav.collection || ""}`.toLowerCase();
      return hay.includes(searchTerm);
    })
    .sort((a, b) => {
      const tA = a.createdAt?.toMillis?.() || 0;
      const tB = b.createdAt?.toMillis?.() || 0;
      return tB - tA;
    });

  if (!filtered.length) {
    grid.innerHTML = `<div class="glass-card p-6 text-sm opacity-75 col-span-full text-center">لا توجد عناصر محفوظة في المفضلة.</div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((fav) => {
      const route = COL_TO_ROUTE[fav.collection] || "dashboard";
      const time = formatTime12h(fav.createdAt);
      return `
        <article class="glass-card p-5 flex flex-col justify-between gap-4">
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/30">
                ${t(`sections.${route}`)}
              </span>
              <span class="text-[11px] opacity-60">${time}</span>
            </div>
            <h3 class="text-base font-bold">${escapeHtml(fav.nameAr || fav.nameEn || "عنصر")}</h3>
            <p class="sci-term text-xs opacity-75">${escapeHtml(fav.nameEn || "")}</p>
          </div>

          <div class="flex items-center justify-between gap-2 pt-2 border-t border-current/10">
            <button type="button" data-open-route="${route}" class="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold">
              فتح القسم
            </button>
            <button type="button" data-remove="${fav.id}" class="px-2.5 py-1.5 rounded-lg border border-rose-400/40 text-rose-300 text-xs">
              إزالة
            </button>
          </div>
        </article>
      `;
    })
    .join("");

  grid.querySelectorAll("[data-open-route]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const route = btn.getAttribute("data-open-route");
      const titleEl = document.getElementById("current-section-title");
      if (titleEl) titleEl.textContent = t(`sections.${route}`);
      navigateTo(route);
    });
  });

  grid.querySelectorAll("[data-remove]").forEach((btn) => {
    btn.addEventListener("click", () => handleRemove(btn.getAttribute("data-remove")));
  });
}

async function handleRemove(id) {
  const confirmed = await openConfirmModal({
    title: "إزالة من المفضلة",
    message: "هل تريد إزالة هذا العنصر من قائمة المفضلة؟",
    danger: true
  });
  if (!confirmed) return;

  try {
    await deleteDoc(doc(db, COLLECTION_NAME, id));
    showToast("تمت الإزالة من المفضلة", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

export async function initSection() {
  const user = auth.currentUser;
  const grid = document.getElementById("favorites-grid");
  if (!user) {
    if (grid) grid.innerHTML = `<div class="glass-card p-6 text-xs opacity-75 text-center">يرجى تسجيل الدخول لعرض المفضلة.</div>`;
    return;
  }

  document.getElementById("favorites-filter")?.addEventListener("change", (e) => {
    currentFilter = e.target.value;
    renderFavorites();
  });

  document.getElementById("favorites-search")?.addEventListener("input", (e) => {
    searchTerm = e.target.value.trim().toLowerCase();
    renderFavorites();
  });

  if (unsubscribe) unsubscribe();
  const q = query(collection(db, COLLECTION_NAME), where("userId", "==", user.uid));
  unsubscribe = onSnapshot(q, (snap) => {
    allFavorites = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderFavorites();
  });
}
