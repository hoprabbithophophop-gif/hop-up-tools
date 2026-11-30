// 保存する動画の見どころ選び。撮った時の操作の記録から、カメラを触った瞬間の前後を数秒ずつ拾う。
// 触った所が少ない回は、推しがいちばんよく見えていた数秒を足す。

/** 1つの見どころ(秒) */
export interface Clip { from: number; to: number; why: "op" | "best" }

/** 触った瞬間の前を何秒、後を何秒入れるか【仮】 */
export const CLIP_BEFORE = 1;
export const CLIP_AFTER = 3;
/** 見どころの数の上限と、少ない時に足して揃える数【仮】 */
export const CLIP_MAX = 4;
export const CLIP_MIN = 3;

/**
 * frames: 1刻みごとに REC 個の値。zoomAt/raiseAt/stepAt/gainAt はその刻みの中の位置。
 * tick: 1刻みの秒、ticks: 記録の刻みの数、len: 曲の長さ(秒)。
 */
export function pickClips(frames: Float32Array, ticks: number, rec: number, tick: number, len: number,
  at: { zoom: number; raise: number; step: number; gain: number }): Clip[] {
  const v = (i: number, k: number) => frames[i * rec + k];
  // 触った瞬間: 寄り・腕の高さ・半歩のどれかが前の刻みから変わった所(1秒以内に続けて触ったら1回とみなす)
  const ops: number[] = [];
  let lastOp = -Infinity;
  for (let i = 1; i < ticks; i++) {
    const moved = Math.abs(v(i, at.zoom) - v(i - 1, at.zoom)) > 0.02 || Math.abs(v(i, at.raise) - v(i - 1, at.raise)) > 0.02 || v(i, at.step) !== v(i - 1, at.step);
    if (!moved) continue;
    const t = i * tick;
    if (t - lastOp > 1) ops.push(t);
    lastOp = t;
  }
  const clamp = (a: number, b: number): Clip | null => {
    const from = Math.max(0, a), to = Math.min(len, b);
    return to - from > 0.5 ? { from, to, why: "op" } : null;
  };
  let clips: Clip[] = [];
  for (const t of ops) {
    const c = clamp(t - CLIP_BEFORE, t + CLIP_AFTER);
    if (!c) continue;
    const prev = clips[clips.length - 1];
    if (prev && c.from <= prev.to) prev.to = Math.max(prev.to, c.to);
    else clips.push(c);
  }
  // 多すぎる時は、曲の中で散らばるように選ぶ
  if (clips.length > CLIP_MAX) {
    const pick: Clip[] = [];
    for (let k = 0; k < CLIP_MAX; k++) pick.push(clips[Math.round((k * (clips.length - 1)) / (CLIP_MAX - 1))]);
    clips = pick;
  }
  // 少ない時は、推しがいちばんよく見えていた4秒を、重ならないように足す
  const win = CLIP_BEFORE + CLIP_AFTER, wn = Math.max(1, Math.round(win / tick));
  const sums = new Float64Array(Math.max(0, ticks - wn + 1));
  if (ticks >= wn) {
    let s = 0;
    for (let i = 0; i < wn; i++) s += v(i, at.gain);
    sums[0] = s;
    for (let i = 1; i + wn <= ticks; i++) { s += v(i + wn - 1, at.gain) - v(i - 1, at.gain); sums[i] = s; }
  }
  while (clips.length < CLIP_MIN && sums.length) {
    let best = -1, bv = -1;
    for (let i = 0; i < sums.length; i++) {
      const from = i * tick, to = from + win;
      if (clips.some((c) => from < c.to + 0.5 && to > c.from - 0.5)) continue;
      if (sums[i] > bv) { bv = sums[i]; best = i; }
    }
    if (best < 0) break;
    clips.push({ from: best * tick, to: Math.min(len, best * tick + win), why: "best" });
  }
  return clips.sort((a, b) => a.from - b.from);
}

/** 見どころを全部つないだ長さ(秒) */
export function clipsLen(clips: Clip[]): number {
  return clips.reduce((a, c) => a + (c.to - c.from), 0);
}
