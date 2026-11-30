// 手元の確認用。新しい入場(並ぶ→歩く→決める)を実際の画面で通す。写しは scripts/best-position/out/entry-*.png
// 実行: node scripts/best-position/entry-check.mjs [商業施設型=mall|livehouse] [番号] [頭の回転を落とす倍率]
import { chromium } from "@playwright/test";
const venue = process.argv[2] || "mall", no = Number(process.argv[3] || 200), slow = Number(process.argv[4] || 1);
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: Number(process.env.BP_VW || 390), height: Number(process.env.BP_VH || 844) }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error" && !/cloudflareinsights|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
await page.goto("http://localhost:5199/best-position", { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__bp?.page);
await page.evaluate((c) => window.__bp.page.setCond(c), { seed: 123456, no, venue, women: !!process.env.BP_WOMEN, oshi: 4, hCm: 150 });
if (slow > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: slow }); }
await page.getByRole("button", { name: "入場する" }).click();
await page.waitForFunction(() => window.__bp?.entry);
// コマの間隔を測る
await page.evaluate(() => { window.__gaps = []; let l = performance.now(); const f = (n) => { window.__gaps.push(n - l); l = n; if (window.__gaps.length < 100000) requestAnimationFrame(f); }; requestAnimationFrame(f); });
const tag = `${venue}-${no}${process.env.BP_WOMEN ? "-women" : ""}${process.env.BP_VW ? "-" + process.env.BP_VW + "x" + process.env.BP_VH : ""}`;
await page.waitForTimeout(2500);
await page.screenshot({ path: `scripts/best-position/out/entry-${tag}-1queue.png` });
const st1 = await page.evaluate(() => window.__bp.entry.state());
// 自分の番になるまで待つ(早送りは押さない)
await page.waitForFunction(() => window.__bp.entry.state().phase === "walk", null, { timeout: 60000 });
const tWalk = await page.evaluate(() => window.__bp.entry.state().t);
await page.waitForTimeout(600);
await page.screenshot({ path: `scripts/best-position/out/entry-${tag}-2gate.png` });
// 画面の下から3分の1ほどの床を指で押す
const box = await page.locator("canvas").boundingBox();
await page.touchscreen.tap(box.x + box.width * Number(process.env.BP_TX || 0.6), box.y + box.height * Number(process.env.BP_TY || 0.62));
await page.waitForTimeout(300);
const st2 = await page.evaluate(() => window.__bp.entry.state());
await page.waitForTimeout(250);
await page.screenshot({ path: `scripts/best-position/out/entry-${tag}-3walking.png` });
await page.getByRole("button", { name: "ここに立つ" }).waitFor({ timeout: 20000 });
await page.waitForTimeout(300);
await page.screenshot({ path: `scripts/best-position/out/entry-${tag}-4stand.png` });
const gaps = await page.evaluate(() => window.__gaps.slice(5));
const st3 = await page.evaluate(() => window.__bp.entry.state());
await page.getByRole("button", { name: "ここに立つ" }).click();
await page.waitForFunction(() => window.__bp.page.phase === "shoot", null, { timeout: 5000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: `scripts/best-position/out/entry-${tag}-5shoot.png` });
const spot = await page.evaluate(() => window.__bp.page.spotId);
gaps.sort((a, b) => a - b);
const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
console.log(JSON.stringify({ tag, slow, queueAt2_5s: { phase: st1.phase, me: [st1.me.x, st1.me.z] }, tWalk, afterTap: { target: st2.me.target }, stood: [st3.me.x, st3.me.z, st3.me.zone], spot, fps: +(1000 / mean).toFixed(1), worstMs: +gaps[gaps.length - 1].toFixed(0), p99Ms: +gaps[Math.floor(gaps.length * 0.99)].toFixed(0), errors }));
await browser.close();
