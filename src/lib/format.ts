// Locale-aware number formatting — every figure the app shows goes
// through Intl with the active locale, so a Spanish judge reads
// "47,6 mil $" and a Japanese judge reads "4.76万$" — same real number,
// each in their own convention. Client-safe (no server imports).

export type NumKind = "usd" | "usdExact" | "pct" | "int" | "x" | "plain";

const usdCache = new Map<string, Intl.NumberFormat>();
const usdExactCache = new Map<string, Intl.NumberFormat>();
const intCache = new Map<string, Intl.NumberFormat>();
const pctCache = new Map<string, Intl.NumberFormat>();

function nf(cache: Map<string, Intl.NumberFormat>, key: string, make: () => Intl.NumberFormat) {
  let f = cache.get(key);
  if (!f) {
    f = make();
    cache.set(key, f);
  }
  return f;
}

/** Compact USD: $47.6k / $1.24M (locale digits + separators). */
export function fmtUsd(v: number | null, locale: string): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const f = nf(usdCache, locale, () =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "USD",
      notation: "compact",
      maximumFractionDigits: 2,
    }),
  );
  return f.format(v);
}

/** Fuller USD for the price line: $0.0004231 / $59.42 / $138.20. */
export function fmtPrice(v: number | null, locale: string): string {
  if (v == null || !Number.isFinite(v)) return "—";
  if (v === 0) return "$0";
  const digits = v >= 1 ? 4 : 6;
  const f = nf(usdExactCache, `${locale}:${digits}`, () =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 0,
      maximumFractionDigits: digits,
      significantDigits: undefined,
    } as Intl.NumberFormatOptions),
  );
  // For tiny prices Intl currency rounds too hard; fall back to plain.
  if (v < 0.01) {
    const plain = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 10,
    }).format(v);
    return `$${plain}`;
  }
  return f.format(v);
}

export function fmtInt(v: number | null, locale: string): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const f = nf(intCache, locale, () => new Intl.NumberFormat(locale));
  return f.format(Math.round(v));
}

/** Signed percent with locale decimal separator: +12.4% / -3,1%. */
export function fmtPct(v: number | null, locale: string, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const f = nf(pctCache, `${locale}:${digits}`, () =>
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }),
  );
  const sign = v > 0 ? "+" : "";
  return `${sign}${f.format(v)}%`;
}

/** Unsigned percent (shares, ratios): 37%. */
export function fmtPctPlain(v: number | null, locale: string, digits = 0): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const f = nf(pctCache, `p${locale}:${digits}`, () =>
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }),
  );
  return `${f.format(v)}%`;
}

export function fmtX(v: number | null, locale: string): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const f = nf(pctCache, `x${locale}:2`, () =>
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
  );
  return `${f.format(v)}×`;
}

export function fmtNum(v: number, kind: NumKind, locale: string): string {
  switch (kind) {
    case "usd":
      return fmtUsd(v, locale);
    case "usdExact":
      return fmtPrice(v, locale);
    case "pct":
      return fmtPct(v, locale);
    case "int":
      return fmtInt(v, locale);
    case "x":
      return fmtX(v, locale);
    default:
      return fmtInt(v, locale);
  }
}

/** Age from hours, localized via unit words supplied by the dictionary. */
export function fmtAge(
  hours: number | null,
  locale: string,
  units: { hour: string; hours: string; day: string; days: string; month: string; months: string },
): string {
  if (hours == null || !Number.isFinite(hours)) return "—";
  const f = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  if (hours < 24) {
    const h = Math.max(1, Math.round(hours));
    return `${fmtInt(h, locale)} ${h === 1 ? units.hour : units.hours}`;
  }
  const days = hours / 24;
  if (days < 30) {
    const d = Math.round(days * 10) / 10;
    return `${f.format(d)} ${d === 1 ? units.day : units.days}`;
  }
  const months = Math.round((days / 30) * 10) / 10;
  return `${f.format(months)} ${months === 1 ? units.month : units.months}`;
}

/** "Tue 14:32 UTC" style stamp, localized weekday via Intl. */
export function fmtStamp(unixSeconds: number, locale: string): string {
  const d = new Date(unixSeconds * 1000);
  const day = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(d);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${day} ${hh}:${mm} UTC`;
}
