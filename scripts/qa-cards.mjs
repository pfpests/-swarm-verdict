// Card-only re-check after layout fixes.
import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "qa-verdict");
const BASE = "http://localhost:3107";
const SANTAHAT = "4it4auVMDWy5Bf4VhvYPhfV4LERvei5sTmyeKm5fj1Ru";

const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell`,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${BASE}/?token=${SANTAHAT}`, { waitUntil: "networkidle" });
await page.waitForTimeout(4500);
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(1000);

const waitCard = async (w, h) => {
  await page.waitForFunction(
    ([width, height]) => {
      const img = document.querySelector('img[alt="Swarm Verdict card"]');
      return img && img.naturalWidth === width && (!height || img.naturalHeight === height);
    },
    [w, h],
    { timeout: 20000 },
  );
};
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

await waitCard(1080, 1080);
await saveCard("card-square.png");
await page.getByText("VERTICAL", { exact: false }).first().click();
await waitCard(1080, 1920);
await page.waitForTimeout(400);
await saveCard("card-story.png");
await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((x) => (x.textContent.includes("ANCHO") || x.textContent.includes("WIDE")));
  b?.click();
});
await waitCard(1200, 630);
await saveCard("card-wide.png");
await page.close();
await browser.close();
console.log("done");
