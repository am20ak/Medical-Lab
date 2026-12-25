import { db } from "../../firebase/firebase-config.js";
import { CONTENT_COLLECTIONS } from "../../firebase/firestore.js";
import {
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { navigateTo } from "../../assets/js/router.js";
import { formatTime12h } from "../../assets/js/ui-helpers.js";
import { t } from "../../assets/js/i18n.js";

const COL_TO_ROUTE = {
  specimens: "specimens",
  tubes: "tubes",
  manual_tools: "manual-tools",
  equipment: "equipment",
  tests: "tests",
  safety: "safety"
};

async function loadDashboardData() {
  const recentList = document.getElementById("dash-recent-list");
  const lastUpdatedEl = document.getElementById("dash-last-updated");
  if (!recentList) return;

  const recentItems = [];

  for (const colName of CONTENT_COLLECTIONS) {
    try {
      const snap = await getDocs(collection(db, colName));
      const activeDocs = snap.docs
        .map((d) => ({ id: d.id, collection: colName, ...d.data() }))
        .filter((item) => item.isDeleted !== true);

      const statEl = document.querySelector(`[data-stat="${colName}"]`);
      if (statEl) statEl.textContent = String(activeDocs.length);

      activeDocs.forEach((item) => recentItems.push(item));
    } catch {
      const statEl = document.querySelector(`[data-stat="${colName}"]`);
      if (statEl) statEl.textContent = "—";
    }
  }

  recentItems.sort((a, b) => {
    const timeA = a.updatedAt?.toMillis?.() || 0;
    const timeB = b.updatedAt?.toMillis?.() || 0;
    return timeB - timeA;
  });

  if (lastUpdatedEl) {
    lastUpdatedEl.textContent = `آخر تحديث: ${formatTime12h(new Date())}`;
  }

  if (recentItems.length === 0) {
    recentList.innerHTML = `<p class="opacity-70 text-xs py-4 text-center">لا توجد مواد مضافة بعد في الموسوعة.</p>`;
    return;
  }

  recentList.innerHTML = recentItems
    .slice(0, 6)
    .map((item) => {
      const route = COL_TO_ROUTE[item.collection] || "dashboard";
      const title = item.nameAr || item.nameEn || "عنصر بدون اسم";
      const eng = item.nameEn ? `(${item.nameEn})` : "";
      const time = formatTime12h(item.updatedAt || item.createdAt);

      return `
        <button type="button" data-open-route="${route}" class="w-full p-3 rounded-xl bg-white/5 border border-current/15 hover:bg-white/10 flex items-center justify-between gap-3 text-start">
          <div>
            <p class="font-semibold">${title} <span class="sci-term text-xs opacity-70 font-normal">${eng}</span></p>
            <p class="text-xs opacity-65 mt-0.5">${t(`sections.${route}`)}</p>
          </div>
          <span class="text-[11px] opacity-60 whitespace-nowrap">${time}</span>
        </button>
      `;
    })
    .join("");

  recentList.querySelectorAll("[data-open-route]").forEach((btn) => {
    btn.addEventListener("click", () => {
      navigateTo(btn.getAttribute("data-open-route"));
    });
  });
}

export async function initSection() {
  document.querySelectorAll("[data-quick-route]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const route = btn.getAttribute("data-quick-route");
      const titleEl = document.getElementById("current-section-title");
      if (titleEl) titleEl.textContent = t(`sections.${route}`);
      navigateTo(route);
    });
  });

  const refreshBtn = document.getElementById("dash-refresh-btn");
  if (refreshBtn) {
    refreshBtn.addEventListener("click", () => loadDashboardData());
  }

  await loadDashboardData();
}
