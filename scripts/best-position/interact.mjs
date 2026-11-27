// 手元の確認用。操作まわり(傾き・許可を断った時・指でなぞる・つまみ・半歩・連打・複数の指)を自動で確かめる。
// 実行: node scripts/best-position/interact.mjs
import { chromium } from "@playwright/test";

const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "OK " : "NG "} ${name} ${detail}`); };

async function open(browser, mode) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript((m) => {
    // iPhone と同じ「許可を求める口」を作り、答えを決めておく
    if (m === "denied" || m === "granted") {
      DeviceOrientationEvent.requestPermission = async () => m;
    }
  }, mode);
  await page.goto("http://localhost:5199/best-position", { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__bp?.page);
  await page.evaluate(() => window.__bp.page.setCond({ seed: 5, no: 80, venue: "mall", women: false, oshi: 1, hCm: 150 }));
  await page.getByRole("button", { name: "入場する" }).click();
  await page.getByRole("button", { name: "とばす" }).click().catch(() => {});
  await page.waitForTimeout(200);
  await page.getByRole("button", { name: "正面の後ろ" }).click();
  await page.getByRole("button", { name: "ここに立つ" }).click();
  await page.getByRole("button", { name: "撮影をはじめる" }).click();
  await page.waitForFunction(() => window.__bp?.shoot?.frame(), null, { timeout: 15000 });
  return { ctx, page, errors };
}
const pose = (page) => page.evaluate(() => { const f = window.__bp.shoot.frame(); return { yaw: f.pose.yaw, pitch: f.pose.pitch, zoom: f.pose.zoom, y: f.pose.y, x: f.pose.x, t: window.__bp.shoot.state().t, touch: window.__bp.shoot.state().touch }; });
const tiltEvent = (page, alpha, beta, gamma) => page.evaluate(([a, b, g]) => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: a, beta: b, gamma: g })), [alpha, beta, gamma]);

// 描き方: ふだんはパソコンの画像処理の部品(GPU)を使う。BP_SOFT=1 で、GPU を使わない描き方(遅い)にする
const browser = await chromium.launch({ args: process.env.BP_SOFT ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });

// 1. 傾きを許可した時: 傾けると視界が動く
{
  const { ctx, page, errors } = await open(browser, "granted");
  await tiltEvent(page, 0, 90, 0);
  await page.waitForTimeout(150);
  const a = await pose(page);
  await tiltEvent(page, 340, 100, 0); // 右へ20度まわし、上へ10度傾ける
  await page.waitForTimeout(150);
  const b = await pose(page);
  check("傾き(許可あり): 右へ回すと視界が右へ動く", b.yaw - a.yaw > 0.25 && b.yaw - a.yaw < 0.45, `左右 ${(b.yaw - a.yaw).toFixed(2)}rad`);
  check("傾き(許可あり): 上へ傾けると視界が上へ動く", b.pitch - a.pitch > 0.1, `上下 ${(b.pitch - a.pitch).toFixed(2)}rad`);
  check("傾き(許可あり): 指でなぞる案内に切り替わっていない", a.touch === false);
  check("傾き(許可あり): 画面のエラーなし", errors.length === 0, errors.join(" / "));
  await ctx.close();
}

// 2. 傾きの許可を断った時: 指でなぞって同じ操作ができる
{
  const { ctx, page, errors } = await open(browser, "denied");
  const canvas = page.locator("canvas");
  const box = await canvas.boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const a = await pose(page);
  await tiltEvent(page, 300, 120, 0); // 断った後は傾きを読まない
  await page.waitForTimeout(120);
  const a2 = await pose(page);
  check("許可を断った時: 傾きの値は使わない", Math.abs(a2.yaw - a.yaw) < 0.02 && Math.abs(a2.pitch - a.pitch) < 0.02);
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 120, cy + 60, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(120);
  const b = await pose(page);
  check("許可を断った時: 指でなぞると左右に動く", Math.abs(b.yaw - a2.yaw) > 0.15, `左右 ${(b.yaw - a2.yaw).toFixed(2)}rad`);
  check("許可を断った時: 指でなぞると上下に動く", Math.abs(b.pitch - a2.pitch) > 0.05, `上下 ${(b.pitch - a2.pitch).toFixed(2)}rad`);

  // つまみ(腕の高さ・寄る)。押してすぐ離す／なぞる／キーボード
  const arm = page.getByRole("slider", { name: "腕" }), zoom = page.getByRole("slider", { name: "寄る" });
  const ab = await arm.boundingBox(), zb = await zoom.boundingBox();
  await page.mouse.click(ab.x + ab.width / 2, ab.y + 4); // いちばん上を1回押してすぐ離す
  await page.waitForTimeout(120);
  const c = await pose(page);
  check("腕のつまみ: 上を押すとカメラが上がる", c.y > b.y + 0.05, `${b.y.toFixed(2)}→${c.y.toFixed(2)}m`);
  await page.mouse.click(ab.x + ab.width / 2, ab.y + ab.height - 3);
  await page.waitForTimeout(120);
  const d = await pose(page);
  check("腕のつまみ: いちばん下で膝を曲げる(カメラが下がる)", d.y < b.y - 0.3, `${d.y.toFixed(2)}m`);
  check("膝を曲げた時の言葉が出る", await page.getByText("膝を曲げている").count() > 0);
  await page.mouse.move(zb.x + zb.width / 2, zb.y + zb.height - 4); await page.mouse.down(); await page.mouse.move(zb.x + zb.width / 2, zb.y + 2, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(120);
  const e = await pose(page);
  check("寄るつまみ: 上までなぞると5倍になる", Math.abs(e.zoom - 5) < 0.2, `${e.zoom.toFixed(1)}倍`);
  await zoom.focus(); for (let i = 0; i < 30; i++) await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(120);
  check("寄るつまみ: キーボードの下で等倍に戻る", Math.abs((await pose(page)).zoom - 1) < 0.05);
  await arm.focus(); for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowUp");

  // 半歩。連打しても半歩ぶんより先へは行かない
  const right = page.getByRole("button", { name: "半歩 →" }), left = page.getByRole("button", { name: "← 半歩" });
  const x0 = (await pose(page)).x;
  for (let i = 0; i < 8; i++) await right.click({ force: true, delay: 0 }).catch(() => {});
  await page.waitForTimeout(120);
  const x1 = (await pose(page)).x;
  check("半歩 →: 連打しても半歩ぶん(0.25m)で止まる", Math.abs(x1 - x0 - 0.25) < 0.01, `${(x1 - x0).toFixed(2)}m`);
  for (let i = 0; i < 8; i++) await left.click({ force: true, delay: 0 }).catch(() => {});
  await page.waitForTimeout(120);
  const x2 = (await pose(page)).x;
  check("← 半歩: 連打すると反対側の半歩で止まる", Math.abs(x2 - x0 + 0.25) < 0.01, `${(x2 - x0).toFixed(2)}m`);

  // 複数の指: 1本目で見回しながら、2本目で腕のつまみを動かす。3本目が画面に触れても暴れない
  const before = await pose(page);
  await page.evaluate(([cx2, cy2, ax, ay, ah]) => {
    const cv = document.querySelector("canvas"), sl = document.querySelector('[role="slider"][aria-label="腕"]');
    const ev = (el, type, id, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", clientX: x, clientY: y, bubbles: true, isPrimary: id === 11 }));
    ev(cv, "pointerdown", 11, cx2, cy2);
    ev(sl, "pointerdown", 12, ax, ay + ah * 0.5);
    ev(cv, "pointerdown", 13, cx2 + 40, cy2 + 40);
    for (let i = 1; i <= 5; i++) { ev(cv, "pointermove", 11, cx2 + i * 20, cy2); ev(sl, "pointermove", 12, ax, ay + ah * 0.5 - i * 30); ev(cv, "pointermove", 13, cx2 + 40 - i * 30, cy2 + 40); }
    ev(cv, "pointerup", 13, cx2, cy2); ev(sl, "pointerup", 12, ax, ay); ev(cv, "pointerup", 11, cx2 + 100, cy2);
  }, [cx, cy, ab.x + ab.width / 2, ab.y, ab.height]);
  await page.waitForTimeout(150);
  const after = await pose(page);
  const hfov = 2 * Math.atan((0.692 * 9) / 16);
  check("複数の指: 1本目のなぞりだけが見回しに効く", Math.abs(Math.abs(after.yaw - before.yaw) - (100 / box.width) * hfov) < 0.05, `左右 ${(after.yaw - before.yaw).toFixed(2)}rad`);
  check("複数の指: 同時に腕のつまみも動く", Math.abs(after.y - before.y) > 0.02, `${before.y.toFixed(2)}→${after.y.toFixed(2)}m`);

  // 長押し(1.5秒押しっぱなし)しても曲は進み続ける
  const t0 = (await pose(page)).t;
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.waitForTimeout(1500); await page.mouse.up();
  const t1 = (await pose(page)).t;
  check("長押ししても曲が止まらない", t1 - t0 > 1.2, `${(t1 - t0).toFixed(1)}秒進んだ`);
  // 裏に回って戻っても続きから進む
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
  await page.waitForTimeout(600);
  const t2 = (await pose(page)).t;
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); });
  await page.waitForTimeout(600);
  const t3 = (await pose(page)).t;
  check("裏に回っている間は曲が止まり、戻ると続きから進む", t2 - t1 < 0.3 && t3 - t2 > 0.3 && t3 - t2 < 1.0, `裏 ${(t2 - t1).toFixed(2)}秒 / 戻った後 ${(t3 - t2).toFixed(2)}秒`);
  // 何もしないまま最後まで(実時間)
  await page.waitForFunction(() => window.__bp.page.phase === "result", null, { timeout: 150000 });
  const res = await page.evaluate(() => ({ attempts: window.__bp.page.attempts, ticks: window.__bp.page.rec.ticks }));
  check("許可を断ったまま、等速で1曲の最後まで進んで点数が出る", res.ticks === 2700 && res.attempts.length === 1, `点数 ${res.attempts[0]?.score}`);
  // やり直し: 立ち位置だけ変えて2回目。並びは同じで、2回の点数が並ぶ
  const order1 = await page.evaluate(() => JSON.stringify(window.__bp.page.order.slice(0, 79)));
  await page.getByRole("button", { name: "同じ並びでやり直す" }).first().click();
  await page.getByRole("button", { name: "いちばん前の空き" }).click();
  const order2 = await page.evaluate(() => JSON.stringify(window.__bp.page.order.slice(0, 79)));
  await page.getByRole("button", { name: "ここに立つ" }).click();
  await page.evaluate(() => { window.__bpAuto = { aim: true, speed: 40 }; });
  await page.getByRole("button", { name: "撮影をはじめる" }).click();
  await page.waitForFunction(() => window.__bp.page.phase === "result" && window.__bp.page.attempts.length === 2, null, { timeout: 60000 });
  const rows = await page.locator("tbody tr").allInnerTexts();
  check("やり直し: 観客の並び(自分より前の番号)は同じ", order1 === order2);
  check("やり直し: 2回の点数が並んで出る", rows.length === 2, rows.join(" | ").replace(/\s+/g, " "));
  await page.screenshot({ path: "scripts/best-position/out/retry-result.png", fullPage: true });
  check("許可を断った時: 画面のエラーなし", errors.length === 0, errors.join(" / "));
  await ctx.close();
}

// 3. 傾きの口はあるが値が来ない端末(パソコンなど): 指でなぞる案内に切り替わる
{
  const { ctx, page } = await open(browser, "none");
  await page.waitForTimeout(1500);
  check("傾きの値が来ない端末: 指でなぞる操作に切り替わる", (await pose(page)).touch === true);
  await ctx.close();
}
await browser.close();
const ng = results.filter((r) => !r.ok);
console.log(`\n${results.length}項目中 ${results.length - ng.length}項目 OK`);
process.exit(ng.length ? 1 : 0);
