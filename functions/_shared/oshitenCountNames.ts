// 推し転の数える受付係（/api/oshiten-count）が、まとめて受け取ってよい名前の一覧（Hop 決定 2026-12-25「集める情報は全部足そう」）。
// 名前はここにある物だけを数える。外から好きな名前を送られても、棚の行は増えない。
// 画面（public/oshiten/game.js）の countStart・countEnd と同じ並び。片方を変えたら、もう片方も直す。

/** 始まった時の、表示している言葉 */
const LANGS = ["ja", "en", "ko", "th", "tw"];
/** 選んだ推しの色（game.js の MCA と同じ24色）。自分で作った色は「own」の1つにまとめ、色の値は受け取らない。選ばずに始めた時は「auto」 */
export const OSHITEN_COLORS = ["F7A8C4", "E84C7A", "D6248C", "E0353B", "9B2335", "F58A73", "F0862C", "EBBE22", "EBDC3A", "9CCB3B", "2BAE66", "1E6B45", "5CCFB8", "1AA3A3", "35B4E6", "A5D8F3", "3A6BDD", "23346E", "9457E0", "C3A6EE", "8A5A3C", "FFFFFF", "A9ADB5", "26262B"];
/** 点を10点ごとに分けた物（70点台は p_70） */
const POINTS = Array.from({ length: 11 }, (_, i) => `p_${i * 10}`);
/** 話しかけの種類：聞いてくる人・口がすべった人・言い切れなかった人・推しの色の人・また来た人・初めての人・連れの人・いつもの人・重い話・ほか */
const KINDS = ["ask", "slip", "drift", "mc", "rep", "new", "grp", "cast", "deep", "n"];
/** 返しの結果：合った・まあまあ・合わない・間に合わなかった・最後の区間で間に合わなかった */
const ENDS = ["g", "n", "b", "p", "h"];

export const OSHITEN_BATCH_NAMES: ReadonlySet<string> = new Set([
  ...LANGS.map((l) => `l_${l}`),
  ...OSHITEN_COLORS.map((c) => `c_${c}`),
  "c_own",
  "c_auto",
  "again",
  ...POINTS,
  ...KINDS.flatMap((k) => ENDS.map((e) => `k_${k}_${e}`)),
]);
