// TailWatch agent — main cycle.
//   1. Universe: GeckoTerminal trending (20) + new pools (20), dedup by mint,
//      skip SOL/wSOL + mainstream stablecoins.
//   2. Optional CoinGecko Pro batched price cross-check (1 request, key only).
//   3. On-chain enrichment for the top-N by liquidity (2 RPC calls each).
//   4. Transparent rule scoring -> ENTER / WATCH / FLAG / SKIP.
//   5. 7d OHLCV trend check for top candidates while budget remains.
//   6. Mock vault: exits on SKIP, ENTERs by confidence, 24h mint cooldown,
//      max 10 positions, max 5 mock SOL each, mark-to-market.
//   7. Hash-chained decisions.jsonl + portfolio.json + universe.json.
// DRY_RUN only: no transactions, no wallet, no signing, no real money.
import { CONFIG, SKIP_MINTS, SKIP_SYMBOLS } from "./config";
import { RequestBudget } from "./http";
import {
  fetchNewPools,
  fetchOhlcvCloses,
  fetchTrendingPools,
  type PoolInfo,
} from "./geckoterminal";
import { fetchProPrices } from "./coingecko";
import { fetchMintInfo, fetchTop10Pct, type HolderStats } from "./solana";
import { amountSolFor, scoreToken, type ScoreResult } from "./scoring";
import {
  appendDecision,
  buildEntry,
  readDecisions,
  readPortfolioRaw,
  writePortfolio,
  writeUniverse,
  type DecisionEntry,
} from "./store";
import { loadPortfolio, markToMarket, type Portfolio } from "./vault";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ONCE = process.argv.includes("--once");

const fmtUsd = (n: number | null) =>
  n === null
    ? "n/a"
    : n >= 1_000_000
      ? `$${(n / 1_000_000).toFixed(2)}M`
      : n >= 1_000
        ? `$${(n / 1_000).toFixed(1)}k`
        : `$${n.toFixed(0)}`;
const fmtPct = (n: number | null) =>
  n === null ? "n/a" : `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;

async function runOnce(): Promise<void> {
  const now = new Date();
  const budget = new RequestBudget(CONFIG.requestBudget);
  console.log(`\n=== TailWatch ${now.toISOString()} | DRY_RUN (mock SOL, no txs) ===`);
  console.log(`request budget: ${budget.limit}/cycle`);

  // --- 1. Universe ---
  const [trending, fresh] = await Promise.all([
    fetchTrendingPools(budget),
    fetchNewPools(budget),
  ]);
  console.log(`GeckoTerminal: trending ${trending.length} pools, new ${fresh.length} pools`);
  const byMint = new Map<string, PoolInfo>();
  for (const p of [...trending, ...fresh]) {
    const prev = byMint.get(p.baseMint);
    // Keep the deeper-liquidity pool when a mint appears twice.
    if (!prev || (p.liquidityUsd ?? 0) > (prev.liquidityUsd ?? 0)) byMint.set(p.baseMint, p);
  }
  const universe = [...byMint.values()]
    .filter((p) => !SKIP_MINTS.has(p.baseMint) && !SKIP_SYMBOLS.has(p.symbol.toUpperCase()))
    .filter((p) => p.priceUsd !== null)
    .sort((a, b) => (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0))
    .slice(0, 20);
  console.log(`universe: ${universe.length} tokens after dedup + SOL/stable skip`);

  // --- 2. Optional Pro price cross-check (1 batched request) ---
  if (CONFIG.cgApiKey) {
    const pro = await fetchProPrices(budget, CONFIG.cgApiKey, universe.map((u) => u.baseMint));
    let over = 0;
    for (const u of universe) {
      const px = pro.get(u.baseMint);
      if (px !== undefined) {
        if (u.priceUsd !== null && Math.abs(px - u.priceUsd) / u.priceUsd > 0.05) over++;
        u.priceUsd = px;
      }
    }
    console.log(`CoinGecko Pro: priced ${pro.size}/${universe.length} mints (${over} diverged >5% from GT)`);
  } else {
    console.log("CoinGecko Pro: no API key, public GeckoTerminal only");
  }

  // --- 3. On-chain enrichment, top-N by liquidity ---
  // Mint account (authority + supply) for the top 8; largest-holders for the
  // top 4 only, spaced out — the public node throttles getTokenLargestAccounts.
  const enrich = universe.slice(0, CONFIG.maxEnrich);
  const holders = new Map<string, HolderStats>();
  for (const u of enrich) {
    holders.set(u.baseMint, await fetchMintInfo(budget, u.baseMint));
  }
  let largestOk = 0;
  for (const u of enrich.slice(0, CONFIG.maxLargest)) {
    const h = holders.get(u.baseMint);
    if (!h) continue;
    const r = await fetchTop10Pct(budget, u.baseMint, h.supplyUi);
    if (r.top10Pct !== null) largestOk++;
    h.holdersSeen = r.holdersSeen;
    h.top10Pct = r.top10Pct;
    await sleep(2000); // space out the throttled method
  }
  console.log(
    `Solana RPC: enriched ${holders.size} tokens (mint/freeze authority)` +
      `; top-10 concentration resolved for ${largestOk}/${Math.min(CONFIG.maxLargest, enrich.length)}`,
  );

  // --- 4. Score ---
  const scored: { pool: PoolInfo; result: ScoreResult; closes7d: number[] | null }[] = [];
  for (const u of universe) {
    scored.push({
      pool: u,
      result: scoreToken({ pool: u, holders: holders.get(u.baseMint) ?? null, closes7d: null }, now),
      closes7d: null,
    });
  }

  // --- 5. 7d OHLCV check for the top candidates while budget remains ---
  const candidates = scored
    .filter((s) => s.result.decision === "ENTER" || s.result.decision === "WATCH")
    .sort((a, b) => b.result.score - a.result.score);
  for (const c of candidates) {
    if (budget.remaining < 1) break;
    const closes = await fetchOhlcvCloses(budget, c.pool.poolAddress);
    if (closes) {
      c.closes7d = closes;
      c.result = scoreToken(
        { pool: c.pool, holders: holders.get(c.pool.baseMint) ?? null, closes7d: closes },
        now,
      );
    }
  }
  console.log(`requests used: ${budget.used}/${budget.limit}`);

  // --- 6. Vault: exits first, then ENTERs ---
  let portfolio: Portfolio = loadPortfolio(readPortfolioRaw(), now);
  const decisions = readDecisions();
  const lastEnter = new Map<string, number>();
  for (const d of decisions) {
    if (d.action?.type === "ENTER") lastEnter.set(d.token.mint, new Date(d.ts).getTime());
  }
  const prices = new Map<string, number>();
  for (const u of universe) if (u.priceUsd !== null) prices.set(u.baseMint, u.priceUsd);

  const counts = { ENTER: 0, WATCH: 0, FLAG: 0, SKIP: 0, EXIT: 0 };
  for (const s of scored) {
    const { pool, result } = s;
    counts[result.decision as keyof typeof counts]++;
    const held = portfolio.positions.find((p) => p.mint === pool.baseMint);
    let action: DecisionEntry["action"] = null;

    if (held && result.decision === "SKIP") {
      // Re-screened SKIP on a held token -> simulated exit at current price.
      portfolio.cashSol += held.amountSol * (held.currentPrice / held.entryPrice);
      portfolio.positions = portfolio.positions.filter((p) => p.mint !== pool.baseMint);
      action = { type: "EXIT", amountSol: held.amountSol };
      counts.EXIT++;
    } else if (result.decision === "ENTER" && pool.priceUsd !== null) {
      const amountSol = amountSolFor(result.score);
      const cooled = lastEnter.get(pool.baseMint);
      const cooldownLeft =
        cooled !== undefined && now.getTime() - cooled < CONFIG.cooldownHours * 3_600_000;
      if (held) {
        result.reasons.push("ENTER blocked: already holding this mint");
        result.decision = "WATCH";
        counts.ENTER--;
        counts.WATCH++;
      } else if (cooldownLeft) {
        result.reasons.push("ENTER blocked: same mint entered within 24h cooldown");
        result.decision = "WATCH";
        counts.ENTER--;
        counts.WATCH++;
      } else if (portfolio.positions.length >= CONFIG.maxPositions) {
        result.reasons.push(`ENTER blocked: max ${CONFIG.maxPositions} positions reached`);
        result.decision = "WATCH";
        counts.ENTER--;
        counts.WATCH++;
      } else if (portfolio.cashSol < amountSol) {
        result.reasons.push(`ENTER blocked: cash ${portfolio.cashSol.toFixed(2)} mock SOL < ${amountSol}`);
        result.decision = "WATCH";
        counts.ENTER--;
        counts.WATCH++;
      } else {
        portfolio.cashSol -= amountSol;
        portfolio.positions.push({
          mint: pool.baseMint,
          symbol: pool.symbol,
          amountSol,
          entryPrice: pool.priceUsd,
          currentPrice: pool.priceUsd,
          pnlPct: 0,
        });
        action = { type: "ENTER", amountSol };
      }
    }

    const citations = [
      "geckoterminal:/networks/solana/trending_pools",
      "geckoterminal:/networks/solana/new_pools",
      `geckoterminal:/networks/solana/pools/${pool.poolAddress}`,
      ...(holders.has(pool.baseMint)
        ? [
            `solana:getTokenLargestAccounts:${pool.baseMint}`,
            `solana:getAccountInfo:${pool.baseMint}`,
          ]
        : []),
      ...(s.closes7d
        ? [`geckoterminal:/networks/solana/pools/${pool.poolAddress}/ohlcv/day`]
        : []),
      ...(CONFIG.cgApiKey ? ["coingecko-pro:/simple/token_price/solana"] : []),
    ];
    const entry = appendDecision(buildEntry(pool, holders.get(pool.baseMint) ?? null, result, now, action, citations));
    const top = result.decision === "ENTER" || result.decision === "FLAG" || action;
    console.log(
      `  [${result.decision.padEnd(5)} ${String(result.score).padStart(3)}] ${pool.symbol.padEnd(10)} ` +
        `liq ${fmtUsd(pool.liquidityUsd).padStart(8)} 24h ${fmtPct(pool.priceChange24h).padStart(8)} ` +
        `px $${pool.priceUsd !== null ? pool.priceUsd.toPrecision(4) : "n/a"}` +
        (action ? ` -> ${action.type} ${action.amountSol} mock SOL` : "") +
        (top ? ` | ${result.reasons[result.reasons.length - 1]}` : ""),
    );
    void entry;
  }

  portfolio = markToMarket(portfolio, prices, now);
  writePortfolio(portfolio);
  writeUniverse({
    updatedAt: now.toISOString(),
    count: universe.length,
    tokens: universe.map((u) => {
      const s = scored.find((x) => x.pool.baseMint === u.baseMint);
      return {
        mint: u.baseMint,
        symbol: u.symbol,
        dex: u.dex,
        pool: u.poolAddress,
        priceUsd: u.priceUsd,
        priceChange24h: u.priceChange24h,
        liquidityUsd: u.liquidityUsd,
        volume24hUsd: u.volume24hUsd,
        buys24h: u.buys24h,
        sells24h: u.sells24h,
        poolCreatedAt: u.poolCreatedAt,
        score: s?.result.score ?? null,
        decision: s?.result.decision ?? null,
      };
    }),
  });

  console.log(
    `decisions: ENTER ${counts.ENTER} WATCH ${counts.WATCH} FLAG ${counts.FLAG} SKIP ${counts.SKIP} EXIT ${counts.EXIT}`,
  );
  console.log(
    `portfolio: cash ${portfolio.cashSol.toFixed(2)} | positions ${portfolio.positions.length} ` +
      `| total ${portfolio.totalValueSol.toFixed(2)} mock SOL (${portfolio.totalPnlPct >= 0 ? "+" : ""}${portfolio.totalPnlPct.toFixed(2)}%)`,
  );
  for (const p of portfolio.positions) {
    console.log(
      `  - ${p.symbol}: ${p.amountSol} mock SOL @ $${p.entryPrice.toPrecision(4)} -> $${p.currentPrice.toPrecision(4)} (${p.pnlPct >= 0 ? "+" : ""}${p.pnlPct.toFixed(1)}%)`,
    );
  }
  console.log("log: data/decisions.jsonl (hash-chained) | data/portfolio.json | data/universe.json");
}

async function main(): Promise<void> {
  console.log("TailWatch agent starting");
  console.log(
    `mode: DRY_RUN (mock SOL, no transactions, no wallet) | poll every ${CONFIG.pollMinutes}m | data: ${CONFIG.dataDir}`,
  );
  if (ONCE) {
    try {
      await runOnce();
    } catch (e) {
      console.error("cycle failed:", (e as Error).message);
      process.exit(1);
    }
    return;
  }
  for (;;) {
    try {
      await runOnce();
    } catch (e) {
      console.error("cycle failed:", (e as Error).message);
    }
    await sleep(CONFIG.pollMinutes * 60_000);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
