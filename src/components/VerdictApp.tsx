"use client";
/* eslint-disable react-hooks/set-state-in-effect --
   two intentional client-only inits: locale detection after mount and
   the ?token= deep link, both of which must run in effects. */

// SWARM VERDICT — the council wall.
// Paste a Solana contract → the ten pests slap onto the wall one by
// one, each with its vote, its real figure and its reason; then the
// tally seals as a graffiti stamp and the full record opens below.
// Everything speaks the 17 FIB locales; figures go through Intl.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PESTS, type VerdictReport } from "@/lib/verdict/pests";
import {
  LOCALES,
  LOCALE_NAMES,
  DEFAULT_LOCALE,
  isLocale,
  isRtl,
  matchLocale,
  t,
  formatFigure,
  formatReason,
  formatPoint,
  formatNums,
  type Locale,
} from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/en";
import { fmtAge, fmtInt, fmtPct, fmtPrice, fmtStamp, fmtUsd } from "@/lib/format";
import { renderCard, type CardFormat } from "@/lib/share-card";
import { CURATED, type CoinCard } from "@/lib/curated";

// Scripts the house display faces don't carry: those locales use the
// safe display (no outline stroke) so glyphs never break.
const SAFE_GRAF: Locale[] = ["ar", "zh", "zh-TW", "ja", "ko", "hi", "th", "ru"];

type Phase = "idle" | "loading" | "done" | "error";

/** Menu icon: the token's own image from the API; if it is missing
 *  or fails to load, a house-minted gold coin with the ticker's
 *  initials — the same fallback language as MOON OR RUG's avatar. */
function CoinIcon({ card }: { card: CoinCard }) {
  const [broken, setBroken] = useState(false);
  if (card.imageUrl && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={card.imageUrl}
        alt=""
        className="h-12 w-12 rounded-full border-2 border-edge object-cover"
        onError={() => setBroken(true)}
        loading="lazy"
      />
    );
  }
  return (
    <div className="coin-fallback" aria-hidden>
      {card.symbol.slice(0, 2)}
    </div>
  );
}

function useLocale(): [Locale, (l: Locale) => void] {
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);
  useEffect(() => {
    const saved = window.localStorage.getItem("sv-lang");
    if (isLocale(saved)) {
      setLocale(saved);
      return;
    }
    for (const tag of navigator.languages ?? [navigator.language]) {
      const m = matchLocale(tag);
      if (m) {
        setLocale(m);
        return;
      }
    }
  }, []);
  const choose = useCallback((l: Locale) => {
    setLocale(l);
    window.localStorage.setItem("sv-lang", l);
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.graf = SAFE_GRAF.includes(locale) ? "safe" : "full";
  }, [locale]);
  return [locale, choose];
}

function CandleChart({ candles, locale }: { candles: number[][]; locale: Locale }) {
  const { paths, min, max } = useMemo(() => {
    if (candles.length < 2) return { paths: [] as React.ReactNode[], min: 0, max: 0 };
    const W = 720;
    const H = 200;
    const pad = 6;
    let lo = Infinity;
    let hi = -Infinity;
    for (const c of candles) {
      lo = Math.min(lo, c[3]);
      hi = Math.max(hi, c[2]);
    }
    const span = hi - lo || 1;
    const y = (v: number) => pad + (1 - (v - lo) / span) * (H - pad * 2);
    const step = W / candles.length;
    const bw = Math.max(2, step * 0.62);
    const paths = candles.map((c, i) => {
      const x = i * step + step / 2;
      const up = c[4] >= c[1];
      const color = up ? "#C8FF1F" : "#FF3B30";
      return (
        <g key={c[0]}>
          <line x1={x} x2={x} y1={y(c[2])} y2={y(c[3])} stroke={color} strokeWidth={1.4} />
          <rect
            x={x - bw / 2}
            y={y(Math.max(c[1], c[4]))}
            width={bw}
            height={Math.max(1.4, Math.abs(y(c[1]) - y(c[4])))}
            fill={color}
          />
        </g>
      );
    });
    return { paths, min: lo, max: hi };
  }, [candles]);
  if (candles.length < 2) return null;
  return (
    <div>
      <svg viewBox="0 0 720 200" className="w-full" role="img" aria-label="OHLCV">
        {paths}
      </svg>
      <div className="mt-1 flex justify-between font-mono text-[11px] text-mute">
        <span>{fmtPrice(min, locale)}</span>
        <span>{fmtPrice(max, locale)}</span>
      </div>
    </div>
  );
}

export default function VerdictApp() {
  const [locale, setLocale] = useLocale();
  const [input, setInput] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [errorKey, setErrorKey] = useState<string>("err.generic");
  const [report, setReport] = useState<VerdictReport | null>(null);
  const [revealed, setRevealed] = useState(0);
  const [loadingStep, setLoadingStep] = useState(0);
  const [coins, setCoins] = useState<CoinCard[] | null>(null);
  const runRef = useRef(0);

  // The curated menu's live layer (icons + price + FDV in one call).
  // On any failure the menu renders from the static CURATED data with
  // house-coin icons — it never waits on the network to be usable.
  useEffect(() => {
    let live = true;
    fetch("/api/coins")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: CoinCard[] | null) => {
        if (live && Array.isArray(data) && data.length > 0) setCoins(data);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const run = useCallback(async (addr: string) => {
    const token = addr.trim();
    if (!token) return;
    const myRun = ++runRef.current;
    setPhase("loading");
    setReport(null);
    setRevealed(0);
    setLoadingStep(0);
    try {
      const res = await fetch(`/api/verdict?token=${encodeURIComponent(token)}`);
      const data = await res.json();
      if (runRef.current !== myRun) return;
      if (!res.ok) {
        setErrorKey(typeof data?.error === "string" ? data.error : "err.generic");
        setPhase("error");
        return;
      }
      setReport(data as VerdictReport);
      setPhase("done");
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        setRevealed(10);
      } else {
        for (let i = 1; i <= 10; i++) {
          window.setTimeout(() => {
            if (runRef.current === myRun) setRevealed(i);
          }, i * 230);
        }
      }
      const url = new URL(window.location.href);
      url.searchParams.set("token", token);
      window.history.replaceState(null, "", url.toString());
    } catch {
      if (runRef.current !== myRun) return;
      setErrorKey("err.generic");
      setPhase("error");
    }
  }, []);

  // Deep link: ?token= runs the council on arrival.
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (token) {
      setInput(token);
      void run(token);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase !== "loading") return;
    const id = window.setInterval(() => setLoadingStep((s) => (s + 1) % 3), 1400);
    return () => window.clearInterval(id);
  }, [phase]);

  const d = (key: DictKey, nums: (string | number)[] = []) => t(locale, key, nums);
  const rtl = isRtl(locale);
  const allIn = revealed >= 10;
  const a = report?.analytics;

  return (
    <div dir={rtl ? "rtl" : "ltr"} className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
      {/* ---- header ---- */}
      <header className="flex flex-wrap items-center gap-3 pt-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/characters/fib.png" alt="FIB" className="sticker h-14 w-14 rounded-xl object-cover" style={{ transform: "rotate(-2.2deg)" }} />
        <div className="min-w-0">
          <p className="font-mono text-[11px] tracking-widest text-mute">{d("ui.kicker")}</p>
          <p className="font-display text-xl leading-none font-extrabold">SWARM VERDICT</p>
        </div>
        <div className="ms-auto text-end">
          <p className="mb-1 font-mono text-[10px] tracking-widest text-mute">{d("ui.langLabel")}</p>
          <div className="flex max-w-md flex-wrap justify-end gap-1.5">
            {LOCALES.map((l, i) => (
              <button
                key={l}
                onClick={() => setLocale(l)}
                className={`lang-tag rounded-md px-2 py-1 font-mono text-[11px] ${
                  l === locale ? "bg-moon font-bold text-[#0A0F1E]" : "bg-card text-ink"
                }`}
                style={{ transform: `rotate(${i % 2 === 0 ? -1.6 : 1.4}deg)` }}
                aria-pressed={l === locale}
              >
                {LOCALE_NAMES[l]}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* ---- hero ---- */}
      <section className="pt-10 pb-8 text-center">
        <h1 className="graf font-display text-4xl leading-[1.04] font-extrabold text-paper sm:text-6xl">
          {d("ui.heroTitle")}
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base text-mute sm:text-lg">{d("ui.heroSub")}</p>

        <form
          className="mx-auto mt-8 flex max-w-2xl flex-col gap-3 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            void run(input);
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={d("ui.inputPlaceholder")}
            className="min-w-0 flex-1 rounded-xl border-2 border-edge bg-card px-4 py-3.5 font-mono text-sm text-ink placeholder:text-mute focus:border-moon focus:outline-none"
            spellCheck={false}
            autoComplete="off"
          />
          <button
            type="submit"
            disabled={phase === "loading"}
            className="sticker-btn rounded-xl bg-moon px-6 py-3.5 font-display text-sm font-extrabold tracking-wide text-[#0A0F1E] disabled:opacity-60"
          >
            {d("ui.callCouncil")}
          </button>
        </form>
        {/* ---- the swarm's menu: one tap and the council votes ---- */}
        <div className="mx-auto mt-10 max-w-3xl text-start">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 className="font-tag text-2xl text-moon" style={{ transform: "rotate(-1.2deg)" }}>
              {d("ui.listTitle")}
            </h2>
            <p className="font-mono text-xs text-mute">{d("ui.listHint")}</p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            {(coins ?? CURATED.map((c) => ({ addr: c.addr, name: c.name, symbol: c.symbol, imageUrl: null, priceUsd: null, fdvUsd: null }))).map(
              (card, i) => (
                <button
                  key={card.addr}
                  onClick={() => {
                    setInput(card.addr);
                    void run(card.addr);
                  }}
                  className="sticker-btn group rounded-2xl border-2 border-edge bg-card p-4 text-start transition-colors hover:border-moon"
                  style={{ transform: `rotate(${i % 2 === 0 ? -0.7 : 0.7}deg)` }}
                >
                  <CoinIcon card={card} />
                  <p className="mt-3 truncate font-head text-base leading-tight font-bold">{card.name}</p>
                  <p className="font-mono text-[11px] tracking-wider text-mute">${card.symbol}</p>
                  <p className="mt-2 font-mono text-sm font-bold text-moon">
                    {card.priceUsd != null ? fmtPrice(card.priceUsd, locale) : "—"}
                  </p>
                  <p className="font-mono text-[11px] text-mute">
                    {card.fdvUsd != null ? `FDV ${fmtUsd(card.fdvUsd, locale)}` : " "}
                  </p>
                </button>
              ),
            )}
          </div>
        </div>

        {phase === "loading" && (
          <p className="pulse-soft mt-8 font-tag text-2xl text-moon">
            {d((["ui.loading1", "ui.loading2", "ui.loading3"] as DictKey[])[loadingStep])}
          </p>
        )}
        {phase === "error" && (
          <p className="rise mx-auto mt-8 max-w-xl rounded-xl border-2 border-sell bg-card px-4 py-3 font-mono text-sm text-ink">
            {d(errorKey as DictKey)}
          </p>
        )}
      </section>

      {report && a && (
        <>
          {/* ---- token strip ---- */}
          <section className="rise flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-edge bg-card px-5 py-4">
            {a.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.imageUrl} alt="" className="h-11 w-11 rounded-full border border-edge object-cover" />
            )}
            <div>
              <p className="font-head text-xl leading-tight font-bold">
                {a.name} <span className="text-mute">${a.symbol}</span>
              </p>
              <p className="font-mono text-[11px] break-all text-mute">{a.tokenAddress}</p>
            </div>
            <div className="ms-auto text-end">
              <p className="font-mono text-2xl font-bold">{fmtPrice(a.priceUsd, locale)}</p>
              <p className={`font-mono text-sm ${a.change24hPct != null && a.change24hPct < 0 ? "text-rug" : "text-moon"}`}>
                {fmtPct(a.change24hPct, locale)} · 24h
              </p>
            </div>
          </section>

          {/* ---- council ---- */}
          <section className="pt-12">
            <div className="flex flex-wrap items-end gap-3">
              <h2 className="graf-lime font-display text-3xl font-extrabold text-paper sm:text-4xl">{d("council.title")}</h2>
              <p className="pb-1 text-sm text-mute">{d("council.subtitle")}</p>
            </div>

            <div className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {report.votes.map((vote, i) => {
                const pest = PESTS[i];
                const shown = revealed > i;
                return (
                  <article
                    key={vote.pestId}
                    className="min-h-40"
                    style={{ ["--tilt" as string]: `${pest.tilt}deg` }}
                  >
                    {shown ? (
                      <div className="slap-in">
                        <div className="sticker overflow-hidden rounded-2xl" style={{ transform: `rotate(${pest.tilt}deg)` }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/characters/${pest.id}.png`} alt={pest.name} className="aspect-square w-full object-cover" />
                        </div>
                        <div className="px-1 pt-3">
                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="font-display text-base font-extrabold tracking-wide">{pest.name}</h3>
                            <span className="font-mono text-[10px] tracking-widest text-mute">
                              {d(`signal.${pest.key}` as DictKey)}
                            </span>
                          </div>
                          <p
                            className={`mt-1.5 inline-block rounded-md px-2 py-0.5 font-display text-sm font-extrabold ${
                              vote.vote === "BUY"
                                ? "bg-moon text-[#0A0F1E]"
                                : vote.vote === "SELL"
                                  ? "bg-sell text-white"
                                  : "bg-edge text-mute"
                            }`}
                          >
                            {vote.vote === "NO_DATA" ? d("vote.noData") : vote.vote}
                          </p>
                          {vote.figure && (
                            <p className="mt-2 font-mono text-[15px] leading-snug font-bold break-words">
                              {formatFigure(locale, vote.figure)}
                            </p>
                          )}
                          <p className="mt-1 text-[13px] leading-snug text-ink/85">{formatReason(locale, vote)}</p>
                          <p className="mt-2 font-mono text-[10px] leading-snug text-mute">
                            {d("vote.ruleLabel")}: {d(`rule.${pest.key}` as DictKey)}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex aspect-square items-center justify-center rounded-2xl border-2 border-dashed border-edge font-tag text-3xl text-mute/50">
                        ?
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {/* ---- tally stamp ---- */}
            {allIn && (
              <div className="relative mt-12 flex flex-col items-center">
                <div className="splat-in pointer-events-none absolute top-1/2 left-1/2 h-44 w-[30rem] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-[50%] opacity-70"
                  style={{ background: report.verdict === "BUY" ? "rgba(200,255,31,0.20)" : report.verdict === "SELL" ? "rgba(255,46,154,0.20)" : "rgba(143,163,196,0.18)" }}
                />
                <div
                  className={`stamp relative rounded-2xl border-4 px-8 py-5 text-center ${
                    report.verdict === "BUY" ? "border-moon text-moon" : report.verdict === "SELL" ? "border-sell text-sell" : "border-mute text-mute"
                  }`}
                >
                  <p className="font-mono text-[11px] tracking-[0.3em]">{d("card.council")}</p>
                  <p className="font-display text-5xl font-extrabold sm:text-6xl">
                    {report.tally.buy}–{report.tally.sell}{" "}
                    {report.verdict === "NO_CALL" ? d("verdict.headline.nocall") : report.verdict}
                  </p>
                </div>
                <p className="mt-5 max-w-xl text-center text-base text-ink/90">
                  {t(locale, report.verdictLineKey as DictKey, formatNums(locale, report.verdictLineNums))}
                </p>
                <p className="mt-2 font-mono text-[11px] text-mute">
                  {d("ui.dataAsOf")} {fmtStamp(Math.floor(a.fetchedAt / 1000), locale)} · {d("ui.mainPool")}: {a.mainPoolName ?? "—"}
                  {a.mainPoolDex ? ` · ${a.mainPoolDex}` : ""}
                </p>
              </div>
            )}
          </section>

          {allIn && (
            <>
              {/* ---- why ---- */}
              <section className="mt-14 grid gap-6 md:grid-cols-2">
                <div className="rounded-2xl border border-edge bg-card p-5">
                  <span className="tag-tape text-2xl">{d("why.buyTitle")}</span>
                  <ul className="mt-4 space-y-2.5">
                    {report.whyBuy.length === 0 && <li className="text-sm text-mute">{d("why.none")}</li>}
                    {report.whyBuy.map((p, i) => (
                      <li key={i} className="flex gap-2 text-[15px] leading-snug">
                        <span className="mt-0.5 font-mono font-bold text-moon">+</span>
                        <span>{formatPoint(locale, p)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl border border-edge bg-card p-5">
                  <span className="tag-tape tag-tape-pink text-2xl">{d("why.sellTitle")}</span>
                  <ul className="mt-4 space-y-2.5">
                    {report.whySell.length === 0 && <li className="text-sm text-mute">{d("why.none")}</li>}
                    {report.whySell.map((p, i) => (
                      <li key={i} className="flex gap-2 text-[15px] leading-snug">
                        <span className="mt-0.5 font-mono font-bold text-sell">−</span>
                        <span>{formatPoint(locale, p)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              {/* ---- acta ---- */}
              <section className="mt-14">
                <h2 className="graf-sm font-display text-3xl font-extrabold text-paper">{d("acta.title")}</h2>
                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {(
                    [
                      ["field.price", fmtPrice(a.priceUsd, locale)],
                      ["field.change24h", fmtPct(a.change24hPct, locale)],
                      ["field.change1h", fmtPct(a.change1hPct, locale)],
                      ["field.mcap", fmtUsd(a.marketCapUsd, locale)],
                      ["field.fdv", fmtUsd(a.fdvUsd, locale)],
                      ["field.liquidity", fmtUsd(a.liquidityUsd, locale)],
                      ["field.totalLiquidity", fmtUsd(a.totalLiquidityUsd, locale)],
                      ["field.volume24h", fmtUsd(a.volume24hUsd, locale)],
                      ["field.poolAge", a.poolAgeHours != null ? fmtAge(a.poolAgeHours, locale, {
                        hour: d("unit.hour"), hours: d("unit.hours"), day: d("unit.day"),
                        days: d("unit.days"), month: d("unit.month"), months: d("unit.months"),
                      }) : "—"],
                      ["field.buys", fmtInt(a.buys24h, locale)],
                      ["field.sells", fmtInt(a.sells24h, locale)],
                      ["field.buyers", fmtInt(a.buyers24h, locale)],
                      ["field.sellers", fmtInt(a.sellers24h, locale)],
                      ["field.top10", a.top10HoldersPct != null ? `${fmtInt(Math.round(a.top10HoldersPct * 10) / 10, locale)}%` : "—"],
                    ] as [DictKey, string][]
                  ).map(([key, value]) => (
                    <div key={key} className="rounded-xl border border-edge bg-card px-4 py-3">
                      <p className="font-mono text-[10px] tracking-widest text-mute">{d(key)}</p>
                      <p className="mt-1 font-mono text-lg font-bold break-words">{value}</p>
                    </div>
                  ))}
                </div>

                {a.flags.length > 0 && (
                  <div className="mt-5 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] tracking-widest text-mute">{d("flags.title")}</span>
                    {a.flags.map((f) => (
                      <span key={f} className="inline-block -rotate-2 rounded-md border-2 border-sell px-2.5 py-1 font-mono text-xs font-bold text-sell">
                        {d(f as DictKey)}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-8 rounded-2xl border border-edge bg-card p-5">
                  <p className="mb-3 font-mono text-[11px] tracking-widest text-mute">{d("chart.title")}</p>
                  <CandleChart candles={a.candles} locale={locale} />
                </div>

                <div className="mt-6 grid gap-6 lg:grid-cols-2">
                  <div className="rounded-2xl border border-edge bg-card p-5">
                    <p className="mb-3 font-head text-lg font-bold">{d("pools.title")}</p>
                    <div className="overflow-x-auto">
                      <table className="w-full font-mono text-[13px]">
                        <thead>
                          <tr className="text-start text-mute">
                            <th className="py-1 pe-3 text-start font-normal">{d("pools.pool")}</th>
                            <th className="py-1 pe-3 text-start font-normal">{d("pools.dex")}</th>
                            <th className="py-1 pe-3 text-end font-normal">{d("pools.liquidity")}</th>
                            <th className="py-1 text-end font-normal">{d("pools.volume")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {a.pools.map((p) => (
                            <tr key={p.address} className="border-t border-edge/60">
                              <td className="max-w-44 truncate py-2 pe-3">{p.name}</td>
                              <td className="py-2 pe-3 text-mute">{p.dex ?? "—"}</td>
                              <td className="py-2 pe-3 text-end">{fmtUsd(p.liquidityUsd, locale)}</td>
                              <td className="py-2 text-end">{fmtUsd(p.volume24hUsd, locale)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-edge bg-card p-5">
                    <p className="mb-3 font-head text-lg font-bold">{d("holders.title")}</p>
                    {a.holders.length === 0 ? (
                      <p className="text-sm text-mute">{d("holders.none")}</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full font-mono text-[13px]">
                          <thead>
                            <tr className="text-mute">
                              <th className="py-1 pe-3 text-start font-normal">#</th>
                              <th className="py-1 pe-3 text-start font-normal">{d("holders.wallet")}</th>
                              <th className="py-1 text-end font-normal">{d("holders.share")}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {a.holders.slice(0, 10).map((h) => (
                              <tr key={h.rank} className="border-t border-edge/60">
                                <td className="py-2 pe-3 text-mute">{h.rank}</td>
                                <td className="max-w-52 truncate py-2 pe-3">
                                  {h.label ?? (h.address ? `${h.address.slice(0, 6)}…${h.address.slice(-4)}` : "—")}
                                  {h.isLp && <span className="ms-2 rounded bg-edge px-1.5 py-0.5 text-[10px] text-mute">{d("holders.lp")}</span>}
                                </td>
                                <td className="py-2 text-end">{fmtInt(Math.round(h.percentage * 100) / 100, locale)}%</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              <SharePanel report={report} locale={locale} />
            </>
          )}
        </>
      )}

      {/* ---- the bridge home: under the record, above the foot ---- */}
      <SwarmBridge d={d} locale={locale} />

      <footer className="mt-16 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-edge pt-5 font-mono text-[11px] text-mute">
        <span className="font-display text-sm font-extrabold text-ink">PFP SWARM</span>
        <span>{d("ui.source")}</span>
        <span>{d("ui.builtBy")}</span>
        <a
          href="https://pfpests.xyz"
          target="_blank"
          rel="noopener noreferrer"
          className="text-gold underline decoration-dotted underline-offset-2 transition hover:text-ink"
        >
          {d("ui.home")}
        </a>
        <span className="ms-auto">{d("ui.notAdvice")}</span>
      </footer>
    </div>
  );
}

/** THE TRAFFIC BRIDGE — this council is one corner of the swarm.
 *  The strip closes the page (and sits under the record when a
 *  verdict is on screen): the nest lives at pfpests.xyz, and the
 *  SWARM ARCADE is the second door. External links, new tab,
 *  noopener — the council stays open behind you. */
function SwarmBridge({
  d,
  locale,
}: {
  d: (key: DictKey, nums?: (string | number)[]) => string;
  locale: Locale;
}) {
  const safe = SAFE_GRAF.includes(locale);
  return (
    <section
      className="rise mt-16 -rotate-[0.4deg] rounded-3xl border-2 border-edge bg-card px-6 py-8 text-center"
      style={{ boxShadow: "8px 10px 0 rgba(0,0,0,0.45)" }}
    >
      <span
        className="tag-tape tag-tape-pink text-[19px]"
        style={safe ? { fontFamily: "system-ui, sans-serif", fontWeight: 700 } : undefined}
      >
        PFP SWARM
      </span>
      <h2 className="graf-sm mx-auto mt-4 max-w-2xl font-display text-2xl leading-tight font-extrabold text-paper sm:text-3xl">
        {d("bridge.title")}
      </h2>
      <p className="mx-auto mt-3 max-w-2xl text-mute">{d("bridge.body")}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <a
          href="https://pfpests.xyz"
          target="_blank"
          rel="noopener noreferrer"
          className="sticker-btn -rotate-1 rounded-2xl bg-moon px-6 py-3 font-display text-base font-extrabold text-[#0A0F1E] transition hover:brightness-110"
        >
          {d("bridge.enter")} →
        </a>
        <a
          href="https://pfpests.xyz/arcade.html"
          target="_blank"
          rel="noopener noreferrer"
          className="sticker-btn rotate-[0.6deg] rounded-2xl border-2 border-sell bg-mesa px-5 py-2.5 font-display text-sm font-extrabold text-sell transition hover:brightness-125"
        >
          {d("bridge.arcade")}
        </a>
      </div>
    </section>
  );
}

function SharePanel({ report, locale }: { report: VerdictReport; locale: Locale }) {
  const [format, setFormat] = useState<CardFormat>("square");
  const [preview, setPreview] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? window.location.href : "";
  // The card prints the short site URL (the deep link lives in the
  // share text); a full ?token= URL would overflow the card footer.
  const cardUrl = typeof window !== "undefined" ? `${window.location.origin}/` : url;

  useEffect(() => {
    let alive = true;
    let objUrl: string | null = null;
    renderCard(report, locale, format, cardUrl)
      .then((b) => {
        if (!alive) return;
        setBlob(b);
        objUrl = URL.createObjectURL(b);
        setPreview(objUrl);
      })
      .catch(() => {
        if (alive) {
          setBlob(null);
          setPreview(null);
        }
      });
    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [report, locale, format, url]);

  // The share copy always carries the swarm's home with it.
  const shareText =
    t(locale, "share.text", [
      report.tally.buy,
      report.tally.sell,
      report.verdict === "NO_CALL" ? t(locale, "verdict.headline.nocall") : report.verdict,
      report.analytics.symbol,
      url,
    ]) +
    " " +
    t(locale, "share.home");

  const download = () => {
    if (!blob) return;
    const aEl = document.createElement("a");
    aEl.href = URL.createObjectURL(blob);
    aEl.download = `swarm-verdict-${report.analytics.symbol}-${format}.png`;
    aEl.click();
    window.setTimeout(() => URL.revokeObjectURL(aEl.href), 4000);
  };

  const nativeShare = async () => {
    if (!blob) return;
    const file = new File([blob], `swarm-verdict-${report.analytics.symbol}.png`, { type: "image/png" });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: shareText });
        return;
      } catch {
        /* user cancelled — fall through to download */
      }
    }
    download();
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard unavailable */ }
  };

  const formats: [CardFormat, DictKey][] = [
    ["square", "share.square"],
    ["story", "share.story"],
    ["wide", "share.wide"],
  ];

  return (
    <section className="mt-14">
      <h2 className="graf-sm font-display text-3xl font-extrabold text-paper">{t(locale, "share.title")}</h2>
      <div className="mt-5 flex flex-wrap gap-2">
        {formats.map(([f, key]) => (
          <button
            key={f}
            onClick={() => setFormat(f)}
            className={`sticker-btn rounded-lg px-4 py-2 font-mono text-xs font-bold ${
              format === f ? "bg-moon text-[#0A0F1E]" : "bg-card text-ink"
            }`}
          >
            {t(locale, key)}
          </button>
        ))}
      </div>
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={preview}
          alt="Swarm Verdict card"
          className="mt-5 max-h-[560px] w-auto max-w-full rounded-xl border border-edge"
        />
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        <button onClick={() => void nativeShare()} className="sticker-btn rounded-xl bg-moon px-5 py-3 font-display text-sm font-extrabold text-[#0A0F1E]">
          {t(locale, "share.native")}
        </button>
        <button onClick={download} className="sticker-btn rounded-xl bg-card px-5 py-3 font-display text-sm font-extrabold text-ink">
          {t(locale, "share.download")}
        </button>
        <button onClick={() => void copyText()} className="sticker-btn rounded-xl bg-card px-5 py-3 font-display text-sm font-extrabold text-ink">
          {copied ? t(locale, "share.copied") : t(locale, "share.copy")}
        </button>
      </div>
      <p className="mt-4 max-w-2xl rounded-xl border border-edge bg-card px-4 py-3 font-mono text-xs leading-relaxed break-all text-mute">
        {shareText}
      </p>
    </section>
  );
}
