// 機械の検査（手元の関所と GitHub 側の検査で、同じこの1本を回す）。
//   node scripts/check.mjs            … 全部（型の検査 → 組み立て → 主要な画面を開く → 見た目の崩れ）
//   node scripts/check.mjs --no-pages … 画面を開く所を飛ばす（急ぎの確かめ用。関所と GitHub 側は使わない）
// 終了コード: 0 = 合 ／ 1 = 否（理由を最後にまとめて出す）
//
// 倉庫（データベース）には1件も行かない作り:
// - 組み立ては、倉庫の住所に「placeholder.supabase.co」という届かない仮の住所を入れて行う（.env より優先される）。
//   画面を閉じる瞬間の送信（sendBeacon）なども、本物の倉庫には届かない。
// - 画面を開く時は、倉庫あての読み書きと /api/ あての送信を、ブラウザの中で空の返事にして止める。
// - 止めきれずに外へ出た倉庫あての送信が1件でもあれば「否」にする。
// このため dist/ は仮の住所で組み立てた物になる。本物の住所の dist/ が要る時は、npm run build をやり直す。
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NO_PAGES = process.argv.includes('--no-pages');
const isWin = process.platform === 'win32';

// 主要な画面（src/App.tsx の ROUTES の入口）。足した道具はここにも足す
const PAGES = ['/', '/youtube', '/fc-ticket', '/the-ballad', '/hi-tension', '/hai-to-diamond', '/arigato-beat', '/crossword', '/news', '/privacy', '/terms', '/?an=1', '/?an=3', '/?an=4', '/?an=5'];
const VIEWPORTS = [
  { name: 'スマホ', width: 390, height: 844 },
  { name: 'パソコン', width: 1280, height: 800 },
  // 低い画面: 中身が届いた後に置き場所を決めて画面ごと消えた事がある形だけ、届くまで待って見る
  { name: '低い縦', width: 360, height: 320, pages: ['/?an=5'], wait: 5000, need: '.nb-board' },
  { name: '低い横', width: 568, height: 232, pages: ['/?an=5'], wait: 5000, need: '.nb-board' },
];
const STUB_DB = 'https://placeholder.supabase.co';

const failures = [];
const t0 = Date.now();
const say = (s) => console.log(s);

function run(label, cmd, args, extraEnv = {}) {
  return new Promise((resolve) => {
    say(`\n== ${label}: ${cmd} ${args.join(' ')}`);
    const child = spawn(cmd, args, {
      cwd: ROOT,
      shell: isWin,
      env: { ...process.env, ...extraEnv, FORCE_COLOR: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let tail = '';
    const keep = (d) => { const s = d.toString(); process.stdout.write(s); tail = (tail + s).slice(-6000); };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('close', (code) => {
      if (code !== 0) failures.push(`${label}が落ちた（終了コード ${code}）。出力の終わり:\n${tail.trim().split('\n').slice(-40).join('\n')}`);
      resolve(code === 0);
    });
    child.on('error', (e) => { failures.push(`${label}を起こせなかった: ${e.message}`); resolve(false); });
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

async function waitFor(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const r = await fetch(url); if (r.ok) return true; } catch { /* まだ */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

async function checkPages() {
  say('\n== 主要な画面を開く・見た目の崩れ');
  let chromium;
  try { ({ chromium } = await import('@playwright/test')); } catch (e) {
    failures.push('画面を開く道具（@playwright/test）が読めない。npm ci が要る: ' + e.message);
    return;
  }
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const server = spawn(process.execPath, [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, FORCE_COLOR: '0' },
  });
  let serverLog = '';
  server.stdout.on('data', (d) => { serverLog = (serverLog + d).slice(-2000); });
  server.stderr.on('data', (d) => { serverLog = (serverLog + d).slice(-2000); });
  let browser;
  try {
    if (!(await waitFor(base + '/', 30000))) { failures.push('確かめ用の画面の配り役（vite preview）が立ち上がらなかった:\n' + serverLog); return; }
    try { browser = await chromium.launch(); } catch (e) {
      failures.push('ブラウザを起こせなかった（npx playwright install chromium が要るかもしれない）: ' + String(e.message).split('\n')[0]);
      return;
    }
    const escaped = [];
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      // 倉庫あて・/api/ あては、ここで空の返事にして止める（本物へは行かない）
      await context.route((url) => url.hostname.endsWith('.supabase.co'), (route) => {
        const req = route.request();
        const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: '[]' });
      });
      await context.route((url) => url.origin === base && url.pathname.startsWith('/api/'), (route) =>
        route.fulfill({ status: 503, headers: { 'content-type': 'application/json' }, body: '{"error":"check"}' }));
      context.on('request', (req) => {
        try {
          const u = new URL(req.url());
          if (u.hostname.endsWith('.supabase.co') && u.origin !== STUB_DB) escaped.push(req.url());
        } catch { /* 読めない住所は見ない */ }
      });
      for (const p of vp.pages ?? PAGES) {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e.message).split('\n')[0]));
        const where = `${p}（${vp.name} ${vp.width}px）`;
        try {
          const res = await page.goto(base + p, { waitUntil: 'load', timeout: 30000 });
          if (!res || res.status() >= 400) failures.push(`${where}: 開くと ${res ? res.status() : '返事なし'} が返った`);
          await page.waitForTimeout(vp.wait ?? 1500);
          const m = await page.evaluate((need) => {
            const root = document.getElementById('root');
            const doc = document.documentElement;
            return {
              text: (root?.innerText || '').trim().length,
              scrollW: doc.scrollWidth,
              innerW: window.innerWidth,
              missing: !!need && !document.querySelector(need),
            };
          }, vp.need);
          if (m.text === 0) failures.push(`${where}: 画面に文字が1つも出ていない（真っ白）`);
          if (m.missing) failures.push(`${where}: 出ているはずの物（${vp.need}）が消えている`);
          if (m.scrollW > m.innerW + 1) failures.push(`${where}: 横にはみ出している（中身の幅 ${m.scrollW}px ＞ 画面の幅 ${m.innerW}px）`);
          for (const e of errors) failures.push(`${where}: 画面の中でエラー: ${e}`);
          say(`  ${errors.length || m.text === 0 || m.missing || m.scrollW > m.innerW + 1 ? '否' : '合'} ${where}`);
        } catch (e) {
          failures.push(`${where}: 開けなかった: ${String(e.message).split('\n')[0]}`);
        }
        await page.close();
      }
      await context.close();
    }
    if (escaped.length) failures.push(`倉庫あての送信が止めきれずに外へ出た（${escaped.length} 件。例: ${escaped[0].slice(0, 120)}）`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.kill();
  }
}

// ---- 本体
if (!existsSync(path.join(ROOT, 'node_modules'))) {
  failures.push('node_modules が無い。リポジトリの頭で npm ci を流してから、もう一度検査する');
} else {
  const stubEnv = { VITE_SUPABASE_URL: STUB_DB, VITE_SUPABASE_ANON_KEY: 'placeholder-anon-key-for-check' };
  const typesOk = await run('型の検査', 'npx', ['tsc', '-b'], stubEnv);
  const buildOk = typesOk && (await run('組み立て', 'npm', ['run', 'build'], stubEnv));
  if (buildOk && !NO_PAGES) await checkPages();
}

const secs = Math.round((Date.now() - t0) / 1000);
if (failures.length) {
  console.log(`\n[check] 否（${secs}秒）。落ちた理由 ${failures.length} 件:`);
  failures.forEach((f, i) => console.log(`${i + 1}. ${f}`));
  process.exit(1);
}
console.log(`\n[check] 合（${secs}秒）: 型の検査・組み立て${NO_PAGES ? '' : `・主要な画面 ${VIEWPORTS.reduce((n, v) => n + (v.pages ?? PAGES).length, 0)} 通りを開いて、真っ白・エラー・横のはみ出しなし`}`);
