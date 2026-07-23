import OpenAI from "openai";
import { aiConfig } from "../config";

let client: OpenAI | null = null;

/** Perplexity exposes an OpenAI-compatible chat completions API. */
export function getPerplexity(): OpenAI | null {
  if (!aiConfig.has.perplexity) return null;
  client ??= new OpenAI({
    apiKey: aiConfig.keys.perplexity,
    baseURL: "https://api.perplexity.ai",
  });
  return client;
}
