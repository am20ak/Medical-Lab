const DICTIONARY = {
  ar: {
    appName: "موسوعة المختبرات الطبية",
    loginTitle: "تسجيل الدخول إلى الموسوعة",
    loginSubtitle: "حسابات مفعّلة من قبل الإدارة",
    emailLabel: "البريد الإلكتروني",
    passwordLabel: "كلمة المرور",
    loginBtn: "دخول",
    forgotPassword: "نسيت كلمة المرور؟",
    logoutBtn: "تسجيل الخروج",
    disabledAccount: "هذا الحساب غير مفعّل أو موقوف حالياً. تواصل مع مدير النظام.",
    searchPlaceholder: "ابحث عن تحليل، جهاز، تيوب، عينة، أو مصطلح...",
    adminBadge: "مدير",
    userBadge: "مستخدم",
    confirmDeleteTitle: "تأكيد النقل إلى سلة المحذوفات",
    confirmDeleteText: "سيتم نقل العنصر إلى سلة المحذوفات ويمكن استعادته لاحقاً.",
    confirmBtn: "تأكيد",
    cancelBtn: "إلغاء",
    sections: {
      dashboard: "لوحة التحكم",
      specimens: "سحب العينات",
      tubes: "التيوبات والحاويات",
      "manual-tools": "الأدوات اليدوية",
      equipment: "الأجهزة المختبرية",
      tests: "التحاليل المختبرية",
      safety: "السلامة والتعقيم",
      notes: "ملاحظاتي",
      favorites: "المفضلة",
      notifications: "الإشعارات",
      "ai-assistants": "مساعدو الذكاء الاصطناعي",
      "recycle-bin": "سلة المحذوفات",
      "activity-log": "سجل النشاطات",
      settings: "الإعدادات"
    }
  },
  en: {
    appName: "Medical Laboratory Encyclopedia",
    loginTitle: "Sign In to Encyclopedia",
    loginSubtitle: "Accounts provisioned by administrator",
    emailLabel: "Email Address",
    passwordLabel: "Password",
    loginBtn: "Sign In",
    forgotPassword: "Forgot password?",
    logoutBtn: "Sign Out",
    disabledAccount: "This account is inactive or disabled. Contact the administrator.",
    searchPlaceholder: "Search tests, equipment, tubes, specimens, or terms...",
    adminBadge: "Admin",
    userBadge: "User",
    confirmDeleteTitle: "Confirm Move to Recycle Bin",
    confirmDeleteText: "The item will be moved to Recycle Bin and can be restored later.",
    confirmBtn: "Confirm",
    cancelBtn: "Cancel",
    sections: {
      dashboard: "Dashboard",
      specimens: "Specimen Collection",
      tubes: "Tubes & Containers",
      "manual-tools": "Manual Tools",
      equipment: "Laboratory Equipment",
      tests: "Laboratory Tests",
      safety: "Safety & Sterilization",
      notes: "My Notes",
      favorites: "Favorites",
      notifications: "Notifications",
      "ai-assistants": "AI Assistants",
      "recycle-bin": "Recycle Bin",
      "activity-log": "Activity Log",
      settings: "Settings"
    }
  }
};

let currentLang = localStorage.getItem("medlab_lang") || "ar";

export function getLang() {
  return currentLang;
}

export function t(key) {
  const parts = key.split(".");
  let val = DICTIONARY[currentLang] || DICTIONARY.ar;
  for (const p of parts) {
    val = val?.[p];
  }
  return val ?? key;
}

export function applyLanguage(lang = "ar") {
  currentLang = lang === "en" ? "en" : "ar";
  try {
    localStorage.setItem("medlab_lang", currentLang);
  } catch {
    // Ignore storage errors
  }
  document.documentElement.lang = currentLang;
  document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    el.textContent = t(key);
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    el.setAttribute("placeholder", t(key));
  });

  document.dispatchEvent(new CustomEvent("medlab:lang-changed", { detail: { lang: currentLang } }));
}
