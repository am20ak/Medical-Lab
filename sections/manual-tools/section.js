import {
  subscribeCollection,
  addContentItem,
  updateContentItem,
  softDeleteItem
} from "../../firebase/firestore.js";
import { applyRoleVisibility } from "../../assets/js/auth-guard.js";
import { openConfirmModal, showToast, formatTime12h } from "../../assets/js/ui-helpers.js";

const COLLECTION_NAME = "manual_tools";
let unsubscribe = null;
let allItems = [];
let currentFilter = "all";

function renderGrid() {
  const grid = document.getElementById("manual-tools-grid");
  if (!grid) return;

  const filtered =
    currentFilter === "all"
      ? allItems
      : allItems.filter((item) => (item.category || "").toLowerCase() === currentFilter);

  if (!filtered.length) {
    grid.innerHTML = `<div class="glass-card p-6 text-sm opacity-75 col-span-full text-center">لا توجد أدوات يدوية مطابقة للفلتر الحالي.</div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((item) => {
      const updated = formatTime12h(item.updatedAt || item.createdAt);
      return `
        <article class="glass-card p-5 flex flex-col justify-between gap-4">
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/30 sci-term">
                ${item.category || "tool"}
              </span>
              <span class="text-[11px] opacity-60">${updated}</span>
            </div>
            <h3 class="text-base font-bold">${item.nameAr || ""}</h3>
            <p class="sci-term text-xs opacity-75">${item.nameEn || ""}</p>
            ${item.range ? `<p class="text-xs opacity-80 sci-term">Range: ${item.range}</p>` : ""}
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

  const modal = document.getElementById("tool-detail-modal");
  document.getElementById("tool-detail-title-ar").textContent = item.nameAr || "";
  document.getElementById("tool-detail-title-en").textContent = item.nameEn || "";
  document.getElementById("tool-detail-sci").textContent = item.scientificTerm || "";

  const stepsHtml = Array.isArray(item.steps) && item.steps.length
    ? `<ol class="list-decimal list-inside space-y-1">${item.steps.map((s) => `<li>${s}</li>`).join("")}</ol>`
    : `<p class="opacity-70 text-xs">—</p>`;

  document.getElementById("tool-detail-body").innerHTML = `
    <div class="p-3.5 rounded-xl bg-white/5 border border-current/10">
      <p class="font-semibold text-xs opacity-70 mb-1">السعة أو المدى</p>
      <p class="sci-term text-xs">${item.range || "—"}</p>
    </div>
    <div class="p-3.5 rounded-xl bg-white/5 border border-current/10">
      <p class="font-semibold text-xs opacity-70 mb-1">الوصف والاستخدام</p>
      <p>${item.description || "—"}</p>
    </div>
    <div class="p-3.5 rounded-xl bg-white/5 border border-current/10">
      <p class="font-semibold text-xs opacity-70 mb-1">خطوات الاستخدام</p>
      ${stepsHtml}
    </div>
    <div class="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30">
      <p class="font-semibold text-xs text-emerald-300 mb-1">التنظيف والمعايرة والصيانة</p>
      <p class="text-xs">${item.maintenance || "—"}</p>
    </div>
  `;

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function openFormModal(editId = null) {
  const modal = document.getElementById("tool-form-modal");
  const title = document.getElementById("tool-form-title");
  const form = document.getElementById("tool-form");
  form.reset();
  document.getElementById("tool-id").value = "";

  if (editId) {
    const item = allItems.find((x) => x.id === editId);
    if (!item) return;
    title.textContent = "تعديل أداة يدوية";
    document.getElementById("tool-id").value = item.id;
    document.getElementById("tool-name-ar").value = item.nameAr || "";
    document.getElementById("tool-name-en").value = item.nameEn || "";
    document.getElementById("tool-sci").value = item.scientificTerm || "";
    document.getElementById("tool-category").value = item.category || "general";
    document.getElementById("tool-range").value = item.range || "";
    document.getElementById("tool-description").value = item.description || "";
    document.getElementById("tool-steps").value = Array.isArray(item.steps) ? item.steps.join("\n") : "";
    document.getElementById("tool-maintenance").value = item.maintenance || "";
  } else {
    title.textContent = "إضافة أداة يدوية";
  }

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

async function handleSoftDelete(id) {
  const confirmed = await openConfirmModal({ danger: true });
  if (!confirmed) return;

  try {
    await softDeleteItem(COLLECTION_NAME, id);
    showToast("تم نقل الأداة إلى سلة المحذوفات", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

export async function initSection() {
  const root = document.getElementById("section-outlet");
  if (root) applyRoleVisibility(root);

  document.getElementById("manual-tools-filter")?.addEventListener("change", (e) => {
    currentFilter = e.target.value;
    renderGrid();
  });

  document.getElementById("manual-tools-add-btn")?.addEventListener("click", () => openFormModal());

  const detailModal = document.getElementById("tool-detail-modal");
  document.getElementById("close-tool-detail")?.addEventListener("click", () => {
    detailModal.classList.add("hidden");
    detailModal.classList.remove("flex");
  });

  const formModal = document.getElementById("tool-form-modal");
  const closeForm = () => {
    formModal.classList.add("hidden");
    formModal.classList.remove("flex");
  };
  document.getElementById("close-tool-form")?.addEventListener("click", closeForm);
  document.getElementById("cancel-tool-form")?.addEventListener("click", closeForm);

  document.getElementById("tool-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("tool-id").value;
    const payload = {
      nameAr: document.getElementById("tool-name-ar").value.trim(),
      nameEn: document.getElementById("tool-name-en").value.trim(),
      scientificTerm: document.getElementById("tool-sci").value.trim(),
      category: document.getElementById("tool-category").value,
      range: document.getElementById("tool-range").value.trim(),
      description: document.getElementById("tool-description").value.trim(),
      steps: document.getElementById("tool-steps").value
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      maintenance: document.getElementById("tool-maintenance").value.trim()
    };

    try {
      if (id) {
        await updateContentItem(COLLECTION_NAME, id, payload);
        showToast("تم تحديث بيانات الأداة", "success");
      } else {
        await addContentItem(COLLECTION_NAME, payload);
        showToast("تمت إضافة الأداة بنجاح", "success");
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
