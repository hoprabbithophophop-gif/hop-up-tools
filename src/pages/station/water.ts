// お店側のサムネイルの水面（2026-12-26 Hop の決定）。横に払って手前に来た広告に、水の波紋が広がる。
// 波は、細かい升目の上で本物の水の波と同じ計算（隣の高さとの差で動く波）をする。輪どうしが重なり、枠で薄く跳ね返る所まで出る。
// 計算した面の傾きを、立体（three/pillar.ts）と平面の絵（art/WaterArt.tsx）の両方へ渡し、絵のゆがみと走る光はそれぞれが描く
import { PILLAR } from "./pillarShape";

/** 升目の数（横・縦）。縦横の1升の長さをそろえる */
export const GW = 60;
export const GH = Math.round((GW * PILLAR.PH) / PILLAR.PW);
/** 1升に入れる数: 横の傾き・縦の傾き・光の集まり方・空き */
export const CH = 4;
const RATE = 120;
/** 1回に進む波の速さ（升）。0.7 を超えると計算が荒れる */
const C2 = 0.5 ** 2;
const DAMP = 0.9915;
/** 枠のそばの升ほど波を吸う。跳ね返りは薄く残し、絵が乱れ続けないようにする */
const SOAK = Float32Array.from({ length: GW * GH }, (_, k) => {
  const x = k % GW;
  const y = (k / GW) | 0;
  const e = Math.max(0, 1 - Math.min(x, y, GW - 1 - x, GH - 1 - y) / 7);
  return DAMP * (1 - 0.13 * e * e);
});
/** しずくの上下の速さ（beat。回/秒。輪の間隔が決まる）と続く長さ（bob。秒）、波の強さ（gain）。
 *  1秒に3回を超えて明滅する所の広さを、WCAG 2.3.1 の線（341×256px の4分の1）より小さく保つ（2026-12-26 に6軒の絵で実測）。
 *  スマホの幅375までの広告は、細かい輪のままで線の内側。それより大きい広告は、ゆったりした大きめの波にして、大きいほど弱める */
const FLASH = 21824;
const SMALL_AD = 22800;
interface Wave {
  beat: number;
  bob: number;
  gain: number;
}
const waveFor = (area: number): Wave => (area <= SMALL_AD ? { beat: 3.8, bob: 0.5, gain: 1 } : { beat: 2.7, bob: 0.6, gain: Math.min(1, Math.max(0.4, (1.3 * FLASH) / area)) });
/** 止まる前に、なめらかに平らへ戻す長さ（秒） */
const CALM = 0.7;

interface Drop {
  at: number;
  x: number;
  y: number;
  a: number;
}
export interface Water {
  /** 波の出ている店 */
  i: number;
  /** 描き替えの番号 */
  n: number;
  /** 0〜1。0 は波が無い */
  power: number;
  field: Float32Array;
}
interface Pool extends Water {
  h: Float32Array;
  v: Float32Array;
  drops: Drop[];
  wave: Wave;
  steps: number;
  t0: number;
  end: number;
  raf: number;
  subs: Set<() => void>;
}
const pools = new WeakMap<HTMLElement, Pool>();
const poolOf = (el: HTMLElement): Pool => {
  let p = pools.get(el);
  if (!p) {
    const n = GW * GH;
    pools.set(el, (p = { i: -1, n: 0, power: 0, field: new Float32Array(n * CH), h: new Float32Array(n), v: new Float32Array(n), drops: [], wave: waveFor(0), steps: 0, t0: 0, end: 0, raf: 0, subs: new Set() }));
  }
  return p;
};
export const readWater = (el: HTMLElement): Water | null => pools.get(el) ?? null;
export function onWater(el: HTMLElement, f: () => void) {
  const p = poolOf(el);
  p.subs.add(f);
  return () => void p.subs.delete(f);
}

function step(p: Pool) {
  const { h, v } = p;
  const t = p.steps / RATE;
  for (const d of p.drops) {
    const u = t - d.at;
    if (u < 0 || u > p.wave.bob) continue;
    // しずくの当たった所が、数回上下して輪を送り出す
    const f = d.a * Math.sin(2 * Math.PI * p.wave.beat * u) * (1 - u / p.wave.bob) * 0.16;
    const cx = d.x * GW;
    const cy = d.y * GH;
    for (let y = Math.max(0, Math.floor(cy - 4)); y <= Math.min(GH - 1, cy + 4); y++)
      for (let x = Math.max(0, Math.floor(cx - 4)); x <= Math.min(GW - 1, cx + 4); x++) v[y * GW + x] += f * Math.exp(-((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2) / 4.5);
  }
  for (let y = 0; y < GH; y++) {
    const up = y ? -GW : 0;
    const dn = y < GH - 1 ? GW : 0;
    for (let x = 0, k = y * GW; x < GW; x++, k++) v[k] = (v[k] + C2 * (h[k + up] + h[k + dn] + h[x ? k - 1 : k] + h[x < GW - 1 ? k + 1 : k] - 4 * h[k])) * SOAK[k];
  }
  for (let k = 0; k < h.length; k++) h[k] += v[k];
  p.steps++;
}
function shape(p: Pool) {
  const { h, field } = p;
  for (let y = 0, k = 0; y < GH; y++)
    for (let x = 0; x < GW; x++, k++) {
      const l = h[x ? k - 1 : k];
      const r = h[x < GW - 1 ? k + 1 : k];
      const u = h[y ? k - GW : k];
      const d = h[y < GH - 1 ? k + GW : k];
      field[k * CH] = (r - l) / 2;
      field[k * CH + 1] = (d - u) / 2;
      // 盛り上がった所は虫めがねのように光を集め、へこんだ所は散らす
      field[k * CH + 2] = 4 * h[k] - l - r - u - d;
    }
}
const tell = (el: HTMLElement, p: Pool) => {
  p.n++;
  // 軽い段と、動きを減らす設定の立体は、この値が変わった時だけ描き直す（three/stage.ts）
  el.dataset.water = p.power > 0 ? String(p.n) : "";
  p.subs.forEach((f) => f());
};
function clear(p: Pool, i: number) {
  p.i = i;
  p.h.fill(0);
  p.v.fill(0);
  p.field.fill(0);
  p.drops = [];
  p.steps = 0;
  p.power = 0;
}
function run(el: HTMLElement, p: Pool) {
  if (p.raf) return;
  const tick = () => {
    const t = (performance.now() - p.t0) / 1000;
    const left = p.end - t;
    if (left <= 0) {
      p.raf = 0;
      clear(p, p.i);
      return tell(el, p);
    }
    // 画面が止まっていた間の分は、まとめて追いつかずに、波の時計の方を遅らせる
    const due = Math.floor(t * RATE);
    if (due - p.steps > 10) p.t0 += ((due - p.steps - 10) / RATE) * 1000;
    for (let n = Math.min(10, due - p.steps); n > 0; n--) step(p);
    const c = Math.min(1, left / CALM);
    p.power = c * c * (3 - 2 * c) * p.wave.gain;
    shape(p);
    tell(el, p);
    p.raf = requestAnimationFrame(tick);
  };
  p.raf = requestAnimationFrame(tick);
}

/** 店 i の広告にしずくを落とす。at は今からの秒、x・y は絵の中の割合、a は強さ。area は広告の広さ（px²） */
export function drip(el: HTMLElement, i: number, drops: Drop[], area: number, life = 2.4) {
  const p = poolOf(el);
  p.wave = waveFor(area);
  if (p.i !== i || !p.raf) {
    clear(p, i);
    p.t0 = performance.now();
  }
  const now = p.steps / RATE;
  p.drops = [...p.drops.filter((d) => now - d.at < p.wave.bob), ...drops.map((d) => ({ ...d, at: now + d.at }))].slice(-6);
  p.end = Math.max(p.end * (p.steps ? 1 : 0), now + Math.max(...drops.map((d) => d.at)) + life);
  run(el, p);
}
/** 出ている波を、続きを待たずになめらかに収める（触った後に払い始めた時） */
export function soothe(el: HTMLElement) {
  const p = pools.get(el);
  if (p?.raf) p.end = Math.min(p.end, p.steps / RATE + CALM);
}
export function calm(el: HTMLElement) {
  const p = pools.get(el);
  if (!p) return;
  cancelAnimationFrame(p.raf);
  p.raf = 0;
  if (!p.power) return;
  clear(p, p.i);
  tell(el, p);
}
/** 払って替わった時の3滴: 真ん中へ1つ、続けて小さく2つ。店ごとに少しずつ場所を替える */
export const SWIPE_DROPS = (i: number): Drop[] => {
  const m = i % 2 ? 1 : -1;
  return [
    { at: 0, x: 0.5 + 0.04 * m, y: 0.46, a: 1 },
    { at: 0.42, x: 0.5 - 0.24 * m, y: 0.7, a: 0.55 },
    { at: 0.78, x: 0.5 + 0.25 * m, y: 0.26, a: 0.5 },
  ];
};

/** 手前の店の位置 f から見た、店 i の波の強さ。手前から離れるほど弱まり、隣と入れ替わる所で消える */
export const seenPower = (w: Water, f: number) => w.power * Math.max(0, 1 - Math.abs(f - w.i) * 2);

/** 描く側の強さ: 絵のゆがみ（絵の幅に対して）・光の集まり・光の筋。立体と平面で同じ値を使う */
export const LOOK = { bend: 0.55, gather: 5, slope: 9 };
