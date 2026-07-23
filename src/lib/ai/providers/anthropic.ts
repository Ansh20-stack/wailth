import Anthropic from "@anthropic-ai/sdk";
import { aiConfig } from "../config";

let client: Anthropic | null = null;

/** Anthropic is the one hard requirement of the pipeline. */
export function getAnthropic(): Anthropic | null {
  if (!aiConfig.has.anthropic) return null;
  client ??= new Anthropic({ apiKey: aiConfig.keys.anthropic });
  return client;
}
