// 集める係の通しの試し。作り物の公式ページ → 集める係 → 手元の小さな倉庫 → 画面が読む返事。外へは1件も出ない。
//   node scripts/verify/station-feed/collect.test.mjs <@electric-sql/pglite を入れたフォルダ>
//   （--test-name-pattern で分けて、同時に流せる）
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { iso, DAY } from './fakeSite.mjs';
import { boot, fresh, clear, remake, forget, db, pages, status, calls, told, name, run, feed, sql, schedKey } from './harness.mjs';

before(boot);
beforeEach(fresh);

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
  forget();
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
  clear(); pages['https://helloproject.com/robots.txt'] = 'User-agent: *\nDisallow: /json/';
  assert.equal((await run('hp')).why, 'robots_refused');
  for (const s of [403, 503]) { status['https://helloproject.com/robots.txt'] = s; assert.equal((await run('hp')).why, `robots_${s}`); }
  clear(); remake();
  pages['https://helloproject.com/schedule/'] = '<meta name="robots" content="noindex">' + pages['https://helloproject.com/schedule/'];
  assert.equal((await run('hp')).why, 'page_refused');
  remake(); await run('hp');
  status['https://rssblog.ameba.jp/grp3/rss20.xml'] = 429; forget();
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
test('時計: 1日1回ずつ4つ入り、鍵つきで呼び、丸ごと外せる', async () => {
  await db.exec(`create schema cron; create table cron.job (jobname text primary key, schedule text, command text);
    create function cron.schedule(a text, b text, c text) returns bigint language sql as 'insert into cron.job values (a, b, c); select 1::bigint';
    create function cron.unschedule(a text) returns boolean language sql as 'delete from cron.job where jobname = a; select true';
    create schema net; create table net.sent (url text, headers jsonb);
    create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 2000) returns bigint language sql as 'insert into net.sent values (url, headers); select 1::bigint';`);
  await db.exec(sql('20270101020000_station_clock.sql'));
  const jobs = (await db.query('select * from cron.job order by schedule')).rows;
  assert.equal(jobs.length, 4);
  assert.ok(jobs.every((j) => /^\d+ 20 \* \* \*$/.test(j.schedule)));
  for (const j of jobs) await db.exec(j.command);
  const sent = (await db.query('select * from net.sent')).rows;
  assert.deepEqual(sent.map((s) => s.url.split('job=')[1]).sort(), ['blog', 'diary', 'hp']);
  assert.ok(sent.every((s) => /^[0-9a-f]{64}$/.test(s.headers['x-station-key'])));
  await assert.rejects(db.transaction(async (x) => { await x.exec('set local role anon'); await x.query("select station_call('hp')"); }), /permission denied/);
  await db.exec(sql('rollback_station_clock.sql'));
  assert.equal((await db.query('select count(*)::int n from cron.job')).rows[0].n, 0);
});
test('見張り: 新しければ黙り、1回抜けた・一度も無い・形が違う時は知らせ、自分で止めた物は黙る', async () => {
  const { judge } = await import('../../watch-station.mjs');
  assert.equal(judge(await feed()).length, 3);
  for (const j of ['hp', 'blog', 'diary']) await run(j);
  const f = await feed();
  assert.deepEqual(judge(f), []);
  assert.equal(judge(f, Date.now() + 2 * DAY).length, 3);
  await db.query("select station_stop('blog')");
  assert.equal(judge(await feed(), Date.now() + 2 * DAY).length, 2);
  assert.equal(judge([]).length, 1);
});
