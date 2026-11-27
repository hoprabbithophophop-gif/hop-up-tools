// 手元の確認用。いくつかの立ち位置から撮影画面を写して、観客の見た目(服・髪・腕・スマホ)を目で確かめる。
import { chromium } from "@playwright/test";
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const errors = [];
for (const [seed, venue, quick, auto] of [[7, "mall", "ステージ横", { yawOff: 1.1, pitchOff: -0.25 }], [7, "mall", "上の階", { pitchOff: -0.1, zoom: 2.5 }], [3, "livehouse", "正面の後ろ", {}], [999999, "mall", "正面の後ろ", {}], [42, "mall", "いちばん前の空き", { yawOff: 2.6, pitchOff: -0.1 }]]) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("http://localhost:5199/best-position", { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__bp?.page);
  await page.evaluate(([seed, venue]) => window.__bp.page.setCond({ seed, no: 200, venue, women: false, oshi: 2, hCm: 160 }), [seed, venue]);
  await page.getByRole("button", { name: "入場する" }).click();
  await page.getByRole("button", { name: "とばす" }).click().catch(() => {});
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: quick }).click();
  await page.getByRole("button", { name: "ここに立つ" }).click();
  await page.evaluate((a) => { window.__bpAuto = { zoom: 1, ...a }; }, auto);
  await page.getByRole("button", { name: "撮影をはじめる" }).click();
  await page.waitForTimeout(6000);
  await page.locator("canvas").first().screenshot({ path: `scripts/best-position/out/looks-${venue}-${seed}-${quick}.png` });
  await page.close();
}
console.log(JSON.stringify({ errors }));
await browser.close();
