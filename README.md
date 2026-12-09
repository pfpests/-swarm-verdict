![SWARM VERDICT — the ten pests of the swarm under the council's name](docs/banner-hero.png)

# SWARM VERDICT

**Put a contract. The swarm votes.** Paste any Solana token contract and the ten pests of the PFP swarm vote **BUY** or **SELL** — each from one declared rule, computed live on CoinGecko data, showing its real figure.

<p align="center">
  <a href="https://verdict.pfpests.xyz"><strong>▶ &nbsp;TRY IT LIVE&nbsp; — &nbsp;https://verdict.pfpests.xyz</strong></a>
</p>

<p align="center">
  <img alt="Data: CoinGecko API" src="https://img.shields.io/badge/Data-CoinGecko_API-8DC63F?style=flat-square">
  <img alt="Chain: Solana" src="https://img.shields.io/badge/Chain-Solana-9945FF?style=flat-square">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16.5-000000?style=flat-square">
  <img alt="17 languages" src="https://img.shields.io/badge/Languages-17-FF2E9A?style=flat-square">
  <img alt="Every figure audited" src="https://img.shields.io/badge/Figures-audited_12/12-C8FF1F?style=flat-square">
</p>

A **PFP SWARM** product ([pfpests.xyz](https://pfpests.xyz)), built by TIDElabs for the **Superteam Earn "Long Tail" Hackathon (CoinGecko × Solana)** — Analytics, Data & Media track. Everything in this repo was built during the hackathon window (from 1 December 2026). Not financial advice — a lens, not a crystal ball.

---

## What is this?

A council chamber for memecoins. You bring a Solana contract; the swarm reads it live and deliberates in the open:

- **Ten pests, ten declared rules.** Each pest reads ONE real signal with ONE fixed, public rule and votes **BUY** or **SELL**, showing its number and a one-line reason generated from that figure. If a signal has no data for the token, that pest votes **NO DATA** — shown as such, never an invented vote.
- **The full record.** Below the council: price, market cap, FDV, pools, a 48-hour OHLCV chart, top holders with concentration, trade pressure and risk flags — the complete file the vote was based on.
- **WHY BUY / WHY SELL.** Two columns generated from the same figures with the same written thresholds, so the case for each side is as auditable as the tally.
- **A shareable card.** Every verdict composes into a card in three formats (feed, stories, posts), ready to post.

The home screen carries **the swarm's menu**: a curated list of popular Solana memecoins (BONK, WIF, POPCAT, MEW, FARTCOIN, PNUT, BOME, GOAT — no stables, no bluechips; the council exists to judge memecoins). One tap calls the council on that token; the contract form stays for anything else.

## The council's rules (public, fixed, in code)

Rules live as pure functions in `src/lib/verdict/rules.ts` with the thresholds exported as `THRESHOLDS`. The council only calls a verdict with at least 4 data votes; a tie is a NO CALL.

| Pest | Signal | Votes BUY when |
|---|---|---|
| FIB | Momentum | 24h price change ≥ 0% |
| JACK | Holders | Top-10 wallets (excl. LP-labelled) hold ≤ 30% |
| SKEETER | Sell pressure | 24h sells ≤ buys in the main pool |
| GADFLY | Liquidity | Main pool reserve ≥ $50,000 |
| VESPA | Volatility | Mean hourly (high−low)/close over the last 24 hourly candles ≤ 8% |
| DROS | Pool age | Main pool is ≥ 72 h old |
| MAGPIE | The crowd | Token is in CoinGecko's trending Solana pools AND rising (trending + falling = SELL; absent = NO DATA — she only votes on a crowd she can see) |
| HOVER | Trend | Price ≥ mean of the previous 7 daily closes |
| MIDGE | Turnover | 24h volume / market size (mcap, else FDV) ≥ 25% |
| CICADA | Volume burst | Last-24h hourly volume ≥ previous-24h hourly volume (≥ 1.0×) |

Pest art is each character's official sheet (`public/characters/<id>.png`), placed as-is — never redrawn, never substituted.

## Audit it yourself

Every figure the app shows can be re-derived from raw API calls:

```bash
node scripts/check-rules.mjs                          # the 10 rules + tally law (34 checks)
node scripts/audit-verdict.mjs <token> [baseUrl]      # re-derives price, changes, mcap, FDV,
                                                      # liquidity, volume, buy/sell counts and
                                                      # top-10 concentration, figure by figure
```

Verified **PASS — 12/12 figures** on three popular Solana memecoins from the curated menu: BONK, dogwifhat (WIF) and Fartcoin (2026-12-09). Small tolerances only because the market moves between reads.

## Gallery

<table>
  <tr>
    <td width="50%"><img src="screenshots/05-council-en-desktop.png" alt="The council voting, desktop, English"><br><em>The council in session — every vote carries its figure.</em></td>
    <td width="50%"><img src="screenshots/11-list-desktop.png" alt="The swarm's menu of popular memecoins"><br><em>The swarm's menu — one tap calls the council.</em></td>
  </tr>
  <tr>
    <td><img src="screenshots/card-square.png" alt="The shareable verdict card, square format"><br><em>The verdict card, feed format.</em></td>
    <td><img src="screenshots/06-council-ar-desktop.png" alt="The council in Arabic, right-to-left"><br><em>The same council in Arabic (RTL) — one of 17 languages.</em></td>
  </tr>
</table>

## Run it in minutes

```bash
npm install
export COINGECKO_API_KEY=<your CoinGecko Pro/Analyst key>   # server-side only, see below
npm run build && npm run start   # http://localhost:3000
```

One secret, server-side only:

| Variable | Notes |
|---|---|
| `COINGECKO_API_KEY` | CoinGecko Pro/Analyst key. Read from the environment (in the swarm's local setup the server can also load it from a shared env file outside this repo). The key is never copied into this repo, never logged, never sent to the client. All CoinGecko calls happen in route handlers with a browser user-agent (CoinGecko's Cloudflare rejects library user-agents with a 403 that looks like an auth failure). |

Verdict responses are cached in memory for 120 s per token — a verdict is a snapshot, and the cache keeps the app inside API rate limits.

## How CoinGecko API is used

All data comes from the CoinGecko Pro (Analyst) onchain API, server-side (`src/lib/cg.ts`):

- `GET /onchain/networks/solana/tokens/{address}` — token identity, price, market cap, FDV, total reserve, 24h volume.
- `GET /onchain/networks/solana/tokens/{address}/pools` — the token's pools; the main pool is the one with the highest reserve.
- `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour` (100 candles) and `/ohlcv/day` (10) — volatility, volume burst, 7-day trend, and the 48-hour chart in the record.
- `GET /onchain/networks/solana/tokens/{address}/top_holders` — top holders and the ex-LP top-10 concentration (JACK).
- `GET /onchain/networks/solana/trending_pools` — MAGPIE's crowd signal.
- `GET /onchain/networks/solana/tokens/multi/{addresses}` — the menu's live icons, prices and FDV in a single call (behind `/api/coins`, 120 s cache). If the API is down, the menu renders from the static curated data with house-coin icons.

Every menu address was verified against the CoinGecko Pro API (`/coins/list` platform data, re-checked via the single-token and multi onchain endpoints) — no address from memory.

What the API does not render, honestly: a token whose main pool is brand new returns few hourly candles, so VESPA / HOVER / CICADA sit out as NO DATA until history exists; some tokens return no market cap (the record shows FDV instead, and turnover falls back to FDV — documented in the rule above).

## How Solana is used

Solana is the data's home chain: every contract the council reads is a Solana token address (base58, validated before any call), and every pool, holder and trade is a Solana onchain entity read through CoinGecko's Solana onchain endpoints. Verdicts deep-link with `?token=<address>`, so any Solana contract can be shared straight into a council session. The share card is composed to be posted as a Solana-ecosystem artefact, carrying the invitation every card bears: *Put a contract. The swarm votes.*

## Languages — the FIB set (17)

The whole product — UI, votes, pest reason lines (per-locale templates generated from the figure), WHY BUY / WHY SELL, the share card and the share copy — speaks the house FIB locale set: **es (default), en, zh, zh-TW, pt, fr, de, ja, ko, hi, ar, id, th, vi, tr, ru, it**. The selector is a wall of language tags on the first screen; the browser language is detected on arrival and the choice persists. Pest names and the words BUY / SELL are never translated. All figures are formatted with `Intl` per locale. Arabic renders RTL.

Display note: the graffiti display faces (Syne / Clash Display) carry Latin scripts. Locales whose scripts they don't cover — ar, zh, zh-TW, ja, ko, hi, th, ru — automatically switch headlines to the safe display (system heavy sans, no outline stroke, softer offset shadow) so no glyph ever breaks; colour, layout and figures are unchanged. The canvas share card uses system fallbacks the same way.

## Sharing

- The council card is generated on canvas in **three formats, each with its own composition** (not crops): square 1080×1080 (feed), vertical 1080×1920 (stories/TikTok), wide 1200×630 (posts). It carries the sealed tally stamp, the token, the top two reasons per side with their figures, the ten stickers, the PFP seal and the invitation with the site URL.
- Native share via the Web Share API with the PNG as a file where the browser supports it; otherwise download plus a ready-to-paste text generated from the verdict in the active language.
- Full Open Graph / Twitter metadata, with a branded `opengraph-image` generated by the app, so links unfurl properly on X, Telegram and Farcaster.

## Design

Graffiti/sticker street skin over a professional architecture: the pests are stickers slapped on a navy wall (canon `#070B14`, lime `#C8FF1F`, spray pink `#FF2E9A`), each at its own tilt, entering one by one with a slap-in; the final tally seals as a graffiti stamp with a spray splat; WHY BUY / WHY SELL are two facing tape tags. The professional limit is absolute: figures and the record stay clean mono on quiet ground — a judge reads every number at a glance. Animations are transform/opacity only, and `prefers-reduced-motion` turns the ceremony off (the council appears instantly, in order).

## Scripts

| Script | What it proves |
|---|---|
| `node scripts/check-rules.mjs` | The 10 vote rules + tally law on synthetic boundary cases (34 checks). |
| `node scripts/audit-verdict.mjs <token> [baseUrl]` | Every figure the app shows, re-derived from raw CoinGecko calls. |
| `node scripts/qa-shots.mjs` / `qa-cards.mjs` | Real-user visual QA (Playwright): council, record, cards, languages, mobile. |

## Sister project

**[MOON OR RUG](https://github.com/pfpests/moon-or-rug)** — the swarm's game (Consumer Apps track): real Solana memecoins frozen in time; you call MOON or RUG before the fuse burns out, and the reveal is what the token actually did. Live at **[moonorrug.pfpests.xyz](https://moonorrug.pfpests.xyz)**.

---

<p align="center">
  <strong>PFP SWARM</strong> · <a href="https://pfpests.xyz">pfpests.xyz</a> · built by TIDElabs<br>
  <em>Data by CoinGecko. Not financial advice.</em>
</p>
