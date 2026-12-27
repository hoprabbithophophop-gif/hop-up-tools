// ?an=5&omise=1〜3（お店側の試作 2026-12-23）の置き方。探さずに1つの式で決める（同じ値を立体・平面の絵・文字の層が使う）。
// - 店 j の横の位置は base(j) + 空き × g(j − f)。g は増えるだけの曲線なので、払うとどの店も指と逆へは動かない。
// - 高さが減った分は、続けて小さくする。画面の高さや字の折れで別の並びに切り替わらない。
import type { Omise } from "./anPrototype";

export type Rect = { l: number; t: number; r: number; b: number };
/** 店1軒（または掲示板）。cx は横の真ん中、feet は足元、k は主役の度合い（1 = 主役）、plate は小さい時の名札（形1・2だけ） */
export interface Item {
  cx: number;
  feet: number;
  w: number;
  h: number;
  k: number;
  plate: Rect;
}
export interface MiseLayout {
  omise: Omise;
  W: number;
  H: number;
  f: number;
  items: Item[];
  /** 地平線の高さと、一番奥の足元（立体の目の高さを決める） */
  yh: number;
  farFeet: number;
  mainFeet: number;
  /** 見る人の横の位置（店1軒分を1。omise=3 だけ動く） */
  walk: number;
  caption: Rect;
  prev: Rect;
  next: Rect;
}
export interface MiseInput {
  omise: Omise;
  W: number;
  H: number;
  /** 使ってよい上の端と下の端（掲示板の下・吹き出しの上） */
  top: number;
  bottom: number;
  plateW: number[];
}

export const PLATE_H = 32;
export const CAP_H = 58;
const BTN = 44;
const GAP = 3;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const sm = (v: number) => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};

/** 幅に対する割合: 両端の余白・店の間隔・主役の幅・脇の幅（主役から1・2・3軒目以降）・g の急さ */
const SHAPE: Record<Omise, { m: number; p: number; main: number; side: [number, number, number]; a: number; asp: number }> = {
  1: { m: 0.083, p: 0.074, main: 0.345, side: [0.138, 0.138, 0.138], a: 1.4, asp: 1.9 },
  2: { m: 0.075, p: 0.131, main: 0.42, side: [0.12, 0.12, 0.12], a: 1.16, asp: 1.75 },
  3: { m: 0, p: 0, main: 0.46, side: [0.25, 0.18, 0.14], a: 0, asp: 1.7 },
};
/** 形3 の横の置き方（幅に対して）。主役は真ん中寄りに置き、脇の店はその後ろに重ねる。画面に入り切らない店があってよい
 *  （2026-12-26 Hop の決定「主役のものが映っているなら脇役のやつは後ろにあればいい」）。
 *  off は主役から 1・2・3軒目までの離れ方で、その先は1軒ごとに far。lean は主役が1軒替わるごとの主役の動きで、
 *  far より小さいので、払うとどの店も指と逆へは動かない */
const STREET = { off: [0, 0.3, 0.42, 0.5], far: 0.07, lean: 0.044 };
/** 縦に長い画面（2026-12-27 Hop「余白がこんなにある、大きくない？」）: 主役の上に余る高さの分だけ、主役の幅を main から wide まで続けて広げる。
 *  from は広げ始める所で、375×548 では余らないので今までと同じ。隣の店は、広がった主役に隠れないよう off まで外へ寄せる */
const TALL = { from: 0.475, wide: 0.62, off: [0, 0.36, 0.45, 0.52] };
/** 主役を広げても残す、隣の店の見える幅（指で押せる 44px より少し広く） */
const PEEK = 46;
/** u は主役の広がり（0 = 今までの幅、1 = 一番広い） */
const offAt = (r: number, u: number) => {
  const q = Math.abs(r);
  const n = Math.floor(q);
  const at = (i: number) => lerp(STREET.off[i], TALL.off[i], u);
  return Math.sign(r) * (q >= 3 ? at(3) + (q - 3) * STREET.far : lerp(at(n), at(n + 1), q - n));
};
export const countOf = (o: Omise) => (o === 1 ? 7 : 6);

export function miseLayout(inp: MiseInput, f: number): MiseLayout {
  const { omise, W, H, top, bottom, plateW } = inp;
  const S = SHAPE[omise];
  const N = countOf(omise);
  const slack = W * (1 - 2 * S.m - (N - 1) * S.p);
  const mainFeet = bottom - CAP_H - 6;
  const V = Math.max(60, mainFeet - top);
  const room3 = (V - 4) / S.asp / W - TALL.from;
  // 隣の店が一番狭く見えるのは、2軒目が主役の時の1軒目。そこが PEEK を割らない幅まで広げる
  const wide = Math.max(S.main, Math.min(TALL.wide, 2 * (0.5 - STREET.lean * ((N - 1) / 2 - 1) - PEEK / W)));
  const u = omise === 3 ? clamp(room3, 0, wide - S.main) / (TALL.wide - S.main) : 0;
  const mw = W * lerp(S.main, TALL.wide, u);
  const sideW = (r: number) => {
    const q = clamp(Math.abs(r), 1, 5);
    // 3軒より先も少しずつ小さくする（同じ大きさだと、重なった所でどちらが手前か決まらない）
    if (q > 3) return W * S.side[2] * (omise === 3 ? 0.9 ** (q - 3) : 1);
    return W * (q < 2 ? lerp(S.side[0], S.side[1], q - 1) : lerp(S.side[1], S.side[2], q - 2));
  };
  const step = PLATE_H + 2;
  // 脇の店の足元と高さ・主役の高さ・地平線
  let yh = 0;
  let mh = 0;
  let side: (j: number, r: number) => { feet: number; h: number };
  let plateT: (j: number, feet: number) => number;
  if (omise === 1) {
    // 奥から3段。段は店ごとに決まっていて、替わらない
    const th = V / 3;
    const h = Math.max(16, th - step - 5);
    yh = top - V * 0.35;
    mh = Math.min(V, mw * S.asp);
    side = (j) => ({ feet: top + (j % 3) * th + h, h });
    plateT = (_, feet) => feet + 2;
  } else if (omise === 2) {
    const room = Math.max(40, V - step * 2 - 6);
    const h = Math.min(W * S.side[0] * S.asp, room * 0.37);
    const feet = top + h;
    mh = Math.min(room - h, mw * 1.05);
    const q = S.side[0] / S.main;
    yh = (feet - q * mainFeet) / (1 - q);
    side = () => ({ feet, h });
    plateT = (j) => feet + 3 + (j % 2) * step;
  } else {
    // 通り: 遠い店ほど小さく、足元が地平線に近い（1つの遠近で決まる）
    // 主役の幅を広げ切ってもまだ余る高さは、箱を上へ伸ばす。広告は箱の真ん中に付くので、余りが上と下に分かれる
    mh = Math.min(mw * S.asp + Math.max(0, room3 - (wide - S.main)) * W * S.asp, V - 4);
    const asp = mh / mw;
    // 隣の店も一番奥の店も、上の端が top より下に来る高さ
    const yhOf = (w: number) => (top + 2 + w * asp - (w / mw) * mainFeet) / (1 - w / mw);
    // 目の高さは、主役の上から4分の1くらい（立って通りを見る高さ）
    yh = Math.max(yhOf(W * S.side[0]), yhOf(W * S.side[2]), top + V * 0.22);
    side = (_, r) => {
      const w = sideW(r);
      return { feet: yh + ((mainFeet - yh) * w) / mw, h: w * asp };
    };
    // 形3 には名札が無い（2026-12-26 Hop の決定）
    plateT = (_, feet) => feet;
  }
  /** 形3 の柱は、広告が柱の幅に合う太さまで（横に広い画面で、太い柱に小さい広告にならないように） */
  const slim = omise === 3 ? Math.min(1, mh / mw / 1.25) : 1;
  const items: Item[] = Array.from({ length: N }, (_, j) => {
    const r = j - f;
    const k = 1 - sm(Math.abs(r));
    const free = omise === 3 ? W * (0.5 + STREET.lean * (f - (N - 1) / 2) + offAt(r, u)) : W * S.m + j * W * S.p + slack * (0.5 + 0.5 * Math.tanh(S.a * r));
    const w = lerp(sideW(r), mw, k) * slim;
    // 端の店が主役の時も、画面の中に収める
    const kept = clamp(free, w / 2, W - w / 2);
    // 形3: 主役を広げた分だけ外へ寄せた隣の店も、画面の中に収める（その先の店は、これまでどおり画面の外へ出てよい）
    const cx = omise === 3 ? lerp(free, kept, Math.min(1, u * 8) * clamp(2 - Math.abs(r), 0, 1)) : clamp(free, w / 2 + 5, W - w / 2 - 5);
    const s = side(j, r);
    const feet = lerp(s.feet, mainFeet, k);
    const h = lerp(s.h, mh, k);
    const pw = plateW[j] ?? 60;
    const pt = lerp(plateT(j, s.feet), feet - PLATE_H - 6, k);
    return { cx, feet, w, h, k, plate: { l: cx - pw / 2, t: pt, r: cx + pw / 2, b: pt + PLATE_H } };
  });
  // 名札は、主役の箱にも、同じ段の隣にもかからない所まで横へ寄せる
  const levels = omise === 1 ? 3 : omise === 2 ? 2 : 0;
  for (let v = 0; v < levels; v++) {
    const js = items.map((_, j) => j).filter((j) => j % levels === v);
    const lim = js.map((j) => {
      let lo = 3;
      let hi = W - 3;
      if (omise === 1)
        items.forEach((o, i) => {
          if (i === j) return;
          const q = clamp(o.k * 2, 0, 1) * (1 - clamp(items[j].k * 2, 0, 1));
          if (i < j) lo = Math.max(lo, lerp(3, o.cx + o.w / 2 + 3, q));
          else hi = Math.min(hi, lerp(W - 3, o.cx - o.w / 2 - 3, q));
        });
      return { lo, hi };
    });
    let prev = -1e9;
    js.forEach((j, n) => {
      const p = items[j].plate;
      const w = p.r - p.l;
      p.l = Math.max(p.l, lim[n].lo, prev);
      prev = p.l + w + GAP;
    });
    let next = 1e9;
    [...js].reverse().forEach((j, n) => {
      const p = items[j].plate;
      const w = plateW[j] ?? 60;
      p.l = Math.min(p.l, lim[js.length - 1 - n].hi - w, next - w);
      next = p.l - GAP;
      p.l = clamp(p.l, 3, W - 3 - w);
      p.r = p.l + w;
    });
  }
  const ct = bottom - CAP_H;
  const btn = (l: number): Rect => ({ l, t: ct + (CAP_H - BTN) / 2, r: l + BTN, b: ct + (CAP_H + BTN) / 2 });
  return {
    omise, W, H, f, items, yh, mainFeet,
    farFeet: Math.min(...Array.from({ length: N }, (_, j) => side(j, 9).feet)),
    walk: omise === 3 ? f - (N - 1) / 2 : 0,
    caption: { l: 5 + BTN + 4, t: ct, r: W - 9 - BTN, b: bottom },
    prev: btn(5),
    next: btn(W - 5 - BTN),
  };
}

// ---- 文字の層が決めた値を、立体と平面の絵へ渡す窓口 ----
interface Slot {
  now: MiseLayout | null;
  subs: Set<() => void>;
}
const slots = new WeakMap<HTMLElement, Slot>();
const slotOf = (el: HTMLElement) => {
  let s = slots.get(el);
  if (!s) slots.set(el, (s = { now: null, subs: new Set() }));
  return s;
};
export const readMise = (el: HTMLElement) => slots.get(el)?.now ?? null;
export function writeMise(el: HTMLElement, L: MiseLayout) {
  const s = slotOf(el);
  s.now = L;
  // 動きを減らす設定では、立体はこの値が変わった時だけ描き直す（three/stage.ts）
  el.dataset.focus = `${L.f.toFixed(4)}|${L.W}x${L.H}|${L.mainFeet.toFixed(1)}`;
  s.subs.forEach((f) => f());
}
export function onMise(el: HTMLElement, f: () => void) {
  const s = slotOf(el);
  s.subs.add(f);
  return () => void s.subs.delete(f);
}
