// 保存の受付（submit-hi-session）に、本番で試しの挙手を送って確かめる（2026-12-11 平井さん回の名簿漏れの再発防止）。
// 使い方: node scripts/verify/hi-tension/check-save.mjs [回の名前]
//   例: node scripts/verify/hi-tension/check-save.mjs hirai_bd_2026
//   回の名前を省くと、ふだんの遊び・灰toダイヤモンド・形の確かめだけを通す。
// 見ること（一覧 docs/hi-tension-special-event-checklist.md の 2・3・7）:
//   - 送ると「保存した」が返る（ハイ！テンションのふだん／その回、灰toダイヤモンド2本は色2つまとめて）
//   - 名簿に無い映像と色でも、形が正しければ保存される（足し忘れで断らない）
//   - 形の崩れた名前は断られる
//   - ほかの人の画面が読む口（hi_aggregations と灰toダイヤモンドの再生の口）に、送った手が出る
// 試しの記録の決まり:
//   - 遊んだ人の番号の欄（anonymous_session_id）の頭に必ず「test-check-」を付ける
//   - 押した時刻は 599.95 秒。どの映像も最後の手は304秒より前（2026-12-11 に記録で確かめた）なので、手は画面に出ない。
//     ただし残っている間は、客席が1つ増え、✋の総数が1増える。だから確かめたらすぐ消す
//   - 最後に、消すための命令（目印と番号の両方で指す）を表示する。遊んだ人の記録は番号で指さない限り消えない
// 鍵と住所は本番の公開ページから読み、画面には出さない。1つでも「落ち」があれば終わりの値が1になる。
const site = 'https://hop-up-tools.pages.dev';
const eventKey = process.argv[2] || null;
const T = 599.95;
const B = Math.floor(T * 20); // 11999
const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
const mark = (s) => `test-check-${stamp}-${s}`;

async function creds() {
  const html = await (await fetch(site + '/hi-tension')).text();
  const queue = [...html.matchAll(/\/assets\/[^"']+\.js/g)].map((m) => m[0]);
  const seen = new Set();
  let url = null, key = null;
  while (queue.length && !(url && key)) {
    const a = queue.shift(); if (seen.has(a)) continue; seen.add(a);
    const js = await (await fetch(site + a)).text();
    url ??= js.match(/https:\/\/[a-z0-9]{20}\.supabase\.co/)?.[0] ?? null;
    key ??= js.match(/sb_publishable_[A-Za-z0-9_-]+/)?.[0] ?? js.match(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/)?.[0] ?? null;
    for (const m of js.matchAll(/assets\/[A-Za-z0-9_.-]+\.js/g)) { const p = '/' + m[0]; if (!seen.has(p)) queue.push(p); }
  }
  if (!url || !key) throw new Error('本番の公開ページから住所か鍵が読めない');
  return { url, key };
}
const { url, key } = await creds();
const H = { 'Content-Type': 'application/json', apikey: key, Authorization: 'Bearer ' + key, Origin: site };
let failed = 0;
const judge = (ok, label) => { console.log(`${ok ? '通過' : '落ち'}: ${label}`); if (!ok) failed++; };

const cases = [
  ['ハイ！テンション ふだん', 200, { video_id: 'mn1wkO0Ysbw', member_id: 'hirai', timestamps: [T], anonymous_session_id: mark('normal'), special_event_key: null, special_mode: false }],
  ...(eventKey ? [[`ハイ！テンション ${eventKey}`, 200, { video_id: 'mn1wkO0Ysbw', member_id: 'hirai', timestamps: [T], anonymous_session_id: mark('event'), special_event_key: eventKey, special_mode: true }]] : []),
  ['灰toダイヤモンド Promotion Edit（色2つまとめて）', 200, { video_id: 'ImXkCr22kCU', sessions: [{ member_id: 'hirai', timestamps: [T] }, { member_id: 'eguchi', timestamps: [T] }], anonymous_session_id: mark('dia1'), special_event_key: null, special_mode: false }],
  ['灰toダイヤモンド YOKOHAMA（色2つまとめて）', 200, { video_id: '_56xLKRcVYM', sessions: [{ member_id: 'hirai', timestamps: [T] }, { member_id: 'eguchi', timestamps: [T] }], anonymous_session_id: mark('dia2'), special_event_key: null, special_mode: false }],
  ['名簿に無い映像と色（形は正しい）', 200, { video_id: 'testcheck01', member_id: 'test_check', timestamps: [T], anonymous_session_id: mark('unlisted'), special_event_key: 'test_check_event', special_mode: true }],
  ['形の崩れた回の名前', 400, { video_id: 'mn1wkO0Ysbw', member_id: 'hirai', timestamps: [T], anonymous_session_id: mark('bad'), special_event_key: 'Bad-Key!', special_mode: true }],
];
for (const [name, want, body] of cases) {
  const r = await fetch(url + '/functions/v1/submit-hi-session', { method: 'POST', headers: H, body: JSON.stringify(body) });
  const text = await r.text();
  judge(r.status === want, `${name}: 返事 ${r.status}（${want} のはず） ${text}`);
}

// 保存された試しの記録（外から誰でも読める読み口で、目印で探す）
const rows = await (await fetch(`${url}/rest/v1/hi_sessions?select=id,anonymous_session_id,video_id,member_id,special_event_key&anonymous_session_id=like.test-check-${stamp}-*`, { headers: H })).json();
const expected = cases.filter(([, want]) => want === 200).reduce((n, [, , b]) => n + (b.sessions ? b.sessions.length : 1), 0);
judge(rows.length === expected, `保存された試しの記録 ${rows.length} 件（${expected} 件のはず）`);

// ほかの人の画面が読む口
const agg = await (await fetch(`${url}/rest/v1/hi_aggregations?select=video_id,member_id,special_event_key&bucket_indices_20=cs.{${B}}`, { headers: H })).json();
const has = (v, m, k) => agg.some((a) => a.video_id === v && a.member_id === m && (a.special_event_key ?? null) === k);
judge(has('mn1wkO0Ysbw', 'hirai', null), 'ほかの人の画面が読む口に、ふだんの試しの手が出る');
if (eventKey) judge(has('mn1wkO0Ysbw', 'hirai', eventKey), `ほかの人の画面が読む口に、${eventKey} の試しの手が出る`);
for (const vid of ['ImXkCr22kCU', '_56xLKRcVYM']) {
  const rep = await (await fetch(`${url}/rest/v1/rpc/hi_diamond_replay`, { method: 'POST', headers: H, body: JSON.stringify({ p_video_id: vid }) })).json();
  const hit = rep.filter((x) => x.buckets.includes(B)).map((x) => x.member_id).sort();
  judge(hit.includes('hirai') && hit.includes('eguchi'), `灰toダイヤモンドの再生の口（${vid}）に、試しの手が出る（${hit.join(',')}）`);
}

console.log('\n試しの記録を消す命令（目印と番号の両方で指す。遊んだ人の記録には触れない）:');
console.log(`delete from hi_sessions where anonymous_session_id like 'test-check-%' and id in (${rows.map((r) => `'${r.id}'`).join(',')}) returning id, anonymous_session_id;`);
console.log(failed ? `\n落ち ${failed} 件。公開しない。` : '\nすべて通過（試しの記録を消すまで公開しない）');
process.exit(failed ? 1 : 0);
