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
  // 題名の画面の切り替え（#langsel）。選んだら端末に残し、住所の ?lang を外して開き直す（訳の表は最初に読み込むため）
  document.addEventListener('DOMContentLoaded', function () {
    var sel = document.getElementById('langsel'); if (!sel) return; sel.value = l;
    sel.addEventListener('change', function () {
      try { localStorage.setItem(KEY, sel.value); } catch (e) { }
      try { var u = new URL(location.href); u.searchParams.delete('lang'); location.replace(u.toString()); } catch (e) { location.reload(); }
    });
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
