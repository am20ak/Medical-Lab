import { auth } from "../../firebase/firebase-config.js";
import { saveUserPreferences } from "../../firebase/firestore.js";
import {
  exportEncyclopediaBackup,
  downloadBackupJson,
  restoreEncyclopediaBackup
} from "../../firebase/backup.js";
import { applyThemeSettings, getThemeSettings } from "../../assets/js/theme-manager.js";
import { applyLanguage, getLang } from "../../assets/js/i18n.js";
import { applyRoleVisibility } from "../../assets/js/auth-guard.js";
import { openConfirmModal, showToast } from "../../assets/js/ui-helpers.js";

function collectPrefs() {
  return {
    lang: document.getElementById("settings-lang")?.value || "ar",
    mode: document.getElementById("settings-mode")?.value || "dark",
    theme: document.getElementById("settings-theme")?.value || "medical-cyan",
    glassOpacity: Number(document.getElementById("settings-opacity")?.value || 0.78),
    glassBlur: Number(document.getElementById("settings-blur")?.value || 14),
    shadowStrength: Number(document.getElementById("settings-shadow")?.value || 0.16)
  };
}

function syncLabels(prefs) {
  const opEl = document.getElementById("opacity-val");
  const blEl = document.getElementById("blur-val");
  const shEl = document.getElementById("shadow-val");
  if (opEl) opEl.textContent = String(prefs.glassOpacity);
  if (blEl) blEl.textContent = `${prefs.glassBlur}px`;
  if (shEl) shEl.textContent = String(prefs.shadowStrength);
}

export async function initSection() {
  const root = document.getElementById("section-outlet");
  if (root) applyRoleVisibility(root);

  const current = getThemeSettings();
  const currentLang = getLang();

  const langSel = document.getElementById("settings-lang");
  const modeSel = document.getElementById("settings-mode");
  const themeSel = document.getElementById("settings-theme");
  const opInp = document.getElementById("settings-opacity");
  const blInp = document.getElementById("settings-blur");
  const shInp = document.getElementById("settings-shadow");

  if (langSel) langSel.value = currentLang;
  if (modeSel) modeSel.value = current.mode;
  if (themeSel) themeSel.value = current.theme;
  if (opInp) opInp.value = String(current.glassOpacity);
  if (blInp) blInp.value = String(current.glassBlur);
  if (shInp) shInp.value = String(current.shadowStrength);
  syncLabels({ ...current, lang: currentLang });

  const preview = () => {
    const prefs = collectPrefs();
    syncLabels(prefs);
    applyThemeSettings(prefs);
    applyLanguage(prefs.lang);
  };

  [modeSel, themeSel, opInp, blInp, shInp].forEach((el) => {
    el?.addEventListener("input", preview);
    el?.addEventListener("change", preview);
  });

  langSel?.addEventListener("change", preview);

  document.getElementById("settings-save-btn")?.addEventListener("click", async () => {
    const prefs = collectPrefs();
    applyThemeSettings(prefs);
    applyLanguage(prefs.lang);

    const user = auth.currentUser;
    if (!user) {
      showToast("تم حفظ التفضيلات محلياً", "success");
      return;
    }

    try {
      await saveUserPreferences(user.uid, prefs);
      showToast("تم حفظ التفضيلات في حسابك", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("backup-export-btn")?.addEventListener("click", async () => {
    try {
      const backup = await exportEncyclopediaBackup();
      const stamp = new Date().toISOString().slice(0, 10);
      downloadBackupJson(backup, `medical-lab-backup-${stamp}.json`);
      showToast("تم تصدير النسخة الاحتياطية", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("backup-import-input")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const confirmed = await openConfirmModal({
      title: "استعادة نسخة احتياطية",
      message: "سيتم دمج أو استبدال بيانات الموسوعة حسب محتوى ملف JSON المحدد.",
      confirmText: "استعادة",
      danger: true
    });

    if (!confirmed) {
      e.target.value = "";
      return;
    }

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await restoreEncyclopediaBackup(parsed);
      showToast("تمت استعادة النسخة الاحتياطية بنجاح", "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      e.target.value = "";
    }
  });
}
