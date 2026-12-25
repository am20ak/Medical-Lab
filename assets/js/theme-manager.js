const DEFAULTS = {
  theme: "medical-cyan",
  mode: "dark",
  glassOpacity: 0.78,
  glassBlur: 14,
  shadowStrength: 0.16
};

export const THEMES = [
  { id: "ocean-blue", labelAr: "أزرق بحري", labelEn: "Ocean Blue" },
  { id: "medical-cyan", labelAr: "فيروزي مخبري", labelEn: "Medical Cyan" },
  { id: "royal-purple", labelAr: "بنفسجي ملكي", labelEn: "Royal Purple" },
  { id: "emerald-green", labelAr: "أخضر زمردي", labelEn: "Emerald Green" },
  { id: "rose-pink", labelAr: "وردي هادئ", labelEn: "Rose Pink" },
  { id: "midnight", labelAr: "ليلي داكن", labelEn: "Midnight" }
];

export function getThemeSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("medlab_theme_prefs") || "{}");
    return { ...DEFAULTS, ...(saved && typeof saved === "object" ? saved : {}) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function applyThemeSettings(partial = {}) {
  const current = { ...getThemeSettings(), ...(partial || {}) };
  try {
    localStorage.setItem("medlab_theme_prefs", JSON.stringify(current));
  } catch {
    // Ignore storage quota / privacy mode errors
  }

  const root = document.documentElement;
  root.setAttribute("data-theme", current.theme);
  root.setAttribute("data-mode", current.mode);
  root.style.setProperty("--glass-opacity", String(current.glassOpacity));
  root.style.setProperty("--glass-blur", `${current.glassBlur}px`);
  root.style.setProperty("--shadow-strength", String(current.shadowStrength));

  document.dispatchEvent(new CustomEvent("medlab:theme-changed", { detail: current }));
  return current;
}

export function toggleDarkMode() {
  const current = getThemeSettings();
  const nextMode = current.mode === "dark" ? "light" : "dark";
  return applyThemeSettings({ mode: nextMode });
}
