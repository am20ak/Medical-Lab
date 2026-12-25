import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { GoogleGenAI } from "@google/genai";

const geminiApiKey = defineSecret("GEMINI_API_KEY");

export const askLabAssistant = onCall(
  {
    region: "us-central1",
    secrets: [geminiApiKey],
    cors: true
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "يجب تسجيل الدخول أولاً.");
    }

    const {
      prompt,
      contextSection = "general",
      assistantName = "General Lab AI",
      systemPrompt = "",
      model = "gemini-2.5-flash"
    } = request.data || {};

    if (!prompt || typeof prompt !== "string") {
      throw new HttpsError("invalid-argument", "النص المطلوب (prompt) غير صالح.");
    }

    const ai = new GoogleGenAI({ apiKey: geminiApiKey.value() });

    const instructions = [
      systemPrompt || "You are a bilingual medical laboratory assistant. Preserve exact English scientific terms.",
      `Active assistant: ${assistantName}`,
      `Context section: ${contextSection}`
    ].join("\n");

    const response = await ai.models.generateContent({
      model: model || "gemini-2.5-flash",
      contents: prompt,
      config: {
        systemInstruction: instructions
      }
    });

    return {
      reply: response.text || "لم يتم استلام رد نصي من النموذج."
    };
  }
);
