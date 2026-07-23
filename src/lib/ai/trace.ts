import { prisma } from "@/lib/prisma";
import type { TraceEntry } from "./types";

/** Accumulates per-stage telemetry during a request; flushed post-response. */
export class PipelineTracer {
  private entries: TraceEntry[] = [];

  constructor(
    private userId: string,
    private conversationId: string | null,
  ) {}

  /** Time an async stage and record the outcome. Rethrows nothing extra. */
  async timed<T>(
    stage: TraceEntry["stage"],
    provider: string,
    fn: () => Promise<T>,
    opts?: { model?: string },
  ): Promise<T> {
    const start = Date.now();
    try {
      const result = await fn();
      this.entries.push({
        stage,
        provider,
        model: opts?.model,
        latencyMs: Date.now() - start,
        ok: true,
      });
      return result;
    } catch (err) {
      this.entries.push({
        stage,
        provider,
        model: opts?.model,
        latencyMs: Date.now() - start,
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 500) : String(err).slice(0, 500),
      });
      throw err;
    }
  }

  add(entry: TraceEntry): void {
    this.entries.push(entry);
  }

  /** Persist all entries. Best-effort — never throws. */
  async flush(): Promise<void> {
    if (this.entries.length === 0) return;
    try {
      await prisma.pipelineTrace.createMany({
        data: this.entries.map((e) => ({
          userId: this.userId,
          conversationId: this.conversationId,
          stage: e.stage,
          provider: e.provider,
          model: e.model,
          latencyMs: e.latencyMs,
          inputTokens: e.inputTokens,
          outputTokens: e.outputTokens,
          ok: e.ok,
          error: e.error,
        })),
      });
    } catch {
      // Telemetry must never break the request.
    }
    this.entries = [];
  }
}
