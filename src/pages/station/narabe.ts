// ?an=5（1階のホームから見上げる形・ゆがめない版）の並べ方。景色を曲げず、電車が止まる奥行きの違いだけで大小を作る。
// 立体（three/hero.ts）・平面の絵（art/NarabeArt.tsx）・文字の層（narabeLayer.tsx）は、どれもこの1枚の値を使う。three.js も画面の部品も読まない。
//
// 写し方は素の遠近だけ: 画面x = p + (世界の横 − 視点の横) × s、s = 1m が何 px か = F ÷ 奥行き。目の高さは画面の yh。
// narabe=1 は電車が自分の線路に載ったまま止まる奥行きだけ替わる。2・3 は置き場所が4つ（左・中央・右・奥）あり、電車が輪のように場所を移る。
// 発車案内は、1・2 は3行の箱を中央の先頭の真横に吊り、脇の箱は自分の先頭の上に1段でそろえる。3 は中央の先頭の上に高めに吊る。
import { isTate, tatePlan } from "./narabeTate";

export type Narabe = 1 | 2 | 3;

/** 電車の寸法（m。模型の倍率 1.3 を掛けた値）。先頭の幅の半分・先頭の下と屋根の高さ・後ろの車両の幅の半分 */
export const BODY = { HALF: 1.0, BOTTOM: 0.15, TOP: 2.9, COACH_HALF: 1.0 };
/** 車体の長さ（m）。narabe=1 は4両、2・3 は横へ動く時にほかの電車へ刺さらないよう2両 */
export const BODY_LEN: Record<Narabe, number> = { 1: 31, 2: 15, 3: 15 };
/** 先頭の1両の長さ（m） */
export const LOCO_LEN = 7.3;
export const TRACKS = [-10.2, -3.4, 3.4, 10.2];
/** 線路の間隔（m）。縦に持ったスマホの並び（narabeTate.ts）だけ、画面に合わせて替える */
export const GAP = 6.8;
export const tracksFor = (gap: number) => [-1.5 * gap, -0.5 * gap, 0.5 * gap, 1.5 * gap];
export const N = 4;
/** 線路の間隔を替えた時の、線路6本（外側の2本は電車なし）とホーム5本の横の位置・ホームの幅 */
export const OUT_TRACK = 3.2;
export const groundFor = (gap: number) => {
  const e = 1.5 * gap;
  const w = clamp(gap - 3.2, 1.2, 6);
  return { tracks: [-e - OUT_TRACK, -e, -gap / 2, gap / 2, e, e + OUT_TRACK], plats: [-e - 6.8, -gap, 0, gap, e + 6.8], widths: gap === GAP ? [3, 3, 3.6, 3, 3] : [3, w, w, w, 3] };
};
/** 視点の奥行きの位置（世界の z）と、中央の電車の先頭までの奥行き（m） */
export const CAM_Z = -1;
export const D0 = 5.6;
/** 中央を替える札の見える大きさ（狭い画面は小さくし、押せる所は文字の層で 44px に広げる） */
export const btnSize = (W: number, V: number) => (V < 240 ? 28 : W < 600 ? 30 : 44);
/** 今何本目かの点の幅（札と札の間に置く） */
export const DOTS_W = 44;
/** 画面の端・物どうしの隙間 */
const M = 5;
const G = 4;
/** 中央は脇のこの倍より大きい */
const RATIO = 2;
/** 途中でも、一番大きい1本は止まった時のこの割合より大きい */
const HERO = 0.57;
/** 払う指の向きに動く並びでの下限。下げるほど、入れ替わる2本を均等に動かせる */
const HERO_FLOW = 0.505;
/** 脇の先頭の幅の半分は、これより小さくしない（置けない時は少しずつ下げる） */
const SIDE_MIN = 13;
/** 払う指の向きに電車が動く並び（narabe=1）での、脇の先頭の幅の半分の下限と、奥の景色が指と逆へ動いてよい量（px） */
const flowSide = (W: number, s0: number) => (W >= 480 ? s0 * 0.17 : W >= 360 ? 12 : 9.5);
const FAR_BACK = 40;

export interface Rect {
  l: number;
  t: number;
  r: number;
  b: number;
}
export interface PlanInput {
  narabe: Narabe;
  W: number;
  H: number;
  /** 使ってよい上下の範囲（一言の下の端・吹き出しの上の端） */
  top: number;
  bottom: number;
  /** 脇の発車案内の幅（電車ごと。名前と印の2段）と高さ */
  labelW: number[];
  labelH: number;
  /** 中央の発車案内の幅（一番広い時・一番狭い時）と、3行の高さ */
  centerW: number;
  centerMinW: number;
  /** 脇の案内を自分の電車に一番近づけるために、ここまでは中央の案内を狭めてよい（0 なら近づける並びを探さない） */
  ownMinW: number;
  centerH: number;
}
export interface TrainPose {
  x: number;
  /** 1m が何 px か */
  s: number;
  /** 世界の横の位置（m） */
  X: number;
  /** 視点からの奥行き（m） */
  d: number;
  nose: Rect;
}
export interface BoardPose extends Rect {
  /** 0 = 脇の見出しだけ、1 = 中央の3行 */
  k: number;
  /** 濃さ（奥を回る1本だけ、陰に入る間は消える） */
  a: number;
  /** 字の濃さ: 主役の板だけ字が出る。入れ替わる真ん中で、出ていく板から入る板へ渡す（字の出ている板はいつも1枚まで） */
  show: number;
}
export interface Layout {
  f: number;
  /** 視点: 世界の横・高さ、画面の消失点 p・目の高さ yh、焦点（px） */
  cam: { x: number; y: number };
  p: number;
  yh: number;
  F: number;
  W: number;
  H: number;
  trains: TrainPose[];
  boards: BoardPose[];
  /** 線路の間隔（m）。床とホームもこれに合わせる */
  gap: number;
}
/** 発車案内の出し方の段。画面が低いほど下がる: 名前と印の2段 → 名前と印を1行 → 名前だけ → 中央も見出しだけ */
export type Level = 0 | 1 | 2 | 3 | 4;
/** 脇の1行の形・中央の見出しだけの形の高さ */
export const ROW_H = 26;

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const mod = (v: number, n: number) => ((v % n) + n) % n;
export const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
/** a の周りに g だけ余白を足して b と重なる面積 */
const hit = (a: Rect, b: Rect, g: number) => Math.max(0, Math.min(a.r + g, b.r) - Math.max(a.l - g, b.l)) * Math.max(0, Math.min(a.b + g, b.b) - Math.max(a.t - g, b.t));
const rectGap = (a: Rect, b: Rect) => Math.hypot(Math.max(0, a.l - b.r, b.l - a.r), Math.max(0, a.t - b.b, b.t - a.b));

/** 電車の先頭の箱 */
const noseOf = (x: number, s: number, yh: number, eye: number): Rect => ({ l: x - s, r: x + s, t: yh - (BODY.TOP - eye) * s, b: yh + (eye - BODY.BOTTOM) * s });
const pose = (x: number, s: number, X: number, F: number, yh: number, eye: number): TrainPose => ({ x, s, X, d: F / s, nose: noseOf(x, s, yh, eye) });

/** 奥の電車 j の先頭のうち、手前の電車 i の車体（先頭から後ろの端まで）の陰に入る幅（px） */
export function hiddenBy(i: TrainPose, j: TrainPose, p: number, F: number, len: number): number {
  if (j.d <= i.d) return 0;
  const se = F / Math.min(j.d, i.d + len);
  const c = p + ((i.x - p) / i.s) * se;
  const l = Math.min(i.x - i.s, c - BODY.COACH_HALF * se);
  const r = Math.max(i.x + i.s, c + BODY.COACH_HALF * se);
  return Math.max(0, Math.min(r, j.x + j.s) - Math.max(l, j.x - j.s));
}

/** narabe=1 の1つの形: 消失点・視点の横・4本の大きさ */
interface Rail {
  p: number;
  camX: number;
  s: number[];
}
interface Move {
  path: Rect[][];
  over: number;
}
/** 画面の大きさごとに1回だけ作る決まり（電車の置き場所・消失点・発車案内の置き場所） */
export interface Plan {
  in: PlanInput;
  level: Level;
  /** 脇の印の置き場所: 名前の下・名前の右・出さない */
  mark: "under" | "right" | "none";
  eye: number;
  yh: number;
  F: number;
  s0: number;
  centerW: number;
  /** 脇の発車案内の幅と高さ、中央の高さ（段によって替わる） */
  labelW: number[];
  labelH: number;
  centerH: number;
  prev: Rect;
  next: Rect;
  dots: Rect;
  /** narabe=1: 中央が c の時の形。2・3: 置き場所 [左, 中央, 右, 奥] */
  rail: Rail[];
  /** narabe=1: どの替わり目でも、入れ替わる2本が払う指の向きへ動く並び */
  flow: boolean;
  /** 脇の案内を先頭の横に吊る、指の向きへ動く並び（高さの無い画面） */
  beside?: boolean;
  slots: { x: number; s: number }[];
  p: number;
  /** 止まった形の発車案内（中央 c ごと、電車 i ごと） */
  rest: Rect[][];
  /** 成り立たなかった重なりの面積（0 なら全部の止まった形で重なり0） */
  bad: number;
  /** 中央 c → c+1 の途中の発車案内と、narabe=1 の電車（初めて要る時に作る） */
  moves: (Rect[][] | undefined)[];
  /** 途中の道筋を作る途中（何通り試したかと、今の一番） */
  tries: ({ n: number; best: Move | null; run: Generator<void, Move> | null } | undefined)[];
  glide: (Rail[] | undefined)[];
  /** 途中の電車の道を探す途中（下ごしらえで少しずつ進める） */
  glideRun?: (Generator<void, Rail[] | null> | undefined)[];
  /** 2・3 の途中の、奥を回る電車の道筋（FO+1 点の x）と、その案内を消す所（真ん中と、そこから半分の長さ） */
  orbit: { lb: number[]; br: number[]; gone: { at: number; half: number }[] } | null;
  /** 線路の間隔（m）。無ければ GAP */
  gap?: number;
  /** 主役の板の題名の行数（0 = 時刻と題名を1行に）。無ければ 0 */
  lines?: 0 | 1 | 2;
  /** 主役から離れた割合 → 板の広がり（narabeTate.ts の並びだけ。無ければ boardK） */
  kAt?: (v: number) => number;
}

/** 途中を割る数（この間は直線でつなぐ） */
const FR = 24;
const FO = 50;

// ---- 電車 ----
const railPoses = (g: Rail, F: number, yh: number, eye: number, gap = GAP) => {
  const X = gap === GAP ? TRACKS : tracksFor(gap);
  return g.s.map((s, j) => pose(g.p + (X[j] - g.camX) * s, s, X[j], F, yh, eye));
};

/** 左右を裏返した形（線路は左右対称なので、中央が 3−c の時の形になる） */
const mirror = (g: Rail, W: number): Rail => ({ p: W - g.p, camX: -g.camX, s: [...g.s].reverse() });

/** 3点を通り、行き過ぎない曲線（真ん中の点 (um, vm) での傾き m と、出だしの傾き m0 × 平均の傾き を指定する） */
function bend(v0: number, v1: number, um: number, vm: number, m: number, u: number, m0: number): number {
  const seg = (k: number, a: number, b: number, w: number, ma: number, mb: number) => {
    const k2 = k * k;
    const k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * a + (k3 - 2 * k2 + k) * w * ma + (3 * k2 - 2 * k3) * b + (k3 - k2) * w * mb;
  };
  const g0 = (vm - v0) / um;
  const g1 = (v1 - vm) / (1 - um);
  return u <= um ? seg(u / um, v0, vm, um, m0 * g0, m) : seg((u - um) / (1 - um), vm, v1, 1 - um, m, clamp((3 * g1 - m) / 2, Math.min(0, 3 * g1), Math.max(0, 3 * g1)));
}
/** 中央 c → c+1 の途中。4本の画面の x を先に決め（どれも行き先へ一方向に動く）、視点と消失点を滑らかに結んで、大きさ s = (x − p) ÷ (線路の横 − 視点) を解く。
 *  入ってくる電車の線路を視点が越える瞬間だけは x = p でなければならないので、視点の曲線をその点に通す。
 *  x の曲がり具合の組の中から、指より速く跳ばず、途中で小さくなりすぎない物を選ぶ */
function glideOf(P: Plan, c: number): Rail[] {
  // 3本目 → 4本目は、1本目 → 2本目を左右に裏返して逆から見た物
  if (c === 2) return (P.glide[0] ??= glideOf(P, 0)).map((g) => mirror(g, P.in.W)).reverse();
  if (P.flow) {
    const run = flowRun(P, c);
    let r = run.next();
    while (!r.done) r = run.next();
    if (r.value) return r.value;
  }
  if (c === 0) {
    const g = glideEdge(P);
    if (g) return g;
  }
  const A = P.rail[c];
  const B = P.rail[c + 1];
  const { W } = P.in;
  const unit = (W * SWIPE) / FR;
  const xsOf = (g: Rail) => g.s.map((s, j) => g.p + (TRACKS[j] - g.camX) * s);
  const xa = xsOf(A);
  const xb = xsOf(B);
  const X = TRACKS[c + 1];
  const cross = (A.camX - X) * (B.camX - X) < 0;
  let best = { v: Infinity, g: [] as Rail[] };
  // out は、入れ替わる2本を途中で外へ開く量。2本の間が狭いと、線路の間隔が決まっているので2本とも小さくなる
  for (const out of [0, 0.012, 0.024, 0.036])
  for (const al of [1, 1.6, 2.4])
    for (const be of [1, 1.6, 2.4])
      for (const pe of cross ? [0.7, 1.1, 1.7] : [1]) {
        const xAt = (u: number) => xa.map((v, j) => lerp(v, xb[j], j === c ? u ** al : j === c + 1 ? 1 - (1 - u) ** be : u) + (j === c ? -1 : j === c + 1 ? 1 : 0) * out * W * 4 * u * (1 - u));
        const pAt = (u: number) => lerp(A.p, B.p, u ** pe);
        const gapAt = (u: number) => xAt(u)[c + 1] - pAt(u);
        let um = 0.5;
        if (cross) {
          let lo = 0;
          let hi = 1;
          for (let i = 0; i < 30; i++) {
            um = (lo + hi) / 2;
            if (gapAt(um) * gapAt(0) > 0) lo = um;
            else hi = um;
          }
          if (um < 0.15 || um > 0.95) continue;
        }
        const slope = cross ? (gapAt(um - 0.001) - gapAt(um + 0.001)) / 0.002 : 0;
        for (const m0 of cross ? [0.15, 0.4, 0.8] : [1])
        for (const k of cross ? [0.4, 0.55, 0.7, 0.85] : [1]) {
          const at = P.s0 * k;
          const g: Rail[] = [A];
          let v = 0;
          let last = xa;
          let small = Infinity;
          for (let t = 1; t < FR && v < best.v; t++) {
            const u = t / FR;
            const x = xAt(u);
            const p = pAt(u);
            const camX = cross ? bend(A.camX, B.camX, um, X, slope / at, u, m0) : lerp(A.camX, B.camX, u);
            const s = x.map((q, j) => (Math.abs(TRACKS[j] - camX) < 0.03 ? at : (q - p) / (TRACKS[j] - camX)));
            const prev = g[t - 1].s;
            for (let j = 0; j < N; j++) {
              if (!(s[j] > 2)) v += 500;
              v += Math.max(0, Math.abs(x[j] - last[j]) / unit - 1.5) * 40 + Math.max(0, s[j] - P.s0) * 6 + Math.max(0, (x[j] - last[j]) * Math.sign(xa[j] - xb[j])) * 2;
              v += Math.max(0, M - 2 - (x[j] - s[j]), x[j] + s[j] - (W - M + 2)) * 0.6;
              if (j > 0) v += Math.max(0, x[j - 1] + s[j - 1] + 2 - (x[j] - s[j])) * 3;
              // 小さくなる電車は小さくなる一方、大きくなる電車は大きくなる一方に近づける
              v += Math.max(0, (s[j] - prev[j]) * Math.sign(A.s[j] - B.s[j])) * 2.5 + Math.max(0, Math.abs(s[j] - prev[j]) / P.s0 - 0.07) * 260;
            }
            small = Math.min(small, Math.max(...s));
            g.push({ p, camX, s });
            last = x;
          }
          v += ((P.s0 - small) / P.s0) * 90 + Math.max(0, HERO - small / P.s0) * 900;
          if (v < best.v && g.length === FR) best = { v, g: [...g, B] };
        }
      }
  return best.g.length ? best.g : Array.from({ length: FR + 1 }, (_, t) => ({ p: lerp(A.p, B.p, t / FR), camX: lerp(A.camX, B.camX, t / FR), s: A.s.map((v, j) => lerp(v, B.s[j], t / FR)) }));
}

const flowRun = (P: Plan, c: number) => ((P.glideRun ??= [])[c] ??= glideFlow(P, c));
/** 払う指の向きへ動く並びの途中。入れ替わる2本の離れ D は大きさと視点で決まるので、2本の真ん中を「D の変わる量の半分」以上ずつ左へ送る。
 *  こうすると、どの瞬間も2本とも右へは戻らない。小さくなる1本は小さくなる一方、大きくなる1本は大きくなる一方 */
function* glideFlow(P: Plan, c: number): Generator<void, Rail[] | null> {
  const A = P.rail[c];
  const B = P.rail[c + 1];
  const { W } = P.in;
  const unit = (W * SWIPE) / FR;
  const xsOf = (g: Rail) => g.s.map((s, j) => g.p + (TRACKS[j] - g.camX) * s);
  const xa = xsOf(A);
  const xb = xsOf(B);
  const o = c;
  const n = c + 1;
  const gap = TRACKS[n] - TRACKS[o];
  const fall = (xa[o] + xa[n] - xb[o] - xb[n]) / 2;
  const Da = xa[n] - xa[o];
  const Db = xb[n] - xb[o];
  // 入れ替わる瞬間の2本の大きさ。大きいほど2本が離れるので、左へ送れる量で上限が決まる。
  // 左へ送れる量のうち free の分は、離れるのに使わず2本で均等に動く（次に来る1本が、払いの前半から動く）
  const sizeAt = (free: number) => (fall * (1 - free) + (Da + Db) / 2) / gap;
  const cap = Math.min(P.s0 * 0.66, sizeAt(0));
  let best = { v: Infinity, g: [] as Rail[], short: 1 };
  let was = 0;
  for (const free of [0.65, 0.53, 0.4, 0.2, 0.05]) {
    const at = Math.max(Math.min(cap, P.s0 * HERO_FLOW), Math.min(cap * 0.995, sizeAt(free)));
    // 同じ大きさは2度探さない。前半から動ける道が見つかったら、動く量の少ない道は探さない
    if (Math.abs(at - was) < 0.05 || (free < 0.5 && best.short === 0)) continue;
    was = at;
    for (const uh of c === 1 ? [0.5] : [0.3, 0.38, 0.42, 0.46, 0.54])
      for (const m0 of [0.6, 1, 1.4])
        for (const cv of c === 1 ? [0.5] : [0.25, 0.4, 0.55, 0.7]) {
          yield;
          for (const cm of [0.7, 1, 1.5])
            for (const lean of c === 1 ? [0] : [-0.7, 0, 0.7]) {
              if (at <= Math.max(A.s[n], B.s[o]) + 1) continue;
              const S: number[][] = [];
              const D: number[] = [];
              const cam: number[] = [];
              let need = 0;
              for (let t = 0; t <= FR; t++) {
                const u = t / FR;
                const so = t === FR ? B.s[o] : bend(A.s[o], B.s[o], uh, at, (B.s[o] - A.s[o]) * m0, u, 1);
                const sn = t === FR ? B.s[n] : bend(A.s[n], B.s[n], uh, at, (B.s[n] - A.s[n]) * m0, u, 1);
                const x = bend(A.camX, B.camX, uh, lerp(A.camX, B.camX, cv), (B.camX - A.camX) * cm, u, 1);
                S.push([so, sn]);
                cam.push(x);
                D.push((TRACKS[n] - x) * sn - (TRACKS[o] - x) * so);
                if (t) need += Math.abs(D[t] - D[t - 1]) / 2;
              }
              const rest = fall - need;
              if (rest < 0) continue;
              // 一番大きい1本は止まった時の HERO_FLOW 倍を割らない。割ってよいのは、2本を指の向きへだけ動かすと届かない時だけ
              let short = 0;
              let v = Math.abs(uh - 0.5) * 60 + (1 - at / P.s0) * 60 + Math.max(0, Math.min(HERO_FLOW, cap / P.s0) - at / P.s0) * 4000;
              let mid = (xa[o] + xa[n]) / 2;
              const g: Rail[] = [A];
              let last = xa;
              for (let t = 1; t <= FR && v < best.v; t++) {
                const u = (t - 0.5) / FR;
                mid -= Math.abs(D[t] - D[t - 1]) / 2 + (rest / FR) * (1 + lean * (1 - 2 * u));
                const xo = mid - D[t] / 2;
                const p = xo - (TRACKS[o] - cam[t]) * S[t][0];
                const x = TRACKS.map((_, j) => (j === o ? xo : j === n ? xo + D[t] : lerp(xa[j], xb[j], t / FR)));
                const s = x.map((q, j) => (j === o ? S[t][0] : j === n ? S[t][1] : (q - p) / (TRACKS[j] - cam[t])));
                const prev = g[t - 1].s;
                for (let j = 0; j < N; j++) {
                  if (!(s[j] > 2)) v += 500;
                  v += Math.max(0, Math.abs(x[j] - last[j]) / unit - 1.4) * 40;
                  v += Math.max(0, M - 2 - (x[j] - s[j]), x[j] + s[j] - (W - M + 2)) * 3;
                  if (j > 0) v += Math.max(0, x[j - 1] + s[j - 1] + 2 - (x[j] - s[j])) * 3;
                  if (j !== o && j !== n) v += Math.max(0, s[j] - at * 0.8) * 1.5;
                  v += Math.max(0, (s[j] - prev[j]) * Math.sign(A.s[j] - B.s[j])) * (j === o || j === n ? 30 : 2) + Math.max(0, Math.abs(s[j] - prev[j]) / P.s0 - 0.07) * 260;
                }
                // 奥の景色も行ったり来たりさせない
                v += Math.max(0, (p - g[t - 1].p) * Math.sign(A.p - B.p)) * 1.5;
                // 指を動かし始めた所から、中央の電車が付いてくる（左右どちらへ払っても）
                if (t === 3) v += Math.max(0, unit * 2 - (xa[o] - xo)) * 4;
                if (t === FR - 3) v += Math.max(0, unit * 2 - (x[n] - xb[n])) * 4;
                // 半分まで払ったら、手前へ来る1本も自分の動きの4分の1より多く動いている（左右どちらへ払っても）
                if (t === FR / 2) {
                  short = Math.max(0, 0.255 - (xa[n] - x[n]) / (xa[n] - xb[n])) + Math.max(0, 0.255 - (xo - xb[o]) / (xa[o] - xb[o]));
                  v += short * 900;
                }
                g.push({ p, camX: cam[t], s });
                last = x;
              }
              if (v < best.v && g.length === FR + 1) best = { v, g: [...g.slice(0, FR), B], short };
            }
        }
  }
  return best.g.length ? best.g : null;
}

/** 1本目 → 2本目。大きさが入れ替わる瞬間に、2本とも止まった時の HERO 倍あるようにする。
 *  その瞬間の2本の離れは 線路の間隔 × 大きさ と決まるので、先に大きさ（出ていく1本・入ってくる1本）と視点の動きを決め、画面の x の方を解く */
function glideEdge(P: Plan): Rail[] | null {
  const A = P.rail[0];
  const B = P.rail[1];
  const { W } = P.in;
  const unit = (W * SWIPE) / FR;
  const xsOf = (g: Rail) => g.s.map((s, j) => g.p + (TRACKS[j] - g.camX) * s);
  const xa = xsOf(A);
  const xb = xsOf(B);
  const offA = xa[0] - A.s[0];
  const offB = xb[0] - B.s[0];
  let best = { v: Infinity, g: [] as Rail[] };
  const at = P.s0 * HERO;
  if (A.s[1] >= at || B.s[0] >= at) return null;
  // 2本目が一番右へ来る時に、3本目・4本目がその分だけよける
  const x1h = M + at * (1 + TRACKS[1] - TRACKS[0]);
  const dodge = (j: number, need: number, uh: number) => Math.max(0, need - lerp(xa[j], xb[j], uh));
  for (const uh of [0.26, 0.32, 0.38, 0.44, 0.5])
    for (const m0 of [0.5, 0.9, 1.3])
      for (const m1 of [0.4, 0.8, 1.2])
        for (const cv of [0.1, 0.25, 0.4, 0.55, 0.7])
          for (const cm of [0.5, 1, 1.6]) {
            const g: Rail[] = [A];
            let v = 0;
            let last = xa;
            for (let t = 1; t < FR && v < best.v; t++) {
              const u = t / FR;
              const s0 = bend(A.s[0], B.s[0], uh, at, (B.s[0] - A.s[0]) * m0, u, 1);
              const s1 = bend(A.s[1], B.s[1], uh, at, (B.s[1] - A.s[1]) * m1, u, 1);
              const camX = bend(A.camX, B.camX, uh, lerp(A.camX, B.camX, cv), (B.camX - A.camX) * cm, u, 1);
              const x0 = lerp(offA, offB, u) + s0;
              const p = x0 + (camX - TRACKS[0]) * s0;
              const h = u < uh ? Math.sin((Math.PI / 2) * (u / uh)) ** 2 : Math.cos((Math.PI / 2) * ((u - uh) / (1 - uh))) ** 2;
              const d2 = dodge(2, x1h + at + 5 + A.s[2] * 1.1, uh);
              const d3 = Math.min(dodge(3, x1h + at + 9 + A.s[2] * 2.2 + A.s[3] * 1.1, uh), Math.max(0, W - M - A.s[3] * 1.1 - lerp(xa[3], xb[3], uh)));
              const x = [x0, p + (TRACKS[1] - camX) * s1, lerp(xa[2], xb[2], u) + d2 * h, lerp(xa[3], xb[3], u) + d3 * h];
              const s = [s0, s1, (x[2] - p) / (TRACKS[2] - camX), (x[3] - p) / (TRACKS[3] - camX)];
              const prev = g[t - 1].s;
              for (let j = 0; j < N; j++) {
                if (!(s[j] > 2)) v += 500;
                const d = x[j] - last[j];
                v += Math.max(0, Math.abs(d) / unit - 1.4) * 40 + Math.max(0, Math.abs(d) / unit - 1.85) * 400 + Math.max(0, d * Math.sign(xa[j] - xb[j])) * 3;
                v += Math.max(0, M - 2 - (x[j] - s[j]), x[j] + s[j] - (W - M + 2)) * 0.6;
                if (j > 0) v += Math.max(0, x[j - 1] + s[j - 1] + 2 - (x[j] - s[j])) * 3;
                if (j > 1) v += Math.max(0, s[j] - at * 0.8) * 1.5;
                v += Math.max(0, Math.abs(s[j] - prev[j]) / P.s0 - 0.07) * 260;
              }
              v += Math.max(0, at - 0.02 * P.s0 - Math.max(...s)) * 20;
              g.push({ p, camX, s });
              last = x;
            }
            const end = Math.abs(xb[1] - last[1]) / unit;
            v += Math.max(0, end - 1.4) * 40;
            if (v < best.v && g.length === FR) best = { v, g: [...g, B] };
          }
  return best.g.length ? best.g : null;
}

/** 奥を回る電車の大きさ: 出だしで奥へ下がり、終わりで置き場所の大きさに戻る */
const FAR = 0.16;
const orbitS = (a: number, b: number, s0: number, k: number) => {
  const far = Math.min(a, b, Math.max(5, s0 * FAR));
  const e = (t: number) => t * t * (3 - 2 * t);
  return k < 0.4 ? lerp(a, far, e(k / 0.4)) : k > 0.6 ? lerp(far, b, e((k - 0.6) / 0.4)) : far;
};

/** 中央の値 f（narabe=1 は 0〜3、2・3 は輪なのでどんな値でも）での4本の電車 */
export function trainsAt(P: Plan, f: number): { trains: TrainPose[]; camX: number; p: number } {
  if (P.in.narabe === 1) {
    // 端の先は、少しだけ引っ張れる（指についてきて戻る）
    const c = clamp(f, 0, N - 1);
    const i = Math.min(N - 2, Math.floor(c));
    if (c === Math.round(c)) return { trains: railPoses(P.rail[c], P.F, P.yh, P.eye, P.gap), camX: P.rail[c].camX, p: P.rail[c].p };
    const w = (P.glide[i] ??= glideOf(P, i));
    const q = (c - i) * FR;
    const m = Math.min(FR - 1, Math.floor(q));
    const h = q - m;
    const g: Rail = { p: lerp(w[m].p, w[m + 1].p, h), camX: lerp(w[m].camX, w[m + 1].camX, h), s: w[m].s.map((v, j) => lerp(v, w[m + 1].s[j], h)) };
    return { trains: railPoses(g, P.F, P.yh, P.eye, P.gap), camX: g.camX, p: g.p };
  }
  const base = Math.floor(f);
  const k = f - base;
  const [L, C, R, B] = P.slots;
  const at = (a: { x: number; s: number }, b: { x: number; s: number }) => ({ x: lerp(a.x, b.x, k), s: lerp(a.s, b.s, k) });
  const path = (xs: number[] | undefined, a: number, b: number) => {
    if (!xs) return lerp(a, b, k);
    const q = k * FO;
    const n = Math.min(FO - 1, Math.floor(q));
    return lerp(xs[n], xs[n + 1], q - n);
  };
  const roles = [at(C, L), at(R, C), { x: path(P.orbit?.br, B.x, R.x), s: lerp(B.s, R.s, k) }, { x: path(P.orbit?.lb, L.x, B.x), s: orbitS(L.s, B.s, P.s0, k) }];
  const trains: TrainPose[] = new Array(N);
  roles.forEach((q, r) => {
    trains[mod(base + r, N)] = pose(q.x, q.s, (q.x - P.p) / q.s, P.F, P.yh, P.eye);
  });
  return { trains, camX: 0, p: P.p };
}

/** 奥を回る電車の道筋を決める: 手前の電車（と車体）の陰に入る時間が一番短く、次に動きの長さが短い道 */
function orbitPath(P: Plan, movers: (k: number) => TrainPose[], from: number, to: number, sAt: (k: number) => number, cap: number): number[] {
  const { W } = P.in;
  const step = Math.max(3, W / 130);
  const n = Math.floor((W - 2 * M) / step) + 1;
  const xOf = (i: number) => M + i * step;
  const lam = 1 / 5000;
  let D = new Float64Array(n).fill(Infinity);
  const back: Int16Array[] = [];
  const far = Math.max(1, Math.round((W * SWIPE * cap) / FO / step));
  const near = (x: number) => clamp(Math.round((x - M) / step), 0, n - 1);
  D[near(from)] = 0;
  for (let t = 1; t <= FO; t++) {
    const k = t / FO;
    const s = sAt(k);
    const others = movers(k);
    const E = new Float64Array(n).fill(Infinity);
    const bk = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      const x = xOf(i);
      if (x - s < M - step || x + s > W - M + step) continue;
      const me = pose(x, s, (x - P.p) / s, P.F, P.yh, P.eye);
      let h = 0;
      let c = 0;
      const len = BODY_LEN[P.in.narabe];
      for (const o of others) {
        h = Math.max(h, hiddenBy(o, me, P.p, P.F, len) / (2 * s));
        c += hiddenBy(me, o, P.p, P.F, len) * 2;
      }
      c += Math.max(0, h - 0.25) * 30 + (h > 0.45 ? 25 : 0);
      for (let j = Math.max(0, i - far); j <= Math.min(n - 1, i + far); j++) {
        const v = D[j] + (i - j) * (i - j) * step * step * lam;
        if (v + c < E[i]) {
          E[i] = v + c;
          bk[i] = j;
        }
      }
    }
    D = E;
    back.push(bk);
  }
  let i = near(to);
  const xs = new Array<number>(FO + 1);
  for (let t = FO; t >= 0; t--) {
    xs[t] = xOf(i);
    if (t > 0) i = back[t - 1][i];
  }
  xs[0] = from;
  xs[FO] = to;
  return xs;
}

// ---- 止まった形の発車案内 ----
interface Sizes {
  labelW: number[];
  labelH: number;
  centerW: number;
  centerMinW: number;
  centerH: number;
}
interface Env {
  W: number;
  /** 脇の案内を、先頭の上でなく横に吊る（高さの無い横長の画面） */
  beside: boolean;
  top: number;
  narabe: Narabe;
  /** narabe=3 の、中央の先頭と3行の箱の縦の離れ */
  up: number;
  /** 脇の案内が全部、自分の電車の先頭に一番近い並びだけを通す */
  own: boolean;
}
/** 脇の案内と自分の先頭の離れ・ほかの電車の先頭との離れ（own の時。自分の方が近い） */
const OWN_G = 3;
/** 1段に並べる: 望む真ん中 want から、重ならない所まで動かす量が一番小さくなるようにずらす。入らなければ null */
function spread(items: { i: number; want: number; w: number }[], lo: number, hi: number): Map<number, number> | null {
  const q = [...items].sort((a, b) => a.want - b.want);
  if (q.reduce((v, x) => v + x.w, 0) + G * (q.length - 1) > hi - lo + 0.01) return null;
  // くっついた物どうしを1つのかたまりにして、かたまりの平均の所へ置く
  let blocks: { from: number; to: number; w: number; sum: number; n: number; l: number }[] = [];
  const place = (b: { w: number; sum: number; n: number }) => clamp(b.sum / b.n, lo, hi - b.w);
  q.forEach((x, k) => {
    let b = { from: k, to: k, w: x.w, sum: x.want - x.w / 2, n: 1, l: 0 };
    b.l = place(b);
    while (blocks.length && blocks[blocks.length - 1].l + blocks[blocks.length - 1].w + G > b.l) {
      const a = blocks[blocks.length - 1];
      blocks = blocks.slice(0, -1);
      b = { from: a.from, to: b.to, w: a.w + G + b.w, sum: a.sum + b.sum - (a.w + G) * b.n, n: a.n + b.n, l: 0 };
      b.l = place(b);
    }
    blocks.push(b);
  });
  const out = new Map<number, number>();
  for (const b of blocks) {
    let l = b.l;
    for (let k = b.from; k <= b.to; k++) {
      out.set(q[k].i, l);
      l += q[k].w + G;
    }
  }
  return out;
}
/** 4本の電車に、発車案内4枚を吊る。c は中央、side は3行の箱を吊る側（1 = 先頭の右、-1 = 左）。成り立たなければ null */
function hang(T: TrainPose[], c: number, side: 1 | -1, z: Sizes, env: Env): { rects: Rect[]; centerW: number } | null {
  if (env.beside) return hangBeside(T, c, side, z, env);
  const { W, top, narabe, own } = env;
  const nc = T[c].nose;
  const ids = [0, 1, 2, 3].filter((i) => i !== c);
  const rects: Rect[] = new Array(N);
  let tier = Math.min(...ids.map((i) => T[i].nose.t)) - G;
  const put = (i: number, l: number, b: number) => (rects[i] = { l, t: b - z.labelH, r: l + z.labelW[i], b });
  const over: number[] = [];
  let high = tier - z.labelH - G;
  for (const g of [ids.filter((i) => T[i].x < T[c].x), ids.filter((i) => T[i].x >= T[c].x)]) {
    if (!g.length) continue;
    const left = T[g[0]].x < T[c].x;
    const lo = left ? M : nc.r + G;
    const hi = left ? nc.l - G : W - M;
    let q = g;
    if (own) {
      // 中央の先頭の上へは出さず、自分の先頭のすぐ上に下ろす（中央の先頭の方が近くならないように）
      const row = spread(q.map((i) => ({ i, want: T[i].x, w: z.labelW[i] })), lo, hi);
      if (!row) return null;
      tier = Math.min(...q.map((i) => T[i].nose.t)) - OWN_G;
      row.forEach((l, i) => put(i, l, tier));
      continue;
    }
    let at = tier <= nc.t - G ? spread(q.map((i) => ({ i, want: T[i].x, w: z.labelW[i] })), M, W - M) : spread(q.map((i) => ({ i, want: T[i].x, w: z.labelW[i] })), lo, hi);
    if (!at && g.length > 1) {
      // 1段に入らない時は、中央の電車に一番近い1枚を上の段へ
      const up = left ? g.reduce((a, b) => (T[a].x > T[b].x ? a : b)) : g.reduce((a, b) => (T[a].x < T[b].x ? a : b));
      q = g.filter((i) => i !== up);
      at = spread(q.map((i) => ({ i, want: T[i].x, w: z.labelW[i] })), lo, hi);
      over.push(up);
    }
    if (!at) over.push(...q);
    else at.forEach((l, i) => put(i, l, tier));
  }
  // 3行の箱
  let cw = z.centerW;
  let l: number;
  if (narabe === 3) {
    // 中央の先頭の上。箱の真ん中は先頭の右の端より外に置く（電車の頭の看板に見えないように）
    cw = Math.min(cw, W - 2 * M);
    l = Math.min(W - M - cw, T[c].x + T[c].s - cw / 2 + 4);
  } else {
    const g = own ? OWN_G : G;
    cw = Math.min(cw, side > 0 ? W - M - nc.r - g : nc.l - g - M);
    if (cw < z.centerMinW) return null;
    l = side > 0 ? nc.r + g : nc.l - g - cw;
  }
  const main: Rect = { l, r: l + cw, t: 0, b: narabe === 3 ? nc.t - env.up : nc.t + z.centerH * 0.5 };
  // 上の段の脇の箱: 中央の先頭の上か、下の段の箱の上
  const sit = (i: number, b: number) => {
    const want = clamp(T[i].x - z.labelW[i] / 2, M, W - M - z.labelW[i]);
    return put(i, want, b);
  };
  for (const i of over) {
    let r = sit(i, Math.min(nc.t - G, high + z.labelH + G));
    for (const j of ids) if (j !== i && rects[j] && rects[j] !== r && hit(r, rects[j], G - 0.1) > 0) r = sit(i, Math.min(r.b, rects[j].t - G));
    high = r.t;
  }
  for (const i of ids) {
    const r = rects[i];
    if (r.l < main.r + G && r.r > main.l - G) main.b = Math.min(main.b, r.t - G - 2);
    const n = T[i].nose;
    if (n.l < main.r + 2 && n.r > main.l - 2) main.b = Math.min(main.b, n.t - G);
  }
  main.t = main.b - z.centerH;
  rects[c] = main;
  // 3行の箱と近い高さの脇の箱は、下の端をそろえる
  for (const i of over) if (rects[i].b > main.b && rects[i].b - main.b < 26 && !(rects[i].l < main.r + G && rects[i].r > main.l - G)) put(i, rects[i].l, main.b);
  if (rects.some((r) => r.t < top + 5 || r.l < M - 0.5 || r.r > W - M + 0.5)) return null;
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (hit(rects[i], rects[j], 2) > 0) return null;
  for (const r of rects) for (const t of T) if (hit(r, t.nose, 1) > 0) return null;
  if (own && ids.some((i) => { const g = rectGap(rects[i], T[i].nose); return T.some((t, j) => j !== i && rectGap(rects[i], t.nose) < g + 0.75); })) return null;
  return { rects, centerW: cw };
}
/** 高さの無い画面: 脇の案内は自分の先頭のすぐ横（中央から遠い側が先）、3行の箱は先頭の上の空いた高さに吊る */
function hangBeside(T: TrainPose[], c: number, side: 1 | -1, z: Sizes, env: Env): { rects: Rect[]; centerW: number } | null {
  const { W, top } = env;
  const nc = T[c].nose;
  const rects: Rect[] = new Array(N);
  const far = [0, 1, 2, 3].filter((i) => i !== c).sort((a, b) => Math.abs(T[b].x - T[c].x) - Math.abs(T[a].x - T[c].x));
  for (const i of far) {
    const n = T[i].nose;
    const w = z.labelW[i];
    const b = Math.min(n.b, n.t + Math.max(z.labelH, (n.b - n.t + z.labelH) / 2));
    const out = T[i].x > T[c].x ? 1 : -1;
    let got: Rect | null = null;
    for (const d of [out, -out]) {
      const l = d > 0 ? n.r + 3 : n.l - 3 - w;
      const r = { l, t: b - z.labelH, r: l + w, b };
      if (l < M || r.r > W - M || T.some((t) => hit(r, t.nose, 2) > 0) || rects.some((q) => q && hit(r, q, G) > 0)) continue;
      got = r;
      break;
    }
    // 横に空きが無い時（画面の端の1本など）は、先頭の上
    if (!got) {
      const l = clamp(T[i].x - w / 2, M, W - M - w);
      const y = Math.min(n.t, ...T.filter((t) => t.nose.r > l - 2 && t.nose.l < l + w + 2).map((t) => t.nose.t)) - G;
      got = { l, t: y - z.labelH, r: l + w, b: y };
      if (rects.some((q) => q && hit(got!, q, G) > 0)) return null;
    }
    rects[i] = got;
  }
  // narabe=3 も、真上に吊る高さが無いので先頭の横に吊る
  const cw = Math.min(z.centerW, side > 0 ? W - M - nc.r - G : nc.l - G - M);
  if (cw < z.centerMinW) return null;
  const l = side > 0 ? nc.r + G : nc.l - G - cw;
  let b = nc.t + z.centerH * 0.5;
  for (const q of [...T.map((t) => t.nose), ...rects.filter(Boolean)]) if (q !== nc && q.l < l + cw + G && q.r > l - G) b = Math.min(b, q.t - G);
  rects[c] = { l, t: b - z.centerH, r: l + cw, b };
  if (rects.some((r) => r.t < top + 5 || r.l < M - 0.5 || r.r > W - M + 0.5)) return null;
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (hit(rects[i], rects[j], 2) > 0) return null;
  for (const r of rects) for (const t of T) if (hit(r, t.nose, 1) > 0) return null;
  return { rects, centerW: cw };
}
/** 発車案内が自分の電車の物に見えるか（近さと横の位置の両方で、自分の電車が一番近い枚数）と、離れの合計 */
function ownScore(rects: Rect[], T: TrainPose[], c: number): number {
  let v = 0;
  rects.forEach((r, i) => {
    if (i === c) return;
    const g = T.map((t) => rectGap(r, t.nose));
    const h = T.map((t) => Math.abs((r.l + r.r) / 2 - t.x));
    const lose = (q: number[]) => Math.max(0, ...q.map((x, j) => (j === i ? 0 : q[i] - x)));
    const a = lose(g);
    const b = lose(h);
    v -= (a > 0.5 ? 16 + Math.min(30, a) * 0.4 : 0) + (b > 0.5 ? 26 + Math.min(40, b) : 0) + h[i] * 0.12;
  });
  return v;
}

// ---- 途中の発車案内 ----
/** 案内の左右の順が入れ替わる刻み1つの罰 */
const SWAP = 60;
/** 途中の発車案内を割る数 */
const FB = 16;
/** 奥を回る1本の発車案内の濃さ。自分の電車が半分より陰に入る間と、奥を一気に移る間だけ消える */
const orbitA = (P: Plan, k: number) => (P.orbit ? Math.min(1, ...P.orbit.gone.map((g) => clamp((Math.abs(k - g.at) - Math.max(0.008, g.half - 0.03)) / 0.045, 0, 1))) : 1);
/** 刻み t−1 から t の間に、消えている間の置き場所の替わり目があるか（あればその時） */
const hopIn = (P: Plan, t: number) => P.orbit?.gone.find((g) => g.at > (t - 1) / FB && g.at <= t / FB)?.at;

/** 中央の電車からの離れで、発車案内の大きさを決める（1 = 3行、0 = 見出しだけ） */
const distOf = (P: Plan, f: number, i: number): number => {
  if (P.in.narabe === 1) return Math.abs(f - i);
  const d = mod(f - i, N);
  return Math.min(d, N - d);
};
function boardK(P: Plan, f: number, i: number): number {
  const d = distOf(P, f, i);
  if (P.kAt) return P.kAt(Math.min(1, d));
  // 入れ替わる2枚の幅の合計は、途中ずっと同じ（真ん中では両方に1行ずつ入る）
  return Math.max(0, 1 - d) ** (P.in.W < 360 ? 1.15 : 1);
}
/** 1行目が入る幅（名前と印が横に並んだ所）になるまで、高さは脇の札のまま。中身の無い箱を見せない */
export function sizeAt(P: Plan, i: number, k: number): { w: number; h: number } {
  const w = lerp(P.labelW[i], P.centerW, k);
  const w0 = P.labelW[i] + ROW_FROM(P.in.W);
  const q = clamp((w - w0) / Math.max(1, P.centerW - w0), 0, 1);
  // 1行目が入る高さまでは、数px のうちに伸ばす
  const one = Math.min(P.centerH, P.centerH - (P.in.W >= 900 ? 40 : 32));
  const h0 = lerp(P.labelH, Math.max(P.labelH, one), clamp((w - w0) / 8, 0, 1));
  return { w, h: P.centerH > P.labelH ? Math.max(h0, lerp(P.labelH, P.centerH, q ** 0.8)) : lerp(P.labelH, P.centerH, q) };
}

/** 中央 c → c+1 の途中の発車案内の道筋。重ならない事を一番に、動きの長さを次に短くする（1枚ずつ、ほかの3枚を避けて決め直す）。1コマに動ける幅に上限を置き、飛び越えない */
function planMove(P: Plan, c: number): Rect[][] {
  while (!P.moves[c]) stepMove(P, c);
  return P.moves[c];
}
/** 重なりが残る時は、脇の案内から先に決める順番と、「出ていく箱を先に左へ・入ってくる箱を後から右で上げる」所から始める順番も試す */
const TRIES = [[false, false], [true, false], [false, true], [true, true]];
/** 上の1通りの、さらに一部だけ進める（全部を続けてやると、遅い端末で長く固まる） */
function stepMove(P: Plan, c: number): void {
  const q = (P.tries[c] ??= { n: 0, best: null, run: null });
  const s = (q.run ??= tryMove(P, c, TRIES[q.n][0], TRIES[q.n][1])).next();
  if (!s.done) return;
  const r = s.value;
  q.run = null;
  if (!q.best || r.over < q.best.over) q.best = r;
  q.n += 1;
  if (q.best.over < 40 || q.n >= TRIES.length) P.moves[c] = q.best.path;
}
function* tryMove(P: Plan, c: number, sidesFirst: boolean, turn: boolean): Generator<void, Move> {
  const { W, narabe } = P.in;
  const ring = narabe !== 1;
  const from = P.rest[mod(c, N)];
  const to = P.rest[mod(c + 1, N)];
  const orb = ring ? mod(c + 3, N) : -1;
  const out = mod(c, N);
  const inn = mod(c + 1, N);
  const top = P.in.top + 5;
  const bottom = Math.max(...from.map((r) => r.b), ...to.map((r) => r.b)) + (P.beside ? 3 : 12);
  const T = Array.from({ length: FB + 1 }, (_, t) => trainsAt(P, c + t / FB).trains);
  const size = T.map((_, t) => [0, 1, 2, 3].map((i) => sizeAt(P, i, boardK(P, c + t / FB, i))));
  const path: Rect[][] = T.map((_, t) => {
    const u = t / FB;
    const row = [0, 1, 2, 3].map((i) => {
      const { w, h } = size[t][i];
      if (i === orb) return u < (P.orbit?.gone[0]?.at ?? 0.5) ? { ...from[i] } : { ...to[i] };
      const l = lerp(from[i].l, to[i].l, u);
      const y = lerp(from[i].b, to[i].b, u);
      return { l, t: y - h, r: l + w, b: y };
    });
    if (turn && t > 0 && t < FB) {
      const e = (a: number, b: number) => clamp((u - a) / (b - a), 0, 1);
      const wo = row[out].r - row[out].l;
      const ho = row[out].b - row[out].t;
      const wi = row[inn].r - row[inn].l;
      const hi = row[inn].b - row[inn].t;
      const lo = lerp(lerp(from[out].l, M, e(0, 0.34)), to[out].l, e(0.7, 1));
      const li = lerp(lerp(from[inn].l, W - M - wi, e(0, 0.34)), to[inn].l, e(0.7, 1));
      const bo = Math.max(top + ho, lerp(from[out].b, to[out].b, e(0.6, 0.95)));
      const bi = Math.max(top + hi, lerp(from[inn].b, to[inn].b, e(0.3, 0.7)));
      row[out] = { l: lo, r: lo + wo, t: bo - ho, b: bo };
      row[inn] = { l: li, r: li + wi, t: bi - hi, b: bi };
      return row;
    }
    // 出ていく中央は左、入ってくる中央は右に並べた所から探し始める
    if (t > 0 && t < FB && row[out].r + 4 > row[inn].l) {
      const w = row[out].r - row[out].l;
      const wi = row[inn].r - row[inn].l;
      row[inn].l = Math.min(W - M - wi, Math.max(row[inn].l, M + w + 4));
      row[inn].r = row[inn].l + wi;
      row[out].l = Math.max(M, Math.min(row[out].l, row[inn].l - 4 - w));
      row[out].r = row[out].l + w;
    }
    return row;
  });
  const gx = Math.max(7, W / 48);
  const gy = Math.max(6, (bottom - top) / 30);
  const nx = Math.floor((W - 2 * M - Math.min(...P.labelW)) / gx) + 1;
  const ny = Math.max(1, Math.floor((bottom - top - P.labelH) / gy) + 1);
  const nn = nx * ny;
  const lam = 0.03;
  const lOf = (i: number) => M + i * gx;
  // 縦は箱の下の端で数える（大きさが変わっても吊る高さがそろうように）
  const bOf = (j: number) => top + P.labelH + j * gy;
  const sides = [0, 1, 2, 3].filter((i) => i !== inn && i !== out && i !== orb);
  // 高さの無い画面では、案内の左右の順が電車の順と入れ替わる道を避ける
  const swap = (i: number, t: number, x: number) => (P.beside ? path[t].reduce((v, r, j) => v + (j !== i && (x - (r.l + r.r) / 2) * (i - j) < 0 ? SWAP : 0), 0) : 0);
  const ghost = ring ? [orb] : [];
  const order = sidesFirst ? [...sides, ...ghost, out, inn] : [inn, out, ...sides, ...ghost];
  const hops = Array.from({ length: FB }, (_, t) => t + 1).filter((t) => ring && hopIn(P, t) !== undefined);
  const hop0 = hops[0] ?? 0;
  const hop1 = hops[hops.length - 1] ?? 0;
  const E = Array.from({ length: FB + 1 }, () => new Float64Array(nn));
  const back = Array.from({ length: FB + 1 }, () => new Int32Array(nn));
  const mid = new Float64Array(nn);
  const midAt = new Int32Array(nn);
  for (let it = 0; it < 3; it++) {
    if (it) yield;
    for (const i of order) {
      // 奥を回る1枚は動ける範囲が広くて重いので、最初と最後だけ決め直す
      if (i === orb && it === 1) continue;
      const cell = (r: Rect) => [clamp(Math.round((r.l - M) / gx), 0, nx - 1), clamp(Math.round((r.b - bOf(0)) / gy), 0, ny - 1)];
      const [ax, ay] = cell(from[i]);
      const [bx, by] = cell(to[i]);
      const mine = i === orb;
      // 指の向きへ動く並びでは、入れ替わらない2本の案内を、自分の電車の上から横へ離さない
      const tied = P.flow && P.level < 4 && sides.includes(i);
      const cx = Math.max(2, Math.ceil((Math.abs(bx - ax) / FB) * 2.2), W < 600 || mine ? Math.round((W * SWIPE * (mine ? 3 : 2)) / FB / gx) : 0);
      const cy = Math.max(3, Math.ceil((Math.abs(by - ay) / FB) * 2.2));
      E[0].fill(Infinity);
      E[0][ay * nx + ax] = 0;
      for (let t = 1; t <= FB; t++) {
        const D = E[t - 1];
        const e = E[t].fill(Infinity);
        const { w, h } = size[t][i];
        const u = t / FB;
        const blocks: Rect[] = [];
        const faint = orbitA(P, u) <= 0.02;
        // 奥の1枚が消えている間は、その1枚との重なりを見ない
        if (!(mine && faint)) for (let j = 0; j < N; j++) if (j !== i && !(j === orb && faint)) blocks.push(path[t][j]);
        for (const q of T[t]) blocks.push(q.nose);
        const me = T[t][i];
        // 出発点と終点から届く所だけ見る
        // （奥の1枚は、消えている間の替わり目より前は出発点から、後は終点から届く所）
        const near = !mine || t < hop0;
        const far = !mine || t >= hop1;
        const y0 = Math.max(0, near ? ay - cy * t : 0, far ? by - cy * (FB - t) : 0);
        const y1 = Math.min(ny - 1, near ? ay + cy * t : ny, far ? by + cy * (FB - t) : ny);
        const x0 = Math.max(0, near ? ax - cx * t : 0, far ? bx - cx * (FB - t) : 0);
        const x1 = Math.min(nx - 1, near ? ax + cx * t : nx, far ? bx + cx * (FB - t) : nx);
        // 消えている間の替わり目は、どこへでも移れる
        let hop = -1;
        if (mine && hopIn(P, t) !== undefined) {
          hop = 0;
          for (let q = 1; q < nn; q++) if (D[q] < D[hop]) hop = q;
        }
        const py0 = Math.max(0, y0 - cy);
        const py1 = Math.min(ny - 1, y1 + cy);
        if (hop < 0) for (let q = py0; q <= py1; q++)
          for (let x = x0; x <= x1; x++) {
            let best = Infinity;
            let bi = -1;
            for (let r = Math.max(0, x - cx); r <= Math.min(nx - 1, x + cx); r++) {
              const v = D[q * nx + r] + lam * (x - r) * (x - r) * gx * gx;
              if (v < best) {
                best = v;
                bi = r;
              }
            }
            mid[q * nx + x] = best;
            midAt[q * nx + x] = bi;
          }
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++) {
            let best = hop < 0 ? Infinity : D[hop];
            let bi = hop;
            if (hop < 0) for (let q = Math.max(0, y - cy); q <= Math.min(ny - 1, y + cy); q++) {
              const v = mid[q * nx + x] + lam * (y - q) * (y - q) * gy * gy;
              if (v < best) {
                best = v;
                bi = q * nx + midAt[q * nx + x];
              }
            }
            if (bi < 0) continue;
            // 画面の右と上にはみ出す所は、内側に寄せた箱で見る
            const l = Math.min(lOf(x), W - M - w);
            const y2 = Math.max(bOf(y), top + h);
            const r = { l, t: y2 - h, r: l + w, b: y2 };
            let o = 0;
            for (const q of blocks) o += hit(r, q, 3);
            e[y * nx + x] = best + (o > 0 ? 150 + o * 8 : 0) + rectGap(r, me.nose) * (mine ? 0.3 : 0.05) + swap(i, t, l + w / 2) + (tied ? Math.max(0, Math.abs(l + w / 2 - me.x) - w * 0.45 - (P.beside ? me.s + w / 2 : 0)) * 5 : 0);
            back[t][y * nx + x] = bi;
          }
      }
      let cur = by * nx + bx;
      if (E[FB][cur] === Infinity) continue;
      for (let t = FB; t >= 1; t--) {
        if (t < FB) {
          const { w, h } = size[t][i];
          const l = Math.min(lOf(cur % nx), W - M - w);
          const y2 = Math.max(bOf(Math.floor(cur / nx)), top + h);
          path[t][i] = { l, t: y2 - h, r: l + w, b: y2 };
        }
        cur = back[t][cur];
      }
    }
  }
  path[0] = from.map((r) => ({ ...r }));
  path[FB] = to.map((r) => ({ ...r }));
  // 目の粗さで付いた角を、重なりが増えない範囲でならす
  for (let it = 0; it < 6; it++)
    for (const i of order)
      for (let t = 1; t < FB; t++) {
        if (i === orb && (hopIn(P, t) !== undefined || hopIn(P, t + 1) !== undefined)) continue;
        const r = path[t][i];
        const { w, h } = size[t][i];
        const l = clamp((path[t - 1][i].l + 2 * r.l + path[t + 1][i].l) / 4, M, W - M - w);
        const b = Math.max(top + h, (path[t - 1][i].b + 2 * r.b + path[t + 1][i].b) / 4);
        const q = { l, t: b - h, r: l + w, b };
        const cost = (x: Rect) => path[t].reduce((v, o, j) => v + (j === i || (j === orb && orbitA(P, t / FB) <= 0.02) ? 0 : hit(x, o, 2)), 0) + T[t].reduce((v, o) => v + hit(x, o.nose, 1), 0);
        if (cost(q) <= cost(r) + 0.01) path[t][i] = q;
      }
  let over = 0;
  // 刻みの間（隣の刻みとの真ん中）も見る。1刻みでほかの案内を飛び越える道を選ばないため
  for (let t = 1; t < FB; t++)
    for (const half of [0, 0.5]) {
      const next = path[t + 1];
      const bs = path[t].map((r, i) => (half ? { l: (r.l + next[i].l) / 2, t: (r.t + next[i].t) / 2, r: (r.r + next[i].r) / 2, b: (r.b + next[i].b) / 2 } : r)).filter((_, i) => !(i === orb && (orbitA(P, t / FB) <= 0.02 || (half && hopIn(P, t + 1) !== undefined))));
      bs.forEach((b, i) => {
        for (let j = i + 1; j < bs.length; j++) over += overlap(b, bs[j]) * (half ? 0.5 : 1);
        for (const q of T[t]) over += overlap(b, q.nose) * (half ? 0.3 : 1);
      });
    }
  if (P.flow && P.level < 4) for (let t = 1; t < FB; t++) for (const i of sides) over += Math.max(0, Math.abs((path[t][i].l + path[t][i].r) / 2 - T[t][i].x) - size[t][i].w * 0.45 - (P.beside ? T[t][i].s + size[t][i].w / 2 : 0));
  // 案内の左右の順が入れ替わる道も選ばない
  if (P.beside) for (let t = 1; t < FB; t++) path[t].forEach((r, i) => (over += swap(i, t, (r.l + r.r) / 2)));
  return { path, over };
}

// ---- 画面の大きさごとの決まり ----
interface Geo {
  rail: Rail[];
  slots: { x: number; s: number }[];
  p: number;
  rest: Rect[][];
  centerW: number;
  c: number;
}
/** narabe=1。中央が1本目・2本目の時の形を決め、3本目・4本目は左右を裏返す */
function* railGeo(inp: PlanInput, s0: number, yh: number, eye: number, z: Sizes, min: number, beside: boolean, up: number, own: boolean): Generator<void, Geo | null> {
  const { W } = inp;
  const F = D0 * s0;
  const env: Env = { W, top: inp.top, narabe: 1, beside, up, own };
  // 裏返しても入るように、左右で向かい合う2本の広い方の幅で決める
  const zz: Sizes = { ...z, labelW: z.labelW.map((w, i) => Math.max(w, z.labelW[3 - i])) };
  const half: Rail[] = [];
  let cost = 0;
  let cw = z.centerW;
  const hiS = s0 / RATIO;
  // 高さの無い横長は、入らない大きさを何度も試すので、粗く探す
  const grid = (W > 600 && inp.bottom - inp.top < 240 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((k) => lerp(min, hiS, k));
  const big = [...grid].reverse();
  const gap = TRACKS[1] - TRACKS[0];
  for (const c of [1, 0]) {
    let best: { g: Rail; v: number; w: number } | null = null;
    for (const sL of c === 0 ? [0] : grid) {
      const x0 = c === 0 ? M + s0 : M + (own ? Math.max(2 * sL, zz.labelW[0]) : 2 * sL) + G + s0;
      if (x0 + s0 + G + z.centerMinW > W - M + 0.01) continue;
      // 視点の横のずれ。左にも1本いる時は、その1本が画面の左の端に来る値を解く
      const as = c === 0 ? [0.4, 0.8, 1.2, 1.7] : [0, 0.25].map((d) => Math.max(own ? 0.05 : 0.25, (gap * sL - (x0 - M - sL)) / (s0 - sL)) + d);
      for (const a of as) {
        if (a > 3) continue;
        yield;
        const camX = TRACKS[c] + a;
        const p = x0 + a * s0;
        const X = (i: number, s: number) => p + (TRACKS[i] - camX) * s;
        if (c === 1 && (X(0, sL) - sL < M - 1 || X(0, sL) + sL > x0 - s0 - G + 1)) continue;
        // 大きい方から試すと、小さい並びを早く見送れる
        for (const s1 of c === 0 ? big : [s0])
          for (const s2 of big)
            for (const s3 of big) {
              const s = [c === 0 ? s0 : sL, s1, s2, s3];
              const x = s.map((v, i) => X(i, v));
              if (x[3] + s[3] > W - M + 0.5) continue;
              if (x.some((v, i) => i > 0 && v - s[i] - (x[i - 1] + s[i - 1]) < 2.5)) continue;
              const side = s.filter((_, i) => i !== c);
              const base = -(Math.min(...side) / s0) * 90 - (side.reduce((q, w) => q + w, 0) / s0) * 18 + Math.abs(a - 1) * (c === 0 ? 24 : 6) + (c === 0 ? Math.max(0, M + s0 * HERO * (1 + gap) - x[1]) * 1.2 : 0);
              // 案内の置き方で良くなるのは箱の幅の分だけ。それでも今の一番に届かない並びは、案内を置いてみない
              if (best && base - (z.centerW - z.centerMinW) * 0.12 >= best.v) continue;
              const g: Rail = { p, camX, s };
              const T = railPoses(g, F, yh, eye);
              const h = hang(T, c, 1, zz, env);
              if (!h) continue;
              const v = base - ownScore(h.rects, T, c) - (h.centerW - z.centerMinW) * 0.12;
              if (!best || v < best.v) best = { g, v, w: h.centerW };
            }
      }
    }
    if (!best) return null;
    half[c] = best.g;
    cost += best.v;
    cw = Math.min(cw, best.w);
  }
  const rail = [half[0], half[1], mirror(half[1], W), mirror(half[0], W)];
  const rest: Rect[][] = [];
  for (let c = 0; c < N; c++) {
    const h = hang(railPoses(rail[c], F, yh, eye), c, c < 2 ? 1 : -1, { ...z, centerW: cw, centerMinW: Math.min(cw, z.centerMinW) }, env);
    if (!h) return null;
    rest.push(h.rects);
  }
  return { rail, slots: [], p: 0, rest, centerW: cw, c: cost };
}
/** narabe=1。払うたびに入れ替わる2本が必ず指の向きへ動く止まり方を選ぶ。脇の案内が自分の電車に一番近い条件（own）は守る。
 *  動く量は止まった形どうしの差で決まるので、中央が1本目の形と2本目の形を組で選ぶ（2 → 3本目は、2本目の形とその裏返しの差） */
function* flowGeo(inp: PlanInput, s0: number, yh: number, eye: number, z: Sizes, own: boolean): Generator<void, Geo | null> {
  const { W } = inp;
  const F = D0 * s0;
  const env: Env = { W, top: inp.top, narabe: 1, beside: false, up: G, own };
  const zz: Sizes = { ...z, labelW: z.labelW.map((w, i) => Math.max(w, z.labelW[3 - i])) };
  const gap = TRACKS[1] - TRACKS[0];
  const lo = flowSide(W, s0);
  const hi = s0 / RATIO;
  const R = W - M;
  const xR = R - z.centerMinW - OWN_G - s0;
  const L = zz.labelW;
  const step = Math.max(2, W / (W < 600 ? 150 : 70));
  // 中央が2本目: 1本目は画面の左の端、4本目は右の端に付け、3本目はできるだけ右（右へ寄せるほど、次に払った時に大きく動く）
  const two: { g: Rail; x: number[]; w: number }[] = [];
  // 広い画面は、左の1本との間が空きすぎない所まで左へも探す
  const roomy = W >= 600;
  const btn = btnSize(W, inp.bottom - inp.top);
  const pager = btn * 2 + DOTS_W + 28;
  /** 「‹ ›」の札を置ける所（どの電車を中央にしても先頭が来ない幅）が、画面の真ん中・どこか・無し */
  const seat = (x0: number, x1: number) => {
    const q = [-s0, ...[x0, x1, W - x1, W - x0].sort((a, b) => a - b), W + s0];
    if (q.every((x) => Math.abs(x - W / 2) >= s0 + pager / 2)) return 2;
    return q.some((x, i) => i > 0 && x - q[i - 1] - 2 * s0 >= pager) ? 1 : 0;
  };
  const xL1 = M + L[0] + G + s0;
  const x1s = [0, 0.06, 0.12, 0.2, 0.3, 0.45, 0.7, 1].map((k) => xR - (z.centerW - z.centerMinW) * k);
  for (const x1 of roomy ? [...x1s, ...Array.from({ length: 20 }, (_, i) => lerp(x1s[7], xL1, (i + 1) / 20))] : x1s)
    for (let p = W / 2 - FAR_BACK / 2; p <= W * 0.6; p += step) {
      yield;
      const a = (x1 - p) / s0;
      const sL = Math.min(hi, (p - M) / (gap + 1 - a));
      const xL = p + (a - gap) * sL;
      if (sL < lo || xL - sL < M - 0.01 || xL + sL + G > x1 - s0 || M + L[0] + G > x1 - s0) continue;
      const s3 = Math.min(hi, (R - p) / (2 * gap + a + 1));
      if (s3 < lo) continue;
      const x3 = p + (2 * gap + a) * s3;
      // 粗く左へ寄せて、置けた所から半歩ずつ右へ戻す
      const from = x3 - s3 - lo - 2.5;
      let hit: (typeof two)[number] | null = null;
      for (let x2 = from, back = 0; x2 <= from && x2 > Math.max(x1 + s0 + lo + 2.5, W - x1 + 1) && back < 4; x2 += hit ? step / 2 : -step * 2) {
        if (hit) back += 1;
        const s2 = (x2 - p) / (gap + a);
        if (s2 < lo || s2 > hi || x2 + s2 + 2.5 > x3 - s3) {
          if (hit) break;
          continue;
        }
        const g: Rail = { p, camX: TRACKS[1] - a, s: [sL, s0, s2, s3] };
        const h = hang(railPoses(g, F, yh, eye), 1, 1, zz, env);
        if (h) hit = { g, x: [xL, x1, x2, x3], w: h.centerW };
        else if (hit) break;
      }
      if (hit) two.push(hit);
    }
  if (!two.length) return null;
  // 中央が1本目: 4本目は右の端。できるだけ右に止める（右に止めるほど、次に払った時に大きく動く）
  const one: { g: Rail; x: number[]; w: number; side: number }[] = [];
  const pLo = Math.min(...two.map((q) => q.g.p)) - FAR_BACK;
  for (let p = pLo; p <= W * 0.6; p += step) {
    yield;
    const from = Math.min(xR, R - L[1] - L[2] - L[3] - 3 * G - s0);
    let near = false;
    // 置ける所が見つかるまでは細かく、見つかった後は粗く
    for (let x0 = from; x0 >= M + s0; x0 -= Math.max(near ? step * 2 : step / 2, (from - M - s0) / 24)) {
      const a = (x0 - p) / s0;
      const s3 = Math.min(hi, (R - p) / (3 * gap + a + 1));
      if (s3 < lo) continue;
      const x3 = p + (3 * gap + a) * s3;
      let top: (typeof one)[number] | null = null;
      for (const k1 of [1, 0.75, 0.5, 0.25, 0])
        for (const k2 of [1, 0.75, 0.5, 0.25, 0]) {
          const s1 = lerp(lo, hi, k1);
          const s2 = lerp(lo, hi, k2);
          const side = Math.min(s1, s2, s3) * 2 + s1 + s2 + s3;
          if (top && side <= top.side) continue;
          const x1 = p + (gap + a) * s1;
          const x2 = p + (2 * gap + a) * s2;
          if (x1 - s1 < x0 + s0 + 2.5 || x2 - s2 < x1 + s1 + 2.5 || x3 - s3 < x2 + s2 + 2.5) continue;
          const g: Rail = { p, camX: TRACKS[0] - a, s: [s0, s1, s2, s3] };
          const h = hang(railPoses(g, F, yh, eye), 0, 1, zz, env);
          if (h) top = { g, x: [x0, x1, x2, x3], w: h.centerW, side };
        }
      if (top) one.push(top);
      near ||= !!top;
    }
  }
  const all: { v: number; a: (typeof one)[number]; b: (typeof two)[number] }[] = [];
  for (const b of two) {
    yield;
    for (const a of one) {
      if (b.g.p - a.g.p > FAR_BACK + 0.5) continue;
      const mv = [a.x[0] - b.x[0], a.x[1] - b.x[1], b.x[1] + b.x[2] - W];
      const low = Math.min(...mv);
      if (low <= 0) continue;
      // 一番動かない替わり目を大きくする。画面の幅の 12% も動けば足りるので、その先は案内の幅と脇の電車の大きさを取る。
      // 端の電車の外側（電車のいない線路）は、広く空けない
      const at = roomy && W >= 900 ? seat(a.x[0], b.x[1]) : 2;
      if (!at) continue;
      const size = ((a.side + 2 * Math.min(...b.g.s) + b.g.s[0] + b.g.s[2] + b.g.s[3]) / s0) * 7;
      // 広い画面は、動く量より、左右に何も無い所を作らない事を先にする
      const v = roomy
        ? (Math.min(low, W * 0.05) / W) * 3500 + (Math.min(low, W * 0.1) / W) * 300 + size - (at === 1 ? 20 : 0) - ([a, b].reduce((q, o) => q + Math.max(0, o.x[0] - o.g.s[0] - W * 0.03) + Math.max(0, R - o.x[3] - o.g.s[3] - W * 0.03), 0) / W) * 900
        : Math.min(low, W * 0.12) + Math.min(low, W * 0.3) * 0.12 + (mv[0] + mv[1] + mv[2]) * 0.02 + Math.min(a.w, b.w) * 0.25 + size - (Math.max(0, a.x[0] - s0 - W * 0.12) / W) * 80;
      all.push({ v, a, b });
    }
  }
  all.sort((q, r) => r.v - q.v);
  // 4つの形の案内を同じ幅にそろえ、左右を裏返しても全部吊れる組を、点の高い順に探す
  const ng = new Map<object, number>();
  let left = 60;
  for (const { v, a, b } of all) {
    const cw = Math.min(a.w, b.w);
    // その幅で吊れないと分かった形は、もう試さない
    if (ng.get(a) === cw || ng.get(b) === cw) continue;
    if (left-- <= 0) break;
    yield;
    const rail = [a.g, b.g, mirror(b.g, W), mirror(a.g, W)];
    const rest: Rect[][] = [];
    for (let c = 0; c < N; c++) {
      const h = hang(railPoses(rail[c], F, yh, eye), c, c < 2 ? 1 : -1, { ...z, centerW: cw, centerMinW: Math.min(cw, z.centerMinW) }, env);
      if (!h) {
        ng.set(c === 0 || c === 3 ? a : b, cw);
        break;
      }
      rest.push(h.rects);
    }
    if (rest.length === N) return { rail, slots: [], p: 0, rest, centerW: cw, c: -v };
  }
  return null;
}
/** flowGeo の、高さの無い画面の形。脇の案内を先頭の横に吊るので、奥の3本は大きさも変えて探し、左右の空きが小さい物を取る */
function* flowBeside(inp: PlanInput, s0: number, yh: number, eye: number, z: Sizes): Generator<void, Geo | null> {
  const { W } = inp;
  const F = D0 * s0;
  const env: Env = { W, top: inp.top, narabe: 1, beside: true, up: G, own: false };
  const zz: Sizes = { ...z, labelW: z.labelW.map((w, i) => Math.max(w, z.labelW[3 - i])) };
  const lo = flowSide(W, s0) * 1.4;
  const hi = s0 / RATIO;
  const R = W - M;
  const xR = R - z.centerMinW - G - s0;
  // 3行の箱を先頭の横の高さへ吊れない大きさは、並べるまでもない
  if (yh - (BODY.TOP - eye) * s0 - z.centerH * 0.5 < inp.top + 5) return null;
  const grid = [1, 0.75, 0.5, 0.25, 0].map((k) => lerp(lo, hi, k));
  // 奥の3本の大きさの組。点の高い（大きい）順
  const sizes = grid.flatMap((a) => grid.flatMap((b) => grid.map((c) => ({ q: [a, b, c], v: (Math.min(a, b, c) * 2 + a + b + c) * (7 / s0) })))).sort((a, b) => b.v - a.v);
  type Form = { g: Rail; x: number[]; w: number; v: number };
  /** 中央 c を x、線路の集まる所を p に置いた時の、一番良い形。over は、中央の1本と次の1本の和が超える幅 */
  const form = (c: number, x: number, p: number, over: number): Form | null => {
    const a = (x - p) / s0;
    const camX = TRACKS[c] - a;
    const boxR = x + s0 + G + z.centerMinW;
    let best: Form | null = null;
    const ids = [0, 1, 2, 3].filter((i) => i !== c);
    for (const o of sizes) {
      if (best && o.v <= best.v) break;
      const s = [0, 0, 0, 0];
      s[c] = s0;
      o.q.forEach((q, k) => (s[ids[k]] = q));
      const X = s.map((q, i) => (i === c ? x : p + (TRACKS[i] - camX) * q));
      if (X[0] - s[0] < M || X[3] + s[3] > R || X[c] + X[c + 1] < over) continue;
      if (X.some((q, i) => i > 0 && q - s[i] - X[i - 1] - s[i - 1] < 3)) continue;
      // 次に手前へ来る1本の案内は、その電車の外側に吊る（内側だと、払う途中で2枚が互いに相手の電車の上へ来る）
      if (X[c + 2] - s[c + 2] - X[c + 1] - s[c + 1] < zz.labelW[c + 1] + 5) continue;
      // その1本の上に3行の箱が来る高さが無ければ、案内を置いてみない
      const n = noseOf(X[c + 1], s[c + 1], yh, eye);
      const lt = Math.min(n.b, n.t + Math.max(z.labelH, (n.b - n.t + z.labelH) / 2)) - z.labelH;
      if (Math.min(n.l < boxR ? n.t : Infinity, n.r + 3 < boxR ? lt : Infinity) - G - z.centerH < inp.top + 5) continue;
      const v = o.v - ((Math.max(0, X[0] - s[0] - W * 0.12) + Math.max(0, R - X[3] - s[3] - W * 0.12)) / W) * 300;
      if (best && v <= best.v) continue;
      const g: Rail = { p, camX, s };
      const T = railPoses(g, F, yh, eye);
      const h = hang(T, c, 1, zz, env);
      if (h && (h.rects[c + 1].l + h.rects[c + 1].r) / 2 > X[c + 1]) best = { g, x: X, w: h.centerW, v: v + ownScore(h.rects, T, c) * 0.05 };
    }
    return best;
  };
  const step = W / 45;
  const two: Form[] = [];
  const one: Form[] = [];
  for (let p = W / 2 - FAR_BACK / 2; p <= W * 0.62; p += step)
    for (let x = xR; x > W * 0.3; x -= step) {
      yield;
      const q = form(1, x, p, W + 1);
      if (q) two.push(q);
    }
  if (!two.length) return null;
  const pLo = Math.min(...two.map((q) => q.g.p)) - FAR_BACK;
  const xLo = Math.min(...two.map((q) => q.x[0]));
  for (let p = pLo; p <= W * 0.62; p += step)
    for (let x = xR; x > xLo; x -= step) {
      yield;
      const q = form(0, x, p, 0);
      if (q) one.push(q);
    }
  const all: { v: number; a: Form; b: Form }[] = [];
  for (const b of two)
    for (const a of one) {
      if (b.g.p - a.g.p > FAR_BACK + 0.5) continue;
      const mv = [a.x[0] - b.x[0], a.x[1] - b.x[1], b.x[1] + b.x[2] - W];
      const low = Math.min(...mv);
      if (low <= 0) continue;
      all.push({ v: Math.min(low, W * 0.07) + Math.min(low, W * 0.3) * 0.12 + a.v + b.v + Math.min(a.w, b.w) * 0.25, a, b });
    }
  all.sort((q, r) => r.v - q.v);
  for (const { v, a, b } of all.slice(0, 60)) {
    yield;
    const cw = Math.min(a.w, b.w);
    const rail = [a.g, b.g, mirror(b.g, W), mirror(a.g, W)];
    const rest: Rect[][] = [];
    for (let c = 0; c < N; c++) {
      const h = hang(railPoses(rail[c], F, yh, eye), c, c < 2 ? 1 : -1, { ...z, centerW: cw, centerMinW: Math.min(cw, z.centerMinW) }, env);
      if (!h) break;
      rest.push(h.rects);
    }
    if (rest.length === N) return { rail, slots: [], p: 0, rest, centerW: cw, c: -v };
  }
  return null;
}
/** narabe=2・3 の置き場所（どの先頭も、手前の電車の車体の陰に入らない物だけ） */
function ringGeo(inp: PlanInput, s0: number, yh: number, eye: number, z: Sizes, min: number, beside: boolean, up: number, own: boolean): Geo | null {
  const { W, narabe } = inp;
  const F = D0 * s0;
  const env: Env = { W, top: inp.top, narabe, beside, up, own };
  const len = BODY_LEN[narabe];
  const hiS = s0 / RATIO;
  const wide = W > 600;
  let best: Geo | null = null;
  const wMax = Math.max(...z.labelW);
  for (const sL of [min, lerp(min, hiS, 0.35), lerp(min, hiS, 0.7), hiS])
    for (const sR of [hiS, lerp(min, hiS, 0.6)])
      for (const sB of [lerp(min, hiS, 0.45), lerp(min, hiS, 0.15)]) {
        const xs: [number, number, number, number][] = [];
        if (narabe === 2) {
          const pad = wide ? W * 0.03 : 0;
          const xL = M + sL + pad;
          const x0 = own ? M + Math.max(2 * sL, wMax) + G + s0 : xL + sL + G + s0 + pad;
          if (x0 + s0 + G + z.centerMinW > W - M + 0.01) continue;
          const lo = x0 + s0;
          for (const e of [0.42, 0.5, 0.58]) {
            const xB = W - M - Math.max(sB, wMax * 0.5) - pad;
            xs.push([own ? M + Math.max(sL, wMax * 0.4) : xL, x0, lerp(lo, xB, e), xB]);
          }
        } else {
          const pad = wide ? W * 0.1 : 0;
          const xL = M + sL + pad;
          const xR = W - M - Math.max(sR, wMax * 0.4) - pad;
          // 狭い画面では、右の案内2枚が1段に並ぶ所まで中央を少し左へ寄せてもよい
          // 高さの無い狭い画面は、3行の箱を先頭の右に吊るので、その幅が空く所まで中央を左へ寄せる
          const left = beside && W < 600 ? [Math.min(W / 2, W - M - z.centerMinW - G - s0)] : W < 360 || own ? [W / 2, W / 2 - 9, W / 2 - 18] : [W / 2];
          for (const x0 of left) for (const e of [0.35, 0.5, 0.65]) xs.push([xL, x0, xR, lerp(x0 + s0 + sB, xR - sR - sB, e)]);
        }
        for (const q of xs) {
          // 発車案内は消失点によらないので、先に見る
          const S = [sL, s0, sR, sB];
          const T0 = q.map((x, i) => pose(x, S[i], 0, F, yh, eye));
          if (T0.some((t) => t.nose.l < M - 0.6 || t.nose.r > W - M + 0.6)) continue;
          if (T0.some((t, i) => T0.some((o, j) => j > i && Math.min(t.nose.r, o.nose.r) - Math.max(t.nose.l, o.nose.l) > -2))) continue;
          const rest: Rect[][] = [];
          let v = -((sL + sR + sB) / s0) * 40 + (narabe === 3 ? (W / 2 - q[1]) * 0.6 : 0);
          let cw = z.centerW;
          for (let c = 0; c < N; c++) {
            const T: TrainPose[] = new Array(N);
            T0.forEach((t, r) => (T[mod(c - 1 + r, N)] = t));
            const h = hang(T, c, 1, z, env);
            if (!h) break;
            rest.push(h.rects);
            cw = Math.min(cw, h.centerW);
            v -= ownScore(h.rects, T, c) * 0.4;
          }
          if (rest.length < N) continue;
          for (let pf = 0.25; pf <= 0.86; pf += 0.04) {
            const p = W * pf;
            const T = q.map((x, i) => pose(x, S[i], (x - p) / S[i], F, yh, eye));
            const w = v + Math.abs(T[1].X) * 14;
            if (best && w >= best.c) continue;
            if (T.some((t, i) => T.some((o, j) => i !== j && (hiddenBy(t, o, p, F, len) > 0.5 || (i < j && Math.abs(t.X - o.X) < 2.6 && Math.abs(t.d - o.d) < len))))) continue;
            best = { rail: [], slots: T.map((t) => ({ x: t.x, s: t.s })), p, rest, centerW: cw, c: w };
          }
        }
      }
  return best;
}

/** 払う指の向きへ動く並びで、中央の発車案内を狭めてよい所まで */
const flowMinW = (W: number, own: number) => (W < 360 ? own : W < 900 ? Math.max(190, Math.min(W * 0.47, 236)) : own);
/** 段ごとの発車案内の大きさ */
function sizesOf(inp: PlanInput, level: Level): Sizes {
  const row = inp.W >= 900 ? 30 : ROW_H;
  // 1行の形は「名前 印」。2段の時の幅に、印（36px まで）と間を足した幅
  const labelW = level === 1 ? inp.labelW.map((w) => w + 40) : inp.labelW;
  const labelH = level === 0 ? inp.labelH : row;
  const centerH = level >= 3 ? row : inp.centerH;
  const centerMinW = level >= 3 ? Math.min(inp.centerMinW, 124) : inp.centerMinW;
  return { labelW, labelH, centerH, centerW: level >= 3 ? centerMinW : inp.centerW, centerMinW };
}

export function makePlan(inp: PlanInput): Plan {
  const run = findPlan(inp);
  for (;;) {
    const r = run.next();
    if (r.done) return r.value;
  }
}
/** makePlan を少しずつ進める形（画面の大きさが変わった時に、画面を止めずに探すため） */
export function* findPlan(inp: PlanInput): Generator<void, Plan> {
  // 並べ方1は、探さずに式で決める（高さや札の折れで別の並びに切り替わらない）。式で入らない低い画面だけ、下の探し方を使う
  if (isTate(inp)) {
    const T = tatePlan(inp);
    if (T) return T;
  }
  const { W, narabe } = inp;
  const V = Math.max(1, inp.bottom - inp.top);
  const btn = btnSize(W, V);
  const flatScreen = W / V > 1.9;
  // 1 は、入れ替わる瞬間に2本とも止まった時の約6割で並ぶ幅（W の 0.1255 倍）まで
  // 1・2 は、左の脇の1本・中央の先頭・3行の箱を横に並べて入る大きさまで
  const wide0 = (W - 2 * M - 2 * G - inp.centerMinW - 2 * SIDE_MIN) / 2 - 0.6;
  const sT = Math.max(12, Math.min(narabe === 2 && W < 360 ? 33.5 : narabe === 1 ? W * 0.1255 : W, narabe === 3 ? W * 0.155 : Math.max(wide0, W * 0.09), W * 0.155, V * (flatScreen ? 0.27 : 0.2)));
  let best: { P: Plan; v: number } | null = null;
  const pen = [0, 0.06, 0.12, 0.62];
  // 「‹ ›」は電車の足もとの下に帯を空けて置く（払う途中も電車がかからない）。広い画面と低い画面は、帯の分だけ電車が小さくなるので空けない
  // まず、脇の案内が全部自分の電車に一番近い並びを探す（中央の案内は ownMinW まで狭めてよい）。無ければ前からの並び
  const near = [0, 1, 2, 3].flatMap((l) => (l < 2 && inp.ownMinW > 0 && !flatScreen ? [[l, true], [l, false]] : [[l, false]]) as [Level, boolean][]);
  /** 大きい方（hi）から floor まで中央の電車を小さくしながら、一番良い並びを探す */
  const scan = function* (tries: [Level, boolean][], flow: boolean, hi: number, floor: number, flat = false): Generator<void, void> {
    for (const [level, own] of tries) {
      const cost = pen[level] + (own || inp.ownMinW <= 0 || flatScreen ? 0 : 0.3);
      if (best && best.v >= 1 - cost) continue;
      // 脇の案内を近づける並びは電車どうしの間が詰まるので、少し低い画面でも帯を空ける
      const lift = W < (flow && !flat ? 900 : 600) && V >= (own ? 200 : 240) ? btn - 3 : 0;
      const z = own ? { ...sizesOf(inp, level), centerMinW: flow ? flowMinW(W, inp.ownMinW) : inp.ownMinW } : sizesOf(inp, level);
      for (let sh = hi; sh >= 0.4; sh -= 0.05) {
        const s0 = sT * sh;
        if (s0 < Math.max(13, floor) || (best && sh - cost <= best.v)) break;
        const min = Math.min(SIDE_MIN, s0 * 0.36);
        let got: { g: Geo; eye: number; yh: number } | null = null;
        for (const beside of flat ? [true] : flatScreen && V < 240 ? [false, true] : [false])
          for (const eye of [2.1, 1.8, 1.5]) {
            if (got) break;
            const yh = inp.bottom - 6 - lift - (eye - BODY.BOTTOM) * s0;
            // 3行の箱・脇の箱・脇の先頭を上に積む高さが無い大きさは、並べるまでもない
            if (yh - (BODY.TOP - eye) * min - G - (beside ? 0 : z.labelH) - z.centerH * (narabe === 3 && !beside ? 0.5 : 0.2) < inp.top) continue;
            for (const up of narabe === 3 ? (W < 360 ? [30, 14, G] : [30]) : [G]) {
              // 並べ方3は、中央の先頭の真上に3行の箱が入らない高さなら並べるまでもない
              if (narabe === 3 && !beside && yh - (BODY.TOP - eye) * s0 - up - z.centerH < inp.top + 5) continue;
              yield;
              const g = flat ? yield* flowBeside(inp, s0, yh, eye, z) : flow ? yield* flowGeo(inp, s0, yh, eye, z, own) : narabe === 1 ? yield* railGeo(inp, s0, yh, eye, z, min, beside, up, own) : ringGeo(inp, s0, yh, eye, z, min, beside, up, own);
              if (!g) continue;
              got = { g, eye, yh };
              break;
            }
          }
        if (!got) continue;
        const { g, eye, yh } = got;
        const P: Plan = { in: inp, level, mark: level === 0 ? "under" : level === 1 ? "right" : "none", eye, yh, F: D0 * s0, s0, centerW: g.centerW, labelW: z.labelW, labelH: z.labelH, centerH: z.centerH, prev: { l: 0, t: 0, r: 0, b: 0 }, next: { l: 0, t: 0, r: 0, b: 0 }, dots: { l: 0, t: 0, r: 0, b: 0 }, rail: g.rail, flow, beside: flat, slots: g.slots, p: g.p, rest: g.rest, bad: 0, moves: [], tries: [], glide: [], orbit: null };
        // 札と点が案内や先頭に重なる大きさは選ばない
        if (placePager(P, btn) > 2) continue;
        best = { P, v: sh - cost };
        break;
      }
    }
  };
  // narabe=1 は、先に、払う指の向きへ電車が動く並びを探す（狭い画面でいっぱいまで大きくすると、低い時に2本がほとんど動かなくなる）。
  // 大きいままで無ければ、前からの並びより2割までは小さくなってよい。それでも無い画面は、前からの並び
  const flows: [Level, boolean][] = [[0, true], [1, true]];
  const hi = W < 360 ? 0.95 : 1;
  const canFlow = narabe === 1 && inp.ownMinW > 0 && !(flatScreen && V < 240);
  /** 脇の案内を先頭の横に吊って、指の向きへ動く並びを探す（高さの無い画面）。中身の多い段で見つかったら、下の段は探さない */
  const lay = function* (floor: number): Generator<void, void> {
    for (const l of [0, 1, 2, 3] as Level[]) if (!best) yield* scan([[l, false]], true, 1, floor, true);
  };
  if (canFlow) yield* scan(flows, true, hi, sT * (hi - 0.06));
  if (narabe === 1 && flatScreen && V < 240) yield* lay(sT * 0.62);
  if (!best) {
    yield* scan(near, false, 1, 0);
    const old = best as { P: Plan; v: number } | null;
    if (canFlow) {
      best = null;
      yield* scan(flows, true, hi - 0.1, old ? old.P.s0 * 0.8 : 0);
      best ??= old;
    }
    // 見つからなければ、脇の案内を横に吊る並びも探す
    const now = best as { P: Plan; v: number } | null;
    if (narabe === 1 && now && !now.P.flow) {
      best = null;
      yield* lay(now.P.s0 * 0.7);
      best ??= now;
    }
  }
  const P = best ? best.P : stripPlan(inp);
  if (!best) placePager(P, btn);
  if (narabe !== 1) P.orbit = orbitOf(P);
  let bad = 0;
  for (let c = 0; c < N; c++) bad += badOf(layoutAt(P, c));
  P.bad = bad;
  return P;
}

/** 一番下の段。探さずに必ず返る: 発車案内4枚を1列に並べ、電車はその下（入らない分は下の札の後ろ）に置く */
export function stripPlan(inp: PlanInput): Plan {
  const { W, narabe } = inp;
  const V = Math.max(1, inp.bottom - inp.top);
  const h = clamp(V - 6, 20, ROW_H);
  const free = W - 2 * M - 3 * G;
  const marked = inp.labelW.map((w) => w + 40);
  const right = marked.reduce((a, b) => a + b, 0) <= free;
  const base0 = right ? marked : inp.labelW;
  const sum = base0.reduce((a, b) => a + b, 0);
  const k = Math.min(1, free / sum);
  const labelW = base0.map((w) => w * k);
  const s0 = Math.max(10, Math.min(W * 0.09, Math.max(0, V - h - 8) / 3.4));
  const eye = 2.1;
  const t = inp.top + 3;
  const yh = Math.max(t + h + 2 + (BODY.TOP - eye) * s0, inp.bottom - 6 - (eye - BODY.BOTTOM) * s0);
  const gap = (free + 3 * G - sum * k) / 3;
  let l = M;
  const row = labelW.map((w) => {
    const r = { l, t, r: l + w, b: t + h };
    l += w + gap;
    return r;
  });
  const cx = row.map((r) => (r.l + r.r) / 2);
  const rest = Array.from({ length: N }, () => row.map((r) => ({ ...r })));
  const base = { in: inp, level: 4 as Level, mark: right ? ("right" as const) : ("none" as const), eye, yh, F: D0 * s0, s0, centerW: Math.min(...labelW), labelW, labelH: h, centerH: h, prev: row[0], next: row[0], dots: row[0], bad: 0, moves: [], tries: [], glide: [], orbit: null, flow: false, rest };
  if (narabe !== 1) {
    // 置き場所は4つとも固定し、輪は使わない（案内の下に電車が並ぶ）
    const s = [s0 / 2, s0, s0 / 2, s0 / 2.4];
    const x = [cx[0], cx[1], cx[2], cx[3]];
    return { ...base, rail: [], slots: s.map((v, i) => ({ x: x[i], s: v })), p: W / 2 };
  }
  // 線路のままで画面に入る形: 端の電車が画面の端に当たらない大きさにする。線路の集まる所は、払う指の向きへ流れる側へずらす（電車も指の向きへ動く）
  const rail = [0, 1, 2, 3].map((c): Rail => {
    const camX = TRACKS[c] * 0.55;
    const p = W / 2 - camX * s0 * 0.4;
    return { p, camX, s: TRACKS.map((X, i) => Math.max(2, Math.min(i === c ? s0 : s0 / 2, X - camX > 0 ? (W - M - p) / (X - camX + 1) : (p - M) / (camX - X + 1)))) };
  });
  return { ...base, flow: true, rail, slots: [], p: 0 };
}

/** 奥を回る電車の道と、その案内を消す所 */
function orbitOf(P: Plan): NonNullable<Plan["orbit"]> {
  const [L, C, R, B] = P.slots;
  const fr = (a: { x: number; s: number }, b: { x: number; s: number }, k: number) => {
    const s = lerp(a.s, b.s, k);
    const x = lerp(a.x, b.x, k);
    return pose(x, s, (x - P.p) / s, P.F, P.yh, P.eye);
  };
  const main = (k: number) => [fr(C, L, k), fr(R, C, k)];
  const br = orbitPath(P, main, B.x, R.x, (k) => lerp(B.s, R.s, k), P.in.W < 600 ? 14 : 3);
  const brAt = (k: number) => {
    const q = Math.round(k * FO);
    const s = lerp(B.s, R.s, k);
    return pose(br[q], s, (br[q] - P.p) / s, P.F, P.yh, P.eye);
  };
  const lb = orbitPath(P, (k) => [...main(k), brAt(k)], L.x, B.x, (k) => orbitS(L.s, B.s, P.s0, k), 14);
  // 先頭が半分より陰に入る所と、指の4倍より速く移る所。近い物どうしは1つにまとめる
  const spans: [number, number][] = [];
  const dash = ((P.in.W * SWIPE) / FO) * 4;
  for (let q = 1; q <= FO; q++) {
    const k = q / FO;
    const s = orbitS(L.s, B.s, P.s0, k);
    const me = pose(lb[q], s, (lb[q] - P.p) / s, P.F, P.yh, P.eye);
    const dark = [...main(k), brAt(k)].reduce((v, o) => v + hiddenBy(o, me, P.p, P.F, BODY_LEN[P.in.narabe]), 0) > s;
    const fast = Math.abs(lb[q] - lb[q - 1]) > dash;
    if (!dark && !fast) continue;
    const a = fast ? (q - 1) / FO : k;
    const b = Math.min(1, k);
    const last = spans[spans.length - 1];
    if (last && a - last[1] < 0.09) last[1] = Math.max(last[1], b);
    else spans.push([a, b]);
  }
  return { lb, br, gone: spans.map(([a, b]) => ({ at: clamp((a + b) / 2, 0.04, 0.96), half: (b - a) / 2 })) };
}

/** 「‹ 点4つ ›」をひとかたまりで置く所: どの止まった形でも先頭と案内にかからない所（真ん中 → 右 → 左）。無ければ重なりが一番少ない所 */
function placePager(P: Plan, btn: number): number {
  const { W, bottom } = P.in;
  const gap = btn > 40 ? 10 : 5;
  const w = btn * 2 + DOTS_W + gap * 2;
  const Ls = Array.from({ length: N }, (_, c) => ({ T: trainsAt(P, c).trains, B: P.rest[c] }));
  const mid = (W - w) / 2;
  const xs = [mid];
  for (let d = 6; d <= mid - M; d += 6) xs.push(mid + d, mid - d);
  xs.push(W - M - w, M);
  let best = { l: mid, t: 0, v: Infinity, over: 0 };
  for (const t of [bottom - 5 - btn, bottom - 2 - btn, bottom - 14 - btn])
    for (const l of xs) {
      const r = { l, t, r: l + w, b: t + btn };
      let over = 0;
      let near = 0;
      for (const q of Ls) {
        for (const x of q.T) {
          over += overlap(r, x.nose);
          near += hit(r, x.nose, 2);
        }
        for (const b of q.B) {
          over += overlap(r, b);
          near += hit(r, b, 3) * 2;
        }
      }
      const v = over * 3 + near + Math.abs(l - mid) * 0.01 + Math.abs(bottom - 5 - btn - t) * 0.1;
      if (v < best.v) best = { l, t, v, over };
    }
  P.prev = { l: best.l, t: best.t, r: best.l + btn, b: best.t + btn };
  P.next = { l: best.l + w - btn, t: best.t, r: best.l + w, b: best.t + btn };
  P.dots = { l: P.prev.r + gap, t: best.t + btn / 2 - 4, r: P.prev.r + gap + DOTS_W, b: best.t + btn / 2 + 4 };
  return best.over;
}

/** 重なりの合計（px²）: 板どうし・板と先頭・先頭どうし */
export function badOf(L: Layout): number {
  let o = 0;
  const bs = L.boards.filter((b) => b.a > 0.02);
  bs.forEach((b, i) => {
    for (let j = i + 1; j < bs.length; j++) o += overlap(b, bs[j]);
    for (const t of L.trains) o += overlap(b, t.nose);
  });
  L.trains.forEach((t, i) => {
    for (let j = i + 1; j < N; j++) o += overlap(t.nose, L.trains[j].nose);
  });
  return o;
}

/** 中央の発車案内から自分の電車を指す三角の3点（付け根の2点と先）。電車が下にあれば下の縁、横にあれば横の縁から出す */
export function tailOf(b: Rect, n: Rect): [number, number][] {
  const cx = (n.l + n.r) / 2;
  const half = 7;
  const inset = 4 + half;
  if (n.t >= b.b - 2 || (cx > b.l && cx < b.r)) {
    const x = clamp(cx, b.l + inset, b.r - inset);
    const tx = clamp(x, n.l + 8, n.r - 8);
    const d = Math.max(1, Math.hypot(tx - x, n.t + 3 - b.b));
    const k = Math.min(1, 16 / d);
    return [[x - half, b.b - 2], [x + half, b.b - 2], [x + (tx - x) * k, b.b + Math.max(7, (n.t + 3 - b.b) * k)]];
  }
  const left = cx < b.l;
  const x = left ? b.l : b.r;
  const y = clamp(n.t + 14, b.t + inset, b.b - inset);
  return [[x + (left ? 2 : -2), y - half], [x + (left ? 2 : -2), y + half], [x + (left ? -11 : 11), y + 3]];
}

/** 三角の濃さ。ほかの案内に近づく途中は、かかる前に消す */
export function tailA(tail: [number, number][], b: Rect, others: Rect[]): number {
  const xs = tail.map((q) => q[0]);
  const ys = tail.map((q) => q[1]);
  const r = { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
  if (r.b > b.b) r.t = b.b;
  else if (r.l < b.l) r.r = b.l;
  else r.l = b.r;
  return clamp(Math.min(...others.map((o) => rectGap(r, o))) / 2, 0, 1);
}

/** narabe=1 のホームの灯柱（世界の横 x・視点からの奥行き d）の太さ。後ろの電車の先頭にかかる物は、近づくほど細くして消す（0 = 消す 〜 1）。
 *  先頭を縦に割らず、払う途中も急に点滅しない */
export function postThin(L: Layout, x: number, d: number): number {
  const sx = L.p + ((x - L.cam.x) * L.F) / d;
  return L.trains.reduce((q, t) => (t.d > d ? Math.min(q, Math.max(0, (Math.abs(sx - t.x) / t.s - 1.1) / 0.5)) : q), 1);
}
/** 1本ぶん替わるまでに指を動かす量（画面の幅に対して）と、端の先へ引っ張れる量（1本ぶんに対して。narabe=1） */
export const SWIPE = 0.45;
export const PULL = 0.16;

/** 主役の板の高さを、中身の分だけに縮める（tall = 1枚ごとの中身の高さ px）。下の端はそのままで、上の端だけ下げる。
 *  電車の並びと途中の道筋は一番高い板（centerH）で決めたまま動かさないので、中身が替わっても電車は動かない */
export function fitBoards(L: Layout, P: Plan, tall: number[]): Layout {
  if (P.centerH <= P.labelH) return L;
  const cut = (b: BoardPose, i: number) => Math.max(0, P.centerH - (tall[i] ?? P.centerH)) * clamp((b.b - b.t - P.labelH) / (P.centerH - P.labelH), 0, 1);
  return { ...L, boards: L.boards.map((b, i) => ({ ...b, t: b.t + cut(b, i) })) };
}
/** 中央の値 f の時の、全部の位置と大きさ */
export function layoutAt(P: Plan, f: number): Layout {
  const ring = P.in.narabe !== 1;
  const g = ring ? f : clamp(f, 0, N - 1);
  const { trains, camX, p } = trainsAt(P, g);
  const base = ring ? Math.floor(g) : Math.min(N - 2, Math.floor(g));
  const u = g - base;
  const c = mod(base, N);
  const orb = ring ? mod(base + 3, N) : -1;
  let rects: Rect[];
  if (u < 1e-6) rects = P.rest[c];
  else if (u > 1 - 1e-6) rects = P.rest[mod(c + 1, N)];
  else {
    const mv = (P.moves[c] ??= planMove(P, c));
    const q = u * FB;
    const n = Math.min(FB - 1, Math.floor(q));
    const h = q - n;
    rects = mv[n].map((a, i) => {
      const b = mv[n + 1][i];
      return { l: lerp(a.l, b.l, h), t: lerp(a.t, b.t, h), r: lerp(a.r, b.r, h), b: lerp(a.b, b.b, h) };
    });
    const hop = ring ? hopIn(P, n + 1) : undefined;
    if (hop !== undefined) rects[orb] = u < hop ? mv[n][orb] : mv[n + 1][orb];
  }
  // 端の先へ引っ張った分は、見る人が横へ少しずれる動きにする。手前の電車は指につき、奥ほど動きが小さいので、反対の端の電車も画面から出ない
  const dx = ring ? 0 : (g - f) * P.in.W * SWIPE;
  const near = Math.max(...trains.map((t) => t.s));
  if (dx) {
    const out = [...rects];
    // 引いた向きの端の案内から順に、画面の端と、隣の案内との間（4px）を保てる所まで
    let lim = dx > 0 ? P.in.W - M : M;
    for (const i of dx > 0 ? [3, 2, 1, 0] : [0, 1, 2, 3]) {
      const r = rects[i];
      const w = r.r - r.l;
      const to = r.l + (dx * trains[i].s) / near;
      // 主役の案内が隣と上下に分かれている並びでは、隣との間は要らない
      const o = rects[dx > 0 ? i + 1 : i - 1];
      const own = o && trains[i].s === near && (o.t >= r.b || o.b <= r.t) ? (dx > 0 ? P.in.W - M : M) : lim;
      const l = dx > 0 ? Math.max(r.l, Math.min(to, own - w)) : Math.min(r.l, Math.max(to, own));
      out[i] = { ...r, l, r: l + w };
      lim = dx > 0 ? l - 4 : l + w + 4;
    }
    rects = out;
    for (const t of trains) {
      const d = (dx * t.s) / near;
      t.x += d;
      t.nose = { ...t.nose, l: t.nose.l + d, r: t.nose.r + d };
    }
  }
  const boards = rects.map((r, i) => ({ ...r, k: boardK(P, g, i), show: clamp((0.5 - distOf(P, g, i)) / 0.012, 0, 1), a: i === orb && u > 1e-6 && u < 1 - 1e-6 ? orbitA(P, u) : 1 }));
  return { f, cam: { x: camX - dx / near, y: P.eye }, p, yh: P.yh, F: P.F, W: P.in.W, H: P.in.H, trains, boards, gap: P.gap ?? GAP };
}
/** 途中の道筋を先に作っておく（手の空いた時に少しずつ）。全部できていたら false */
export function warmPlan(P: Plan): boolean {
  const max = P.in.narabe === 1 ? N - 1 : N;
  for (let c = 0; c < max; c++)
    if (!P.moves[c]) {
      if (P.in.narabe === 1 && !P.glide[c]) {
        if (P.flow && c < 2) {
          // 端末を長く止めないように、少しずつ探す
          const t0 = performance.now();
          while (performance.now() - t0 < 8) {
            const r = flowRun(P, c).next();
            if (!r.done) continue;
            P.glide[c] = r.value ?? glideOf(P, c);
            break;
          }
        } else P.glide[c] = glideOf(P, c);
      }
      else stepMove(P, c);
      return true;
    }
  return false;
}
/** 途中の案内に1行目を入れ始める幅（脇の札の幅に足す分。名前と印が横に並び終わる所） */
export const ROW_FROM = (W: number) => (W >= 900 ? 70 : 52);
/** 札の見た目の寸法（脇の小さい板の幅 side と高さ label、主役の板。narabe.css と同じ値） */
export const boardDims = (W: number) => {
  if (W >= 900) return { side: 24, label: 42, center: 120, centerW: 340, minW: 320, ownMinW: 320 };
  if (W >= 360) return { side: 16, label: 28, center: 96, centerW: 244, minW: 236, ownMinW: 188 };
  const minW = W >= 310 ? 204 : Math.max(110, W - 112);
  return { side: 16, label: 28, center: 96, centerW: W >= 310 ? 220 : minW, minW, ownMinW: W >= 310 ? 172 : 0 };
};
