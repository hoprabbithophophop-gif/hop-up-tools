// ?an=5 並べ方1 の並び。探さずに1つの式で決める（2026-12-23 Hop の決定「切り替わらない作りに直す」）。
// - 発車案内は、電車と電車の間（ホームの上）に、柱も線も無しで浮かせる（2026-12-26 Hop の決定）。
//   メディア・チケットの板は自分の電車の右のホーム、YouTube・SNS の板は左のホーム（いつも電車と電車の間になる側）。
// - 主役の板は、本物の駅の発車案内と同じ横長で3段（2026-12-26 Hop の決定）。板の真ん中を電車と電車の間に置き、端は電車の上の空へはみ出してよい。
//   主役の電車の屋根より上に置き、顔を隠さない。大きさは固定で、件数・台詞・推しメンでは変えない。脇の板は字の無い小さい板で、印だけ。
// - 4本の横の位置は、画面の幅と、縦に余った高さ（grow）だけで決まる。払っている間は変わらないので、電車が指と逆へ動く並びにはならない。
// - 使える高さが減った分は、目の高さ → 電車の大きさ → 低い板（字と行を小さく）の順に小さくする。
// - 途中の道も式で決める: 2本の大きさ・視点・2本の真ん中を続けて動かし、そこから線路の集まる所を出す。
import { BODY, D0, DOTS_W, N, btnSize, tracksFor, type Plan, type PlanInput, type Rect } from "./narabe";

interface Rail {
  p: number;
  camX: number;
  s: number[];
}
/** 途中を割る数（電車・案内。narabe.ts の FR・FB と同じ） */
const FR = 24;
const FB = 16;
/** 画面の端・板と物との隙間 */
const M = 4;
const G = 4;
/** 幅375の時の4本の横の位置（中央がメディア・チケット）と、線路の集まる所。YouTube・SNS が中央の時は左右を裏返す */
const X0 = [43, 236.5, 312.5, 356];
const X1 = [20, 102, 300, 356];
const P0 = 118;
const P1 = 160;
/** 線路の間隔（m）× 中央の先頭の幅の半分（px） */
const SPACING = 300;
/** 中央の先頭の幅の半分（画面の幅に対して） */
const HERO = 0.104;
/** 縦に長い画面（2026-12-27 Hop「余白がこんなにある、大きくない？」）: 幅の BASE 倍を超えた高さの分だけ、電車を HERO から BIG まで続けて大きくし、
 *  残った分は LIFT の割合だけ駅の景色ごと上へ持ち上げて、掲示板の上だけに空きが溜まらないようにする。375×548 や横に広い画面では0になり、今までと同じ。
 *  掲示板や札の高さは幅が広がっても増えないので、スマホより広い画面（PHONE から上。タブレットの縦）では、余りを数え始める高さを BASE_WIDE の傾きでゆるく増やす */
const BASE = 0.98;
const PHONE = 430;
const BASE_WIDE = 0.45;
const BIG = 0.14;
const GROW = 0.3;
const LIFT = 0.8;
/** 一番大きくした時の、幅375での4本の横の位置（X0・X1 と同じ意味） */
const Y0 = [57, 217, 298, 352];
const Y1 = [23, 122, 274, 352];
/** 主役の板の、画面の端との空きと、一番広い幅 */
const EDGE_GAP = 8;
const WIDE = 480;
/** 止まった形で、脇の先頭の一番大きい物（中央に対して。上の表から決まる値） */
const SIDE = 0.59;
/** ホームの端は、線路の真ん中からこれだけ（m）離れている（narabe.ts の groundFor） */
const EDGE = 1.6;
/** 2本の大小が真ん中で入れ替わる速さ（0 = 一定） */
const CROSS = 0.4;
/** 主役から離れた割合に対する板の広がり: ここまでに HALF まで縮み、真ん中まで保ち、過ぎたら小さい板になる。
 *  次の主役の板は、字の出る真ん中までの間に少しずつ広げる（急に広げると、中身の無い板が飛び出して見える）。
 *  広げ始めが早いと、字の無い「★」だけの大きい板が長く見える。0.8 から 0.7 にして、その間を3分の2に縮めた（2027-01-01） */
const HOLD = [0.36, 0.5, 0.7];
const HALF = 0.42;

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const sm = (v: number, a = 0, b = 1) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mirror = (g: Rail, W: number): Rail => ({ p: W - g.p, camX: -g.camX, s: [...g.s].reverse() });

/** 字の倍率 */
export const boardZoom = (W: number) => (W >= 900 ? 1.25 : 1);
/** 主役の板の高さ h（lines 1 = ふつうの字、0 = 高さの無い画面の小さい字。narabe.css の .nb-full と同じ値）と、
 *  電車の並びを決める時に板のために見込む高さ room。h は変えずに、使える高さに合わせて上から順に試す */
const FORMS = [
  { lines: 1, h: 114, room: 150 },
  { lines: 1, h: 114, room: 114 },
  // 端末の字を大きくしている時など、少しだけ足りない縦の画面: 電車を小さくして、板の大きさと3行を残す
  { lines: 1, h: 114, room: 114, small: 0.72 },
  { lines: 0, h: 78, room: 78 },
] as { lines: 0 | 1; h: number; room: number; small?: number }[];

/** 主役から離れた割合 v の時の、板の広がり（1 = 主役の板、0 = 脇の小さい板） */
export const wideAt = (v: number) => (v < HOLD[1] ? lerp(1, HALF, sm(v, 0, HOLD[0])) : lerp(HALF, 0, sm(v, HOLD[1], HOLD[2])));

/** この並びを使う画面: 並べ方1 の全部。高さの無い画面（横に持ったスマホなど）は tatePlan が null を返し、前からの探し方に替わる */
export const isTate = (inp: PlanInput) => inp.narabe === 1;

export function tatePlan(inp: PlanInput): Plan | null {
  const { W, H, labelW, labelH, top, bottom } = inp;
  const V = bottom - top;
  const k = W / 375;
  const btn = btnSize(W, V);
  const lift = btn - 1;
  const cap = W * HERO;
  // 横に長い画面（パソコン）では、縦が余っても形を変えない
  const extra = Math.max(0, Math.min(V - BASE * Math.min(W, PHONE) - BASE_WIDE * Math.max(0, W - PHONE), H - W));
  const grow = Math.min(1, extra / (W * GROW));
  const big = W * lerp(HERO, BIG, grow);
  // 高さの割り振り: 上から、空き → 主役の板 → 隣の脇の板 → 脇の先頭 → 目の高さ → 中央の先頭の下 → 「‹ ›」の帯
  const need = (eye: number) => (BODY.TOP - eye) * SIDE + eye - BODY.BOTTOM;
  const roomFor = (h: number) => V - (9 + h + G + labelH + G + lift + 6);
  const z = boardZoom(W);
  const poseFor = (h: number) => {
    const room = roomFor(h * z);
    const eye = clamp((room / cap - (BODY.TOP * SIDE - BODY.BOTTOM)) / (1 - SIDE), 1.6, 2.1);
    const s0 = Math.min(big, room / need(eye));
    // 電車が大きくなって使った高さを引いた残りを、上と下に分ける
    const up = LIFT * Math.max(0, extra - (big - cap) * (BODY.TOP - BODY.BOTTOM));
    const yh = bottom - 6 - lift - up - (eye - BODY.BOTTOM) * s0;
    // 主役の板の下の端: 主役の先頭の屋根と、一番大きい脇の先頭の板の、どちらよりも上
    return { room, eye, s0, yh, mainB: yh - Math.max((BODY.TOP - eye) * s0, (BODY.TOP - eye) * SIDE * s0 + labelH) - G };
  };
  const fits = (q: (typeof FORMS)[number]) => {
    const { room, mainB } = poseFor(q.room);
    if (q.small && W >= 480) return false;
    return room >= need(1.6) * Math.min(cap, W >= 480 ? 60 : cap) * (q.small ?? 0.92) && mainB - q.h * z >= top + 1;
  };
  const form = FORMS.find(fits) ?? FORMS[FORMS.length - 1];
  const lines = form.lines;
  const centerH = form.h * z;
  const { eye, s0, yh, mainB } = poseFor(form.room);
  if (!(s0 >= 16)) return null;
  const gap = (SPACING * k) / s0;
  const T = tracksFor(gap);

  const rest = (c: number, x: number[], p: number): Rail => {
    const camX = T[c] + (p - x[c]) / s0;
    return { p, camX, s: x.map((q, j) => (j === c ? s0 : (q - p) / (T[j] - camX))) };
  };
  const R0 = rest(0, X0.map((v, i) => lerp(v, Y0[i], grow) * k), P0 * k);
  const R1 = rest(1, X1.map((v, i) => lerp(v, Y1[i], grow) * k), P1 * k);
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
  const roof = (s: number) => yh - (BODY.TOP - eye) * s;
  /** 主役の時の板の真ん中: 自分の電車の先頭と、隣の先頭の間 */
  const midX = rail.map((g, j) => {
    const x = xs(g);
    const n = j < N / 2 ? j + 1 : j - 1;
    return (x[j] + x[n] + Math.sign(x[n] - x[j]) * (g.s[j] - g.s[n])) / 2;
  });
  // 板の幅: 真ん中の2本では、板の真ん中が電車と電車の間のちょうど真ん中に来る、一番広い幅（2026-12-26 Hop の決定）。
  // 端の2本も同じ幅にするので、画面の端との空きの分だけ真ん中から寄るが、板の真ん中は電車と電車の間の中にある
  // 縦に長い画面で電車が大きくなっても、板の大きさは変えない（板は大きさ固定。2026-12-26 Hop の決定）。真ん中から寄るのは、多くて5px ほど
  const mid1 = (() => {
    const s = Math.min(s0, cap);
    const next = (X1[2] - P1) * k / ((SPACING * k) / s - ((P1 - X1[1]) * k) / s);
    return ((X1[1] + X1[2]) * k + s - next) / 2;
  })();
  const centerW = Math.round(Math.min(2 * (Math.min(mid1, W - mid1) - EDGE_GAP), WIDE * z));
  const prev: Rect = { l: (W - (btn * 2 + DOTS_W + 10)) / 2, t: bottom - 3 - btn, r: 0, b: bottom - 3 };
  prev.r = prev.l + btn;
  const next: Rect = { ...prev, l: W - prev.r, r: W - prev.l };
  const dots: Rect = { l: prev.r + 5, t: prev.t + btn / 2 - 4, r: next.l - 5, b: prev.t + btn / 2 + 4 };
  /** 1枚の置き場所: 自分の電車の横のホームの上。w・h は広がり q から、下の端は屋根の高さから主役の高さまで */
  const place = (j: number, x: number, s: number, q: number, f: number): Rect => {
    const w = lerp(labelW[j], centerW, q);
    const h = lerp(labelH, centerH, q);
    const side = j < N / 2 ? 1 : -1;
    const off = Math.max(s + lerp(2, G, q) + w / 2, EDGE * s);
    // 小さい間は自分の電車のすぐ横、主役では電車と電車の間の真ん中。その途中は、入れ替わる2枚を画面の左右に並べる。
    // 半分の大きさまでは主役の高さに置き、脇の印の上を通す
    const beside = clamp(x + side * off - w / 2, M, W - M - w);
    const pair = f > j ? W / 2 - G / 2 - w : W / 2 + G / 2;
    const rest = clamp(midX[j] - w / 2, EDGE_GAP, W - EDGE_GAP - w);
    // 画面の端とは、途中でもいつも空きを残す
    const l = clamp(q < HALF ? lerp(beside, pair, sm(q, 0, HALF)) : lerp(pair, rest, sm(q, HALF, 1)), M, W - M - w);
    const b = lerp(roof(s), mainB, sm(q, 0, HALF));
    return { l, t: b - h, r: l + w, b };
  };
  /** 途中で隣どうしの高さが重なる間は、2枚の間に空きを残す（足りない分だけ、左右へ半分ずつ離す）。
   *  上下の空きが G を切ったら離し始め、高さが重なる前に離し終える。止まった形は上下に G 空いているので動かない。
   *  左から順に離すと、押し戻された板が1つ前の板に重なる事があるので、端から端まで行き来して残りを無くす */
  const apart = (r: Rect[]): Rect[] => {
    for (const j of [0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2]) {
      const A = r[j];
      const B = r[j + 1];
      const tall = clamp((Math.min(A.b, B.b) - Math.max(A.t, B.t)) / G + 1, 0, 1);
      const d = Math.max(0, A.r + G - B.l) * tall;
      const dl = Math.min(d / 2, Math.max(0, A.l - M));
      const dr = Math.min(d - dl, Math.max(0, W - M - B.r));
      A.l -= dl;
      A.r -= dl;
      B.l += dr;
      B.r += dr;
    }
    return r;
  };
  const boardsAt = (g: Rail, f: number): Rect[] => {
    const x = xs(g);
    const q = x.map((_, j) => wideAt(Math.min(1, Math.abs(f - j))));
    const r = x.map((v, j) => place(j, v, g.s[j], q[j], f));
    // 真ん中の2本の脇の印は、同じホームの上で向かい合う。近すぎる時は半分ずつ離す
    const near = Math.max(0, r[1].r + 4 - r[2].l) * (1 - clamp(Math.max(q[1], q[2]) / HALF, 0, 1));
    r[1].l -= near / 2;
    r[1].r -= near / 2;
    r[2].l += near / 2;
    r[2].r += near / 2;
    return apart(r);
  };
  const P: Plan = {
    in: inp, level: 0, mark: "none", eye, yh, F: D0 * s0, s0, centerW, labelW, labelH, centerH, lines, prev, next, dots,
    rail, flow: true, slots: [], p: W / 2, rest: rail.map((g, c) => boardsAt(g, c)), bad: 0,
    moves: [], tries: [], glide, orbit: null, gap, kAt: wideAt,
  };
  P.moves = [0, 1, 2].map((c) =>
    Array.from({ length: FB + 1 }, (_, t) => {
      if (t === 0) return P.rest[c];
      if (t === FB) return P.rest[c + 1];
      const u = t / FB;
      const h = (u * FR) % 1;
      const i = Math.floor(u * FR);
      const a = glide[c][i];
      const b = glide[c][Math.min(FR, i + 1)];
      return boardsAt({ p: lerp(a.p, b.p, h), camX: lerp(a.camX, b.camX, h), s: a.s.map((v, j) => lerp(v, b.s[j], h)) }, c + u);
    }),
  );
  P.apart = apart;
  return P;
}
