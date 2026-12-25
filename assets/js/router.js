const ROUTES = new Set([
  "dashboard",
  "specimens",
  "tubes",
  "manual-tools",
  "equipment",
  "tests",
  "safety",
  "notes",
  "favorites",
  "notifications",
  "ai-assistants",
  "recycle-bin",
  "activity-log",
  "settings"
]);

let currentSection = "dashboard";
let navigationToken = 0;

export function getCurrentSection() {
  return currentSection;
}

function resolveProjectAssetUrl(relativePath) {
  return new URL(relativePath, import.meta.url).href;
}

function syncActiveNavButton(section) {
  document.querySelectorAll(".nav-btn[data-route]").forEach((btn) => {
    const isActive = btn.getAttribute("data-route") === section;
    btn.classList.toggle("bg-white/15", isActive);
    btn.classList.toggle("border", isActive);
    btn.classList.toggle("border-sky-400/40", isActive);
  });
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function navigateTo(section, params = {}) {
  const target = ROUTES.has(section) ? section : "dashboard";
  const token = ++navigationToken;
  currentSection = target;
  syncActiveNavButton(target);

  const container = document.getElementById("section-outlet");
  if (!container) return;

  container.innerHTML = `
    <div class="glass-card p-6 text-sm opacity-75">
      جاري تحميل ${escapeHtml(target)}...
    </div>
  `;

  try {
    const templateUrl = resolveProjectAssetUrl(`../../sections/${target}/index.html`);
    const htmlRes = await fetch(templateUrl, { cache: "no-store" });
    if (!htmlRes.ok) {
      throw new Error(`Missing section template: ${target} (${htmlRes.status})`);
    }

    const html = await htmlRes.text();
    if (token !== navigationToken) return;
    container.innerHTML = html;

    const moduleUrl = resolveProjectAssetUrl(`../../sections/${target}/section.js`);
    const mod = await import(`${moduleUrl}?v=${token}`);
    if (token !== navigationToken) return;

    if (typeof mod.initSection === "function") {
      await mod.initSection(params);
    }

    document.dispatchEvent(
      new CustomEvent("medlab:route-changed", { detail: { section: target, params } })
    );
  } catch (err) {
    if (token !== navigationToken) return;
    container.innerHTML = `
      <div class="glass-card p-6 border border-rose-400/40 space-y-1">
        <p class="font-semibold text-rose-400">تعذر تحميل القسم: ${escapeHtml(target)}</p>
        <p class="text-xs opacity-75 font-mono" dir="ltr">${escapeHtml(err?.message || String(err))}</p>
      </div>
    `;
  }
}
