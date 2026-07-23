import OpenAI from "openai";
import { aiConfig } from "../config";

let client: OpenAI | null = null;

export function getOpenAI(): OpenAI | null {
  if (!aiConfig.has.openai) return null;
  client ??= new OpenAI({ apiKey: aiConfig.keys.openai });
  return client;
}
