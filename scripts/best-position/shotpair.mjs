// 手元の確認用。同じ並び・同じ立ち位置・同じ時刻・同じ向きで、見返しの画面(左=自分、右=真後ろの150cmの人)を写す。
// 体の作りを替える前と後で同じ条件の写しを取るために使う。
// 実行: node scripts/best-position/shotpair.mjs <名前(before/after など)>
import { chromium } from "@playwright/test";
const label = process.argv[2] || "shot";
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errors = [];
const cases = [
  { name: "150back", cond: { seed: 123456, no: 200, venue: "mall", women: false, oshi: 4, hCm: 150 }, quick: "正面の後ろ", auto: { aim: true, speed: 60, zoom: 1 }, times: [20, 45] },
  { name: "170mid", cond: { seed: 42, no: 120, venue: "mall", women: false, oshi: 2, hCm: 170 }, quick: "いちばん前の空き", auto: { aim: true, speed: 60, zoom: 1, raise: 0.8 }, times: [20] },
];
for (const c of cases) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })).newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("http://localhost:5199/best-position", { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__bp?.page);
  await page.evaluate((cond) => window.__bp.page.setCond(cond), c.cond);
  await page.getByRole("button", { name: "入場する" }).click();
  await page.getByRole("button", { name: "とばす" }).click().catch(() => {});
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: c.quick }).click();
  await page.getByRole("button", { name: "ここに立つ" }).click();
  await page.evaluate((a) => { window.__bpAuto = a; }, c.auto);
  await page.getByRole("button", { name: "撮影をはじめる" }).click();
  await page.waitForFunction(() => window.__bp.page.phase === "result", null, { timeout: 120000 });
  await page.waitForFunction(() => window.__bp.replay);
  for (const t of c.times) {
    await page.evaluate((t) => window.__bp.replay.seek(t), t);
    await page.waitForTimeout(500);
    const cv = page.locator("canvas").last();
    await cv.scrollIntoViewIfNeeded();
    await cv.screenshot({ path: `scripts/best-position/out/pair-${label}-${c.name}-t${t}.png` });
  }
  await page.close();
}
console.log(JSON.stringify({ label, errors }));
await browser.close();
