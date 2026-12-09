// i18n registry — the FIB locale set (17 locales), mirrored from
// ~/workspace/fib/packages/i18n: order, names, default 'es', RTL = ['ar'].
import { en, type Dict } from "./en";
import { es } from "./es";
import { zh } from "./zh";
import { zhTW } from "./zh-TW";
import { pt } from "./pt";
import { fr } from "./fr";
import { de } from "./de";
import { ja } from "./ja";
import { ko } from "./ko";
import { hi } from "./hi";
import { ar } from "./ar";
import { id } from "./id";
import { th } from "./th";
import { vi } from "./vi";
import { tr } from "./tr";
import { ru } from "./ru";
import { it } from "./it";
import type { FigureSpec, NumParam, PestVote, PointSpec } from "../verdict/pests";
import { fmtAge, fmtInt, fmtPct, fmtPctPlain, fmtUsd, fmtX } from "../format";

export const LOCALES = [
  "es", "en", "zh", "zh-TW", "pt", "fr", "de", "ja", "ko", "hi",
  "ar", "id", "th", "vi", "tr", "ru", "it",
] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "es";

export const LOCALE_NAMES: Record<Locale, string> = {
  es: "Español", en: "English", zh: "简体中文", "zh-TW": "繁體中文",
  pt: "Português", fr: "Français", de: "Deutsch", ja: "日本語", ko: "한국어",
  hi: "हिन्दी", ar: "العربية", id: "Bahasa Indonesia", th: "ไทย",
  vi: "Tiếng Việt", tr: "Türkçe", ru: "Русский", it: "Italiano",
};

const RTL: Locale[] = ["ar"];
export function isRtl(locale: Locale): boolean {
  return RTL.includes(locale);
}

const DICTS: Record<Locale, Dict> = {
  es, en, zh, "zh-TW": zhTW, pt, fr, de, ja, ko, hi, ar, id, th, vi, tr, ru, it,
};

export function isLocale(value: string | null | undefined): value is Locale {
  return !!value && (LOCALES as readonly string[]).includes(value);
}

/** Match a browser language tag (e.g. "es-ES", "zh-CN", "pt-BR") to a locale. */
export function matchLocale(tag: string | null | undefined): Locale | null {
  if (!tag) return null;
  if (isLocale(tag)) return tag;
  const lower = tag.toLowerCase();
  if (lower.startsWith("zh-tw") || lower.startsWith("zh-hk") || lower.startsWith("zh-hant")) return "zh-TW";
  if (lower.startsWith("zh")) return "zh";
  const base = lower.split("-")[0];
  return isLocale(base) ? base : null;
}

export function dict(locale: Locale): Dict {
  return DICTS[locale] ?? en;
}

export function t(locale: Locale, key: keyof Dict, nums: (string | number)[] = []): string {
  let s = dict(locale)[key] ?? en[key] ?? key;
  nums.forEach((n, i) => {
    s = s.split(`{${i}}`).join(String(n));
  });
  return s;
}

function ageUnits(locale: Locale) {
  const d = dict(locale);
  return {
    hour: d["unit.hour"], hours: d["unit.hours"],
    day: d["unit.day"], days: d["unit.days"],
    month: d["unit.month"], months: d["unit.months"],
  };
}

export function formatFigure(locale: Locale, fig: FigureSpec | null): string {
  if (!fig) return "";
  switch (fig.kind) {
    case "pct": return fmtPct(fig.value, locale);
    case "pctPlain": return fmtPctPlain(fig.value, locale);
    case "usd": return fmtUsd(fig.value, locale);
    case "x": return fmtX(fig.value, locale);
    case "age": return fmtAge(fig.hours, locale, ageUnits(locale));
    case "pair":
      return `${fmtInt(fig.buys, locale)} ${t(locale, "figure.buys")} · ${fmtInt(fig.sells, locale)} ${t(locale, "figure.sells")}`;
    case "key": return t(locale, fig.key as keyof Dict);
  }
}

/** One interpolated number. The "age" kind is an extension used by
 *  why-points: the raw value is hours, rendered as a localized age. */
function paramText(locale: Locale, p: NumParam): string {
  const k = p.k as string;
  switch (k) {
    case "usd": return fmtUsd(p.v, locale);
    case "usdExact": return fmtUsd(p.v, locale);
    case "pct": return fmtPct(p.v, locale);
    case "pctPlain": return fmtPctPlain(p.v, locale);
    case "x": return fmtX(p.v, locale);
    case "age": return fmtAge(p.v, locale, ageUnits(locale));
    default: return fmtInt(p.v, locale);
  }
}

export function formatNums(locale: Locale, nums: NumParam[]): string[] {
  return nums.map((p) => paramText(locale, p));
}

export function formatReason(locale: Locale, vote: PestVote): string {
  const key = vote.reasonKey as keyof Dict;
  let s = dict(locale)[key] ?? en[key] ?? key;
  if (s.includes("{fig}")) s = s.split("{fig}").join(formatFigure(locale, vote.figure));
  formatNums(locale, vote.reasonNums).forEach((n, i) => {
    s = s.split(`{${i}}`).join(n);
  });
  return s;
}

export function formatPoint(locale: Locale, point: PointSpec): string {
  const key = point.key as keyof Dict;
  let s = dict(locale)[key] ?? en[key] ?? key;
  formatNums(locale, point.nums).forEach((n, i) => {
    s = s.split(`{${i}}`).join(n);
  });
  return s;
}

export { en };
export type { Dict };
