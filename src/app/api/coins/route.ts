import { NextResponse } from "next/server";
import { tokensMulti } from "@/lib/cg";
import { CURATED, type CoinCard } from "@/lib/curated";

// The curated menu's live layer: ONE CoinGecko multi call returns
// icon, price and FDV for every curated memecoin. Cached 120s like
// the verdicts. If the API is down, the menu still renders from the
// static curated data (house-coin icons, no figures) — the list
// never depends on the network to exist, only to glow.
const TTL_MS = 120_000;
let cache: { at: number; cards: CoinCard[] } | null = null;

function num(v: string | null | undefined): number | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function GET() {
  if (cache && Date.now() - cache.at < TTL_MS) {
    return NextResponse.json(cache.cards);
  }
  const fallback: CoinCard[] = CURATED.map((c) => ({
    addr: c.addr,
    name: c.name,
    symbol: c.symbol,
    imageUrl: null,
    priceUsd: null,
    fdvUsd: null,
  }));
  try {
    const attrs = await tokensMulti(CURATED.map((c) => c.addr));
    const byAddr = new Map(attrs.map((a) => [a.address, a]));
    const cards: CoinCard[] = CURATED.map((c) => {
      const a = byAddr.get(c.addr);
      if (!a) return fallback.find((f) => f.addr === c.addr)!;
      return {
        addr: c.addr,
        name: a.name || c.name,
        // The menu shows the curated clean ticker (BONK, WIF, PNUT…)
        // — the API's symbol is sometimes a decorated or full name
        // ("$WIF", "Bonk", "Pnut") that reads worse on a card.
        symbol: c.symbol,
        imageUrl: a.image_url,
        priceUsd: num(a.price_usd),
        fdvUsd: num(a.fdv_usd),
      };
    });
    cache = { at: Date.now(), cards };
    return NextResponse.json(cards);
  } catch {
    return NextResponse.json(fallback);
  }
}
