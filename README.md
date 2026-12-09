# TailWatch — Autonomous Solana Long-Tail Sentinel Agent

[![build](https://img.shields.io/badge/build-passing-brightgreen)](https://github.com/dyqdiandian-create/tailwatch)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![hackathon](https://img.shields.io/badge/hackathon-Long%20Tail%20%E2%80%A2%20CoinGecko%20x%20Solana-orange)](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/)

**Competition:** [Long Tail: CoinGecko API hackathon on Solana — AI agents track](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/) (Superteam Earn)
**Deadline:** 2026-12-15 23:59 UTC (= 2026-12-16 07:59 CST) · **Results:** 2026-12-22

## What is TailWatch?

TailWatch is a 24/7 autonomous agent that screens Solana long-tail tokens using live CoinGecko Onchain API data, verifies each candidate against read-only Solana RPC, scores it with transparent rules, and manages a simulated portfolio — with a fully auditable decision log.

- **Live data first:** every number in a decision comes from the CoinGecko Onchain API (price, liquidity, volume, market cap, pool age).
- **On-chain verification:** read-only Solana RPC checks (`getTokenSupply`, `getTokenLargestAccounts`, `getAccountInfo`) confirm mint/freeze authority and holder concentration before any simulated position.
- **Transparent scoring:** rule-based scoring, no black box — every score lists the rule that produced it.
- **Simulated portfolio:** mock SOL only. Every buy/sell is a simulated position in a mock vault.
- **Auditable log:** every decision is appended to a hash-chained JSONL decision log (`data/*.jsonl`), committed to this repo as public evidence.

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
│ getTokenSupply │   │  score → decide        │   │  ≤10 positions   │
│ getTokenLargest│   └───────────┬───────────┘   └──────────────────┘
│ Accounts       │               │
│ getAccountInfo │               ▼
└────────────────┘   ┌──────────────────────────┐
                     │  Hash-chained decision   │
                     │  log (data/*.jsonl)      │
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
cd tailwatch
cp .env.example .env   # set COINGECKO_API_KEY and SOLANA_RPC_URL
npm install
npm start              # starts the agent loop (DRY_RUN)
```

- The agent polls CoinGecko Onchain data on a fixed interval, screens new pools/tokens, verifies candidates on-chain, scores them, and records every decision.
- The dashboard in `web/` renders the mock portfolio and the decision log.
- No wallet, no private key, no signing — nothing in `.env` can move funds.

## Data attribution

**Data provided by CoinGecko.**

## How Solana is used

Solana is used **read-only**, via public RPC:

- `getTokenSupply` — total supply of a candidate mint.
- `getTokenLargestAccounts` — holder concentration (top-holder share).
- `getAccountInfo` — mint authority / freeze authority status of the mint account.

No wallet connection, no signing, no transactions, no program interaction.

## License

MIT — see [LICENSE](LICENSE).
