# TailWatch — Superteam Earn Submission Draft

> Status: DRAFT prepared 2026-12-12. Not submitted. Fields marked
> **[USER TO FILL]** must be completed by the account owner personally.
> Deadline: 2026-12-15 23:59 UTC (= 2026-12-16 07:59 CST).
> Listing: https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/

---

## 1. Form fields (copy-paste ready)

### Title
```
TailWatch — Autonomous Solana Long-Tail Sentinel Agent
```

### Track
```
AI agents (Long Tail: CoinGecko API hackathon on Solana)
```

### One-line pitch
```
A 24/7 autonomous agent that screens Solana long-tail tokens with live
CoinGecko Onchain data, verifies them with read-only Solana RPC, scores
them with transparent rules, and manages a simulated portfolio — every
decision hash-chained and publicly auditable.
```

### Description (long)
```
TailWatch is an autonomous sentinel for the Solana long tail. Every cycle
(default 15 minutes) it:

1. Screens — pulls the top 20 trending pools and top 20 new pools on Solana
   from the CoinGecko Onchain data layer (public GeckoTerminal API; optional
   batched CoinGecko Pro simple/token_price cross-check when an API key is
   configured), dedups by base-token mint, and skips SOL/wSOL and mainstream
   stablecoins.
2. Verifies — enriches candidates with read-only Solana RPC calls:
   getAccountInfo on the mint account (mint/freeze authority status and
   supply) and getTokenLargestAccounts (top-10 holder concentration).
3. Scores — a deterministic, transparent rule engine (no LLM black box)
   scores each token 0-100 across liquidity, pool age, holder concentration,
   mint/freeze authority, 24h change, volume/liquidity and buy/sell balance,
   and decides ENTER / WATCH / FLAG / SKIP with a written reason for every
   point. Hard rules force SKIP (e.g. liquidity < $10k, top-10 holders
   > 70%, both authorities active); FLAG conditions cap the decision
   (e.g. pool younger than 1h, 24h change > +500%).
4. Acts (simulated) — ENTER decisions open positions in a mock-SOL paper
   vault (100 mock SOL start, max 5 per token, max 10 positions, 24h
   cooldown per mint), marked to market every cycle; a held token
   re-screened as SKIP is exited.
5. Proves it — every decision is appended to a hash-chained, tamper-evident
   JSONL log (each entry SHA-256-linked to the previous one) committed to
   the public repo, and rendered on a static dashboard.

DRY_RUN declaration: TailWatch never connects a wallet, never signs
anything, and never submits a transaction. All positions are simulated in
a mock vault. Solana is used read-only. It is safe to run unattended 24/7.

Verified live run (2026-12-12, no API key): one full cycle in ~69s —
20 trending + 20 new pools screened to a 20-token universe, 8 tokens
enriched via Solana RPC, 20 new decisions appended (15 WATCH, 5 FLAG),
decision log at 80 hash-chained entries, mock vault 99.02 mock SOL
(cash 67, 10 positions, -0.98% from 100 start). Request budget is capped
at ~20 external requests per cycle and the cycle never crashes on a
failed source.

Known limitation: the public Solana RPC throttles getTokenLargestAccounts
(HTTP 429), so top-10 concentration is often unverifiable from the public
node; the agent records it explicitly as "unverified" with a neutral score
instead of guessing. Pointing SOLANA_RPC_URL at a dedicated endpoint
restores full concentration coverage.

Data provided by CoinGecko.
```

### Links
- GitHub repository: https://github.com/dyqdiandian-create/tailwatch
- Demo video: `demo/tailwatch-demo.mp4` in this repo (113s, 1080p H.264, English Piper TTS voice-over + burned-in subtitles, `demo/tailwatch-demo.srt` alongside). **[USER TO FILL — upload to YouTube/Loom/etc. per listing rules and paste the public URL here]**
- Live dashboard (optional, if deployed): **[USER TO FILL or leave blank — dashboard currently runs locally from `web/`]**

### Tech stack
```
TypeScript (Node.js), CoinGecko Onchain data via GeckoTerminal public API,
optional CoinGecko Pro API, Solana JSON-RPC (read-only), static HTML/JS
dashboard. MIT licensed.
```

### How to run (for judges)
```bash
git clone https://github.com/dyqdiandian-create/tailwatch.git
cd tailwatch/agent
npm install
npm run cycle -- --once     # one DRY_RUN cycle, then exit (no API key needed)
npm run cycle               # loop every 15 minutes
# dashboard:
cd ../web && sh sync-data.sh && python3 -m http.server 8000
# open http://localhost:8000
```
Optional: copy `agent/.env.example` to `agent/.env` and set
`COINGECKO_API_KEY` to enable the CoinGecko Pro price cross-check, and/or
`SOLANA_RPC_URL` to a dedicated endpoint for holder-concentration coverage.
No wallet or private key is ever required.

### Team / submitter
- Name: **[USER TO FILL]**
- Superteam Earn username: **[USER TO FILL — account: yuanquandai, confirm before submitting]**
- Solana wallet address (for prize payout): **[USER TO FILL — owner only; never share seed phrase/private key with anyone]**
- Contact email: **[USER TO FILL]**
- Country / location: **[USER TO FILL]**
- Team members (if any): **[USER TO FILL or "Solo"]**

---

## 2. Demo video — English narration script + storyboard (≤3:00)

Target runtime ≈ 2:45. Record screen at 1080p; narration can be voice-over
(no face cam required unless the listing asks for it — re-check the listing
before recording). Pre-stage: terminal in repo root, dependencies already
installed (`cd agent && npm install` done once beforehand), dashboard server
ready to start. One live cycle takes ~70s, so start the cycle on camera and
cut/ speed-ramp the wait, or pre-run one cycle and show the fresh log tail —
do not fake output; use the real run.

| Time | Screen (exact steps) | Narration (English) |
|---|---|---|
| 0:00–0:15 | Title slide / repo README top on GitHub: github.com/dyqdiandian-create/tailwatch | "This is TailWatch, an autonomous sentinel agent for the Solana long tail, built for the Long Tail hackathon, AI agents track." |
| 0:15–0:40 | README architecture diagram; highlight DRY_RUN declaration | "Every fifteen minutes, TailWatch screens live Solana pools with CoinGecko Onchain data, verifies each candidate on-chain, scores it with transparent rules, and manages a simulated portfolio. It is DRY_RUN only — no wallet, no signing, no transactions. Mock SOL only." |
| 0:40–1:20 | Terminal: `cd agent` then `npm run cycle -- --once`. Show output lines: trending/new pools, universe size, RPC enrichment, decision list (cut the waiting time) | "Here is a live cycle. Twenty trending and twenty new pools come in, deduped to a twenty-token universe. The agent enriches the top candidates with read-only Solana RPC — mint and freeze authority, holder concentration — then scores every token. Watch the flags: a pool younger than one hour, a twenty-four-hour pump over five hundred percent, a mint authority that was never renounced. Every point has a written reason." |
| 1:20–1:45 | Terminal: `tail -n 1 data/decisions.jsonl` (pretty-print if possible); point at `seq`, `prevHash`, `hash`, `reasons`, `citations` | "Every decision is appended to a hash-chained log. Each entry links to the previous one by SHA-256, cites its data source, and lists the rule behind every point. Anyone can replay exactly what the agent saw and why it acted." |
| 1:45–2:15 | Terminal: `cd ../web && sh sync-data.sh && python3 -m http.server 8000`, open `http://localhost:8000`; scroll portfolio + decision list | "The dashboard renders the same real data: the mock vault — one hundred mock SOL at start, at most ten positions — marked to market each cycle, and the full decision history with scores and reasons." |
| 2:15–2:40 | Back to terminal output summary line (decisions + portfolio total); or `cat agent/data/portfolio.json` | "In our latest verified run: twenty new decisions, eighty hash-chained entries in total, and the vault at ninety-nine point zero two mock SOL. When a data source fails — like the public RPC throttling holder lookups — the agent says 'unverified' and scores neutrally instead of guessing." |
| 2:40–2:55 | README "How to run" + repo URL on screen | "TailWatch runs with one command, needs no API key to start, and never touches real funds. Screen, verify, score, decide — and prove it. Thanks for watching." |

Recording checklist:
- [ ] Fresh real cycle run captured (numbers in narration updated to match
      what is on screen if they differ from the 2026-12-12 run above).
- [ ] No `.env`, API key, wallet, or personal info visible in any frame.
- [ ] Terminal font large enough to read at 1080p; notifications muted.
- [ ] Final cut ≤ 3:00; upload (YouTube/Loom/etc. per listing rules) and
      paste the link into §1 above.

---

## 3. Still missing before submission

Can be done without the user:
- [x] Push latest local state to GitHub (2026-12-12 run data, refreshed
      `web/data/`, PROGRESS.md, this draft, demo video) — done 2026-12-12.
- [x] Fix root README "How to run" — done 2026-12-12 (`cd agent &&
      npm install && npm run cycle -- --once`, `.env.example` in `agent/`,
      no-key GeckoTerminal mode + optional Pro cross-check, verified-run
      numbers updated: 80 log entries, 99.02 mock SOL, 10 positions,
      cash 67).
- [x] Demo video produced 2026-12-12: `demo/tailwatch-demo.mp4` (113s,
      1080p, English Piper TTS narration per §2 script, burned-in English
      subtitles + .srt). Still needs owner upload for a public URL.
- [ ] Re-check the Superteam listing for exact required fields, video
      hosting rules, and whether a live demo link is required.
- [ ] Optional: run a few more cycles closer to submission so the log and
      vault look current; optional dashboard deployment (e.g. GitHub Pages)
      for a live link.
- [ ] Optional: CoinGecko Analyst/API key — only if claimed; agent runs
      fine without it (Pro cross-check simply stays off).

Needs the user personally:
- [ ] Upload the ready-made `demo/tailwatch-demo.mp4` (≤3 min) and provide
      the public link (re-record with own voice only if the listing requires it).
- [ ] Log in to Superteam Earn and submit the form (account actions and any
      identity verification are the owner's).
- [ ] Fill name, contact email, country, and the Solana wallet address for
      prize payout; confirm the submitting username.
- [ ] Approve the final push to the public GitHub repo and the submission
      itself before the 2026-12-15 23:59 UTC deadline.
