// The council of ten. Order is fixed (CANON order). Art is the OFFICIAL
// simple sheet of each pest, served from /characters/<id>.png — placed
// as-is in the UI, never redrawn, never substituted.
//
// Text is NOT stored here: signal names, rules and reasons live in the
// i18n dictionaries (src/lib/i18n) so the whole council speaks all 17
// FIB locales. Pest names and the words BUY / SELL are never translated.

import type { NumKind } from "../format";

export interface PestMeta {
  id: string;
  /** Display name — never translated. */
  name: string;
  /** i18n key suffix for this pest's signal + rule + reasons. */
  key: string;
  /** Resting sticker tilt on the wall, degrees — every pest sits at its
   *  own angle, like real stickers slapped up one by one. */
  tilt: number;
}

export const PESTS: PestMeta[] = [
  { id: "fib", name: "FIB", key: "fib", tilt: -2.2 },
  { id: "jack", name: "JACK", key: "jack", tilt: 1.6 },
  { id: "skeeter", name: "SKEETER", key: "skeeter", tilt: -1.2 },
  { id: "gadfly", name: "GADFLY", key: "gadfly", tilt: 2.4 },
  { id: "vespa", name: "VESPA", key: "vespa", tilt: -2.8 },
  { id: "dros", name: "DROS", key: "dros", tilt: 1.1 },
  { id: "magpie", name: "MAGPIE", key: "magpie", tilt: -1.7 },
  { id: "hover", name: "HOVER", key: "hover", tilt: 2.9 },
  { id: "midge", name: "MIDGE", key: "midge", tilt: -0.8 },
  { id: "cicada", name: "CICADA", key: "cicada", tilt: 1.9 },
];

export type VoteKind = "BUY" | "SELL" | "NO_DATA";

/** How a vote's headline figure is rendered, per locale. */
export type FigureSpec =
  | { kind: "pct"; value: number }
  | { kind: "usd"; value: number }
  | { kind: "pair"; buys: number; sells: number }
  | { kind: "age"; hours: number }
  | { kind: "x"; value: number }
  | { kind: "pctPlain"; value: number }
  | { kind: "key"; key: string };

export interface NumParam {
  v: number;
  k: NumKind;
}

export interface PestVote {
  pestId: string;
  vote: VoteKind;
  figure: FigureSpec | null;
  /** i18n template key for the one-line reason, e.g. "reason.fib.buy". */
  reasonKey: string;
  /** Extra numbers interpolated into the reason as {0}, {1}, … */
  reasonNums: NumParam[];
}

export interface PointSpec {
  /** i18n template key, e.g. "why.liquidityDeep". */
  key: string;
  nums: NumParam[];
}

export interface PoolRow {
  address: string;
  name: string;
  dex: string | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  createdAt: string | null;
}

export interface HolderRow {
  rank: number;
  label: string | null;
  address: string | null;
  percentage: number;
  isLp: boolean;
}

export interface TokenAnalytics {
  tokenAddress: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number | null;
  change24hPct: number | null;
  change1hPct: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  liquidityUsd: number | null; // main pool reserve
  totalLiquidityUsd: number | null; // across pools, from token info
  volume24hUsd: number | null;
  poolAgeHours: number | null;
  poolCreatedAt: string | null;
  mainPoolName: string | null;
  mainPoolDex: string | null;
  buys24h: number | null;
  sells24h: number | null;
  buyers24h: number | null;
  sellers24h: number | null;
  top10HoldersPct: number | null;
  holders: HolderRow[];
  pools: PoolRow[];
  /** Hourly candles [ts, o, h, l, c, vol] ascending — the chart. */
  candles: number[][];
  /** Risk flag i18n keys, e.g. "flag.thinLiquidity". */
  flags: string[];
  fetchedAt: number;
}

export interface VerdictReport {
  analytics: TokenAnalytics;
  votes: PestVote[];
  tally: { buy: number; sell: number; noData: number };
  verdict: "BUY" | "SELL" | "NO_CALL";
  /** i18n key for the verdict headline line. */
  verdictLineKey: string;
  verdictLineNums: NumParam[];
  whyBuy: PointSpec[];
  whySell: PointSpec[];
}
