// 推し転：1日（1部→2部→3部）を何日分も自動で遊ばせ、並びと 実際に出たセリフを 1日1行で書き出す。手元だけで動き、外へは行かない。音は鳴らさない。
//   node scripts/verify/oshiten/hi300.mjs <何日分> <始めの番号> <書き出す先.jsonl>   → 調べるのは mujun.mjs
// 部ごとにページを開き直すので、続きの保存も毎回通る。人数と遊び方（上手・でたらめ・てきとう・だまる）は番号で変わる。隠し通せなかった部は やり直す
import { chromium } from "playwright"; import { readPlay } from "../../../functions/_shared/oshitenScore.ts"; import fs from "node:fs"; import path from "node:path";
const root = process.cwd(), [days = "10", from = "1", out = "hi.jsonl"] = process.argv.slice(2), T = { ".js": "text/javascript", ".html": "text/html", ".mp3": "audio/mpeg" }, cache = new Map();
const b = await chromium.launch({ args: ["--mute-audio"] }); let stop = 0, err = 0, parts = 0, redo = 0, sent = 0; fs.writeFileSync(out, "");
for (let d = +from; d < +from + +days; d++) {
  const n = [300, 300, 50, 300, 500, 300, 100, 300, 150, 300][d % 10], n3 = d % 7 === 0 ? 200 : n, cx = await b.newContext({ viewport: { width: 375, height: 548 } });
  await cx.route("**/*", (r) => { const u = new URL(r.request().url()); if (u.host !== "t.test") return r.abort(); if (u.pathname.endsWith("oshiten-score")) { sent++; let v = null; try { v = readPlay(JSON.parse(r.request().postData())); } catch (e) { } if (!v) { err++; console.log("点の受付が断る数を送った", d, r.request().postData()); } } if (u.pathname.startsWith("/api/")) return r.fulfill({ status: 200, contentType: "application/json", body: '{"score":50}' }); const f = path.join(root, "public", u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: "" }); if (!cache.has(f)) cache.set(f, fs.readFileSync(f)); r.fulfill({ body: cache.get(f), contentType: T[path.extname(f)] || "application/octet-stream" }); });
  for (const s of ["tokei.js", "asobu.js"]) await cx.addInitScript({ path: path.join(root, "scripts/verify/oshiten", s) });
  await cx.addInitScript(() => { try { localStorage.setItem("oshiten_tut", "1"); localStorage.setItem("oshiten_seen", "1"); localStorage.setItem("oshiten_lang", "ja"); } catch (e) { } window.__hl = []; window.__kiroku = (R, t, g) => window.__hl.push({ i: g ? g.i : R.i, id: g && g.per.id, t, at: performance.now() }); });
  const rec = { seed: d, n, parts: [] }; let tries = 0;
  for (let part = 1; part <= 3;) {
    const p = await cx.newPage(); p.on("pageerror", (e) => { err++; console.log("止まる失敗", d, part, e.stack); });
    const nn = part === 3 ? n3 : n, kuse = tries ? "上手" : ["上手", "でたらめ", "上手", "てきとう", "上手", "だまる"][(d + part) % 6];
    await p.goto("http://t.test/oshiten/"); await p.evaluate((x) => localStorage.setItem("oshiten_n", x), nn); await p.reload(); await p.waitForFunction(() => window.__asobu && window.__G === undefined && document.querySelector("#start")); await p.evaluate(() => new Promise((r) => setTimeout(r, 300)));
    await p.evaluate(([s, k]) => { window.__asobu(s, k); document.querySelector("#start").click(); }, [d * 10 + part + tries, kuse]);
    let ok = true; try { await p.waitForFunction(() => !document.querySelector("#result").hidden, null, { timeout: 60000, polling: 150 }); } catch (e) { ok = false; stop++; console.log("最後まで着かない", d, part, nn, kuse, await p.evaluate(() => JSON.stringify({ i: window.__G && __G.i, story: document.querySelector("#sdlg .tx").textContent }))); }
    const o = await p.evaluate(() => { const G = window.__G, R = G.run, x = (g) => ({ i: g.i, id: g.per.id, k: g.per.k, layer: g.per.layer, face: g.per.x ? g.per.x.face : g.per.face, first: !!g.per.first, tgt: g.per.tgt, laps: g.per.laps, lap: g.lap, pair: g.per.x && g.per.x.pair != null ? g.per.x.pair : null, side: g.per.x && g.per.k === "friend" ? g.per.x.side : null, suit: !!g.per.suit, eng: !!g.eng, say: g.eng ? g.eng.say : null, cloth: g.per.p.cloth }); return { part: G.part, N: R.N, end: R.end, shAt: R.shAt, snapAt: R.snapAt, played: !G.busted, susMax: G.susMax, sh: G.sh || [], pan: G.pan, seq: R.seq.map((g, i) => Object.assign(x(g), { i })), heard: window.__hl, ans: G.ans, next: (JSON.parse(localStorage.oshiten_day || "null") || {}).next || null }; });
    o.kuse = kuse; o.n = nn; parts++; await p.close(); if (!ok) break;
    if (!o.played) { (rec.redo = rec.redo || []).push(o.part + ":" + kuse); redo++; if (++tries > 4) { stop++; console.log("何度やっても隠し通せない", d, part); break; } continue; }
    rec.parts.push(o); tries = 0; part++;
  }
  fs.appendFileSync(out, JSON.stringify(rec) + "\n"); await cx.close();
}
await b.close(); console.log(`${days}日・${parts}部を遊んだ。やり直し ${redo}、着かない ${stop}、失敗 ${err}、点の受付へ送った数 ${sent}`); process.exit(stop || err ? 1 : 0);
