import Anthropic from "@anthropic-ai/sdk";
import type OpenAI from "openai";
import { aiConfig } from "./config";
import { getAnthropic } from "./providers/anthropic";
import { getNim } from "./providers/nim";
import { AGENTS } from "./agents";
import { executeTool, toolsFor } from "./tools";
import { buildViz } from "./viz";
import type { AgentKey, HistoryMessage, StreamEvent, ToolCallSummary, VizPayload } from "./types";

const MAX_TOOL_ITERATIONS = 8;

export interface SynthesisResult {
  text: string;
  toolCalls: ToolCallSummary[];
  /** Chart payloads auto-built from tool results (deduped/capped by caller). */
  vizzes: VizPayload[];
  /** JSON strings of successful tool results — the linter's "legitimate numbers" haystack. */
  toolOutputs: string[];
  usage: { inputTokens: number; outputTokens: number; cacheReadTokens: number };
}

/**
 * Synthesis stage: streaming tool-use loop, one call per turn per agent.
 * Dispatches by mode — the public signature and StreamEvent/SynthesisResult
 * output are identical on both paths:
 *   default → Anthropic (claude-opus-4-8, prompt-cached, adaptive thinking)
 *   NIM     → per-agent NIM model via the OpenAI-compatible endpoint
 *
 * The context pack rides in the FIRST user turn on both paths.
 */
export async function* runSynthesis(
  agentKey: AgentKey,
  contextPack: string,
  history: HistoryMessage[],
  userMessage: string,
  userId: string,
  signal?: AbortSignal,
): AsyncGenerator<StreamEvent, SynthesisResult> {
  if (aiConfig.nimMode) {
    return yield* runNimSynthesis(agentKey, contextPack, history, userMessage, userId, signal);
  }
  return yield* runAnthropicSynthesis(agentKey, contextPack, history, userMessage, userId, signal);
}

// ─── Anthropic path (default mode) — unchanged behavior ──────────────────────

async function* runAnthropicSynthesis(
  agentKey: AgentKey,
  contextPack: string,
  history: HistoryMessage[],
  userMessage: string,
  userId: string,
  signal?: AbortSignal,
): AsyncGenerator<StreamEvent, SynthesisResult> {
  const anthropic = getAnthropic();
  if (!anthropic) throw new Error("ANTHROPIC_API_KEY is not configured");

  const agent = AGENTS[agentKey];
  const tools = toolsFor(agentKey);

  const messages: Anthropic.MessageParam[] = [
    // Context pack + question as the latest user turn, prior turns verbatim.
    ...history.map((m): Anthropic.MessageParam => ({ role: m.role, content: m.content })),
    { role: "user", content: `${contextPack}\n\n<question>\n${userMessage}\n</question>` },
  ];

  const toolCalls: ToolCallSummary[] = [];
  const vizzes: VizPayload[] = [];
  const toolOutputs: string[] = [];
  let fullText = "";
  let inputTokens = 0;
  let outputTokens = 0;
  let cacheReadTokens = 0;

  for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration++) {
    const stream = anthropic.messages.stream(
      {
        model: aiConfig.agentModel(agentKey),
        max_tokens: 8000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high" },
        system: [
          {
            type: "text",
            text: agent.systemPrompt,
            cache_control: { type: "ephemeral" },
          },
        ],
        tools,
        messages,
      },
      { signal },
    );

    // Forward text deltas as they arrive.
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        fullText += event.delta.text;
        yield { type: "text", delta: event.delta.text };
      }
    }

    const response = await stream.finalMessage();
    inputTokens += response.usage.input_tokens;
    outputTokens += response.usage.output_tokens;
    cacheReadTokens += response.usage.cache_read_input_tokens ?? 0;

    if (response.stop_reason === "pause_turn") {
      // Server-side loop paused — re-send to resume.
      messages.push({ role: "assistant", content: response.content });
      continue;
    }

    if (response.stop_reason !== "tool_use") break;

    // Execute ALL tool_use blocks in parallel; echo assistant content verbatim
    // (thinking blocks included), then ONE user message with ALL tool_results.
    const toolUses = response.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
    );
    messages.push({ role: "assistant", content: response.content });

    for (const tu of toolUses) yield { type: "tool", name: tu.name, phase: "start" };

    const succeeded: { name: string; result: unknown }[] = [];
    const results = await Promise.all(
      toolUses.map(async (tu): Promise<Anthropic.ToolResultBlockParam> => {
        try {
          const result = await executeTool(tu.name, tu.input, userId);
          toolCalls.push({ name: tu.name, input: tu.input, ok: true });
          succeeded.push({ name: tu.name, result });
          const json = JSON.stringify(result);
          toolOutputs.push(json);
          return {
            type: "tool_result",
            tool_use_id: tu.id,
            content: json,
          };
        } catch (err) {
          toolCalls.push({ name: tu.name, input: tu.input, ok: false });
          return {
            type: "tool_result",
            tool_use_id: tu.id,
            content: `Error: ${err instanceof Error ? err.message : "tool failed"}`,
            is_error: true,
          };
        }
      }),
    );

    for (const tu of toolUses) yield { type: "tool", name: tu.name, phase: "end" };
    for (const s of succeeded) {
      const viz = buildViz(s.name, s.result);
      if (viz) {
        vizzes.push(viz);
        yield { type: "viz", viz };
      }
    }

    messages.push({ role: "user", content: results });
  }

  return {
    text: fullText,
    toolCalls,
    vizzes,
    toolOutputs,
    usage: { inputTokens, outputTokens, cacheReadTokens },
  };
}

// ─── NIM path (OpenAI-compatible function calling) ────────────────────────────

/** Anthropic tool schema → OpenAI function-calling tool. Mechanical mapping. */
export function toOpenAITool(tool: Anthropic.Tool): OpenAI.ChatCompletionFunctionTool {
  return {
    type: "function",
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.input_schema as Record<string, unknown>,
    },
  };
}

interface PendingToolCall {
  id: string;
  name: string;
  args: string;
}

async function* runNimSynthesis(
  agentKey: AgentKey,
  contextPack: string,
  history: HistoryMessage[],
  userMessage: string,
  userId: string,
  signal?: AbortSignal,
): AsyncGenerator<StreamEvent, SynthesisResult> {
  const nim = getNim();
  if (!nim) throw new Error("NVIDIA_API_KEY is not configured (NIM_MODE=true)");

  const agent = AGENTS[agentKey];
  // Capacity fallback chain: the agent's model first, then alternates whose
  // worker pools saturate independently on the free tier.
  const modelChain = [
    aiConfig.agentModel(agentKey),
    ...aiConfig.models.synthesisFallbacks.filter((m) => m !== aiConfig.agentModel(agentKey)),
  ];
  let modelIndex = 0;
  let model = modelChain[0];
  const tools = toolsFor(agentKey).map(toOpenAITool);

  // Open-weight function-calling needs firmer guardrails than Claude's:
  // argument-less tool calls, hand-done arithmetic after a tool error, and
  // user-facing narration of retries are all observed failure modes.
  // Nemotron additionally corrupts PARALLEL tool-call argument streams, so it
  // alone is restricted to one call at a time; other models are told to batch
  // independent fetches — each serialized round costs a full model round-trip
  // plus rate-limiter budget, which is the biggest latency lever we have.
  // Model-dependent (recomputed when the capacity chain rolls to a fallback):
  // Nemotron also toggles reasoning via a system-prompt directive — with
  // thinking left on it intermittently returns dud completions.
  const systemFor = (m: string): string => {
    const nemotron = m.includes("nemotron");
    return (
      (nemotron ? "detailed thinking off\n\n" : "") +
      agent.systemPrompt +
      `

Tool-calling discipline (strict):
- ${
        nemotron
          ? "Call ONE tool at a time, always with ALL of its required arguments filled in."
          : "When you need several independent pieces of data, request ALL of those tools together in a single turn. Always fill in ALL required arguments."
      }
- Emit no text while gathering data — no commentary between tool calls. Write your full answer once, after the final tool result.
- If a tool returns an error, correct the arguments and call it again. Never mention tool errors, formatting problems, or retries in your reply — the user must never see that plumbing.
- Never do arithmetic by hand that a tool can compute (projections, tax math). Tool results are the only numbers you may present.`
    );
  };

  const messages: OpenAI.ChatCompletionMessageParam[] = [
    // No prompt caching on NIM — the system prompt is an ordinary message.
    { role: "system", content: systemFor(model) },
    ...history.map(
      (m): OpenAI.ChatCompletionMessageParam => ({ role: m.role, content: m.content }),
    ),
    { role: "user", content: `${contextPack}\n\n<question>\n${userMessage}\n</question>` },
  ];

  const toolCalls: ToolCallSummary[] = [];
  const vizzes: VizPayload[] = [];
  const toolOutputs: string[] = [];
  let fullText = "";
  let inputTokens = 0;
  let outputTokens = 0;
  let dudRetries = 0;
  // Pre-tool narration is buffered + dropped (models narrate no matter what
  // the prompt says). But once a tool round has completed, the next text is
  // almost always the final answer — stream it live so a slow model shows
  // progress instead of a minutes-long "Thinking…" followed by a wall of text.
  let completedToolRound = false;

  for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration++) {
    // Accumulate streamed content + tool_call deltas for this iteration.
    let iterationText = "";
    let streamedLive = false;
    const pending = new Map<number, PendingToolCall>();
    let finishReason: string | null = null;

    // NIM can fail AFTER the stream opens (HTTP 200, then an in-stream
    // "ResourceExhausted: Worker local total request limit reached" error
    // that the SDK throws mid-consumption). The HTTP-level limiter can't see
    // those — retry the whole request here, unless text already reached the
    // user (a retry would regenerate different text) or the client aborted.
    for (let attempt = 0; ; attempt++) {
      iterationText = "";
      streamedLive = false;
      pending.clear();
      finishReason = null;
      try {
        const stream = await nim.chat.completions.create(
          {
            model,
            // Matches the Anthropic path's budget; 4096 caused truncation.
            max_tokens: 8192,
            // Open-weight defaults (~0.7+) amplify run-to-run variance in
            // formatting discipline and tool selection; financial advice
            // wants consistency over creativity.
            temperature: 0.2,
            stream: true,
            stream_options: { include_usage: true },
            tools,
            tool_choice: "auto",
            // Nemotron corrupts parallel argument streams → serialize it (the
            // args-sanitization below is the backstop). Other models batch
            // independent fetches in one round — the biggest latency win.
            parallel_tool_calls: !model.includes("nemotron"),
            messages,
          },
          { signal },
        );

        for await (const chunk of stream) {
          const usage = chunk.usage;
          if (usage) {
            inputTokens += usage.prompt_tokens ?? 0;
            outputTokens += usage.completion_tokens ?? 0;
          }
          const choice = chunk.choices?.[0];
          if (!choice) continue;
          if (choice.finish_reason) finishReason = choice.finish_reason;

          const delta = choice.delta;
          if (delta?.content) {
            iterationText += delta.content;
            // Before any tool round: buffer (likely narration; dropped below
            // if this turns into a tool round). After a tool round: stream
            // live — it's the answer being written.
            if (completedToolRound) {
              streamedLive = true;
              fullText += delta.content;
              yield { type: "text", delta: delta.content };
            }
          }
          for (const tc of delta?.tool_calls ?? []) {
            const slot = pending.get(tc.index) ?? { id: "", name: "", args: "" };
            if (tc.id) slot.id = tc.id;
            if (tc.function?.name) slot.name += tc.function.name;
            if (tc.function?.arguments) slot.args += tc.function.arguments;
            pending.set(tc.index, slot);
          }
        }
        break; // stream consumed cleanly
      } catch (err) {
        // Never retry after text reached the user (a regeneration would
        // produce different text) or when the client walked away.
        if (signal?.aborted || streamedLive) throw err;
        const msg = err instanceof Error ? err.message : String(err);
        if (attempt >= 2) {
          // This model's worker pool looks exhausted — roll the capacity
          // chain to the next model instead of failing the whole turn.
          if (modelIndex < modelChain.length - 1) {
            modelIndex++;
            model = modelChain[modelIndex];
            messages[0] = { role: "system", content: systemFor(model) };
            console.warn(`[synthesis:nim] ${msg.slice(0, 80)} — falling back to ${model}`);
            attempt = -1; // restart the retry budget for the new model
            continue;
          }
          throw err;
        }
        console.warn(`[synthesis:nim] stream failed (${msg.slice(0, 80)}); retry ${attempt + 1}/2`);
        await new Promise((r) => setTimeout(r, 3_000 * 3 ** attempt));
      }
    }

    const calls = [...pending.values()].filter((c) => c.name);

    // Sporadic NIM failure mode: a completion "finishes" (stop) with zero
    // content AND zero tool calls. Accepting it would end the turn with an
    // empty answer — retry, then roll the capacity chain like stream errors do.
    if (!iterationText.trim() && calls.length === 0 && !fullText.trim()) {
      if (dudRetries < 2) {
        dudRetries++;
        console.warn(`[synthesis:nim] empty completion (finish=${finishReason}); retry ${dudRetries}/2`);
        continue;
      }
      if (modelIndex < modelChain.length - 1) {
        modelIndex++;
        model = modelChain[modelIndex];
        messages[0] = { role: "system", content: systemFor(model) };
        dudRetries = 0;
        console.warn(`[synthesis:nim] persistent empty completions — falling back to ${model}`);
        continue;
      }
      throw new Error(`NIM model ${model} returned empty completions ${dudRetries + 1} times in a row`);
    }

    if (finishReason !== "tool_calls" || calls.length === 0) {
      // Final answer iteration — flush any text that wasn't streamed live.
      if (iterationText && !streamedLive) {
        fullText += iterationText;
        yield { type: "text", delta: iterationText };
      }
      break;
    }
    // Tool round: iterationText (if any) is narration — dropped from the
    // user-facing answer, but still echoed back to the model below as the
    // assistant turn's content so its own reasoning chain stays intact.

    // Some NIM-hosted models mis-attribute streamed argument-token deltas
    // across parallel tool calls, producing malformed JSON fragments (e.g.
    // `"}` instead of `{...}`). Echoing that straight back as
    // function.arguments causes NIM's OWN server to reject the next request
    // with a 400 ("Unterminated string..."), silently killing the whole
    // exchange. Sanitize to "{}" here — the execution try/catch below then
    // reports a normal, recoverable zod "missing required field" tool error
    // instead of a hard API-level crash.
    const safeArgs = (raw: string): string => {
      if (!raw) return "{}";
      try {
        JSON.parse(raw);
        return raw;
      } catch {
        return "{}";
      }
    };

    // Echo the assistant turn (content + tool_calls), then one tool message
    // per call — the OpenAI-compat equivalent of Anthropic's tool_result turn.
    messages.push({
      role: "assistant",
      content: iterationText || null,
      tool_calls: calls.map((c) => ({
        id: c.id || `call_${iteration}_${c.name}`,
        type: "function" as const,
        function: { name: c.name, arguments: safeArgs(c.args) },
      })),
    });

    for (const c of calls) yield { type: "tool", name: c.name, phase: "start" };

    const succeeded: { name: string; result: unknown }[] = [];
    const results = await Promise.all(
      calls.map(async (c): Promise<OpenAI.ChatCompletionToolMessageParam> => {
        const callId = c.id || `call_${iteration}_${c.name}`;
        try {
          const input: unknown = JSON.parse(safeArgs(c.args));
          const result = await executeTool(c.name, input, userId);
          toolCalls.push({ name: c.name, input, ok: true });
          succeeded.push({ name: c.name, result });
          const json = JSON.stringify(result);
          toolOutputs.push(json);
          return { role: "tool", tool_call_id: callId, content: json };
        } catch (err) {
          toolCalls.push({ name: c.name, input: c.args, ok: false });
          return {
            role: "tool",
            tool_call_id: callId,
            // Explicit retry nudge: without it, open-weight models tend to
            // fall back to hand-done arithmetic (often wrong) instead of
            // re-calling the tool with corrected arguments.
            content: `Error: ${err instanceof Error ? err.message : "tool failed"}\nCorrect this and try again (right tool name, all required arguments — derive missing values from data you already have, e.g. annualExpenses = monthly expenses × 12). Do not compute this by hand. NEVER tell the user about tool errors, "technical issues", or unavailable tools, never suggest external calculators, and never ask the user to provide numbers.`,
          };
        }
      }),
    );

    for (const c of calls) yield { type: "tool", name: c.name, phase: "end" };
    for (const s of succeeded) {
      const viz = buildViz(s.name, s.result);
      if (viz) {
        vizzes.push(viz);
        yield { type: "viz", viz };
      }
    }

    messages.push(...results);
    completedToolRound = true;
  }

  // Open-weight models on the tool-use loop sometimes exhaust every iteration
  // still requesting tools, or terminate with an empty final turn, without
  // ever writing the user-facing answer. If real tool data was gathered,
  // force one last text-only turn (no tools) so that data doesn't go to waste
  // and the user isn't left with silence.
  if (!fullText.trim() && toolCalls.length > 0) {
    messages.push({
      role: "user",
      content:
        "Using the tool results already gathered above, write your final answer now. Do not call any more tools.",
    });
    const finalStream = await nim.chat.completions.create(
      {
        model,
        max_tokens: 8192,
        stream: true,
        stream_options: { include_usage: true },
        tool_choice: "none",
        messages,
      },
      { signal },
    );
    for await (const chunk of finalStream) {
      const usage = chunk.usage;
      if (usage) {
        inputTokens += usage.prompt_tokens ?? 0;
        outputTokens += usage.completion_tokens ?? 0;
      }
      const delta = chunk.choices?.[0]?.delta;
      if (delta?.content) {
        fullText += delta.content;
        yield { type: "text", delta: delta.content };
      }
    }
  }

  return {
    text: fullText,
    toolCalls,
    vizzes,
    toolOutputs,
    usage: { inputTokens, outputTokens, cacheReadTokens: 0 },
  };
}
