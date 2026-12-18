// 最初の1画面の札（行き先表示・建設中の札）が、低い画面で互いや吹き出しのしっぽに重なった時に、少しだけずらして避ける。
// 立体の舞台と平面の絵の両方が、札の点を決めた後にこれを通す。札は「横の真ん中・下の端」を点に合わせる形（translate(-50%,-100%)）。
export type PlateBox = { key: string; x: number; y: number; w: number; h: number };

const GAP = 4;
const MAX_SHIFT = 24;

function hit(a: PlateBox, b: PlateBox) {
  const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const oy = Math.min(a.y, b.y) - Math.max(a.y - a.h, b.y - b.h);
  return ox > -GAP && oy > -GAP ? Math.min(a.y, b.y) - Math.max(a.y - a.h, b.y - b.h) + GAP : 0;
}

/**
 * minTop: これより上に札の上の端を出さない（吹き出しのしっぽの下の端）。
 * 1. 建設中の札を、吹き出しのしっぽより下へ（上から順に、下の札とぶつかればその札も押し下げる）
 * 2. 行き先表示は、重なった建設中の札の下へ押し下げる（電車の運転台に少しかかるが、札どうしは重ねない）
 * ずらすのは最大 24px。それ以上は元の位置のまま（広い画面ではそもそも重ならない）
 */
export function avoidPlateOverlaps(items: PlateBox[], minTop: number): Map<string, number> {
  const out = new Map<string, number>();
  const cons = items.filter((p) => p.key.startsWith("cons-")).map((p) => ({ ...p, y0: p.y }));
  const trains = items.filter((p) => p.key.startsWith("train-")).map((p) => ({ ...p, y0: p.y }));
  cons.sort((a, b) => a.y - a.h - (b.y - b.h));
  for (const c of cons) {
    if (c.y - c.h < minTop) c.y = Math.min(c.y0 + MAX_SHIFT, minTop + c.h);
    for (const d of cons) {
      if (d === c || d.y0 <= c.y0) continue;
      const o = hit(c, d);
      if (o > 0) d.y = Math.min(d.y0 + MAX_SHIFT, d.y + o);
    }
  }
  for (const t of trains) {
    for (const c of cons) {
      const o = hit(t, c);
      if (o > 0 && c.y < t.y) t.y = Math.min(t.y0 + MAX_SHIFT, t.y + o);
    }
  }
  for (const p of [...cons, ...trains]) if (p.y !== p.y0) out.set(p.key, Math.round(p.y * 2) / 2);
  return out;
}

/** 吹き出しのしっぽの下の端（札を載せる面の左上からの px）。見つからなければ -Infinity */
export function bubbleFloor(root: HTMLElement): number {
  const b = root.querySelector<HTMLElement>(".st-bubble-wrap");
  if (!b) return -Infinity;
  // 振り向く途中は面が回っているので、画面上の位置（getBoundingClientRect）でなく、組んだ位置（offsetTop）で測る
  let top = 0;
  let el: HTMLElement | null = b;
  while (el && el !== root) {
    top += el.offsetTop;
    el = el.offsetParent as HTMLElement | null;
  }
  if (el !== root) return -Infinity;
  // しっぽは吹き出しの下へ 9px 出る（station.css の .st-bubble-tail）
  return top + b.offsetHeight + 9;
}
