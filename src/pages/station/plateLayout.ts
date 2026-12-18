// 最初の1画面の置き方の決まり（立体の舞台と平面の絵の両方が使う）。
// - 吹き出しは、うさぎの床のすぐ上（画面の下のほう）に出る。札は吹き出しより上に置き、吹き出しに重ねない。
// - 札（行き先表示・建設中の札）が低い画面で互いや吹き出しに重なった時に、少しだけずらして避ける。
//   札は「横の真ん中・下の端」を点に合わせる形（translate(-50%,-100%)）。
export type PlateBox = { key: string; x: number; y: number; w: number; h: number };

const GAP = 4;
const MAX_SHIFT = 24;
// 吹き出しの上の端より上へ札を上げる時の上限（電車の上の札が電車から離れすぎないように）
const MAX_LIFT = 48;

function overlapY(a: PlateBox, b: PlateBox) {
  const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const oy = Math.min(a.y, b.y) - Math.max(a.y - a.h, b.y - b.h);
  return ox > -GAP && oy > -GAP ? oy + GAP : 0;
}

/**
 * band.top: これより上に札の上の端を出さない（サイトの名前と一言の下の端）。band.bottom: これより下に札の下の端を出さない（吹き出しの上の端）。
 * 1. 吹き出しにかかる札は、吹き出しの上へ上げる（最大 48px）
 * 2. サイトの一言にかかる建設中の札は、その下へ下げる（最大 48px）。下げた札が下の建設中の札にかかれば、その札も下げる
 * 3. 行き先表示と建設中の札が重なる時は、建設中の札を上へ（一言にかからない所まで、最大 24px）。それでも重なれば行き先表示を下へ（吹き出しにかからない所まで）
 * 広い画面ではそもそも重ならない
 */
export function avoidPlateOverlaps(items: PlateBox[], band: { top: number; bottom: number }): Map<string, number> {
  const out = new Map<string, number>();
  const lo = Number.isFinite(band.bottom) ? band.bottom - GAP : Infinity;
  const hi = Number.isFinite(band.top) ? band.top + GAP : -Infinity;
  const cons = items.filter((p) => p.key.startsWith("cons-")).map((p) => ({ ...p, y0: p.y }));
  const trains = items.filter((p) => p.key.startsWith("train-")).map((p) => ({ ...p, y0: p.y }));
  for (const p of [...cons, ...trains]) if (p.y > lo) p.y = Math.max(p.y0 - MAX_LIFT, lo);
  cons.sort((a, b) => a.y - a.h - (b.y - b.h));
  for (const c of cons) if (c.y - c.h < hi) c.y = Math.min(c.y0 + MAX_LIFT, hi + c.h);
  for (let i = 0; i < cons.length; i++)
    for (let j = i + 1; j < cons.length; j++) {
      const o = overlapY(cons[i], cons[j]);
      if (o > 0) cons[j].y = Math.min(cons[j].y0 + MAX_LIFT, cons[j].y + o);
    }
  for (const t of trains) {
    for (const c of cons) {
      let o = overlapY(t, c);
      if (o <= 0 || c.y > t.y) continue;
      const room = Math.min(c.y - (c.y0 - MAX_SHIFT), c.y - c.h - hi);
      c.y -= Math.max(0, Math.min(o, room));
      o = overlapY(t, c);
      if (o > 0) t.y = Math.min(t.y + o, lo);
    }
  }
  for (const p of [...cons, ...trains]) if (p.y !== p.y0) out.set(p.key, Math.round(p.y * 2) / 2);
  return out;
}

/** 札を置いてよい縦の範囲（札を載せる面の左上からの px）。上はサイトの一言の下の端、下は吹き出しの上の端 */
export function plateBand(root: HTMLElement): { top: number; bottom: number } {
  const t = root.querySelector<HTMLElement>(".st-tagline");
  const tt = t && t.offsetHeight > 0 ? topIn(root, t) : null;
  return { top: tt === null || !t ? -Infinity : tt + t.offsetHeight, bottom: bubbleCeil(root) };
}

/** 組んだ位置（offsetTop）で、子の上の端を root の左上からの px で測る。振り向きの途中でも変形に左右されない。見つからなければ null */
function topIn(root: HTMLElement, el: HTMLElement): number | null {
  let top = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== root) {
    top += cur.offsetTop;
    cur = cur.offsetParent as HTMLElement | null;
  }
  return cur === root ? top : null;
}

/** 吹き出しの上の端と下の端（札を載せる面の左上からの px）。見つからなければ null */
export function bubbleBox(root: HTMLElement): { top: number; bottom: number } | null {
  const b = root.querySelector<HTMLElement>(".st-bubble-wrap");
  if (!b || b.offsetHeight < 1) return null;
  const top = topIn(root, b);
  return top === null ? null : { top, bottom: top + b.offsetHeight };
}
/** 吹き出しの上の端。見つからなければ +Infinity */
export function bubbleCeil(root: HTMLElement): number {
  return bubbleBox(root)?.top ?? Infinity;
}

// ─── 前側のカメラ（立体の three/hero.ts と平面の絵の art/HeroFront.tsx で同じ置き方にする） ───
// 改札を通った先、上の階の床の手すりの手前に立ち、下のホームの電車を見下ろす。
// 電車の先頭の足元が吹き出しの上の端のすぐ上（noseFrac）に、上の階の床の縁が吹き出しの下の端（edgeFrac）に来るように、
// 立つ位置（手すりからの距離）と見下ろす角度を決める。うさぎと案内端末は、いつも上の階の床の上に立つ
export const VIEW = {
  DECK_Y: 9,
  RAIL_TOP: 0.15,
  NOSE_Z: -10.5,
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const RAD = Math.PI / 180;
/** 縦長 375×700（0.55）から横長 1280×800（1.6）までを 0〜1 に */
export const aspectK = (aspect: number) => clamp01((aspect - 0.55) / (1.6 - 0.55));

export type FrontView = { fov: number; h: number; pitch: number; z: number; k: number };
export type FrontFracs = { nose: number; edge: number };
/** aspect: 画面の横÷縦。fr: 電車の先頭の足元と、上の階の床の縁を置く高さ（画面の上から 0〜1） */
export function frontView(aspect: number, fr: FrontFracs): FrontView {
  const k = aspectK(aspect);
  const fov = lerp(62, 48, k);
  const h = lerp(4.2, 5.0, k); // 上の階の床からの目の高さ
  const t = Math.tan((fov / 2) * RAD);
  const fN = Math.min(0.86, Math.max(0.5, fr.nose));
  const fE = Math.min(0.97, Math.max(fN + 0.04, fr.edge));
  const aN = Math.atan((fN - 0.5) * 2 * t);
  const aE = Math.atan((fE - 0.5) * 2 * t);
  const dropN = VIEW.DECK_Y + h - VIEW.RAIL_TOP;
  // 床の縁と電車の先頭の、見下ろす角度の差が、画面の上の差（aE - aN）と同じになる距離を探す（遠いほど差が小さい）
  const diff = (z: number) => Math.atan(h / z) - Math.atan(dropN / (z - VIEW.NOSE_Z));
  let lo = 0.8;
  let hi = 30;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (diff(mid) > aE - aN) lo = mid;
    else hi = mid;
  }
  const z = (lo + hi) / 2;
  const pitch = Math.min(45, Math.max(18, (Math.atan(dropN / (z - VIEW.NOSE_Z)) - aN) / RAD));
  return { fov, h, pitch, z, k };
}
/** 吹き出しの位置から、電車の先頭と床の縁を置く高さを決める（吹き出しが見つからない時は、よくある大きさの値） */
export function frontFracsFor(bubble: { top: number; bottom: number } | null, height: number): FrontFracs {
  if (!bubble || !(height > 0)) return { nose: 0.68, edge: 0.81 };
  return { nose: (bubble.top - 10) / height, edge: bubble.bottom / height };
}

// ─── 後ろ側の置き方（立体と平面の絵で同じ割合にする） ───
/** 店の足元の高さ（画面の上から 0〜1）。店の名札（狭い画面は2段）の下の端が吹き出しの上 8px に収まる所 */
export function shopFeetFrac(height: number, bubbleTop: number, plateStack: number): number {
  if (!(height > 0) || !Number.isFinite(bubbleTop)) return 0.6;
  return Math.min(0.66, Math.max(0.36, (bubbleTop - 8 - plateStack) / height));
}
/** 店の名札の束の高さ（店の足元から一番下の名札の下の端まで、px） */
export function shopPlateStack(root: HTMLElement): number {
  let m = 0;
  for (const p of root.querySelectorAll<HTMLElement>(".st-plate.is-shop")) {
    // 名札は店の足元の 6px 下から始まり、狭い画面の1軒おきはさらに 52px 下がる（station.css）
    const low = p.classList.contains("is-low") && root.clientWidth < 700 ? 52 : 0;
    m = Math.max(m, 6 + low + p.offsetHeight);
  }
  return m || 60;
}
