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
const ticketsLost = { ...ok, items: ok.items.filter((i) => i.line === 'sns'), sources: ok.sources.map((s) => (s.key === 'hp' ? { ...s, state: 'stale' } : s)) };
const noBlog = { ...ok, items: ok.items.filter((i) => i.kind !== 'ブログ'), sources: ok.sources.map((s) => (s.key === 'blog' ? { ...s, state: 'stopped' } : s)) };
const lineOff = { ...ok, items: ok.items.filter((i) => i.line === 'sns'), sources: ok.sources.map((s) => (s.key === 'hp' ? { ...s, state: 'stopped' } : s)) };
const many = { ...ok, items: [...ok.items, ...Array.from({ length: 12 }, (_, i) => ({ ...ok.items.find((x) => x.kind === 'ブログ'), id: `blog:x:${i}`, groups: [GROUPS[0]] }))] };
const fcOff = { ...ok, stops: ['fc'] };
const quiet = { ...noBlog, items: noBlog.items.filter((i) => i.line !== 'sns') };
const zero = { ...ok, items: [], accounts: [] };
const stale = { ...zero, sources: ok.sources.map((s) => ({ ...s, state: 'stale' })) };

const at = (d) => new Date(Date.now() + d * DAY).toISOString();
const members = Array.from({ length: 32 }, (_, i) => ({ name: name(i), group_name: GROUPS[i % 8], active: true, display_order: i, color: '#e91e63' }));
const fc = ['n1', 'n2'].map((n, i) => ({ id: i + 1, news_uid: n, type: 'apply_end', deadline_at: at(i + 0.5), created_at: at(-9), fc_news: { title: `見本の申し込み${n}`, detail_url: 'https://www.upfc.jp/x' } }));
const videos = ['stopvideo01', 'keepvideo01'].map((v) => ({ video_id: v, title: `#見本 動画${v}`, channel_name: '見本', published_at: at(-1), scraped_at: at(-1), description_short: '', group_tags: [] }));

const port = 4391 + (process.pid % 500);
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--outDir', process.env.STATION_DIST || 'dist'], { stdio: 'ignore' });
const base = `http://127.0.0.1:${port}/`;
for (let i = 0; i < 60; i++) { try { if ((await fetch(base)).ok) break; } catch { await new Promise((r) => setTimeout(r, 250)); } }

const browser = await chromium.launch();
let bad = 0;
const check = (label, pass, got) => { if (!pass) bad++; console.log(`${pass ? '合' : '否'} ${label}${pass ? '' : ` → ${JSON.stringify(got)?.slice(0, 300)}`}`); };

async function scene(label, { q = '?feed=live', reply, late = 0, w = 375, h = 667, oshi, fcFail, tz = 'Asia/Tokyo' } , look) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce', serviceWorkers: 'block', timezoneId: tz, locale: 'ja-JP' });
  if (oshi) await ctx.addInitScript((o) => localStorage.setItem('hut-station-oshi', JSON.stringify(o)), oshi);
  const asked = [], leaked = [], errors = [];
  await ctx.route((u) => !['127.0.0.1'].includes(u.hostname), async (route) => {
    const u = new URL(route.request().url());
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (!u.hostname.endsWith('.supabase.co')) return route.abort();
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const p = u.pathname.replace('/rest/v1/', '');
    asked.push(p + u.search);
    if (u.hostname !== 'placeholder.supabase.co') leaked.push(u.href);
    if (p === 'rpc/station_feed' && late) await new Promise((r) => setTimeout(r, late));
    if (p === 'rpc/station_feed') return reply === 404 ? route.fulfill({ status: 404, headers: cors, json: { code: 'PGRST202' } }) : route.fulfill({ headers: cors, json: reply });
    if (p === 'fc_deadlines' && fcFail) return route.fulfill({ status: 500, headers: cors, json: {} });
    return route.fulfill({ headers: cors, json: { hello_members: members, fc_deadlines: fc, youtube_videos: videos }[p] ?? [] });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + q);
  await page.waitForSelector('.nb-board', { timeout: 15000 });
  await page.waitForTimeout(1500);
  // 返事が読めない時は1.5秒後に読み直すので、結果が出るまで待つ（わざと遅らせる場面は待たない）
  if (!late) await page.waitForFunction(() => !/読込中/.test(document.querySelector('.nb-board[data-board="media"]').getAttribute('aria-label')), null, { timeout: 15000 });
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
const jobs = [
  () => scene('見本', { q: '' }, async ({ board, open, shot, asked }) => {
    check('見本: 見本の札が付き、本物の棚は読まない', /見本/.test(await board('media')) && !asked.some((a) => a.includes('station_feed')), asked);
    check('見本: 一覧に「見本です」', /見本です/.test(await open('sns')));
    await shot('mihon-sns');
  }),
  () => scene('本物の形', { reply: ok }, async ({ board, open, links, wide, shot }) => {
    const m = await board('media');
    check('本物: 見本の札が消え、件数と新着1件', !/見本/.test(m) && /新着1件/.test(m), m);
    await shot('live-top');
    const t = await open('media');
    check('本物: 放送局名とグループが出て、番組名は出ない', /テレビ東京・モーニング娘。/.test(t) && !/秘密/.test(t), t);
    check('本物: 雑誌は発売日だけ', /発売/.test(t) && /モーニング娘。・見本マガジン & 2月号/.test(t), t);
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
    check('本物: 行き先の言葉が、行き先に合う', /くわしいページへ/.test(t) && /公式の予定表へ/.test(t) && /ブログを読む/.test(s) && /日記を読む/.test(s), [t, s]);
    await shot('live-sns');
  }),
  () => scene('推しを選んだ時 360', { reply: ok, w: 360, h: 640, oshi }, async ({ open, page, shot, wide }) => {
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
  () => scene('棚がまだ無い', { reply: 404 }, async ({ board, open, shot }) => {
    check('棚が無い: メディアは「失敗」、締切は出る', /読み込めませんでした/.test(await board('media')) && /2件/.test(await board('fc')), [await board('media'), await board('fc')]);
    check('棚が無い: 一覧にも理由', /読み込めませんでした/.test(await open('sns')));
    check('棚が無い: チケットに、公式分が読めていないと出る', /いま読み込めていません/.test(await open('fc')));
    await shot('no-shelf');
  }),
  () => scene('空の返事', { reply: [] }, async ({ board }) => check('空の返事: 壊れず「失敗」', /読み込めませんでした/.test(await board('sns')), await board('sns'))),
  () => scene('止まっている', { reply: stale }, async ({ board }) => check('3日止まった: 古い情報を出さず「失敗」', /集められていません/.test(await board('media')), await board('media'))),
  () => scene('止めた印が遅れて届く', { reply: stopped, late: 7000 }, async ({ board, open, page }) => {
    await page.waitForTimeout(3500);
    check('遅れ: 印を待たずに締切を先に出す', /2件/.test(await board('fc')), await board('fc'));
    await page.waitForTimeout(4000);
    const f = await open('fc');
    check('遅れ: 印が届いたら、止めた締切がその場で消える', !/申し込みn1/.test(f) && /申し込みn2/.test(f), f);
    check('遅れ: 止めた動画も消える', !/stopvideo01/.test(await open('youtube')));
  }),
  () => scene('公式だけ止まっている', { reply: ticketsLost }, async ({ open, links, board }) => {
    check('公式だけ止まる: チケットに、集められていないと出る', /一般発売・配信・キャンペーンの新しい情報を集められていません/.test(await open('fc')));
    const m = await open('media');
    check('公式だけ止まる: 発車案内も、読み直しをすすめない', /集められていません/.test(await board('media')) && !/再読み込み/.test(await board('media')), await board('media'));
    check('公式だけ止まる: 公式の予定表へ行ける', (await links()).includes('https://helloproject.com/schedule/'));
    check('公式だけ止まる: 読み直しをすすめず、公式のページへ案内する', /新しい情報を集められていません/.test(m), m);
  }),
  () => scene('アメブロを止めている', { reply: noBlog, w: 360, h: 640 }, async ({ open, shot }) => {
    const t = await open('sns');
    check('アメブロを止める: 説明が日記だけになり、入口は残る', /研修生のリハーサル日記の、直近2週間分です/.test(t) && !/いま読み込めて/.test(t) && /公式アカウント/.test(t), t);
    await shot('no-blog');
  }),
  () => scene('公式を止めている', { reply: lineOff }, async ({ open, board, page }) => {
    check('公式を止める: 発車案内も「表示を止めています」', /表示を止めています/.test(await board('media')) && !/0件/.test(await board('media')), await board('media'));
    check('公式を止める: 数字の0を出さない', (await page.locator('.nb-board[data-board="media"] .nb-count').innerText()).trim() === '');
    await open('media');
    check('公式を止める: 札は「停止中」', /停止中/.test(await page.locator('#ly-sheet-tab-media').innerText()) && !/0/.test(await page.locator('#ly-sheet-tab-media').innerText()));
    check('公式を止める: 「いまは表示を止めています」', /いまは表示を止めています/.test(await open('media')));
    const t = await open('fc');
    check('公式を止める: チケットの説明が締切だけになる', /通販の締切です/.test(t) && !/一般発売/.test(t), t);
  }),
  () => scene('読み込みを待つ読み上げ', { reply: many, late: 5000, oshi, w: 360, h: 640 }, async ({ open, page }) => {
    await open('media');
    const say = () => page.locator('#ly-sheet-panel [role=status]').innerText();
    check('読み上げ: 待つ間は黙る', (await say()).trim() === '');
    await page.waitForTimeout(4500);
    check('読み上げ: 届いたら件数を1回言う', /メディア \d+件/.test(await say()), await say());
    await page.locator('#ly-sheet-tab-sns').click();
    await page.locator('.ly-nametabs [role=tab]').first().click();
    await page.waitForTimeout(400);
    const rows = page.locator('#ly-sheet-panel a.st-full-row');
    await rows.last().focus();
    let hid = 0;
    for (let i = await rows.count(); i > 1; i--) {
      await page.keyboard.press('Shift+Tab');
      hid += await page.evaluate(() => document.activeElement.matches('.st-full-row') && document.activeElement.getBoundingClientRect().top < document.querySelector('.ly-nametabs').getBoundingClientRect().bottom - 1 ? 1 : 0);
    }
    check('キーボード: 上へ戻っても、行が名前タブの裏に入らない', (await rows.count()) > 5 && hid === 0, [await rows.count(), hid]);
    check('入口: どれも44px以上', await page.locator('.ly-accounts a').evaluateAll((a) => a.length > 0 && a.every((x) => x.getBoundingClientRect().width >= 44 && x.getBoundingClientRect().height >= 44)));
  }),
  () => scene('締切だけ失敗', { reply: ok, fcFail: true }, async ({ open, board }) => {
    const t = await open('fc');
    check('締切だけ失敗: 公式の分は出て、足りない事も書く', /一般発売/.test(t) && /ファンクラブの締切は、いま読み込めていません/.test(t) && !/申し込みn/.test(t), t);
    check('締切だけ失敗: 発車案内も失敗にならない', /[1-9]件/.test(await board('fc')), await board('fc'));
  }),
  () => scene('締切だけ止める', { reply: fcOff }, async ({ open, board }) => {
    const t = await open('fc');
    check('締切だけ止める: 公式の分は残り、説明も公式の分だけ', /一般発売・配信・キャンペーンの日です/.test(t) && !/申し込みn/.test(t) && !/表示を止めて/.test(await board('fc')), [t, await board('fc')]);
  }),
  () => scene('読んでいる途中に届く', { reply: ok, late: 8000 }, async ({ page, shot }) => {
    await page.waitForTimeout(3800);
    await page.locator('.nb-board[data-board="fc"]').evaluate((e) => e.click());
    await page.waitForSelector('.ly-late');
    await page.waitForTimeout(500);
    const tops = () => page.locator('#ly-sheet-panel .st-full-row').evaluateAll((a) => a.map((x) => Math.round(x.getBoundingClientRect().top)));
    const before = await tops();
    check('途中: 待つ間は読込中と書く', /読込中です/.test(await page.locator('.ly-late').innerText()));
    await page.waitForSelector('.ly-late button', { timeout: 9000 });
    check('途中: 届いても行が動かない', before.length === 2 && JSON.stringify(before) === JSON.stringify(await tops()), [before, await tops()]);
    await shot('late');
    const seen = () => page.evaluate(() => localStorage.getItem('hut-station-seen') ?? '');
    const s0 = await seen();
    await page.locator('.ly-late button').click();
    await page.waitForTimeout(400);
    check('途中: 押すと足される', (await tops()).length > 2 && !(await page.locator('.ly-late').count()));
    check('途中: 足すまでは「見た」にしない', s0 !== (await seen()), [s0, await seen()]);
  }),
  () => scene('海外の時計', { reply: ok, tz: 'America/Los_Angeles' }, async ({ open }) => {
    const jst = new Date(Date.parse(ok.items.find((i) => i.kind === '雑誌').at) + 9 * 3600000);
    const want = `${jst.getUTCMonth() + 1}/${jst.getUTCDate()}(`;
    const t = await open('media');
    check('海外の時計: 雑誌の発売日が日本の日付のまま', t.includes(want), [want, t]);
  }),
  () => scene('日記はグループ全体だけにある', { reply: noBlog, oshi }, async ({ open }) => {
    const t = await open('sns');
    check('推しだけ0件: 入口の上に断りが出る', !/日記を読む/.test(t) && /公式アカウント/.test(t) && /機械で集めた情報なので/.test(t), t);
  }),
  () => scene('アメブロを止め、日記も無い', { reply: quiet, oshi, w: 360, h: 640 }, async ({ open, page, shot }) => {
    const t = await open('sns');
    check('日記も無い: 行き止まりへ案内せず、断りは出る', /アメブロの新着は、いまは出していません。下の「公式アカウント」から/.test(t) && !/グループ全体」も見て/.test(t) && /機械で集めた情報なので/.test(t), t);
    await shot('quiet-sns');
    await page.keyboard.press('Escape');
  }),
  () => scene('推しに当たる物が無いまま届く', { reply: ok, late: 8000, oshi: { group: GROUPS[7], name: name(31) } }, async ({ page }) => {
    await page.waitForTimeout(3800);
    await page.locator('.nb-board[data-board="fc"]').evaluate((e) => e.click());
    await page.waitForSelector('#ly-sheet-panel');
    await page.waitForTimeout(6000);
    const t = await page.locator('#ly-sheet-panel').innerText();
    check('推しに当たる物が無い: 「いまありません」を重ねず、グループ全体へ案内する', /の名前が入った情報は/.test(t) && !/いまありません/.test(t) && !(await page.locator('.ly-late').count()), t);
  }),
  () => scene('0件', { reply: zero }, async ({ open }) => { const t = await open('media'); check('0件: 何も無いと出る', /何もありません/.test(t), t); }),
  () => scene('止める', { reply: stopped }, async ({ open }) => {
    const f = await open('fc');
    check('止める: 締切の1件が消え、ほかは残る', !/申し込みn1/.test(f) && /申し込みn2/.test(f), f);
    const y = await open('youtube');
    check('止める: 動画の1件が消え、ほかは残る', !/stopvideo01/.test(y) && /keepvideo01/.test(y), y);
  }),
];
await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await jobs.shift()(); }));
await browser.close();
server.kill();
console.log(bad ? `否 ${bad}件` : '全部合');
process.exit(bad ? 1 : 0);
