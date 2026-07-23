/**
 * Per-user request limits for the advisor endpoint. A single chat turn fans
 * out to many upstream LLM calls (router, context, synthesis, per-tool rounds,
 * possible revise pass), so an unthrottled /api/chat can drain an NVIDIA or
 * Anthropic quota — or run up a bill — from one script. Keyed on the
 * authenticated user id (not IP: survives NAT, can't be spoofed).
 *
 * In-memory + best-effort: correct for a single-instance dev/self-host
 * deployment. A multi-instance production deployment should back this with
 * Redis (same interface), but in-memory is the right dependency-free default
 * for where this app is now.
 */

interface Bucket {
  /** Start timestamps within the sliding window. */
  hits: number[];
  /** How many turns are mid-flight right now. */
  inFlight: number;
}

const WINDOW_MS = 60_000;
const MAX_PER_MINUTE = 12; // a real user asks a few questions/min; a script asks hundreds
const MAX_CONCURRENT = 2; // one active turn + one queued; blocks parallel-spam

const buckets = new Map<string, Bucket>();

// Opportunistic sweep so the map can't grow unbounded across many users.
let lastSweep = 0;
function sweep(now: number) {
  if (now - lastSweep < WINDOW_MS) return;
  lastSweep = now;
  for (const [key, b] of buckets) {
    b.hits = b.hits.filter((t) => t > now - WINDOW_MS);
    if (b.hits.length === 0 && b.inFlight === 0) buckets.delete(key);
  }
}

export interface LimitDecision {
  ok: boolean;
  /** Seconds to wait before retrying (set when !ok). */
  retryAfter?: number;
  reason?: "rate" | "concurrency";
}

/**
 * Try to claim a slot for a turn. On success the caller MUST call the returned
 * release() exactly once when the turn finishes (success, error, or abort).
 */
export function acquireTurn(userId: string): LimitDecision & { release: () => void } {
  const now = Date.now();
  sweep(now);

  const bucket = buckets.get(userId) ?? { hits: [], inFlight: 0 };
  bucket.hits = bucket.hits.filter((t) => t > now - WINDOW_MS);

  if (bucket.inFlight >= MAX_CONCURRENT) {
    buckets.set(userId, bucket);
    return { ok: false, reason: "concurrency", retryAfter: 5, release: () => {} };
  }
  if (bucket.hits.length >= MAX_PER_MINUTE) {
    const oldest = bucket.hits[0];
    const retryAfter = Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000));
    buckets.set(userId, bucket);
    return { ok: false, reason: "rate", retryAfter, release: () => {} };
  }

  bucket.hits.push(now);
  bucket.inFlight += 1;
  buckets.set(userId, bucket);

  let released = false;
  return {
    ok: true,
    release: () => {
      if (released) return;
      released = true;
      const b = buckets.get(userId);
      if (b) b.inFlight = Math.max(0, b.inFlight - 1);
    },
  };
}

/** Test seam — reset all state. */
export function __resetLimits() {
  buckets.clear();
  lastSweep = 0;
}
