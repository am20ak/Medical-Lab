import { db } from "../../firebase/firebase-config.js";
import {
  collection,
  query,
  orderBy,
  limit,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getSessionState, applyRoleVisibility } from "../../assets/js/auth-guard.js";
import { showToast, formatTime12h } from "../../assets/js/ui-helpers.js";

const COLLECTION_NAME = "activity_logs";
const ACTION_BADGE = {
  create: { label: "إضافة", cls: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30" },
  update: { label: "تعديل", cls: "bg-sky-500/20 text-sky-300 border-sky-400/30" },
  soft_delete: { label: "حذف مؤقت", cls: "bg-amber-500/20 text-amber-300 border-amber-400/30" },
  restore: { label: "استعادة", cls: "bg-teal-500/20 text-teal-300 border-teal-400/30" },
  permanent_delete: { label: "حذف نهائي", cls: "bg-rose-500/20 text-rose-300 border-rose-400/30" },
  notification: { label: "إشعار", cls: "bg-purple-500/20 text-purple-300 border-purple-400/30" }
};

let allLogs = [];
let currentFilter = "all";
let searchTerm = "";

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function getFilteredLogs() {
  return allLogs
    .filter((log) => (currentFilter === "all" ? true : log.action === currentFilter))
    .filter((log) => {
      if (!searchTerm) return true;
      const hay = [log.action, log.section, log.itemName, log.actorEmail, log.actorUid]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(searchTerm);
    });
}

function renderLogs() {
  const tbody = document.getElementById("log-table-body");
  if (!tbody) return;

  const session = getSessionState();
  if (!session.isAdmin) {
    tbody.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-amber-300">سجل النشاطات متاح لمدير النظام فقط.</td></tr>`;
    return;
  }

  const filtered = getFilteredLogs();
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="py-6 text-center opacity-70">لا توجد نشاطات مطابقة.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((log) => {
      const badge = ACTION_BADGE[log.action] || {
        label: log.action || "عملية",
        cls: "bg-white/10 border-current/20"
      };
      const time = formatTime12h(log.createdAt);

      return `
        <tr class="hover:bg-white/5">
          <td class="py-3 px-3">
            <span class="inline-flex px-2.5 py-0.5 rounded-full border text-[11px] ${badge.cls}">
              ${escapeHtml(badge.label)}
            </span>
          </td>
          <td class="py-3 px-3 sci-term opacity-85">${escapeHtml(log.section || "—")}</td>
          <td class="py-3 px-3 font-semibold">${escapeHtml(log.itemName || log.itemId || "—")}</td>
          <td class="py-3 px-3 sci-term opacity-80">${escapeHtml(log.actorEmail || log.actorUid || "—")}</td>
          <td class="py-3 px-3 opacity-70 whitespace-nowrap">${time}</td>
        </tr>
      `;
    })
    .join("");
}

async function loadLogs() {
  const tbody = document.getElementById("log-table-body");
  if (tbody) {
    tbody.innerHTML = `<tr><td colspan="5" class="py-6 text-center opacity-70">جاري تحميل سجل النشاطات...</td></tr>`;
  }

  try {
    const q = query(collection(db, COLLECTION_NAME), orderBy("createdAt", "desc"), limit(150));
    const snap = await getDocs(q);
    allLogs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderLogs();
  } catch (err) {
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-rose-300">تعذر تحميل السجل: ${escapeHtml(err.message)}</td></tr>`;
    }
  }
}

function exportCsv() {
  const rows = getFilteredLogs();
  if (!rows.length) {
    showToast("لا توجد بيانات للتصدير", "error");
    return;
  }

  const header = ["Action", "Section", "Item", "Actor", "Timestamp"];
  const csvLines = [
    header.join(","),
    ...rows.map((r) => {
      const cols = [
        r.action || "",
        r.section || "",
        (r.itemName || r.itemId || "").replaceAll('"', '""'),
        r.actorEmail || r.actorUid || "",
        formatTime12h(r.createdAt)
      ];
      return cols.map((c) => `"${c}"`).join(",");
    })
  ];

  const blob = new Blob(["\uFEFF" + csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `medical-lab-activity-log-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("تم تصدير سجل النشاطات", "success");
}

export async function initSection() {
  const root = document.getElementById("section-outlet");
  if (root) applyRoleVisibility(root);

  document.getElementById("log-filter")?.addEventListener("change", (e) => {
    currentFilter = e.target.value;
    renderLogs();
  });

  document.getElementById("log-search")?.addEventListener("input", (e) => {
    searchTerm = e.target.value.trim().toLowerCase();
    renderLogs();
  });

  document.getElementById("log-refresh-btn")?.addEventListener("click", () => loadLogs());
  document.getElementById("log-export-btn")?.addEventListener("click", () => exportCsv());

  await loadLogs();
}
