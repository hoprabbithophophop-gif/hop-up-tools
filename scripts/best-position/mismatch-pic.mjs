// 手元の確認用。絵と計算のずれを絵にする(白=両方、赤=計算だけ、青=絵だけ)。
import { chromium } from "@playwright/test";
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await page.goto("http://localhost:5199/best-position", { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__bp?.page);
const cond = JSON.parse(process.env.BP_COND || "null") || { seed: 42, no: 200, venue: "mall", women: false, oshi: 0, hCm: 170 };
await page.evaluate(([c, w]) => { window.__bp.page.setCond(c); window.__which = w; }, [cond, process.env.BP_WHICH || "behind"]);
await page.getByRole("button", { name: "入場する" }).click();
await page.getByRole("button", { name: "とばす" }).click().catch(() => {});
await page.waitForTimeout(300);
await page.getByRole("button", { name: process.argv[2] || "正面の後ろ" }).click();
await page.getByRole("button", { name: "ここに立つ" }).click();
await page.evaluate((r) => { window.__bpAuto = { aim: true, speed: 60, zoom: 1, raise: r }; }, +(process.env.BP_RAISE || 0.8));
await page.getByRole("button", { name: "撮影をはじめる" }).click();
await page.waitForFunction(() => window.__bp.page.phase === "result", null, { timeout: 120000 });
await page.waitForFunction(() => window.__bp.replay);
await page.evaluate(() => {
  const m = window.__bp.replay.mismatch(5, window.__which, window.__which === "mine" ? -5 : 0).masks; window.__bp.replay.seek(5);
  const W = 180, H = 320, cv = document.createElement("canvas");
  cv.width = W; cv.height = H; cv.id = "diffpic"; cv.style.cssText = "position:fixed;left:0;top:0;width:360px;height:640px;z-index:9999;image-rendering:pixelated";
  const g = cv.getContext("2d"), im = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (H - 1 - y) * W + x, o = (y * W + x) * 4, a = m[0][k], b = m[1][k];
    im.data[o] = a && b ? 255 : b ? 255 : 0; im.data[o + 1] = a && b ? 255 : 0; im.data[o + 2] = a && b ? 255 : a ? 255 : 0; im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0); document.body.appendChild(cv);
});
await page.locator("#diffpic").screenshot({ path: `scripts/best-position/out/diffpic-${process.argv[3] || "a"}.png` });
await page.evaluate(() => document.getElementById("diffpic").remove()); await page.waitForTimeout(400); const cv = page.locator("canvas").last(); await cv.scrollIntoViewIfNeeded(); await cv.screenshot({ path: `scripts/best-position/out/diffpic-${process.argv[3] || "a"}-view.png` });
await browser.close();
