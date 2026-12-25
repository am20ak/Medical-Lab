import {
  subscribeCollection,
  addContentItem,
  updateContentItem,
  softDeleteItem
} from "../../firebase/firestore.js";
import { applyRoleVisibility } from "../../assets/js/auth-guard.js";
import { openConfirmModal, showToast, formatTime12h } from "../../assets/js/ui-helpers.js";

const COLLECTION_NAME = "safety";
let unsubscribe = null;
let allItems = [];
let currentFilter = "all";

function renderGrid() {
  const grid = document.getElementById("safety-grid");
  if (!grid) return;

  const filtered =
    currentFilter === "all"
      ? allItems
      : allItems.filter((item) => (item.category || "").toLowerCase() === currentFilter);

  if (!filtered.length) {
    grid.innerHTML = `<div class="glass-card p-6 text-sm opacity-75 col-span-full text-center">لا توجد بروتوكولات مطابقة للفلتر الحالي.</div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((item) => {
      const updated = formatTime12h(item.updatedAt || item.createdAt);
      return `
        <article class="glass-card p-5 flex flex-col justify-between gap-4">
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/30 sci-term">
                ${item.category || "safety"}
              </span>
              <span class="text-[11px] opacity-60">${updated}</span>
            </div>
            <h3 class="text-base font-bold">${item.nameAr || ""}</h3>
            <p class="sci-term text-xs opacity-75">${item.nameEn || ""}</p>
            ${item.riskLevel ? `<p class="text-xs text-amber-300 sci-term">${item.riskLevel}</p>` : ""}
            <p class="text-xs opacity-80 line-clamp-2 pt-1">${item.description || ""}</p>
          </div>

          <div class="flex items-center justify-between gap-2 pt-2 border-t border-current/10">
            <button type="button" data-view="${item.id}" class="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold">
              التفاصيل
            </button>
            <div class="flex items-center gap-1.5" data-admin-only>
              <button type="button" data-edit="${item.id}" class="px-2.5 py-1.5 rounded-lg border border-current/20 text-xs">تعديل</button>
              <button type="button" data-delete="${item.id}" class="px-2.5 py-1.5 rounded-lg border border-rose-400/40 text-rose-300 text-xs">حذف</button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  applyRoleVisibility(grid);

  grid.querySelectorAll("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => openDetailModal(btn.getAttribute("data-view")));
  });

  grid.querySelectorAll("[data-edit]").forEach((btn) => {
    btn.addEventListener("click", () => openFormModal(btn.getAttribute("data-edit")));
  });

  grid.querySelectorAll("[data-delete]").forEach((btn) => {
    btn.addEventListener("click", () => handleSoftDelete(btn.getAttribute("data-delete")));
  });
}

function openDetailModal(id) {
  const item = allItems.find((x) => x.id === id);
  if (!item) return;

  const modal = document.getElementById("safety-detail-modal");
  document.getElementById("safety-detail-title-ar").textContent = item.nameAr || "";
  document.getElementById("safety-detail-title-en").textContent = item.nameEn || "";
  document.getElementById("safety-detail-level").textContent = item.riskLevel || "";

  const stepsHtml = Array.isArray(item.steps) && item.steps.length
    ? `<ol class="list-decimal list-inside space-y-1">${item.steps.map((s) => `<li>${s}</li>`).join("")}</ol>`
    : `<p class="opacity-70 text-xs">—</p>`;

  document.getElementById("safety-detail-body").innerHTML = `
    <div class="p-3.5 rounded-xl bg-white/5 border border-current/10">
      <p class="font-semibold text-xs opacity-70 mb-1">الوصف والهدف</p>
      <p>${item.description || "—"}</p>
    </div>
    <div class="p-3.5 rounded-xl bg-white/5 border border-current/10">
      <p class="font-semibold text-xs opacity-70 mb-1">خطوات التطبيق أو التعقيم</p>
      ${stepsHtml}
    </div>
    <div class="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/30">
      <p class="font-semibold text-xs text-rose-300 mb-1">إجراء الطوارئ عند التعرض أو الخطأ</p>
      <p class="text-xs">${item.emergencyAction || "—"}</p>
    </div>
  `;

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function openFormModal(editId = null) {
  const modal = document.getElementById("safety-form-modal");
  const title = document.getElementById("safety-form-title");
  const form = document.getElementById("safety-form");
  form.reset();
  document.getElementById("safety-id").value = "";

  if (editId) {
    const item = allItems.find((x) => x.id === editId);
    if (!item) return;
    title.textContent = "تعديل بروتوكول السلامة";
    document.getElementById("safety-id").value = item.id;
    document.getElementById("safety-name-ar").value = item.nameAr || "";
    document.getElementById("safety-name-en").value = item.nameEn || "";
    document.getElementById("safety-category").value = item.category || "ppe";
    document.getElementById("safety-level").value = item.riskLevel || "";
    document.getElementById("safety-description").value = item.description || "";
    document.getElementById("safety-steps").value = Array.isArray(item.steps) ? item.steps.join("\n") : "";
    document.getElementById("safety-emergency").value = item.emergencyAction || "";
  } else {
    title.textContent = "إضافة بروتوكول سلامة";
  }

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

async function handleSoftDelete(id) {
  const confirmed = await openConfirmModal({ danger: true });
  if (!confirmed) return;

  try {
    await softDeleteItem(COLLECTION_NAME, id);
    showToast("تم نقل البروتوكول إلى سلة المحذوفات", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

export async function initSection() {
  const root = document.getElementById("section-outlet");
  if (root) applyRoleVisibility(root);

  document.getElementById("safety-filter")?.addEventListener("change", (e) => {
    currentFilter = e.target.value;
    renderGrid();
  });

  document.getElementById("safety-add-btn")?.addEventListener("click", () => openFormModal());

  const detailModal = document.getElementById("safety-detail-modal");
  document.getElementById("close-safety-detail")?.addEventListener("click", () => {
    detailModal.classList.add("hidden");
    detailModal.classList.remove("flex");
  });

  const formModal = document.getElementById("safety-form-modal");
  const closeForm = () => {
    formModal.classList.add("hidden");
    formModal.classList.remove("flex");
  };
  document.getElementById("close-safety-form")?.addEventListener("click", closeForm);
  document.getElementById("cancel-safety-form")?.addEventListener("click", closeForm);

  document.getElementById("safety-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("safety-id").value;
    const payload = {
      nameAr: document.getElementById("safety-name-ar").value.trim(),
      nameEn: document.getElementById("safety-name-en").value.trim(),
      category: document.getElementById("safety-category").value,
      riskLevel: document.getElementById("safety-level").value.trim(),
      description: document.getElementById("safety-description").value.trim(),
      steps: document.getElementById("safety-steps").value
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      emergencyAction: document.getElementById("safety-emergency").value.trim()
    };

    try {
      if (id) {
        await updateContentItem(COLLECTION_NAME, id, payload);
        showToast("تم تحديث البروتوكول", "success");
      } else {
        await addContentItem(COLLECTION_NAME, payload);
        showToast("تمت إضافة البروتوكول بنجاح", "success");
      }
      closeForm();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  if (unsubscribe) unsubscribe();
  unsubscribe = subscribeCollection(COLLECTION_NAME, (items) => {
    allItems = items;
    renderGrid();
  });
}
