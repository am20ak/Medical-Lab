import { db, auth, functions } from "../../firebase/firebase-config.js";
import {
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";
import { applyRoleVisibility } from "../../assets/js/auth-guard.js";
import { openConfirmModal, showToast, formatTime12h } from "../../assets/js/ui-helpers.js";

const DEFAULT_ASSISTANTS = [
  {
    id: "default-lab",
    nameAr: "المساعد المخبري العام",
    nameEn: "General Lab AI",
    provider: "gemini",
    model: "gemini-2.5-flash",
    description: "مساعدة في التحاليل، العينات، التيوبات، والأخطاء قبل التحليلية.",
    systemPrompt: "You are a bilingual medical laboratory assistant. Preserve exact English scientific terms."
  },
  {
    id: "default-qc",
    nameAr: "مساعد الجودة والأجهزة",
    nameEn: "QC & Equipment AI",
    provider: "gemini",
    model: "gemini-2.5-flash",
    description: "تشخيص الأعطال، المعايرة، وضبط الجودة الداخلية.",
    systemPrompt: "Focus on analytical QC, calibration, maintenance, and troubleshooting."
  }
];

let unsubAssistants = null;
let unsubChats = null;
let assistants = [...DEFAULT_ASSISTANTS];
let chats = [];
let activeAssistant = DEFAULT_ASSISTANTS[0];
let activeChatId = null;

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderAssistants() {
  const list = document.getElementById("ai-assistants-list");
  if (!list) return;

  list.innerHTML = assistants
    .map((a) => {
      const isSelected = activeAssistant?.id === a.id;
      return `
        <div class="p-2.5 rounded-xl border ${
          isSelected ? "bg-sky-500/20 border-sky-400/50" : "bg-white/5 border-current/10"
        } flex items-center justify-between gap-2">
          <button type="button" data-select-ai="${a.id}" class="text-start flex-1 min-w-0">
            <p class="font-semibold truncate">${escapeHtml(a.nameAr || a.nameEn)}</p>
            <p class="text-[11px] opacity-65 sci-term truncate">${escapeHtml(a.model || a.provider || "")}</p>
          </button>
          ${
            !String(a.id).startsWith("default-")
              ? `
                <div class="flex items-center gap-1 shrink-0" data-admin-only>
                  <button type="button" data-edit-ai="${a.id}" class="px-1.5 py-1 rounded border border-current/20 text-[10px]">تعديل</button>
                  <button type="button" data-del-ai="${a.id}" class="px-1.5 py-1 rounded border border-rose-400/40 text-rose-300 text-[10px]">حذف</button>
                </div>
              `
              : ""
          }
        </div>
      `;
    })
    .join("");

  applyRoleVisibility(list);

  list.querySelectorAll("[data-select-ai]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-select-ai");
      const found = assistants.find((x) => x.id === id);
      if (found) {
        activeAssistant = found;
        updateActiveHeader();
        renderAssistants();
      }
    });
  });

  list.querySelectorAll("[data-edit-ai]").forEach((btn) => {
    btn.addEventListener("click", () => openAssistantModal(btn.getAttribute("data-edit-ai")));
  });

  list.querySelectorAll("[data-del-ai]").forEach((btn) => {
    btn.addEventListener("click", () => deleteAssistant(btn.getAttribute("data-del-ai")));
  });
}

function updateActiveHeader() {
  const titleEl = document.getElementById("ai-active-title");
  const descEl = document.getElementById("ai-active-desc");
  if (titleEl) titleEl.textContent = activeAssistant?.nameAr || activeAssistant?.nameEn || "مساعد AI";
  if (descEl) descEl.textContent = activeAssistant?.description || "";
}

function renderChatsList() {
  const list = document.getElementById("ai-chats-list");
  if (!list) return;

  if (!chats.length) {
    list.innerHTML = `<p class="opacity-70 text-xs">لا توجد محادثات محفوظة بعد.</p>`;
    return;
  }

  list.innerHTML = chats
    .map((c) => {
      const isActive = c.id === activeChatId;
      const title = c.title || c.messages?.[0]?.content?.slice(0, 32) || "محادثة";
      return `
        <button type="button" data-open-chat="${c.id}" class="w-full p-2.5 rounded-xl border text-start ${
          isActive ? "bg-sky-500/20 border-sky-400/50" : "bg-white/5 border-current/10 hover:bg-white/10"
        }">
          <p class="font-semibold truncate">${escapeHtml(title)}</p>
          <p class="text-[10px] opacity-60 mt-0.5">${formatTime12h(c.updatedAt || c.createdAt)}</p>
        </button>
      `;
    })
    .join("");

  list.querySelectorAll("[data-open-chat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeChatId = btn.getAttribute("data-open-chat");
      renderChatsList();
      renderMessages();
    });
  });
}

function renderMessages() {
  const box = document.getElementById("ai-messages-box");
  if (!box) return;

  const chat = chats.find((c) => c.id === activeChatId);
  const messages = chat?.messages || [];

  if (!messages.length) {
    box.innerHTML = `<div class="p-3.5 rounded-xl bg-white/5 border border-current/10 text-xs opacity-80">ابدأ بكتابة سؤالك العلمي أو اختر محادثة سابقة من القائمة.</div>`;
    return;
  }

  box.innerHTML = messages
    .map((m) => {
      const isUser = m.role === "user";
      return `
        <div class="p-3.5 rounded-xl max-w-[88%] ${
          isUser
            ? "bg-sky-600/25 border border-sky-400/40 ms-auto"
            : "bg-white/5 border border-current/15 me-auto"
        }">
          <div class="flex items-center justify-between gap-3 text-[10px] opacity-65 mb-1">
            <span>${isUser ? "أنت" : escapeHtml(m.assistantName || "AI")}</span>
            <span>${formatTime12h(m.timestamp || Date.now())}</span>
          </div>
          <p class="whitespace-pre-line leading-relaxed text-sm">${escapeHtml(m.content || "")}</p>
        </div>
      `;
    })
    .join("");

  box.scrollTop = box.scrollHeight;
}

async function callAiRouter(payload) {
  try {
    const fn = httpsCallable(functions, "askLabAssistant");
    const res = await fn(payload);
    if (res?.data?.reply) return String(res.data.reply);
  } catch (err) {
    console.error("askLabAssistant error:", err);
    showToast(err?.message || "تعذر الاتصال بمساعد الذكاء الاصطناعي", "error");
  }

  return `تم استلام سؤالك ضمن سياق (${payload.contextSection}) عبر المساعد (${payload.assistantName}). اربط Cloud Function باسم askLabAssistant لتفعيل الرد المباشر من النموذج.`;
}

function openAssistantModal(editId = null) {
  const modal = document.getElementById("ai-assistant-modal");
  const titleEl = document.getElementById("ai-assistant-modal-title");
  const form = document.getElementById("ai-assistant-form");
  form.reset();
  document.getElementById("ai-assistant-id").value = "";

  if (editId) {
    const item = assistants.find((a) => a.id === editId);
    if (!item) return;
    titleEl.textContent = "تعديل مساعد AI";
    document.getElementById("ai-assistant-id").value = item.id;
    document.getElementById("ai-name-ar").value = item.nameAr || "";
    document.getElementById("ai-name-en").value = item.nameEn || "";
    document.getElementById("ai-provider").value = item.provider || "";
    document.getElementById("ai-model").value = item.model || "";
    document.getElementById("ai-description").value = item.description || "";
    document.getElementById("ai-system-prompt").value = item.systemPrompt || "";
  } else {
    titleEl.textContent = "إضافة مساعد AI";
  }

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

async function deleteAssistant(id) {
  const confirmed = await openConfirmModal({
    title: "حذف المساعد",
    message: "هل تريد حذف هذا المساعد من القائمة؟",
    danger: true
  });
  if (!confirmed) return;

  try {
    await deleteDoc(doc(db, "ai_assistants", id));
    showToast("تم حذف المساعد", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

export async function initSection() {
  const root = document.getElementById("section-outlet");
  if (root) applyRoleVisibility(root);

  updateActiveHeader();
  renderAssistants();

  const modal = document.getElementById("ai-assistant-modal");
  const closeModal = () => {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  };

  document.getElementById("ai-add-assistant-btn")?.addEventListener("click", () => openAssistantModal());
  document.getElementById("close-ai-assistant-modal")?.addEventListener("click", closeModal);
  document.getElementById("cancel-ai-assistant-form")?.addEventListener("click", closeModal);

  document.getElementById("ai-assistant-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("ai-assistant-id").value;
    const payload = {
      nameAr: document.getElementById("ai-name-ar").value.trim(),
      nameEn: document.getElementById("ai-name-en").value.trim(),
      provider: document.getElementById("ai-provider").value.trim() || "gemini",
      model: document.getElementById("ai-model").value.trim() || "gemini-2.5-flash",
      description: document.getElementById("ai-description").value.trim(),
      systemPrompt: document.getElementById("ai-system-prompt").value.trim(),
      updatedAt: serverTimestamp()
    };

    try {
      if (id) {
        await updateDoc(doc(db, "ai_assistants", id), payload);
        showToast("تم تحديث المساعد", "success");
      } else {
        await addDoc(collection(db, "ai_assistants"), { ...payload, createdAt: serverTimestamp() });
        showToast("تمت إضافة المساعد", "success");
      }
      closeModal();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("ai-new-chat-btn")?.addEventListener("click", () => {
    activeChatId = null;
    renderChatsList();
    renderMessages();
  });

  document.getElementById("ai-delete-chat-btn")?.addEventListener("click", async () => {
    if (!activeChatId) return;
    const confirmed = await openConfirmModal({
      title: "حذف المحادثة",
      message: "هل تريد حذف هذه المحادثة نهائياً؟",
      danger: true
    });
    if (!confirmed) return;

    try {
      await deleteDoc(doc(db, "ai_chats", activeChatId));
      activeChatId = null;
      renderMessages();
      showToast("تم حذف المحادثة", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  document.getElementById("ai-chat-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) return;

    const input = document.getElementById("ai-prompt-input");
    const sendBtn = document.getElementById("ai-send-btn");
    const promptText = input.value.trim();
    if (!promptText) return;

    const contextSection = document.getElementById("ai-context-section")?.value || "general";
    input.value = "";
    sendBtn.disabled = true;

    const existingChat = chats.find((c) => c.id === activeChatId);
    const baseMessages = existingChat?.messages ? [...existingChat.messages] : [];
    const nowIso = new Date().toISOString();

    baseMessages.push({
      role: "user",
      content: promptText,
      contextSection,
      timestamp: nowIso
    });

    const replyText = await callAiRouter({
      prompt: promptText,
      contextSection,
      assistantId: activeAssistant.id,
      assistantName: activeAssistant.nameEn || activeAssistant.nameAr,
      systemPrompt: activeAssistant.systemPrompt || "",
      model: activeAssistant.model || "gemini-2.5-flash"
    });

    baseMessages.push({
      role: "assistant",
      assistantName: activeAssistant.nameAr || activeAssistant.nameEn,
      content: replyText,
      timestamp: new Date().toISOString()
    });

    try {
      if (activeChatId) {
        await updateDoc(doc(db, "ai_chats", activeChatId), {
          messages: baseMessages,
          assistantId: activeAssistant.id,
          updatedAt: serverTimestamp()
        });
      } else {
        const ref = await addDoc(collection(db, "ai_chats"), {
          userId: user.uid,
          title: promptText.slice(0, 48),
          assistantId: activeAssistant.id,
          messages: baseMessages,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        activeChatId = ref.id;
      }
      renderMessages();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      sendBtn.disabled = false;
    }
  });

  if (unsubAssistants) unsubAssistants();
  unsubAssistants = onSnapshot(
    query(collection(db, "ai_assistants"), orderBy("createdAt", "asc")),
    (snap) => {
      const custom = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      assistants = [...DEFAULT_ASSISTANTS, ...custom];
      if (!assistants.some((a) => a.id === activeAssistant?.id)) {
        activeAssistant = assistants[0];
      }
      updateActiveHeader();
      renderAssistants();
    },
    () => {
      renderAssistants();
    }
  );

  const user = auth.currentUser;
  if (unsubChats) unsubChats();
  if (user) {
    const qChats = query(collection(db, "ai_chats"), where("userId", "==", user.uid));
    unsubChats = onSnapshot(qChats, (snap) => {
      chats = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
      renderChatsList();
      renderMessages();
    });
  }
}
