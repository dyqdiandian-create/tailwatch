// Read-only Solana JSON-RPC. Only three methods are used:
//   getTokenLargestAccounts, getAccountInfo (mint account), getTokenSupply
// is NOT needed — total supply is read out of the mint account data itself.
// No transactions are ever built, sent or signed; no wallet is connected.
import { fetchJson, pace, type RequestBudget } from "./http";
import { CONFIG } from "./config";

export interface HolderStats {
  /** Number of largest-holder entries the RPC returned. */
  holdersSeen: number;
  /** Share of supply held by the top 10 holders, 0..1 (null when unknown). */
  top10Pct: number | null;
  /** Total supply in UI units (null when unknown). */
  supplyUi: number | null;
  /** Null = authority renounced/absent (safe); string = authority pubkey. */
  mintAuthority: string | null | undefined; // undefined = could not read
  freezeAuthority: string | null | undefined;
}

// --- minimal base58 encoder (avoids a dependency for one conversion) ---
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function base58Encode(buf: Buffer): string {
  let zeros = 0;
  while (zeros < buf.length && buf[zeros] === 0) zeros++;
  let num = 0n;
  for (const b of buf) num = (num << 8n) | BigInt(b);
  let out = "";
  while (num > 0n) {
    out = B58[Number(num % 58n)] + out;
    num /= 58n;
  }
  return "1".repeat(zeros) + out;
}

interface RpcEnvelope<T> {
  result?: T;
  error?: { code: number; message: string };
}

async function rpc<T>(
  budget: RequestBudget,
  method: string,
  params: unknown[],
): Promise<T | null> {
  const res = await fetchJson<RpcEnvelope<T>>(
    budget,
    CONFIG.rpcUrl,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      timeoutMs: 20000,
    },
  );
  await pace();
  if (!res || res.error || res.result === undefined) return null;
  return res.result;
}

interface LargestAccounts {
  value: { address: string; uiAmount: number | null; amount: string }[];
}

/** Parse an SPL mint account: authorities, supply, decimals. */
export function parseMintAccount(dataB64: string): {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  supplyUi: number;
} | null {
  const buf = Buffer.from(dataB64, "base64");
  if (buf.length < 82) return null;
  const readAuthority = (offset: number): string | null => {
    if (buf.readUInt32LE(offset) !== 1) return null; // COption None
    return base58Encode(buf.subarray(offset + 4, offset + 36));
  };
  const supplyRaw = buf.readBigUInt64LE(36);
  const decimals = buf[44];
  const supplyUi = Number(supplyRaw) / 10 ** decimals;
  return {
    mintAuthority: readAuthority(0),
    freezeAuthority: readAuthority(46),
    supplyUi: Number.isFinite(supplyUi) ? supplyUi : 0,
  };
}

interface AccountInfo {
  value: { data: [string, string] } | null;
}

/**
 * Read mint / freeze authority + supply from the mint account (1 RPC call).
 * getAccountInfo is lightly throttled on the public node and usually works.
 * Any failure leaves the fields undefined; the scorer treats them as
 * "unverified" instead of crashing the cycle.
 */
export async function fetchMintInfo(
  budget: RequestBudget,
  mint: string,
): Promise<HolderStats> {
  const out: HolderStats = {
    holdersSeen: 0,
    top10Pct: null,
    supplyUi: null,
    mintAuthority: undefined,
    freezeAuthority: undefined,
  };
  const info = await rpc<AccountInfo>(budget, "getAccountInfo", [
    mint,
    { encoding: "base64" },
  ]);
  const data = info?.value?.data;
  if (data && data[1] === "base64") {
    const parsed = parseMintAccount(data[0]);
    if (parsed) {
      out.supplyUi = parsed.supplyUi;
      out.mintAuthority = parsed.mintAuthority;
      out.freezeAuthority = parsed.freezeAuthority;
    }
  }
  return out;
}

/**
 * Top-10 holder concentration (1 RPC call). NOTE: the public mainnet-beta
 * node throttles getTokenLargestAccounts hard per method (HTTP 429 "Too many
 * requests for a specific RPC call", observed 2026-12-09) — so this is only
 * attempted for a few top tokens per cycle, spaced out, and a 429 simply
 * records top10Pct as null ("unverified") instead of failing the cycle.
 * A dedicated RPC URL with a higher quota (SOLANA_RPC_URL) fixes it.
 */
export async function fetchTop10Pct(
  budget: RequestBudget,
  mint: string,
  supplyUi: number | null,
): Promise<{ holdersSeen: number; top10Pct: number | null }> {
  const empty = { holdersSeen: 0, top10Pct: null as number | null };
  if (!supplyUi || supplyUi <= 0) return empty;
  const largest = await rpc<LargestAccounts>(budget, "getTokenLargestAccounts", [mint]);
  if (!largest?.value?.length) return empty;
  const top10 = largest.value
    .slice(0, 10)
    .reduce((s, h) => s + (h.uiAmount ?? 0), 0);
  return { holdersSeen: largest.value.length, top10Pct: top10 / supplyUi };
}
