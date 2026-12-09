// The swarm's curated menu — a broad spectrum of popular Solana
// MEMECOINS, most recognisable first. The council exists to judge
// memecoins, so no stables and no bluechips live here (any contract
// can still be pasted into the form). Client-safe: names/symbols are
// the static fallback; live figures and icons come from /api/coins.
//
// Every address was verified against the CoinGecko Pro API on
// 2026-12-09: the Solana platform address comes from
// /coins/list?include_platform=true and each address was re-checked
// via /onchain/networks/solana/tokens/{address} and the multi
// endpoint (name/symbol/price matched on all three reads).
// Spectrum: the legend (BONK), the dog (WIF), the cats (POPCAT,
// MEW), the absurd (FARTCOIN), the viral one (PNUT), the meta one
// (BOME) and the AI-era one (GOAT).

export interface CuratedCoin {
  /** Display ticker for the card (the API symbol, cleaned). */
  symbol: string;
  /** Fallback name if the API is unreachable. */
  name: string;
  addr: string;
}

export const CURATED: CuratedCoin[] = [
  { symbol: "BONK", name: "Bonk", addr: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
  { symbol: "WIF", name: "dogwifhat", addr: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm" },
  { symbol: "POPCAT", name: "POPCAT", addr: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr" },
  { symbol: "MEW", name: "cat in a dogs world", addr: "MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5" },
  { symbol: "FARTCOIN", name: "Fartcoin", addr: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump" },
  { symbol: "PNUT", name: "Peanut the Squirrel", addr: "2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump" },
  { symbol: "BOME", name: "BOOK OF MEME", addr: "ukHH6c7mMyiWCf1b9pnWe25TSpkDDt3H5pQZgZ74J82" },
  { symbol: "GOAT", name: "Goatseus Maximus", addr: "CzLSujWBLFsSjncfkh59rUFqvafWcY5tzedWJSuypump" },
];

/** Live card data as served by /api/coins (figures may be null). */
export interface CoinCard {
  addr: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number | null;
  fdvUsd: number | null;
}
