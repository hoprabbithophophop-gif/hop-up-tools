// 各ページの「画面に出ている文字」を写し取り、prerender/snapshots.json に記録する（手元で回す。組み立ての時には回さない）。
//
// 使い方: npm run prerender:snapshot（本番と同じ条件で組み立ててから写す。中身は package.json）
//   --check  を付けると、記録は書き換えず、今の画面と記録がずれていないかだけを見る（ずれていたら失敗で終わる）
//
// 写し取る時は、このサイト自身（手元の確認用サーバー）以外への通信を全部止める。
// だから、データベース（Supabase）から読む物・YouTube から取った物・みんなが作った問題は写らない。
// 写るのは、ページ自身が持っている見出し・説明・ボタンの文字と、リポジトリの中のデータ（お知らせなど）だけ。
//   - YouTube から取った題名を残すと、消えた動画が残り、広告を外した手当て（Hop 決定 2026-11-29）にも逆らう
//   - みんなが作った問題名・作者名を残すと、非表示や削除が反映されない
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { ROOT, staticRoutes, sourceHash, SOURCE_HASH_KEY } from "./routes.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const CHECK = process.argv.includes("--check");
const PORT = 4318;
// 同時に開くページの枚数。増やすと速いが、パソコンが混んで失敗の画面が出やすくなる（測り比べる時は --jobs=2 のように変えられる）
const JOBS = Number(process.argv.find((a) => a.startsWith("--jobs="))?.slice(7) ?? 6);
if (!Number.isInteger(JOBS) || JOBS < 1) throw new Error("--jobs= には1以上の整数を書く");
const ORIGIN = `http://127.0.0.1:${PORT}`;
const OUT = join(ROOT, "prerender", "snapshots.json");
// 実在しない住所（「ページが見つかりません」の画面を写すため）
export const NOT_FOUND_KEY = "__not_found__";

// 写し取る時の時刻。今がハイ！テンションのスペシャル回の期間中なら、その終わりの1分後にずらす
// （期間限定の文が、最初から入れておく本文に残らないようにする）
function captureTime() {
  const src = readFileSync(join(ROOT, "src", "pages", "hi-tension", "events.ts"), "utf8");
  const spans = [...src.matchAll(/start:\s*"([^"]+)"[\s\S]*?end:\s*"([^"]+)"/g)].map((m) => [Date.parse(m[1]), Date.parse(m[2])]);
  let t = Date.now();
  for (let moved = true; moved; ) {
    moved = false;
    for (const [s, e] of spans) if (s <= t && t < e) { t = e + 60_000; moved = true; }
  }
  return t;
}

function routesToCapture() {
  const news = JSON.parse(readFileSync(join(ROOT, "src", "data", "news.json"), "utf8"));
  return [...staticRoutes(), ...news.map((n) => `/news/${n.id}`), NOT_FOUND_KEY];
}

// ページの中で動かす: 画面に見えている文字を、意味のある形（見出し・段落・一覧・リンク）だけ残した HTML にする
function extract() {
  const root = document.getElementById("root");
  const KEEP = new Set(["H1", "H2", "H3", "H4", "H5", "H6", "P", "UL", "OL", "LI", "A", "STRONG", "EM", "B", "SMALL", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "DL", "DT", "DD", "BLOCKQUOTE", "BR"]);
  const DROP = new Set(["SCRIPT", "STYLE", "SVG", "CANVAS", "IFRAME", "VIDEO", "AUDIO", "NOSCRIPT", "INPUT", "SELECT", "TEXTAREA", "IMG", "PICTURE", "TEMPLATE", "OBJECT"]);
  const WAITING = /^(Loading\.{3}|(フォント)?読み込み中[.…]*|準備に少し時間がかかっています|焼き中? [\d.]+秒)$/;
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const shown = (el) => {
    if (el.closest("[aria-hidden='true'], .page-wave, .material-symbols-outlined, [hidden]")) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
    return true;
  };
  const walk = (node) => {
    if (node.nodeType === 3) return esc(node.nodeValue.replace(/\u2060/g, "").replace(/\s+/g, " "));
    if (node.nodeType !== 1) return "";
    const el = node;
    if (DROP.has(el.tagName) || !shown(el)) return "";
    // 説明のページの図（画面の写し）は、上に重ねた短い字の代わりに、読み上げ用の説明文を写す
    if (el.dataset.textN) return `（図の${esc(el.dataset.textN)}）`;
    if (el.classList.contains("sh-pic")) return `<p>${esc(el.getAttribute("aria-label"))}</p>`;
    // 読み込みを待つ間だけ出る字は写さない（データを止めて写すので、実際より長く出ている）
    if (WAITING.test(el.textContent.trim()) && !el.querySelector("a, h1, h2, h3")) return "";
    let inner = "";
    for (const c of el.childNodes) inner += walk(c);
    if (el.tagName === "BR") return "<br>";
    // 字の無いアイコンだけのリンクは、機械向けの名前（aria-label）を字として残す（トップの下の5つなど）
    if (!inner.trim() && el.tagName === "A" && el.getAttribute("href") && el.getAttribute("aria-label")) {
      return `<a href="${esc(el.getAttribute("href"))}">${esc(el.getAttribute("aria-label"))}</a>`;
    }
    if (!inner.trim()) return "";
    if (KEEP.has(el.tagName)) {
      const tag = el.tagName.toLowerCase();
      if (tag === "a") {
        const href = el.getAttribute("href");
        return href ? `<a href="${esc(href)}">${inner.trim()}</a>` : inner;
      }
      // 見出しの目印（id）は残す。プログラムが動かない時も、ページの中の案内（#play-count）で飛べるように
      const id = /^h\d$/.test(tag) && el.id ? ` id="${esc(el.id)}"` : "";
      return `<${tag}${id}>${inner.trim()}</${tag}>`;
    }
    // ほかの入れ物は外す。かたまりの物（div など）は、中身を1つの段に入れて区切りを残す
    const block = /^(block|flex|grid|list-item|table)/.test(getComputedStyle(el).display);
    if (block) {
      const t = inner.trim();
      return /^<(h\d|p|ul|ol|div|table|dl|blockquote)\b/.test(t) ? t : `<div>${t}</div>`;
    }
    return inner;
  };
  return { title: document.title, html: walk(root).replace(/(<div><\/div>)+/g, "").trim() };
}

// 写し取り専用の組み立て置き場（本番の出来上がり dist には触らない）
const SNAP_DIST = join(ROOT, "node_modules", ".prerender-dist");
const VITE = join(ROOT, "node_modules", "vite", "bin", "vite.js");

async function main() {
  // 本番と同じ条件で組み立てる: 版番号を出さない（CF_PAGES_BRANCH=main）。
  // データベースの住所はつながらない仮の物にする（どのみち問い合わせは待たせたままで、中身は写さない。.env は読まない）
  const built = spawnSync(process.execPath, [VITE, "build", "--outDir", SNAP_DIST, "--emptyOutDir", "--logLevel", "error"], {
    cwd: ROOT, stdio: "inherit",
    env: { ...process.env, CF_PAGES_BRANCH: "main", VITE_SUPABASE_URL: "https://prerender.invalid", VITE_SUPABASE_ANON_KEY: "prerender-dummy" },
  });
  if (built.status !== 0) throw new Error("写し取り用の組み立てに失敗");
  const server = spawn(process.execPath, [VITE, "preview", "--outDir", SNAP_DIST, "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
  try {
    for (let i = 0; i < 50; i++) {
      try { if ((await fetch(ORIGIN)).ok) break; } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    const CAPTURE_TIME = captureTime();
    console.log(`写し取る時の時刻: ${new Date(CAPTURE_TIME).toISOString()}`);
    const browser = await chromium.launch();
    const result = { [SOURCE_HASH_KEY]: sourceHash() };
    const captured = {}, tries = {};
    const routes = routesToCapture(), queue = [...routes], again = [];
    const capture = async (route) => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", locale: "ja-JP" });
      // このサイト以外への通信は止める（データベース・YouTube・広告・字の形など）。
      // データの問い合わせ（fetch・xhr）は、断るとエラーの画面が写るので、返事をしないまま待たせる（データが届く前の画面が写る）。
      // 字の形・広告・計測などの読み込みは、待たせるとページ自体が開かないので、空の返事を返す
      await ctx.route("**/*", (r) => {
        const req = r.request();
        if (req.url().startsWith(ORIGIN)) return r.continue();
        // YouTube の再生機は読み込ませる（灰toダイヤモンドなど、再生機の支度が済むまで入口を出さないページがあるため）。
        // 再生機の中（iframe）の字は写し取りで捨てるので、動画の題名は入らない
        if (/^https:\/\/([a-z0-9-]+\.)*(youtube\.com|youtube-nocookie\.com|ytimg\.com|googlevideo\.com)\//.test(req.url()) && req.resourceType() !== "fetch" && req.resourceType() !== "xhr") return r.continue();
        const type = req.resourceType();
        if (type === "fetch" || type === "xhr" || type === "websocket" || type === "eventsource") return; // 待たせる
        if (type === "stylesheet") return r.fulfill({ status: 200, contentType: "text/css", body: "" });
        if (type === "script") return r.fulfill({ status: 200, contentType: "text/javascript", body: "" });
        return r.abort();
      });
      await ctx.clock.setSystemTime(CAPTURE_TIME);
      const page = await ctx.newPage();
      const path = route === NOT_FOUND_KEY ? "/this-page-does-not-exist-prerender" : route;
      await page.goto(ORIGIN + path, { waitUntil: "domcontentloaded" });
      // 読み込み待ちの上限（5秒、App.tsx の DATA_WAIT_CAP_MS）を越えるまで待ってから写す
      await page.waitForTimeout(7000);
      // 支度に時間のかかるページ（灰toダイヤモンドの💎の絵の焼き上げなど）は、待ちの字が消えるまで最長30秒待つ
      await page.waitForFunction(() => !/準備に少し時間がかかっています|焼き中 /.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(1000);
      const shot = await page.evaluate(extract);
      await ctx.close();
      // 動画がつながらなかった時の失敗の画面は写さない（2026-12-12 に灰toダイヤモンドで写ってしまった）。3回までやり直し、だめなら失敗で終わる
      // 説明のページは、図の番号が1つも写らない時も失敗とみなす（状態表の食い違いなどで画面がエラーになった時に、エラーの字を本文にしないため）
      if (/読み込めませんでした|もう一度お試しください|予期しないエラー/.test(shot.html) || (route.endsWith("/about") && !shot.html.includes("（図の1）"))) {
        tries[route] = (tries[route] ?? 0) + 1;
        if (tries[route] >= 3) throw new Error(`${route}: 失敗の画面しか写せない。通信を確かめて、もう一度回す（記録は書き換えていない）`);
        console.log(`${route}  失敗の画面だったので、後で写し直す`); again.push(route); return;
      }
      captured[route] = shot;
      console.log(`${route}  ${shot.html.length}字  「${shot.title}」`);
    };
    // JOBS 枚ずつ同時に撮る。失敗の画面だったページは、全部済んで空いてから1枚ずつ写し直す
    await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) await capture(queue.shift()); }));
    while (again.length) await capture(again.shift());
    // 撮り終わる順はばらつくので、記録は住所の順に並べ直す
    for (const route of routes) result[route] = captured[route];
    await browser.close();
    if (CHECK) {
      const old = JSON.parse(readFileSync(OUT, "utf8"));
      const diff = Object.keys({ ...old, ...result }).filter((k) => JSON.stringify(old[k]) !== JSON.stringify(result[k]));
      if (diff.length) {
        console.error(`記録とずれているページ: ${diff.join(", ")}（node scripts/prerender/snapshot.mjs で写し直す）`);
        process.exitCode = 1;
      } else console.log("記録と今の画面は一致");
    } else {
      mkdirSync(join(ROOT, "prerender"), { recursive: true });
      writeFileSync(OUT, JSON.stringify(result, null, 2) + "\n");
      console.log(`書いた: ${OUT}`);
    }
  } finally {
    server.kill();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
