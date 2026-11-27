// 手元の確認用。絵(描いた観客の形)と計算(当たりを見る部品の形)が、同じ画素にあるかを突き合わせる。
// 合否の線(数字を見る前に決めた): どの場面でも、ずれた画素が画面全体の 5% 以下、片寄り(計算−絵)が ±2.5% 以内。
// 実行: node scripts/best-position/mismatch.mjs
import { chromium } from "@playwright/test";
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errors = [], rows = [];
const cases = [];
for (const seed of [123456, 42, 7]) for (const [venue, quick] of [["mall", "正面の後ろ"], ["mall", "いちばん前の空き"], ["mall", "上の階"], ["mall", "ステージ横"], ["livehouse", "正面の後ろ"], ["livehouse", "いちばん前の空き"]]) {
  cases.push({ cond: { seed, no: seed === 7 ? 60 : 200, venue, women: false, oshi: seed % 6, hCm: seed === 42 ? 170 : 150 }, quick, raise: seed === 42 ? 0.8 : 0.6 });
}
let worst = 0, worstBias = 0;
for (const c of cases) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("http://localhost:5199/best-position", { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__bp?.page);
  await page.evaluate((cond) => window.__bp.page.setCond(cond), c.cond);
  await page.getByRole("button", { name: "入場する" }).click();
  await page.getByRole("button", { name: "とばす" }).click().catch(() => {});
  await page.waitForTimeout(300);
  const btn = page.getByRole("button", { name: c.quick });
  if (!(await btn.count())) { await page.close(); continue; }
  await btn.click();
  await page.getByRole("button", { name: "ここに立つ" }).click();
  await page.evaluate((r) => { window.__bpAuto = { aim: true, speed: 60, zoom: 1, raise: r }; }, c.raise);
  await page.getByRole("button", { name: "撮影をはじめる" }).click();
  await page.waitForFunction(() => window.__bp.page.phase === "result", null, { timeout: 120000 });
  await page.waitForFunction(() => window.__bp.replay);
  for (const t of [5, 40, 75]) for (const [which, zoom] of [["mine", 1], ["mine", 3], ["mine", 5], ["behind", 0]]) {
    const m = await page.evaluate(([t, which, zoom]) => window.__bp.replay.mismatch(t, which, zoom), [t, which, zoom]);
    const diff = m.onlyDrawn + m.onlyCalc, bias = m.calc - m.drawn;
    worst = Math.max(worst, diff); if (Math.abs(bias) > Math.abs(worstBias)) worstBias = bias;
    rows.push({ venue: c.cond.venue, seed: c.cond.seed, spot: c.quick, t, which, zoom, drawn: +m.drawn.toFixed(3), calc: +m.calc.toFixed(3), diff: +diff.toFixed(3), bias: +bias.toFixed(3), tri: m.triangles });
  }
  await page.close();
}
rows.sort((a, b) => b.diff - a.diff);
console.log(rows.slice(0, 12).map((r) => JSON.stringify(r)).join("\n"));
const mean = (k) => rows.reduce((a, r) => a + r[k], 0) / rows.length;
for (const w of ["mine1", "mine3", "mine5", "behind0"]) {
  const g = rows.filter((r) => r.which + r.zoom === w);
  console.log(JSON.stringify({ which: w, scenes: g.length, over: g.filter((r) => r.diff > 0.05 || Math.abs(r.bias) > 0.025).length, worstDiff: Math.max(...g.map((r) => r.diff)), worstBias: g.reduce((a, r) => Math.abs(r.bias) > Math.abs(a) ? r.bias : a, 0), meanDiff: +(g.reduce((a, r) => a + r.diff, 0) / g.length).toFixed(3) }));
}
console.log(JSON.stringify({ scenes: rows.length, worstDiff: +worst.toFixed(3), worstBias: +worstBias.toFixed(3), meanDiff: +mean("diff").toFixed(3), meanBias: +mean("bias").toFixed(3), pass: worst <= 0.05 && Math.abs(worstBias) <= 0.025, errors }));
await browser.close();
