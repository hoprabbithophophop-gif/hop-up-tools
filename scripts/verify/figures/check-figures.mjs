// 説明のページ6枚の図を確かめる（読むだけ。保存や送信はしない。動画・広告の通信は止める）。
// 使い方: npm run verify:figures -- <住所> [画面写しの置き場]
//  1. 図の番号と本文の番号が、過不足なく1つずつ対応している。番号は本文に出る順で、図との間に別の図が挟まらず、行の終わりに取り残されない
//  2. 読み上げ用の説明文に、その図の番号が全部出てくる。名前の無い図が無い
//  3. 幅 320・375・横向きのスマートフォン2種・小さい窓2種・1280 と、文字2倍で、札が写しからはみ出さない・札どうしが重ならない・ほかの番号の囲みを隠さない・字が小さすぎない。ページが横に動かない
//  4. 写しが1つの図に1枚だけ、つぶれずに出ている（縦横の割合が元の絵と同じ）
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const [BASE, OUT] = process.argv.slice(2).map((s) => s?.replace(/\/$/, ""));
if (!BASE) { console.error("住所を渡してください"); process.exit(2); }
if (OUT) mkdirSync(OUT, { recursive: true });
const PAGES = process.env.ONLY ? process.env.ONLY.split(",") : ["youtube", "the-ballad", "hi-tension", "arigato-beat", "hai-to-diamond", "crossword", "fc-ticket", "oshiten"];
const SIZES = [[320, 700], [375, 812], [568, 320], [812, 375], [700, 560], [800, 600], [1280, 900]];
const MIN_PX = 10;
const b = await chromium.launch();
let bad = 0;
for (const t of PAGES) for (const [w, h] of SIZES) for (const zoom of [1, 2]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.route(/googlesyndication|doubleclick|cloudflareinsights|youtube\.com|googlevideo|supabase/, (r) => r.abort());
  await p.goto(`${BASE}/${t}/about`);
  await p.waitForSelector(".shot");
  if (zoom === 2) await p.addStyleTag({ content: "html{font-size:200%}" });
  await p.evaluate(() => document.fonts.ready);
  // 写しは近づいた時に読み込むので、下まで1度送ってから見る
  for (const f of await p.locator(".sh-pic:visible").all()) { await f.scrollIntoViewIfNeeded(); await f.locator("img").evaluate((i) => i.complete && i.naturalWidth ? 1 : new Promise((ok) => { i.onload = i.onerror = () => ok(1); setTimeout(ok, 8000); })); }
  await p.waitForTimeout(300);
  const r = await p.evaluate((MIN) => {
    const ng = [];
    // 設定の写しは、画面の向きごとに枚数が違い、向きに合わない組は丸ごと隠してある。見えている図だけを数える
    const figs = [...document.querySelectorAll(".shot")].filter((e) => e.getClientRects().length > 0);
    const pics = [...document.querySelectorAll(".sh-pic")].filter((e) => e.getClientRects().length > 0);
    if (pics.length !== figs.length) ng.push(`図${figs.length}に写し${pics.length}枚`);
    const pic = pics.flatMap((x) => [...x.querySelectorAll("[data-pic-n]")].map((e) => +e.dataset.picN));
    const text = [...document.querySelectorAll("[data-text-n]")].map((e) => +e.dataset.textN);
    const s = (a) => [...a].sort((x, y) => x - y).join();
    if (s(pic) !== s(text)) ng.push(`番号が合わない 図[${s(pic)}] 本文[${s(text)}]`);
    if (text.join() !== text.map((_, i) => i + 1).join()) ng.push(`番号が本文に出る順になっていない [${text.join()}]`);
    // 本文の番号と図の間に、別の図が挟まっていないか。番号だけが行の終わりに取り残されていないか
    for (const e of document.querySelectorAll("[data-text-n]")) {
      const n = e.dataset.textN, mine = pics.findIndex((x) => x.querySelector(`[data-pic-n="${n}"]`));
      const before = pics.filter((x) => x.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING).length;   // この番号より前にある図の数
      if (mine >= 0 && mine !== before && mine !== before - 1) ng.push(`番号${n}と図の間に別の図がある`);
      const w = document.createTreeWalker(e.closest("p, li"), NodeFilter.SHOW_TEXT);
      w.currentNode = e.lastElementChild.lastChild;
      let t = w.nextNode(); while (t && !t.nodeValue.replace(/[\u2060\s]/g, "")) t = w.nextNode();
      if (t) {
        const at = t.nodeValue.search(/[^\u2060\s]/), g = document.createRange(); g.setStart(t, at); g.setEnd(t, at + 1);
        if (g.getBoundingClientRect().top > e.getBoundingClientRect().bottom) ng.push(`番号${n}が行の終わりに取り残されている`);
      }
    }
    let small = 99;
    const hit = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    for (const [i, x] of pics.entries()) {
      const alt = x.getAttribute("aria-label") || "", at = `図${i + 1}`, z = x.getBoundingClientRect();
      const nums = [...x.querySelectorAll("[data-pic-n]")].map((e) => e.dataset.picN);
      for (const n of nums) if (!new RegExp(`図の${n}(?!\\d)`).test(alt)) ng.push(`${at}: 説明文に図の${n}が無い`);
      for (const n of alt.match(/図の\d+/g) ?? []) if (!nums.includes(n.slice(2))) ng.push(`${at}: 図に無い番号が説明文にある ${n}`);
      const img = x.querySelector("img"), m = img.getBoundingClientRect();
      if (!img.naturalWidth) ng.push(`${at}: 写しが読み込めない`);
      else if (Math.abs(m.width / m.height / (img.naturalWidth / img.naturalHeight) - 1) > 0.005) ng.push(`${at}: 写しの縦横の割合が変わっている`);
      if (z.left < -0.5 || z.right > document.documentElement.clientWidth + 0.5) ng.push(`${at}: 写しが画面の横にはみ出している`);
      const tags = [...x.querySelectorAll(".sh-tag")], boxes = [...x.querySelectorAll(".sh-box")];
      for (const [j, g] of tags.entries()) {
        const a = g.getBoundingClientRect(), n = g.dataset.picN;
        small = Math.min(small, parseFloat(getComputedStyle(g).fontSize));
        if (a.left < z.left - 1 || a.right > z.right + 1 || a.top < z.top - 1 || a.bottom > z.bottom + 1) ng.push(`${at}: 札${n}が写しからはみ出している`);
        for (const h of tags.slice(j + 1)) if (hit(a, h.getBoundingClientRect()) > 4) ng.push(`${at}: 札${n}と札${h.dataset.picN}が重なっている`);
        for (const [k, b] of boxes.entries()) { const c = b.getBoundingClientRect(); if (k !== j && hit(a, c) > c.width * c.height * 0.25) ng.push(`${at}: 札${n}がほかの番号の囲みを隠している`); }
      }
    }
    if (small < MIN) ng.push(`字が小さい ${small}px`);
    const d = document.documentElement;
    if (d.scrollWidth > d.clientWidth) ng.push(`ページが横に動く ${d.scrollWidth}`);
    return { figs: pics.length, nums: text.length, small: Math.round(small * 10) / 10, ng: [...new Set(ng)] };
  }, MIN_PX);
  r.ng.push(...errors);
  if (r.ng.length) bad++;
  console.log(`${r.ng.length ? "NG" : "OK"} ${t} 幅${w} 文字${zoom}倍: 図${r.figs}枚・番号${r.nums}・一番小さい字 ${r.small}px ${r.ng.slice(0, 8).join(" / ")}`);
  if (OUT) for (const [i, f] of (await p.locator(".shot:visible").all()).entries()) await f.screenshot({ path: join(OUT, `${t}-${w}-${zoom}x-${String(i + 1).padStart(2, "0")}.png`) });
  await p.close();
}
await b.close();
console.log(bad ? `不合格 ${bad}件` : "すべて合格");
process.exit(bad ? 1 : 0);
