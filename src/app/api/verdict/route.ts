import { NextRequest, NextResponse } from "next/server";
import { buildVerdict, TokenNotFoundError } from "@/lib/verdict/verdict";
import type { VerdictReport } from "@/lib/verdict/pests";

// Base58 Solana address, 32–44 chars (same gate as the game app).
const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// Sensible cache: a verdict is a snapshot; 120s keeps the council
// responsive without hammering the CoinGecko rate limits.
const TTL_MS = 120_000;
const cache = new Map<string, { at: number; report: VerdictReport }>();

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim() ?? "";
  if (!ADDRESS_RE.test(token)) {
    return NextResponse.json({ error: "err.invalid" }, { status: 400 });
  }
  const hit = cache.get(token);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return NextResponse.json(hit.report);
  }
  try {
    const report = await buildVerdict(token);
    cache.set(token, { at: Date.now(), report });
    return NextResponse.json(report);
  } catch (e) {
    if (e instanceof TokenNotFoundError) {
      return NextResponse.json({ error: "err.notFound" }, { status: 404 });
    }
    return NextResponse.json({ error: "err.generic" }, { status: 502 });
  }
}
