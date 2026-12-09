// Visual QA as a real user: deep-link a live memecoin, watch the
// council vote, switch languages (EN / العربية RTL / 中文), capture the
// share cards and a mobile pass. Screenshots → ../qa-verdict/
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "qa-verdict");
mkdirSync(OUT, { recursive: true });
const BASE = "http://localhost:3107";
const SANTAHAT = "4it4auVMDWy5Bf4VhvYPhfV4LERvei5sTmyeKm5fj1Ru";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell`,
});
const shot = async (page, name) => {
  await page.screenshot({ path: path.join(OUT, name) });
  console.log("shot", name);
};

{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${BASE}/?token=${SANTAHAT}`, { waitUntil: "networkidle" });
  // council reveal: 10 votes × 230ms + fetch time
  await page.waitForTimeout(4500);
  await shot(page, "01-council-es-desktop.png");
  await page.screenshot({ path: path.join(OUT, "02-full-es-desktop.png"), fullPage: true });
  console.log("shot 02-full-es-desktop.png");

  // share card: square preview + save the actual PNG bytes
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(1200);
  await shot(page, "03-share-square-es.png");
  const saveCard = async (fname) => {
    const b64 = await page.evaluate(async () => {
      const img = document.querySelector('img[alt="Swarm Verdict card"]');
      const blob = await (await fetch(img.src)).blob();
      return await new Promise((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(",")[1]);
        r.readAsDataURL(blob);
      });
    });
    writeFileSync(path.join(OUT, fname), Buffer.from(b64, "base64"));
    console.log("saved", fname);
  };
  await saveCard("card-square.png");
  await page.getByText("VERTICAL · STORIES", { exact: false }).first().click();
  await page.waitForTimeout(1200);
  await shot(page, "04-share-story-es.png");
  await saveCard("card-story.png");
  await page.getByText("ANCHO · PUBLICACIONES", { exact: false }).first().click().catch(async () => {
    await page.getByText("WIDE", { exact: false }).first().click();
  });
  await page.waitForTimeout(1200);
  await saveCard("card-wide.png");

  // language: English
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("button", { name: "English" }).click();
  await page.waitForTimeout(600);
  await shot(page, "05-council-en-desktop.png");

  // language: العربية (RTL + safe display)
  await page.getByRole("button", { name: "العربية" }).click();
  await page.waitForTimeout(600);
  await shot(page, "06-council-ar-desktop.png");

  // language: 简体中文
  await page.getByRole("button", { name: "简体中文" }).click();
  await page.waitForTimeout(600);
  await shot(page, "07-council-zh-desktop.png");
  await page.close();
}

{
  // mobile, USDC via the example chip — the real-user path
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await shot(page, "08-home-mobile.png");
  await page.getByRole("button", { name: "USDC" }).click();
  await page.waitForTimeout(6000);
  await shot(page, "09-council-mobile.png");
  await page.screenshot({ path: path.join(OUT, "10-full-mobile.png"), fullPage: true });
  console.log("shot 10-full-mobile.png");
  await page.close();
}

await browser.close();
console.log("QA done");
