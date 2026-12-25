import {
  subscribeCollection,
  addContentItem,
  updateContentItem,
  softDeleteItem
} from "../../firebase/firestore.js";
import { applyRoleVisibility } from "../../assets/js/auth-guard.js";
import { openConfirmModal, showToast, formatTime12h } from "../../assets/js/ui-helpers.js";

const COLLECTION_NAME = "tubes";
const COLOR_SWATCH = {
  lavender: "#a855f7",
  gold: "#eab308",
  blue: "#38bdf8",
  green: "#22c55e",
  gray: "#94a3b8",
  red: "#ef4444",
  urine: "#f59e0b"
};

let unsubscribe = null;
let allItems = [];
let currentFilter = "all";

function renderGrid() {
  const grid = document.getElementById("tubes-grid");
  if (!grid) return;

  const filtered =
    currentFilter === "all"
      ? allItems
      : allItems.filter((item) => (item.tubeColor || "").toLowerCase() === currentFilter);

  if (!filtered.length) {
    grid.innerHTML = `<div class="glass-card p-6 text-sm opacity-75 col-span-full text-center">لا توجد تيوبات مطابقة للفلتر الحالي.</div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((item) => {
      const swatch = COLOR_SWATCH[(item.tubeColor || "").toLowerCase()] || "#0284c7";
      const updated = formatTime12h(item.updatedAt || item.createdAt);
      const testsList = Array.isArray(item.commonTests) ? item.commonTests.join(" • ") : "";

      return `
        <article class="glass-card p-5 flex flex-col justify-between gap-4">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="inline-flex items-center gap-2 text-xs font-semibold">
                <span class="w-3.5 h-3.5 rounded-full border border-white/40" style="background:${swatch}"></span>
                <span class="sci-term">${item.tubeColor || "tube"}</span>
              </span>
              <span class="text-[11px] opacity-60">${updated}</span>
            </div>

            <h3 class="text-base font-bold">${item.nameAr || ""}</h3>
            <p class="sci-term text-xs opacity-75">${item.nameEn || ""}</p>
            <p class="text-xs opacity-80">Additive: <span class="sci-term font-semibold">${item.additive || "—"}</span></p>
            ${testsList ? `<p class="text-[11px] opacity-70 sci-term truncate">${testsList}</p>` : ""}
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

  const modal = document.getElementById("tube-detail-modal");
  const swatch = COLOR_SWATCH[(item.tubeColor || "").toLowerCase()] || "#0284c7";
  document.getElementById("tube-detail-swatch").style.background = swatch;
  document.getElementById("tube-detail-title-ar").textContent = item.nameAr || "";
  document.getElementById("tube-detail-title-en").textContent = item.nameEn || "";

  const tests = Array.isArray(item.commonTests) && item.commonTests.length
    ? item.commonTests.join(", ")
    : "—";

  document.getElementById("tube-detail-body").innerHTML = `
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
      <div class="p-3 rounded-xl bg-white/5 border border-current/10">
        <p class="opacity-65">المادة المضافة</p>
        <p class="font-semibold sci-term mt-1">${item.additive || "—"}</p>
      </div>
      <div class="p-3 rounded-xl bg-white/5 border border-current/10">
        <p class="opacity-65">ترتيب السحب</p>
        <p class="font-semibold mt-1">${item.drawOrder || "—"}</p>
      </div>
      <div class="p-3 rounded-xl bg-white/5 border border-current/10">
        <p class="opacity-65">القلب / المزج</p>
        <p class="font-semibold sci-term mt-1">${item.inversions || "—"}</p>
      </div>
    </div>
    <div class="p-3.5 rounded-xl bg-white/5 border border-current/10">
      <p class="font-semibold text-xs opacity-70 mb-1">التحاليل الشائعة</p>
      <p class="sci-term text-xs">${tests}</p>
    </div>
    <div class="p-3.5 rounded-xl bg-white/5 border border-current/10">
      <p class="font-semibold text-xs opacity-70 mb-1">الوصف وملاحظات الاستخدام</p>
      <p>${item.description || "—"}</p>
    </div>
  `;

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function openFormModal(editId = null) {
  const modal = document.getElementById("tube-form-modal");
  const title = document.getElementById("tube-form-title");
  const form = document.getElementById("tube-form");
  form.reset();
  document.getElementById("tube-id").value = "";

  if (editId) {
    const item = allItems.find((x) => x.id === editId);
    if (!item) return;
    title.textContent = "تعديل بيانات التيوب";
    document.getElementById("tube-id").value = item.id;
    document.getElementById("tube-name-ar").value = item.nameAr || "";
    document.getElementById("tube-name-en").value = item.nameEn || "";
    document.getElementById("tube-color").value = item.tubeColor || "lavender";
    document.getElementById("tube-additive").value = item.additive || "";
    document.getElementById("tube-order").value = item.drawOrder || "";
    document.getElementById("tube-inversions").value = item.inversions || "";
    document.getElementById("tube-tests").value = Array.isArray(item.commonTests)
      ? item.commonTests.join(", ")
      : "";
    document.getElementById("tube-description").value = item.description || "";
  } else {
    title.textContent = "إضافة تيوب جديد";
  }

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

async function handleSoftDelete(id) {
  const confirmed = await openConfirmModal({ danger: true });
  if (!confirmed) return;

  try {
    await softDeleteItem(COLLECTION_NAME, id);
    showToast("تم نقل التيوب إلى سلة المحذوفات", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

export async function initSection() {
  const root = document.getElementById("section-outlet");
  if (root) applyRoleVisibility(root);

  document.getElementById("tubes-filter")?.addEventListener("change", (e) => {
    currentFilter = e.target.value;
    renderGrid();
  });

  document.getElementById("tubes-add-btn")?.addEventListener("click", () => openFormModal());

  const detailModal = document.getElementById("tube-detail-modal");
  document.getElementById("close-tube-detail")?.addEventListener("click", () => {
    detailModal.classList.add("hidden");
    detailModal.classList.remove("flex");
  });

  const formModal = document.getElementById("tube-form-modal");
  const closeForm = () => {
    formModal.classList.add("hidden");
    formModal.classList.remove("flex");
  };
  document.getElementById("close-tube-form")?.addEventListener("click", closeForm);
  document.getElementById("cancel-tube-form")?.addEventListener("click", closeForm);

  document.getElementById("tube-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("tube-id").value;
    const payload = {
      nameAr: document.getElementById("tube-name-ar").value.trim(),
      nameEn: document.getElementById("tube-name-en").value.trim(),
      tubeColor: document.getElementById("tube-color").value,
      additive: document.getElementById("tube-additive").value.trim(),
      drawOrder: Number(document.getElementById("tube-order").value) || null,
      inversions: document.getElementById("tube-inversions").value.trim(),
      commonTests: document
        .getElementById("tube-tests")
        .value.split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      description: document.getElementById("tube-description").value.trim()
    };

    try {
      if (id) {
        await updateContentItem(COLLECTION_NAME, id, payload);
        showToast("تم تحديث بيانات التيوب", "success");
      } else {
        await addContentItem(COLLECTION_NAME, payload);
        showToast("تمت إضافة التيوب بنجاح", "success");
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
