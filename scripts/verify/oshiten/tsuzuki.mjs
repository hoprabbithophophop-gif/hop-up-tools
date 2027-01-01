// 推し転：1日3部の続きの記録を確かめる。壊れた記録・途中でやめる・「1部から はじめる」・2つのタブ・端末に残せない時。手元だけで動き、外へは行かない。音は鳴らさない。
//   node scripts/verify/oshiten/tsuzuki.mjs
import { chromium } from "playwright"; import fs from "node:fs"; import path from "node:path";
const root = process.cwd(), T = { ".js": "text/javascript", ".html": "text/html", ".mp3": "audio/mpeg" }, b = await chromium.launch({ args: ["--mute-audio"] }); let bad = 0;
const ok = (n, v, m = "") => { if (!v) bad++; console.log((v ? "○ " : "✗ ") + n + (v ? "" : "　" + m)); };
const ctx = async (day, block) => {
  const cx = await b.newContext({ viewport: { width: 375, height: 548 } });
  await cx.route("**/*", (r) => { const u = new URL(r.request().url()); if (u.host !== "t.test") return r.abort(); if (u.pathname.startsWith("/api/")) return r.fulfill({ status: 200, contentType: "application/json", body: '{"score":50}' }); const f = path.join(root, "public", u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: "" }); r.fulfill({ body: fs.readFileSync(f), contentType: T[path.extname(f)] || "application/octet-stream" }); });
  for (const s of ["tokei.js", "asobu.js"]) await cx.addInitScript({ path: path.join(root, "scripts/verify/oshiten", s) });
  await cx.addInitScript(([d, bl]) => { if (bl) { Object.defineProperty(window, "localStorage", { get() { throw new Error("残せない"); } }); return; } if (localStorage.getItem("x")) return; for (const [k, v] of [["x", "1"], ["oshiten_tut", "1"], ["oshiten_seen", "1"], ["oshiten_lang", "ja"], ["oshiten_n", "50"]]) localStorage.setItem(k, v); if (d) localStorage.setItem("oshiten_day", d); }, [day, block]);
  return cx;
};
const open = async (cx) => { const p = await cx.newPage(); p.err = []; p.on("pageerror", (e) => p.err.push(e.message)); await p.goto("http://t.test/oshiten/"); await p.waitForFunction(() => window.__asobu && document.querySelector("#start")); await p.evaluate(() => new Promise((r) => setTimeout(r, 400))); return p; };
const face = (p) => p.evaluate(() => ({ s: document.querySelector("#start").textContent, r: !document.querySelector("#redo").hidden, d: (() => { try { const s = localStorage.getItem("oshiten_day"); return s ? JSON.parse(s).next : 0; } catch (e) { return -1; } })() }));
const play = async (p, q = "#start") => { await p.evaluate((q) => { if (!window.__y) { window.__y = 1; window.__asobu(5, "上手"); } document.querySelector(q).click(); }, q); };
const end = (p) => p.waitForFunction(() => !document.querySelector("#result").hidden, null, { timeout: 60000, polling: 150 });
const go = async (p, t) => { await p.evaluate((t) => [...document.querySelectorAll("#result button")].find((x) => x.textContent === t).click(), t); await p.waitForFunction(() => document.querySelector("#result").hidden, null, { timeout: 20000 }); };
// 1部を終えた記録を作る
let cx = await ctx(""), p = await open(cx), f = await face(p); ok("初めての時は「1部から はじめる」が出ない", !f.r, JSON.stringify(f));
await play(p); await end(p); const day = await p.evaluate(() => localStorage.getItem("oshiten_day")); ok("1部を終えると続きが残る", day && JSON.parse(day).next === 2);
await p.close(); p = await open(cx); f = await face(p); ok("開き直すと「2部から つづける」", f.s === "2部から つづける" && f.r, JSON.stringify(f));
// 2つのタブ。片方で2部を終えた後、もう片方でも2部を終える
const p2 = await open(cx); await play(p); await end(p); ok("タブ1で2部を終えると次は3部", (await face(p)).d === 3); await play(p2); await end(p2); ok("タブ2でも2部を終えられて、次は3部のまま", (await face(p2)).d === 3 && !p2.err.length, p2.err[0]);
await go(p, "3部へ"); await end(p); ok("3部まで終えると続きが消える", (await face(p)).d === 0 && !p.err.length, p.err[0]); await go(p2, "3部へ"); await end(p2); ok("タブ2も3部の終わりまで着く", !p2.err.length, p2.err[0]); await cx.close();
// 途中でやめる・1部から はじめる
cx = await ctx(day); p = await open(cx); const quit = async () => { await p.waitForFunction(() => window.__G && window.__G.i > 3, null, { timeout: 30000 }); await p.evaluate(() => { const q = document.querySelector("#quit"); q.click(); q.click(); }); await end(p); ok("途中でやめられた", await p.evaluate(() => document.querySelector("#result h2").textContent === "ここまでのお見送り")); };
await play(p); await quit(); ok("2部を途中でやめても、続きは2部のまま", (await face(p)).d === 2); await p.close(); p = await open(cx);
await play(p, "#redo"); await p.waitForFunction(() => window.__G); ok("「1部から はじめる」で1部が始まる", (await p.evaluate(() => window.__G.part)) === 1); await quit(); ok("新しい1部をやめても、前の続きは残る", (await face(p)).d === 2); await p.close(); p = await open(cx); f = await face(p); ok("開き直すと、前の2部から続けられる", f.s === "2部から つづける"); await cx.close();
// 壊れた記録
const o = JSON.parse(day), W = { 字: "abc", 空の箱: "{}", 数だけ: "5", ナル: "null", 途中で切れた物: day.slice(0, 300), 部の番号が変: JSON.stringify({ ...o, next: 9 }), 顔ぶれが空: JSON.stringify({ ...o, ppl: [] }), 答えが無い: JSON.stringify({ ...o, ans: null }), 版が違う: JSON.stringify({ ...o, v: 999, ver: 999, VER: 999 }) };
await Promise.all(Object.entries(W).map(async ([k, v]) => { const c = await ctx(v), q = await open(c); await play(q); let e = ""; try { await end(q); } catch (x) { e = "終わりまで着かない"; } ok("壊れた記録でも1回遊べる・" + k, !e && !q.err.length, e || q.err[0]); await c.close(); }));
// 端末に残せない時は、開いている間だけ続く
cx = await ctx("", 1); p = await open(cx); await play(p); let st = p; for (let i = 0; i < 20; i++) { if (await p.evaluate(() => window.__G && !document.querySelector("#title").hidden === false)) break; await new Promise((r) => setTimeout(r, 300)); } await end(st); await go(p, "2部へ"); await end(p); ok("端末に残せなくても、そのまま2部へ進める", (await p.evaluate(() => window.__G.part)) === 2 && !p.err.length, p.err[0]); await cx.close();
await b.close(); console.log(bad ? `合わない ${bad}件` : "全部合"); process.exit(bad ? 1 : 0);
