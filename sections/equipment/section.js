import {
  subscribeCollection,
  addContentItem,
  updateContentItem,
  softDeleteItem
} from "../../firebase/firestore.js";
import { applyRoleVisibility } from "../../assets/js/auth-guard.js";
import { openConfirmModal, showToast, formatTime12h } from "../../assets/js/ui-helpers.js";

const COLLECTION_NAME = "equipment";
let unsubscribe = null;
let allItems = [];
let currentFilter = "all";

function renderGrid() {
  const grid = document.getElementById("equipment-grid");
  if (!grid) return;

  const filtered =
    currentFilter === "all"
      ? allItems
      : allItems.filter((item) => (item.category || "").toLowerCase() === currentFilter);

  if (!filtered.length) {
    grid.innerHTML = `<div class="glass-card p-6 text-sm opacity-75 col-span-full text-center">لا توجد أجهزة مطابقة للفلتر الحالي.</div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((item) => {
      const updated = formatTime12h(item.updatedAt || item.createdAt);
      const modelInfo = [item.manufacturer, item.model].filter(Boolean).join(" • ");

      return `
        <article class="glass-card p-5 flex flex-col justify-between gap-4">
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/30 sci-term">
                ${item.category || "equipment"}
              </span>
              <span class="text-[11px] opacity-60">${updated}</span>
            </div>
            <h3 class="text-base font-bold">${item.nameAr || ""}</h3>
            <p class="sci-term text-xs opacity-75">${item.nameEn || ""}</p>
            ${modelInfo ? `<p class="text-xs opacity-70 sci-term">${modelInfo}</p>` : ""}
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

  const modal = document.getElementById("equipment-detail-modal");
  document.getElementById("eq-detail-title-ar").textContent = item.nameAr || "";
  document.getElementById("eq-detail-title-en").textContent = item.nameEn || "";
  document.getElementById("eq-detail-meta").textContent =
    [item.manufacturer, item.model].filter(Boolean).join(" — ") || "";

  const stepsHtml = Array.isArray(item.steps) && item.steps.length
    ? `<ol class="list-decimal list-inside space-y-1">${item.steps.map((s) => `<li>${s}</li>`).join("")}</ol>`
    : `<p class="opacity-70 text-xs">—</p>`;

  document.getElementById("eq-detail-body").innerHTML = `
    <div class="p-3.5 rounded-xl bg-white/5 border border-current/10">
      <p class="font-semibold text-xs opacity-70 mb-1">مبدأ العمل والوصف</p>
      <p>${item.description || "—"}</p>
    </div>
    <div class="p-3.5 rounded-xl bg-white/5 border border-current/10">
      <p class="font-semibold text-xs opacity-70 mb-1">خطوات التشغيل</p>
      ${stepsHtml}
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div class="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30">
        <p class="font-semibold text-xs text-emerald-300 mb-1">المعايرة والصيانة الدورية</p>
        <p class="text-xs">${item.maintenance || "—"}</p>
      </div>
      <div class="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/30">
        <p class="font-semibold text-xs text-amber-300 mb-1">الأعطال الشائعة وحلولها</p>
        <p class="text-xs">${item.troubleshooting || "—"}</p>
      </div>
    </div>
  `;

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function openFormModal(editId = null) {
  const modal = document.getElementById("equipment-form-modal");
  const title = document.getElementById("eq-form-title");
  const form = document.getElementById("equipment-form");
  form.reset();
  document.getElementById("eq-id").value = "";

  if (editId) {
    const item = allItems.find((x) => x.id === editId);
    if (!item) return;
    title.textContent = "تعديل بيانات الجهاز";
    document.getElementById("eq-id").value = item.id;
    document.getElementById("eq-name-ar").value = item.nameAr || "";
    document.getElementById("eq-name-en").value = item.nameEn || "";
    document.getElementById("eq-category").value = item.category || "general";
    document.getElementById("eq-manufacturer").value = item.manufacturer || "";
    document.getElementById("eq-model").value = item.model || "";
    document.getElementById("eq-description").value = item.description || "";
    document.getElementById("eq-steps").value = Array.isArray(item.steps) ? item.steps.join("\n") : "";
    document.getElementById("eq-maintenance").value = item.maintenance || "";
    document.getElementById("eq-troubleshooting").value = item.troubleshooting || "";
  } else {
    title.textContent = "إضافة جهاز مختبري";
  }

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

async function handleSoftDelete(id) {
  const confirmed = await openConfirmModal({ danger: true });
  if (!confirmed) return;

  try {
    await softDeleteItem(COLLECTION_NAME, id);
    showToast("تم نقل الجهاز إلى سلة المحذوفات", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

export async function initSection() {
  const root = document.getElementById("section-outlet");
  if (root) applyRoleVisibility(root);

  document.getElementById("equipment-filter")?.addEventListener("change", (e) => {
    currentFilter = e.target.value;
    renderGrid();
  });

  document.getElementById("equipment-add-btn")?.addEventListener("click", () => openFormModal());

  const detailModal = document.getElementById("equipment-detail-modal");
  document.getElementById("close-eq-detail")?.addEventListener("click", () => {
    detailModal.classList.add("hidden");
    detailModal.classList.remove("flex");
  });

  const formModal = document.getElementById("equipment-form-modal");
  const closeForm = () => {
    formModal.classList.add("hidden");
    formModal.classList.remove("flex");
  };
  document.getElementById("close-eq-form")?.addEventListener("click", closeForm);
  document.getElementById("cancel-eq-form")?.addEventListener("click", closeForm);

  document.getElementById("equipment-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("eq-id").value;
    const payload = {
      nameAr: document.getElementById("eq-name-ar").value.trim(),
      nameEn: document.getElementById("eq-name-en").value.trim(),
      category: document.getElementById("eq-category").value,
      manufacturer: document.getElementById("eq-manufacturer").value.trim(),
      model: document.getElementById("eq-model").value.trim(),
      description: document.getElementById("eq-description").value.trim(),
      steps: document.getElementById("eq-steps").value
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      maintenance: document.getElementById("eq-maintenance").value.trim(),
      troubleshooting: document.getElementById("eq-troubleshooting").value.trim()
    };

    try {
      if (id) {
        await updateContentItem(COLLECTION_NAME, id, payload);
        showToast("تم تحديث بيانات الجهاز", "success");
      } else {
        await addContentItem(COLLECTION_NAME, payload);
        showToast("تمت إضافة الجهاز بنجاح", "success");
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
