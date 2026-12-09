// TailWatch agent configuration. All values overridable via environment.
// The agent is DRY_RUN only: it never sends a transaction, never connects a
// wallet and never signs anything. All SOL figures are mock/paper numbers.
import "dotenv/config";

export const CONFIG = {
  /** Solana JSON-RPC endpoint, read-only calls only. */
  rpcUrl: process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
  /** Optional CoinGecko Pro key. Absent => public GeckoTerminal only. */
  cgApiKey: process.env.COINGECKO_API_KEY || "",
  /** Minutes between cycles in loop mode. */
  pollMinutes: Number(process.env.POLL_MINUTES || 15),
  dataDir: process.env.DATA_DIR || "./data",
  /** Hard cap on external HTTP requests per cycle (all sources combined). */
  requestBudget: Number(process.env.REQUEST_BUDGET || 20),
  /** How many top-by-liquidity tokens get mint-account enrichment per cycle. */
  maxEnrich: Number(process.env.MAX_ENRICH || 8),
  /** How many top tokens get a getTokenLargestAccounts attempt per cycle.
   * Kept small: the public node throttles this method hard (HTTP 429). */
  maxLargest: Number(process.env.MAX_LARGEST || 4),
  /** Mock vault: starting paper balance. */
  startCashSol: Number(process.env.START_CASH_SOL || 100),
  maxPositions: Number(process.env.MAX_POSITIONS || 10),
  maxPerPositionSol: Number(process.env.MAX_PER_POSITION_SOL || 5),
  /** Hours a mint must wait after an ENTER before it can ENTER again. */
  cooldownHours: Number(process.env.COOLDOWN_HOURS || 24),
  dryRun: true,
};

/** Mints that are never screened: SOL / wSOL and mainstream stablecoins. */
export const SKIP_MINTS = new Set<string>([
  "So11111111111111111111111111111111111111112", // wSOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXoW", // pyUSD
]);

/** Symbols that are never screened (covers stables whose mint we did not list). */
export const SKIP_SYMBOLS = new Set<string>([
  "SOL", "WSOL", "USDC", "USDT", "USD", "DAI", "USDE", "FDUSD", "PYUSD",
  "USD1", "USDS", "JITOSOL", "MSOL", "STSOL",
]);
