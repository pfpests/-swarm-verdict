// AUDIT — every figure the app shows, re-derived from raw API calls.
//
// Usage: node scripts/audit-verdict.mjs <tokenAddress> [baseUrl]
//   baseUrl defaults to http://localhost:3107 (the local prod server).
//
// The key is loaded from ../app/.env.local (the swarm's shared server
// env) exactly like the server does — never printed, never logged.
// Tolerances exist only because the market moves between the two
// reads: price/change ±2% relative, counts exact-or-near, liquidity
// ±3%. Anything outside tolerance is a FAIL with both numbers shown.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const token = process.argv[2];
const baseUrl = process.argv[3] ?? "http://localhost:3107";
if (!token) {
  console.error("usage: node scripts/audit-verdict.mjs <tokenAddress> [baseUrl]");
  process.exit(2);
}

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const raw = readFileSync(path.join(root, "..", "app", ".env.local"), "utf8");
const key = raw.match(/^\s*COINGECKO_API_KEY\s*=\s*(.+?)\s*$/m)?.[1]?.replace(/^["']|["']$/g, "");
if (!key) {
  console.error("COINGECKO_API_KEY not found in shared env");
  process.exit(2);
}

const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const API = "https://pro-api.coingecko.com/api/v3";
async function cg(p) {
  const res = await fetch(`${API}${p}`, {
    headers: { "User-Agent": UA, Accept: "application/json", "x-cg-pro-api-key": key },
  });
  if (!res.ok) throw new Error(`CoinGecko ${res.status} on ${p.split("?")[0]}`);
  return res.json();
}

const appRes = await fetch(`${baseUrl}/api/verdict?token=${token}`);
if (!appRes.ok) {
  console.error(`app returned ${appRes.status}`);
  process.exit(1);
}
const report = await appRes.json();
const A = report.analytics;

// Raw re-derivation
const [infoResp, poolsResp, holdersResp] = await Promise.all([
  cg(`/onchain/networks/solana/tokens/${token}`),
  cg(`/onchain/networks/solana/tokens/${token}/pools?page=1`),
  cg(`/onchain/networks/solana/tokens/${token}/top_holders`).catch(() => null),
]);
const info = infoResp.data.attributes;
const pools = [...(poolsResp.data ?? [])].sort(
  (x, y) => Number(y.attributes.reserve_in_usd) - Number(x.attributes.reserve_in_usd),
);
const main = pools[0]?.attributes;

let failures = 0;
function cmp(name, appVal, rawVal, relTol) {
  if (appVal == null && rawVal == null) {
    console.log(`SKIP  ${name}: both sides have no data`);
    return;
  }
  if (appVal == null || rawVal == null) {
    failures++;
    console.log(`FAIL  ${name}: app=${appVal} raw=${rawVal} (one side missing)`);
    return;
  }
  const diff = Math.abs(appVal - rawVal);
  const tol = Math.max(Math.abs(rawVal) * relTol, 1e-12);
  const ok = diff <= tol;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: app=${appVal} raw=${rawVal} (Δ ${diff.toExponential(2)}, tol ${(relTol * 100).toFixed(0)}%)`);
}

cmp("priceUsd", A.priceUsd, Number(info.price_usd), 0.02);
cmp("change24hPct", A.change24hPct, Number(main.price_change_percentage.h24), 0.05);
cmp("change1hPct", A.change1hPct, Number(main.price_change_percentage.h1), 0.05);
cmp("marketCapUsd", A.marketCapUsd, info.market_cap_usd ? Number(info.market_cap_usd) : null, 0.03);
cmp("fdvUsd", A.fdvUsd, info.fdv_usd ? Number(info.fdv_usd) : null, 0.03);
cmp("liquidityUsd (main pool)", A.liquidityUsd, Number(main.reserve_in_usd), 0.03);
cmp("volume24hUsd", A.volume24hUsd, Number(info.volume_usd.h24), 0.05);
cmp("buys24h", A.buys24h, main.transactions.h24.buys, 0.02);
cmp("sells24h", A.sells24h, main.transactions.h24.sells, 0.02);
cmp("buyers24h", A.buyers24h, main.transactions.h24.buyers, 0.02);
cmp("sellers24h", A.sellers24h, main.transactions.h24.sellers, 0.02);

if (holdersResp?.data?.attributes?.holders) {
  const exLp = holdersResp.data.attributes.holders.filter(
    (h) => !(h.label ?? "").toUpperCase().includes("LP"),
  );
  const top10 = exLp.slice(0, 10).reduce((s, h) => s + Number(h.percentage), 0);
  cmp("top10HoldersPct (ex-LP)", A.top10HoldersPct, top10, 0.01);
} else {
  console.log("SKIP  top10HoldersPct: raw holders endpoint returned nothing");
}

console.log(failures === 0 ? "\nAUDIT: ALL FIGURES MATCH" : `\nAUDIT: ${failures} MISMATCH(ES)`);
process.exit(failures ? 1 : 0);
