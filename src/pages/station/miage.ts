// ?an=4（1階のホームから見上げる形）の、景色の写し方の決まり。立体（three/hero.ts と stage.ts の曲げの描き方）と
// 文字の層（発車案内・押せる所・目印の点）は、どちらもこの1枚の式を通す（ずれないように）。three.js は読まない。
//
// 写し方は2段:
//  1. 素の写し（カメラ）: ホームの上、目の高さに立ち、線路の奥の電車4本の先頭を正面に見る。上を見上げる分は、
//     カメラを傾けず、写す枠を上へずらして撮る（縦の線がまっすぐのまま）。電車4本がいつも枠に入る広さで撮る。
//  2. 曲げ（魚眼レンズ風）: 中央に来た電車の所を大きく、そこから離れるほど縮めて、素の写しの枠の全部を画面の枠の中へ写す。
//     中央の電車の点から見た向きごとに、素の写しの枠の端までと画面の枠の端までを、同じ形の曲線でつなぐ。
//     曲線は Sarkar–Brown の魚眼に、縮みの下限（floorE の割合だけ、まっすぐの写しを混ぜる）を足した物。
//     魚眼だけだと、端の縮みが中央の拡大の逆数で決まってしまい、端の電車が数 px になるため。
//     枠の端は枠の端へ写るので、どの電車も画面の外へは出ない。
// 立体の側は「画面の点 → 素の写しの点」（invWarp）で絵を拾い、文字の層は「素の写しの点 → 画面の点」（fwdWarp）で置く。
// 2つは互いの逆向きで、往復すると元に戻る（selfCheck）。
import { PREVIEW_HOSTS } from "./anPrototype";
import type { Line4 } from "./layers";

export type V3m = [number, number, number];

/** 景色の寸法（メートル。three/backdrop.ts の HERO と train.ts の模型と同じ値） */
export const MIAGE = {
  /** 電車4本の線路の横の位置（左から メディア・チケット・YouTube・SNS） */
  TRAIN_X: { media: -10.2, fc: -3.4, youtube: 3.4, sns: 10.2 } as Record<Line4, number>,
  NOSE_Z: -10.5,
  /** 先頭の幅の半分と、屋根の高さ（模型の倍率 1.3 を掛けた値） */
  TRAIN_HALF_W: 1.0,
  TRAIN_TOP: 3.55,
  TRAIN_BOTTOM: 0.15,
  /** 島のホーム（1・2番線のあいだ／3・4番線のあいだ）。真ん中のホームには吊らない */
  ISLAND_X: [-6.8, 6.8] as const,
  PLAT_TOP: 1.0,
  /** 目の高さ（ホームの上 1.6m）と立つ所（先頭まで EYE_D m） */
  EYE_Y: 2.6,
  EYE_Z: -1.0,
  /** 発車案内を吊る高さ（箱の下の端）と、吊る所の奥行き（先頭の少し手前） */
  HANG_Y: 4.5,
  HANG_Z: -9.0,
};

const ORDER: Line4[] = ["media", "fc", "youtube", "sns"];

/** 曲げの強さなど【仮】（決めた理由は decisions-miage.md。端の電車の先頭の幅の下限を大きくし、中央の電車が脇よりはっきり大きい所で決める） */
export interface MiageTune {
  /** 中央の電車の点の拡大率（曲げの強さ。1 で曲げない） */
  mag: number;
  /** 端の縮みの下限（0〜1。まっすぐの写しを混ぜる割合。0 で魚眼のまま） */
  floorE: number;
  /** カメラの横の位置を、中央の電車へ寄せる割合（0 = 真ん中のホームに立ったまま） */
  follow: number;
  /** 素の写しの横の範囲（先頭の面で、真ん中から左右に何 m 写すか） */
  coverX: number;
  /** 素の写しの下の端（目の高さからの tan。負は下） */
  bottomTan: number;
  /** 中央の電車の点の、画面の上下の位置（0 = 上の端、1 = 下の端） */
  focusY: number;
  /** 見比べ用の印（既定は 1・false・MIAGE.HANG_Y）。
   *  stand 2 = 線路の正面でなく、島のホームの上に立つ（&tachi=2）。shiftEnds = 端の電車の時だけ中央の電車を真ん中からずらす（&zure=1）。
   *  hangY = 発車案内を吊る高さ m（&takasa=） */
  stand: 1 | 2;
  shiftEnds: boolean;
  hangY: number;
}
const TUNE0: MiageTune = { mag: 2.6, floorE: 0.85, follow: 0.35, coverX: 11.8, bottomTan: -0.9, focusY: 0.58, stand: 1, shiftEnds: false, hangY: MIAGE.HANG_Y };
/** 確かめ用: 住所の &magari= で曲げの強さだけ替えて測れる（確認用の住所と手元だけ） */
function tuneFromUrl(): MiageTune {
  if (typeof window === "undefined") return TUNE0;
  if (!PREVIEW_HOSTS.includes(window.location.hostname)) return TUNE0;
  const q = new URLSearchParams(window.location.search);
  const num = (k: string, lo: number, hi: number) => {
    const raw = q.get(k);
    const v = raw === null || raw.trim() === "" ? NaN : Number(raw);
    return Number.isFinite(v) && v >= lo && v <= hi ? v : null;
  };
  return {
    ...TUNE0,
    mag: num("magari", 1, 8) ?? TUNE0.mag,
    floorE: num("geni", 0, 0.95) ?? TUNE0.floorE,
    coverX: num("haba", 11.3, 20) ?? TUNE0.coverX,
    follow: num("yoru", 0, 1) ?? TUNE0.follow,
    stand: q.get("tachi") === "2" ? 2 : 1,
    shiftEnds: q.get("zure") === "1",
    hangY: num("takasa", 4.0, 12) ?? TUNE0.hangY,
  };
}
export const MIAGE_TUNE: MiageTune = tuneFromUrl();

/** 中央の電車（0〜3 の小数。替える途中は間の値）から、その横の位置 */
export function focusX(f: number): number {
  const i = Math.max(0, Math.min(2, Math.floor(f)));
  const k = Math.max(0, Math.min(3, f)) - i;
  return MIAGE.TRAIN_X[ORDER[i]] * (1 - k) + MIAGE.TRAIN_X[ORDER[i + 1]] * k;
}

export interface MiageView {
  A: number;
  /** カメラの位置と、写す枠（tan。near=1 の面での左・右・下・上） */
  cam: { x: number; y: number; z: number; l: number; r: number; b: number; t: number };
  /** 曲げの中心: 素の写しの点（u = x·A, v = y の単位）と、画面の点 */
  fs: [number, number];
  fo: [number, number];
  mag: number;
  floorE: number;
}

/** 画面の大きさ（CSS px）と中央の電車から、写し方を決める */
/** &tachi=2 で立つ島のホームの横の位置（中央の電車の側の島。メディアとチケットは 1・2番線のあいだ、YouTube と SNS は 3・4番線のあいだ） */
const STAND_X = [MIAGE.ISLAND_X[0], MIAGE.ISLAND_X[0], MIAGE.ISLAND_X[1], MIAGE.ISLAND_X[1]];
function standX(f: number): number {
  const i = Math.max(0, Math.min(2, Math.floor(f)));
  const k = Math.max(0, Math.min(3, f)) - i;
  return STAND_X[i] * (1 - k) + STAND_X[i + 1] * k;
}
export function miageView(W: number, H: number, f: number, tune: MiageTune = MIAGE_TUNE): MiageView {
  const A = W / Math.max(1, H);
  // &tachi=2 では、立つホームの正面（ホームの先の真ん中）を曲げの中心にし、カメラもそのホームの上に置く
  const fx = tune.stand === 2 ? standX(f) : focusX(f);
  const cx = tune.stand === 2 ? fx : fx * tune.follow;
  const d = MIAGE.EYE_Z - MIAGE.NOSE_Z;
  const l = (-tune.coverX - cx) / d;
  const r = (tune.coverX - cx) / d;
  const b = tune.bottomTan;
  const t = b + (r - l) / A;
  const cam = { x: cx, y: MIAGE.EYE_Y, z: MIAGE.EYE_Z, l, r, b, t };
  const v0: MiageView = { A, cam, fs: [0, 0], fo: [0, 1 - 2 * tune.focusY], mag: tune.mag, floorE: tune.floorE };
  // 曲げの中心は、中央の電車の先頭の真ん中の高さ
  const p = srcU(v0, [fx, (MIAGE.TRAIN_BOTTOM + MIAGE.TRAIN_TOP) / 2, MIAGE.NOSE_Z]);
  v0.fs = [p[0], p[1]];
  // &zure=1: 端の電車が中央の時だけ、中央の電車を画面の真ん中から外側へ寄せる（真ん中の2本の時は寄せない。途中はなめらかにつなぐ）
  if (tune.shiftEnds) {
    const w = Math.max(0, Math.min(1, Math.abs(Math.max(0, Math.min(3, f)) - 1.5) - 0.5));
    v0.fo = [p[0] * 0.5 * w, v0.fo[1]];
  }
  return v0;
}

/** 立体の点 → 素の写しの点（u, v）と、カメラからの奥行き（正は前） */
export function srcU(v: MiageView, p: V3m): [number, number, number] {
  const { cam, A } = v;
  const X = p[0] - cam.x;
  const Y = p[1] - cam.y;
  const zf = cam.z - p[2];
  const tx = X / zf;
  const ty = Y / zf;
  const xs = (2 * tx - (cam.r + cam.l)) / (cam.r - cam.l);
  const ys = (2 * ty - (cam.t + cam.b)) / (cam.t - cam.b);
  return [xs * A, ys, zf];
}

/** 点 (px, py) から向き (dx, dy) に進んで、枠 [-A, A]×[-1, 1] の端に着くまでの長さ */
function toEdge(A: number, px: number, py: number, dx: number, dy: number): number {
  const tx = dx > 1e-9 ? (A - px) / dx : dx < -1e-9 ? (-A - px) / dx : Infinity;
  const ty = dy > 1e-9 ? (1 - py) / dy : dy < -1e-9 ? (-1 - py) / dy : Infinity;
  return Math.max(1e-6, Math.min(tx, ty));
}

/** 1つの向きの曲線の形。中心の傾き g'(0) = mag·ds/dd（中心の拡大率がどの向きでも mag）。
 *  g(x) = e·x + (1−e)·(k+1)x/(kx+1)。e は floorE だが、中心の傾きより大きくはしない（曲線が作れないため） */
interface Curve {
  e: number;
  k: number;
}
function curveOf(mag: number, floorE: number, ratio: number): Curve {
  const g0 = mag * ratio;
  const e = Math.min(floorE, 0.9 * g0);
  return { e, k: Math.max(1e-3, (g0 - e) / (1 - e)) - 1 };
}
/** 素の写しの側の割合 x（枠の端で1）→ 画面の側の割合。枠の外は、端の傾きのまま伸ばす */
function curve(x: number, c: Curve): number {
  const { e, k } = c;
  if (x > 1) return 1 + (x - 1) * (e + (1 - e) / (k + 1));
  return e * x + ((1 - e) * (k + 1) * x) / (k * x + 1);
}
/** curve の逆（2次の式の、0〜1 の側の解。分母が0に近くならない形で解く） */
function invCurve(g: number, c: Curve): number {
  const { e, k } = c;
  if (g > 1) return 1 + (g - 1) / (e + (1 - e) / (k + 1));
  const a = e * k;
  const b = e + (1 - e) * (k + 1) - g * k;
  return (2 * g) / (b + Math.sqrt(Math.max(0, b * b + 4 * a * g)));
}

/** 素の写しの点 → 画面の点（どちらも u, v の単位）。文字の層の置き場所はこちら */
export function fwdWarp(v: MiageView, u: number, w: number): [number, number] {
  const { A, fs, fo, mag } = v;
  const ex = u - fs[0];
  const ey = w - fs[1];
  const rr = Math.hypot(ex, ey);
  if (rr < 1e-9) return [fo[0], fo[1]];
  const dx = ex / rr;
  const dy = ey / rr;
  const ds = toEdge(A, fs[0], fs[1], dx, dy);
  const dd = toEdge(A, fo[0], fo[1], dx, dy);
  const c = curveOf(mag, v.floorE, ds / dd);
  const g = curve(rr / ds, c);
  return [fo[0] + dx * g * dd, fo[1] + dy * g * dd];
}

/** 画面の点 → 素の写しの点（立体の側の曲げの描き方と同じ式。three/hero.ts のシェーダに写してある） */
export function invWarp(v: MiageView, u: number, w: number): [number, number] {
  const { A, fs, fo, mag } = v;
  const ex = u - fo[0];
  const ey = w - fo[1];
  const rr = Math.hypot(ex, ey);
  if (rr < 1e-9) return [fs[0], fs[1]];
  const dx = ex / rr;
  const dy = ey / rr;
  const ds = toEdge(A, fs[0], fs[1], dx, dy);
  const dd = toEdge(A, fo[0], fo[1], dx, dy);
  const x = invCurve(rr / dd, curveOf(mag, v.floorE, ds / dd));
  return [fs[0] + dx * x * ds, fs[1] + dy * x * ds];
}

/** 立体の点 → 画面の CSS px（左上が 0,0）。奥行きが負（カメラの後ろ）の時は null */
export function toScreen(v: MiageView, W: number, H: number, p: V3m): [number, number] | null {
  const s = srcU(v, p);
  if (s[2] <= 0.05) return null;
  const [u, w] = fwdWarp(v, s[0], s[1]);
  return [((u / v.A + 1) / 2) * W, ((1 - w) / 2) * H];
}

/** 往復の自己検査: 画面の何点かを 逆向き → 順向き に通して、元の点とのずれ（px）の一番大きい物 */
export function selfCheck(v: MiageView, W: number, H: number): number {
  let worst = 0;
  for (let i = 0; i <= 8; i++)
    for (let j = 0; j <= 8; j++) {
      const u = (-1 + (2 * i) / 8) * v.A;
      const w = -1 + (2 * j) / 8;
      const s = invWarp(v, u, w);
      const o = fwdWarp(v, s[0], s[1]);
      worst = Math.max(worst, Math.hypot(((o[0] - u) / v.A) * (W / 2), ((o[1] - w) * H) / 2));
    }
  return worst;
}

export interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}

/** 立体の箱（軸にそろった直方体）を画面へ写した時の外接の箱。角だけでなく辺の途中の点も写す（曲げで辺がふくらむため） */
export function boxOnScreen(v: MiageView, W: number, H: number, lo: V3m, hi: V3m, n = 6): Box | null {
  let l = Infinity;
  let t = Infinity;
  let r = -Infinity;
  let b = -Infinity;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++)
      for (const zz of [lo[2], hi[2]]) {
        const p = toScreen(v, W, H, [lo[0] + ((hi[0] - lo[0]) * i) / n, lo[1] + ((hi[1] - lo[1]) * j) / n, zz]);
        if (!p) continue;
        l = Math.min(l, p[0]);
        r = Math.max(r, p[0]);
        t = Math.min(t, p[1]);
        b = Math.max(b, p[1]);
      }
  return Number.isFinite(l) ? { l, t, r, b } : null;
}

/** 電車の先頭の車両の範囲の箱（先頭の面から先頭の車両の長さ LOCO_LEN m 奥まで。脇の電車は奥へ続く横腹も入る） */
export const LOCO_LEN = 8;
export function trainBox(v: MiageView, W: number, H: number, line: Line4): Box | null {
  const x = MIAGE.TRAIN_X[line];
  return boxOnScreen(v, W, H, [x - MIAGE.TRAIN_HALF_W, MIAGE.TRAIN_BOTTOM, MIAGE.NOSE_Z - LOCO_LEN], [x + MIAGE.TRAIN_HALF_W, MIAGE.TRAIN_TOP, MIAGE.NOSE_Z]);
}
/** 先頭の面だけの箱 */
export function noseBox(v: MiageView, W: number, H: number, line: Line4): Box | null {
  const x = MIAGE.TRAIN_X[line];
  return boxOnScreen(v, W, H, [x - MIAGE.TRAIN_HALF_W, MIAGE.TRAIN_BOTTOM, MIAGE.NOSE_Z], [x + MIAGE.TRAIN_HALF_W, MIAGE.TRAIN_TOP, MIAGE.NOSE_Z]);
}

/** 発車案内を吊る所の横の位置。
 *  tsuri=1 は電車1本に1台で、その電車のすぐ横のホームの、その電車の側の半分に吊る（メディアは島のホームの左半分、チケットとYouTube は真ん中のホームの左右の半分、SNS は島のホームの右半分）。
 *  tsuri=2 はホーム1つに1台で、島のホーム（1・2番線のあいだ、3・4番線のあいだ）に吊る */
export function hangX(tsuri: 1 | 2): { key: string; x: number; lines: Line4[] }[] {
  const [a, b] = MIAGE.ISLAND_X;
  if (tsuri === 2)
    return [
      { key: "p12", x: a, lines: ["media", "fc"] },
      { key: "p34", x: b, lines: ["youtube", "sns"] },
    ];
  return [
    { key: "media", x: a - 0.8, lines: ["media"] },
    { key: "fc", x: -1.6, lines: ["fc"] },
    { key: "youtube", x: 1.6, lines: ["youtube"] },
    { key: "sns", x: b + 0.8, lines: ["sns"] },
  ];
}

/** 中央の電車の先頭の下の端が、吹き出しの上 bottomPx に来る上下の位置（MiageTune.focusY）。曲げの中心の近くはほぼまっすぐなので、3回で決まる */
export function fitFocusY(W: number, H: number, f: number, bottomPx: number, tune: MiageTune = MIAGE_TUNE): number {
  let fy = tune.focusY;
  const x = focusX(f);
  for (let i = 0; i < 3; i++) {
    const v = miageView(W, H, f, { ...tune, focusY: fy });
    const b = boxOnScreen(v, W, H, [x - MIAGE.TRAIN_HALF_W, MIAGE.TRAIN_BOTTOM, MIAGE.NOSE_Z], [x + MIAGE.TRAIN_HALF_W, MIAGE.TRAIN_TOP, MIAGE.NOSE_Z], 2);
    if (!b) break;
    fy = Math.min(0.85, Math.max(0.3, fy + (bottomPx - b.b) / H));
  }
  return fy;
}

/** 吊る所の点（画面の px） */
export function hangPoint(v: MiageView, W: number, H: number, x: number, hangY: number = MIAGE_TUNE.hangY): [number, number] | null {
  return toScreen(v, W, H, [x, hangY, MIAGE.HANG_Z]);
}
