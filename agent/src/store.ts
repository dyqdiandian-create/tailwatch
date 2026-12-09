// Append-only, hash-chained decision log + per-cycle portfolio / universe
// snapshots. Every decision entry links to the previous entry's SHA-256, so
// the log is tamper-evident and auditable after the fact.
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { CONFIG } from "./config";
import type { ScoreResult } from "./scoring";
import type { PoolInfo } from "./geckoterminal";
import type { HolderStats } from "./solana";

export interface DecisionEntry {
  seq: number;
  ts: string;
  prevHash: string;
  hash: string;
  token: { mint: string; symbol: string; name: string };
  source: {
    pool: string;
    dex: string;
    liquidityUsd: number | null;
    priceUsd: number | null;
    priceChange24h: number | null;
    holders: number | null;
    topHolderPct: number | null;
    mintAuthority: string | null | undefined;
    freezeAuthority: string | null | undefined;
    poolAgeH: number | null;
    gtScore: number;
  };
  score: number;
  decision: string;
  reasons: string[];
  citations: string[];
  action: { type: "ENTER" | "EXIT"; amountSol: number } | null;
}

/** Deterministic JSON: object keys sorted recursively. */
export function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  const obj = v as Record<string, unknown>;
  return `{${Object.keys(obj)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`)
    .join(",")}}`;
}

const decisionsPath = () => path.join(CONFIG.dataDir, "decisions.jsonl");
const portfolioPath = () => path.join(CONFIG.dataDir, "portfolio.json");
const universePath = () => path.join(CONFIG.dataDir, "universe.json");

export function ensureDataDir(): void {
  fs.mkdirSync(CONFIG.dataDir, { recursive: true });
}

export function readDecisions(): DecisionEntry[] {
  try {
    const raw = fs.readFileSync(decisionsPath(), "utf8").trim();
    if (!raw) return [];
    return raw.split("\n").filter(Boolean).map((l) => JSON.parse(l) as DecisionEntry);
  } catch {
    return [];
  }
}

/** Append one decision; returns the entry with its chain hash filled in. */
export function appendDecision(
  entry: Omit<DecisionEntry, "seq" | "prevHash" | "hash">,
): DecisionEntry {
  ensureDataDir();
  const prev = readDecisions();
  const last = prev[prev.length - 1];
  const full: DecisionEntry = {
    ...entry,
    seq: prev.length + 1,
    prevHash: last ? last.hash : "GENESIS",
    hash: "",
  };
  const { hash: _ignored, ...hashable } = full;
  full.hash = crypto
    .createHash("sha256")
    .update(canonical(hashable))
    .digest("hex");
  fs.appendFileSync(decisionsPath(), JSON.stringify(full) + "\n");
  return full;
}

export function buildEntry(
  pool: PoolInfo,
  holders: HolderStats | null,
  result: ScoreResult,
  now: Date,
  action: DecisionEntry["action"],
  citations: string[],
): Omit<DecisionEntry, "seq" | "prevHash" | "hash"> {
  return {
    ts: now.toISOString(),
    token: { mint: pool.baseMint, symbol: pool.symbol, name: pool.name },
    source: {
      pool: pool.poolAddress,
      dex: pool.dex,
      liquidityUsd: pool.liquidityUsd,
      priceUsd: pool.priceUsd,
      priceChange24h: pool.priceChange24h,
      holders: holders?.holdersSeen ?? null,
      topHolderPct: holders?.top10Pct ?? null,
      // "unchecked" = not read this cycle (never silently shown as renounced).
      mintAuthority:
        holders?.mintAuthority === undefined ? "unchecked" : holders.mintAuthority,
      freezeAuthority:
        holders?.freezeAuthority === undefined ? "unchecked" : holders.freezeAuthority,
      poolAgeH:
        result.poolAgeH !== null ? Math.round(result.poolAgeH * 100) / 100 : null,
      gtScore: result.score,
    },
    score: result.score,
    decision: result.decision,
    reasons: result.reasons,
    citations,
    action,
  };
}

export function writeJson(file: string, data: unknown): void {
  ensureDataDir();
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}

export const writePortfolio = (data: unknown) => writeJson(portfolioPath(), data);
export const writeUniverse = (data: unknown) => writeJson(universePath(), data);

export function readPortfolioRaw(): Record<string, unknown> | null {
  try {
    return JSON.parse(fs.readFileSync(portfolioPath(), "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}
