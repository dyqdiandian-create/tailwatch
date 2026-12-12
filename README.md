# TailWatch — Autonomous Solana Long-Tail Sentinel Agent

[![build](https://img.shields.io/badge/build-passing-brightgreen)](https://github.com/dyqdiandian-create/tailwatch)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![hackathon](https://img.shields.io/badge/hackathon-Long%20Tail%20%E2%80%A2%20CoinGecko%20x%20Solana-orange)](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/)

**Competition:** [Long Tail: CoinGecko API hackathon on Solana — AI agents track](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/) (Superteam Earn)
**Deadline:** 2026-12-15 23:59 UTC (= 2026-12-16 07:59 CST) · **Results:** 2026-12-22

## What is TailWatch?

TailWatch is a 24/7 autonomous agent that screens Solana long-tail tokens using live CoinGecko Onchain API data, verifies each candidate against read-only Solana RPC, scores it with transparent rules, and manages a simulated portfolio — with a fully auditable decision log.

- **Live data first:** every number in a decision comes from live CoinGecko Onchain data — the public GeckoTerminal API by default (price, liquidity, volume, market cap, pool age), with an optional batched CoinGecko Pro price cross-check when an API key is configured.
- **On-chain verification:** read-only Solana RPC checks (`getAccountInfo` on the mint account, `getTokenLargestAccounts`) confirm mint/freeze authority, supply, and holder concentration before any simulated position.
- **Transparent scoring:** rule-based scoring, no black box — every score lists the rule that produced it.
- **Simulated portfolio:** mock SOL only. Every buy/sell is a simulated position in a mock vault.
- **Auditable log:** every decision is appended to a hash-chained JSONL decision log (`agent/data/decisions.jsonl`), committed to this repo as public evidence.

## DRY_RUN declaration

> **DRY_RUN only. No wallet. No signing. No transactions. Mock SOL only.**

TailWatch never connects a wallet, never signs anything, and never submits a transaction to Solana. All positions are simulated in a mock vault. The agent is safe to run unattended 24/7.

## Architecture

```
                    ┌──────────────────────────┐
                    │   CoinGecko Onchain API  │
                    │  price / liquidity /     │
                    │  volume / pools (live)   │
                    └────────────┬─────────────┘
                                 │
┌────────────────┐   ┌───────────▼───────────┐   ┌──────────────────┐
│ Solana RPC     │──▶│      TailWatch agent   │──▶│  Mock vault      │
│ (read-only)    │   │  screen → verify →     │   │  100 mock SOL    │
│ getAccountInfo │   │  score → decide        │   │  ≤10 positions   │
│ getTokenLargest│   └───────────┬───────────┘   └──────────────────┘
│ Accounts       │               │
│ getAccountInfo │               ▼
└────────────────┘   ┌──────────────────────────┐
                     │  Hash-chained decision   │
                     │  log (agent/data/)      │
                     └──────────────────────────┘
                                 │
                                 ▼
                     ┌──────────────────────────┐
                     │  Dashboard (web/)        │
                     │  portfolio + decisions   │
                     └──────────────────────────┘
```

## How to run

```bash
git clone https://github.com/dyqdiandian-create/tailwatch.git
cd tailwatch/agent
npm install
npm run cycle -- --once   # one DRY_RUN cycle, then exit (no API key needed)
npm run cycle             # loop mode: one cycle every 15 minutes
```

- **No API key needed to start.** Without a key, the agent runs fully on the
  free public GeckoTerminal API (CoinGecko's onchain data layer) plus
  read-only Solana RPC.
- Optional: copy `agent/.env.example` to `agent/.env` and set
  `COINGECKO_API_KEY` to enable the batched CoinGecko Pro price cross-check
  (`simple/token_price`), and/or `SOLANA_RPC_URL` to a dedicated endpoint
  for better holder-concentration coverage (the public RPC throttles
  `getTokenLargestAccounts`).
- Dashboard: `cd ../web && sh sync-data.sh && python3 -m http.server 8000`,
  then open http://localhost:8000 — it renders the mock portfolio and the
  decision log from `web/data/`.
- No wallet, no private key, no signing — nothing in `.env` can move funds.

## Verified live run (2026-12-12)

One full DRY_RUN cycle with no API key (`npm run cycle -- --once`, ~69s,
exit code 0): 20 trending + 20 new Solana pools screened to a 20-token
universe, 8 tokens enriched via read-only Solana RPC, 20 new decisions
appended (15 WATCH, 5 FLAG). The hash-chained decision log stands at
**80 entries** (seq 1–80, chain re-verified), and the mock vault is at
**99.02 mock SOL** (−0.98% from the 100 mock SOL start; cash 67 mock SOL,
10 positions). Demo video: [`demo/tailwatch-demo.mp4`](demo/tailwatch-demo.mp4).

## Screenshots

A live DRY_RUN cycle (2026-12-12, no API key, public GeckoTerminal data):

![Live cycle terminal output](docs/screenshot-live-cycle.png)

The hash-chained decision log (entry #80 of 80, with per-rule reasons and
data-source citations):

![Hash-chained decision log](docs/screenshot-decision-log.png)

The dashboard (`web/`) rendering the mock vault and open simulated positions:

![Dashboard](docs/screenshot-dashboard.png)

## Data attribution

**Data provided by CoinGecko.**

## How Coingecko API is used

CoinGecko data is TailWatch's primary market-data source. By default — with
no API key — the agent uses the public GeckoTerminal API (CoinGecko's onchain
data layer, `https://api.geckoterminal.com/api/v2`); an optional CoinGecko
Pro key adds one batched price cross-check per cycle. The code lives in
[`agent/src/geckoterminal.ts`](agent/src/geckoterminal.ts) and
[`agent/src/coingecko.ts`](agent/src/coingecko.ts).

**Universe screening (every cycle, no key needed):**

- `GET /networks/solana/trending_pools` and
  `GET /networks/solana/new_pools` — the two pool lists are merged, deduped
  by base-token mint (the deeper-liquidity pool wins), SOL/stablecoins are
  skipped, and the top 20 by liquidity form the cycle's universe.
- Fields read from each pool: `address`, `name` (symbol), the base-token
  mint and DEX from `relationships`, `base_token_price_usd`,
  `price_change_percentage.h24`, `reserve_in_usd` (liquidity),
  `volume_usd.h24`, `transactions.h24` buys/sells, `pool_created_at`, and
  `fdv_usd`.
- How they drive decisions (`agent/src/scoring.ts`): liquidity scores 0–25
  and hard-skips pools under $10k; pool age scores 0–20 and flags pools
  younger than 1h; the 24h price change scores 0–10, flags suspected pumps
  over +500% and hard-skips collapses under −80%; 24h volume/liquidity
  scores 0–15; the 24h buy share scores 0–10. The USD price is the simulated
  entry price and marks open mock positions to market each cycle.

**Trend check for top candidates:**

- `GET /networks/solana/pools/{poolAddress}/ohlcv/day?aggregate=1&limit=7` —
  fetched for ENTER/WATCH candidates while the per-cycle request budget
  remains. The 7 daily closes feed a re-score: a 7-day trend under −50%
  while the 24h change is positive is flagged as a possible dead-cat bounce.

**Optional CoinGecko Pro cross-check (only when `COINGECKO_API_KEY` is set):**

- One batched `GET https://pro-api.coingecko.com/api/v3/simple/token_price/solana?contract_addresses=<all universe mints>&vs_currencies=usd`
  per cycle, authenticated with the `x-cg-pro-api-key` header. Where Pro
  returns a price it replaces the GeckoTerminal price for that mint, and the
  agent logs how many mints diverged by more than 5%. GeckoTerminal stays
  the pool source either way — the Pro call is a price cross-check, never a
  requirement, and the agent runs fully without a key.

Every decision in the hash-chained log cites the endpoints behind it (e.g.
`geckoterminal:/networks/solana/trending_pools`,
`geckoterminal:/networks/solana/pools/{poolAddress}/ohlcv/day`, and
`coingecko-pro:/simple/token_price/solana` when a key is configured), so any
score can be traced back to the CoinGecko data that produced it.

## How Solana is used

Solana is used **read-only**, via public RPC:

- `getAccountInfo` — mint account state: mint authority / freeze authority status and total supply.
- `getTokenLargestAccounts` — holder concentration (top-10 holder share).

No wallet connection, no signing, no transactions, no program interaction.

## License

MIT — see [LICENSE](LICENSE).
