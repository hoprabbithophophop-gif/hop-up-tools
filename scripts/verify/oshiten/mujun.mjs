// 推し転の検査：1日分の記録（1行に1日）を読み、予定表とセリフの矛盾を全部挙げる。
// node scripts/verify/oshiten/mujun.mjs <記録.jsonl> [--sukoshi]   --sukoshi は種類ごとに5件まで出す
// 終わりの値：矛盾が0件なら0、1件でもあれば1。「気になる」（矛盾とは言い切れない物）は数を出すだけで、終わりの値に入れない。
import fs from 'node:fs';
import { FUDA, norm, 言う人, 読む, ずれ } from './fuda.mjs';

const file = process.argv[2], few = process.argv.includes('--sukoshi');
if (!file) { console.error('使い方： node scripts/verify/oshiten/mujun.mjs <記録.jsonl>'); process.exit(1); }

const found = new Map(), soft = new Map(), seen = new Set(); let where = '';
const put = (m, k, t) => { const s = where + '　' + t; if (seen.has(m === soft ? '気' + k + s : k + s)) return; seen.add(m === soft ? '気' + k + s : k + s); if (!m.has(k)) m.set(k, []); m.get(k).push(s); };
const ng = (k, t) => put(found, k, t), ki = (k, t) => put(soft, k, t);

// 検査が何件を見たか。記録の形が変わって黙って素通りした時に気づくため
const 見た = Object.fromEntries(['常連（部をまたぐ人）', '並び順を比べた組', '初めての人', '隣が目当ての人', '隣が目当ての人のしぐさ', '子ども連れの組', '往復の回', '滑り込むスーツの人', '仕事を抜けてきた人', '友達の組の答え', '前の話がある続き', '話の続き', '突っ込み・同じ答えの一言', '予定のセリフ', '画面に出たセリフ'].map((k) => [k, 0]));
const 見 = (k, n = 1) => { if (!(k in 見た)) throw new Error('数える名前が違う ' + k); 見た[k] += n; };
const 常連 = (e) => ['story', 'trait', 'friend'].includes(e.k);

const data = 読む(), D = data.D;
where = '札の表'; for (const x of ずれ(data).bad) ng('札の表のずれ', x);

const TAB = new Map();
for (const [src, v] of Object.entries(FUDA)) for (const [t, f] of v) { const n = norm(t); if (!TAB.has(n)) TAB.set(n, []); TAB.get(n).push({ src, t, f: f || {} }); }
const TSU = new Set(Object.entries(FUDA).filter(([s]) => s.startsWith('TSUKKOMI')).flatMap(([, v]) => v.map((x) => norm(x[0]))));
const しぐさ = (t) => /^（.*）$/.test(String(t).trim());
const 話題 = (t) => { for (const [k, x] of Object.entries(D.TOPIC)) { const i = x.q.findIndex((q) => norm(q) === norm(t)); if (i >= 0) return [k, i]; } return null; };

// 友達の答えを番号（0・1・2）にそろえる。答えていなければ null、読めなければ undefined
function 番号(v, topic, side) {
  if (v === null || v === undefined || v === '' || v === -1) return null;
  if (Number.isInteger(v)) return v >= 0 && v <= 2 ? v : undefined;
  if (typeof v === 'string') {
    if (/^[0-2]$/.test(v)) return +v;
    for (const s of [side, 1 - side]) { const i = topic ? D.TOPIC[topic].a[s].findIndex((x) => norm(x) === norm(v)) : -1; if (i >= 0) return i; }
  }
  return undefined;
}

function 一日(d) {
  const P = {}, ppl = new Map();
  for (const p of d.parts) {
    if (P[p.part]) ng('記録の形', p.part + '部が2回ある');
    P[p.part] = p;
    const cnt = new Map();
    p.seq.forEach((e, n) => {
      const c = (cnt.get(e.id) || 0) + 1; cnt.set(e.id, c);
      if (!ppl.has(e.id)) ppl.set(e.id, []);
      ppl.get(e.id).push({ ...e, part: p.part, nth: c, N: p.N, pos: n });
    });
    形(d, p, cnt);
  }
  if ([1, 2, 3].some((k) => !P[k])) ng('記録の形', '1部・2部・3部がそろっていない');
  for (const a of ppl.values()) a.sort((x, y) => x.part - y.part || x.pos - y.pos);

  // 組と部 → 話題（話題は部ごとに替わる）。組の人が実際に聞いた言葉から決める
  const topicOf = new Map();
  for (const a of ppl.values()) for (const e of a) if (e.pair != null) {
    const 普通 = (t) => TAB.get(norm(t)).some((c) => c.src === 'ASK.q'); // ふつうの客も聞く言葉は、話題の決め手にしない
    const ts = [e.say, ...(P[e.part].heard || []).filter((h) => h.i === e.i).map((h) => h.t)].filter(Boolean);
    for (const t of ts) { const z = 話題(t), k = e.pair + '|' + e.part; if (!z || 普通(t)) continue; if (topicOf.has(k) && topicOf.get(k) !== z[0]) ng('友達の話題が組の中で違う', `組${k} ${topicOf.get(k)}と${z[0]}`); else topicOf.set(k, z[0]); }
  }
  for (const a of ppl.values()) for (const e of a) if (e.pair != null && !topicOf.has(e.pair + '|' + e.part)) {
    const z = [e.say, ...(P[e.part].heard || []).filter((h) => h.i === e.i).map((h) => h.t)].filter(Boolean).map((t) => (話題(t) || [])[0]).find(Boolean);
    if (z) topicOf.set(e.pair + '|' + e.part, z);
  }
  const 答え = (pair, k) => { // この部で出した、2人への答え
    const r = [null, null], t = topicOf.get(pair + '|' + k), a = P[k] && P[k].ans && P[k].ans[pair];
    if (a) [0, 1].forEach((s) => { const v = 番号(a[s], t, s); if (v === undefined) { where = `種${d.seed} ${k}部`; ng('記録の形', `組${pair}の答えが読めない ${JSON.stringify(a[s])}`); } else r[s] = v; });
    return r;
  };
  for (const p of d.parts) 近さ(d, p);

  for (const [id, a] of ppl) 一人(d, P, id, a, 答え, topicOf);
  突っ込み漏れ(d, P, ppl, 答え, topicOf);
  for (const p of d.parts) for (const v of Object.values(p.ans || {})) if (Array.isArray(v) && v.some((z) => z !== null && z !== undefined)) 見('友達の組の答え');

  // 常連の並ぶ順
  where = `種${d.seed}`;
  const ord = (k) => [...new Set((P[k] ? P[k].seq : []).filter(常連).map((e) => e.id))];
  for (const [x, y] of [[1, 2], [2, 3], [1, 3]]) {
    const A = ord(x), B = ord(y), c = A.filter((i) => B.includes(i)); if (c.length < 3) continue; 見('並び順を比べた組');
    const at = new Map(B.map((i, n) => [i, n])); let same = 0, all = 0;
    for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) { all++; if (at.get(c[i]) < at.get(c[j])) same++; }
    if (same === all) ng('常連の並び順が前と同じ', `${x}部と${y}部（${c.length}人）`);
    else if (same / all > 0.85) ki('常連の並び順がほとんど前と同じ', `${x}部と${y}部 ${Math.round(same / all * 100)}%`);
  }

  // 往復する人は1日を通して同じ1人
  const sh = new Set([...ppl].filter(([, a]) => a.some((e) => e.k === 'shuttle')).map(([id]) => id));
  if (sh.size > 1) ng('往復する人が部で違う', [...sh].join('・'));
}

// 部ごとの並びの形
function 形(d, p, cnt) {
  where = `種${d.seed} ${p.part}部`;
  const S = p.seq;
  const 枚 = p.n || d.n; // 部の合間に人数の設定を変えた日は、部ごとの枚数を見る
  if (p.N !== 枚 || S.length !== 枚) ng('部の総枚数が違う', `決めた枚数${枚} 総枚数${p.N} 並び${S.length}`);
  S.forEach((e, n) => { if (e.i !== S[0].i + n) ng('記録の形', `番号が続いていない ${e.i}`); });
  const nth = new Map(), 始 = S.some((e) => e.lap === 0) ? 1 : 0; // 0から数える記録でも同じに見る
  for (const e of S) {
    const c = (nth.get(e.id) || 0) + 1; nth.set(e.id, c);
    if (e.lap + 始 !== c) ng('何周目かが並びと違う', `${e.i}番 ${e.id} 記録${e.lap} 並び${c}`);
    if (c === 1 && e.laps !== cnt.get(e.id)) ng('枚数が並びと違う', `${e.id} 記録${e.laps} 並び${cnt.get(e.id)}`);
  }
  // 子ども連れ
  const kid = S.map((e, n) => (e.k === 'kid' ? n : -1)).filter((n) => n >= 0);
  if (kid.length < 5 || (d.n >= 150 && kid.length > 6)) ng('子ども連れの組の数', kid.length + '組');
  if (kid.length && kid[kid.length - 1] - kid[0] + 1 !== kid.length) ng('子ども連れが離れている', kid.map((n) => S[n].i).join(','));
  if (new Set(kid.map((n) => S[n].id)).size !== kid.length) ng('子ども連れに同じ組が2回いる', kid.map((n) => S[n].id).join(','));
  見('子ども連れの組', kid.length);
  // 往復
  const tail = S.filter((e) => e.i >= p.shAt), sh = S.filter((e) => e.k === 'shuttle');
  見('往復の回', sh.length);
  if (!tail.length) ng('往復する人がいない', '往復が始まる番号 ' + p.shAt);
  if (tail.some((e) => e.k !== 'shuttle') || new Set(tail.map((e) => e.id)).size > 1) ng('往復の中に別の人がいる', tail.filter((e) => e.k !== 'shuttle' || e.id !== tail[0].id).map((e) => `${e.i}番 ${e.id}`).join('、'));
  const 先 = sh.filter((e) => e.i < p.shAt); if (p.part === 3 ? 先.length !== 1 || norm(先[0].say || '') !== norm(D.PANQ.q) || 先[0].i >= p.end : 先.length) ng('往復する人が往復より前に来る回数', `${p.part}部 ${先.map((e) => e.i + '番 ' + e.say).join('、')}`);
  // 滑り込むスーツの人
  const su = S.filter((e) => e.k === 'late' && e.suit), ids = new Set(su.map((e) => e.id));
  見('滑り込むスーツの人', su.length);
  if (p.part === 3) {
    if (ids.size !== 1 || su.length !== 1) ng('滑り込むスーツの人が1人でない', su.length + '回 ' + ids.size + '人');
    for (const e of su) if (e.i < p.end || e.i >= p.shAt) ng('滑り込むスーツの人の場所', `${e.i}番（${p.end}番以後、${p.shAt}番より前のはず）`);
    if (!(p.snapAt >= 0)) ng('3部なのに入れ替わりが解けない', String(p.snapAt));
  } else if (p.snapAt >= 0) ng('1部・2部で入れ替わりが解ける', p.snapAt + '番');
  // 実際に出たセリフの人が、並びの人と同じか
  const at = new Map(S.map((e) => [e.i, e]));
  for (const h of p.heard || []) { const e = at.get(h.i); if (!e || e.id !== h.id) ng('セリフの人と並びの人が違う', `${h.i}番 ${h.id}「${h.t}」`); }
}

function 一人(d, P, id, a, 答え, topicOf) {
  const e0 = a[0], parts = new Set(a.map((e) => e.part)), base = `種${d.seed} ${id}`;
  where = base;
  if (常連(e0) && parts.size > 1) 見('常連（部をまたぐ人）'); if (e0.first) 見('初めての人'); if (String(e0.tgt) !== 'me') 見('隣が目当ての人'); if (e0.k === 'late') 見('仕事を抜けてきた人');
  // 同じ人の予定や姿が部をまたいで変わらないか
  for (const [k, n] of [['face', '姿'], ['cloth', '服の色'], ['k', '人の種類'], ['layer', '層'], ['first', '初めてか'], ['suit', 'スーツか'], ['pair', '友達の組'], ['side', '友達の組の番']]) {
    const v = new Set(a.map((e) => JSON.stringify(k === 'first' || k === 'suit' ? !!e[k] : e[k] ?? null)));
    if (v.size > 1) ng(常連(e0) && (k === 'face' || k === 'cloth') ? '常連の姿が変わる' : '同じ人の記録が変わる', `${n} ${[...v].join('→')}`);
  }
  const tg = new Set(a.map((e) => String(e.tgt))); if (tg.size > 1) ng('目当てが変わる', [...tg].join('→'));
  if (e0.k === 'near' && tg.has('me')) ng('隣が目当ての人の目当てが自分', '');
  if ((e0.k === 'one' || e0.k === 'late') && parts.size > 1) ng('1部だけの人が別の部にもいる', [...parts].join('・') + '部');
  if (e0.k === 'late' && [...parts].some((p) => p < 3)) ng('仕事を抜けてきた人が1部・2部にいる', [...parts].join('・') + '部');

  const plan = [], real = [];
  a.forEach((e, x) => {
    const near = String(e.tgt) !== 'me', w = `${base} ${e.part}部${e.i}番`;
    const pl = e.say ? [{ t: e.say, e, x }] : [], he = (P[e.part].heard || []).filter((h) => h.i === e.i && h.id === id).map((h) => ({ t: h.t, e, x }));
    見('予定のセリフ', pl.length); 見('画面に出たセリフ', he.length);
    plan.push(...pl); real.push(...he);
    where = w;
    if (near) {
      if (e.eng) ng('隣が目当ての人が話しかける', '話しかけてくる予定になっている');
      // となりを見ながら通る しぐさ（NEXT）は話しかけた事にしない
      for (const s of [...pl, ...he]) if ((TAB.get(norm(s.t)) || []).some((c) => c.src === 'NEXT')) 見('隣が目当ての人のしぐさ'); else ng('隣が目当ての人が話しかける', `「${s.t}」`);
    }
  });
  for (const [名, list, ほんと] of [['予定', plan, false], ['実際', real, true]]) 言葉(d, P, base, a, list, 名, ほんと, 答え, topicOf);
}

function 言葉(d, P, base, a, list, 名, ほんと, 答え, topicOf) {
  const said = new Map(), attr = [], jun = {}; let story = null;
  list.forEach((s, n) => {
    const { e, x, t } = s, key = norm(t); where = `${base} ${e.part}部${e.i}番`;
    const q = `${名}「${t}」`, cs = TAB.get(key);
    if (said.has(key)) (しぐさ(t) ? ki : ng)(しぐさ(t) ? '同じしぐさを2回する' : '同じ人が同じ文を2回言う', `${q} 前は${said.get(key)}`);
    if (!cs) { ng('札の無い文', q); said.set(key, `${e.part}部${e.i}番`); return; }
    const ok = cs.filter((c) => 言う人(c.src).includes(e.k));
    if (!ok.length) { if (e.k !== 'near') ng('その人が言うはずの無い文', `${q} 人の種類${e.k} 出どころ${cs.map((c) => c.src).join('／')}`); said.set(key, `${e.part}部${e.i}番`); return; }
    // 同じ文が2か所にある時は、条件に合う方で見る
    const rs = ok.map((c) => ({ c, r: 条件(c.f, c.src) })), mine = rs.find((z) => e.pair != null && z.c.src === 'TOPIC.' + topicOf.get(e.pair + '|' + e.part)), best = mine || rs.find((z) => !z.r.length) || rs[0];
    if (best.c.f.前の話) 見('前の話がある続き'); if (best.c.f.突っ込み) 見('突っ込み・同じ答えの一言');
    for (const [k, m] of best.r) ng(k, `${q} ${m}`);
    for (const [k, m] of 条件(best.c.f.気 || {}, best.c.src)) ki(k, `${q} ${m}`);
    const f = best.c.f;
    for (const [weak, o] of [[false, f.属性], [true, f.気 && f.気.属性]]) for (const [ax, v] of Object.entries(o || {})) attr.push({ ax, v, t, weak, w: where });
    if (f.順) { const [g, no] = f.順; if (jun[g] && jun[g][0] > no) ng('言う順が逆', `${q} 先に「${jun[g][1]}」と言っている`); if (!jun[g] || jun[g][0] < no) jun[g] = [no, t]; }
    if (/^(STORY|TRAIT)\./.test(best.c.src)) { if (story && story !== best.c.src) ng('別の常連の話が混ざる', `${q} ${story}と${best.c.src}`); story = story || best.c.src; }
    said.set(key, `${e.part}部${e.i}番`);

    function 条件(f, src) {
      const r = [], no = (k, m) => r.push([k, m]), ps = new Set(a.map((z) => z.part)), 後 = a.filter((z) => z.part === e.part && z.pos > e.pos).length;
      if (f.初 !== undefined && !!e.first !== f.初) no(f.初 ? '初めてでない人が初めてと言う' : '初めての人が前にも来たと言う', '');
      if (f.今日 === '一度目' && x > 0) no('今日もう会っているのに初めて会う言い方', `今日${x + 1}回目`);
      if (f.今日 === '二度目' && x === 0) no('今日まだ会っていないのにまた来た言い方', '');
      if (f.回目 && x + 1 < f.回目) no('回数が足りない', `今日${x + 1}回目`);
      if (f.枚数 && a.length < f.枚数) no('枚数が足りない', `1日で${a.length}枚`);
      if (f.部 && !f.部.includes(e.part)) no('その部では言えない文', `${f.部.join('・')}部の文`);
      for (const p of f.来る部 || []) if (!ps.has(p)) no('来ると言った部にいない', `${p}部にいない`);
      for (const p of f.来ない部 || []) if (ps.has(p)) no('来ていないはずの部にいる', `${p}部にもいる`);
      if (f.残り && (後 < f.残り[0] || 後 > f.残り[1])) no('この後に来る回数と合わない', `この後${後}回（${f.残り[0]}〜${f.残り[1]}回のはず）`);
      if (f.最後 && x < a.length - 1) no('帰ると言ったのにまた来る', `この後${a.length - 1 - x}回`);
      if (f.スーツ && !e.suit) no('スーツでない人の文', '');
      if (f.終盤 && e.part < 3 && e.pos < e.N / 2) no('まだ前半なのに終わりが近い言い方', '');
      if (f.友達) {
        const o = P[e.part].seq.filter((z) => z.pair != null && z.pair === e.pair && z.side !== e.side);
        if (e.pair == null || !o.some((z) => (f.友達 === '前' ? z.i < e.i : z.i > e.i))) no('友達の居場所が違う', f.友達 === '前' ? '友達はまだ来ていない' : '友達は後ろにいない');
      }
      if (f.聞き手 !== undefined && e.side !== f.聞き手) no('友達の組の聞く言葉が入れ替わっている', `番${e.side}`);
      const 前 = list.slice(0, n).filter((z) => z.x < x);
      if (f.前の話 && !前.some((z) => norm(z.t) === norm(f.前の話))) {
        // 遊びの途中で見送れなかった分は矛盾に数えない。予定に無ければ、予定の側で矛盾になる
        const played = a.slice(0, x).every((z) => P[z.part].played);
        if (!ほんと) no('前の話が無い続き', `「${f.前の話}」を言っていない`); else if (played) ki('前の話が画面に出ていない続き', `${q}「${f.前の話}」が出ていない`);
      }
      if (ほんと && f.聞こえた && a.slice(0, x).every((z) => P[z.part].played) && !前.some((z) => norm(z.t) === norm(f.聞こえた))) no('前の話が無い続き', `「${f.聞こえた}」が出ていない`);
      if (ほんと && f.直前) {
        const b = list.slice(0, n).filter((z) => z.x === x).map((z) => norm(z.t));
        if (!(f.直前 === '突っ込み' ? b.some((z) => TSU.has(z)) : f.直前.some((z) => b.includes(norm(z))))) no('前の言葉が無い続き', f.直前 === '突っ込み' ? '突っ込みが出ていない' : `「${f.直前.join('」か「')}」が出ていない`);
      }
      if (f.突っ込み) {
        const [topic, kind] = f.突っ込み, [A, B] = e.pair == null ? [null, null] : ((z) => [z[e.side], z[1 - e.side]])(答え(e.pair, e.part));
        where = `${base} ${e.part}部${e.i}番`;
        const real = A === 0 && B === 1 ? 'xy' : A === 1 && B === 0 ? 'yx' : A !== null && A === B && A < 2 ? '同じ' : 'どれでもない';
        if (real !== kind) no('突っ込みが答えと合わない', `文は${kind} 答えは本人${A}・友達${B}`);
        const tp = topicOf.get(e.pair + '|' + e.part); if (tp && tp !== topic) no('突っ込みが答えと合わない', `聞いた話題は${tp} 突っ込みは${topic}`);
      }
      if (f.食い違い) {
        const hit = [...topicOf].some(([k, t]) => { const [pr, pt] = k.split('|'); if (t !== f.食い違い || +pt !== e.part) return false; const z = 答え(pr, +pt); return (z[0] === 0 && z[1] === 1) || (z[0] === 1 && z[1] === 0); });
        where = `${base} ${e.part}部${e.i}番`;
        if (!hit) no('食い違っていないのに食い違いの話をする', f.食い違い);
      }
      return r;
    }
  });
  // 同じ人の文どうしの食い違い。記録から分かる事（スーツ・遅れて来た人）も1つの文として入れる
  const e = a[0], 仕事 = [e.say, ...list.map((z) => z.t)].some((t) => t && (TAB.get(norm(t)) || []).some((c) => c.src === 'LATE' && c.f.属性));
  if (e.k === 'late' || e.suit) {
    const sure = e.k === 'late' && (仕事 || !!e.suit), t = e.suit ? 'スーツの人' : '遅れて来た人';
    attr.push({ ax: '身分', v: ['社会人'], t, weak: !sure, w: '' });
    if (e.k === 'late') attr.push({ ax: '今日の仕事', v: ['あり'], t, weak: !sure, w: '' });
  }
  for (let i = 0; i < attr.length; i++) for (let j = i + 1; j < attr.length; j++) {
    const A = attr[i], B = attr[j];
    if (A.ax !== B.ax || norm(A.t) === norm(B.t) || A.v.some((v) => B.v.includes(v))) continue;
    where = base;
    (A.weak || B.weak ? ki : ng)('同じ人の話が食い違う', `${A.ax}　「${A.t}」と「${B.t}」`);
  }
}

// 話の続きが、覚えていられる近さにあるか。続き物の3つの言葉・友達同士の2つの質問と突っ込みは、同じ部の中で近くに並ぶ
// 間に通る人は5人まで・間に返す人は4人まで【仮】。画面に出た時の間の秒も測る
const 間人 = 5, 間返し = 4, 秒 = [], 次の段 = new Map();
for (const x of D.STORY) x.l.forEach((t, j) => 次の段.set(norm(t), ['話' + x.id, j]));
for (const x of Object.values(D.TOPIC)) x.q.forEach((t) => 次の段.set(norm(t), ['友', 0]));
for (const t of [...TSU, ...Object.values(D.ATTA).map(norm)]) 次の段.set(t, ['友', 2]);
function 近さ(d, p) {
  const 出 = new Map(), 見る = (list, 名) => { const m = new Map(); for (const h of list) { const e = p.seq.find((z) => z.i === h.i); if (!e) continue; const z = 次の段.get(norm(h.t)); if (!z || (z[0] === '友' ? e.pair == null : e.k !== 'story')) continue; const k = z[0] === '友' ? '友' + e.pair : z[0] + e.id; if (!m.has(k)) m.set(k, []); m.get(k).push({ ...h, s: z[1], e }); } 出.set(名, m); };
  見る(p.seq.filter((e) => e.say).map((e) => ({ i: e.i, t: e.say })), '予定'); 見る(p.heard, '実際');
  where = `種${d.seed} ${p.part}部`;
  for (const [k, a] of 出.get('予定')) if (k[0] === '話') { 見('話の続き'); if (a.map((z) => z.s).join('') !== '012') ng('話が同じ部の中で終わらない', `${k} ${a.map((z) => z.s + 1).join('→')}回目の言葉`); } else if (a.filter((z) => z.s === 0).length !== 2) ng('友達の組の質問が2つでない', k);/* 突っ込みは 遊んだ後に予定へ書き足される */
  for (const [名, m] of 出) for (const [k, a] of m) for (let j = 1; j < a.length; j++) {
    const A = a[j - 1], B = a[j], 人 = B.i - A.i - 1, 返 = p.seq.filter((e) => e.i > A.i && e.i < B.i && (e.eng || e.k === 'kid')).length;
    if (人 > 間人 || 返 > 間返し) ng('話の続きが遠い', `${名} ${k}「${A.t}」から「${B.t}」まで 間に${人}人・返し${返}回`);
    if (名 === '実際' && A.at != null) 秒.push((B.at - A.at) / 1000);
  }
}

// 食い違う答えをしたのに、同じ部で何も言わない
function 突っ込み漏れ(d, P, ppl, 答え, topicOf) {
  for (const k of new Set([...topicOf.keys()].map((x) => x.split('|')[0]))) for (const p of [1, 2, 3]) {
    const before = P[p] && P[p].ans && P[p].ans[k]; if (!before || !P[p] || !P[p].played) continue;
    const z = 答え(k, p); if (!((z[0] === 0 && z[1] === 1) || (z[0] === 1 && z[1] === 0))) continue;
    const ids = new Set(P[p].seq.filter((e) => String(e.pair) === k).map((e) => e.id)); if (!ids.size) continue;
    let out = false; if ((P[p].heard || []).some((h) => TSU.has(norm(h.t)) && [...ppl.get(h.id) || []].some((e) => String(e.pair) === k))) out = true;
    where = `種${d.seed} ${p}部`; if (!out) ng('食い違う答えなのに突っ込みが出ていない', `組${k}`);
  }
}

let days = 0, lines = 0, heard = 0, full = 0;
fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((s, n) => {
  if (!s.trim()) return;
  lines++; where = `${n + 1}行目`;
  try {
    const d = JSON.parse(s);
    if (!Array.isArray(d.parts) || !Number.isInteger(d.n) || d.parts.some((p) => !Array.isArray(p.seq) || !p.seq.length || !Array.isArray(p.heard))) throw new Error('parts・n・seq・heard のどれかが無い');
    一日(d); days++; heard += d.parts.reduce((a, p) => a + p.heard.length, 0); if (d.parts.length === 3 && d.parts.every((p) => p.played)) full++;
  } catch (e) { where = `${n + 1}行目`; ng('記録の形', '読めない　' + e.message); }
});
where = file; if (!lines) ng('記録の形', '1日分も入っていない');

// 3部そろった日があるのに1件も見ていない検査は、働いていないとみなす。突っ込みは出ない日もあるので30日分から見る
if (full) for (const [k, v] of Object.entries(見た)) if (!v && k !== '隣が目当ての人のしぐさ' && (k !== '突っ込み・同じ答えの一言' || full >= 30)) ng('検査が1件も見ていない', k);

const show = (m, 名) => { let a = 0; for (const [k, v] of [...m].sort((x, y) => y[1].length - x[1].length)) { a += v.length; console.log(`\n■ ${名}　${k}　${v.length}件`); for (const x of few ? v.slice(0, 5) : v) console.log('  ' + x); if (few && v.length > 5) console.log(`  …ほか${v.length - 5}件`); } return a; };
const s = show(soft, '気になる'), h = show(found, '矛盾');
if (秒.length) { 秒.sort((a, b) => a - b); const q = (f) => 秒[Math.floor((秒.length - 1) * f)].toFixed(1); console.log(`\n話の続きまでの秒　${秒.length}回　真ん中${q(.5)}　長い方の5%は${q(.95)}以上　最長${q(1)}`); }
console.log('\n見た数　' + Object.entries(見た).map(([k, v]) => k + v).join('／'));
console.log(`\n${days}日分（最後まで遊んだ日 ${full}）　画面に出たセリフ ${heard}　矛盾 ${h}件　気になる ${s}件`);
for (const [k, v] of found) console.log(`  矛盾　${k}　${v.length}件`);
process.exitCode = h ? 1 : 0;
