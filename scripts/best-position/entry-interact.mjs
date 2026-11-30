// 手元の確認用。入場の画面の触り方を変えて確かめる(すぐ離す・連打・長押し・なぞる・2本の指・空を押す・歩いている途中で押し直す・傾き)。
// 実行: node scripts/best-position/entry-interact.mjs
import { chromium } from "@playwright/test";
const results = [];
const check = (name, ok, detail = "") => { results.push({ ok }); console.log(`${ok ? "OK " : "NG "} ${name} ${detail}`); };
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
async function open(mode) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript((m) => { if (m) DeviceOrientationEvent.requestPermission = async () => m; }, mode);
  await page.goto("http://localhost:5199/best-position", { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__bp?.page);
  await page.evaluate(() => window.__bp.page.setCond({ seed: 42, no: 150, venue: "mall", women: false, oshi: 2, hCm: 150 }));
  await page.getByRole("button", { name: "入場する" }).click();
  await page.waitForFunction(() => window.__bp?.entry);
  return { ctx, page, errors };
}
const st = (page) => page.evaluate(() => window.__bp.entry.state());
const ps = (page) => page.evaluate(() => window.__bp.entry.pose());
const tilt = (page, a, b, g) => page.evaluate(([a, b, g]) => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: a, beta: b, gamma: g })), [a, b, g]);

// 1. 指で操作(傾きを断った)
{
  const { ctx, page, errors } = await open("denied");
  const box = await page.locator("canvas").boundingBox();
  const at = (fx, fy) => [box.x + box.width * fx, box.y + box.height * fy];
  // 並んでいる間に床を押しても歩かない
  await page.touchscreen.tap(...at(0.5, 0.75));
  await page.waitForTimeout(200);
  check("並んでいる間は、押しても列から出ない", (await st(page)).phase === "queue");
  // 並んでいる間も見回せる
  const q0 = await ps(page);
  await page.mouse.move(...at(0.5, 0.5)); await page.mouse.down(); await page.mouse.move(...at(0.2, 0.5), { steps: 5 }); await page.mouse.up();
  check("並んでいる間も、指でなぞると見回せる", Math.abs((await ps(page)).yaw - q0.yaw) > 0.15);
  await page.getByRole("button", { name: "自分の番まで早送り" }).click();
  await page.waitForTimeout(200);
  check("早送りで、すぐ自分の番になる", (await st(page)).phase === "walk");
  // 空を押す
  await page.touchscreen.tap(...at(0.5, 0.3));
  await page.waitForTimeout(150);
  const s0 = await st(page);
  check("床でない所(空)を押しても歩かない", s0.me.target === -1, `案内「${(await page.getByRole("status").allInnerTexts()).join("/")}」`);
  // 長押しは「押した」にしない
  await page.mouse.move(...at(0.5, 0.75)); await page.mouse.down(); await page.waitForTimeout(800); await page.mouse.up();
  await page.waitForTimeout(150);
  check("長押しは歩く合図にしない", (await st(page)).me.target === -1);
  // なぞりも歩く合図にしない
  const y0 = (await ps(page)).yaw;
  await page.mouse.move(...at(0.6, 0.7)); await page.mouse.down(); await page.mouse.move(...at(0.3, 0.72), { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(150);
  const s1 = await st(page);
  check("なぞると見回すだけで、歩かない", s1.me.target === -1 && Math.abs((await ps(page)).yaw - y0) > 0.2);
  await page.mouse.move(...at(0.3, 0.72)); await page.mouse.down(); await page.mouse.move(...at(0.6, 0.7), { steps: 6 }); await page.mouse.up();
  // すぐ離す1回で歩き出す
  await page.touchscreen.tap(...at(0.45, 0.72));
  await page.waitForTimeout(100);
  const s2 = await st(page);
  check("1回すぐ離すと、そこへ歩き出す", s2.me.target >= 0, `行き先 ${s2.me.target}`);
  // 歩いている途中で押し直すと、行き先が変わる
  await page.waitForTimeout(300);
  await page.touchscreen.tap(...at(0.7, 0.7));
  await page.waitForTimeout(100);
  const s3 = await st(page);
  check("歩いている途中で押し直すと、行き先が変わる", s3.me.target >= 0 && s3.me.target !== s2.me.target, `${s2.me.target}→${s3.me.target}`);
  // 連打(別々の場所を8回)しても、最後に押した所へ着いて止まる
  for (let i = 0; i < 8; i++) await page.touchscreen.tap(...at(0.3 + i * 0.05, 0.68 + (i % 2) * 0.05));
  await page.getByRole("button", { name: "ここに立つ" }).waitFor({ timeout: 20000 });
  const s4 = await st(page);
  check("連打しても、最後の行き先に着いて止まる(優先エリアの中)", s4.me.target === -1 && s4.me.zone === "floor", `立った所 ${s4.me.x.toFixed(2)},${s4.me.z.toFixed(2)}`);
  // 2本の指を同時に置いても暴れない(1本目だけが効く)
  const before = await ps(page);
  await page.evaluate(([x, y]) => {
    const cv = document.querySelector("canvas");
    const ev = (type, id, cx, cy) => cv.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", clientX: cx, clientY: cy, bubbles: true, isPrimary: id === 21 }));
    ev("pointerdown", 21, x, y); ev("pointerdown", 22, x + 50, y + 50);
    for (let i = 1; i <= 5; i++) { ev("pointermove", 21, x - i * 20, y); ev("pointermove", 22, x + 50 + i * 30, y + 50); }
    ev("pointerup", 22, x, y); ev("pointerup", 21, x - 100, y);
  }, at(0.5, 0.5));
  await page.waitForTimeout(150);
  const after = await ps(page);
  check("2本の指: 1本目のなぞりだけが見回しに効く", after.yaw > before.yaw + 0.1, `左右 ${(after.yaw - before.yaw).toFixed(2)}rad`);
  // もう少し歩く → また押せる
  await page.getByRole("button", { name: "もう少し歩く" }).click();
  check("「もう少し歩く」で、決めるボタンが消える", (await page.getByRole("button", { name: "ここに立つ" }).count()) === 0);
  // 上の階へ → ここに立つ で撮影が始まる
  await page.getByRole("button", { name: "上の階へ" }).click();
  await page.waitForTimeout(150);
  const s5 = await st(page);
  check("「上の階へ」で上の階に立つ", s5.me.zone === "upper" && s5.me.floorY > 4);
  check("上の階では「優先エリアに戻る」が出る", (await page.getByRole("button", { name: "優先エリアに戻る" }).count()) === 1);
  await page.getByRole("button", { name: "ここに立つ" }).click();
  await page.waitForFunction(() => window.__bp.page.phase === "shoot", null, { timeout: 5000 }).catch(() => {});
  check("「ここに立つ」で、そのまま撮影の画面になる", (await page.evaluate(() => window.__bp.page.phase)) === "shoot");
  check("指で操作: 画面のエラーなし", errors.length === 0, errors.join(" / "));
  await ctx.close();
}
// 2. 傾き(許可した)
{
  const { ctx, page, errors } = await open("granted");
  await page.getByRole("button", { name: "自分の番まで早送り" }).click();
  await tilt(page, 0, 90, 0);
  await page.waitForTimeout(150);
  const a = await ps(page);
  await tilt(page, 340, 80, 0);
  await page.waitForTimeout(150);
  const b = await ps(page);
  check("傾き: 右へ回すと視界が右へ動く", b.yaw - a.yaw > 0.25, `${(b.yaw - a.yaw).toFixed(2)}rad`);
  check("傾き: 下へ傾けると床のほうを向く", b.pitch < a.pitch - 0.1, `${(b.pitch - a.pitch).toFixed(2)}rad`);
  check("傾き: 画面のエラーなし", errors.length === 0, errors.join(" / "));
  await ctx.close();
}
await browser.close();
const ng = results.filter((r) => !r.ok).length;
console.log(`\n${results.length}項目中 ${results.length - ng}項目 OK`);
process.exit(ng ? 1 : 0);
