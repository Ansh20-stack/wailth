import { GoogleGenAI } from "@google/genai";
import { aiConfig } from "../config";

let client: GoogleGenAI | null = null;

export function getGemini(): GoogleGenAI | null {
  if (!aiConfig.has.gemini) return null;
  client ??= new GoogleGenAI({ apiKey: aiConfig.keys.gemini });
  return client;
}
