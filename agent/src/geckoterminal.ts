// GeckoTerminal public API (api.geckoterminal.com, no key needed) — the
// primary data source. Pool list responses already carry price, 24h change,
// liquidity, 24h volume and 24h buy/sell counts, so most scoring inputs come
// from just two calls per cycle (trending + new pools).
import { fetchJson, pace, type RequestBudget } from "./http";

export interface PoolInfo {
  poolAddress: string;
  dex: string;
  baseMint: string;
  symbol: string;
  name: string;
  priceUsd: number | null;
  priceChange24h: number | null; // percent, e.g. 105.3 means +105.3%
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  buys24h: number | null;
  sells24h: number | null;
  poolCreatedAt: string | null;
  fdvUsd: number | null;
}

const GT = "https://api.geckoterminal.com/api/v2";

interface GtPoolItem {
  id: string;
  attributes: {
    address: string;
    name: string;
    base_token_price_usd: string | null;
    pool_created_at: string | null;
    reserve_in_usd: string | null;
    fdv_usd: string | null;
    price_change_percentage: { h24?: string };
    volume_usd: { h24?: string };
    transactions: { h24?: { buys?: number; sells?: number } };
  };
  relationships: {
    base_token: { data: { id: string } };
    dex: { data: { id: string } };
  };
}

function num(s: string | null | undefined): number | null {
  if (s === null || s === undefined || s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parsePool(item: GtPoolItem): PoolInfo | null {
  const a = item.attributes;
  const mint = item.relationships?.base_token?.data?.id?.replace(/^solana_/, "") ?? "";
  if (!mint) return null;
  // Pool name is "SYMBOL / QUOTE" (e.g. "LIANG / SOL").
  const symbol = (a.name ?? "").split("/")[0].trim() || mint.slice(0, 8);
  return {
    poolAddress: a.address,
    dex: item.relationships?.dex?.data?.id ?? "unknown",
    baseMint: mint,
    symbol,
    name: symbol,
    priceUsd: num(a.base_token_price_usd),
    priceChange24h: num(a.price_change_percentage?.h24),
    liquidityUsd: num(a.reserve_in_usd),
    volume24hUsd: num(a.volume_usd?.h24),
    buys24h: a.transactions?.h24?.buys ?? null,
    sells24h: a.transactions?.h24?.sells ?? null,
    poolCreatedAt: a.pool_created_at ?? null,
    fdvUsd: num(a.fdv_usd),
  };
}

async function fetchPoolList(
  budget: RequestBudget,
  path: string,
): Promise<PoolInfo[]> {
  const res = await fetchJson<{ data: GtPoolItem[] }>(budget, `${GT}${path}`);
  await pace();
  if (!res?.data) return [];
  const out: PoolInfo[] = [];
  for (const item of res.data) {
    const p = parsePool(item);
    if (p) out.push(p);
  }
  return out;
}

export const fetchTrendingPools = (b: RequestBudget) =>
  fetchPoolList(b, "/networks/solana/trending_pools");

export const fetchNewPools = (b: RequestBudget) =>
  fetchPoolList(b, "/networks/solana/new_pools");

interface OhlcvResponse {
  data: { attributes: { ohlcv_list: [number, number, number, number, number, number][] } };
}

/** Daily OHLCV (7 days) for one pool. Returns daily closes, oldest first. */
export async function fetchOhlcvCloses(
  budget: RequestBudget,
  poolAddress: string,
): Promise<number[] | null> {
  const res = await fetchJson<OhlcvResponse>(
    budget,
    `${GT}/networks/solana/pools/${poolAddress}/ohlcv/day?aggregate=1&limit=7`,
  );
  await pace();
  const list = res?.data?.attributes?.ohlcv_list;
  if (!list || list.length < 2) return null;
  return list.map((c) => Number(c[4])).filter((n) => Number.isFinite(n));
}

/** Token detail (name/symbol) for one mint, used only as a fallback. */
export async function fetchTokenMeta(
  budget: RequestBudget,
  mint: string,
): Promise<{ name: string; symbol: string } | null> {
  const res = await fetchJson<{
    data: { attributes: { name: string; symbol: string } };
  }>(budget, `${GT}/networks/solana/tokens/${mint}?include=top_pools`);
  await pace();
  const a = res?.data?.attributes;
  if (!a) return null;
  return { name: a.name ?? "", symbol: a.symbol ?? "" };
}
