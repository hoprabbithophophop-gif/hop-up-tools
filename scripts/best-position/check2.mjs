// 手元の確認用。監査で見つかった点の直しを確かめる。
import { chromium } from "@playwright/test";
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
const errors = [], warns = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (/context/i.test(m.text())) warns.push(m.text()); });
const out = {};
await page.goto("http://localhost:5199/best-position", { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__bp?.page);
// 番号の欄: 全部消してから 200 と打つ
const no = page.getByRole("textbox", { name: "整理番号" });
await no.click();
for (let i = 0; i < 4; i++) await page.keyboard.press("Backspace");
await page.keyboard.type("200");
out.noAfterType = await page.evaluate(() => window.__bp.page.cond.no);
out.noShown = await no.inputValue();
const seed = page.getByRole("textbox", { name: "観客の並びの番号" });
await seed.click();
for (let i = 0; i < 7; i++) await page.keyboard.press("Backspace");
await page.keyboard.type("654321");
out.seedShown = await seed.inputValue();
out.seed = await page.evaluate(() => window.__bp.page.cond.seed);
await page.evaluate(() => window.__bp.page.setCond({ venue: "mall", women: false, oshi: 2, hCm: 150 }));
await page.getByRole("button", { name: "入場する" }).click();
for (const n of [20, 60, 110]) {
  await page.evaluate((x) => window.__bp.page.setShown(x), n);
  await page.waitForTimeout(40);
}
await page.getByRole("button", { name: "とばす" }).click().catch(() => {});
await page.waitForTimeout(300);
await page.getByRole("button", { name: "正面の後ろ" }).click();
await page.screenshot({ path: "scripts/best-position/out/c2-entry.png", fullPage: true });
await page.getByRole("button", { name: "ここに立つ" }).click();
await page.evaluate(() => { window.__bpAuto = { aim: true, raise: 1 }; });
await page.getByRole("button", { name: "撮影をはじめる" }).click();
await page.waitForFunction(() => window.__bp?.shoot?.state().t > 4, null, { timeout: 30000 });
out.backRowHighShake = await page.evaluate(() => ({ shake: window.__bp.shoot.frame().shake, angry: window.__bp.shoot.frame().angry }));
out.backRowNote = await page.getByText("腕が高くてブレている").count();
await page.screenshot({ path: "scripts/best-position/out/c2-shoot-high.png" });
// やり直しを16回重ねても絵が出るか(絵の土台が溜まらないか)
await page.evaluate(() => { window.__bpAuto = { aim: true, speed: 60 }; });
for (let i = 0; i < 16; i++) {
  await page.waitForFunction((k) => window.__bp.page.phase === "result" && window.__bp.page.attempts.length === k + 1, i, { timeout: 60000 });
  await page.getByRole("button", { name: "同じ並びでやり直す" }).first().click();
  await page.getByRole("button", { name: "ここに立つ" }).click();
  await page.getByRole("button", { name: "撮影をはじめる" }).click();
}
await page.waitForFunction(() => window.__bp?.shoot?.frame(), null, { timeout: 30000 });
out.after16 = await page.evaluate(() => window.__bp.shoot.probe());
out.contextWarnings = warns;
out.errors = errors;
console.log(JSON.stringify(out, null, 1));
await browser.close();
