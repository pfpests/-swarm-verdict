// SWARM VERDICT — server engine.
//
// Fetches a Solana token's real data from CoinGecko (Pro/Analyst),
// computes the council's ten signals, runs the pure rules, and builds
// the full analytics acta. Every figure in the report traces back to
// one of these API responses — scripts/audit-verdict.mjs re-derives
// them from raw calls and compares.
//
// SERVER ONLY (imports ./cg, which reads the API key).

import {
  baseTokenAddress,
  poolOhlcv,
  tokenInfo,
  tokenPools,
  topHolders,
  trendingPools,
  type CgPool,
} from "../cg";
import { runCouncil, tallyOf, type Signals } from "./rules";
import type {
  HolderRow,
  NumParam,
  PointSpec,
  PoolRow,
  TokenAnalytics,
  VerdictReport,
} from "./pests";

const num = (v: string | number | null | undefined): number | null => {
  if (v == null) return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

export class TokenNotFoundError extends Error {}

export async function buildVerdict(tokenAddress: string): Promise<VerdictReport> {
  const [info, pools] = await Promise.all([
    tokenInfo(tokenAddress).catch(() => null),
    tokenPools(tokenAddress).catch(() => [] as CgPool[]),
  ]);
  if (!info && pools.length === 0) {
    throw new TokenNotFoundError(tokenAddress);
  }

  // Main pool = highest reserve.
  const sorted = [...pools].sort(
    (a, b) =>
      (num(b.attributes.reserve_in_usd) ?? 0) - (num(a.attributes.reserve_in_usd) ?? 0),
  );
  const main = sorted[0] ?? null;
  const a = main?.attributes;

  const poolAddress = main?.attributes.address ?? null;
  const [hourly, daily, holders, trending] = await Promise.all([
    poolAddress ? poolOhlcv(poolAddress, "hour", 100).catch(() => [] as number[][]) : [],
    poolAddress ? poolOhlcv(poolAddress, "day", 10).catch(() => [] as number[][]) : [],
    topHolders(tokenAddress),
    trendingPools().catch(() => null),
  ]);

  // ---- Signals ----
  const change24hPct = a ? num(a.price_change_percentage?.h24) : null;
  const change1hPct = a ? num(a.price_change_percentage?.h1) : null;
  const tx24 = a?.transactions?.h24 ?? null;
  const buys24h = tx24?.buys ?? null;
  const sells24h = tx24?.sells ?? null;
  const liquidityUsd = a ? num(a.reserve_in_usd) : null;

  let poolAgeHours: number | null = null;
  if (a?.pool_created_at) {
    const created = Date.parse(a.pool_created_at);
    if (Number.isFinite(created)) poolAgeHours = (Date.now() - created) / 3_600_000;
  }

  // VESPA: mean hourly (h-l)/c over the last 24 hourly candles.
  let hourlyVolPct: number | null = null;
  if (hourly.length >= 12) {
    const last = hourly.slice(-24);
    const vals = last
      .filter((c) => c[4] > 0)
      .map((c) => ((c[2] - c[3]) / c[4]) * 100);
    if (vals.length >= 12) hourlyVolPct = vals.reduce((s, v) => s + v, 0) / vals.length;
  }

  // CICADA: volume of the last 24 hourly candles vs the previous 24.
  let volumeBurstX: number | null = null;
  if (hourly.length >= 40) {
    const last24 = hourly.slice(-24).reduce((s, c) => s + (c[5] ?? 0), 0);
    const prev24 = hourly.slice(-48, -24).reduce((s, c) => s + (c[5] ?? 0), 0);
    if (prev24 > 0) volumeBurstX = last24 / prev24;
  }

  // HOVER: last close vs mean of the previous 7 daily closes.
  let priceVs7dPct: number | null = null;
  if (daily.length >= 5) {
    const closes = daily.map((c) => c[4]).filter((v) => v > 0);
    if (closes.length >= 5) {
      const prev = closes.slice(-8, -1);
      const mean = prev.reduce((s, v) => s + v, 0) / prev.length;
      const last = closes[closes.length - 1];
      if (mean > 0) priceVs7dPct = ((last - mean) / mean) * 100;
    }
  }

  // JACK: top-10 concentration, excluding LP-labelled wallets.
  let top10Pct: number | null = null;
  const holderRows: HolderRow[] = (holders ?? []).map((h) => ({
    rank: h.rank,
    label: h.label,
    address: h.address,
    percentage: h.percentage,
    isLp: (h.label ?? "").toUpperCase().includes("LP"),
  }));
  if (holders && holders.length > 0) {
    const exLp = holders.filter(
      (h) => !(h.label ?? "").toUpperCase().includes("LP"),
    );
    top10Pct = exLp.slice(0, 10).reduce((s, h) => s + h.percentage, 0);
  }

  // MAGPIE: is this token the base of any trending Solana pool?
  let inTrending: boolean | null = null;
  if (trending) {
    inTrending = trending.pools.some((p) => baseTokenAddress(p) === tokenAddress);
  }

  const volume24hUsd = info ? num(info.volume_usd?.h24) : a ? num(a.volume_usd?.h24) : null;
  const marketCapUsd = info ? num(info.market_cap_usd) : a ? num(a.market_cap_usd) : null;
  const fdvUsd = info ? num(info.fdv_usd) : a ? num(a.fdv_usd) : null;
  const sizeUsd = marketCapUsd ?? fdvUsd;
  const turnoverPct =
    volume24hUsd != null && sizeUsd != null && sizeUsd > 0
      ? (volume24hUsd / sizeUsd) * 100
      : null;

  const signals: Signals = {
    change24hPct,
    buys24h,
    sells24h,
    liquidityUsd,
    hourlyVolPct,
    priceVs7dPct,
    inTrending,
    turnoverPct,
    volumeBurstX,
    poolAgeHours,
    top10Pct,
  };

  const votes = runCouncil(signals);
  const tally = tallyOf(votes);
  const dataVotes = tally.buy + tally.sell;

  let verdictLineKey: string;
  let verdictLineNums: NumParam[] = [];
  if (dataVotes < 4) {
    verdictLineKey = "verdict.line.few";
    verdictLineNums = [{ v: dataVotes, k: "int" }];
  } else if (tally.verdict === "BUY") {
    verdictLineKey = "verdict.line.buy";
    verdictLineNums = [
      { v: tally.buy, k: "int" },
      { v: tally.sell, k: "int" },
    ];
  } else if (tally.verdict === "SELL") {
    verdictLineKey = "verdict.line.sell";
    verdictLineNums = [
      { v: tally.sell, k: "int" },
      { v: tally.buy, k: "int" },
    ];
  } else {
    verdictLineKey = "verdict.line.tie";
    verdictLineNums = [
      { v: tally.buy, k: "int" },
      { v: tally.sell, k: "int" },
    ];
  }

  // ---- WHY BUY / WHY SELL (same data, written thresholds) ----
  const whyBuy: PointSpec[] = [];
  const whySell: PointSpec[] = [];
  const ageParam = (h: number): NumParam => ({ v: h, k: "age" as NumParam["k"] });

  if (liquidityUsd != null) {
    if (liquidityUsd >= 50_000) whyBuy.push({ key: "why.liqDeep", nums: [{ v: liquidityUsd, k: "usd" }] });
    else whySell.push({ key: "why.liqThin", nums: [{ v: liquidityUsd, k: "usd" }] });
  }
  if (change24hPct != null) {
    if (change24hPct >= 0) whyBuy.push({ key: "why.momUp", nums: [{ v: change24hPct, k: "pct" }] });
    else {
      whySell.push({ key: "why.momDown", nums: [{ v: change24hPct, k: "pct" }] });
      if (change24hPct <= -30) whySell.push({ key: "why.crash", nums: [{ v: change24hPct, k: "pct" }] });
    }
  }
  if (poolAgeHours != null) {
    if (poolAgeHours >= 72) whyBuy.push({ key: "why.ageOld", nums: [ageParam(poolAgeHours)] });
    else whySell.push({ key: "why.ageNew", nums: [ageParam(poolAgeHours)] });
  }
  if (top10Pct != null) {
    if (top10Pct <= 30) whyBuy.push({ key: "why.concSpread", nums: [{ v: top10Pct, k: "pctPlain" as NumParam["k"] }] });
    else whySell.push({ key: "why.concHigh", nums: [{ v: top10Pct, k: "pctPlain" as NumParam["k"] }] });
  }
  if (turnoverPct != null) {
    if (turnoverPct >= 25) whyBuy.push({ key: "why.turnHot", nums: [{ v: turnoverPct, k: "pctPlain" as NumParam["k"] }] });
    else whySell.push({ key: "why.turnCold", nums: [{ v: turnoverPct, k: "pctPlain" as NumParam["k"] }] });
  }
  if (priceVs7dPct != null) {
    if (priceVs7dPct >= 0) whyBuy.push({ key: "why.trendUp", nums: [{ v: priceVs7dPct, k: "pct" }] });
    else whySell.push({ key: "why.trendDown", nums: [{ v: priceVs7dPct, k: "pct" }] });
  }
  if (volumeBurstX != null) {
    if (volumeBurstX >= 1) whyBuy.push({ key: "why.burst", nums: [{ v: volumeBurstX, k: "x" }] });
    else whySell.push({ key: "why.fade", nums: [{ v: volumeBurstX, k: "x" }] });
  }
  if (hourlyVolPct != null) {
    if (hourlyVolPct <= 8) whyBuy.push({ key: "why.calm", nums: [{ v: hourlyVolPct, k: "pctPlain" as NumParam["k"] }] });
    else whySell.push({ key: "why.wild", nums: [{ v: hourlyVolPct, k: "pctPlain" as NumParam["k"] }] });
  }
  if (buys24h != null && sells24h != null) {
    const nums: NumParam[] = [
      { v: buys24h, k: "int" },
      { v: sells24h, k: "int" },
    ];
    if (sells24h > buys24h) whySell.push({ key: "why.sellPress", nums });
    else whyBuy.push({ key: "why.buyPress", nums });
  }
  if (inTrending === true) whyBuy.push({ key: "why.trending", nums: [] });

  // ---- Flags ----
  const flags: string[] = [];
  if (poolAgeHours != null && poolAgeHours < 24) flags.push("flag.youngPool");
  if (liquidityUsd != null && liquidityUsd < 25_000) flags.push("flag.thinLiq");
  if (top10Pct != null && top10Pct > 30) flags.push("flag.conc");
  if (change24hPct != null && change24hPct <= -30) flags.push("flag.crash");
  if (hourlyVolPct != null && hourlyVolPct > 15) flags.push("flag.wild");

  const poolRows: PoolRow[] = sorted.slice(0, 5).map((p) => ({
    address: p.attributes.address,
    name: p.attributes.name,
    dex: p.relationships?.dex?.data?.id ?? null,
    liquidityUsd: num(p.attributes.reserve_in_usd),
    volume24hUsd: num(p.attributes.volume_usd?.h24),
    createdAt: p.attributes.pool_created_at,
  }));

  const analytics: TokenAnalytics = {
    tokenAddress,
    name: info?.name ?? a?.name?.split(" / ")[0] ?? "Unknown",
    symbol: info?.symbol ?? "",
    imageUrl: info?.image_url ?? null,
    priceUsd: info ? num(info.price_usd) : a ? num(a.base_token_price_usd) : null,
    change24hPct,
    change1hPct,
    fdvUsd,
    marketCapUsd,
    liquidityUsd,
    totalLiquidityUsd: info ? num(info.total_reserve_in_usd) : null,
    volume24hUsd,
    poolAgeHours,
    poolCreatedAt: a?.pool_created_at ?? null,
    mainPoolName: a?.name ?? null,
    mainPoolDex: main?.relationships?.dex?.data?.id ?? null,
    buys24h,
    sells24h,
    buyers24h: tx24?.buyers ?? null,
    sellers24h: tx24?.sellers ?? null,
    top10HoldersPct: top10Pct,
    holders: holderRows,
    pools: poolRows,
    candles: hourly.slice(-48),
    flags,
    fetchedAt: Date.now(),
  };

  return {
    analytics,
    votes,
    tally: { buy: tally.buy, sell: tally.sell, noData: tally.noData },
    verdict: tally.verdict,
    verdictLineKey,
    verdictLineNums,
    whyBuy,
    whySell,
  };
}
