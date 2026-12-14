// 見た目が今までと同じかを、確認用の住所と本番を並べて確かめる（読むだけ。保存や送信はしない）。
// 使い方: node scripts/verify/prerender/check-look.mjs <確認用の住所> <本番の住所> <画面写しの置き場>
//  1. プログラムが動く時、最初から入れた本文の箱（#prerendered）は描かれない（見えない・場所も取らない）
//  2. 読み込みが済むと、箱は無くなり、React の画面に置き換わる
//  3. 自分のサイトのプログラムの読み込みを遅くすると、両方とも LOADING が出る
//  4. 読み込み後の画面写しを本番と比べ、違う点の割合を出す
//  5. プログラムを止めると、見出しと説明が見える（画面写しも残す）
import { createRequire } from "node:module";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { guardDb } from "../_dbStock.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const [PREVIEW, PROD, OUT] = process.argv.slice(2).map((s) => s && s.replace(/\/$/, ""));
if (!PREVIEW || !PROD || !OUT) { console.error("住所2つと置き場を渡してください"); process.exit(2); }
mkdirSync(OUT, { recursive: true });

const PAGES = ["/", "/fc-ticket", "/youtube", "/youtube/pickup", "/the-ballad", "/hi-tension", "/hi-tension/practice", "/hi-tension/author", "/hai-to-diamond", "/arigato-beat", "/arigato-beat/beat", "/arigato-beat/call", "/crossword", "/crossword/list", "/crossword/create", "/crossword/mine", "/crossword/tutorial", "/news", "/news/2026-09-11-play-count", "/privacy", "/terms", "/this-page-does-not-exist-check"];
// プログラムを止めた時に、これだけしか読めないなら不合格（待ちの字は本文ではない）
const WAITING = /^(Loading\.{3}|読み込み中[.…]*|準備に少し時間がかかっています|焼き中? [\d.]+秒|\s)*$/;
const browser = await chromium.launch();
let bad = 0;
const say = (ok, msg) => { if (!ok) bad++; console.log(`${ok ? "OK" : "NG"}  ${msg}`); };
// 広告と計測は両方とも止める（出方が毎回違い、比べられないため）。倉庫の読み取りは手元の写しで返す
const blockNoise = async (ctx) => {
  await guardDb(ctx);
  await ctx.route(/googlesyndication|doubleclick|adtrafficquality|cloudflareinsights/, (r) => r.abort());
};

async function settled(base, path, w) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: "reduce" });
  await blockNoise(ctx);
  const page = await ctx.newPage();
  await page.goto(base + path, { waitUntil: "load" });
  await page.waitForTimeout(7000);
  const shot = await page.screenshot();
  const box = await page.evaluate(() => !!document.getElementById("prerendered"));
  await ctx.close();
  return { shot, box };
}

// 2枚の画面写しの違う点の割合（ブラウザの絵の道具で数える）
async function diffRatio(a, b) {
  const page = await browser.newPage();
  const r = await page.evaluate(async ([a, b]) => {
    const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = "data:image/png;base64," + s; });
    const [x, y] = await Promise.all([load(a), load(b)]);
    if (x.width !== y.width || x.height !== y.height) return 1;
    const px = (img) => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    const p = px(x), q = px(y);
    let d = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 30) d++;
    return d / (p.length / 4);
  }, [a.toString("base64"), b.toString("base64")]);
  await page.close();
  return r;
}

for (const path of PAGES) {
  // 1. 最初の描画の前後で箱が見えないこと（プログラムの読み込みを1.5秒遅らせ、その間の画面を見る）
  {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
    await blockNoise(ctx);
    await ctx.route(/\/assets\/.*\.js$/, async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); r.continue(); });
    const page = await ctx.newPage();
    // プログラムは読み込みを遅らせてあるので、HTML が届いた直後（React が動く前）の画面を見る
    await page.goto(PREVIEW + path, { waitUntil: "commit" });
    await page.waitForSelector("#root", { state: "attached" });
    await page.waitForTimeout(300);
    const early = await page.evaluate(() => {
      const el = document.getElementById("prerendered");
      if (!el) return { exists: false };
      const r = el.getBoundingClientRect();
      return { exists: true, display: getComputedStyle(el).display, w: r.width, h: r.height, text: el.innerText.length, visibleText: document.body.innerText.trim().length };
    });
    say(early.exists && (early.display === "none" && early.w === 0 && early.h === 0 && early.visibleText === 0),
      `${path} React が動く前: 箱 ${early.exists ? `あり（display:${early.display}・大きさ ${early.w}x${early.h}・画面に見える字 ${early.visibleText}字）` : "なし"}`);
    // 3. LOADING（遅い時だけ出る。波の出ないページもあるので、本番と同じかを比べる）
    let loading = false;
    try { await page.getByText("LOADING", { exact: true }).waitFor({ timeout: 4000 }); loading = true; } catch {}
    await ctx.close();
    const ctx2 = await browser.newContext({ viewport: { width: 375, height: 800 } });
    await blockNoise(ctx2);
    await ctx2.route(/\/assets\/.*\.js$/, async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); r.continue(); });
    const p2 = await ctx2.newPage();
    await p2.goto(PROD + path, { waitUntil: "domcontentloaded" });
    let loadingProd = false;
    try { await p2.getByText("LOADING", { exact: true }).waitFor({ timeout: 4000 }); loadingProd = true; } catch {}
    await ctx2.close();
    say(loading === loadingProd, `${path} 遅い時の LOADING: 確認用 ${loading ? "出た" : "出ない"} / 本番 ${loadingProd ? "出た" : "出ない"}`);
  }
  // 2・4. 読み込み後
  for (const w of [1280, 375]) {
    const a = await settled(PREVIEW, path, w);
    const b = await settled(PROD, path, w);
    const ratio = await diffRatio(a.shot, b.shot);
    const name = (path === "/" ? "top" : path.slice(1).replace(/\//g, "_")) + `_${w}`;
    writeFileSync(join(OUT, `${name}_preview.png`), a.shot);
    writeFileSync(join(OUT, `${name}_prod.png`), b.shot);
    say(!a.box, `${path} 幅${w} 読み込み後に箱が残っていない`);
    console.log(`    ${path} 幅${w} 本番との違い ${(ratio * 100).toFixed(2)}%`);
  }
  // 5. プログラムを止めた時
  {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 800 }, javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(PREVIEW + path, { waitUntil: "load" });
    const text = (await page.evaluate(() => document.body.innerText)).trim();
    const name = (path === "/" ? "top" : path.slice(1).replace(/\//g, "_"));
    await page.screenshot({ path: join(OUT, `${name}_nojs.png`), fullPage: true });
    say(text.length > 0 && !WAITING.test(text) && !/Loading\.{3}|読み込み中/.test(text), `${path} プログラムを止めた時に見える字（待ちの字なし） ${text.length}字: 「${text.slice(0, 40).replace(/\s+/g, " ")}…」`);
    await ctx.close();
  }
}
await browser.close();
console.log(bad ? `\n食い違い ${bad} 件` : "\nすべて期待どおり");
process.exitCode = bad ? 1 : 0;
