// 推し転：どの言葉で見せるかを決める。日本語の時は何もしない。
// 決め方（上ほど強い）: ①住所の後ろの ?lang=th・ko・tw・en（確かめ用。端末には残さない） ②題名の画面の切り替えで選んだ言葉（端末に oshiten_lang として残す）
//   ③初めての時は スマホの言葉の設定（日本語なら日本語。訳がある言葉はその言葉。中国語は繁体字。それ以外は英語）
// 言葉ごとの訳は lang/<言葉>.js に置き、日本語の文をそのまま見出しにした対応表として読み込む。
(function () {
  var OK = ['th', 'ko', 'tw', 'en'];
  // ページの言葉の札（読み上げや字の形の選び方に使われる）
  var TAG = { th: 'th', ko: 'ko', tw: 'zh-TW', en: 'en' };
  // その言葉の字が入った書体（英語は日本語の書体に字があるので足さない）
  var FONT = { th: 'Noto+Sans+Thai:wght@500;700;900&family=Kanit:wght@900', ko: 'Noto+Sans+KR:wght@500;700;900&family=Black+Han+Sans', tw: 'Noto+Sans+TC:wght@500;700;900' };
  var FAM = { th: '"Noto Sans Thai"', ko: '"Noto Sans KR"', tw: '"Noto Sans TC"' };
  // 台湾は 漢字の形を台湾の形にしたいので、その書体を日本語の書体より先に使う
  var FIRST = { tw: true };
  var ALL = ['ja'].concat(OK), KEY = 'oshiten_lang';
  // スマホの言葉の設定から選ぶ
  var auto = function () {
    var ls = []; try { ls = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || '']; } catch (e) { }
    var p = String(ls[0] || '').toLowerCase();
    if (!p || p.indexOf('ja') === 0) return 'ja';
    if (p.indexOf('th') === 0) return 'th';
    if (p.indexOf('ko') === 0) return 'ko';
    if (p.indexOf('zh') === 0) return 'tw';
    return 'en';
  };
  var l = null, q = null, saved = null;
  try { q = new URLSearchParams(location.search).get('lang'); } catch (e) { }
  try { saved = localStorage.getItem(KEY); } catch (e) { }
  if (q && ALL.indexOf(q) >= 0) l = q; else if (saved && ALL.indexOf(saved) >= 0) l = saved; else l = auto();
  window.__LANG = l;
  // 名場面の動画（キャンバス）で訳を描く時の書体。英語は日本語の書体のまま
  window.__FAM = ({ th: '"Noto Sans Thai"', ko: '"Noto Sans KR"', tw: '"Noto Sans TC"' })[l] || '';
  // 題名の画面の言語の切り替え（色えらびの箱の下の行 #lgbtn と、押すと開く小窓 #lgdlg。Hop 決定 2026-12-02）
  // 選んだら端末に残し、住所の ?lang を外して開き直す（訳の表は最初に読み込むため）。
  // 開き直した後は、ページを開いた回として数えない印と、キーボードで選んだ時は言語の行へ戻る印を、このタブの中だけに残す
  var NAME = { ja: '日本語', en: 'English', ko: '한국어', tw: '繁體中文', th: 'ไทย' };
  // 行と小窓の見出し。英語はどの言葉の時も添える（読めない言葉の画面でも見つけられるように）【仮：ko・tw・th の語】
  var HEAD = { ja: '言語 / Language', en: 'Language', ko: '언어 / Language', tw: '語言 / Language', th: 'ภาษา / Language' };
  var RK = 'oshiten_relang';
  try { var rv = sessionStorage.getItem(RK); if (rv) { sessionStorage.removeItem(RK); window.__RELANG = rv; } } catch (e) { }
  document.addEventListener('DOMContentLoaded', function () {
    var btn = document.getElementById('lgbtn'), dlg = document.getElementById('lgdlg'); if (!btn || !dlg) return;
    var box = dlg.querySelector('.bx'), list = document.getElementById('lglist'), x = document.getElementById('lgx');
    document.getElementById('lgk').textContent = HEAD[l]; document.getElementById('lgh').textContent = HEAD[l];
    var v = document.getElementById('lgv'); v.textContent = NAME[l]; v.lang = l === 'tw' ? 'zh-TW' : l;
    btn.setAttribute('aria-label', HEAD[l] + ': ' + NAME[l]);
    // 並びは固定（前の選ぶ欄と同じ順）。今の言葉を先頭に動かさない
    ['ja', 'en', 'ko', 'tw', 'th'].forEach(function (k) {
      var b = document.createElement('button'); b.type = 'button'; b.dataset.l = k; b.lang = k === 'tw' ? 'zh-TW' : k;
      var n = document.createElement('span'); n.textContent = NAME[k]; b.appendChild(n);
      if (k === l) { b.setAttribute('aria-current', 'true'); var c = document.createElement('span'); c.className = 'ck'; c.setAttribute('aria-hidden', 'true'); c.textContent = '✓'; b.appendChild(c); }
      b.addEventListener('click', function (e) {
        if (k === l) { close(true); return; }
        try { localStorage.setItem(KEY, k); } catch (er) { }
        try { sessionStorage.setItem(RK, e.detail === 0 ? 'k' : 'p'); } catch (er) { }
        try { var u = new URL(location.href); u.searchParams.delete('lang'); location.replace(u.toString()); } catch (er) { location.reload(); }
      });
      list.appendChild(b);
    });
    var hist = false, at = 0;
    var place = function () { var r = btn.getBoundingClientRect(), h = box.offsetHeight, top = r.top - 8 - h; box.style.top = Math.max(8, top) + 'px'; };
    var open = function () {
      at = Date.now(); dlg.hidden = false; btn.setAttribute('aria-expanded', 'true'); place();
      var cur = list.querySelector('[aria-current]'); if (cur) cur.focus();
      try { history.pushState({ oshitenLang: 1 }, ''); hist = true; } catch (e) { }
    };
    // back=true の時は 戻るの記録も1つ戻す（開いた時に積んだ分）。戻るボタンで閉じた時は もう戻っているので戻さない
    var close = function (back) {
      if (dlg.hidden) return; dlg.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.focus();
      if (back && hist) { hist = false; try { history.back(); } catch (e) { } }
    };
    btn.addEventListener('click', function (e) { e.stopPropagation(); open(); });
    x.addEventListener('click', function () { close(true); });
    // 開いた直後の外の押しは無視する（行を2回続けて押した時に、2回目で閉じてしまわないように）
    dlg.addEventListener('click', function (e) { if (e.target === dlg && Date.now() - at > 400) close(true); });
    dlg.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); close(true); return; }
      if (e.key !== 'Tab') return;
      var f = [x].concat([].slice.call(list.querySelectorAll('button'))), i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    });
    addEventListener('popstate', function () { if (!dlg.hidden) { hist = false; close(false); } });
    addEventListener('resize', function () { if (!dlg.hidden) place(); });
  });
  if (l === 'ja') return;
  var tag = TAG[l]; document.documentElement.lang = tag;
  // 訳の表を、ゲーム本体より先に読み込む
  document.write('<script src="./lang/' + l + '.js"><\/script>');
  if (FONT[l]) { var k = document.createElement('link'); k.rel = 'stylesheet'; k.href = 'https://fonts.googleapis.com/css2?family=' + FONT[l] + '&display=swap'; document.head.appendChild(k); }
  var jp = '"Hiragino Sans","Noto Sans JP","Yu Gothic"', dj = '"Dela Gothic One","Hiragino Sans","Noto Sans JP","Noto Sans CJK JP"', sel = 'html[lang="' + tag + '"]';
  // その言葉の書体が無い言葉（英語）は 日本語の書体のまま。台湾は 日本語の書体より先、ほかは後ろに足す
  var fam = FAM[l], body = !fam ? jp : FIRST[l] ? fam + ',' + jp : jp + ',' + fam, disp = !fam ? dj : FIRST[l] ? fam + ',' + dj : dj + ',' + fam;
  var s = document.createElement('style');
  s.textContent = sel + ' body{font-family:' + body + ',system-ui,sans-serif}' +
    sel + '{--display:' + disp + ',sans-serif}' +
    // 韓国語は そのままだと言葉の途中でも折り返すので、言葉の切れ目（空白）で折る。英語も同じ
    (l === 'ko' || l === 'en' ? sel + ' body{word-break:keep-all;overflow-wrap:anywhere}' : '');
  document.head.appendChild(s);
})();
