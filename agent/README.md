# TailWatch agent

Autonomous, transparent, rule-based screener for Solana memecoin pools.
Built for the Long Tail hackathon, AI agents track.

## What it does

Every cycle (default 15 minutes) the agent:

1. Pulls the top 20 trending pools + top 20 new pools on Solana from the
   public GeckoTerminal API, dedups by base-token mint, and skips SOL/wSOL
   and mainstream stablecoins (USDC, USDT, pyUSD, ...).
2. Optionally cross-checks prices with one batched CoinGecko Pro
   `simple/token_price` call when `COINGECKO_API_KEY` is set (no key needed
   to run — GeckoTerminal is the primary source).
3. Enriches the top 8 tokens by liquidity with read-only Solana RPC calls
   (`getAccountInfo` on the mint account) to get mint/freeze authority
   status and supply, plus `getTokenLargestAccounts` for the top 4 to get
   top-10 holder concentration.
4. Scores each token 0-100 with a deterministic rule engine (no LLM) and
   decides ENTER / WATCH / FLAG / SKIP, with a written reason for every point.
5. Checks the 7-day daily OHLCV trend for the top candidates while request
   budget remains.
6. Simulates entries in a mock-SOL paper vault (100 mock SOL start, max 5
   per token, max 10 positions, 24h cooldown per mint) and marks positions
   to market every cycle. A held token re-screened as SKIP is exited.
7. Appends every decision to a hash-chained, tamper-evident log
   (`data/decisions.jsonl`, each entry SHA-256-linked to the previous one)
   and writes `data/portfolio.json` + `data/universe.json`.

## DRY_RUN declaration

This agent is simulation only. It never sends a transaction, never connects
a wallet, never signs anything, and never moves real money. All SOL figures
are mock/paper numbers. The Solana RPC is used read-only.

## Scoring (deterministic, no LLM)

| Dimension | Points | Rules |
| --- | --- | --- |
| Liquidity | 0-25 | < $10k = hard SKIP; $10k-$50k +5; $50k-$100k +12; > $100k +25 |
| Pool age | 0-20 | < 1h = FLAG; 1h-24h +5; 1d-7d +12; > 7d +20 |
| Holder concentration | 0-20 | top-10 > 70% = hard SKIP; > 50% = FLAG (+4); 30-50% +12; < 30% +20 |
| Mint / freeze authority | -10 each | either active = FLAG; both active = hard SKIP |
| 24h change | -10..+10 | > +500% = FLAG; < -80% = hard SKIP |
| 24h volume / liquidity | 0-15 | > 1 +15; 0.3-1 +10; 0.1-0.3 +5 |
| Buy/sell balance (24h) | 0-10 | buy share 40-60% +10; 30-70% +5 |

Decision bands: >= 70 ENTER, 40-69 WATCH, 20-39 FLAG, < 20 SKIP.
Any FLAG condition caps the decision at FLAG; any hard SKIP forces SKIP.
ENTER size by confidence: >= 85 -> 5 mock SOL, 78-84 -> 3, 70-77 -> 2.

Positions are valued by price ratio (current / entry); SOL/USD is treated
as the numeraire, so PnL is the token's own return.

## Run

```bash
npm install
cp .env.example .env   # optional; only needed for COINGECKO_API_KEY
npm run cycle -- --once   # one cycle, then exit
npm run cycle              # loop every POLL_MINUTES (default 15)
npm run build              # compile to dist/
npm run typecheck
```

## Data sources

- GeckoTerminal public API v2 (`api.geckoterminal.com`): trending pools,
  new pools, pool OHLCV, token metadata. No key.
- CoinGecko Pro API (`pro-api.coingecko.com`, optional key, header
  `x-cg-pro-api-key`): one batched token-price cross-check per cycle.
- Solana JSON-RPC (`api.mainnet-beta.solana.com`, overridable with
  `SOLANA_RPC_URL`): read-only `getTokenLargestAccounts` +
  `getAccountInfo` (mint authority / freeze authority / supply are parsed
  from the mint account data).

## Request budget

At most ~20 external requests per cycle (2 pool lists + 1 optional Pro
price call + up to 8 mint-account calls + up to 4 largest-holder calls +
up to 2 OHLCV checks). Any request that fails is retried once, then
recorded as missing data — the cycle never crashes on a failed source.

Known live issue (observed 2026-12-09): the public mainnet-beta node
throttles `getTokenLargestAccounts` per method with HTTP 429 ("Too many
requests for a specific RPC call"), so top-10 concentration is often
unverifiable from the public node and scores as neutral (+8) with an
explicit "unverified" reason. `getAccountInfo` (authorities) works fine.
Point `SOLANA_RPC_URL` at a dedicated RPC endpoint to fix concentration
coverage; the agent degrades gracefully without it.

## Files

- `src/config.ts` — env config, skip lists
- `src/http.ts` — budgeted fetch with one retry
- `src/geckoterminal.ts` — GeckoTerminal client
- `src/coingecko.ts` — optional Pro price cross-check
- `src/solana.ts` — read-only RPC + mint-account parser
- `src/scoring.ts` — transparent rule engine
- `src/vault.ts` — mock-SOL paper portfolio
- `src/store.ts` — hash-chained decision log + snapshots
- `src/index.ts` — cycle loop + CLI
- `data/decisions.jsonl` — append-only audit log
- `data/portfolio.json` — paper vault snapshot
- `data/universe.json` — screened universe snapshot
