// 説明のページの図（本番の画面の写し）を撮るための共通の道具。
// 本番の画面を読むだけで開き、サムネイル・動画・投稿者の丸い絵を幾何学模様に差し替えて撮る。保存の送信は止める。動画は再生しない。
//   open(path, { view, real, storage, mock, embed, now })  本番の画面を開く
//     view  p=縦のスマートフォン 375×812 / l=横のスマートフォン 812×375 / d=パソコン 1280×800
//     real  true なら差し替えをしない（ずれを測る時だけ使う。写しは外に出さない）
//     embed "real"=再生前の本物の YouTube の枠を出し、中の絵だけ差し替える（動画の題名は、1つの動画で遊ぶ道具 TITLED では本物のまま、ほかでは見本の字にする） / "fake"=再生中や再生後の画面を出すための代わりの部品
//     mock  (url, json) => json  データベースの返事を書き換える（YouTube の題名・みんなが作った問題の名前を見本の字にする）。null を返すとそのまま
//     fixture (url, method) => 作り物の返事。渡すと、データベースと /api/ 宛ての通信を全部これで返し、本物へは1件も行かない（人ごとの記録が中心で、本物の中身を写せない FC 締切リマインダー用）
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
// データベースと /api/ の読み取りは、手元の写しで返す（本番へ何度も読みに行かない）。部品はリポジトリの外にある
const STOCK = join(homedir(), ".claude", "scripts", "hop-db-stock.mjs");
if (!existsSync(STOCK)) throw new Error(`本番のデータベースを何度も読まないための部品が無いので止めた。${STOCK} を置いてから、もう一度動かす`);
const { READ_RPC, answer, count, idle, isTarget, socket, steady, stock, stopped, toll, waitRoom } = await import(pathToFileURL(STOCK));

export const PROD = process.env.SHOT_BASE || "https://hop-up.dev";
// 決まった動画で遊ぶ道具。写しでも動画の題名は本物のまま出す（Hop 2026-12-14「題名を戻して」）
const TITLED = /^\/(hi-tension|hai-to-diamond|arigato-beat)(\/|$)/;
export const VIEWS = { p: { width: 375, height: 812 }, l: { width: 812, height: 375 }, d: { width: 1280, height: 800 } };

// スマートフォンの写しは iPhone と名乗って開く（動画の大きさや横向きの案内を、名乗りで変えている道具があるため）
export const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
// 幾何学模様。/youtube の画面のために作った物（GeneratedThumb.tsx、記録 2c5c282・2026-07-25）と同じ計算。新しい模様は作らない（Hop 2026-12-13）
function rnd(text) {
  let a = 2166136261;
  for (let i = 0; i < text.length; i++) { a ^= text.charCodeAt(i); a = Math.imul(a, 16777619); }
  a = (a >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function pattern(key, w = 480, h = 270) {
  const W = 100, H = 56.25, r = rnd(key), hue = Math.floor(r() * 360), bg = `hsl(${hue}, 6%, ${90 + r() * 4}%)`;
  let g = "";
  for (let i = 0; i < 4; i++) {
    const circle = r() < 0.5, cx = r() * W, cy = r() * H, size = 8 + r() * 22, light = 30 + r() * 45, sat = 4 + r() * 6, look = `fill="hsl(${hue}, ${sat}%, ${light}%)" opacity="${0.5 + r() * 0.4}"`;
    g += circle ? `<circle cx="${cx}" cy="${cy}" r="${size / 2}" ${look}/>` : `<rect x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" ${look} transform="rotate(${Math.floor(r() * 45)} ${cx} ${cy})"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><rect width="${W}" height="${H}" fill="${bg}"/>${g}</svg>`;
}
const patternPage = (key) => `<!doctype html><html><body style="margin:0;height:100vh;overflow:hidden;background:#000"><div style="position:absolute;inset:0;background:center/cover url('data:image/svg+xml,${encodeURIComponent(pattern(key))}')"></div></body></html>`;

// YouTube の部品の代わり。本物と同じく iframe を置く（中身は上の模様）。時刻と状態はこちらから動かす
const FAKE = `(() => {
  window.__players = []; window.__cmd = [];
  const START = ["playVideo", "loadVideoById", "loadVideoByUrl", "loadPlaylist"];
  class Player {
    constructor(el, o) {
      this.o = o; this.s = -1; this.t = 0; this.d = window.__duration || 300; window.__players.push(this);
      const at = typeof el === "string" ? document.getElementById(el) : el;
      if (at) {
        const f = document.createElement("iframe");
        for (const a of at.attributes) f.setAttribute(a.name, a.value);
        f.setAttribute("frameborder", "0"); f.setAttribute("width", o.width || 640); f.setAttribute("height", o.height || 360); f.setAttribute("allowfullscreen", "");
        f.src = "https://www.youtube.com/embed/" + (o.videoId || "video") + "?shot=1"; at.replaceWith(f); this.f = f;
      }
      setTimeout(() => o.events && o.events.onReady && o.events.onReady({ target: this }), 50);
      return new Proxy(this, { get: (me, k) => {
        if (typeof k !== "string" || k in me) return typeof me[k] === "function" ? me[k].bind(me) : me[k];
        return (...a) => { window.__cmd.push(k); if (k === "seekTo") me.t = a[0]; if (/^(load|cue)VideoById$/.test(k)) me.t = (a[0] && a[0].startSeconds) || a[1] || 0; if (START.includes(k)) me.state(1); };
      } });
    }
    state(n) { this.s = n; setTimeout(() => this.o.events && this.o.events.onStateChange && this.o.events.onStateChange({ data: n, target: this }), 20); }
    getIframe() { return this.f; } getPlayerState() { return this.s; } getCurrentTime() { return this.t; } getDuration() { return this.d; }
    isMuted() { return false; } getVolume() { return 100; } getVideoLoadedFraction() { return 1; } getPlaybackRate() { return 1; } getAvailablePlaybackRates() { return [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2]; }
    getVideoData() { return { video_id: this.o.videoId || "", title: "動画の題名", author: "チャンネル名" }; }
    destroy() { if (this.f) this.f.remove(); } pauseVideo() { this.state(2); }
  }
  window.YT = { Player, PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 }, ready: (f) => setTimeout(f, 0) };
  setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 0);
})();`;

let browser;
export const close = async () => { if (browser) await browser.close(); browser = undefined; };
export const wait = (page, ms = 800) => page.waitForTimeout(ms);
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

/** 失敗した時、その間に、本番へ読みに行ける件数（10分で40件）の上限で返せなかった物か、古い写しで返した物があれば、空きができるまで待ってやり直す（2回まで） */
export async function again(go) {
  for (const need of [20, 40, 0]) {
    const was = { ...count };
    try { return await go(); } catch (e) {
      if (!need || (count.full === was.full && count.old === was.old)) throw e;
      await waitRoom(need, () => console.log("  本番へ読みに行ける件数の上限に達したので、空くまで待ってやり直す（長くて10分ほど）"));
    }
  }
}

export const open = (path, o) => again(() => openOnce(path, o));
async function openOnce(path, { view = "p", real = false, storage, mock, fixture, embed = "real", now, settle = 5500, seed = 1, size } = {}) {
  // 写真だけを本物にして字は見本のままにする時は SAME_TEXT=1（絵の差し替えで位置が動かないかだけを測る）
  const plain = real && !process.env.SAME_TEXT;
  browser ??= await chromium.launch();
  const phone = view !== "d";
  let ctx;
  try {
  ctx = await browser.newContext({ viewport: size ?? VIEWS[view], deviceScaleFactor: 2, isMobile: phone, hasTouch: phone, ...(phone && { userAgent: IPHONE }), locale: "ja-JP", timezoneId: "Asia/Tokyo" });
  const blocked = [];
  await ctx.route("**/*", async (r) => {
    const q = r.request(), u = new URL(q.url()), type = q.resourceType(), m = q.method();
    if (/googlevideo|googlesyndication|doubleclick|cloudflareinsights|adtrafficquality/.test(u.host)) return r.abort();
    if (type === "image" && !real && /ytimg|img\.youtube|ggpht|googleusercontent/.test(u.host)) {
      const face = /ggpht|googleusercontent/.test(u.host);
      return r.fulfill({ contentType: "image/svg+xml", body: face ? pattern(u.href, 90, 90) : pattern(u.pathname.split("/").at(-2) ?? u.href, 480, /hqdefault|sddefault|\/0\.jpg/.test(u.pathname) ? 360 : 270) });
    }
    if (embed === "fake" && /youtube/.test(u.host)) {
      if (u.pathname.includes("iframe_api")) return r.fulfill({ contentType: "text/javascript", body: FAKE });
      if (u.pathname.startsWith("/embed/")) return r.fulfill({ contentType: "text/html", body: patternPage(u.pathname.split("/")[2] || u.pathname) });
      return r.abort();
    }
    if (fixture && (/supabase/.test(u.host) || (u.origin === new URL(PROD).origin && u.pathname.startsWith("/api/")))) {
      const out = m === "OPTIONS" ? [] : fixture(u, m), n = Array.isArray(out) ? out.length : 0;
      return r.fulfill({ status: 200, headers: { ...cors, "access-control-allow-headers": q.headers()["access-control-request-headers"] ?? "*", "access-control-allow-methods": "GET, HEAD, POST, OPTIONS", "access-control-expose-headers": "content-range", "content-range": n ? `0-${n - 1}/${n}` : "*/0" }, json: out });
    }
    const api = u.origin === new URL(PROD).origin && u.pathname.startsWith("/api/") && m === "GET";
    if (/supabase/.test(u.host) || api) {
      if (!/^(GET|HEAD|OPTIONS)$/.test(m) && !READ_RPC.test(u.pathname)) {
        const out = mock && !plain ? mock(u, null) : null;
        if (out) return r.fulfill({ status: 200, headers: cors, json: out });
        blocked.push(`${m} ${u.pathname}`);
        stopped();
        return r.abort();
      }
      const far = isTarget(u); // 手元で動かしている受付（SHOT_BASE）の返事は、写しにしない
      if (mock && !plain && m !== "OPTIONS") {
        const res = far ? await stock(q) : await r.fetch().catch(() => null);
        if (!res || res.stopped) return r.abort();
        const as = far ? { status: res.status, headers: res.headers } : { response: res };
        let body;
        try { body = await res.json(); } catch { return r.fulfill(far ? { ...as, body: res.body } : as); }
        return r.fulfill({ ...as, json: mock(u, body) ?? body });
      }
      return far ? answer(r) : r.continue();
    }
    // このサイトの受付へ送る物は通さない。見本の返事が要る時は mock(url, null) が返す
    if (!/^(GET|HEAD|OPTIONS)$/.test(m) && u.origin === new URL(PROD).origin) {
      const out = mock && !plain ? mock(u, null) : null;
      if (out) return r.fulfill({ status: 200, headers: cors, json: out });
      blocked.push(`${m} ${u.pathname}`);
      stopped();
      return r.abort();
    }
    return toll(r); // 受付が中でデータベースを読むページ本体は、件数を付けてから通す。ほかはそのまま通る
  });
  await socket(ctx);
  // 毎回同じ並びになるように、でたらめの数を固定する
  await ctx.addInitScript((a) => {
    if (/youtube/.test(location.hostname)) return;
    let x = a.seed;
    Math.random = () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
    for (const [k, v] of Object.entries(a.storage ?? {})) if (localStorage.getItem(k) === null) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
  }, { seed, storage });
  if (path.startsWith("/youtube")) await ctx.addInitScript(steady, seed); // 無作為に読む9件を毎回同じにする（上の固定だけでは順番がずれて、写しが効かない）
  const page = await ctx.newPage();
  page.blocked = blocked;
  if (now) await page.clock.setFixedTime(new Date(now));
  const was = { ...count }, until = Date.now() + 120e3;
  const check = () => {
    const why = [count.full > was.full && "本番へ読みに行ける件数の上限に達した", count.bad > was.bad && "データベースか受付が失敗を返した", count.old > was.old && "期限の切れた写ししか無かった"].filter(Boolean);
    if (why.length) throw new Error(`画面の中身が今の本番と違うおそれがあるので止めた（${why.join("・")}）。10分ほど待ってから、もう一度動かす`);
  };
  page.check = check; // 開いた後の操作で読んだ分も見る（撮った後に呼ぶ）
  await page.goto(PROD + path, { waitUntil: "domcontentloaded" }).catch((e) => { check(); throw e; });
  await wait(page, settle);
  // 写しが無い時は1件ずつ取りに行くので、届き終わるまで待つ（合わせて2分まで）
  while (await idle(until - Date.now())) {
    if (Date.now() > until) throw new Error("2分待ってもデータベースの読み取りが終わらないので止めた。少し待ってから、もう一度動かす");
    await wait(page, settle);
  }
  check();
  await page.evaluate(() => document.fonts.ready.then(() => 1));
  if (embed === "real" && !real && !TITLED.test(path)) await embedTitles(page);
  return page;
  } catch (e) { await ctx?.close().catch(() => {}); throw e; }
}

/** 本物の YouTube の枠の中の、動画の題名を見本の字にする（枠の形は変えない） */
export async function embedTitles(page) {
  for (const f of page.frames()) {
    if (!/youtube[^/]*\/embed/.test(f.url())) continue;
    await f.evaluate(() => {
      const long = document.title.replace(/ - YouTube$/, "");
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) {
        const t = w.currentNode, v = t.nodeValue.trim();
        if (/SCRIPT|STYLE/.test(t.parentElement.tagName) || !v || !long) continue;
        if (v === long || (long.startsWith(v) && v.length > 12)) t.nodeValue = "動画の題名";
      }
    }).catch(() => {});
  }
}

/** 代わりの部品の操作: player(page, "state", 1) で再生中、player(page, "time", 60) で時刻を動かす、player(page, "run", 1) で時刻を進める */
export const player = (page, what, v) => page.evaluate(([what, v]) => {
  const q = window.__players.at(-1);
  if (what === "state") q.state(v);
  if (what === "time") q.t = v;
  if (what === "run") { clearInterval(window.__run); window.__run = setInterval(() => { if (q.s === 1) q.t += 0.05 * v; }, 50); }
  if (what === "stop") clearInterval(window.__run);
}, [what, v]);
/** スマートフォンを横にした時の案内（src/components/PortraitOnly.tsx）の図。番号は付けない */
export const textBox = (page, text) => ({ first: () => ({ boundingBox: () => page.evaluate((text) => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) if (w.currentNode.nodeValue.includes(text)) {
    const r = document.createRange(); r.selectNodeContents(w.currentNode);
    const b = r.getBoundingClientRect();
    return { x: b.x, y: b.y, width: b.width, height: b.height };
  }
  return null;
}, text) }) });
export const sideways = (path, n, label) => ({
  views: ["l"],
  open: async ({ open }) => { const p = await open(path, { embed: "fake", settle: 1500 }); await p.getByTestId("portrait-only").waitFor({ timeout: 30000 }); await wait(p, 500); return p; },
  marks: [{ n, label, side: "bs", pad: 14, gap: 12, at: (p) => textBox(p, "スマホを縦に") }],
});
export const btn = (page, name) => page.locator("button:visible, a:visible", { hasText: name }).first();
