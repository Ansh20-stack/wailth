import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import type { AgentKey } from "./types";

const env = (key: string) => process.env[key]?.trim() || undefined;

// ─── models.yaml ──────────────────────────────────────────────────────────────

interface ModelProfile {
  router: string;
  router_fallback?: string;
  grounding: string;
  context: string;
  memory: string;
  embedding: string;
  synthesis_override?: string;
  synthesis_fallbacks?: string[];
  agents: Record<AgentKey, string>;
  base_url?: string;
  rate_limit_rpm?: number;
}

interface ModelsYaml {
  default?: Partial<ModelProfile>;
  nim?: Partial<ModelProfile>;
}

/** Hardcoded fallbacks — used when models.yaml is missing or a key is absent. */
const BUILTIN: { default: ModelProfile; nim: ModelProfile } = {
  default: {
    router: "gemini-2.5-flash-lite",
    router_fallback: "claude-haiku-4-5",
    grounding: "sonar-pro",
    context: "gpt-4.1",
    memory: "gpt-4.1-mini",
    embedding: "text-embedding-3-small",
    agents: {
      forecasting: "claude-opus-4-8",
      investment: "claude-opus-4-8",
      spending: "claude-opus-4-8",
      general: "claude-opus-4-8",
    },
  },
  nim: {
    base_url: "https://integrate.api.nvidia.com/v1",
    rate_limit_rpm: 40,
    router: "deepseek-ai/deepseek-v4-flash",
    grounding: "tavily",
    context: "deepseek-ai/deepseek-v4-flash",
    memory: "deepseek-ai/deepseek-v4-flash",
    embedding: "nvidia/nv-embed-v1",
    synthesis_override: "minimaxai/minimax-m2.7",
    synthesis_fallbacks: [
      "nvidia/llama-3.3-nemotron-super-49b-v1",
      "meta/llama-3.3-70b-instruct",
    ],
    agents: {
      forecasting: "deepseek-ai/deepseek-v4-flash",
      investment: "deepseek-ai/deepseek-v4-flash",
      spending: "deepseek-ai/deepseek-v4-flash",
      general: "deepseek-ai/deepseek-v4-flash",
    },
  },
};

function loadYaml(): ModelsYaml {
  try {
    return parseYaml(readFileSync(join(process.cwd(), "models.yaml"), "utf8")) ?? {};
  } catch {
    return {};
  }
}

const NIM_MODE = env("NIM_MODE") === "true";

const yaml = loadYaml();
const profileKey = NIM_MODE ? "nim" : "default";
const fromYaml = yaml[profileKey] ?? {};
const builtin = BUILTIN[profileKey];

/** Resolution order: AI_*_MODEL env var → models.yaml profile → builtin. */
const profile: ModelProfile = {
  router: env("AI_ROUTER_MODEL") ?? fromYaml.router ?? builtin.router,
  router_fallback:
    env("AI_ROUTER_FALLBACK_MODEL") ?? fromYaml.router_fallback ?? builtin.router_fallback,
  grounding: env("AI_GROUNDING_MODEL") ?? fromYaml.grounding ?? builtin.grounding,
  context: env("AI_CONTEXT_MODEL") ?? fromYaml.context ?? builtin.context,
  memory: env("AI_MEMORY_MODEL") ?? fromYaml.memory ?? builtin.memory,
  embedding: env("AI_EMBEDDING_MODEL") ?? fromYaml.embedding ?? builtin.embedding,
  synthesis_override: env("AI_SYNTHESIS_MODEL") ?? fromYaml.synthesis_override ?? builtin.synthesis_override,
  synthesis_fallbacks: fromYaml.synthesis_fallbacks ?? builtin.synthesis_fallbacks,
  agents: {
    forecasting: fromYaml.agents?.forecasting ?? builtin.agents.forecasting,
    investment: fromYaml.agents?.investment ?? builtin.agents.investment,
    spending: fromYaml.agents?.spending ?? builtin.agents.spending,
    general: fromYaml.agents?.general ?? builtin.agents.general,
  },
  base_url: fromYaml.base_url ?? builtin.base_url,
  rate_limit_rpm: fromYaml.rate_limit_rpm ?? builtin.rate_limit_rpm,
};

/** Model for an agent's synthesis loop; AI_SYNTHESIS_MODEL env overrides all agents. */
function agentModel(agent: AgentKey): string {
  return env("AI_SYNTHESIS_MODEL") ?? profile.agents[agent];
}

// ─── Public config ────────────────────────────────────────────────────────────

export const aiConfig = {
  /** true → all LLM stages run on NVIDIA NIM's OpenAI-compatible endpoint. */
  nimMode: NIM_MODE,
  nim: {
    baseUrl: profile.base_url ?? BUILTIN.nim.base_url!,
    rateLimitRpm: profile.rate_limit_rpm ?? 40,
  },
  models: {
    router: profile.router,
    routerFallback: profile.router_fallback ?? BUILTIN.default.router_fallback!,
    grounding: profile.grounding,
    context: profile.context,
    memory: profile.memory,
    embedding: profile.embedding,
    /** Kept for trace labels / harnesses; per-agent value is authoritative. */
    synthesis: agentModel("general"),
    /** Capacity fallbacks for synthesis when a NIM worker pool is exhausted. */
    synthesisFallbacks: profile.synthesis_fallbacks ?? [],
    agents: profile.agents,
  },
  agentModel,
  keys: {
    anthropic: env("ANTHROPIC_API_KEY"),
    gemini: env("GEMINI_API_KEY"),
    perplexity: env("PERPLEXITY_API_KEY"),
    openai: env("OPENAI_API_KEY"),
    nvidia: env("NVIDIA_API_KEY"),
    tavily: env("TAVILY_API_KEY"),
  },
  /** A missing optional key is a configuration state, not an error. */
  has: {
    anthropic: Boolean(env("ANTHROPIC_API_KEY")),
    gemini: Boolean(env("GEMINI_API_KEY")),
    perplexity: Boolean(env("PERPLEXITY_API_KEY")),
    openai: Boolean(env("OPENAI_API_KEY")),
    nvidia: Boolean(env("NVIDIA_API_KEY")),
    tavily: Boolean(env("TAVILY_API_KEY")),
  },
  /** The synthesis stage's hard requirement, mode-aware. */
  synthesisReady(): boolean {
    return NIM_MODE ? this.has.nvidia : this.has.anthropic;
  },
  /** Can the RAG/embedding stage run in the current mode? */
  embeddingsReady(): boolean {
    return NIM_MODE ? this.has.nvidia : this.has.openai;
  },
} as const;
