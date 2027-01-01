// 推し転：3部の途中で入れ替わりが解けてからの場面。game.js から道具（K）を受け取って動く。セリフは day-lines.js の ENDING。
// 主人公は 3部の券を持って列の途中にいる普通の1人。推し本人の前を1回だけ通り、そのあと 最後の人を推し本人が見送るのを見届ける。
window.__ENDING = async (K) => {
  const { $, D, story, choose, sleep, person, gen, live, run, pan, MC, react, blog } = K, E = D.ENDING, sc = $('#edsc');
  // 推し本人：服は推しの色。目を少し大きく、いつも笑っている顔にする【仮】
  let f = 31000, idol = gen(f);
  while (!(idol.female && idol.age === 'y' && idol.style === 'long' && !idol.glasses && !idol.hat && idol.hairT !== 'wavy') && f < 31900) idol = gen(++f);
  Object.assign(idol, { top: 'tee', cloth: MC, pc: '#fff', print: 0, short: 0, inn: 0, collarIn: 0, acc: 0, skin: '#F1D3BC', exp: 'smile', cA: -1, cB: -1, ea: 5.2, eo: 2.3, eti: .2, browAr: 1.3, browTail: .6, browTh: 1.1 });
  // 机：人の体の下の端を隠す。本編のお見送りの机と同じ色
  const desk = (e) => { const d = document.createElement('div'); d.className = 'edk'; d.style.top = e.offsetTop + e.offsetHeight - 14 + 'px'; sc.appendChild(d); };
  const fig = (p, cls) => { const e = document.createElement('div'); e.className = 'edf ' + (cls || ''); for (const q in p.mvars || {}) e.style.setProperty(q, p.mvars[q]); e.innerHTML = `<div class="stp"><svg viewBox="37 4 126 180" aria-hidden="true">${person(p, 1)}</svg></div>`; sc.appendChild(e); return e; };
  // 本人の手：遊んでいる間の自分の手と同じ絵（同じ衣装）で振る
  const te = (e) => e.insertAdjacentHTML('afterbegin', `<svg class="edh" viewBox="0 0 100 140" aria-hidden="true"><path d="M23.7,112 L76.3,112 C82,178 62,214 30,232 Q-20,262 -70,240 L-60,180 Q12,190 23.7,112Z" fill="${MC}"/>${$('#hands .hl').innerHTML}<path d="M76.3,112 C82,178 62,214 30,232 Q-20,262 -70,240 L-68,228 Q-16,246 22,222 Q62,196 66,112Z" fill="#000" opacity=".12"/></svg>`);
  const go = (e, a, b, ms, ease) => { e.style.left = b + '%'; return e.animate([{ left: a + '%' }, { left: b + '%' }], { duration: ms, easing: ease || 'linear', fill: 'forwards' }).finished.catch(() => {}); };
  const wipe = (c) => { sc.textContent = ''; sc.className = c || ''; }, tell = (who, t) => story([].concat(t).map((x) => ({ who, t: x })), { bg: 'mall' });
  const bub = (e, t) => { const b = document.createElement('div'); b.className = 'edb'; K.phr(b, t); sc.appendChild(b); return b; };
  const others = run.seq.slice(run.snapAt, run.shAt).map((g) => g.per).filter((x, i, a) => a.indexOf(x) === i && !x.suit && x.layer !== 'kid');
  const last = run.seq[run.N - 1].per;
  // 気がつくと 列の途中にいる
  K.show('story'); wipe('line');
  others.slice(0, 3).forEach((x, i) => { const e = fig(Object.assign({}, x.p, { back: 1, hat: 0, acc: 0, glasses: 0 }), 'bk'); e.style.left = [18, 50, 82][i] + '%'; });
  sc.insertAdjacentHTML('beforeend', '<div class="edt" aria-hidden="true"><i>3部</i><b>お見送り会 参加券</b></div>');
  if (!await tell('', E.snap) || !live()) return false;
  if (!await tell('スタッフ', E.staff)) return false;
  // 前のほうに 本人がいる
  wipe('far'); { const e = fig(idol, 'id'); e.style.left = '50%'; desk(e); react(e, 'good'); te(e); (others.length > 4 ? others.slice(3, 5) : others.slice(0, 2)).forEach((x, i) => { const g = fig(Object.assign({}, x.p, { back: 1, hat: 0, acc: 0, glasses: 0 }), 'bk'); g.style.left = [16, 84][i] + '%'; }); }
  if (!await tell('', E.near)) return false;
  // 本人の前を1回だけ通る。止まらない。選ばなくても 通り過ぎる
  wipe('meet'); $('#sdlg').hidden = true;
  const me = fig(idol, 'nr'), W = 6200 / K.speed, mv = go(me, -28, 145, W); react(me, 'good'); te(me);
  const b = bub(me, E.meet), box = $('#schoices'); let pick = null;
  const ch = choose(box, E.a.map((t, i) => ({ t, v: i }))).then((v) => { pick = v; if (!live()) return; react(me, 'good', true); K.phr(b, E.r[v]); });
  await Promise.race([mv, ch]); if (!live()) return false; await mv; if (!live()) return false;
  box.innerHTML = ''; $('#sdlg').hidden = false; b.remove();
  if (!await tell('', E.after)) return false;
  // 外から見ている：滑り込んだスーツの人 → 往復してくる人 → 最後の1人
  wipe('side'); const id = fig(idol, 'id'); id.style.left = '24%'; desk(id); react(id, 'good'); id.classList.add('sd2');
  const come = async (p) => { const e = fig(p, 'fn'); await go(e, 125, 62, 900 / K.speed, 'ease-out'); return e; }, leave = async (e) => { await go(e, 62, -30, 1100 / K.speed, 'ease-in'); e.remove(); };
  let e = await come(run.suit.p); if (!live() || !await tell('スーツの人', '「' + E.suit + '」')) return false; react(id, 'good'); react(e, 'good', true); if (!await tell('推し', E.suitr)) return false; await leave(e);
  for (const [q, a] of pan ? E.pan : E.els) { if (!live()) return false; e = await come(last.p); if (!await tell('最後の人', q)) return false; react(id, 'good'); react(e, 'good', true); if (!await tell('推し', a)) return false; await leave(e); }
  e = await come(last.p); if (!live() || !await tell('', E.loop)) return false;
  react(id, 'good'); id.classList.remove('sd2'); if (!await tell('', E.look)) return false;
  id.classList.add('sd2'); if (!live() || !await tell('最後の人', E.last)) return false; react(id, 'good', true); react(e, 'good', true); if (!await tell('推し', E.lastr)) return false; await leave(e);
  // 深いおじぎ：正面のまま頭が下がって、頭のてっぺんと分け目が見える形に描き替える。目は閉じる
  {
    const svg = (p) => { const d = document.createElement('div'); d.innerHTML = `<svg viewBox="37 4 126 180" aria-hidden="true">${person(Object.assign({}, idol, { bl: 0, tail: 0 }, p))}</svg>`; return d; };
    const cap = svg({ back: 1 }), hair = [...cap.querySelectorAll('.head > path')].slice(-2), b = svg({ mw: 3 }), h = b.querySelector('.head'), hc = idol.hair;
    h.insertAdjacentHTML('afterbegin', [-1, 1].map((s) => `<path d="M${100 + s * 30},72 L${100 + s * 33},132 Q${100 + s * 27},140 ${100 + s * 17},131 L${100 + s * 14},70Z" fill="${hc}"/>`).join(''));
    h.insertAdjacentHTML('beforeend', `${cap.querySelector('defs').outerHTML}<clipPath id="bowc"><path d="M50,0 H150 V92 Q132,118 100,120 Q68,118 50,92Z"/></clipPath><g clip-path="url(#bowc)">${hair.map((x) => x.outerHTML).join('')}<path d="M100,31 Q102,54 100,84" stroke="${idol.skin}" stroke-width="1.5" stroke-linecap="round" opacity=".85" fill="none"/></g>`);
    id.querySelector('.stp').innerHTML = b.innerHTML;
  }
  id.classList.add('bow'); if (!await tell('', E.bow)) return false;
  wipe('home'); if (!await story([{ t: E.home }], { bg: 'out' })) return false;
  await blog(pan ? D.BLOG.endPan : D.BLOG.endEls); wipe();
  return live();
};
