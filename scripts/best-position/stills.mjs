// 手元の確認用。入場の作り直し前の止め絵3枚を docs/shots/entry-still-*.png に写す(stills-scene.ts を使う)。
// 実行: node scripts/best-position/stills.mjs  (手元の画面の係が 5199 で動いていること)
import { chromium } from "@playwright/test";
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await (await browser.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 3 })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto("http://localhost:5199/best-position", { waitUntil: "networkidle" });
const out = [];
out.push(await page.evaluate(async () => (await import("/scripts/best-position/stills-scene.ts")).reach()));
for (const n of [1, 2, 3]) {
  out.push(await page.evaluate(async (n) => (await import("/scripts/best-position/stills-scene.ts")).shot(n), n));
  await page.waitForTimeout(400);
  await page.locator("#still").screenshot({ path: `docs/shots/entry-still-${n}.png` });
}
console.log(JSON.stringify({ out, errors }, null, 1));
await browser.close();
