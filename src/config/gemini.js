import { GoogleGenAI } from "@google/genai";

let gemini;

export function getGemini() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured");
  }
  gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return gemini;
}

// Tried in order. The second one takes over when the first is overloaded or has
// reached its request limit.
export function getGeminiModels() {
  const preferred = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  return [...new Set([preferred, "gemini-3.8-flash"])];
}
