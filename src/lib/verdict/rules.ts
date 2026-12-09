// THE COUNCIL'S RULES — pure functions, no network, no clock.
//
// Each pest votes from ONE declared signal and ONE written threshold.
// The same thresholds are printed in the README and shown in the UI:
// the vote is computed from the rule, never the other way round.
// A signal that has no data produces NO_DATA — never an invented vote.
//
// Test: node scripts/check-rules.mjs

import type { PestVote, VoteKind } from "./pests";

export interface Signals {
  /** Main pool 24h price change, %. */
  change24hPct: number | null;
  /** Main pool trade counts, last 24h. */
  buys24h: number | null;
  sells24h: number | null;
  /** Main pool reserve, USD. */
  liquidityUsd: number | null;
  /** Mean hourly (high-low)/close over the last 24 hourly candles, %. */
  hourlyVolPct: number | null;
  /** Price vs mean of the previous 7 daily closes, %. */
  priceVs7dPct: number | null;
  /** Token's base address appears in CoinGecko trending Solana pools.
   *  null = the trending call itself failed. */
  inTrending: boolean | null;
  /** 24h volume / market size (mcap, else FDV), %. */
  turnoverPct: number | null;
  /** Last-24h hourly volume / previous-24h hourly volume. */
  volumeBurstX: number | null;
  /** Age of the main pool, hours. */
  poolAgeHours: number | null;
  /** Top-10 holder concentration (excl. LP-labelled wallets), %. */
  top10Pct: number | null;
}

export const THRESHOLDS = {
  jackTop10MaxPct: 30, // top 10 above this = too concentrated
  gadflyMinLiquidityUsd: 50_000, // main pool reserve floor
  vespaMaxHourlyVolPct: 8, // mean hourly swing ceiling
  drosMinAgeHours: 72, // pool must survive 3 days
  midgeMinTurnoverPct: 25, // 24h volume vs market size floor
  cicadaMinBurstX: 1, // today must be at least as loud as yesterday
} as const;

const buy = (
  pestId: string,
  figure: PestVote["figure"],
  reasonKey: string,
  reasonNums: PestVote["reasonNums"] = [],
): PestVote => ({ pestId, vote: "BUY", figure, reasonKey, reasonNums });

const sell = (
  pestId: string,
  figure: PestVote["figure"],
  reasonKey: string,
  reasonNums: PestVote["reasonNums"] = [],
): PestVote => ({ pestId, vote: "SELL", figure, reasonKey, reasonNums });

const noData = (pestId: string, reasonKey: string): PestVote => ({
  pestId,
  vote: "NO_DATA",
  figure: null,
  reasonKey,
  reasonNums: [],
});

// FIB — momentum: rides the 24h move.
export function voteFib(s: Signals): PestVote {
  if (s.change24hPct == null) return noData("fib", "reason.fib.nodata");
  const fig = { kind: "pct", value: s.change24hPct } as const;
  return s.change24hPct >= 0
    ? buy("fib", fig, "reason.fib.buy")
    : sell("fib", fig, "reason.fib.sell");
}

// JACK — holder concentration: top 10 wallets (excl. LP) over 30% is
// too few hands on the rug.
export function voteJack(s: Signals): PestVote {
  if (s.top10Pct == null) return noData("jack", "reason.jack.nodata");
  const fig = { kind: "pctPlain", value: s.top10Pct } as const;
  const nums = [{ v: s.top10Pct, k: "pct" as const }];
  return s.top10Pct <= THRESHOLDS.jackTop10MaxPct
    ? buy("jack", fig, "reason.jack.buy", nums)
    : sell("jack", fig, "reason.jack.sell", nums);
}

// SKEETER — sell pressure: real buys vs sells in the main pool, 24h.
export function voteSkeeter(s: Signals): PestVote {
  if (s.buys24h == null || s.sells24h == null)
    return noData("skeeter", "reason.skeeter.nodata");
  const fig = { kind: "pair", buys: s.buys24h, sells: s.sells24h } as const;
  const nums = [
    { v: s.buys24h, k: "int" as const },
    { v: s.sells24h, k: "int" as const },
  ];
  return s.sells24h > s.buys24h
    ? sell("skeeter", fig, "reason.skeeter.sell", nums)
    : buy("skeeter", fig, "reason.skeeter.buy", nums);
}

// GADFLY — liquidity: at least $50k parked in the main pool.
export function voteGadfly(s: Signals): PestVote {
  if (s.liquidityUsd == null) return noData("gadfly", "reason.gadfly.nodata");
  const fig = { kind: "usd", value: s.liquidityUsd } as const;
  const nums = [{ v: s.liquidityUsd, k: "usd" as const }];
  return s.liquidityUsd >= THRESHOLDS.gadflyMinLiquidityUsd
    ? buy("gadfly", fig, "reason.gadfly.buy", nums)
    : sell("gadfly", fig, "reason.gadfly.sell", nums);
}

// VESPA — volatility: mean hourly swing over 8% is a rollercoaster.
export function voteVespa(s: Signals): PestVote {
  if (s.hourlyVolPct == null) return noData("vespa", "reason.vespa.nodata");
  const fig = { kind: "pctPlain", value: s.hourlyVolPct } as const;
  const nums = [{ v: s.hourlyVolPct, k: "pct" as const }];
  return s.hourlyVolPct <= THRESHOLDS.vespaMaxHourlyVolPct
    ? buy("vespa", fig, "reason.vespa.buy", nums)
    : sell("vespa", fig, "reason.vespa.sell", nums);
}

// DROS — pool age: trusts pools that survived their first 3 days.
export function voteDros(s: Signals): PestVote {
  if (s.poolAgeHours == null) return noData("dros", "reason.dros.nodata");
  const fig = { kind: "age", hours: s.poolAgeHours } as const;
  return s.poolAgeHours >= THRESHOLDS.drosMinAgeHours
    ? buy("dros", fig, "reason.dros.buy")
    : sell("dros", fig, "reason.dros.sell");
}

// MAGPIE — the crowd: CoinGecko trending Solana pools. Absence from the
// list is not a sell signal — she only votes on a crowd she can see.
export function voteMagpie(s: Signals): PestVote {
  if (s.inTrending == null) return noData("magpie", "reason.magpie.nodata");
  if (!s.inTrending) return noData("magpie", "reason.magpie.notTrending");
  const fig = { kind: "key", key: "figure.trending" } as const;
  return (s.change24hPct ?? 0) >= 0
    ? buy("magpie", fig, "reason.magpie.buy")
    : sell("magpie", fig, "reason.magpie.sell");
}

// HOVER — trend: price vs its own 7-day average.
export function voteHover(s: Signals): PestVote {
  if (s.priceVs7dPct == null) return noData("hover", "reason.hover.nodata");
  const fig = { kind: "pct", value: s.priceVs7dPct } as const;
  return s.priceVs7dPct >= 0
    ? buy("hover", fig, "reason.hover.buy")
    : sell("hover", fig, "reason.hover.sell");
}

// MIDGE — turnover: 24h volume vs market size; under 25% is a ghost town.
export function voteMidge(s: Signals): PestVote {
  if (s.turnoverPct == null) return noData("midge", "reason.midge.nodata");
  const fig = { kind: "pctPlain", value: s.turnoverPct } as const;
  const nums = [{ v: s.turnoverPct, k: "pct" as const }];
  return s.turnoverPct >= THRESHOLDS.midgeMinTurnoverPct
    ? buy("midge", fig, "reason.midge.buy", nums)
    : sell("midge", fig, "reason.midge.sell", nums);
}

// CICADA — volume burst: today's noise vs yesterday's.
export function voteCicada(s: Signals): PestVote {
  if (s.volumeBurstX == null) return noData("cicada", "reason.cicada.nodata");
  const fig = { kind: "x", value: s.volumeBurstX } as const;
  const nums = [{ v: s.volumeBurstX, k: "x" as const }];
  return s.volumeBurstX >= THRESHOLDS.cicadaMinBurstX
    ? buy("cicada", fig, "reason.cicada.buy", nums)
    : sell("cicada", fig, "reason.cicada.sell", nums);
}

/** The full council, in CANON order. */
export function runCouncil(s: Signals): PestVote[] {
  return [
    voteFib(s),
    voteJack(s),
    voteSkeeter(s),
    voteGadfly(s),
    voteVespa(s),
    voteDros(s),
    voteMagpie(s),
    voteHover(s),
    voteMidge(s),
    voteCicada(s),
  ];
}

export function tallyOf(votes: PestVote[]): {
  buy: number;
  sell: number;
  noData: number;
  verdict: "BUY" | "SELL" | "NO_CALL";
} {
  const buyN = votes.filter((v) => v.vote === ("BUY" as VoteKind)).length;
  const sellN = votes.filter((v) => v.vote === "SELL").length;
  const noData = votes.length - buyN - sellN;
  let verdict: "BUY" | "SELL" | "NO_CALL" = "NO_CALL";
  if (buyN + sellN >= 4) {
    if (buyN > sellN) verdict = "BUY";
    else if (sellN > buyN) verdict = "SELL";
  }
  return { buy: buyN, sell: sellN, noData, verdict };
}
