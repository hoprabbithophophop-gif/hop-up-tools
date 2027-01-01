// 推し転：1日3部の予定表。画面には触らない（ここだけで、人・部・話の決まりが決まる）。
// 1日の記録は この端末の中だけに残す（鍵は oshiten_day）。サーバーへは送らない。
//
// 人の予定表の札
//   k     … story 続き物の常連 ／ trait 特徴を1つ持つ常連 ／ friend 友達同士の常連 ／ next 隣のメンバーが目当て ／ late 3部だけに間に合った人
//           shuttle 最後に1人で往復する人 ／ kid 子ども連れ ／ one 1つの部だけに来る人
//   pt    … 来る部（例 [1,2,3]）
//   first … 初めて来た人か ／ tgt … 目当て（me＝自分 ／ 0〜3＝ほかのメンバー ／ box＝箱推し）
//   laps  … その部で持っている券の枚数
// セリフの札（F）。その人の予定表に合う時だけ言える
//   first 初めての人だけ ／ reg 前から来ている人だけ ／ me 自分が目当ての人だけ ／ saw 今日のライブを見た人だけ ／ cd10 1日で10枚持っている人だけ
//   home どこから来たか・occ 最近の節目・since いつから好きか … 1人に1つだけ ／ seat 席（1人に1つ） ／ job 働いている・stu 学生 … 両方は言わない
//   local この街の人（遠くから来た人は言わない） ／ age 若い人だけ
window.__DAY = (() => {
  const L = window.__LINES, D = window.__DAYLINES, VER = 1;
  const F = {
    '今日が初めてです！': { first: 1 }, 'いつもありがとう！': { reg: 1 }, '前に言ってた ほら あの映画…': { reg: 1 }, '前の髪型のほうが… いや今も！ 今も！': { reg: 1 },
    '受験おわって来ました': { occ: 1, stu: 1, age: 'y' }, '就職決まりました！': { occ: 1, stu: 1, age: 'y' }, '明日 誕生日なんです！': { occ: 1 }, '結婚しました！ 推しは別です！': { occ: 1, age2: 1, wed: 3 }, '結婚してください！': { wed: 2 },
    '転職しました！': { occ: 1, job: 1, age2: 1 }, 'やっと有休取れました！': { occ: 1, job: 1 }, '仕事つらいけど また頑張れます': { job: 1 },
    '5年間ずっと好きです': { since: 1, reg: 1, me: 1 }, 'デビューの時から見てます': { since: 1, reg: 1 }, '箱推しでしたが 今日決めました': { since: 1, me: 1, rel: 3 }, 'ずっと推してます': { since: 1, me: 1, rel: 9 }, 'ずっと支えにしてます': { rel: 9 }, '友達に誘われて来ました': { rel: 2 },
    '一番好きです！': { me: 1 }, '推しててよかった': { me: 1, one: 2, rel: 9 }, '一生ついていきます': { me: 1 }, '生まれ変わっても推します': { me: 1 }, '名前 覚えてもらいたいです': { me: 1 }, '推しが尊くて無理': { me: 1 }, 'うちら全員推しです！': { me: 1 },
    'ライブ あっという間でした！': { saw: 1 }, '最前で見てました！': { saw: 1, seat: 1 }, '声が枯れました！': { saw: 1 }, '今日のMC めっちゃ笑いました': { saw: 1 }, 'アンコール 泣きました': { saw: 1 }, 'ダンスきれっきれでした': { saw: 1 }, '今日のBメロの表情 最高でした': { saw: 1 }, '今日も最高でした！': { saw: 1, reg: 1 },
    '今日 一番後ろだったけど 見えた？': { saw: 1, seat: 2 }, '今日の2曲目の、あの、あそこの…': { saw: 1 }, 'あのね 最後の曲でね 目が…': { saw: 1 }, 'ダンスの あの くるって回るとこ…': { saw: 1 },
    'CD10枚買いました！': { cd10: 1 }, '前にも来たの 覚えてる？': { reg: 1 }, 'あと80年 通います！': { one: 2, age: 'y' },
    // 初めて会った時だけの言い方。1つの部だけに来る人が 1周目に言う。初めて来た人だけの物には first も付ける
    '本物だ…！ 動いてる！': { first: 1 }, '近くで見ると 本物っぽいですね！ …本物！': { first: 1 }, '年上だと思ってました！ …しっかりしてて！': { first: 1, rel: 4 }, 'テレビで見るより普通！ …あ いい意味で！': { first: 1 }, '思ってたより 声ひくいんですね！ …あっ': { first: 1 }, '会えるのを ずっと待ってました': { one: 1 }, 'また この街に来てくれる？': { local: 1 }, 'こっちの名物 もう食べた？': { local: 1 }
  };
  for (const t of L.SAY.遠征) F[t] = { home: 1 };
  // 続き物の人の話と ぶつかる文は、その人には言わせない（最近推し始めた人・結婚している人）
  const NOT = { 's:chair': ['寿命のびました', 'ずっと支えにしてます', '5年間ずっと好きです', 'ずっと推してます', 'デビューの時から見てます'], 's:count': ['まばたき忘れてました'], 's:glasses': ['視力よくなった気がする'], 's:gift': ['結婚してください！', '結婚しました！ 推しは別です！'] };
  // 友達同士の人が聞いてくる話題は、ほかの人には聞かせない（同じ話を何人にも聞かれると、食い違いの話が分からなくなる）
  const TOPICAL = new Set(['ご飯食べた？', '昨日 ちゃんと寝た？', '朝ごはんは パン？ ごはん？', '最近 ハマってるもの ある？']);
  const mul = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const shf = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
  const TOP = ['sleep', 'food', 'hobby'], topicOf = (pair, part) => TOP[(pair + part - 1) % 3];
  // 前の人・後ろの人のメンバー（番号）。部ごとに並びが替わる
  const SIDE = { 1: [0, 1], 2: [2, 0], 3: [1, 3] };
  const LOOK = { f: (p) => p.female, m: (p) => !p.female, y: (p) => p.age === 'y', o: (p) => p.age === 'o', my: (p) => !p.female && p.age === 'y', mo: (p) => !p.female && p.age !== 'y', g: (p) => p.glasses, t: (p) => p.h >= 180 };
  // 1日の顔ぶれを決める。並び順が そのまま「人数が少ない回に残す順」。face は姿の種（game.js の gen に渡す数）
  function make(seed, gen, featFaces) {
    const r = mul(seed ^ 0x3b0), P = [], used = new Set(), add = (x) => { used.add(x.face); P.push(Object.assign({ pt: [1, 2, 3], first: 0, tgt: 'me' }, x)); };
    const face = (base, ok) => { let f = base; for (let n = 0; n < 900; n++) { f = base + n; if (!used.has(f) && (!ok || ok(gen(f)))) break; } return f; };
    const st = D.STORY.slice(0, 5), rest = shf(D.STORY.slice(5), r).slice(0, 15), tr = shf(D.TRAIT, r);
    st.forEach((s, i) => add({ id: 's:' + s.id, k: 'story', face: featFaces[i], feat: 1, heavy: 1 }));
    const S = rest.map((s) => ({ id: 's:' + s.id, k: 'story', face: face(5200 + hash(s.id) % 30000, LOOK[s.look]) }));
    const T = tr.map((s) => ({ id: 't:' + s.id, k: 'trait', face: face(5200 + hash(s.id) % 30000, LOOK[s.look]) }));
    const pals = [0, 1, 2].map((q) => [0, 1].map((w) => ({ id: 'f:' + q + w, k: 'friend', pair: q, side: w, face: face(60000 + Math.floor(r() * 9000), LOOK.y) })));
    pals[0].forEach(add); [...T.slice(0, 2), ...S.slice(0, 2)].forEach(add); pals[1].forEach(add); pals[2].forEach(add);
    const a = S.slice(2), b = T.slice(2); while (a.length || b.length) { if (b.length) add(b.shift()); if (a.length) add(a.shift()); }
    // 何回も並ぶ人・1日で10枚持っている人・推しの色を着ている人
    const reg = P.filter((x) => !x.feat), cd = reg.find((q) => q.k === 'trait' && !trait(q).s); cd.cd10 = 1;
    shf(reg.slice(4, 30).filter((x) => x.k !== 'friend' && !x.cd10), r).slice(0, 7).forEach((x) => (x.heavy = 1));
    shf(reg.slice(0, 24).filter((x) => { const p = gen(x.face); return x.k !== 'friend' && !x.cd10 && (!p.female || p.age === 'y'); }), r).slice(0, 2).forEach((x, i) => (x.mc = i ? 'acc' : 'wear'));
    const N = [], nx = (i, t) => N.push({ id: 'n:' + i, k: 'next', tgt: t, first: 0, pt: [1, 2, 3].filter((q) => SIDE[q].includes(t)), face: face(70000 + Math.floor(r() * 9000)) });
    [0, 1, 2, 3, 0, 1, 2, 3].forEach((t, i) => nx(i, t));
    const late = [0, 1, 2].map((i) => ({ id: 'l:' + i, k: 'late', pt: [3], first: 0, tgt: 'me', n: i, face: face(80000 + Math.floor(r() * 9000), (p) => p.age !== 'o') }));
    late.push({ id: 'l:suit', k: 'late', pt: [3], first: 0, tgt: 'me', suit: 1, face: face(80000 + Math.floor(r() * 9000), (p) => !p.female && p.age === 'm' && !p.glasses) });
    const sh = { id: 'sh', k: 'shuttle', pt: [1, 2, 3], first: 0, tgt: 'me', face: face(90000, (p) => !p.female && p.age === 'm' && p.glasses) };
    return { v: VER, seed, next: 1, ppl: P, near: N, late, sh, ans: {}, rg: [], pan: 0, bd: 1 + Math.floor(r() * 3) };
  }
  // 記録を読み戻す。形が1つでも違えば null（1部から始める）。顔ぶれそのものを残してあるので、作り方が変わっても 続きの部は同じ人で遊べる
  function read(s) {
    try {
      const d = JSON.parse(s); if (!d || d.v !== VER || ![1, 2, 3].includes(d.next) || !Number.isInteger(d.seed) || !Array.isArray(d.ppl) || d.ppl.length < 20 || d.ppl.length > 60 || !Array.isArray(d.near) || !Array.isArray(d.late) || !d.sh || !d.ans || typeof d.ans !== 'object' || !Array.isArray(d.rg)) return null;
      for (const x of [...d.ppl, ...d.near, ...d.late, d.sh]) if (!x || typeof x.id !== 'string' || !Number.isInteger(x.face) || !Array.isArray(x.pt)) return null;
      if (d.near.length < 8 || d.late.length < 4 || !d.late.some((x) => x.suit) || d.ppl.filter((x) => x.feat).length !== 5) return null;
      for (const x of d.ppl) if (x.k === 'story' ? !story(x) : x.k === 'trait' ? !trait(x) : !(x.k === 'friend' && [0, 1, 2].includes(x.pair) && [0, 1].includes(x.side))) return null;
      for (const [a, k] of [[d.near, 'next'], [d.late, 'late']]) for (const x of a) if (x.k !== k || (k === 'late' && !x.suit && ![0, 1, 2].includes(x.n))) return null;
      return d;
    } catch (e) { return null; }
  }
  const story = (x) => D.STORY.find((s) => 's:' + s.id === x.id), trait = (x) => D.TRAIT.find((s) => 't:' + s.id === x.id);
  // 人数ごとの数。300枚の時が元の数で、少ない回は人数に合わせて減らす。子ども連れ・往復する人・隣が目当ての人・友達同士・いつもの5人は、一番少ない回でも必ず入る
  function size(n, part) {
    const k = n / 300;
    return { reg: Math.min(50, Math.max(9, Math.round(50 * k))), kids: 5, kids6: n >= 150, near: n >= 200 ? 2 : 1, nearLap: n >= 200 ? 3 : n >= 100 ? 2 : 1, sh: n >= 200 ? 10 : n >= 100 ? 8 : 6, late: part === 3 ? (n >= 200 ? 3 : 1) : 0 };
  }
  // この人が この文を言ってよいか。言ったら約束が1つ増える札（home・occ など）は take で覚える
  const ok = (x, t, lap) => {
    const one0 = x.k === 'one'; if (!one0 && x.part && x.k !== 'late' && (L.SAY.静.includes(t) ? L.SAY.静.indexOf(t) !== (hash(x.id) + x.part) % L.SAY.静.length : hash(t + x.id) % 3 !== x.part - 1)) return false; // 何部にも来る人には、部ごとに違う文の束を割り当てる。同じ人が部をまたいで同じ事を言わない
    if (NOT[x.id] && NOT[x.id].includes(t)) return false;
    const f = F[t]; if (!f) return true; if (f.one && !(one0 && (f.one > 1 || lap === 1))) return false; if (f.first && !(x.first && lap === 1)) return false; if (f.reg && x.first) return false; if (f.me && x.tgt !== 'me') return false; if (f.saw && x.k === 'late') return false; if (f.cd10 && !x.cd10) return false;
    const mem = x.mem || {}, one = x.k === 'one'; for (const q of ['home', 'occ', 'since']) if (f[q] && (!one || mem[q])) return false;
    if (f.wed && mem.wed && mem.wed !== f.wed) return false; if (f.rel && mem.rel && mem.rel !== f.rel) return false; // ファンになった時の話は 1人に1種類だけ。9＝前からずっと、2＝友達に誘われた、3＝今日決めた、4＝今日初めて会った
    if (f.seat && (!one || (mem.seat && mem.seat !== f.seat))) return false; if (f.job && (!one || mem.stu)) return false; if (f.stu && (!one || mem.job)) return false;
    if (f.local && (!one || mem.home)) return false; if (f.home && mem.local) return false; if (f.age && x.p.age !== f.age) return false; if (f.age2 && x.p.age === 'y') return false; return true;
  };
  const take = (x, t) => { const f = F[t], m = x.mem || (x.mem = {}); for (const q in f || {}) m[q] = f[q] === 1 ? t : f[q]; if (f && f.seat) m.seat = f.seat; };
  // 前の部で 友達同士に違う答えをしたか。返り値は xy / yx（食い違い）・same（同じ）・null（聞かれていない、どちらとも言っていない）
  const clash = (d, part, pair) => { const a = d.ans[part] && d.ans[part][pair]; if (!a || a[0] == null || a[1] == null || a[0] > 1 || a[1] > 1) return null; return a[0] === a[1] ? 'same' : a[0] === 0 ? 'xy' : 'yx'; };
  const anyClash = (d) => { for (const p of [1, 2]) for (const q of [0, 1, 2]) { const c = clash(d, p, q); if (c === 'xy' || c === 'yx') return topicOf(q, p); } return null; };
  return { VER, F, TOPICAL, SIDE, TOP, topicOf, make, read, size, ok, take, clash, anyClash, story, trait, hash, mul, shf };
})();
