/**
 * Shared rate-limit queue for NVIDIA NIM's free tier (~40 RPM per key).
 * All NIM traffic (chat + embeddings, every stage, every agent) funnels
 * through one sliding-window limiter: bursts are allowed up to the RPM
 * budget within the window (a chat turn's 4-8 calls go through immediately),
 * and only once the window is saturated do callers queue for the oldest
 * slot to expire. 429s retry with exponential backoff honoring Retry-After.
 *
 * Exposed as a fetch wrapper so it can be handed to the OpenAI SDK client
 * (`fetch: limitedFetch`) and cover every request uniformly.
 */

const MAX_RETRIES = 4;

/**
 * Free-tier NIM sheds load two ways: 429 (per-key rate limit) and 503
 * "ResourceExhausted: All workers are busy, please retry later" (shared
 * capacity). Both are explicitly retryable.
 */
function isRetryable(status: number): boolean {
  return status === 429 || status === 503;
}

/** Sliding-window slot reservation: at most `limit` starts per `windowMs`. */
class SlidingWindowQueue {
  private starts: number[] = [];
  private tail: Promise<void> = Promise.resolve();

  constructor(
    private limit: number,
    private windowMs: number,
  ) {}

  /** Resolve when this caller may start a request. FIFO. */
  acquire(): Promise<void> {
    const turn = this.tail.then(async () => {
      const now = Date.now();
      this.starts = this.starts.filter((t) => t > now - this.windowMs);
      if (this.starts.length >= this.limit) {
        const wait = this.starts[0] + this.windowMs - now;
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        const after = Date.now();
        this.starts = this.starts.filter((t) => t > after - this.windowMs);
      }
      this.starts.push(Date.now());
    });
    // Queue survives rejections (there are none, but be safe).
    this.tail = turn.catch(() => {});
    return turn;
  }
}

function retryDelayMs(res: Response, attempt: number): number {
  const header = res.headers.get("retry-after");
  const fromHeader = header ? Number(header) * 1000 : NaN;
  if (Number.isFinite(fromHeader) && fromHeader > 0) return Math.min(fromHeader, 60_000);
  return Math.min(2_000 * 2 ** attempt, 30_000); // 2s, 4s, 8s
}

/**
 * Build a rate-limited fetch for a given RPM budget.
 * `windowMs` is configurable for tests; production uses the default minute.
 * Non-429 responses (including other errors) pass through untouched —
 * the SDK's own error handling stays in charge.
 */
export function createLimitedFetch(rpm: number, windowMs = 60_000): typeof fetch {
  const queue = new SlidingWindowQueue(Math.max(1, rpm), windowMs);

  return async function limitedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      await queue.acquire();
      const res = await fetch(input, init);
      if (!isRetryable(res.status) || attempt >= MAX_RETRIES) return res;
      const delay = retryDelayMs(res, attempt);
      // Drain the body so the connection can be reused, then back off.
      await res.body?.cancel().catch(() => {});
      await new Promise((r) => setTimeout(r, delay));
    }
  };
}
