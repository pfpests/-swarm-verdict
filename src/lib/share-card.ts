// The shareable council card — drawn on canvas in three formats,
// each with its own composition (never a crop):
//   square 1080×1080 (feed) · story 1080×1920 (stories/TikTok)
//   wide 1200×630 (posts / OG-style)
// Content: the sealed tally as a graffiti stamp, the token, the top
// reasons of each side WITH their figures (the pests' own reason
// lines), the ten stickers, the PFP seal and the invitation.
// Pest art is the official sheet, drawn as-is.

import { PESTS, type VerdictReport } from "./verdict/pests";
import { formatReason, t, type Locale } from "./i18n";
import { fmtPrice } from "./format";

export type CardFormat = "square" | "story" | "wide";
export const CARD_SIZES: Record<CardFormat, { w: number; h: number }> = {
  square: { w: 1080, h: 1080 },
  story: { w: 1080, h: 1920 },
  wide: { w: 1200, h: 630 },
};

const NAVY = "#070B14";
const CARD = "#0E1626";
const INK = "#E8EEF9";
const MUTE = "#8FA3C4";
const LIME = "#C8FF1F";
const PINK = "#FF2E9A";
const PAPER = "#F2F6FF";

let fontsReady: Promise<void> | null = null;
function loadFonts(): Promise<void> {
  if (fontsReady) return fontsReady;
  fontsReady = (async () => {
    try {
      const syne = new FontFace("SyneX", "url(/fonts/Syne-ExtraBold.ttf)");
      const caveat = new FontFace("CaveatX", "url(/fonts/CaveatBrush.ttf)");
      await Promise.all([syne.load(), caveat.load()]);
      document.fonts.add(syne);
      document.fonts.add(caveat);
    } catch {
      /* fall back to system fonts — the card still reads */
    }
  })();
  return fontsReady;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  let consumed = 0;
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line);
      line = w;
      consumed++;
      if (lines.length === maxLines) break;
    } else {
      line = next;
      consumed++;
    }
  }
  if (line && lines.length < maxLines) {
    lines.push(line);
    consumed = words.length;
  }
  // Ellipsis only when words were actually left over.
  if (consumed < words.length && lines.length > 0) {
    let last = lines[lines.length - 1];
    while (last.length > 3 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last}…`;
  }
  return lines;
}

/** Shrink the current font size until `text` fits `maxW`; returns size. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, maxW: number, weight: string, size: number, family: string): number {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (s > 10 && ctx.measureText(text).width > maxW) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

function drawSticker(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  size: number,
  tiltDeg: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((tiltDeg * Math.PI) / 180);
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowOffsetX = size * 0.05;
  ctx.shadowOffsetY = size * 0.07;
  ctx.fillStyle = PAPER;
  const half = size / 2;
  rr(ctx, -half, -half, size, size, size * 0.14);
  ctx.fill();
  ctx.shadowColor = "transparent";
  const pad = size * 0.045;
  ctx.save();
  rr(ctx, -half + pad, -half + pad, size - pad * 2, size - pad * 2, size * 0.1);
  ctx.clip();
  ctx.fillStyle = CARD;
  ctx.fillRect(-half + pad, -half + pad, size - pad * 2, size - pad * 2);
  ctx.drawImage(img, -half + pad, -half + pad, size - pad * 2, size - pad * 2);
  ctx.restore();
  ctx.restore();
}

function drawStamp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  verdict: "BUY" | "SELL" | "NO_CALL",
  tallyText: string,
  councilLabel: string,
  maxW: number,
) {
  const color = verdict === "BUY" ? LIME : verdict === "SELL" ? PINK : MUTE;
  const word = verdict === "NO_CALL" ? "NO CALL" : verdict;
  const big = `${tallyText} ${word}`;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-8 * Math.PI) / 180);
  ctx.scale(scale, scale);
  // Size the box to the wider of the two lines at their final sizes.
  const labelSize = fitFont(ctx, councilLabel, maxW / scale - 90, "800", 40, "SyneX, sans-serif");
  const labelW = ctx.measureText(councilLabel).width;
  const bigSize = fitFont(ctx, big, maxW / scale - 90, "800", 118, "SyneX, sans-serif");
  const bigW = ctx.measureText(big).width;
  const boxW = Math.max(labelW, bigW) + 90;
  const boxH = 236;
  // splat behind
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  ctx.ellipse(0, 6, boxW / 2 + 12, 128, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = 10;
  rr(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 22);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.font = `800 ${labelSize}px SyneX, sans-serif`;
  ctx.fillText(councilLabel, 0, -52);
  ctx.font = `800 ${bigSize}px SyneX, sans-serif`;
  ctx.fillText(big, 0, 62);
  ctx.restore();
}

export interface CardStrings {
  councilLabel: string;
  topBuyLabel: string;
  topSellLabel: string;
  tagline: string;
  url: string;
}

export function cardStrings(locale: Locale, url: string): CardStrings {
  return {
    councilLabel: t(locale, "card.council"),
    topBuyLabel: t(locale, "card.topBuy"),
    topSellLabel: t(locale, "card.topSell"),
    tagline: t(locale, "card.tagline"),
    url,
  };
}

export async function renderCard(
  report: VerdictReport,
  locale: Locale,
  format: CardFormat,
  url: string,
): Promise<Blob> {
  await loadFonts();
  const { w, h } = CARD_SIZES[format];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const maybeCtx = canvas.getContext("2d");
  if (!maybeCtx) throw new Error("no 2d context");
  const ctx: CanvasRenderingContext2D = maybeCtx;

  const a = report.analytics;
  const s = cardStrings(locale, url);
  const imgs = new Map<string, HTMLImageElement>();
  await Promise.all(
    PESTS.map(async (p) => {
      try {
        imgs.set(p.id, await loadImage(`/characters/${p.id}.png`));
      } catch { /* missing art: the card still ships */ }
    }),
  );

  // ---- wall ----
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, w, h);
  const g1 = ctx.createRadialGradient(w * 0.06, 0, 10, w * 0.06, 0, w * 0.5);
  g1.addColorStop(0, "rgba(255,46,154,0.10)");
  g1.addColorStop(1, "rgba(255,46,154,0)");
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, w, h);
  const g2 = ctx.createRadialGradient(w * 0.97, h * 0.1, 10, w * 0.97, h * 0.1, w * 0.55);
  g2.addColorStop(0, "rgba(200,255,31,0.09)");
  g2.addColorStop(1, "rgba(200,255,31,0)");
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, w, h);

  const tallyText = `${report.tally.buy}–${report.tally.sell}`;
  const verdictColor = report.verdict === "BUY" ? LIME : report.verdict === "SELL" ? PINK : MUTE;

  const buyReasons = report.votes.filter((v) => v.vote === "BUY").slice(0, 2);
  const sellReasons = report.votes.filter((v) => v.vote === "SELL").slice(0, 2);

  function title(x: number, y: number, size: number, align: CanvasTextAlign = "left") {
    ctx.textAlign = align;
    const s = fitFont(ctx, "SWARM VERDICT", w - 110, "800", size, "SyneX, sans-serif");
    ctx.font = `800 ${s}px SyneX, sans-serif`;
    ctx.fillStyle = PINK;
    ctx.fillText("SWARM VERDICT", x + s * 0.06, y + s * 0.06);
    ctx.fillStyle = INK;
    ctx.fillText("SWARM VERDICT", x, y);
  }

  function tokenLine(x: number, y: number, nameSize: number, align: CanvasTextAlign = "left", maxWOverride?: number) {
    ctx.textAlign = align;
    const name = `${a.name}  $${a.symbol}`;
    const maxW = maxWOverride ?? (align === "center" ? w - 110 : w - x - 55);
    const s = fitFont(ctx, name, maxW, "700", nameSize, "SyneX, sans-serif");
    ctx.fillStyle = INK;
    ctx.font = `700 ${s}px SyneX, sans-serif`;
    ctx.fillText(name, x, y);
    ctx.fillStyle = MUTE;
    ctx.font = `400 ${nameSize * 0.52}px monospace`;
    ctx.fillText(fmtPrice(a.priceUsd, locale), x, y + nameSize * 0.78);
  }

  function reasonBlock(
    x: number, y: number, maxW: number,
    label: string, color: string,
    votes: typeof buyReasons, fontSize: number,
  ): number {
    let cy = y;
    // tilted tag label
    ctx.save();
    ctx.translate(x + 8, cy);
    ctx.rotate((-2.2 * Math.PI) / 180);
    ctx.fillStyle = color;
    const labelW = ctx.measureText(label).width;
    ctx.font = `${fontSize * 1.05}px CaveatX, cursive`;
    const tw = ctx.measureText(label).width + 34;
    void labelW;
    ctx.fillRect(-8, -fontSize * 1.02, tw, fontSize * 1.5);
    ctx.fillStyle = color === LIME ? "#0A0F1E" : "#FFFFFF";
    ctx.textAlign = "left";
    ctx.fillText(label, 8, fontSize * 0.28);
    ctx.restore();
    cy += fontSize * 1.15;
    ctx.font = `400 ${fontSize * 0.82}px monospace`;
    for (const v of votes) {
      const pest = PESTS.find((p) => p.id === v.pestId);
      const img = imgs.get(v.pestId);
      const textX = x + fontSize * 2.5;
      if (img && pest) drawSticker(ctx, img, x + fontSize * 0.95, cy + fontSize * 0.75, fontSize * 1.9, pest.tilt);
      ctx.fillStyle = INK;
      ctx.textAlign = "left";
      const lines = wrap(ctx, `${pest?.name ?? ""} — ${formatReason(locale, v)}`, maxW - fontSize * 2.5, 3);
      lines.forEach((ln, i) => ctx.fillText(ln, textX, cy + fontSize * 0.72 + i * fontSize * 1.02));
      cy += Math.max(fontSize * 1.9, lines.length * fontSize * 1.02 + fontSize * 0.55);
    }
    if (votes.length === 0) {
      ctx.fillStyle = MUTE;
      ctx.textAlign = "left";
      ctx.fillText("—", x + fontSize * 2.5, cy + fontSize * 0.7);
      cy += fontSize * 1.6;
    }
    return cy;
  }

  function stickerRow(cx: number, cy: number, size: number, gap: number) {
    const total = PESTS.length * size + (PESTS.length - 1) * gap;
    let x = cx - total / 2 + size / 2;
    for (const p of PESTS) {
      const img = imgs.get(p.id);
      if (img) drawSticker(ctx, img, x, cy, size, p.tilt);
      x += size + gap;
    }
  }

  function footer(y: number, size: number) {
    ctx.textAlign = "center";
    ctx.fillStyle = INK;
    ctx.font = `${size * 1.5}px CaveatX, cursive`;
    ctx.fillText(s.tagline, w / 2, y);
    ctx.fillStyle = verdictColor;
    const us = fitFont(ctx, s.url, w - 90, "700", size, "monospace");
    ctx.font = `700 ${us}px monospace`;
    ctx.fillText(s.url, w / 2, y + size * 1.5);
    ctx.fillStyle = MUTE;
    ctx.font = `400 ${size * 0.72}px monospace`;
    // The credit line names the swarm's home: every card that
    // travels also points at pfpests.xyz.
    ctx.fillText("PFP SWARM · pfpests.xyz · built by TIDElabs · Data: CoinGecko", w / 2, y + size * 2.45);
  }

  if (format === "square") {
    title(64, 108, 74);
    tokenLine(64, 218, 58);
    drawStamp(ctx, w / 2, 448, 1.06, report.verdict, tallyText, s.councilLabel, w - 120);
    const midY = 640;
    reasonBlock(64, midY, w / 2 - 84, s.topBuyLabel, LIME, buyReasons, 30);
    reasonBlock(w / 2 + 20, midY, w / 2 - 84, s.topSellLabel, PINK, sellReasons, 30);
    stickerRow(w / 2, 916, 76, 14);
    footer(1012, 25);
  } else if (format === "story") {
    title(w / 2, 170, 92, "center");
    tokenLine(w / 2, 330, 66, "center");
    drawStamp(ctx, w / 2, 640, 1.12, report.verdict, tallyText, s.councilLabel, w - 120);
    let y = 890;
    y = reasonBlock(80, y, w - 160, s.topBuyLabel, LIME, buyReasons, 36);
    y += 48;
    y = reasonBlock(80, y, w - 160, s.topSellLabel, PINK, sellReasons, 36);
    // sticker grid 5 × 2
    const size = 132;
    const gap = 22;
    const total = 5 * size + 4 * gap;
    const gy = 1548;
    PESTS.forEach((p, i) => {
      const col = i % 5;
      const row = Math.floor(i / 5);
      const img = imgs.get(p.id);
      if (img) drawSticker(ctx, img, w / 2 - total / 2 + size / 2 + col * (size + gap), gy + row * (size + gap), size, p.tilt);
    });
    footer(1858, 23);
  } else {
    // wide
    title(48, 92, 46);
    tokenLine(48, 186, 42, "left", 520);
    drawStamp(ctx, 300, 408, 0.82, report.verdict, tallyText, s.councilLabel, 560);
    reasonBlock(620, 148, w - 668, s.topBuyLabel, LIME, buyReasons, 26);
    reasonBlock(620, 372, w - 668, s.topSellLabel, PINK, sellReasons, 26);
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.font = "34px CaveatX, cursive";
    ctx.fillText(s.tagline, 48, 572);
    ctx.fillStyle = verdictColor;
    const wus = fitFont(ctx, s.url, 520, "700", 20, "monospace");
    ctx.font = `700 ${wus}px monospace`;
    ctx.fillText(s.url, 48, 604);
    ctx.fillStyle = MUTE;
    ctx.font = "400 16px monospace";
    ctx.textAlign = "right";
    ctx.fillText("PFP SWARM · pfpests.xyz · built by TIDElabs · Data: CoinGecko", w - 48, 604);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png");
  });
}
