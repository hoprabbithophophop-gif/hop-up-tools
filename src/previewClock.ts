// 【保存まで通しで確かめる枝 feature/kiyono-bd-savecheck だけの仕掛け。本線にも feature/kiyono-bd にも混ぜない】
// 1) ページの時計を「2026-12-22 0:00:30（日本時間）」から進むようにずらす。それ以外は 23247e4 と同じ。
// 2) 保存は本物の本番の受付へ送る。試しの記録と見分けるため、遊んだ人の番号の頭に「test-check-」の目印を付ける。
// 3) いっしょに遊んでいる人の部屋（リアルタイム）は、本物とは別の部屋名にしてある（useHiTensionRealtime.ts）。
const TARGET = Date.parse("2026-12-22T00:00:30+09:00");
const RealDate = Date;
const SHIFT = TARGET - RealDate.now();
// deno-lint-ignore no-explicit-any
const Shifted: any = function (this: unknown, ...args: unknown[]) {
  if (!(this instanceof Shifted)) return new RealDate(RealDate.now() + SHIFT).toString();
  // @ts-expect-error 引数はそのまま渡す
  return args.length === 0 ? new RealDate(RealDate.now() + SHIFT) : new RealDate(...args);
};
Shifted.prototype = RealDate.prototype;
Shifted.now = () => RealDate.now() + SHIFT;
Shifted.parse = RealDate.parse;
Shifted.UTC = RealDate.UTC;
(globalThis as unknown as { Date: unknown }).Date = Shifted;

try {
  const KEY = "hi_tension:anonymous_session_id";
  const cur = localStorage.getItem(KEY);
  if (!cur || !cur.startsWith("test-check-")) {
    localStorage.setItem(KEY, "test-check-20261221-kiyono-savecheck-" + Math.random().toString(36).slice(2, 8));
  }
} catch { /* 無視 */ }
export {};
