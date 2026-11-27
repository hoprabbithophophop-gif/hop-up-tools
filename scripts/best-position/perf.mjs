// 手元の確認用。1曲(等速・90秒)を通して、コマとコマの間が空いた長さを測る。体の作りを替える前と後を同じ条件で比べるために使う。
// 条件: スマホの大きさの画面(390×844、画素の密度2倍)、パソコンの画像処理の部品(GPU)で描く、頭の回転(CPU)を4分の1に落とす。
// 実機そのものではない(実機は別に確かめる)。
// 実行: node scripts/best-position/perf.mjs <名前> [soft]   (soft を付けると、GPU を使わない描き方で測る)
import { chromium } from "@playwright/test";
const label = process.argv[2] || "perf", soft = process.argv[3] === "soft";
const browser = await chromium.launch({ args: soft ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const cdp = await ctx.newCDPSession(page);
await page.goto("http://localhost:5199/best-position", { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__bp?.page);
const gpu = await page.evaluate(() => { const g = document.createElement("canvas").getContext("webgl2"); const e = g.getExtension("WEBGL_debug_renderer_info"); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : "?"; });
await page.evaluate(() => window.__bp.page.setCond({ seed: 123456, no: 200, venue: "mall", women: false, oshi: 4, hCm: 150 }));
await page.getByRole("button", { name: "入場する" }).click();
await page.getByRole("button", { name: "とばす" }).click().catch(() => {});
await page.waitForTimeout(300);
await page.getByRole("button", { name: "正面の後ろ" }).click();
await page.getByRole("button", { name: "ここに立つ" }).click();
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
const meter = () => {
  window.__gaps = { n: 0, max: 0, over100: 0, over250: 0, sum: 0, last: performance.now() };
  const f = (now) => { const g = window.__gaps, d = now - g.last; g.last = now; g.n++; g.sum += d; if (d > g.max) g.max = d; if (d > 100) g.over100++; if (d > 250) g.over250++; window.__gapRaf = requestAnimationFrame(f); };
  window.__gapRaf = requestAnimationFrame(f);
};
const read = () => { cancelAnimationFrame(window.__gapRaf); const g = window.__gaps; return { frames: g.n, meanMs: +(g.sum / g.n).toFixed(1), fps: +(1000 / (g.sum / g.n)).toFixed(1), worstMs: Math.round(g.max), over100ms: g.over100, over250ms: g.over250 }; };
// 前半は推しを追う。後半は手前の頭へ向けてピントを取られた状態(奥をぼかす描き方=2回描く)にする
await page.evaluate(() => { window.__bpAuto = { aim: true, zoom: 1 }; });
const t0 = Date.now();
await page.getByRole("button", { name: "撮影をはじめる" }).click();
await page.waitForTimeout(4000);
await page.evaluate(meter);
await page.waitForTimeout(40000);
await page.evaluate(() => { window.__bpAuto = { aim: true, zoom: 1, pitchOff: -0.5 }; });
await page.waitForFunction(() => window.__bp.page.phase === "result", null, { timeout: 400000 });
const shoot = await page.evaluate(read);
const songSec = (Date.now() - t0) / 1000;
await page.waitForFunction(() => window.__bp.replay);
const tri = await page.evaluate(() => { try { return window.__bp.replay.mismatch ? window.__bp.replay.mismatch(1, "mine", 1).triangles : null; } catch { return null; } });
// 見返し(左右2画面)を10秒
await page.getByRole("button", { name: /再生/ }).first().click();
await page.evaluate(meter);
await page.waitForTimeout(10000);
const replay = await page.evaluate(read);
console.log(JSON.stringify({ label, gpu, cpuThrottle: 4, songSec: +songSec.toFixed(1), crowdTriangles: tri, shoot, replay, errors }, null, 1));
await browser.close();
