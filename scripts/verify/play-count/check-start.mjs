// 状態表（src/data/play-count.json）の「始まり方」を、画面を実際に動かして確かめる。
// YouTube の部品は、命令を書き留めるだけのにせ物に差し替える（本物の公式動画は1回も再生しない）。データベースもにせ物を返す。
// 使い方: node scripts/verify/play-count/check-start.mjs [--only=<場面の名前の一部>] [--crossword=<住所>/crossword/<番号>]
//   「人が動画の再生ボタンを押した」は、にせの部品に「再生中」の合図を出させて代わりにする。
import { spawn } from "node:child_process";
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
const SHARE = { id: "share123", title: "試し", items: QUEUE };

const browser = await chromium.launch();
let bad = 0;
const say = (ok, msg) => { if (!ok) bad++; console.log(`${ok ? "OK" : "NG"}  ${msg}`); };
const START = /^(playVideo|loadVideoById|loadVideoByUrl|loadPlaylist|autoplay)$/;

async function open(path, { queue, base = ORIGIN, supabase = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: false });
  const embeds = [];
  await ctx.route("**/*", async (r) => {
    const u = r.request().url();
    if (u.includes("youtube.com/iframe_api")) return r.fulfill({ contentType: "text/javascript", body: FAKE });
    if (u.includes("youtube.com/embed/")) { embeds.push(u); return r.fulfill({ contentType: "text/html", body: "" }); }
    if (u.startsWith(DB)) {
      const one = r.request().headers().accept?.includes("pgrst.object");
      const body = u.includes("get_and_extend_playlist") ? [SHARE] : u.includes("youtube_videos") ? (one ? ROW : [ROW]) : [];
      return r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-range": "0-0/1" }, contentType: "application/json", body: JSON.stringify(body) });
    }
    if (u.startsWith(base + "/api/") && base !== ORIGIN) return r.fulfill({ status: 503, body: "" });   // 公開中の受付係には何も送らない（遊ばれた回数を増やさない）
    if (supabase && u.includes(".supabase.co/rest/") && r.request().method() !== "DELETE" && r.request().method() !== "PATCH") return r.continue();
    if (u.startsWith(base) || u.startsWith("data:") || u.startsWith("blob:")) return r.continue();
    return r.abort();
  });
  if (queue) await ctx.addInitScript((q) => localStorage.setItem("hop-yt-queue", JSON.stringify(q)), queue);
  const page = await ctx.newPage();
  await page.goto(base + path, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  const cmds = () => page.evaluate(() => (window.__cmd ?? []).slice());
  const started = async () => (await cmds()).filter((c) => START.test(c));
  return { page, ctx, embeds, cmds, started, clear: () => page.evaluate(() => { (window.__cmd ?? []).length = 0; }), wait: (ms = 900) => page.waitForTimeout(ms) };
}
/** name の操作をした時に、サイトの側からの再生の命令が出る（site）／出ない（native）か */
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
async function scene(name, path, opt, want, act) {
  if (only && !name.includes(only)) return;
  const x = await open(path, opt);
  try {
    const before = await x.started();
    say(before.length === 0 && x.embeds.length === 0, `${name}: 開いただけの時の再生の命令 ${before.length}回`);
    await act(x);
    const after = [...await x.started(), ...x.embeds.filter((u) => u.includes("autoplay=1")).map(() => "埋め込みの autoplay=1")];
    say(want === "site" ? after.length > 0 : after.length === 0, `${name}: 押した後の再生の命令 ${after.length}回 ${[...new Set(after)].join("・")}（状態表は ${want}）`);
  } catch (e) { say(false, `${name}: 動かせなかった ${String(e).split("\n")[0]}`); }
  await x.ctx.close();
}
const text = (p, t) => p.getByText(t, { exact: false }).first();
const button = (p, t) => p.getByRole("button", { name: t }).first();
/** 動画に元から付いている再生ボタンを押した代わり */
const nativePlay = (p) => p.evaluate(() => window.__players.at(-1).state(1));

await scene("HELLO! VIDEO すべて再生", "/youtube", { queue: QUEUE }, "site", async (x) => { await x.page.locator("nav button").nth(1).click(); await x.page.getByText("すべて再生").click(); await x.wait(); });
await scene("HELLO! VIDEO 2本目から後", "/youtube", { queue: QUEUE }, "site", async (x) => {
  await x.page.locator("nav button").nth(1).click(); await x.page.getByText("すべて再生").click(); await x.wait(); await x.clear();
  await x.page.evaluate(() => { window.__players.at(-1).t = 21; }); await x.wait(1500);
});
await scene("HELLO! VIDEO 行を押す", "/youtube", { queue: QUEUE }, "site", async (x) => { await x.page.locator("nav button").nth(1).click(); await text(x.page, "試し2").click(); await x.wait(); });
await scene("HELLO! VIDEO 試し見", "/youtube", {}, "site", async (x) => { await text(x.page, "試しの動画").click(); await x.wait(); await text(x.page, "試しの曲").click(); await x.wait(); });
await scene("HELLO! VIDEO 共有されたキュー（空の時）", "/youtube?p=share123", {}, "site", async (x) => { await x.page.getByText("すべて再生").click(); await x.wait(); });
await scene("HELLO! VIDEO 共有されたキュー（置き換えて再生）", "/youtube?p=share123", { queue: QUEUE }, "site", async (x) => { await button(x.page, "置き換えて再生").click(); await x.wait(); });

await scene("The Ballad 聴き比べと切り替え", "/the-ballad", {}, "site", async (x) => {
  const heads = x.page.locator("button", { hasText: /回[−+]$/ }); let found = false;
  for (let i = 0; i < Math.min(await heads.count(), 40) && !found; i++) { await heads.nth(i).click(); await x.wait(250); found = await x.page.locator("button:visible", { hasText: /^聴き比べ/ }).count() > 0; }
  await x.page.locator("button:visible", { hasText: /^聴き比べ/ }).first().click(); await x.wait();
  say((await x.started()).length > 0, "The Ballad 聴き比べの1本目: サイトの側からの命令"); await x.clear();
  await x.page.locator("button:enabled", { hasText: /\d+\/\d+/ }).last().click(); await x.wait();
});
await scene("The Ballad Omake", "/the-ballad", {}, "site", async (x) => { await button(x.page, "Omake").click(); await x.wait(); await x.page.locator("button", { hasText: "▶" }).first().click(); await x.wait(); });
await scene("The Ballad クイズ", "/the-ballad", {}, "site", async (x) => { await button(x.page, "Omake").click(); await x.wait(); await x.page.locator("button", { hasText: "どの公演のふるさと" }).last().click(); await x.wait(); await button(x.page, "スタート").click(); await x.wait(); });

await scene("ハイ！テンション 入口", "/hi-tension", {}, "native", async (x) => { await nativePlay(x.page); await x.wait(1500); say(x.page.url().includes("s=session"), "ハイ！テンション 入口: 再生が始まると遊びの画面に変わる"); });
await scene("ハイ！テンション 上級編", "/hi-tension/practice", {}, "site", async (x) => { await x.page.getByText("練習スタート").click(); await x.wait(); });
await scene("灰toダイヤモンド 入口", "/hai-to-diamond", {}, "native", async (x) => { await x.page.getByText("はじまります").first().waitFor({ timeout: 90_000 }); await nativePlay(x.page); await x.wait(1500); });
await scene("ありがとビート レベル1", "/arigato-beat", {}, "site", async (x) => { await x.page.locator("button", { hasText: "レベル1" }).first().click(); await x.wait(); });
// クロスワードのヒント: 動画のヒントが付いた公開中の問題を開いて、ヒントを出すだけ（字は入れない）。使い方: --crossword=<住所>/crossword/<番号>
const cw = process.argv.find((a) => a.startsWith("--crossword="))?.slice(12);
if (cw) {
  const u = new URL(cw);
  await scene("クロスワード 解く時のヒント", u.pathname, { base: u.origin, supabase: true }, "native", async (x) => {
    await button(x.page, "始める！").click(); await x.wait();
    const cells = x.page.locator("[id^='cell-']");
    for (let i = 0; i < await cells.count(); i += 3) {   // 動画のヒントが付いたカギに当たるまで、マスを順に開く
      await cells.nth(i).click({ timeout: 3000 }).catch(() => {});
      await x.page.locator("button:visible", { hasText: /ヒント/ }).first().click({ timeout: 3000 }).catch(() => {}); await x.wait(1200);
      if (await x.page.evaluate(() => (window.__players ?? []).length)) break;
      await x.page.keyboard.press("Escape"); await x.wait(400);
    }
    say(await x.page.evaluate(() => window.__players.length) > 0, "クロスワード: ヒントの動画の部品が置かれた"); await nativePlay(x.page); await x.wait();
  });
} else console.log("--  クロスワード: --crossword= が無いので見ていない");
console.log(bad ? `食い違い ${bad}件` : "食い違い 0件");
await browser.close(); server.kill();
process.exit(bad ? 1 : 0);
