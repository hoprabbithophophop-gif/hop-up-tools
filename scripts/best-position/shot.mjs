// 手元の確認用。開発サーバー(5199番)の /best-position を自動で操作して、画面の写しと数値を取る。
// 実行: node scripts/best-position/shot.mjs <名前> '<JSON>'
import { chromium } from "@playwright/test";
const name = process.argv[2] || "run";
const o = JSON.parse(process.argv[3] || "{}");
const cond = { seed: 1, no: 200, venue: "mall", women: false, oshi: 2, hCm: 150, ...(o.cond || {}) };
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto("http://localhost:5199/best-position", { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__bp?.page);
await page.screenshot({ path: `scripts/best-position/out/${name}-0setup.png`, fullPage: true });
await page.evaluate((c) => window.__bp.page.setCond(c), cond);
await page.getByRole("button", { name: "入場する" }).click();
for (const n of o.entryShots || []) {
  await page.evaluate((x) => window.__bp.page.setShown(x), n);
  await page.waitForTimeout(60);
}
await page.getByRole("button", { name: "とばす" }).click().catch(() => {});
await page.waitForTimeout(300);
if (o.spotId != null) await page.evaluate((id) => window.__bp.page.setSpotId(id), o.spotId);
else await page.getByRole("button", { name: o.quick || "正面の後ろ" }).click();
await page.waitForTimeout(100);
await page.screenshot({ path: `scripts/best-position/out/${name}-1entry.png`, fullPage: true });
await page.getByRole("button", { name: "ここに立つ" }).click();
await page.evaluate((a) => { window.__bpAuto = a; }, { aim: true, speed: 1, ...(o.auto || {}) });
await page.getByRole("button", { name: "撮影をはじめる" }).click();
await page.waitForFunction(() => window.__bp?.shoot?.frame());
const probes = [];
for (const t of o.shots || [10]) {
  await page.waitForFunction((x) => window.__bp.shoot.state().t >= x, t, { timeout: 120000 });
  probes.push(await page.evaluate(() => ({ t: window.__bp.shoot.state().t, ev: window.__bp.shoot.frame().ev, gain: window.__bp.shoot.frame().gain, fx: { focus: window.__bp.shoot.frame().focusNear, grain: window.__bp.shoot.frame().grain, shake: window.__bp.shoot.frame().shake }, probe: window.__bp.shoot.probe() })));
  await page.waitForTimeout(80);
  await page.screenshot({ path: `scripts/best-position/out/${name}-2shoot-t${t}.png` });
}
if (o.finish !== false) {
  await page.evaluate((s) => { window.__bpAuto.speed = s; }, o.finishSpeed || 40);
  await page.waitForFunction(() => window.__bp.page.phase === "result", null, { timeout: 180000 });
  await page.waitForTimeout(500);
  const res = await page.evaluate(() => ({ attempts: window.__bp.page.attempts, best: window.__bp.page.best, rec: window.__bp.page.rec, heatPositive: window.__bp.page.heat.filter((v) => v > 0.05).length, behind: [20, 45, 70].map((t) => window.__bp.replay.probeBehind(t)) }));
  await page.screenshot({ path: `scripts/best-position/out/${name}-3result.png`, fullPage: true });
  console.log(JSON.stringify({ probes, res, errors }, null, 1));
} else console.log(JSON.stringify({ probes, errors }, null, 1));
await browser.close();
