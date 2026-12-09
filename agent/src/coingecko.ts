// Optional CoinGecko Pro cross-check. Only used when COINGECKO_API_KEY is set:
// one batched simple/token_price call prices every universe mint at once.
// GeckoTerminal stays the primary pool source — the Pro API has no pool
// endpoints — so the key is a cross-check, never a requirement.
import { fetchJson, pace, type RequestBudget } from "./http";

const PRO = "https://pro-api.coingecko.com/api/v3";

export async function fetchProPrices(
  budget: RequestBudget,
  apiKey: string,
  mints: string[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!apiKey || mints.length === 0) return out;
  const url =
    `${PRO}/simple/token_price/solana` +
    `?contract_addresses=${encodeURIComponent(mints.join(","))}&vs_currencies=usd`;
  const res = await fetchJson<Record<string, { usd?: number }>>(budget, url, {
    headers: { "x-cg-pro-api-key": apiKey },
  });
  await pace();
  if (!res) return out;
  for (const [mint, v] of Object.entries(res)) {
    if (typeof v?.usd === "number" && Number.isFinite(v.usd)) out.set(mint, v.usd);
  }
  return out;
}
