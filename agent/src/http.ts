// Budgeted HTTP with one retry. Every external request in a cycle goes
// through this module so the per-cycle request budget is enforced in one place.
export class RequestBudget {
  readonly limit: number;
  used = 0;

  constructor(limit: number) {
    this.limit = limit;
  }

  get remaining(): number {
    return Math.max(0, this.limit - this.used);
  }

  /** Returns false when the budget is exhausted (caller records missing data). */
  take(): boolean {
    if (this.used >= this.limit) return false;
    this.used += 1;
    return true;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface FetchOpts {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  /** Milliseconds before aborting one attempt. */
  timeoutMs?: number;
}

/**
 * GET/POST JSON with exactly one retry. Returns null on failure (after the
 * retry) so callers can record "data missing" instead of crashing the cycle.
 */
export async function fetchJson<T>(
  budget: RequestBudget,
  url: string,
  opts: FetchOpts = {},
): Promise<T | null> {
  if (!budget.take()) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 15000);
      try {
        const res = await fetch(url, {
          method: opts.method ?? "GET",
          headers: { Accept: "application/json", ...(opts.headers ?? {}) },
          body: opts.body,
          signal: ctrl.signal,
        });
        if (res.status === 429) {
          // Rate limited: wait once, then retry on the next attempt.
          await sleep(5000);
          continue;
        }
        if (!res.ok) return null;
        return (await res.json()) as T;
      } finally {
        clearTimeout(timer);
      }
    } catch {
      if (attempt === 0) await sleep(1000);
    }
  }
  return null;
}

/** Small politeness delay between successive external calls. */
export const pace = (ms = 250) => sleep(ms);
