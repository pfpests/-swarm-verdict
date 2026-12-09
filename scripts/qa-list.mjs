import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import path from "node:path";

const OUT = path.join(process.env.HOME, "workspace/long-tail-consumer/qa-verdict");
mkdirSync(OUT, { recursive: true });
const BASE = "http://localhost:3107";
const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell`,
});

// Desktop: hero + menu with live prices
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, locale: "es-ES" });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.body.innerText.includes("FDV"), null, { timeout: 20000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, "11-list-desktop.png") });
  console.log("shot 11-list-desktop.png");
  await page.close();
}

// Mobile: menu grid, then one tap on BONK -> council votes
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "es-ES" });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.body.innerText.includes("FDV"), null, { timeout: 20000 });
  await page.evaluate(() => document.querySelector("h2")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, "12-list-mobile.png") });
  console.log("shot 12-list-mobile.png");
  // one tap on the BONK card
  const bonk = page.locator("button", { hasText: "Bonk" }).first();
  await bonk.tap();
  // council reveal: fetch + 10 votes x 230ms, then settle
  await page.waitForTimeout(9000);
  await page.screenshot({ path: path.join(OUT, "13-list-tap-council-mobile.png"), fullPage: true });
  console.log("shot 13-list-tap-council-mobile.png");
  await page.close();
}
await browser.close();
