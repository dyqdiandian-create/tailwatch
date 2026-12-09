// Transparent, deterministic rule engine — no LLM, no hidden weights.
// Every decision carries the reasons that produced it, each tied to a
// concrete number from the data (see store.ts: reasons cite the values).
import type { PoolInfo } from "./geckoterminal";
import type { HolderStats } from "./solana";

export type DecisionKind = "ENTER" | "WATCH" | "FLAG" | "SKIP";

export interface ScreenInput {
  pool: PoolInfo;
  /** On-chain enrichment; null when the token was not in the enriched top-N. */
  holders: HolderStats | null;
  /** 7-day daily closes when an OHLCV check ran; null otherwise. */
  closes7d: number[] | null;
}

export interface ScoreResult {
  score: number; // 0-100
  decision: DecisionKind;
  reasons: string[];
  /** Hard-stop conditions (each forces SKIP). */
  hardSkips: string[];
  /** Risk conditions (each caps the decision at FLAG at most). */
  flags: string[];
  poolAgeH: number | null;
  volLiqRatio: number | null;
  buySellRatio: number | null; // buys / (buys + sells), 24h
}

const fmtUsd = (n: number) =>
  n >= 1_000_000
    ? `$${(n / 1_000_000).toFixed(2)}M`
    : n >= 1_000
      ? `$${(n / 1_000).toFixed(1)}k`
      : `$${n.toFixed(0)}`;
const fmtPct = (n: number) => `${(n * 100).toFixed(1)}%`;

/** Position size in mock SOL by confidence band. */
export function amountSolFor(score: number): number {
  if (score >= 85) return 5;
  if (score >= 78) return 3;
  if (score >= 70) return 2;
  return 0;
}

export function scoreToken(input: ScreenInput, now: Date): ScoreResult {
  const { pool, holders, closes7d } = input;
  const reasons: string[] = [];
  const hardSkips: string[] = [];
  const flags: string[] = [];
  let score = 0;

  // --- 1. Liquidity (0-25) ---
  const liq = pool.liquidityUsd;
  if (liq === null) {
    reasons.push("liquidity unknown (no reserve data)");
  } else if (liq < 10_000) {
    hardSkips.push(`liquidity ${fmtUsd(liq)} < $10k (too thin)`);
  } else if (liq < 50_000) {
    score += 5;
    reasons.push(`liquidity ${fmtUsd(liq)} ($10k-$50k): +5`);
  } else if (liq < 100_000) {
    score += 12;
    reasons.push(`liquidity ${fmtUsd(liq)} ($50k-$100k): +12`);
  } else {
    score += 25;
    reasons.push(`liquidity ${fmtUsd(liq)} (>$100k): +25`);
  }

  // --- 2. Pool age (0-20) ---
  let poolAgeH: number | null = null;
  if (pool.poolCreatedAt) {
    poolAgeH = (now.getTime() - new Date(pool.poolCreatedAt).getTime()) / 3_600_000;
    if (poolAgeH < 1) {
      flags.push(`pool age ${poolAgeH.toFixed(2)}h < 1h (too new)`);
    } else if (poolAgeH < 24) {
      score += 5;
      reasons.push(`pool age ${poolAgeH.toFixed(1)}h (1h-24h): +5`);
    } else if (poolAgeH < 168) {
      score += 12;
      reasons.push(`pool age ${(poolAgeH / 24).toFixed(1)}d (1d-7d): +12`);
    } else {
      score += 20;
      reasons.push(`pool age ${(poolAgeH / 24).toFixed(1)}d (>7d): +20`);
    }
  } else {
    reasons.push("pool age unknown (no created_at)");
  }

  // --- 3. Holder concentration (0-20) ---
  const top10 = holders?.top10Pct ?? null;
  if (holders === null) {
    score += 8;
    reasons.push("holder data not enriched this cycle (top-N only): +8 neutral");
  } else if (top10 === null) {
    score += 8;
    reasons.push("holder concentration unverified (RPC data missing): +8 neutral");
  } else if (top10 > 0.7) {
    hardSkips.push(`top-10 holders ${fmtPct(top10)} > 70% (extreme concentration)`);
  } else if (top10 > 0.5) {
    flags.push(`top-10 holders ${fmtPct(top10)} > 50% (concentrated)`);
    score += 4;
    reasons.push(`top-10 holders ${fmtPct(top10)} (50%-70%): +4`);
  } else if (top10 > 0.3) {
    score += 12;
    reasons.push(`top-10 holders ${fmtPct(top10)} (30%-50%): +12`);
  } else {
    score += 20;
    reasons.push(`top-10 holders ${fmtPct(top10)} (<30%): +20`);
  }

  // --- 4. Mint / freeze authority (penalties, -10 each) ---
  if (holders === null) {
    reasons.push("mint/freeze authority not enriched this cycle");
  } else {
    const mint = holders.mintAuthority;
    const freeze = holders.freezeAuthority;
    if (mint === undefined || freeze === undefined) {
      score -= 5;
      reasons.push("mint/freeze authority unverified (RPC data missing): -5");
    } else {
      if (mint !== null && freeze !== null) {
        hardSkips.push("mint authority AND freeze authority both still active");
      } else {
        if (mint !== null) {
          flags.push(`mint authority not renounced (${mint})`);
          score -= 10;
          reasons.push("mint authority still active: -10");
        }
        if (freeze !== null) {
          flags.push(`freeze authority not renounced (${freeze})`);
          score -= 10;
          reasons.push("freeze authority still active: -10");
        }
        if (mint === null && freeze === null) {
          reasons.push("mint + freeze authority both renounced");
        }
      }
    }
  }

  // --- 5. 24h price move (0-10) ---
  const chg = pool.priceChange24h;
  if (chg === null) {
    reasons.push("24h change unknown");
  } else if (chg > 500) {
    flags.push(`24h change +${chg.toFixed(0)}% > +500% (suspected pump)`);
  } else if (chg < -80) {
    hardSkips.push(`24h change ${chg.toFixed(0)}% < -80% (collapse)`);
  } else if (chg < -50) {
    score -= 10;
    reasons.push(`24h change ${chg.toFixed(0)}% (-80% to -50%): -10`);
  } else if (chg < -20) {
    reasons.push(`24h change ${chg.toFixed(0)}% (-50% to -20%): +0`);
  } else if (chg <= 50) {
    score += 10;
    reasons.push(`24h change ${chg.toFixed(0)}% (-20% to +50%): +10`);
  } else if (chg <= 200) {
    score += 5;
    reasons.push(`24h change +${chg.toFixed(0)}% (+50% to +200%): +5`);
  } else {
    reasons.push(`24h change +${chg.toFixed(0)}% (+200% to +500%): +0`);
  }

  // --- 6. Volume / liquidity (0-15) ---
  let volLiqRatio: number | null = null;
  if (liq !== null && pool.volume24hUsd !== null && liq > 0) {
    volLiqRatio = pool.volume24hUsd / liq;
    if (volLiqRatio > 1) {
      score += 15;
      reasons.push(`24h volume/liquidity ${volLiqRatio.toFixed(2)} (>1): +15`);
    } else if (volLiqRatio >= 0.3) {
      score += 10;
      reasons.push(`24h volume/liquidity ${volLiqRatio.toFixed(2)} (0.3-1): +10`);
    } else if (volLiqRatio >= 0.1) {
      score += 5;
      reasons.push(`24h volume/liquidity ${volLiqRatio.toFixed(2)} (0.1-0.3): +5`);
    } else {
      reasons.push(`24h volume/liquidity ${volLiqRatio.toFixed(2)} (<0.1): +0`);
    }
  } else {
    reasons.push("volume/liquidity ratio unknown");
  }

  // --- 7. Buy/sell balance (0-10) ---
  let buySellRatio: number | null = null;
  if (pool.buys24h !== null && pool.sells24h !== null) {
    const total = pool.buys24h + pool.sells24h;
    if (total > 0) {
      buySellRatio = pool.buys24h / total;
      if (buySellRatio >= 0.4 && buySellRatio <= 0.6) {
        score += 10;
        reasons.push(`buy share ${fmtPct(buySellRatio)} of ${total} 24h txs (balanced): +10`);
      } else if (buySellRatio >= 0.3 && buySellRatio <= 0.7) {
        score += 5;
        reasons.push(`buy share ${fmtPct(buySellRatio)} of ${total} 24h txs: +5`);
      } else {
        reasons.push(`buy share ${fmtPct(buySellRatio)} of ${total} 24h txs (one-sided): +0`);
      }
    }
  } else {
    reasons.push("buy/sell balance unknown");
  }

  // --- 8. 7-day OHLCV trend check (when available) ---
  if (closes7d && closes7d.length >= 2) {
    const first = closes7d[0];
    const last = closes7d[closes7d.length - 1];
    if (first > 0) {
      const ret7d = ((last - first) / first) * 100;
      if (ret7d < -50 && (chg ?? 0) > 0) {
        flags.push(`7d OHLCV trend ${ret7d.toFixed(0)}% while 24h is up (dead-cat bounce?)`);
      } else {
        reasons.push(`7d OHLCV trend ${ret7d.toFixed(0)}% (n=${closes7d.length} closes)`);
      }
    }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  // --- Decision bands, with hard skips and flags overriding the band ---
  let decision: DecisionKind;
  if (hardSkips.length > 0) {
    decision = "SKIP";
    reasons.push(...hardSkips.map((s) => `HARD SKIP: ${s}`));
  } else if (flags.length > 0) {
    decision = "FLAG";
    reasons.push(...flags.map((s) => `FLAG: ${s}`));
  } else if (score >= 70) {
    decision = "ENTER";
  } else if (score >= 40) {
    decision = "WATCH";
  } else if (score >= 20) {
    decision = "FLAG";
  } else {
    decision = "SKIP";
  }

  return { score, decision, reasons, hardSkips, flags, poolAgeH, volLiqRatio, buySellRatio };
}
