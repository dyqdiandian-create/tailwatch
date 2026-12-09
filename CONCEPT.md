# TailWatch — Concept

## Concept

TailWatch is an autonomous 24/7 sentinel for the Solana long tail: it continuously screens newly listed and low-cap Solana tokens, verifies them against on-chain facts, scores them with transparent rules, and manages a simulated portfolio — so a human can see *what it would have done, why, and with what evidence*, without risking a single lamport.

One loop, four steps:

1. **Screen** — poll CoinGecko Onchain API for new pools / long-tail tokens (price, liquidity, volume, market cap, pool age).
2. **Verify** — read-only Solana RPC checks the mint: supply, top-holder concentration, mint/freeze authority.
3. **Score** — transparent rule-based scoring; every point is traceable to a rule and a data point.
4. **Decide** — simulated buy / hold / skip / sell into the mock vault; every decision appended to a hash-chained JSONL log.

## Why build this

The AI agents track judges agents on whether they can **act reliably and autonomously, with every number backed by a data source**. A dashboard that shows a price is not an agent; an agent that trades on vibes is not reliable. TailWatch is built for exactly that bar:

- **Autonomy:** it runs 24/7 on its own loop — screen, verify, score, decide — no human in the loop.
- **Data provenance:** every figure in a decision cites its source (CoinGecko Onchain API field, or the RPC call that produced it).
- **Verifiability:** the decision log is hash-chained and committed to the public repo, so anyone can replay the agent's reasoning.

## How it differs from existing public entries

| Project | What it is | What TailWatch does differently |
|---|---|---|
| **SolGuard** | A strategy gate — rules that approve or block a trade idea | TailWatch is not a gate on someone else's idea; it *generates* the ideas itself, 24/7, from live data |
| **GeckoGuard** | An execution guardrail — safety checks around execution | TailWatch is not a guardrail around execution; it *is* the autonomous screener, with a simulated portfolio and a hash-chained audit log |

In short: **SolGuard = strategy gate, GeckoGuard = execution guardrail, TailWatch = 24/7 autonomous screening + simulated positions + hash-chained audit log.**

## Scoring rules (summary)

Each candidate is scored on transparent rules; a decision is only taken when the score clears the threshold, and the log records the rule-by-rule breakdown:

- **Liquidity** — minimum liquidity floor; deeper liquidity scores higher.
- **Volume** — recent volume vs. liquidity (real activity, not wash noise).
- **Holder concentration** — top-holder share from `getTokenLargestAccounts`; concentrated supply penalised.
- **Mint / freeze authority** — mint authority still live or freeze authority enabled is a hard fail.
- **Pool age & price history** — very fresh pools and extreme one-candle pumps are penalised.
- **Market cap band** — long-tail band only; too large is out of scope, too small is untradeable.

Exact thresholds and weights live in the agent code (`agent/`); the rule set is versioned, and the log records which rule version produced each decision.

## Simulated vault rules

- **Starting capital:** 100 mock SOL.
- **Max per token:** 5 SOL per single mint.
- **Max positions:** 10 open positions at any time.
- **Cooldown:** the same mint cannot be re-entered within 24 hours of an exit (or a rejected decision).
- **No leverage, no real funds:** mock SOL only, DRY_RUN, no wallet, no signing, no transactions.
