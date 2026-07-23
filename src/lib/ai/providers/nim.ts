import OpenAI from "openai";
import { aiConfig } from "../config";
import { createLimitedFetch } from "../nim-limiter";

let client: OpenAI | null = null;

/**
 * NVIDIA NIM — single OpenAI-compatible endpoint for every NIM model
 * (llama router, deepseek context, nemotron agents, nv-embed embeddings).
 * All requests share one rate-limited fetch (free tier ≈ 40 RPM per key).
 */
export function getNim(): OpenAI | null {
  if (!aiConfig.has.nvidia) return null;
  client ??= new OpenAI({
    apiKey: aiConfig.keys.nvidia,
    baseURL: aiConfig.nim.baseUrl,
    fetch: createLimitedFetch(aiConfig.nim.rateLimitRpm),
    maxRetries: 0, // the limiter owns 429 retries; don't double-retry
  });
  return client;
}
