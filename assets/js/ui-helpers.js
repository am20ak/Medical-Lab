import { t, getLang } from "./i18n.js";

export function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatTime12h(dateInput) {
  if (!dateInput) return "";
  const date =
    typeof dateInput?.toDate === "function"
      ? dateInput.toDate()
      : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return "";

  const locale = getLang() === "ar" ? "ar-IQ" : "en-US";
  return date.toLocaleString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  });
}

export function showToast(message, type = "info") {
  let container = document.getElementById("medlab-toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "medlab-toast-container";
    container.className = "fixed bottom-5 end-5 z-50 flex flex-col gap-2 max-w-sm";
    document.body.appendChild(container);
  }

  const colors = {
    info: "border-sky-400/50",
    success: "border-emerald-400/60",
    error: "border-rose-400/60"
  };

  const toast = document.createElement("div");
  toast.className = `glass-card px-4 py-3 text-sm border-s-4 opacity-100 ${colors[type] || colors.info}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.transition = "opacity 0.25s ease";
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 260);
  }, 3200);
}

export function openConfirmModal({
  title = t("confirmDeleteTitle"),
  message = t("confirmDeleteText"),
  confirmText = t("confirmBtn"),
  cancelText = t("cancelBtn"),
  danger = false
} = {}) {
  return new Promise((resolve) => {
    const backdrop = document.createElement("div");
    backdrop.className =
      "fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60";

    backdrop.innerHTML = `
      <div class="glass-modal w-full max-w-md p-6 space-y-4">
        <h3 class="text-lg font-bold">${escapeHtml(title)}</h3>
        <p class="text-sm opacity-85 leading-relaxed">${escapeHtml(message)}</p>
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" data-cancel class="px-4 py-2 rounded-xl border border-current/20 text-sm">
            ${escapeHtml(cancelText)}
          </button>
          <button type="button" data-confirm class="px-4 py-2 rounded-xl text-sm font-semibold text-white ${
            danger ? "bg-rose-600 hover:bg-rose-500" : "bg-sky-600 hover:bg-sky-500"
          }">
            ${escapeHtml(confirmText)}
          </button>
        </div>
      </div>
    `;

    let closed = false;
    const onKeyDown = (e) => {
      if (e.key === "Escape") cleanup(false);
    };

    const cleanup = (result) => {
      if (closed) return;
      closed = true;
      document.removeEventListener("keydown", onKeyDown);
      backdrop.remove();
      resolve(result);
    };

    document.addEventListener("keydown", onKeyDown);
    backdrop.querySelector("[data-cancel]").addEventListener("click", () => cleanup(false));
    backdrop.querySelector("[data-confirm]").addEventListener("click", () => cleanup(true));
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) cleanup(false);
    });

    document.body.appendChild(backdrop);
  });
}
