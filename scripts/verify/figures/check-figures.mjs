// 説明のページ6枚の図を確かめる（読むだけ。保存や送信はしない。動画・広告の通信は止める）。
// 使い方: npm run verify:figures -- <住所> [画面写しの置き場]
//  1. 図の番号と本文の番号が、過不足なく1つずつ対応している。番号は本文に出る順で、図との間に別の図が挟まらず、行の終わりに取り残されない
//  2. 読み上げ用の説明文に、その図の番号が全部出てくる。名前の無い図が無い
//  3. 幅 320・375・横向きのスマートフォン・1280 と、文字2倍で、字が枠からはみ出さない・重ならない・小さすぎない。ページが横に動かない
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const [BASE, OUT] = process.argv.slice(2).map((s) => s?.replace(/\/$/, ""));
if (!BASE) { console.error("住所を渡してください"); process.exit(2); }
if (OUT) mkdirSync(OUT, { recursive: true });
const PAGES = ["youtube", "the-ballad", "hi-tension", "arigato-beat", "hai-to-diamond", "crossword"];
const SIZES = [[320, 700], [375, 812], [812, 375], [1280, 900]];
const MIN_PX = 11;
const b = await chromium.launch();
let bad = 0;
for (const t of PAGES) for (const [w, h] of SIZES) for (const zoom of [1, 2]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.route(/googlesyndication|doubleclick|cloudflareinsights|youtube\.com|googlevideo|supabase/, (r) => r.abort());
  await p.goto(`${BASE}/${t}/about`);
  await p.waitForSelector(".fg");
  if (zoom === 2) await p.addStyleTag({ content: "html{font-size:200%}" });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(400);
  const r = await p.evaluate((MIN) => {
    const ng = [];
    const vis = (e) => e.getClientRects().length > 0;
    const pics = [...document.querySelectorAll(".fg-pic")].filter(vis);
    const pic = pics.flatMap((x) => [...x.querySelectorAll("[data-pic-n]")].map((e) => +e.dataset.picN));
    const text = [...document.querySelectorAll("[data-text-n]")].map((e) => +e.dataset.textN);
    const s = (a) => [...a].sort((x, y) => x - y).join();
    if (s(pic) !== s(text)) ng.push(`番号が合わない 図[${s(pic)}] 本文[${s(text)}]`);
    // 左右の並びに意味がある欄（fg-keep）が、折り返して上下になっていないか
    for (const e of document.querySelectorAll(".fg-keep")) {
      if (!e.offsetParent) continue;
      const b = [...e.children].map((x) => x.getBoundingClientRect());
      if (b.some((x, i) => i && x.left < b[i - 1].right - 1)) ng.push("左右に並ぶ欄が折り返している");
    }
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
    for (const x of pics) {
      const alt = x.getAttribute("aria-label") || "";
      const nums = [...x.querySelectorAll("[data-pic-n]")].map((e) => e.dataset.picN);
      for (const n of nums) if (!new RegExp(`図の${n}(?!\\d)`).test(alt)) ng.push(`説明文に図の${n}が無い`);
      for (const n of alt.match(/図の\d+/g) ?? []) if (!nums.includes(n.slice(2))) ng.push(`図に無い番号が説明文にある ${n}`);
      const rects = [];
      const walk = document.createTreeWalker(x, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const node = walk.currentNode;
        if (!node.nodeValue.trim()) continue;
        small = Math.min(small, parseFloat(getComputedStyle(node.parentElement).fontSize));
        const range = document.createRange(); range.selectNodeContents(node);
        for (const q of range.getClientRects()) {
          for (let a = node.parentElement; a; a = a.parentElement) {
            if (a === x || /fg-(btn|box|field|video)\b/.test(a.className) || a.parentElement?.classList.contains("fg-cells")) {
              const z = a.getBoundingClientRect();
              if (q.left < z.left - 0.5 || q.right > z.right + 0.5 || q.top < z.top - 2 || q.bottom > z.bottom + 2) ng.push(`はみ出し「${node.nodeValue.trim()}」`);
            }
            if (a === x) break;
          }
          rects.push([q, node.nodeValue.trim()]);
        }
      }
      for (const e of x.querySelectorAll(".fg-btn, .fg-box, .fg-field, .fg-video, .fg-cells, .fg-round, svg")) {
        const a = e.getBoundingClientRect(), z = e.parentElement.closest(".fg-btn, .fg-box, .fg-pic").getBoundingClientRect();
        if (a.left < z.left - 0.5 || a.right > z.right + 0.5 || a.top < z.top - 1 || a.bottom > z.bottom + 1) ng.push(`枠のはみ出し「${e.textContent || "印"}」`);
        if (a.width < 8) ng.push(`つぶれた枠「${e.textContent || "印"}」`);
      }
      for (const i of x.querySelectorAll("svg")) rects.push([i.getBoundingClientRect(), "印"]);
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
        const [a, m] = rects[i], [c, n] = rects[j];
        if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1.5 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 4) ng.push(`重なり「${m}」と「${n}」`);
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
  if (OUT) for (const [i, f] of (await p.locator(".fg").all()).entries()) await f.screenshot({ path: join(OUT, `${t}-${w}-${zoom}x-${String(i + 1).padStart(2, "0")}.png`) });
  await p.close();
}
await b.close();
console.log(bad ? `不合格 ${bad}件` : "すべて合格");
process.exit(bad ? 1 : 0);
