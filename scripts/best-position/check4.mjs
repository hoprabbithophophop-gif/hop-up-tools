// 手元の確認用。入場の途中(92番まで)の会場図と、正面の後ろから撮っている画面を写す。
import { chromium } from "@playwright/test";
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errors = [];
for (const seed of [123456, 7, 42]) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("http://localhost:5199/best-position", { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__bp?.page);
  await page.evaluate((seed) => window.__bp.page.setCond({ seed, no: 200, venue: "mall", women: false, oshi: 4, hCm: 150 }), seed);
  await page.getByRole("button", { name: "入場する" }).click();
  await page.evaluate(() => window.__bp.page.setShown(92));
  await page.waitForTimeout(150);
  await page.screenshot({ path: `scripts/best-position/out/c4-entry92-${seed}.png`, fullPage: true });
  await page.getByRole("button", { name: "とばす" }).click().catch(() => {});
  await page.waitForTimeout(300);
  await page.screenshot({ path: `scripts/best-position/out/c4-entry200-${seed}.png`, fullPage: true });
  await page.getByRole("button", { name: "正面の後ろ" }).click();
  await page.getByRole("button", { name: "ここに立つ" }).click();
  await page.getByRole("button", { name: "撮影をはじめる" }).click();
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `scripts/best-position/out/c4-shoot-${seed}.png` });
  await page.close();
}
console.log(JSON.stringify({ errors }));
await browser.close();
