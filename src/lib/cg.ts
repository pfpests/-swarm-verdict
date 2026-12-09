// CoinGecko Pro API client — SERVER ONLY.
//
// Key handling (hackathon rule + house rule): the Analyst key is NEVER
// copied into this project. It is read at runtime from, in order:
//   1. process.env.COINGECKO_API_KEY (the deployment path), or
//   2. the swarm's shared server env file at ../app/.env.local
//      (the game app's server-only env, loaded via fs — the value is
//      never written to any file here, never logged, never sent to
//      the client).
// This module must only be imported from route handlers / server libs.
//
// Cloudflare note (house lesson, verified 2026-12-08): CoinGecko sits
// behind Cloudflare, which rejects default/library user agents with a
// 403 that LOOKS like an auth failure. Always send a browser UA.

import { readFileSync } from "node:fs";
import path from "node:path";

const BASE = "https://pro-api.coingecko.com/api/v3";
const BROWSER_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

export const NETWORK = "solana";

let cachedKey: string | null = null;

function apiKey(): string {
  if (cachedKey) return cachedKey;
  const fromEnv = process.env.COINGECKO_API_KEY?.trim();
  if (fromEnv) {
    cachedKey = fromEnv;
    return cachedKey;
  }
  // Shared swarm env: ../app/.env.local relative to this app's root.
  const shared = path.join(process.cwd(), "..", "app", ".env.local");
  let raw = "";
  try {
    raw = readFileSync(shared, "utf8");
  } catch {
    throw new Error(
      "COINGECKO_API_KEY is not set and the shared server env file could not be read",
    );
  }
  for (const line of raw.split("\n")) {
    const m = line.match(/^\s*COINGECKO_API_KEY\s*=\s*(.+?)\s*$/);
    if (m) {
      cachedKey = m[1].replace(/^["']|["']$/g, "");
      return cachedKey;
    }
  }
  throw new Error("COINGECKO_API_KEY not found in the shared server env file");
}

export async function cgGet<T>(p: string, attempt = 0): Promise<T> {
  const res = await fetch(`${BASE}${p}`, {
    headers: {
      "User-Agent": BROWSER_UA,
      Accept: "application/json",
      "x-cg-pro-api-key": apiKey(),
    },
    cache: "no-store",
  });
  if (res.status === 429 && attempt < 3) {
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    return cgGet<T>(p, attempt + 1);
  }
  if (!res.ok) {
    throw new Error(`CoinGecko ${res.status} on ${p.split("?")[0]}`);
  }
  return (await res.json()) as T;
}

// ---- Shapes (only the fields we actually read) ----

export interface CgPoolAttrs {
  address: string;
  name: string;
  pool_created_at: string | null;
  base_token_price_usd: string;
  quote_token_price_usd?: string;
  reserve_in_usd: string;
  fdv_usd: string | null;
  market_cap_usd: string | null;
  price_change_percentage: Record<string, string>;
  volume_usd: Record<string, string>;
  transactions: Record<
    string,
    { buys: number; sells: number; buyers: number; sellers: number }
  >;
}

export interface CgPool {
  id: string;
  attributes: CgPoolAttrs;
  relationships?: {
    base_token?: { data?: { id: string } };
    quote_token?: { data?: { id: string } };
    dex?: { data?: { id: string } };
  };
}

export interface CgTokenAttrs {
  address: string;
  name: string;
  symbol: string;
  image_url: string | null;
  price_usd: string | null;
  fdv_usd: string | null;
  market_cap_usd: string | null;
  total_reserve_in_usd: string | null;
  volume_usd: Record<string, string> | null;
}

interface ListResponse<T> {
  data: T[];
  included?: { id: string; attributes: CgTokenAttrs }[];
}

export interface PoolBundle {
  pools: CgPool[];
  tokensByAddress: Map<string, CgTokenAttrs>;
}

function bundle(resp: ListResponse<CgPool>): PoolBundle {
  const tokensByAddress = new Map<string, CgTokenAttrs>();
  for (const inc of resp.included ?? []) {
    const attrs = inc.attributes;
    if (attrs?.address) tokensByAddress.set(attrs.address, attrs);
  }
  return { pools: resp.data ?? [], tokensByAddress };
}

export function baseTokenAddress(pool: CgPool): string | null {
  const id = pool.relationships?.base_token?.data?.id;
  if (!id) return null;
  return id.replace(/^solana_/, "");
}

export async function trendingPools(): Promise<PoolBundle> {
  return bundle(
    await cgGet<ListResponse<CgPool>>(
      `/onchain/networks/${NETWORK}/trending_pools?include=base_token&page=1`,
    ),
  );
}

/** OHLCV ascending by timestamp: [ts, o, h, l, c, volumeUsd]. */
export async function poolOhlcv(
  poolAddress: string,
  timeframe: "hour" | "day",
  limit: number,
): Promise<number[][]> {
  const resp = await cgGet<{
    data: { attributes: { ohlcv_list: number[][] } };
  }>(
    `/onchain/networks/${NETWORK}/pools/${poolAddress}/ohlcv/${timeframe}?aggregate=1&limit=${limit}&currency=usd`,
  );
  const list = resp.data?.attributes?.ohlcv_list ?? [];
  return [...list].sort((a, b) => a[0] - b[0]);
}

export async function tokenInfo(
  tokenAddress: string,
): Promise<CgTokenAttrs | null> {
  const resp = await cgGet<{ data: { attributes: CgTokenAttrs } }>(
    `/onchain/networks/${NETWORK}/tokens/${tokenAddress}`,
  );
  return resp.data?.attributes ?? null;
}

/** Many tokens in ONE call (the curated menu's live figures/icons). */
export async function tokensMulti(addresses: string[]): Promise<CgTokenAttrs[]> {
  const resp = await cgGet<{ data: { attributes: CgTokenAttrs }[] }>(
    `/onchain/networks/${NETWORK}/tokens/multi/${addresses.join(",")}`,
  );
  return (resp.data ?? []).map((t) => t.attributes);
}

export async function tokenPools(tokenAddress: string): Promise<CgPool[]> {
  const resp = await cgGet<ListResponse<CgPool>>(
    `/onchain/networks/${NETWORK}/tokens/${tokenAddress}/pools?page=1`,
  );
  return resp.data ?? [];
}

export interface TopHolder {
  rank: number;
  address: string | null;
  label: string | null;
  percentage: number;
}

export async function topHolders(
  tokenAddress: string,
): Promise<TopHolder[] | null> {
  try {
    const resp = await cgGet<{
      data: {
        attributes: {
          holders: {
            rank: number;
            address?: string;
            label: string | null;
            percentage: string | number;
          }[];
        };
      };
    }>(`/onchain/networks/${NETWORK}/tokens/${tokenAddress}/top_holders`);
    const holders = resp.data?.attributes?.holders;
    if (!holders) return null;
    // The API ships percentage as a string — normalize before any math.
    return holders.map((h) => ({
      rank: h.rank,
      address: h.address ?? null,
      label: h.label,
      percentage: Number(h.percentage),
    }));
  } catch {
    return null;
  }
}
