// 集める係の通しの試し。作り物の公式ページ → 集める係 → 手元の小さな倉庫 → 画面が読む返事。外へは1件も出ない。
//   node --test scripts/verify/station-feed/collect.test.mjs <@electric-sql/pglite を入れたフォルダ>
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { GROUPS, SLUGS, person, site, iso, DAY } from './fakeSite.mjs';

const lib = (p) => import(new URL(`node_modules/@electric-sql/pglite/dist/${p}`, pathToFileURL(`${process.argv.at(-1)}/`)).href);
const { PGlite } = await lib('index.js');
const { pgcrypto } = await lib('contrib/pgcrypto.js');
const sql = (f) => readFileSync(new URL(`../../../supabase/migrations/${f}`, import.meta.url), 'utf8');

let db, handle, pages, status, calls, told, KEY;
const KEYQ = "select key from station_keys where name='collect'";
const name = (i) => person(i).replace(' ', '');

async function fakeRest(url, init) {
  const p = new URL(url).pathname.replace('/rest/v1/', '');
  const reply = (v) => new Response(JSON.stringify(v ?? null), { status: 200 });
  if (p === 'hello_members') return reply(Array.from({ length: 32 }, (_, i) => ({ name: name(i), group_name: GROUPS[i % 8] })));
  if (p === 'station_keys') return reply((await db.query(KEYQ)).rows);
  if (p === 'station_accounts') return reply((await db.query("select account, group_name, owner from station_accounts where service='blog' and group_name is not null order by account")).rows);
  const fn = /^rpc\/(\w+)$/.exec(p)?.[1];
  assert.ok(fn, `知らない読み書き: ${p}`);
  const a = JSON.parse(init.body);
  const names = Object.keys(a);
  const list = names.map((n, i) => `${n} => $${i + 1}${/rows|prune|accounts|shape/.test(n) ? '::jsonb' : ''}`).join(',');
  try {
    const r = await db.query(`select ${fn}(${list}) as v`, names.map((n) => (a[n] && typeof a[n] === 'object' ? JSON.stringify(a[n]) : a[n])));
    return reply(r.rows[0]?.v);
  } catch (e) {
    return new Response(JSON.stringify({ message: e.message }), { status: 400 });
  }
}

before(async () => {
  const settings = { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'dummy', STATION_GAP_MS: '1', DISCORD_WEBHOOK_URL: 'https://discord.test/h' };
  globalThis.Deno = { env: new Map(Object.entries(settings)), serve: () => {} };
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith('https://db.test/')) return fakeRest(url, init);
    if (url.startsWith('https://discord.test/')) { told.push(JSON.parse(init.body).content); return new Response(''); }
    calls.push(url);
    if (status[url]) return new Response('', { status: status[url] });
    return url in pages ? new Response(pages[url]) : new Response('', { status: 404 });
  };
  ({ handle } = await import('../../../supabase/functions/station-collect/index.ts'));
});
beforeEach(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec('create schema extensions; create extension pgcrypto schema extensions; create role anon; create role authenticated; create role service_role;');
  await db.exec(sql('20270101010000_station_feed.sql'));
  KEY = (await db.query(KEYQ)).rows[0].key;
  pages = site(); status = {}; calls = []; told = [];
});
const run = async (job, q = '', key = KEY) => {
  const r = await handle(new Request(`https://f.test/?job=${job}${q}`, { method: 'POST', headers: { 'x-station-key': key } }));
  return { code: r.status, ...(await r.json()) };
};
const feed = async () => (await db.query('select station_feed() v')).rows[0].v;
const schedKey = () => Object.keys(pages).find((u) => /_schedules/.test(u));

test('公式 → 棚 → 画面の返事。残すのは名前・日付・リンクだけ', async () => {
  const r = await run('hp');
  assert.equal(r.ok, true, JSON.stringify(r));
  const f = await feed();
  const by = (k) => f.items.filter((i) => i.kind === k);
  assert.equal(by('テレビ').length, 1, '毎週の番組は次の1回だけ');
  assert.equal(by('テレビ')[0].name, 'テレビ東京');
  assert.equal(by('ラジオ')[0].name, 'ラジオ');
  assert.deepEqual(by('ラジオ')[0].members, [name(0)]);
  assert.equal(by('雑誌')[0].name, '見本マガジン & 2月号');
  assert.equal(by('雑誌')[0].all_day, true, '今日の発売は1日中出る');
  assert.equal(by('雑誌')[0].url, 'https://helloproject.com/schedule/');
  assert.deepEqual(by('一般発売')[0].groups, [], '全グループの物はハロプロ全体');
  assert.equal(by('一般発売')[0].url, 'https://helloproject.com/news/1/');
  assert.equal(by('キャンペーン').length, 1);
  assert.ok(by('キャンペーン')[0].url.startsWith('https://helloproject.com/'), '危ない住所は使わない');
  assert.deepEqual(r.shape.unknown_kind, ['NEWKIND']);
  assert.ok(!/秘密|写しては/.test(JSON.stringify(f) + JSON.stringify(r)), '番組名と本文は残らない');
  assert.ok(f.items.every((i) => Date.parse(i.first_seen) < Date.now() - 6 * DAY), '初回は新着にしない');
  assert.equal(f.accounts.length, 19);
  assert.equal(f.accounts.find((a) => a.account === 'solo').owner, name(0));
});
test('2回目: 新しい物だけが新着。消えた物は消える', async () => {
  await run('hp');
  const j = JSON.parse(pages[schedKey()]);
  j.items = j.items.filter((i) => i.category !== 'MAGAZINE');
  j.items.push({ category: 'RELEASE', date: iso(5), title: { content: '新曲' }, artistsSearch: [2] });
  pages[schedKey()] = JSON.stringify(j);
  assert.equal((await run('hp')).ok, true);
  const f = await feed();
  assert.equal(f.items.filter((i) => i.kind === '雑誌').length, 0);
  assert.deepEqual(f.items.filter((i) => Date.parse(i.first_seen) > Date.now() - DAY).map((i) => i.name), ['新曲']);
});
test('ブログと日記', async () => {
  await run('hp');
  const b = await run('blog');
  assert.equal(b.ok, true, JSON.stringify(b));
  assert.equal((await run('diary')).ok, true);
  const f = await feed();
  const sns = f.items.filter((i) => i.line === 'sns');
  assert.equal(sns.filter((i) => i.kind === 'ブログ').length, 9, '広告とよその記事は入れない');
  assert.deepEqual(sns.find((i) => i.id === 'blog:solo:1').members, [name(0)], '個人のブログは持ち主');
  assert.ok(sns.every((i) => !i.url.includes('frm_src')));
  assert.ok(!/ひみつ|今日のこと/.test(JSON.stringify(f)), '題名は残らない');
  const d = sns.filter((i) => i.kind === '日記');
  assert.equal(d.length, 1);
  assert.deepEqual(d[0].members, [name(3)]);
});
test('止める: 出どころごと・1件ごと・戻す', async () => {
  await run('hp'); await run('blog');
  const n = (await feed()).items.length;
  await db.query("select station_stop('blog:solo:1')");
  assert.equal((await feed()).items.length, n - 1);
  for (const k of ['hp', 'links', 'fc:123']) await db.query('select station_stop($1)', [k]);
  const f = await feed();
  assert.ok(f.items.every((i) => i.line === 'sns'));
  assert.equal(f.accounts.length, 0);
  assert.deepEqual(f.stops, ['fc:123']);
  assert.equal(f.sources.find((s) => s.key === 'hp').state, 'stopped');
  calls = [];
  assert.equal((await run('hp')).stopped, true);
  assert.equal(calls.length, 0, '止めたら読みにも行かない');
  await db.query("select station_stop('hp', false)");
  assert.ok((await feed()).items.some((i) => i.line === 'media'));
});
test('失敗: 前の分を残し、知らせ、3日で隠れる', async () => {
  await run('hp');
  const n = (await feed()).items.length;
  pages['https://helloproject.com/schedule/'] = '<html>作り直し</html>';
  assert.equal((await run('hp')).why, 'hp_no_island');
  assert.equal(told.length, 1);
  assert.equal((await feed()).items.length, n);
  await db.query("update station_sources set ok_at = now() - interval '4 days'");
  const f = await feed();
  assert.equal(f.items.length, 0);
  assert.equal(f.sources.find((s) => s.key === 'hp').state, 'stale');
});
test('断られた・決まりで禁止・決まりが読めない・ページの印', async () => {
  status['https://helloproject.com/schedule/'] = 403;
  assert.equal((await run('hp')).why, 'refused_403');
  assert.equal(calls.length, 2, '断られたら続きを読まない');
  status = {}; pages['https://helloproject.com/robots.txt'] = 'User-agent: *\nDisallow: /json/';
  assert.equal((await run('hp')).why, 'robots_refused');
  for (const s of [403, 503]) { status = { 'https://helloproject.com/robots.txt': s }; assert.equal((await run('hp')).why, `robots_${s}`); }
  status = {}; pages = site();
  pages['https://helloproject.com/schedule/'] = '<meta name="robots" content="noindex">' + pages['https://helloproject.com/schedule/'];
  assert.equal((await run('hp')).why, 'page_refused');
  pages = site(); await run('hp');
  status['https://rssblog.ameba.jp/grp3/rss20.xml'] = 429; calls = [];
  assert.equal((await run('blog')).why, 'refused_429');
  assert.equal(calls.at(-1), 'https://rssblog.ameba.jp/grp3/rss20.xml');
});
test('試し読み（dry）は棚に書かない。返事は件数だけ', async () => {
  const r = await run('hp', '&dry=1');
  assert.equal(r.ok, true);
  assert.equal((await db.query('select count(*)::int n from station_items')).rows[0].n, 0);
  assert.ok(!/見本マガジン|発売記念/.test(JSON.stringify(r)));
});
test('合言葉の無い人は呼べない・外の人は棚に触れない', async () => {
  assert.equal((await run('hp', '', '')).code, 403);
  assert.equal((await run('hp', '', 'a'.repeat(64))).code, 403);
  assert.equal((await run('toString')).code, 400);
  const asAnon = (q) => db.transaction(async (x) => { await x.exec('set local role anon'); return x.query(q); });
  for (const t of ['items', 'sources', 'accounts', 'stops', 'keys']) await assert.rejects(asAnon(`select * from station_${t}`), /permission denied/);
  for (const f of ["station_stop('hp')", 'station_sweep()', "station_save('hp','[]',null,null,'{}')", "station_fail('hp','x')", "station_is_stopped('hp')"]) await assert.rejects(asAnon(`select ${f}`), /permission denied/);
  assert.equal((await asAnon('select station_feed() v')).rows[0].v.v, 1);
});
test('急に減った回は入れ替えない・過ぎた物の片付け・丸ごと戻せる', async () => {
  const row = (i) => ({ id: `hp:${i}`, line: 'media', kind: 'テレビ', name: 'x', groups: [], members: [], at: new Date(Date.now() + DAY).toISOString(), all_day: false, url: 'https://a.test/' });
  const save = (rows) => db.query("select station_save('hp',$1::jsonb,null,null,'{}')", [JSON.stringify(rows)]);
  await save(Array.from({ length: 30 }, (_, i) => row(i)));
  await assert.rejects(save([row(1)]), /station_shrunk/);
  assert.equal((await feed()).items.length, 30);
  await db.query("update station_items set at = now() - interval '2 days'");
  await db.query('select station_sweep()');
  assert.equal((await db.query('select count(*)::int n from station_items')).rows[0].n, 0);
  await db.exec(sql('rollback_station_feed.sql'));
  assert.equal((await db.query("select count(*)::int n from pg_class where relname like 'station%'")).rows[0].n, 0);
  assert.equal((await db.query("select count(*)::int n from pg_proc where proname like 'station%'")).rows[0].n, 0);
});
test('大きい予定ファイル（1万件）でも計算が2秒に収まる', async () => {
  const j = JSON.parse(pages[schedKey()]);
  for (let i = 0; i < 10000; i++) j.items.push({ ...j.items[0], title: { content: `番組${i % 60}` }, date: iso(i % 300), note: { content: 'あ'.repeat(200) } });
  pages[schedKey()] = JSON.stringify(j);
  const c = process.cpuUsage();
  assert.equal((await run('hp', '&dry=1')).ok, true);
  const u = process.cpuUsage(c);
  const ms = Math.round((u.user + u.system) / 1000);
  console.log(`計算 ${ms} ミリ秒（${(pages[schedKey()].length / 1e6).toFixed(1)}百万字）`);
  assert.ok(ms < 2000);
});
