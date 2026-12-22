// ?an=5（1階のホームから見上げる形・ゆがめない版）の並べ方。景色を曲げず、電車が止まる奥行きの違いだけで大小を作る。
// 立体（three/hero.ts）・平面の絵（art/NarabeArt.tsx）・文字の層（narabeLayer.tsx）は、どれもこの1枚の値を使う。three.js も画面の部品も読まない。
//
// 写し方は素の遠近だけ: 画面x = p + (世界の横 − 視点の横) × s、s = 1m が何 px か = F ÷ 奥行き。目の高さは画面の yh。
// narabe=1 は電車が自分の線路に載ったまま止まる奥行きだけ替わる。2・3 は置き場所が4つ（左・中央・右・奥）あり、電車が輪のように場所を移る。
export type Narabe = 1 | 2 | 3;

/** 電車の寸法（m。模型の倍率 1.3 を掛けた値）。先頭の幅の半分・先頭の下と屋根の高さ・客車の幅の半分 */
export const BODY = { HALF: 1.0, BOTTOM: 0.15, TOP: 3.55, COACH_HALF: 1.24 };
/** 車体の長さ（m）。narabe=1 は客車3両、2・3 は横へ動く時にほかの電車へ刺さらないよう機関車と客車1両 */
export const BODY_LEN: Record<Narabe, number> = { 1: 31, 2: 15, 3: 15 };
export const TRACKS = [-10.2, -3.4, 3.4, 10.2];
export const N = 4;
/** 視点の奥行きの位置（世界の z）と、中央の電車の先頭までの奥行き（m） */
export const CAM_Z = -1;
export const D0 = 5.6;
/** 中央を替える札の見える大きさ（狭い画面は小さくし、押せる所は文字の層で 44px に広げる） */
export const btnSize = (W: number) => (W < 600 ? 30 : 44);
/** 画面の端・物どうしの隙間 */
const M = 5;
const G = 4;
/** 脇の電車の大きさの上限（中央に対する割合の逆数） */
const RATIO = 1.7;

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
  /** 脇の発車案内の幅（電車ごと）と高さ、中央の発車案内の幅（一番広い時）と高さ */
  labelW: number[];
  labelH: number;
  centerW: number;
  centerMinW: number;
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
  /** 濃さ（奥を回る1本だけ、回る間は薄くなる） */
  a: number;
}
export interface Layout {
  f: number;
  /** 視点: 世界の横・高さ、画面の消失点 p・目の高さ yh、焦点（px） */
  cam: { x: number; y: number };
  p: number;
  yh: number;
  F: number;
  trains: TrainPose[];
  boards: BoardPose[];
  prev: Rect | null;
  next: Rect | null;
  dots: Rect | null;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const mod = (v: number, n: number) => ((v % n) + n) % n;
export const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
/** a の周りに g だけ余白を足して b と重なる面積 */
const hit = (a: Rect, b: Rect, g: number) => Math.max(0, Math.min(a.r + g, b.r) - Math.max(a.l - g, b.l)) * Math.max(0, Math.min(a.b + g, b.b) - Math.max(a.t - g, b.t));

/** 電車の先頭の箱 */
const noseOf = (x: number, s: number, yh: number, eye: number): Rect => ({ l: x - s, r: x + s, t: yh - (BODY.TOP - eye) * s, b: yh + (eye - BODY.BOTTOM) * s });

/** 奥の電車 j の先頭のうち、手前の電車 i の車体（先頭から後ろの端まで）の陰に入る幅（px） */
export function hiddenBy(i: TrainPose, j: TrainPose, p: number, F: number, len: number): number {
  if (j.d <= i.d) return 0;
  const se = F / Math.min(j.d, i.d + len);
  const c = p + ((i.x - p) / i.s) * se;
  const l = Math.min(i.x - i.s, c - BODY.COACH_HALF * se);
  const r = Math.max(i.x + i.s, c + BODY.COACH_HALF * se);
  return Math.max(0, Math.min(r, j.x + j.s) - Math.max(l, j.x - j.s));
}

/** 画面の大きさごとに1回だけ作る決まり（電車の置き場所・消失点・発車案内の置き場所） */
export interface Plan {
  in: PlanInput;
  eye: number;
  yh: number;
  F: number;
  s0: number;
  /** 脇の電車の大きさの上限（中央 ÷ 脇） */
  ratio: number;
  centerW: number;
  prev: Rect;
  next: Rect;
  dots: Rect | null;
  /** narabe=1: 中央が c の時の消失点と視点の横。2・3: 置き場所 [左, 中央, 右, 奥] */
  rail: { p: number; camX: number }[];
  slots: { x: number; s: number }[];
  p: number;
  /** 止まった形の発車案内（中央 c ごと、電車 i ごと）。2・3 も c ごと（名前の長さで幅が違うため） */
  rest: Rect[][];
  /** 成り立たなかった重なりの面積（0 なら全部の止まった形で重なり0） */
  bad: number;
  /** 中央 c → c+1 の途中の発車案内（初めて要る時に作る） */
  moves: (Rect[][] | undefined)[];
  /** 2・3 の途中の、奥を回る電車の道筋（FR+1 点の x） */
  orbit: { lb: number[]; br: number[] } | null;
  /** 1 の途中の進み具合（FR+1 点。初めて要る時に作る） */
  warp?: (number[] | undefined)[];
}

/** 途中を割る数（この間は直線でつなぐ） */
const FR = 16;

// ---- 電車 ----
/** narabe=1: 消失点と視点の横から、4本の大きさを決める。端の電車から順に、画面の端と隣に当たらない一番大きい所まで（望む大きさを上限に） */
function railSizes(p: number, camX: number, want: number[], W: number): number[] {
  const k = TRACKS.map((x) => x - camX);
  const s = want.map((w, i) => {
    let v = w;
    if (k[i] + 1 > 0) v = Math.min(v, (W - M - p) / (k[i] + 1));
    if (k[i] - 1 < 0) v = Math.min(v, (p - M) / (1 - k[i]));
    return Math.max(1, v);
  });
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 2; i >= 0; i--) if (k[i] > 0 || (k[i] > -1 && want[i] <= want[i + 1])) s[i] = Math.min(s[i], Math.max(1, ((k[i + 1] - 1) * s[i + 1] - G) / (k[i] + 1)));
    for (let i = 1; i < N; i++) if (k[i] < 0 || (k[i] < 1 && want[i] < want[i - 1])) s[i] = Math.min(s[i], Math.max(1, ((-k[i - 1] - 1) * s[i - 1] - G) / (1 - k[i])));
  }
  return s;
}
const pose = (x: number, s: number, X: number, F: number, yh: number, eye: number): TrainPose => ({ x, s, X, d: F / s, nose: noseOf(x, s, yh, eye) });

const railWant = (f: number, s0: number, ratio: number) => TRACKS.map((_, i) => lerp(s0 / ratio, s0, Math.max(0, 1 - Math.abs(f - i))));

/** 奥を回る電車の大きさ: 出だしで奥へ下がり、終わりで置き場所の大きさに戻る */
const FAR = 0.16;
const orbitS = (a: number, b: number, s0: number, k: number) => {
  const far = Math.min(a, b, Math.max(5, s0 * FAR));
  const e = (t: number) => t * t * (3 - 2 * t);
  return k < 0.4 ? lerp(a, far, e(k / 0.4)) : k > 0.6 ? lerp(far, b, e((k - 0.6) / 0.4)) : far;
};

/** narabe=1 の途中 i + u（u は 0〜1）の消失点・視点・大きさ */
function railAt(P: Plan, i: number, u: number) {
  const p = lerp(P.rail[i].p, P.rail[i + 1].p, u);
  const camX = lerp(P.rail[i].camX, P.rail[i + 1].camX, u);
  return { p, camX, s: railSizes(p, camX, railWant(i + u, P.s0, P.ratio), P.in.W) };
}
/** 出ていく中央と入ってくる中央の大きさの比が、指の動きに合わせてまっすぐ変わるように進み具合を割り振る（真ん中で同じ大きさ） */
function railWarp(P: Plan, i: number): number[] {
  const n = 96;
  const g: number[] = [];
  for (let t = 0; t <= n; t++) {
    const { s } = railAt(P, i, t / n);
    const v = Math.log(s[i] / s[i + 1]);
    g.push(t === 0 ? v : Math.min(g[t - 1], v));
  }
  const out = [0];
  let t = 0;
  for (let q = 1; q < FR; q++) {
    const want = lerp(g[0], g[n], q / FR);
    while (t < n - 1 && g[t + 1] > want) t++;
    const d = g[t] - g[t + 1];
    out.push((t + (d > 1e-9 ? clamp((g[t] - want) / d, 0, 1) : 0)) / n);
  }
  out.push(1);
  return out;
}

/** 中央の値 f（narabe=1 は 0〜3、2・3 は輪なのでどんな値でも）での4本の電車 */
export function trainsAt(P: Plan, f: number): { trains: TrainPose[]; camX: number; p: number } {
  if (P.in.narabe === 1) {
    // 端の先は、少しだけ引っ張れる（指についてきて戻る）
    const c = clamp(f, 0, N - 1);
    const i = Math.min(N - 2, Math.floor(c));
    const w = ((P.warp ??= [])[i] ??= railWarp(P, i));
    const q = (c - i) * FR;
    const m = Math.min(FR - 1, Math.floor(q));
    const { p, camX, s } = railAt(P, i, lerp(w[m], w[m + 1], q - m));
    return { trains: s.map((v, j) => pose(p + (TRACKS[j] - camX) * v, v, TRACKS[j], P.F, P.yh, P.eye)), camX, p };
  }
  const base = Math.floor(f);
  const k = f - base;
  const [L, C, R, B] = P.slots;
  const at = (a: { x: number; s: number }, b: { x: number; s: number }) => ({ x: lerp(a.x, b.x, k), s: lerp(a.s, b.s, k) });
  const path = (xs: number[] | undefined, a: number, b: number) => {
    if (!xs) return lerp(a, b, k);
    const q = k * FR;
    const n = Math.min(FR - 1, Math.floor(q));
    return lerp(xs[n], xs[n + 1], q - n);
  };
  const roles = [at(C, L), at(R, C), { x: path(P.orbit?.br, B.x, R.x), s: lerp(B.s, R.s, k) }, { x: path(P.orbit?.lb, L.x, B.x), s: orbitS(L.s, B.s, P.s0, k) }];
  const trains: TrainPose[] = new Array(N);
  roles.forEach((q, r) => {
    trains[mod(base + r, N)] = pose(q.x, q.s, (q.x - P.p) / q.s, P.F, P.yh, P.eye);
  });
  return { trains, camX: 0, p: P.p };
}

/** 奥を回る電車の道筋を決める: 手前の電車（と車体）の陰に入る時間が一番短く、動きの長さが短い道 */
function orbitPath(P: Plan, movers: (k: number) => TrainPose[], from: number, to: number, sAt: (k: number) => number): number[] {
  const { W } = P.in;
  const step = 4;
  const n = Math.floor((W - 2 * M) / step) + 1;
  const xOf = (i: number) => M + i * step;
  const lam = 1 / 900;
  let D = new Float64Array(n).fill(Infinity);
  const back: Int16Array[] = [];
  const near = (x: number) => clamp(Math.round((x - M) / step), 0, n - 1);
  D[near(from)] = 0;
  for (let t = 1; t <= FR; t++) {
    const k = t / FR;
    const s = sAt(k);
    const others = movers(k);
    const E = new Float64Array(n).fill(Infinity);
    const bk = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      const x = xOf(i);
      if (x - s < M - step || x + s > W - M + step) continue;
      const me = pose(x, s, (x - P.p) / s, P.F, P.yh, P.eye);
      let c = 0;
      const len = BODY_LEN[P.in.narabe];
      for (const o of others) {
        c += hiddenBy(o, me, P.p, P.F, len) + hiddenBy(me, o, P.p, P.F, len) * 2;
        c += Math.max(0, Math.min(me.x + me.s, o.x + o.s) - Math.max(me.x - me.s, o.x - o.s));
      }
      // 4つに割った所（写真と測りの所）では、陰に入らない事を強く求める
      if (t % (FR / 4) === 0) c *= 4;
      for (let j = 0; j < n; j++) {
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
  const xs = new Array<number>(FR + 1);
  for (let t = FR; t >= 0; t--) {
    xs[t] = xOf(i);
    if (t > 0) i = back[t - 1][i];
  }
  xs[0] = from;
  xs[FR] = to;
  return xs;
}

// ---- 発車案内 ----
const rectGap = (a: Rect, b: Rect) => Math.hypot(Math.max(0, a.l - b.r, b.l - a.r), Math.max(0, a.t - b.b, b.t - a.b));

/** 発車案内が自分の電車の物に見えるかの物差し（小さいほどよい）。電車の真上（箱の真ん中が先頭の幅の中）には置かない */
function boardCost(r: Rect, i: number, T: TrainPose[], center: boolean, yh: number): number {
  const me = T[i];
  const cx = (r.l + r.r) / 2;
  const off = Math.abs(cx - me.x);
  if (off < me.s) return Infinity;
  const n = me.nose;
  const gap = rectGap(r, n);
  // 中央の案内は電車の右に寄せる（中央が替わっても同じ側。途中で左右が入れ替わらないように）。右に入らない時だけ左
  if (center) return Math.max(0, Math.abs(n.t - 4 - r.b) - 6) * 0.35 + off * 0.12 + (cx < me.x ? 45 : 0);
  let c = gap * 1.2 + off * 0.15 + (r.t > yh ? 60 + (r.t - yh) * 2 : Math.max(0, r.b - yh - 20));
  if (gap > 60) c += (gap - 60) * 4;
  for (let j = 0; j < N; j++) {
    if (j === i) continue;
    const g = rectGap(r, T[j].nose);
    if (g < gap) c += 14 + (gap - g) * 1.5;
    // ほかの電車の真上や、横の位置がほかの電車に近い所は、その電車の物に見える
    const oj = Math.abs(cx - T[j].x);
    if (oj < T[j].s && r.b <= T[j].nose.t + 4 && g < 70) c += 40;
    if (oj < off) c += 12 + (off - oj) * 0.8 + (off - oj > 12 ? 250 : 0);
  }
  return c;
}
interface Cand {
  r: Rect;
  c: number;
}
function candidates(i: number, T: TrainPose[], blocks: Rect[], w: number, h: number, P: { W: number; top: number; bottom: number; eye: number }, center: boolean, fine: boolean): Cand[] {
  const out: Cand[] = [];
  const over: Cand[] = [];
  const sx = fine ? (center ? 6 : 4) : center ? 12 : 10;
  const sy = fine ? 4 : 8;
  const n = T[i].nose;
  const yh = n.t + ((BODY.TOP - P.eye) / (BODY.TOP - BODY.BOTTOM)) * (n.b - n.t);
  // 自分の電車から離れすぎた所は、初めから見ない
  const far = center ? 90 : 64;
  const t0 = Math.max(P.top + 3, n.t - far - h);
  const t1 = Math.min(P.bottom - h - 2, center ? n.b - h : n.b + far);
  const l0 = Math.max(M, center ? M : n.l - far - w);
  const l1 = Math.min(P.W - M - w, center ? P.W : n.r + far);
  const push = (l: number, t: number) => {
    const r = { l, t, r: l + w, b: t + h };
    const c = boardCost(r, i, T, center, yh);
    if (!Number.isFinite(c)) return;
    let o = 0;
    for (const q of T) o += hit(r, q.nose, 2);
    for (const q of blocks) o += hit(r, q, 4);
    if (o > 0) over.push({ r, c: c + 500 + o * 4 });
    else out.push({ r, c });
  };
  const row = (t: number) => {
    for (let l = l0; l < l1; l += sx) push(l, t);
    push(l1, t);
  };
  for (let t = t0; t <= t1; t += sy) row(t);
  // 先頭の屋根のすぐ上にそろえた高さも試す
  for (const q of T) {
    const t = q.nose.t - 3 - h;
    if (t >= t0 && t <= t1) row(t);
  }
  return (out.length ? out : over).sort((a, b) => a.c - b.c);
}
const PERM = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];
/** 止まった形の発車案内4枚の置き場所。cost が 500 以上なら、どこかが重なっている */
function placeRest(c: number, T: TrainPose[], blocks: Rect[], inp: PlanInput, centerW: number, eye: number, fine = false): { rects: Rect[]; cost: number } {
  const env = { W: inp.W, top: inp.top, bottom: inp.bottom, eye };
  const ids = [0, 1, 2, 3].filter((i) => i !== c);
  const cc = candidates(c, T, blocks, centerW, inp.centerH, env, true, fine);
  const ls = ids.map((i) => candidates(i, T, blocks, inp.labelW[i], inp.labelH, env, false, fine));
  let best: { rects: Rect[]; cost: number } = { rects: [], cost: Infinity };
  // 中央の候補は、よい順に、互いに離れた物だけ試す
  const tried: Rect[] = [];
  for (const q of cc) {
    if (tried.length >= (fine ? 16 : 7) || q.c >= best.cost) break;
    if (tried.some((t) => Math.abs(t.l - q.r.l) < 14 && Math.abs(t.t - q.r.t) < 7)) continue;
    tried.push(q.r);
    for (const pm of PERM) {
      const put: Rect[] = [q.r];
      const rects: Rect[] = new Array(N);
      rects[c] = q.r;
      let cost = q.c;
      for (const u of pm) {
        let pick: { r: Rect; v: number } | null = null;
        for (const cd of ls[u]) {
          if (pick && cd.c >= pick.v) break;
          let o = 0;
          for (const b of put) o += hit(cd.r, b, 4);
          const v = cd.c + (o > 0 ? 500 + o * 4 : 0);
          if (!pick || v < pick.v) pick = { r: cd.r, v };
        }
        if (!pick) {
          cost = Infinity;
          break;
        }
        cost += pick.v;
        if (cost >= best.cost) break;
        put.push(pick.r);
        rects[ids[u]] = pick.r;
      }
      if (cost < best.cost) best = { rects, cost };
    }
  }
  return best;
}

/** 途中の発車案内を割る数 */
const FB = 12;
/** 奥を回る1本の発車案内の濃さ（回る間は消す） */
const orbitA = (k: number) => clamp(k < 0.5 ? 1 - k * 4.4 : (k - 0.78) * 4.6, 0, 1);

/** 中央の電車からの離れで、発車案内の大きさを決める（1 = 3行、0 = 見出しだけ） */
function boardK(P: Plan, f: number, i: number): number {
  let d = Math.abs(f - i);
  if (P.in.narabe !== 1) {
    d = mod(f - i, N);
    d = Math.min(d, N - d);
  }
  // 途中は両方とも少し小さめにして、入れ替わる2枚がぶつからないようにする
  return Math.max(0, 1 - d) ** 1.7;
}
const sizeAt = (P: Plan, i: number, k: number) => ({ w: lerp(P.in.labelW[i], P.centerW, k), h: lerp(P.in.labelH, P.in.centerH, k) });
/** 中央を替える札が出ているか（narabe=1 の端では、外側の札は出さない） */
const arrowOn = (P: Plan, f: number, k: "prev" | "next") => P.in.narabe !== 1 || (k === "prev" ? f >= 0.6 : f <= N - 1.6);

/** 中央 c → c+1 の途中の発車案内の道筋。重ならない事を一番に、動きの長さを次に短くする（1枚ずつ、ほかの3枚を避けて決め直す）。1コマに動ける幅に上限を置き、飛び越えない */
function planMove(P: Plan, c: number): Rect[][] {
  const { W, top, bottom, narabe } = P.in;
  const ring = narabe !== 1;
  const from = P.rest[mod(c, N)];
  const to = P.rest[mod(c + 1, N)];
  const orb = ring ? mod(c + 3, N) : -1;
  const out = mod(c, N);
  const inn = mod(c + 1, N);
  const T = Array.from({ length: FB + 1 }, (_, t) => trainsAt(P, c + t / FB).trains);
  const size = T.map((_, t) => [0, 1, 2, 3].map((i) => sizeAt(P, i, boardK(P, c + t / FB, i))));
  const path: Rect[][] = T.map((_, t) => {
    const u = t / FB;
    const row = [0, 1, 2, 3].map((i) => {
      const { w, h } = size[t][i];
      if (i === orb) return u < 0.5 ? { ...from[i] } : { ...to[i] };
      const l = lerp(from[i].l, to[i].l, u);
      const y = lerp(from[i].b, to[i].b, u);
      return { l, t: y - h, r: l + w, b: y };
    });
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
  const gx = Math.max(6, W / 70);
  const gy = 5;
  const nx = Math.floor((W - 2 * M - Math.min(...P.in.labelW)) / gx) + 1;
  const ny = Math.max(1, Math.floor((bottom - 2 - (top + 3) - P.in.labelH) / gy) + 1);
  const nn = nx * ny;
  const lam = 0.03;
  const lOf = (i: number) => M + i * gx;
  // 縦は箱の下の端で数える（大きさが変わっても吊る高さがそろうように）
  const bOf = (j: number) => top + 3 + P.in.labelH + j * gy;
  const order = [inn, out, ...[0, 1, 2, 3].filter((i) => i !== inn && i !== out && i !== orb)];
  const E = Array.from({ length: FB + 1 }, () => new Float64Array(nn));
  const back = Array.from({ length: FB + 1 }, () => new Int32Array(nn));
  const mid = new Float64Array(nn);
  const midAt = new Int32Array(nn);
  for (let it = 0; it < 4; it++)
    for (const i of order) {
      const cell = (r: Rect) => [clamp(Math.round((r.l - M) / gx), 0, nx - 1), clamp(Math.round((r.b - bOf(0)) / gy), 0, ny - 1)];
      const [ax, ay] = cell(from[i]);
      const [bx, by] = cell(to[i]);
      const cx = Math.max(3, Math.ceil((Math.abs(bx - ax) / FB) * 2.2));
      const cy = Math.max(4, Math.ceil((Math.abs(by - ay) / FB) * 2.2));
      E[0].fill(Infinity);
      E[0][ay * nx + ax] = 0;
      for (let t = 1; t <= FB; t++) {
        const D = E[t - 1];
        const e = E[t].fill(Infinity);
        const { w, h } = size[t][i];
        const u = t / FB;
        const blocks: Rect[] = [];
        for (let j = 0; j < N; j++) if (j !== i && !(j === orb && orbitA(u) <= 0.02)) blocks.push(path[t][j]);
        if (arrowOn(P, c + u, "prev")) blocks.push(P.prev);
        if (arrowOn(P, c + u, "next")) blocks.push(P.next);
        for (const q of T[t]) blocks.push(q.nose);
        const me = T[t][i];
        // 出発点と終点から届く所だけ見る
        const y0 = Math.max(0, ay - cy * t, by - cy * (FB - t));
        const y1 = Math.min(ny - 1, ay + cy * t, by + cy * (FB - t));
        const x0 = Math.max(0, ax - cx * t, bx - cx * (FB - t));
        const x1 = Math.min(nx - 1, ax + cx * t, bx + cx * (FB - t));
        const py0 = Math.max(0, y0 - cy);
        const py1 = Math.min(ny - 1, y1 + cy);
        for (let q = py0; q <= py1; q++)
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
            let best = Infinity;
            let bi = -1;
            for (let q = Math.max(0, y - cy); q <= Math.min(ny - 1, y + cy); q++) {
              const v = mid[q * nx + x] + lam * (y - q) * (y - q) * gy * gy;
              if (v < best) {
                best = v;
                bi = q * nx + midAt[q * nx + x];
              }
            }
            if (bi < 0) continue;
            // 画面の右と上にはみ出す所は、内側に寄せた箱で見る
            const l = Math.min(lOf(x), W - M - w);
            const y2 = Math.max(bOf(y), top + 3 + h);
            const r = { l, t: y2 - h, r: l + w, b: y2 };
            let o = 0;
            for (const q of blocks) o += hit(r, q, 3);
            e[y * nx + x] = best + (o > 0 ? 150 + o * 8 : 0) + rectGap(r, me.nose) * 0.05;
            back[t][y * nx + x] = bi;
          }
      }
      let cur = by * nx + bx;
      if (E[FB][cur] === Infinity) continue;
      for (let t = FB; t >= 1; t--) {
        if (t < FB) {
          const { w, h } = size[t][i];
          const l = Math.min(lOf(cur % nx), W - M - w);
          const y2 = Math.max(bOf(Math.floor(cur / nx)), top + 3 + h);
          path[t][i] = { l, t: y2 - h, r: l + w, b: y2 };
        }
        cur = back[t][cur];
      }
    }
  path[0] = from.map((r) => ({ ...r }));
  path[FB] = to.map((r) => ({ ...r }));
  return path;
}

// ---- 画面の大きさごとの決まり ----
interface Geo {
  s0: number;
  eye: number;
  rail: { p: number; camX: number }[];
  slots: { x: number; s: number }[];
  p: number;
  /** 並びのよさ（小さいほどよい） */
  c: number;
}
/** 2・3 の置き場所の候補（どの先頭も、手前の電車の車体の陰に入らない物だけ） */
function ringGeos(inp: PlanInput, s0: number, eye: number, yh: number, ratio: number): Geo[] {
  const { W, narabe } = inp;
  const F = D0 * s0;
  const out: Geo[] = [];
  const len = BODY_LEN[narabe];
  const frac = (a: number[]) => a.map((v) => v * s0);
  const wide = W > 600;
  const Ls = frac(wide ? [0.85 / ratio] : [0.3, 0.4, 0.5]);
  const Rs = frac(wide ? [0.85 / ratio] : [0.36, 0.46]);
  const Bs = frac(wide && ratio > RATIO ? [0.26] : [0.26, 0.32]);
  for (const sL of Ls)
    for (const sR of Rs)
      for (const sB of Bs) {
        const xs: [number, number, number, number][] = [];
        if (narabe === 2) {
          for (const pad of wide ? [W * 0.06, W * 0.1] : [0, 6]) {
            const xL = M + sL + pad;
            const x0 = xL + sL + 2 * G + s0 + (wide ? W * 0.06 : 0);
            if (x0 > W * 0.45) continue;
            const xB = W - M - sB - pad;
            for (const e of [0.3, 0.42, 0.54]) xs.push([xL, x0, lerp(x0 + s0, xB - sB, e), xB]);
          }
        } else {
          const pad = wide ? W * 0.1 : 0;
          const xL = M + sL + pad;
          const xR = W - M - sR - pad;
          for (const e of [0.35, 0.5, 0.65]) xs.push([xL, W / 2, xR, lerp(W / 2 + s0 + sB, xR - sR - sB, e)]);
        }
        for (const q of xs)
          for (let pf = 0.3; pf <= 0.86; pf += 0.035) {
            const p = W * pf;
            const S = [sL, s0, sR, sB];
            const T = q.map((x, i) => pose(x, S[i], (x - p) / S[i], F, yh, eye));
            let bad = false;
            for (let i = 0; i < N && !bad; i++) {
              if (T[i].nose.l < M - 0.6 || T[i].nose.r > W - M + 0.6) bad = true;
              for (let j = 0; j < N && !bad; j++) if (i !== j && (hiddenBy(T[i], T[j], p, F, len) > 0.5 || (i < j && Math.min(T[i].nose.r, T[j].nose.r) - Math.max(T[i].nose.l, T[j].nose.l) > -2) || (i < j && Math.abs(T[i].X - T[j].X) < 2.5 && Math.abs(T[i].d - T[j].d) < len))) bad = true;
            }
            if (bad) continue;
            // 中央の電車を正面から見せる（消失点が中央の電車から離れすぎない）・脇は大きいほどよい・脇どうしの間は均等
            out.push({ s0, eye, rail: [], slots: T.map((t) => ({ x: t.x, s: t.s })), p, c: Math.abs(T[1].X) * 14 - ((sL + sR + sB) / s0) * 80 });
          }
      }
  return out.sort((a, b) => a.c - b.c);
}
/** narabe=1 の、中央が c の時の消失点と視点の候補 */
interface RailGeo {
  p: number;
  camX: number;
  c: number;
  s: number[];
}
function railGeos(inp: PlanInput, s0: number, c: number, ratio: number): RailGeo[] {
  const { W } = inp;
  const out: RailGeo[] = [];
  const want = railWant(c, s0, ratio);
  for (let x0 = M + s0; x0 <= W - M - s0; x0 += Math.max(4, W / 60))
    for (let a = -1; a <= 1.01; a += 0.25) {
      const camX = TRACKS[c] + a;
      const p = x0 + a * s0;
      // 消失点は画面の中（正面から見た形を保つ）
      if (p < W * 0.04 || p > W * 0.96) continue;
      const s = railSizes(p, camX, want, W);
      if (s[c] < s0 - 0.5) continue;
      const x = s.map((v, i) => p + (TRACKS[i] - camX) * v);
      let ok = true;
      for (let i = 0; i < 3; i++) if (x[i + 1] - s[i + 1] - (x[i] + s[i]) < G - 1) ok = false;
      if (!ok || x[0] - s[0] < M - 1 || x[3] + s[3] > W - M + 1) continue;
      const side = s.filter((_, i) => i !== c);
      out.push({ p, camX, s, c: -(Math.min(...side) / s0) * 260 - (side.reduce((q, v) => q + v, 0) / s0) * 20 + Math.abs(a) * 6 });
    }
  return out.sort((a, b) => a.c - b.c);
}

export interface Tuning {
  eyes?: number[];
  shrink?: number[];
  debug?: boolean;
}
export function makePlan(inp: PlanInput, tune: Tuning = {}): Plan {
  const { W, narabe } = inp;
  const V = inp.bottom - inp.top;
  const flatScreen = W / V > 1.9;
  const s0max = Math.min(W * 0.155, V * (flatScreen ? 0.27 : 0.19));
  const btn = btnSize(W);
  const prev: Rect = { l: M, t: inp.bottom - 5 - btn, r: M + btn, b: inp.bottom - 5 };
  const next: Rect = { l: W - M - btn, t: prev.t, r: W - M, b: prev.b };
  let best = null as { P: Plan; v: number; ok: boolean } | null;
  const eyes = tune.eyes ?? (V < 260 ? [1.7, 2.1] : [2.1]);
  // 大きい物から順に試し、重なりの無い並べ方が見つかった大きさで止める（重なりは1つにつき 500 以上の減点）
  // どの大きさでも、ほかの電車の物に見える案内が残る時だけ、最後に1つの大きさで候補を多く試す
  const widths = inp.centerMinW < inp.centerW ? [inp.centerW, inp.centerMinW] : [inp.centerW];
  const rounds: { sh: number; ws: number[]; many?: boolean }[] = (tune.shrink ?? [1, 0.93, 0.86, 0.8]).map((sh) => ({ sh, ws: widths }));
  if (narabe === 1) rounds.push({ sh: 0.8, ws: [inp.centerMinW], many: true });
  for (const { sh, ws, many } of rounds) {
    for (const centerW of ws) {
      for (const [eye, ratio] of eyes.flatMap((e) => (V < 200 ? [RATIO, 2.4, 2.8] : [RATIO]).map((r) => [e, r]))) {
        const s0 = s0max * sh;
        const yh = inp.bottom - 6 - (eye - BODY.BOTTOM) * s0;
        const F = D0 * s0;
        const base: Plan = { in: inp, eye, yh, F, s0, ratio, centerW, prev, next, dots: null, rail: [], slots: [], p: 0, rest: [], bad: 0, moves: [], orbit: null };
        const pen = (1 - sh) * 500 + (ratio - RATIO) * 60 + ((inp.centerW - centerW) / inp.centerW) * 200;
        if (narabe === 1) {
          const P = { ...base };
          let v = pen;
          let ok = true;
          for (let c = 0; c < N; c++) {
            let bg: { g: RailGeo; rects: Rect[]; v: number; ok: boolean } | null = null;
            for (const g of railGeos(inp, s0, c, ratio).slice(0, many ? 60 : 10)) {
              if (bg && g.c >= bg.v) break;
              const T = g.s.map((s, i) => pose(g.p + (TRACKS[i] - g.camX) * s, s, TRACKS[i], F, yh, eye));
              const blocks = [...(c > 0 ? [prev] : []), ...(c < N - 1 ? [next] : [])];
              let o = 0;
              for (const q of T) for (const b of blocks) o += hit(q.nose, b, 1);
              const r = placeRest(c, T, blocks, inp, centerW, eye);
              const w = g.c + r.cost + (o > 0 ? 500 + o * 3 : 0);
              if (!bg || w < bg.v) bg = { g, rects: r.rects, v: w, ok: o === 0 && r.cost < 250 };
            }
            if (!bg) {
              v = Infinity;
              break;
            }
            P.rail.push({ p: bg.g.p, camX: bg.g.camX });
            P.rest.push(bg.rects);
            v += bg.v;
            ok &&= bg.ok;
          }
          if (Number.isFinite(v) && (!best || v < best.v)) best = { P, v, ok };
        } else {
          for (const g of ringGeos(inp, s0, eye, yh, ratio).slice(0, 24)) {
            let v = pen + g.c;
            const S = g.slots.map((q) => pose(q.x, q.s, (q.x - g.p) / q.s, F, yh, eye));
            for (const q of S) for (const b of [prev, next]) if (hit(q.nose, b, 1) > 0) v += 500 + hit(q.nose, b, 1) * 3;
            let ok = v < pen + g.c + 500;
            const rest: Rect[][] = [];
            for (let c = 0; c < N && v < (best?.v ?? Infinity); c++) {
              const T: TrainPose[] = new Array(N);
              S.forEach((q, r) => (T[mod(c - 1 + r, N)] = q));
              const r = placeRest(c, T, [prev, next], inp, centerW, eye);
              rest.push(r.rects);
              v += r.cost;
              ok &&= r.cost < 500;
            }
            if (rest.length === N && v < (best?.v ?? Infinity)) best = { P: { ...base, slots: g.slots, p: g.p, rest }, v, ok };
          }
        }
      }
    }
    if (best && best.ok) break;
  }
  if (!best) throw new Error("narabe: 置き場所が見つからない");
  const P = best.P;
  // 選んだ並びだけ、発車案内を細かい目で置き直す
  for (let c = 0; c < N; c++) {
    const T = trainsAt(P, c).trains;
    const blocks = [...(arrowOn(P, c, "prev") ? [prev] : []), ...(arrowOn(P, c, "next") ? [next] : [])];
    const r = placeRest(c, T, blocks, inp, P.centerW, P.eye, true);
    if (Number.isFinite(r.cost)) P.rest[c] = r.rects;
  }
  if (tune.debug) console.log(`narabe${narabe} ${W}x${inp.H} ${best.ok ? "成立" : "不成立"} v=${best.v.toFixed(0)} s0=${P.s0.toFixed(1)} eye=${P.eye} cw=${P.centerW}`);
  if (narabe !== 1) {
    const [L, C, R, B] = P.slots;
    const fr = (a: { x: number; s: number }, b: { x: number; s: number }, k: number) => {
      const s = lerp(a.s, b.s, k);
      const x = lerp(a.x, b.x, k);
      return pose(x, s, (x - P.p) / s, P.F, P.yh, P.eye);
    };
    const main = (k: number) => [fr(C, L, k), fr(R, C, k)];
    const br = orbitPath(P, main, B.x, R.x, (k) => lerp(B.s, R.s, k));
    const brAt = (k: number) => {
      const q = Math.round(k * FR);
      const s = lerp(B.s, R.s, k);
      return pose(br[q], s, (br[q] - P.p) / s, P.F, P.yh, P.eye);
    };
    const lb = orbitPath(P, (k) => [...main(k), brAt(k)], L.x, B.x, (k) => orbitS(L.s, B.s, P.s0, k));
    P.orbit = { lb, br };
  }
  P.moves = new Array(N);
  let bad = 0;
  for (let c = 0; c < N; c++) {
    const L = layoutAt(P, c);
    bad += badOf(L);
  }
  P.bad = bad;
  P.dots = placeDots(P);
  return P;
}

/** 重なりの合計（px²）: 板どうし・板と先頭・板と札・札と先頭・先頭どうし */
export function badOf(L: Layout): number {
  let o = 0;
  const bs = L.boards.filter((b) => b.a > 0.02);
  const ar = [L.prev, L.next].filter((x): x is Rect => !!x);
  bs.forEach((b, i) => {
    for (let j = i + 1; j < bs.length; j++) o += overlap(b, bs[j]);
    for (const t of L.trains) o += overlap(b, t.nose);
    for (const a of ar) o += overlap(b, a);
  });
  L.trains.forEach((t, i) => {
    for (const a of ar) o += overlap(t.nose, a);
    for (let j = i + 1; j < N; j++) o += overlap(t.nose, L.trains[j].nose);
  });
  return o;
}

/** 今何本目かの4つの点の置き場所: どの止まった形でも何にもかからない所（札のそば → 札と札のあいだ）。無ければ出さない */
const DOTS_W = 44;
const DOTS_H = 8;
function placeDots(P: Plan): Rect | null {
  const Ls = Array.from({ length: N }, (_, i) => layoutAt(P, i));
  const y = (P.next.t + P.next.b) / 2 - DOTS_H / 2;
  const xs = [P.next.l - 8 - DOTS_W, P.prev.r + 8];
  for (let x = P.prev.r + 12; x < P.next.l - DOTS_W - 8; x += 8) xs.push(x);
  for (const yy of [y, P.next.b - DOTS_H - 2, P.next.t - DOTS_H - 6])
    for (const x of xs) {
      const r = { l: x, t: yy, r: x + DOTS_W, b: yy + DOTS_H };
      if (Ls.every((L) => L.trains.every((t) => !hit(r, t.nose, 2)) && L.boards.every((b) => b.a < 0.02 || !hit(r, b, 3)))) return r;
    }
  // 札のそばに空きが無い時は、一言のすぐ下の右の端 → サイトの名前の右
  for (const yy of [P.in.top + 6, 16]) {
    const r = { l: P.in.W - 12 - DOTS_W, t: yy, r: P.in.W - 12, b: yy + DOTS_H };
    if (Ls.every((L) => L.boards.every((b) => b.a < 0.02 || !hit(r, b, 3)))) return r;
  }
  return null;
}

/** 1本ぶん替わるまでに指を動かす量（画面の幅に対して）と、端の先へ引っ張れる量（1本ぶんに対して。narabe=1） */
export const SWIPE = 0.45;
export const PULL = 0.16;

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
    if (ring) rects[orb] = u < 0.5 ? P.rest[c][orb] : P.rest[mod(c + 1, N)][orb];
  }
  // 端の先へ引っ張った分は、景色と発車案内をまとめて横へずらす
  const dx = ring ? 0 : (g - f) * P.in.W * SWIPE;
  if (dx) {
    rects = rects.map((r) => ({ ...r, l: r.l + dx, r: r.r + dx }));
    for (const t of trains) {
      t.x += dx;
      t.nose = { ...t.nose, l: t.nose.l + dx, r: t.nose.r + dx };
    }
  }
  const boards = rects.map((r, i) => ({ ...r, k: boardK(P, g, i), a: i === orb && u > 0 ? orbitA(u) : 1 }));
  return {
    f,
    cam: { x: camX, y: P.eye },
    p: p + dx,
    yh: P.yh,
    F: P.F,
    trains,
    boards,
    prev: arrowOn(P, g, "prev") ? P.prev : null,
    next: arrowOn(P, g, "next") ? P.next : null,
    dots: P.dots && trains.every((t) => !hit(P.dots!, t.nose, 1)) && boards.every((b) => b.a < 0.02 || !hit(P.dots!, b, 1)) ? P.dots : null,
  };
}
/** 途中の道筋を先に作っておく（手の空いた時に1つずつ）。全部できていたら false */
export function warmPlan(P: Plan): boolean {
  const max = P.in.narabe === 1 ? N - 1 : N;
  for (let c = 0; c < max; c++)
    if (!P.moves[c]) {
      P.moves[c] = planMove(P, c);
      return true;
    }
  return false;
}
/** 札の見た目の寸法（発車案内の額・余白・行の高さ。narabe.css と同じ値） */
export const boardDims = (W: number) => (W >= 900 ? { label: 52, center: 100, centerW: 340, minW: 340 } : { label: 40, center: 78, centerW: W < 360 ? 220 : 244, minW: W < 360 ? 204 : 236 });
