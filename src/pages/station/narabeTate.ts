// ?an=5 並べ方1 の、縦に持ったスマホの並び。探さずに1つの式で決める（2026-12-23 Hop の決定「切り替わらない作りに直す」）。
// - 4本の横の位置は画面の幅だけで決まる。高さ・台詞の行数・下の札の折れでは動かないので、電車が指と逆へ動く並びにはならない。
// - 使える高さが減った分は、目の高さ → 電車の大きさの順に、続けて小さくする。線路の間隔も電車の大きさから決め、脇の電車と途中の主役の割合を保つ。
// - 途中の道も式で決める: 2本の大きさ・視点・2本の真ん中を続けて動かし、そこから線路の集まる所を出す。
import { BODY, D0, DOTS_W, N, btnSize, sizeAt, tracksFor, type Plan, type PlanInput, type Rect } from "./narabe";

interface Rail {
  p: number;
  camX: number;
  s: number[];
}
/** 途中を割る数（電車・案内。narabe.ts の FR・FB と同じ） */
const FR = 24;
const FB = 16;
const M = 5;
const G = 4;
/** 幅375の時の4本の横の位置（中央がメディア・チケット）と、線路の集まる所。YouTube・SNS が中央の時は左右を裏返す */
const X0 = [72, 210, 282, 352];
const X1 = [35, 150, 280, 345];
const P0 = 128;
const P1 = 168;
/** 線路の間隔（m）× 中央の先頭の幅の半分（px）。小さくすると、脇と途中の主役が大きくなる */
const SPACING = 285;
/** 脇の先頭の大きさの上限（中央に対して。上の表から決まる値） */
const SIDE = 0.44;

/** 中央の発車案内の幅（画面の幅に対して）と、入る1枚が上の段へ上がる間 */
const CENTER = 0.535;
const RISE = [0.3, 0.46];
/** 途中の案内の幅: ここまでに1行の幅まで縮み、真ん中まで保ち、過ぎたらすぐ見出しだけになる（どのコマでも、行の出た案内が1枚。2枚とも出ると主役が2つに見える） */
const HOLD = [0.24, 0.5, 0.54];
/** 1行だけ出る幅（見出しの札に足す分。px） */
const ONE_ROW = 66;
/** 2本の大小が真ん中で入れ替わる速さ（0 = 一定） */
const CROSS = 0.4;

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const sm = (v: number, a = 0, b = 1) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mirror = (g: Rail, W: number): Rail => ({ p: W - g.p, camX: -g.camX, s: [...g.s].reverse() });

/** この並びを使う画面: 縦に持ったスマホ */
export const isTate = (inp: PlanInput) => inp.narabe === 1 && inp.W < 480 && inp.H > inp.W * 1.05;

export function tatePlan(inp: PlanInput): Plan | null {
  const { W, labelW, labelH, centerH, top, bottom } = inp;
  const V = bottom - top;
  const k = W / 375;
  const btn = btnSize(W, V);
  const lift = btn - 1;
  // 高さの割り振り: 上から、梁 → 中央の3行 → 脇の案内 → 脇の先頭 → 目の高さ → 中央の先頭の下 → 「‹ ›」の帯
  const room = V - (10 + centerH + G + labelH + G + lift + 6);
  const cap = W * 0.1255;
  const need = (eye: number) => eye - BODY.BOTTOM + SIDE * (BODY.TOP - eye);
  // 目を下げ過ぎると、中央の先頭が背伸びして3行の箱にかかるので、かからない高さで止める
  const eyeMin = clamp(BODY.TOP - (labelH + G) / ((1 - SIDE) * cap), 1.5, 2.1);
  const eye = clamp((room / cap - need(0)) / (1 - SIDE), eyeMin, 2.1);
  const s0 = Math.min(cap, room / need(eye));
  if (!(s0 >= 13)) return null;
  const gap = (SPACING * k) / s0;
  const T = tracksFor(gap);
  const yh = bottom - 6 - lift - (eye - BODY.BOTTOM) * s0;

  const rest = (c: number, x: number[], p: number): Rail => {
    const camX = T[c] + (p - x[c]) / s0;
    return { p, camX, s: x.map((q, j) => (j === c ? s0 : (q - p) / (T[j] - camX))) };
  };
  const R0 = rest(0, X0.map((v) => v * k), P0 * k);
  const R1 = rest(1, X1.map((v) => v * k), P1 * k);
  const rail = [R0, R1, mirror(R1, W), mirror(R0, W)];
  const xs = (g: Rail) => g.s.map((s, j) => g.p + (T[j] - g.camX) * s);

  // 途中: 2本の大きさは同じ割合で入れ替わり、真ん中で同じ大きさ m になる。2本の真ん中は一定の速さで指の向きへ動く
  const glideOf = (c: number): Rail[] => {
    const A = rail[c];
    const B = rail[c + 1];
    const n = c + 1;
    const xa = xs(A);
    const xb = xs(B);
    const ga = xa[n] - xa[c];
    const gb = xb[n] - xb[c];
    const run = Math.min(xa[c] - xb[c], xa[n] - xb[n]);
    // 2本の間は、どちらも指と逆へ戻らない範囲で真ん中を広げる。広いほど途中の主役が大きい
    const m = Math.min(s0 * 0.75, ((ga + gb) / 2 + run * 0.5) / gap);
    // so → m → sb を通るなめらかな曲がり
    const bend = (a: number, b: number, u: number) => {
      const h = 2 * m - (a + b) / 2;
      return (1 - u) ** 2 * a + 2 * u * (1 - u) * h + u * u * b;
    };
    return Array.from({ length: FR + 1 }, (_, t) => {
      if (t === 0) return A;
      if (t === FR) return B;
      const u = t / FR;
      const v = lerp(u, sm(u), CROSS);
      const so = bend(s0, B.s[c], v);
      const sn = bend(A.s[n], s0, v);
      const camX = lerp(A.camX, B.camX, u);
      const g = (T[n] - camX) * sn + (camX - T[c]) * so;
      const xo = lerp((xa[c] + xa[n]) / 2, (xb[c] + xb[n]) / 2, u) - g / 2;
      const p = xo + (camX - T[c]) * so;
      return { p, camX, s: T.map((X, j) => (j === c ? so : j === n ? sn : (lerp(xa[j], xb[j], u) - p) / (X - camX))) };
    });
  };
  const g0 = glideOf(0);
  const glide = [g0, glideOf(1), g0.map((g) => mirror(g, W)).reverse()];

  // ---- 発車案内 ----
  /** 脇の1枚の下の端: 自分の先頭のすぐ上 */
  const low = (s: number) => yh - (BODY.TOP - eye) * s - G;
  const mainB = low(SIDE * s0) - labelH - G;
  const centerW = clamp(W * CENTER, 150, 236);
  const prev: Rect = { l: (W - (btn * 2 + DOTS_W + 10)) / 2, t: bottom - 3 - btn, r: 0, b: bottom - 3 };
  prev.r = prev.l + btn;
  const next: Rect = { ...prev, l: W - prev.r, r: W - prev.l };
  const dots: Rect = { l: prev.r + 5, t: prev.t + btn / 2 - 4, r: next.l - 5, b: prev.t + btn / 2 + 4 };
  const at = (l: number, b: number, w: number, h: number): Rect => ({ l, t: b - h, r: l + w, b });
  /** 脇の3枚は自分の電車の真上に、端と隣に当たらない所まで寄せて並べる。中央の1枚は、その上の段で自分の電車の上から外れない所に置く */
  const restBoards = (c: number): Rect[] => {
    const x = xs(rail[c]);
    const l = x.map((q, j) => q - labelW[j] / 2);
    const side = [0, 1, 2, 3].filter((j) => j !== c);
    let lo = M;
    for (const j of side) lo = (l[j] = Math.max(l[j], lo)) + labelW[j] + G;
    let hi = W - M;
    for (const j of [...side].reverse()) hi = (l[j] = Math.min(l[j], hi - labelW[j])) - G;
    // 中央の1枚は、次に替わる側の脇の案内に、なるべくかからない所へ
    let cl = x[c] - centerW / 2;
    if (c < 2) cl = Math.min(cl, l[c + 1] - G - centerW);
    else cl = Math.max(cl, l[c - 1] + labelW[c - 1] + G);
    cl = clamp(cl, M, W - M - centerW);
    return [0, 1, 2, 3].map((j) => (j === c ? at(cl, mainB, centerW, centerH) : at(l[j], low(rail[c].s[j]), labelW[j], labelH)));
  };
  const restB = [0, 1, 2, 3].map(restBoards);
  const beamTop = mainB - centerH;
  const P: Plan = {
    in: inp, level: 0, mark: "under", eye, yh, F: D0 * s0, s0, centerW, labelW, labelH, centerH, prev, next, dots,
    beam: Math.max(top + 4, beamTop - clamp(V * 0.12, 18, 64)), rail, flow: true, slots: [], p: W / 2, rest: restB, bad: 0,
    moves: [], tries: [], glide, orbit: null, gap,
  };
  if (beamTop - (P.beam as number) < 9) P.beam = beamTop - 5;

  const mid = (r: Rect) => (r.l + r.r) / 2;
  /** 主役から離れた割合 v の時の、案内の広がり（1 = 3行、0 = 見出しだけ） */
  const wide = (j: number, v: number) => {
    const one = clamp(ONE_ROW / (centerW - labelW[j]), 0, 1);
    return v < HOLD[1] ? lerp(1, one, sm(v, 0, HOLD[0])) : lerp(one, 0, sm(v, HOLD[1], HOLD[2]));
  };
  const moveOf = (c: number): Rect[][] => {
    const n = c + 1;
    const A = restB[c];
    const B = restB[n];
    return Array.from({ length: FB + 1 }, (_, t) => {
      if (t === 0) return A;
      if (t === FB) return B;
      const u = t / FB;
      const h = (u * FR) % 1;
      const i = Math.floor(u * FR);
      const s = glide[c][i].s.map((v, j) => lerp(v, glide[c][Math.min(FR, i + 1)].s[j], h));
      const zo = sizeAt(P, c, wide(c, u));
      const zn = sizeAt(P, n, wide(n, 1 - u));
      const down = sm(u, 1 - RISE[1], 1 - RISE[0]);
      const rise = sm(u, RISE[0], RISE[1]);
      const bo = lerp(mainB, low(s[c]), down);
      const bn = lerp(low(s[n]), mainB, rise);
      const out: Rect[] = [];
      for (let j = 0; j < N; j++) if (j !== c && j !== n) out[j] = at(lerp(A[j].l, B[j].l, u), low(s[j]), labelW[j], labelH);
      // 出ていく1枚は左へ、入る1枚はその右へ。下の段にいる間は、端の脇の案内にもかからない
      const left = lerp(M, c > 0 ? out[c - 1].r + G : M, sm(down, 0, 0.2));
      const right = lerp(n < N - 1 ? out[n + 1].l - G : W - M, W - M, sm(rise, 0.8, 1));
      let lo = Math.max(left, lerp(mid(A[c]), mid(B[c]), u) - zo.w / 2);
      let ln = Math.min(right - zn.w, lerp(mid(A[n]), mid(B[n]), u) - zn.w / 2);
      // 2枚は上下ですれ違うので、すれ違う前に横へ離しておく（始めと終わりは、上下に分かれているので離さなくてよい）
      const over = Math.max(0, lo + zo.w + G - ln) * Math.min(sm(u, 0, RISE[0]), sm(1 - u, 0, RISE[0]));
      const canL = Math.max(0, lo - left);
      const canR = Math.max(0, right - zn.w - ln);
      const toL = clamp(over / 2, Math.min(over - canR, canL), canL);
      lo -= Math.max(0, toL);
      ln += Math.max(0, over - Math.max(0, toL));
      out[c] = at(lo, bo, zo.w, zo.h);
      out[n] = at(ln, bn, zn.w, zn.h);
      return out;
    });
  };
  P.moves = [0, 1, 2].map(moveOf);
  return P;
}
