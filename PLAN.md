# TailWatch — Plan

## Timeline

| Dates | Milestone |
|---|---|
| **12-09** | Scaffold + core agent development (this repo, docs, agent loop, scoring, mock vault, decision log) |
| **12-10 – 12-11** | Integration: agent ↔ dashboard (portfolio + decision log rendering) |
| **12-12** | Live test run against real APIs + claim free Analyst plan (handled by a separate owner) |
| **12-13 – 12-14** | Demo video (≤ 3 minutes) |
| **12-14 – 12-15** | Submit to Superteam Earn (public repo + video), before 2026-12-15 23:59 UTC (= 12-16 07:59 CST) |

Results announced 2026-12-22.

## Division of labour

- **Scaffolding & docs (this task):** repo structure, README / CONCEPT / PLAN / PROGRESS, MIT license, GitHub public repo, ledger update.
- **Agent core (separate owner):** CoinGecko Onchain polling, Solana read-only verification, rule scoring, mock vault, hash-chained decision log.
- **Dashboard (separate owner):** `web/` rendering of portfolio and decision log.
- **Analyst plan claim (separate owner):** free CoinGecko Analyst plan, deadline 2026-12-12 23:59 UTC.
- **Demo video & submission (separate owner):** ≤ 3-minute video, Superteam Earn submission.

## Acceptance criteria

- **Agent runs for real:** live CoinGecko Onchain API calls produce real decisions against real tokens — no mocked data in the decision path, no hard-coded outcomes.
- **Dashboard renders:** mock portfolio and decision log render from the real log files.
- **Video ≤ 3 minutes:** demo video shows the agent running, a real decision, and the audit log.
- **DRY_RUN holds:** no wallet, no signing, no transactions at any point.
- **Dedup log: not applicable** — this project has no dedup items; acceptance is agent live run + dashboard render + video ≤ 3 minutes.
