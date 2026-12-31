// 画面までの通しの確かめ。作り物の公式ページ → 集める係 → 手元の倉庫 → 組み立て済みの画面（dist/）。本物の倉庫へは1件も行かない。
//   VITE_SUPABASE_URL を届かない仮の住所にして npm run build してから:
//   node scripts/verify/station-feed/screen.mjs <絵の置き場> <pglite のフォルダ>
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';
import { boot, fresh, run, feed, db, name } from './harness.mjs';
import { GROUPS, DAY } from './fakeSite.mjs';

const out = process.argv[2];
const realFetch = globalThis.fetch;
await boot(); await fresh();
for (const j of ['hp', 'blog', 'diary']) { const r = await run(j); if (!r.ok) throw new Error(j + r.why); }
// 1件だけ、いま入った事にする（新着の印を見るため）
await db.query("update station_items set first_seen = now() where kind = 'ラジオ' or id = 'blog:solo:1'");
const ok = await feed();
await db.query("select station_stop('fc:n1')"); await db.query("select station_stop('youtube:stopvideo01')");
const stopped = await feed();
globalThis.fetch = realFetch;
const zero = { ...ok, items: [], accounts: [] };
const stale = { ...zero, sources: ok.sources.map((s) => ({ ...s, state: 'stale' })) };

const at = (d) => new Date(Date.now() + d * DAY).toISOString();
const members = Array.from({ length: 32 }, (_, i) => ({ name: name(i), group_name: GROUPS[i % 8], active: true, display_order: i, color: '#e91e63' }));
const fc = ['n1', 'n2'].map((n, i) => ({ id: i + 1, news_uid: n, type: 'apply_end', deadline_at: at(i + 0.5), created_at: at(-9), fc_news: { title: `見本の申し込み${n}`, detail_url: 'https://www.upfc.jp/x' } }));
const videos = ['stopvideo01', 'keepvideo01'].map((v) => ({ video_id: v, title: `#見本 動画${v}`, channel_name: '見本', published_at: at(-1), scraped_at: at(-1), description_short: '', group_tags: [] }));

const port = 4391 + (process.pid % 500);
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
const base = `http://127.0.0.1:${port}/`;
for (let i = 0; i < 60; i++) { try { if ((await fetch(base)).ok) break; } catch { await new Promise((r) => setTimeout(r, 250)); } }

const browser = await chromium.launch();
let bad = 0;
const check = (label, pass, got) => { if (!pass) bad++; console.log(`${pass ? '合' : '否'} ${label}${pass ? '' : ` → ${JSON.stringify(got)?.slice(0, 300)}`}`); };

async function scene(label, { q = '?feed=live', reply, w = 375, h = 667, oshi } , look) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce', serviceWorkers: 'block', timezoneId: 'Asia/Tokyo', locale: 'ja-JP' });
  if (oshi) await ctx.addInitScript((o) => localStorage.setItem('hut-station-oshi', JSON.stringify(o)), oshi);
  const asked = [], leaked = [], errors = [];
  await ctx.route((u) => !['127.0.0.1'].includes(u.hostname), (route) => {
    const u = new URL(route.request().url());
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (!u.hostname.endsWith('.supabase.co')) return route.abort();
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const p = u.pathname.replace('/rest/v1/', '');
    asked.push(p + u.search);
    if (u.hostname !== 'placeholder.supabase.co') leaked.push(u.href);
    if (p === 'rpc/station_feed') return reply === 404 ? route.fulfill({ status: 404, headers: cors, json: { code: 'PGRST202' } }) : route.fulfill({ headers: cors, json: reply });
    return route.fulfill({ headers: cors, json: { hello_members: members, fc_deadlines: fc, youtube_videos: videos }[p] ?? [] });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + q);
  await page.waitForSelector('.nb-board', { timeout: 15000 });
  await page.waitForTimeout(1500);
  const board = (l) => page.locator(`.nb-board[data-board="${l}"]`).getAttribute('aria-label');
  const open = async (l) => {
    const tab = page.locator(`#ly-sheet-tab-${l}`);
    if (await tab.count()) await tab.click();
    else await page.locator(`.nb-board[data-board="${l}"]`).evaluate((e) => e.click());
    await page.waitForSelector('#ly-sheet-panel');
    await page.waitForTimeout(400);
    return page.locator('#ly-sheet-panel').innerText();
  };
  const links = () => page.locator('#ly-sheet-panel a').evaluateAll((a) => a.map((x) => x.href));
  const wide = () => page.evaluate(() => { const p = document.querySelector('#ly-sheet-panel'); return p ? p.scrollWidth - p.clientWidth : 0; });
  const shot = (n) => out && page.screenshot({ path: `${out}/${n}.png` });
  try { await look({ page, board, open, links, wide, shot, asked }); } catch (e) { check(`${label}: 最後まで動く`, false, e.message); }
  check(`${label}: 画面の中のエラーと、外への漏れが無い`, !errors.length && !leaked.length, { errors, leaked });
  await ctx.close();
}

const oshi = { group: GROUPS[0], name: name(0) };
await Promise.all([
  scene('見本', { q: '' }, async ({ board, open, shot, asked }) => {
    check('見本: 見本の札が付き、本物の棚は読まない', /見本/.test(await board('media')) && !asked.some((a) => a.includes('station_feed')), asked);
    check('見本: 一覧に「見本です」', /見本です/.test(await open('sns')));
    await shot('mihon-sns');
  }),
  scene('本物の形', { reply: ok }, async ({ board, open, links, wide, shot }) => {
    const m = await board('media');
    check('本物: 見本の札が消え、件数と新着1件', !/見本/.test(m) && /新着1件/.test(m), m);
    await shot('live-top');
    const t = await open('media');
    check('本物: 放送局名とグループが出て、番組名は出ない', /テレビ東京・モーニング娘。/.test(t) && !/秘密/.test(t), t);
    check('本物: 雑誌は発売日だけ', /発売/.test(t) && /見本マガジン & 2月号/.test(t), t);
    check('本物: 断りの文がある', /間違いや抜け/.test(t));
    check('本物: 行が元のページへのリンク', (await links()).includes('https://www.tv-tokyo.co.jp/x/'));
    check('本物: 横にはみ出さない', (await wide()) <= 0, await wide());
    await shot('live-media');
    const f = await open('fc');
    check('本物: チケットに一般発売とキャンペーンが混ざる', /一般発売/.test(f) && /キャンペーン/.test(f) && /見本の申し込みn1/.test(f), f);
    await shot('live-fc');
    const y = await open('youtube');
    check('本物: YouTube の題名を変えない', /#見本 動画keepvideo01/.test(y), y);
    const s = await open('sns');
    check('本物: アメブロと日記と、アカウントの入口', /アメブロ/.test(s) && /リハーサル日記/.test(s) && /公式アカウント/.test(s) && !/ひみつ/.test(s), s);
    check('本物: SNS も横にはみ出さない', (await wide()) <= 0);
    await shot('live-sns');
  }),
  scene('推しを選んだ時 360', { reply: ok, w: 360, h: 640, oshi }, async ({ open, page, shot, wide }) => {
    const s = await open('sns');
    check('推し: その子のブログだけ', (s.match(/・アメブロ/g) ?? []).length === 1 && s.includes(oshi.name), s);
    check('推し: 個人のアカウントが入口に出る', new RegExp(`${oshi.name} Instagram`).test(s), s);
    const tabs = await page.locator('.ly-nametabs [role=tab]').allInnerTexts();
    check('推し: タブの並びはグループ全体→推し', /グループ全体/.test(tabs[0]) && tabs[1].includes(oshi.name), tabs);
    check('推し: 横にはみ出さない', (await wide()) <= 0);
    await shot('oshi-sns');
    const m = await open('media');
    check('推し: 名前の付いたラジオと、グループの物が出る', /ラジオ・/.test(m) && /テレビ東京/.test(m), m);
  }),
  scene('棚がまだ無い', { reply: 404 }, async ({ board, open, shot }) => {
    check('棚が無い: メディアは「失敗」、締切は出る', /読み込めませんでした/.test(await board('media')) && /2件/.test(await board('fc')), [await board('media'), await board('fc')]);
    check('棚が無い: 一覧にも理由', /読み込めませんでした/.test(await open('sns')));
    await shot('no-shelf');
  }),
  scene('空の返事', { reply: [] }, async ({ board }) => check('空の返事: 壊れず「失敗」', /読み込めませんでした/.test(await board('sns')), await board('sns'))),
  scene('止まっている', { reply: stale }, async ({ board }) => check('3日止まった: 古い情報を出さず「失敗」', /読み込めませんでした/.test(await board('media')), await board('media'))),
  scene('0件', { reply: zero }, async ({ open }) => { const t = await open('media'); check('0件: 何も無いと出る', /何もありません/.test(t), t); }),
  scene('止める', { reply: stopped }, async ({ open }) => {
    const f = await open('fc');
    check('止める: 締切の1件が消え、ほかは残る', !/申し込みn1/.test(f) && /申し込みn2/.test(f), f);
    const y = await open('youtube');
    check('止める: 動画の1件が消え、ほかは残る', !/stopvideo01/.test(y) && /keepvideo01/.test(y), y);
  }),
]);
await browser.close();
server.kill();
console.log(bad ? `否 ${bad}件` : '全部合');
process.exit(bad ? 1 : 0);
