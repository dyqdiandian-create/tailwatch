# TailWatch — Progress

## 2026-12-09 09:53 — User approved the build

- User gave the go-ahead to build Long Tail (AI agents track).
- Rules verified: official Superteam Earn AI agents listing page, cross-checked against Solana Compass.
- Competition: Long Tail: CoinGecko API hackathon on Solana — $31,250 USDC cash + API plans + 8 Seeker phones, 5 tracks, 25 places; AI agents track is the fit.
- Deadline: 2026-12-15 23:59 UTC (= 2026-12-16 07:59 CST); results 2026-12-22.
- Free Analyst plan claim deadline: 2026-12-12 23:59 UTC (separate owner).

## 2026-12-09 — Scaffold complete

- Repo structure created: `README.md`, `CONCEPT.md`, `PLAN.md`, `PROGRESS.md`, `LICENSE` (MIT), `.gitignore` (ignores `node_modules`, `.env`; `data/*.jsonl` decision logs are committed as public evidence).
- `agent/` and `web/` directories created with `.gitkeep` (core agent code and dashboard are separate owners' work).
- GitHub public repo `dyqdiandian-create/tailwatch` created; initial commit pushed.
- Ledger `~/workspace/makefun/bounty-scan/ledger.md` updated: Long Tail row status changed from "待用户确认" to "构建中（12-09 开建，AI agents 赛道，截止 12-15 23:59 UTC）".

## Next

- Core agent development (separate owner).
- Dashboard in `web/` (separate owner).
- 12-10–11 integration; 12-12 live test + Analyst claim; 12-13–14 demo video; 12-14–15 submission.

## 2026-12-09 10:17 — 三路全部完成并核查通过
- 脚手架：仓库 https://github.com/dyqdiandian-create/tailwatch，初始提交 80ab83f。
- Agent 核心：TypeScript，两轮实测 + 协调员独立复跑一轮（48 秒，20 条决策）均真实跑通；决策日志 60 条，哈希链复算通过；模拟金库 10 仓、现金 67 mock SOL、总值 99.96（-0.04%）。已知限制：公共 Solana RPC 对 getTokenLargestAccounts 限流（429），集中度暂记“未核实”+8 中性分；CoinGecko Pro 路径未测（无 key）。
- 看板：静态单页已同步真实数据，可本地预览。
- 待办：Analyst 免费计划申领（12-12 23:59 UTC 前，需浏览器填表，父级安排）；演示视频 ≤3 分钟（12-13–14）；Superteam Earn 提交（12-14–15）。

## 2026-12-12 — 实跑一轮（DRY_RUN，无 key 模式）

- 命令：`cd agent && npm run cycle -- --once`（未设置 `COINGECKO_API_KEY`，走公开 GeckoTerminal 主数据源；CoinGecko Pro 交叉核价未启用）。耗时约 69 秒，退出码 0，无报错。
- 数据：GeckoTerminal trending 20 池 + new 20 池，去重/跳过 SOL 与主流稳定币后 universe 20 个代币；Solana 只读 RPC 丰富 8 个代币的 mint/freeze authority；top-10 持仓集中度 0/4 解析成功（公共 RPC 对 `getTokenLargestAccounts` 限流的已知限制，集中度记“未核实”+中性分）；请求预算用满 20/20。
- 决策：新增 20 条（WATCH 15、FLAG 5、ENTER 0、SKIP 0、EXIT 0），决策日志 60 → 80 条；哈希链逐条 prevHash 链接复核通过（seq 1–80）。
- 模拟金库：现金 67.00 mock SOL、持仓 10 个、总值 99.02 mock SOL（-0.98%，起始 100）；本轮无新开仓/平仓（持仓已满 10 个且无 ENTER），仅按市价重估。
- 看板：已跑 `sh web/sync-data.sh` 刷新 `web/data/`（portfolio/universe 拷贝、decisions.json 80 条，JSON 校验通过）。
- 限制：无 CoinGecko API key 时 Pro 路径未测；集中度覆盖需专用 RPC 端点（`SOLANA_RPC_URL`）才能改善。DRY_RUN 全程：无钱包、无签名、无交易。
- 待办不变：演示视频 ≤3 分钟（12-13–14，脚本见 SUBMISSION-DRAFT.md）；Superteam Earn 提交（12-14–15，截止 2026-12-15 23:59 UTC）；提交前需把本轮数据与提交稿推送到 GitHub 公开仓库（本轮未推送）。

## 2026-12-12 — README 修复 + 演示视频 + 推送

- 根 README「How to run」已修正：`cd agent && npm install && npm run cycle -- --once`，`.env.example` 在 `agent/`；无 key 走公开 GeckoTerminal，有 `COINGECKO_API_KEY` 启用 Pro 交叉核价；新增 12-12 实测段（日志 80 条、金库 99.02 mock SOL、-0.98%、10 持仓、现金 67）；Solana 只读方法口径与实测对齐（getAccountInfo + getTokenLargestAccounts）。
- 演示视频 `demo/tailwatch-demo.mp4`：113 秒、1920×1080 H.264、约 12MB；按 SUBMISSION-DRAFT 分镜 7 幕（标题→架构/DRY_RUN→实跑终端→哈希链日志→看板→实测数据→运行方式），画面全部用 12-12 真实数据渲染；英文旁白 Piper TTS（en_US-lessac-medium，本地离线；edge-tts 经代理 WebSocket 超时不可用），英文字幕烧录 + `demo/tailwatch-demo.srt`。ffprobe 验证时长 ≤180 秒，抽帧目检通过。待用户上传拿公开链接填 Superteam 表单。
