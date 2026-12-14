// 状態表（src/data/play-count.json）の「始まり方」を、画面を実際に動かして確かめる。
// YouTube の部品は、命令を書き留めるだけのにせ物に差し替える（本物の公式動画は1回も再生しない）。データベースもにせ物を返す。
// 使い方: node scripts/verify/play-count/check-start.mjs [--only=<場面の名前の一部>]
//   「人が動画の再生ボタンを押した」は、にせの部品に「再生中」の合図を出させて代わりにする。
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = join(import.meta.dirname, "..", "..", "..");
const PORT = 4327, ORIGIN = `http://127.0.0.1:${PORT}`, DB = "https://db.example.invalid";
const server = spawn(process.execPath, [join(ROOT, "node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"], { cwd: ROOT, env: { ...process.env, VITE_SUPABASE_URL: DB, VITE_SUPABASE_ANON_KEY: "x" }, stdio: "ignore" });
for (let i = 0; i < 60; i++) { try { if ((await fetch(ORIGIN)).ok) break; } catch { /* まだ */ } await new Promise((r) => setTimeout(r, 500)); }

const FAKE = `(() => {
  const log = window.__cmd = []; window.__players = [];
  const START = ["playVideo", "loadVideoById", "loadVideoByUrl", "loadPlaylist"];
  class Player {
    constructor(el, o) {
      this.o = o; this.s = -1; this.t = 0; window.__players.push(this);
      if (o.playerVars && o.playerVars.autoplay) log.push("autoplay");
      setTimeout(() => o.events && o.events.onReady && o.events.onReady({ target: this }), 50);
      return new Proxy(this, { get: (me, k) => {
        if (typeof k !== "string" || k in me) return typeof me[k] === "function" ? me[k].bind(me) : me[k];
        return () => { if (START.includes(k) || k === "seekTo" || k === "cueVideoById") log.push(k); if (START.includes(k)) me.state(1); };
      } });
    }
    state(n) { this.s = n; setTimeout(() => this.o.events && this.o.events.onStateChange && this.o.events.onStateChange({ data: n, target: this }), 20); }
    getPlayerState() { return this.s; } getCurrentTime() { return this.t; } getDuration() { return 300; } isMuted() { return false; } getVideoLoadedFraction() { return 1; } getPlaybackRate() { return 1; }
    destroy() {} pauseVideo() { this.state(2); }
  }
  window.YT = { Player, PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } };
  setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 0);
})();`;
const item = (n, v) => ({ id: `${v}_${n}`, videoId: v, videoTitle: "試し", channelName: "試し", thumbnailUrl: "", chapterLabel: `試し${n}`, chapterTimestamp: "0:00", startSeconds: n * 10, endSeconds: n * 10 + 10, isFullVideo: false });
const QUEUE = [item(1, "aaaaaaaaaaa"), item(2, "bbbbbbbbbbb")];
const ROW = { id: 1, video_id: "aaaaaaaaaaa", title: "試しの動画", channel_name: "試し", channel_id: "x", thumbnail_url: "", published_at: "2026-01-01T00:00:00Z", duration_seconds: 300, is_short: false, is_active_content: true, group_tags: [], content_type: "mv", description_short: "0:00 試しの曲\n1:00 次の曲" };
const PUZZLE = { id: "testtest", title: "試し", genre: "hello", tags: [], created_at: "2026-01-01T00:00:00Z", body: { version: 1, width: 2, height: 1, clues: [{ clueIndex: 1, direction: "horizontal", startX: 0, startY: 0, clue: "試し", length: 2, hint: { kind: "youtube", videoId: "aaaaaaaaaaa", startSec: 5, outside: true } }] } };
const SHARE = { id: "share123", title: "試し", items: QUEUE };

const browser = await chromium.launch();
let bad = 0;
const say = (ok, msg) => { if (!ok) bad++; console.log(`${ok ? "OK" : "NG"}  ${msg}`); };
const START = /^(playVideo|loadVideoById|loadVideoByUrl|loadPlaylist|autoplay)$/;

async function open(path, { queue } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: false });
  const embeds = [];
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.includes("youtube.com/iframe_api")) return r.fulfill({ contentType: "text/javascript", body: FAKE });
    if (u.includes("youtube.com/embed/")) { embeds.push(u); return r.fulfill({ contentType: "text/html", body: "" }); }
    if (u.startsWith(DB)) {
      const one = r.request().headers().accept?.includes("pgrst.object");
      const body = u.includes("get_and_extend_playlist") ? [SHARE] : u.includes("crossword_puzzles") ? (one ? PUZZLE : [PUZZLE]) : u.includes("youtube_videos") ? (one ? ROW : [ROW]) : [];
      return r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-range": "0-0/1" }, contentType: "application/json", body: JSON.stringify(body) });
    }
    if (u.startsWith(ORIGIN) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue();
    return r.abort();
  });
  if (queue) await ctx.addInitScript((q) => localStorage.setItem("hop-yt-queue", JSON.stringify(q)), queue);
  const page = await ctx.newPage();
  await page.goto(ORIGIN + path, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  const cmds = () => page.evaluate(() => (window.__cmd ?? []).slice());
  const started = async () => (await cmds()).filter((c) => START.test(c));
  return { page, ctx, embeds, cmds, started, clear: () => page.evaluate(() => { (window.__cmd ?? []).length = 0; }), wait: (ms = 900) => page.waitForTimeout(ms) };
}
// 期待する判定は状態表から読む（ここには書かない）。説明ページに出す機能で、動かしていない物が残ったら失敗にする
const TABLE = JSON.parse(readFileSync(join(ROOT, "src/data/play-count.json"), "utf8"));
const FEATURES = new Map(TABLE.tools.flatMap((t) => t.features.map((f) => [`${t.id}/${f.id}`, f])));
const covered = new Set();
/** name の操作をした時に、サイトの側からの再生の命令が出る（site）／出ない（native）か */
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
async function scene(name, path, opt, key, act) {
  if (only && !name.includes(only)) return;
  const want = FEATURES.get(key)?.verdict;
  if (!want) return say(false, `${name}: 状態表に ${key} が無い`);
  const x = await open(path, opt);
  try {
    const before = await x.started();
    say(before.length === 0 && x.embeds.length === 0, `${name}: 開いただけの時の再生の命令 ${before.length}回`);
    await act(x);
    // 頭出し（seekTo）は、止めて置いた動画だと再生が始まるので、元からの再生ボタンのはずの場面では1回でも出たら食い違い
    const jumps = want === "native" ? (await x.cmds()).filter((c) => c === "seekTo") : [];
    const after = [...await x.started(), ...jumps, ...x.embeds.filter((u) => u.includes("autoplay=1")).map(() => "埋め込みの autoplay=1")];
    say(want === "site" ? after.length > 0 : after.length === 0, `${name}: 押した後の再生の命令 ${after.length}回 ${[...new Set(after)].join("・")}（状態表は ${want}）`);
    covered.add(key);
  } catch (e) { if (process.env.SHOT) await x.page.screenshot({ path: `${process.env.SHOT}/ng.png` }); say(false, `${name}: 動かせなかった ${String(e).split("\n")[0]}`); }
  await x.ctx.close();
}
const text = (p, t) => p.getByText(t, { exact: false }).first();
const button = (p, t) => p.getByRole("button", { name: t }).first();
/** 動画に元から付いている再生ボタンを押した代わり */
const nativePlay = (p) => p.evaluate(() => window.__players.at(-1).state(1));

await scene("HELLO! VIDEO すべて再生", "/youtube", { queue: QUEUE }, "hello-video/play-all", async (x) => { await x.page.locator("nav button").nth(1).click(); await x.page.getByText("すべて再生").click(); await x.wait(); });
await scene("HELLO! VIDEO 2本目から後", "/youtube", { queue: QUEUE }, "hello-video/continue", async (x) => {
  await x.page.locator("nav button").nth(1).click(); await x.page.getByText("すべて再生").click(); await x.wait(); await x.clear();
  await x.page.evaluate(() => { window.__players.at(-1).t = 21; }); await x.wait(1500);
});
await scene("HELLO! VIDEO 行を押す", "/youtube", { queue: QUEUE }, "hello-video/controls", async (x) => { await x.page.locator("nav button").nth(1).click(); await text(x.page, "試し2").click(); await x.wait(); });
for (const [n, label] of [["次", "次のキュー項目"], ["前", "前のキュー項目"], ["一時停止からの再生", "再生"]]) await scene(`HELLO! VIDEO ${n}のボタン`, "/youtube", { queue: QUEUE }, "hello-video/controls", async (x) => {
  await x.page.locator("nav button").nth(1).click(); await text(x.page, label === "前のキュー項目" ? "試し2" : "試し1").click(); await x.wait();
  if (label === "再生") { await x.page.getByRole("button", { name: "一時停止", exact: true }).first().evaluate((b) => b.click()); await x.wait(); }   // 印の字を読み込まないので隣の字が上に重なる。座標でなく直接押す
  await x.clear(); await x.page.getByRole("button", { name: label, exact: true }).first().evaluate((b) => b.click()); await x.wait();
});
await scene("HELLO! VIDEO 試し見", "/youtube", {}, "hello-video/preview", async (x) => { await text(x.page, "試しの動画").click(); await x.wait(); await text(x.page, "試しの曲").click(); await x.wait(); });
await scene("HELLO! VIDEO 共有されたキュー（空の時）", "/youtube?p=share123", {}, "hello-video/shared-queue", async (x) => { await x.page.getByText("すべて再生").click(); await x.wait(); });
await scene("HELLO! VIDEO 共有されたキュー（置き換えて再生）", "/youtube?p=share123", { queue: QUEUE }, "hello-video/shared-queue", async (x) => { await button(x.page, "置き換えて再生").click(); await x.wait(); });

await scene("The Ballad 聴き比べと切り替え", "/the-ballad", {}, "the-ballad/compare", async (x) => {
  const heads = x.page.locator("button", { hasText: /回[−+]$/ }); let found = false;
  for (let i = 0; i < Math.min(await heads.count(), 40) && !found; i++) { await heads.nth(i).click(); await x.wait(250); found = await x.page.locator("button:visible", { hasText: /^聴き比べ/ }).count() > 0; }
  await x.page.locator("button:visible", { hasText: /^聴き比べ/ }).first().click(); await x.wait();
  say((await x.started()).length > 0, "The Ballad 聴き比べの1本目: サイトの側からの命令"); await x.clear();
  await x.page.locator("button:enabled", { hasText: /\d+\/\d+/ }).last().click(); await x.wait();
});
await scene("The Ballad 曲の行", "/the-ballad", {}, "the-ballad/play", async (x) => {
  // 曲を開き、その中の歌った人も開くと「公式映像」の印が出る
  const heads = x.page.locator("button", { hasText: /回[−+]$/ }), chip = x.page.locator("button:visible", { hasText: "公式映像" });
  for (let i = 0; i < await heads.count() && !(await chip.count()); i++) {
    await heads.nth(i).click(); await x.wait(250);
    await heads.nth(i).evaluate((h) => { for (const b of h.parentElement.querySelectorAll("button")) if (b !== h && /\+$/.test(b.innerText.trim())) b.click(); }); await x.wait(250);
  }
  await chip.first().click({ timeout: 5000 }); await x.wait();
});
await scene("The Ballad Omake", "/the-ballad", {}, "the-ballad/omake", async (x) => { await button(x.page, "Omake").click(); await x.wait(); await x.page.locator("button", { hasText: "▶" }).first().click(); await x.wait(); });
await scene("The Ballad クイズ", "/the-ballad", {}, "the-ballad/quiz", async (x) => { await button(x.page, "Omake").click(); await x.wait(); await x.page.locator("button", { hasText: "どの公演のふるさと" }).last().click(); await x.wait(); await button(x.page, "スタート").click(); await x.wait(); });

await scene("ハイ！テンション 入口", "/hi-tension", {}, "hi-tension/entry", async (x) => { await nativePlay(x.page); await x.wait(1500); say(x.page.url().includes("s=session"), "ハイ！テンション 入口: 再生が始まると遊びの画面に変わる"); });
await scene("ハイ！テンション 上級編", "/hi-tension/practice", {}, "hi-tension/practice", async (x) => { await x.page.getByText("練習スタート").click(); await x.wait(); });
await scene("ハイ！テンション 振り練習の最初から", "/hi-tension/practice", {}, "hi-tension/practice", async (x) => { await x.page.getByText("練習スタート").click(); await x.wait(); await x.clear(); await button(x.page, "最初から").click(); await x.wait(); });
await scene("灰toダイヤモンド 入口", "/hai-to-diamond", {}, "hai-to-diamond/entry", async (x) => { await x.page.getByText("はじまります").first().waitFor({ timeout: 90_000 }); await nativePlay(x.page); await x.wait(1500); });
await scene("灰toダイヤモンド 一番輝いた瞬間", "/hai-to-diamond", {}, "hai-to-diamond/highlight", async (x) => {
  await x.page.getByText("はじまります").first().waitFor({ timeout: 90_000 }); await nativePlay(x.page); await x.wait(1500);
  // 曲の途中まで進め、見えている💎を全部の色ぶん押してから、曲を終わらせる
  await x.page.evaluate(() => { const p = window.__players.at(-1); setInterval(() => { if (p.s === 1) p.t += 0.25; }, 250); p.t = 100; }); await x.wait(800);
  for (let k = 0; k < 3; k++) { const b = x.page.locator("button:visible"); for (let i = 0; i < await b.count(); i++) { const l = (await b.nth(i).getAttribute("aria-label")) ?? ""; if (/戻|設定|コメント|YouTube|列|次|前/.test(l) || !l) continue; await b.nth(i).click({ timeout: 800, force: true }).catch(() => {}); } await x.wait(300); }
  await x.wait(2500); await x.page.evaluate(() => window.__players.at(-1).state(0)); await x.wait(1500); await x.clear();
  const time = x.page.locator("button:visible", { hasText: /^\d:\d\d$/ });
  for (let i = 0; i < 20 && !(await time.count()); i++) { await x.page.getByText("›").first().click().catch(() => {}); await x.wait(150); }
  await time.first().click(); await x.wait();
});
await scene("ありがとビート レベル1", "/arigato-beat", {}, "arigato-beat/play", async (x) => { await x.page.locator("button", { hasText: "レベル1" }).first().click(); await x.wait(); });
/** レベル1を始め、曲の頭を少し流してから終わりまで飛ばし、結果の画面にする */
const toResult = async (x) => {
  await x.page.locator("button", { hasText: "レベル1" }).first().click(); await x.wait(600);
  await x.page.evaluate(() => { const p = window.__players.at(-1); p.t = 0.5; }); await x.wait(600); await x.page.evaluate(() => { window.__players.at(-1).t = 290; }); await x.wait(3500);
  await x.page.getByText("見返す").first().waitFor({ timeout: 10_000 }); await x.clear();
};
await scene("ありがとビート 見返す", "/arigato-beat", {}, "arigato-beat/review", async (x) => { await toResult(x); await x.page.locator("button", { hasText: "見返す" }).first().click(); await x.wait(); });
await scene("ありがとビート もう一回", "/arigato-beat", {}, "arigato-beat/play", async (x) => { await toResult(x); await x.page.locator("button", { hasText: "もう一回" }).first().click(); await x.wait(); });
await scene("クロスワード 解く時のヒント", "/crossword/testtest", {}, "crossword/hint-solve", async (x) => {
  await button(x.page, "始める！").click(); await x.wait(); await x.page.locator("[id^='cell-']").first().click(); await x.wait(400);
  await x.page.locator("button:visible", { hasText: /ヒント/ }).first().click(); await x.wait(1200);
  say(await x.page.evaluate(() => window.__players.length) > 0, "クロスワード: ヒントの動画の部品が置かれた"); await nativePlay(x.page); await x.wait();
});
// 作る画面は、最初から入っている見本の答え（動画のヒント付き）を開き、止まったまま開始時刻を直す
await scene("クロスワード 作る時のヒント", "/crossword/create", {}, "crossword/hint-make", async (x) => {
  await x.page.locator("button:visible", { hasText: "キララ" }).first().click(); await x.wait(1500);
  say(await x.page.evaluate(() => window.__players.length) > 0, "クロスワード 作る画面: ヒントの動画の部品が置かれた");
  await x.page.locator("#cw-hint-time").fill("1:23"); await x.wait(1200);
  say((await x.cmds()).includes("cueVideoById"), "クロスワード 作る画面: 開始時刻を直すと、止まったまま置き直す"); await nativePlay(x.page); await x.wait();
});
if (!only) for (const [key, f] of FEATURES) if (f.onPage && !covered.has(key)) say(false, `${key}: 説明ページに出しているのに、動かして確かめていない`);
console.log(`状態表の機能 ${covered.size}件を動かした`);
console.log(bad ? `食い違い ${bad}件` : "食い違い 0件");
await browser.close(); server.kill();
process.exit(bad ? 1 : 0);
