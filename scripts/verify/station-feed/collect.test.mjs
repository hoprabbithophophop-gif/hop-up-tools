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
  assert.ok(!/秘密|写しては/.test(JSON.stringify(f) + JSON.stringify(r)), '番組名と本文は残らない');
  assert.ok(f.items.every((i) => Date.parse(i.first_seen) < Date.now() - 6 * DAY), '初回は新着にしない');
  assert.equal(f.accounts.length, 18, 'どのグループの物か分からない入口は残さない');
  assert.equal(told.length, 0);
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
  assert.deepEqual((await run('blog')).shape.partial, ['refused_429'], '断られたらそこでやめ、集め終えた分は入れる');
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
  for (const f of ["station_stop('hp')", 'station_sweep()', "station_save('hp','[]',null,null,'{}')", "station_fail('hp','x')", "station_is_stopped('hp')", "station_call('hp')", "station_retry('hp')", 'station_blogs()', "station_begin('hp')"]) await assert.rejects(asAnon(`select ${f}`), /permission denied/);
  assert.equal((await asAnon('select station_feed() v')).rows[0].v.v, 1);
});
test('急に減った回は入れ替えない・過ぎた物の片付け・丸ごと戻せる', async () => {
  const row = (i) => ({ id: `hp:${i}`, line: 'media', kind: 'テレビ', name: 'x', groups: [], members: [], at: new Date(Date.now() + DAY).toISOString(), all_day: false, url: 'https://a.test/' });
  const save = (rows) => db.query("select station_save('hp',$1::jsonb,null,null,'{}')", [JSON.stringify(rows)]);
  await save(Array.from({ length: 30 }, (_, i) => row(i)));
  assert.equal((await save([row(1)])).rows[0].station_save, 'station_shrunk');
  assert.equal((await feed()).items.length, 30);
  await db.query("update station_sources set shrunk_since = now() - interval '47 hours' where key = 'hp'");
  assert.equal((await save([row(1)])).rows[0].station_save, 'ok', '3回目の朝も同じなら、本当に減ったとみなす');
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
test('時計: 1日1回ずつ入り、取れなかった日だけもう1回、鍵つきで呼び、丸ごと外せる', async () => {
  await db.exec(`create schema cron; create table cron.job (jobname text primary key, schedule text, command text);
    create function cron.schedule(a text, b text, c text) returns bigint language sql as 'insert into cron.job values (a, b, c); select 1::bigint';
    create function cron.unschedule(a text) returns boolean language sql as 'delete from cron.job where jobname = a; select true';
    create schema net; create table net.sent (url text, headers jsonb);
    create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 2000) returns bigint language sql as 'insert into net.sent values (url, headers); select 1::bigint';`);
  await db.exec(sql('20270101020000_station_clock.sql'));
  const jobs = (await db.query('select * from cron.job order by schedule')).rows;
  assert.equal(jobs.length, 7);
  assert.ok(jobs.every((j) => /^\d+ 2[01] \* \* \*$/.test(j.schedule)));
  const again = jobs.filter((j) => /again/.test(j.jobname));
  for (const j of jobs) if (!again.includes(j)) await db.exec(j.command);
  // 取れた物・断られた物は、もう1回呼ばない
  await db.exec("create table net.kept as table net.sent; truncate net.sent; update station_sources set ok_at = now() where key = 'hp'; update station_sources set why = 'refused_403' where key = 'blog'");
  for (const j of again) await db.exec(j.command);
  assert.deepEqual((await db.query('select url from net.sent')).rows.map((s) => s.url.split('job=')[1]), ['diary']);
  await db.exec('truncate net.sent; insert into net.sent table net.kept');
  const sent = (await db.query('select * from net.sent')).rows;
  assert.deepEqual(sent.map((s) => s.url.split('job=')[1]).sort(), ['blog', 'diary', 'hp']);
  assert.ok(sent.every((s) => /^[0-9a-f]{64}$/.test(s.headers['x-station-key'])));
  await assert.rejects(db.transaction(async (x) => { await x.exec('set local role anon'); await x.query("select station_call('hp')"); }), /permission denied/);
  assert.match((await db.query("select station_call('hp', true); "), await db.query('select url from net.sent order by url desc limit 1')).rows[0].url, /job=hp(&dry=1)?$/);
  await db.exec(sql('rollback_station_clock.sql'));
  assert.equal((await db.query('select count(*)::int n from cron.job')).rows[0].n, 0);
});
test('見張り: 新しければ黙り、1回抜けた・一度も無い・形が違う時は知らせ、自分で止めた物は黙る', async () => {
  const { judge } = await import('../../watch-station.mjs');
  assert.equal(judge(await feed()).length, 3);
  for (const j of ['hp', 'blog', 'diary']) await run(j);
  const f = await feed();
  assert.deepEqual(judge(f), []);
  assert.equal(judge(f, Date.now() + 26 * 3600e3).length, 3, '朝に1回抜けたら、その朝に気づく');
  await db.query("select station_stop('blog')");
  assert.equal(judge(await feed(), Date.now() + 2 * DAY).length, 2);
  assert.equal(judge([]).length, 1);
});

test('倉庫の安全装置: 条件の無い delete・update が無い', () => {
  const text = sql('20270101010000_station_feed.sql').replace(/--.*$/gm, '');
  const all = [...text.matchAll(/\b(delete\s+from|update)\s+station_\w+[^;]*;/gi)].map((m) => m[0]);
  assert.ok(all.length >= 6);
  assert.deepEqual(all.filter((s) => !/\bwhere\b/i.test(s)), []);
});
test('アメブロは止めた状態で始まる', async () => {
  await db.exec(sql('rollback_station_feed.sql')); await db.exec(sql('20270101010000_station_feed.sql'));
  assert.equal((await feed()).sources.find((s) => s.key === 'blog').state, 'stopped');
});
const stop = async (k, on = true) => (await db.query('select station_stop($1,$2) v', [k, on])).rows[0].v;
test('止めた1件は、公式が見出し・リンク・日付・グループを直しても戻らない', async () => {
  for (const change of [(i) => { i.title.content += '（訂正）'; }, (i) => { i.link = { link: '/new/' }; }, (i) => { i.date = iso(2); }, (i) => { i.artistsSearch.push(2); }]) {
    await fresh(); await run('hp');
    const j = JSON.parse(pages[schedKey()]);
    j.items.find((i) => i.category === 'MAGAZINE').date = iso(1);
    pages[schedKey()] = JSON.stringify(j); await run('hp');
    const mag = async () => (await feed()).items.filter((i) => i.kind === '雑誌').length;
    const id = (await feed()).items.find((i) => i.kind === '雑誌').id;
    assert.match(await stop(id), /隠れたのは 1件/);
    change(j.items.find((i) => i.category === 'MAGAZINE'));
    pages[schedKey()] = JSON.stringify(j);
    assert.equal((await run('hp')).ok, true);
    assert.equal(await mag(), 0, String(change));
    assert.ok((await feed()).items.length >= 4, 'ほかの物は残る');
    assert.match(await stop(id, false), /戻した/);
    assert.equal(await mag(), 1);
  }
});
test('まとめて止める: 人・ブログ1つ・入口1つ・住所。当たらない時はそう返す', async () => {
  await run('hp'); await run('blog'); await run('diary');
  const has = async (f) => (await feed()).items.some(f);
  assert.match(await stop('blog:solo'), /隠れたのは 2件/);
  assert.equal(await has((i) => i.id.startsWith('blog:solo:')), false);
  forget(); await run('blog');
  assert.ok(!calls.some((u) => /\/solo\//.test(u)), '止めたブログは読みにも行かない');
  await stop('blog:solo', false); await run('blog');
  assert.match(await stop('person:架空 花子一'), /隠れたのは [3-9]件/);
  const f = await feed();
  assert.ok(!JSON.stringify([f.items, f.accounts]).includes(name(0)));
  assert.match(await stop('links:x:grp1'), /1件/);
  assert.match(await stop('https://ameblo.jp/grp2/entry-12.html'), /隠れたのは 1件/);
  assert.equal(await has((i) => i.id === 'blog:grp2:12'), false);
  assert.match(await stop('https://youtu.be/abcdefghijk'), /止めた/);
  assert.match(await stop('https://www.upfc.jp/helloproject/news_detail.php?@uid=q'), /止めた/);
  assert.deepEqual((await feed()).stops, ['fc:https://www.upfc.jp/helloproject/news_detail.php?@uid=q', 'fc:q', 'youtube:abcdefghijk']);
  for (const k of ['blog:nobody', 'hp:nothing', 'links:x:nobody', 'https://a.test/']) assert.match(await stop(k), /当たる物がありません/);
  await stop('links'); forget(); await run('hp');
  assert.ok(!calls.includes('https://helloproject.com/link/'), '入口を止めたら、一覧も読まない');
});
test('1つのつまずきで、その日の全部を失わない', async () => {
  status['https://helloproject.com/link/'] = 500;
  let j = JSON.parse(pages[schedKey()]);
  j.items.push({ category: 'RELEASE', date: iso(3), title: { content: '半端な字&#xD83D;\ud83dの新曲' }, artistsSearch: [2] });
  pages[schedKey()] = JSON.stringify(j);
  delete pages[Object.keys(pages).filter((u) => /_schedules/.test(u))[1]];
  const r = await run('hp');
  assert.deepEqual([r.ok, r.shape.partial], [true, ['links_http_500']]);
  assert.equal(told.length, 1);
  await run('hp'); assert.equal(told.length, 1, '同じ欠け方を毎日は知らせない');
  clear(); remake(); await run('hp');
  const solo = 'https://rssblog.ameba.jp/solo/rss20.xml';
  pages[solo] = pages[solo].replace(/<item>.*<\/item>/, (x) => x + x + x.replace('entry-1.', 'entry-' + '9'.repeat(200) + '.'));
  status['https://rssblog.ameba.jp/grp1/rss20.xml'] = { cut: true };
  const b = await run('blog');
  assert.deepEqual([b.ok, b.shape.failed, b.shape.rows], [true, 1, 8]);
});
test('分類の名前が変わったら知らせる・グループが分からない物は全体に見せない', async () => {
  const j = JSON.parse(pages[schedKey()]);
  const add = (o) => j.items.push({ date: iso(4), title: { content: 'x' + j.items.length }, ...o });
  for (let i = 0; i < 3; i++) add({ category: 'RELEASE', artistsSearch: [1] });
  add({ category: 'WEB', title: { content: '秘密のウェブ番組' }, artistsSearch: [999] });
  add({ category: 'WEB', title: { content: '秘密のウェブ番組2' }, artistsSearch: [], membersSearch: [101], link: { link: 'https://www.youtube.com/watch?v=abcdefghijk' } });
  pages[schedKey()] = JSON.stringify(j);
  const r = await run('hp');
  assert.equal(r.shape.no_group, 1);
  const web = (await feed()).items.filter((i) => i.kind === 'WEB');
  assert.deepEqual(web.map((i) => [i.name, i.groups]), [['YouTube', ['アンジュルム']]], 'WEB も番組名を出さない。人の印からグループを決める');
  for (const i of j.items) if (i.category === 'RELEASE') i.category = 'DISC';
  pages[schedKey()] = JSON.stringify(j);
  assert.deepEqual((await run('hp')).shape.partial, ['new_kind', 'gone_RELEASE']);
  assert.equal(told.length, 1);
});
test('転送: 別のサイトと、決まりで禁止の場所へは行かない', async () => {
  const s = 'https://helloproject.com/schedule/';
  status[s] = { to: 'https://evil.test/x' };
  assert.equal((await run('hp')).why, 'moved_away');
  status[s] = { to: '/private/x' }; pages['https://helloproject.com/robots.txt'] = 'User-agent: *\nDisallow: /private/';
  assert.equal((await run('hp')).why, 'robots_refused');
  assert.ok(!calls.some((u) => /evil|private/.test(u)));
});
test('意地悪な形でも、読み取りがすぐ終わる', async () => {
  const L = await import('../../../supabase/functions/_shared/stationFeed.ts');
  const t0 = performance.now();
  const tryIt = (f) => { try { f(); } catch (e) { assert.ok(e instanceof L.FeedError); } };
  assert.equal(L.robotsAllows(L.robotsRules('User-agent: *\nDisallow: /*******X\nDisallow: /*.php$'), 'https://a.test/' + 'a'.repeat(3000)), true);
  assert.equal(L.robotsAllows([{ allow: false, path: '/*.php$' }], 'https://a.test/b.php/c.php'), false);
  tryIt(() => L.pageRefuses('<meta'.repeat(40000)));
  tryIt(() => L.readAccounts('<a '.repeat(70000), { owned: [] }, new Map()));
  tryIt(() => L.readDiary('<a '.repeat(70000), new Map(), new Map(), Date.now()));
  tryIt(() => L.readBlog('<rss>' + '<item>'.repeat(170000), 'a', 'g', null, new Map(), new Map(), Date.now()));
  const ms = performance.now() - t0;
  console.log('意地悪な形', Math.round(ms), 'ミリ秒');
  assert.ok(ms < 2000);
});

// ─── 止める操作の抜け道（安全の再監査で見つかった形） ───
const edit = async (f) => { const j = JSON.parse(pages[schedKey()]); f(j.items); pages[schedKey()] = JSON.stringify(j); return run('hp'); };
const mag = (i) => i.category === 'MAGAZINE';
const seen = async (f) => (await feed()).items.filter(f).length;
test('FC の記事の住所: 公式の予定が同じ住所を指していても、締切の側の印も必ず付く', async () => {
  const u = 'https://www.upfc.jp/helloproject/news_detail.php?@uid=q';
  await edit((l) => { l.find(mag).date = iso(1); l.find(mag).link = { link: u }; });
  for (const k of [u, 'https://upfc.jp/helloproject/news_detail.php?@uid=q#top', 'http://www.upfc.jp/helloproject/news_detail.php?%40uid=q&utm_source=x']) {
    assert.match(await stop(k), /隠れたのは 1件/);
    assert.deepEqual((await feed()).stops, [`fc:${u}`, 'fc:q'], k);
    assert.match(await stop(k, false), /戻した/);
    assert.deepEqual((await feed()).stops, []);
  }
});
test('ブログの住所: 入口だけでなく記事も隠れ、同じ住所で戻せる', async () => {
  await run('hp'); await run('blog');
  const solo = () => seen((i) => i.id.startsWith('blog:solo:'));
  assert.ok(await solo());
  for (const k of ['https://ameblo.jp/solo/', 'https://s.ameblo.jp/SOLO?frm=theme']) {
    await stop(k); assert.equal(await solo(), 0, k);
    await stop(k, false); assert.ok(await solo(), k);
  }
  await stop('links:blog:solo'); assert.equal(await solo(), 0);
});
test('止めた後に2段階で直されても、分類が変わっても戻らない。元の番号で全部戻せる', async () => {
  await edit((l) => { l.find(mag).date = iso(1); });
  const id = (await feed()).items.find((i) => i.kind === '雑誌').id;
  await stop(id);
  await edit((l) => { l.find(mag).title.content = '直した見出し'; });
  await edit((l) => { l.find((i) => i.title.content === '直した見出し').date = iso(3); });
  assert.equal(await seen((i) => i.name === '直した見出し'), 0);
  await edit((l) => { l.find((i) => i.title.content === '直した見出し').category = 'RELEASE'; });
  assert.equal(await seen((i) => i.name === '直した見出し'), 0);
  await stop(id, false);
  assert.equal(await seen((i) => i.name === '直した見出し'), 1);
});
test('止めた物が消えても、前から並んでいた関係の無い物は隠さない', async () => {
  const top = { link: 'https://www.tv-tokyo.co.jp/' };
  const add = (over) => ({ category: 'MAGAZINE', date: iso(1), title: { content: 'x' }, artistsSearch: [2], ...over });
  await edit((l) => { l.push(add({ title: { content: '止める雑誌' } }), add({ title: { content: '別の雑誌' } }), add({ category: 'TV', title: { content: '止める番組' }, link: top, artistsSearch: [3] }), add({ category: 'TV', title: { content: '別の番組' }, link: top, artistsSearch: [4] })); });
  const before = (await feed()).items;
  const tv = before.filter((i) => i.kind === 'テレビ' && i.url === top.link);
  assert.equal(tv.length, 2);
  await stop(before.find((i) => i.name === '止める雑誌').id); await stop(tv[0].id);
  told.length = 0;
  await edit((l) => { for (const t of ['止める雑誌', tv[0].groups[0] === tv[1].groups[0] ? '' : '止める番組']) { const n = l.findIndex((i) => i.title.content === t); if (n >= 0) l.splice(n, 1); } });
  assert.equal(await seen((i) => i.name === '別の雑誌'), 1);
  assert.equal(await seen((i) => i.kind === 'テレビ' && i.url === top.link), 1);
  assert.ok(told.some((t) => /表示を止めてある物が、公式の一覧から消えました/.test(t)), '引き継ぐ先が無い時は知らせる');
});
test('毎週の番組は、翌週に題名が変わっても隠れたまま', async () => {
  const show = (t, d) => ({ category: 'RADIO', date: iso(d), title: { content: t }, artistsSearch: [2], link: { link: 'https://radio.test/show/a' } });
  await edit((l) => { l.push(show('第1回', 1)); });
  await stop('https://radio.test/show/a/');
  await edit((l) => { l.push(show('第2回', 3)); });
  await edit((l) => { l.splice(l.findIndex((i) => i.title.content === '第1回'), 1); });
  assert.equal(await seen((i) => i.url === 'https://radio.test/show/a'), 0);
});
test('人の名前: 漢字の違い・さん付け・空白でも当たり、当たらない時はそう返す', async () => {
  await run('hp'); await run('blog');
  const n = name(0);
  for (const k of [`person:${n}さん`, `person:${n.slice(0, 2)}　${n.slice(2)}`]) {
    assert.match(await stop(k), /隠れたのは [1-9]/); assert.match(await stop(`person:${n}`, false), /戻した/);
  }
  assert.equal((await db.query("select station_name('髙澤 﨑子') = station_name('高沢崎子') v")).rows[0].v, true);
  assert.match(await stop('person:いない人'), /新しく隠れた物は0件/);
});
test('住所の少しの違いでも当たり、同じ住所で戻せる。動画でない11字は読み違えない', async () => {
  await run('hp');
  const x = (await feed()).accounts.find((a) => a.service === 'x');
  for (const k of [`https://twitter.com/${x.account.toUpperCase()}?s=20`, `http://mobile.twitter.com/${x.account}/`]) {
    assert.match(await stop(k), /隠れたのは 1件/, k); assert.match(await stop(k, false), /戻した/, k);
  }
  assert.match(await stop('https://www.youtube.com/abcdefghijk'), /当たる物がありません/);
  assert.match(await stop('https://m.youtube.com/watch?v=abcdefghijk&t=3'), /止めた/); assert.match(await stop('https://youtu.be/abcdefghijk', false), /戻した/);
});
test('一部だけ取れない知らせ: 届くまで送り直し、続く間は週1回。見張りも1週間で気づく', async () => {
  const { judge } = await import('../../watch-station.mjs');
  status['https://helloproject.com/link/'] = 500; status.discord = 500;
  await run('hp'); assert.equal(told.length, 0);
  delete status.discord;
  await run('hp'); assert.equal(told.length, 1);
  await run('hp'); assert.equal(told.length, 1);
  await db.query("update station_sources set told_at = now() - interval '8 days', partial_since = now() - interval '8 days' where key = 'hp'");
  await run('hp'); assert.equal(told.length, 2);
  await run('blog').catch(() => {}); await run('diary');
  assert.ok(judge(await feed()).some((t) => /hp: 一部だけ/.test(t)));
  delete status['https://helloproject.com/link/'];
  await run('hp'); assert.ok(!judge(await feed()).some((t) => /hp/.test(t)));
});
test('変な値の1件があっても、ほかは入る。過ぎた控えは消える', async () => {
  const r = await edit((l) => { l.push({ category: 'MAGAZINE', date: { toString: 1 }, title: { content: { toString: 1 } }, artistsSearch: [{ toString: 1 }] }, { category: 'MAGAZINE', date: iso(1), title: { content: { toString: 1 } }, artistsSearch: [{ valueOf: 1 }], membersSearch: [{ toString: 1 }] }); });
  assert.equal(r.ok, true);
  await stop((await feed()).items.find((i) => i.kind === '雑誌').id);
  await db.query("update station_stops set at = now() - interval '15 days' where kind is not null"); await db.query('select station_sweep()');
  assert.equal((await db.query('select count(*)::int n from station_stops')).rows[0].n, 0);
});
test('画面が読む口は、1000件と止めた印100件でも軽い', async () => {
  await run('hp');
  await db.query("insert into station_items (id, source, line, kind, name, groups, at, url) select 'hp:t' || g, 'hp', 'media', '雑誌', 'n' || g, '{a}', now() + interval '2 days', 'https://a.test/' || g from generate_series(1, 1000) g");
  await db.query("insert into station_stops (key, kind, name, groups, at, url) select 'hp:s' || g, '雑誌', 's' || g, '{b}', now() + interval '2 days', 'https://b.test/' || g from generate_series(1, 100) g");
  await feed(); const t = performance.now(); await feed(); const ms = performance.now() - t;
  console.log('# 返事1回', Math.round(ms), 'ms');
  assert.ok(ms < 150, String(ms));
});
test('毎週の番組が放送の後に別の題名で載ったら知らせる・消えた後に載った別の雑誌は隠さない', async () => {
  const add = (over) => ({ category: 'MAGAZINE', date: iso(2), title: { content: 'x' }, artistsSearch: [2], ...over });
  const show = (t, d) => add({ category: 'TV', date: iso(d), title: { content: t }, link: { link: 'https://www.tv-tokyo.co.jp/' }, artistsSearch: [3] });
  const drop = (l, t) => l.splice(l.findIndex((i) => i.title.content === t), 1);
  await edit((l) => { l.push(add({ title: { content: '止める雑誌' } }), show('第1回', 1)); });
  const f = await feed();
  await stop(f.items.find((i) => i.name === '止める雑誌').id);
  const tv = f.items.find((i) => i.kind === 'テレビ' && i.url === 'https://www.tv-tokyo.co.jp/' && i.groups.length === 1).id;
  await stop(tv);
  await db.query("update station_items set at = now() - interval '8 hours' where id = $1", [tv]);
  told.length = 0;
  await edit((l) => { drop(l, '第1回'); l.push(show('第2回', 6)); });
  assert.equal(told.filter((t) => /公式の一覧から消えました/.test(t)).length, 1);
  await edit((l) => { drop(l, '止める雑誌'); });
  await edit((l) => { l.push(add({ title: { content: '後から載った雑誌' } })); });
  assert.equal(await seen((i) => i.name === '後から載った雑誌'), 1);
  // 公式の予定表の住所では、止める事も戻す事もしない
  const n = async () => (await db.query('select count(*)::int n from station_stops')).rows[0].n;
  const had = await n(); assert.match(await stop('https://helloproject.com/schedule/', false), /当たる物がありません/); assert.equal(await n(), had);
});
