// Mock-SOL paper vault (DRY_RUN). 100 mock SOL at genesis; ENTER opens a
// paper position, EXIT closes it. Positions are marked to market every cycle
// from the live pool price. No real SOL ever moves.
import { CONFIG } from "./config";

export interface Position {
  mint: string;
  symbol: string;
  amountSol: number;
  entryPrice: number;
  currentPrice: number;
  pnlPct: number;
}

export interface Portfolio {
  cashSol: number;
  positions: Position[];
  totalValueSol: number;
  totalPnlPct: number;
  updatedAt: string;
}

export function emptyPortfolio(now: Date): Portfolio {
  return {
    cashSol: CONFIG.startCashSol,
    positions: [],
    totalValueSol: CONFIG.startCashSol,
    totalPnlPct: 0,
    updatedAt: now.toISOString(),
  };
}

export function loadPortfolio(raw: unknown, now: Date): Portfolio {
  if (!raw || typeof raw !== "object") return emptyPortfolio(now);
  const p = raw as Partial<Portfolio>;
  const positions = Array.isArray(p.positions) ? (p.positions as Position[]) : [];
  return {
    cashSol: typeof p.cashSol === "number" ? p.cashSol : CONFIG.startCashSol,
    positions,
    totalValueSol: typeof p.totalValueSol === "number" ? p.totalValueSol : CONFIG.startCashSol,
    totalPnlPct: typeof p.totalPnlPct === "number" ? p.totalPnlPct : 0,
    updatedAt: now.toISOString(),
  };
}

/** Mark every position to the latest known price; drop nothing. */
export function markToMarket(
  portfolio: Portfolio,
  prices: Map<string, number>,
  now: Date,
): Portfolio {
  let positionsValue = 0;
  for (const pos of portfolio.positions) {
    const px = prices.get(pos.mint);
    if (px !== undefined && px > 0) pos.currentPrice = px;
    pos.pnlPct =
      pos.entryPrice > 0 ? ((pos.currentPrice - pos.entryPrice) / pos.entryPrice) * 100 : 0;
    positionsValue += pos.amountSol * (pos.currentPrice / pos.entryPrice);
  }
  const totalValueSol = portfolio.cashSol + positionsValue;
  return {
    ...portfolio,
    totalValueSol: Math.round(totalValueSol * 1e6) / 1e6,
    totalPnlPct:
      Math.round(((totalValueSol - CONFIG.startCashSol) / CONFIG.startCashSol) * 10000) / 100,
    updatedAt: now.toISOString(),
  };
}
