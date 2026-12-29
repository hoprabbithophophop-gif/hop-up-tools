// 番号や色の付いた住所が、親のページでなく自分の住所を正式な住所の印（canonical）で指すかを、受付係を手元で直接呼んで確かめる。
// 先に npm run build。棚は作り物なので、外へは通信しない。使い方: node scripts/verify/page-meta/check-functions.mjs
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../crossword/_lib.mjs";
import { openFunctions, callFunction, installHtmlRewriter, FAKE_SUPA } from "../crossword/_localFunctions.mjs";
// 印を出すかの切り替え（公表までは false）。出さない間は「印が1つも無い事」を見る
const SHOW = readFileSync(join(ROOT, "functions/_shared/siteUrl.ts"), "utf8").match(/SHOW_CANONICAL: boolean = (true|false);/)?.[1];
if (!SHOW) throw new Error("functions/_shared/siteUrl.ts の SHOW_CANONICAL が見つかりません");
installHtmlRewriter();
const assets = { fetch: async (req) => {
  const p = new URL(req.url).pathname.replace(/\/$/, "") || "/index";
  const f = [join(ROOT, "dist", p), join(ROOT, "dist", `${p}.html`)].find((x) => /\.\w+$/.test(x) && existsSync(x));
  return f ? new Response(readFileSync(f), { status: 200, headers: { "Content-Type": f.endsWith(".json") ? "application/json" : "text/html" } }) : new Response("", { status: 404 });
} };
const shelf = { fetch: async (input) => {
  const u = new URL(typeof input === "string" ? input : input.url);
  if (u.origin !== FAKE_SUPA) throw new Error("外への通信を止めた");
  if (u.pathname.startsWith("/storage/")) return new Response(null, { status: 404 });
  const id = (u.searchParams.get("id") ?? "").replace(/^eq\./, "");
  if (u.pathname.endsWith("/playlist_shares")) return Response.json(id === "abc&1" ? [{ title: "確かめ", items: [{ videoId: "xxxxxxxxxxx", chapterTitle: "一曲目" }] }] : []);
  if (u.pathname.endsWith("/crossword_puzzles")) return Response.json(id === "AbCd_-12" ? [{ id, title: "確かめ" }] : []);
  return Response.json([]);
} };
const fns = await openFunctions();
let bad = 0;
async function one(file, path, params, wantWhenShown, status = 200) {
  const want = SHOW === "true" ? wantWhenShown : null;
  const { onRequest } = await fns.load(file);
  const r = await callFunction(onRequest, shelf, { path, method: "GET", params, assets });
  const c = [...r.text.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1]);
  const ok = r.status === status && c.length === (want ? 1 : 0) && (c[0] ?? null) === want;
  if (!ok) bad++;
  console.log(`${ok ? "OK" : "NG"}  ${path}  ${r.status}  ${c.join(" / ") || "印なし"}  題名: ${r.text.match(/<title>([^<]*)/)?.[1]}  札の題名: ${r.text.match(/og:title" content="([^"]*)/)?.[1] ?? "なし"}`);
}
const S = "https://hop-up.dev";
try {
  await one("functions/hai-to-diamond/[[path]].ts", "/hai-to-diamond", {}, `${S}/hai-to-diamond`);
  await one("functions/hai-to-diamond/[[path]].ts", "/hai-to-diamond/nishida/2", { path: ["nishida", "2"] }, `${S}/hai-to-diamond/nishida/2`);
  await one("functions/hai-to-diamond/[[path]].ts", "/hai-to-diamond/zzz/9", { path: ["zzz", "9"] }, `${S}/hai-to-diamond`);
  await one("functions/hai-to-diamond/[[path]].ts", "/hai-to-diamond/about", { path: ["about"] }, `${S}/hai-to-diamond/about`);
  await one("functions/youtube/index.ts", "/youtube", {}, `${S}/youtube`);
  await one("functions/youtube/index.ts", "/youtube?p=abc%261", {}, `${S}/youtube?p=abc%261`);
  await one("functions/youtube/index.ts", "/youtube?p=nai", {}, `${S}/youtube`);
  await one("functions/youtube/pickup.ts", "/youtube/pickup?p=abc%261", {}, `${S}/youtube?p=abc%261`);
  await one("functions/crossword/[id].ts", "/crossword/AbCd_-12", { id: "AbCd_-12" }, `${S}/crossword/AbCd_-12`);
  await one("functions/crossword/[id].ts", "/crossword/zzzzzzzz", { id: "zzzzzzzz" }, null, 404);
  await one("functions/crossword/[id]/ranking.ts", "/crossword/AbCd_-12/ranking", { id: "AbCd_-12" }, null);
  await one("functions/crossword/hints/[id].ts", "/crossword/hints/zzzzzzzz", { id: "zzzzzzzz" }, null, 404);
  await one("functions/crossword/[id].ts", "/crossword/create", { id: "create" }, null);
  await one("functions/hi-tension/index.ts", "/hi-tension", {}, `${S}/hi-tension`);
  await one("functions/news/[id].ts", "/news/2026-09-11-play-count", { id: "2026-09-11-play-count" }, `${S}/news/2026-09-11-play-count`);
  await one("functions/news/[id].ts", "/news/nai", { id: "nai" }, null, 404);
} finally { await fns.close(); }
console.log(`${bad ? `だめな所 ${bad}件` : "全部合っている"}（印は${SHOW === "true" ? "出す" : "出さない"}設定）`);
process.exit(bad ? 1 : 0);
