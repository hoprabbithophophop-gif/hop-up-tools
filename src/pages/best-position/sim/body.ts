// 観客と自分の「体」。配布されている人型の素材(bodyShape.ts の寸法)を、1人ずつの身長・肩幅・髪・構えに合わせる。
// 腕の関節の位置はここだけで決め、絵(stage3d.ts)も見え方の計算(view.ts)も同じ値を読む。
// 大きさは「身長を1」で持ち(y=0 が床、x=その人の右が＋、z=背中側が＋。顔は −z=ステージ側)、使う時に身長を掛ける。
import { BODY_MODELS, BODY_SHAPE } from "./bodyShape.ts";
import type { BodyShape } from "./bodyShape.ts";
import { armTopOf, hash01 } from "./model.ts";
import type { Person } from "./model.ts";

export type Sex = "female" | "male";
/** 体の種類(bodyShape.ts の BODY_MODELS の id) */
export type ModelId = string;
/** 観客の体の種類の出やすさ【仮】。LowPoly Posed Humans(female/male。髪型4種ずつ)と、Ultimate Modular の普段着の人 */
const MODEL_WEIGHT: Record<string, number> = { female: 0.4, womanA: 0.3, womanB: 0.3, male: 0.3, business: 0.2, casual: 0.25, hoodie: 0.25 };
/** 素材ごとの横幅の倍率【仮】(素材の男性は肩が広めに作られているので詰める) */
const MODEL_WIDTH: Record<string, number> = { male: 0.92 };

/** スマホの大きさ(m)。縦に持つ */
export const PHONE_W = 0.075;
export const PHONE_H = 0.16;
/** 構えたスマホが体の中心からどれだけステージ側にあるか(m)。顔の前 */
export const PHONE_FWD = 0.28;
/** 手の中心から指先までの長さ(身長を1として) */
const HAND_LEN = 0.05;
/** 手の当たりの玉の半径(身長を1として。手のひらの幅の半分より少し小さい)【仮】 */
const HAND_R = 0.024;

export interface Body {
  sex: Sex;
  /** 体の種類 */
  model: ModelId;
  /** 身長(m) */
  h: number;
  /** 横幅の倍率(肩幅のばらつき) */
  wk: number;
  /** 髪型(0〜3) */
  hair: number;
  /** 髪のかたまりの大きさの倍率 */
  hairK: number;
  /** 見た目の色を決める種(0〜1) */
  tone: number;
  /** 関節の位置(身長を1として)。左の 肩・ひじ・手、右の 肩・ひじ・手 の順に x,y,z */
  uj: number[];
  /** 腕を上げているか(左・右)。上げていない腕は体の一部として数える */
  up: [boolean, boolean];
  /** スマホの位置(体の中心・床からの m)。x=横、y=てっぺん、z=前後。持っていなければ null */
  phone: { x: number; y: number; z: number } | null;
}

function shapeOf(model: ModelId): BodyShape { return BODY_SHAPE[model]; }

/** 素材のままの腕(下ろした形)の関節 */
function restJoints(model: ModelId): number[] {
  const j = shapeOf(model).joints;
  return [...j.SL, ...j.EL, ...j.HL, ...j.SR, ...j.ER, ...j.HR];
}

/**
 * 片腕を、手が target(身長を1とした座標)に来るように曲げる。届かなければ伸ばしきった形。
 * ひじは下と外側へ逃がす(スマホを顔の前に構えた時の形)。uj の o 番目から 肩・ひじ・手 を書き換える。
 */
function bendArm(uj: number[], o: number, side: -1 | 1, tx: number, ty: number, tz: number) {
  const sx = uj[o], sy = uj[o + 1], sz = uj[o + 2];
  const l1 = Math.hypot(uj[o + 3] - sx, uj[o + 4] - sy, uj[o + 5] - sz);
  const l2 = Math.hypot(uj[o + 6] - uj[o + 3], uj[o + 7] - uj[o + 4], uj[o + 8] - uj[o + 5]);
  let dx = tx - sx, dy = ty - sy, dz = tz - sz;
  let d = Math.hypot(dx, dy, dz) || 1e-6;
  const dMax = (l1 + l2) * 0.995, dMin = Math.abs(l1 - l2) + 0.004;
  const dd = Math.min(dMax, Math.max(dMin, d));
  dx /= d; dy /= d; dz /= d; d = dd;
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const hgt = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  // ひじを逃がす向き(外・下・少し後ろ)から、腕の向きの成分を抜く
  let px = side * 0.3, py = -1, pz = 0.2;
  const k = px * dx + py * dy + pz * dz;
  px -= k * dx; py -= k * dy; pz -= k * dz;
  const pl = Math.hypot(px, py, pz) || 1;
  uj[o + 3] = sx + dx * a + (px / pl) * hgt;
  uj[o + 4] = sy + dy * a + (py / pl) * hgt;
  uj[o + 5] = sz + dz * a + (pz / pl) * hgt;
  uj[o + 6] = sx + dx * d; uj[o + 7] = sy + dy * d; uj[o + 8] = sz + dz * d;
}

/** スマホを両手で持って、てっぺんが phoneTop(m。床から)に来るように構えた体 */
function holdPhone(b: Body, phoneX: number, phoneTop: number) {
  const { h, wk } = b;
  const gy = (phoneTop - PHONE_H * 0.72) / h, gz = (-PHONE_FWD + 0.025) / h;
  // 手はスマホの左右の縁の外に置く(指が前腕の向きに伸びるので、内に寄せすぎると左右の手が交差する)
  bendArm(b.uj, 0, -1, (phoneX - PHONE_W / 2 - 0.03) / (h * wk), gy, gz);
  bendArm(b.uj, 9, 1, (phoneX + PHONE_W / 2 + 0.03) / (h * wk), gy, gz);
  b.up = [true, true];
  b.phone = { x: phoneX, y: phoneTop, z: -PHONE_FWD };
}

/** 片腕をまっすぐ上に伸ばしてスマホを持つ(垂直の腕) */
function holdHigh(b: Body, side: -1 | 1) {
  const o = side < 0 ? 0 : 9;
  bendArm(b.uj, o, side, b.uj[o] * 1.05, 2, b.uj[o + 2] - 0.02);
  b.up = [side < 0, side > 0];
  b.phone = { x: b.uj[o + 6] * b.h * b.wk, y: b.uj[o + 7] * b.h + PHONE_H * 0.72, z: b.uj[o + 8] * b.h - 0.02 };
}

function baseBody(model: ModelId, h: number, wk: number, hair: number, hairK: number, tone: number): Body {
  const m = BODY_MODELS.find((x) => x.id === model)!;
  // 髪が体に付いている素材は髪型を選ばず、髪のかたまりも素材のまま
  const own = m.ownHair;
  const b: Body = { sex: m.sex, model, h, wk: wk * (MODEL_WIDTH[model] ?? 1), hair: own ? 0 : hair, hairK: own ? 1 : hairK, tone, uj: restJoints(model), up: [false, false], phone: null };
  // 両腕を横に伸ばした形の素材は、腕を体の横に下ろした形にしておく(スマホを構える人は、この後で構えの形に曲げ直す)
  if (own) {
    const u = b.uj;
    bendArm(u, 0, -1, u[0] * 1.45, 0.47, u[2] + 0.012);
    bendArm(u, 9, 1, u[9] * 1.45, 0.47, u[11] + 0.012);
  }
  return b;
}

/** 性別ごとに、出やすさに合わせて体の種類を選ぶ(r は 0〜1) */
function pickModel(sex: Sex, r: number): ModelId {
  const list = BODY_MODELS.filter((m) => m.sex === sex);
  const total = list.reduce((a, m) => a + (MODEL_WEIGHT[m.id] ?? 0.1), 0);
  let x = r * total;
  for (const m of list) { x -= MODEL_WEIGHT[m.id] ?? 0.1; if (x < 0) return m.id; }
  return list[list.length - 1].id;
}

const cache = new WeakMap<Person, Body>();
/** 観客1人の体。同じ人なら毎回同じ(肩幅・髪は、その人の色の種から決める。並びを作る乱数は増やさない) */
export function bodyOfPerson(p: Person): Body {
  let b = cache.get(p);
  if (b) return b;
  const key = Math.floor(p.tone * 1e6);
  b = baseBody(pickModel(p.female ? "female" : "male", hash01(key, 14)), p.h, 0.93 + 0.14 * hash01(key, 11), Math.floor(hash01(key, 12) * 4) % 4, 0.96 + 0.12 * hash01(key, 13), p.tone);
  if (p.vertical) holdHigh(b, p.armSide < 0 ? -1 : 1);
  else {
    const top = armTopOf(p, 0);
    if (top > 0) holdPhone(b, p.armSide * 0.035, top);
  }
  cache.set(p, b);
  return b;
}

/** 遊ぶ本人の体(真後ろの人の画面に写る)。phoneCenterY はスマホのまん中の高さ(m。自分の足元から) */
export function bodyOfPlayer(h: number, phoneCenterY: number): Body {
  // 体つきは身長で選ぶ【仮】(本人の性別は聞いていない)
  const b = baseBody(h < 1.64 ? "female" : "male", h, 1, h < 1.64 ? 0 : 1, 1, 0.5);
  holdPhone(b, 0.03, phoneCenterY + PHONE_H / 2);
  return b;
}

// ---- 見え方の計算に渡す形 ----

/**
 * 体を、線との当たりを調べやすい部品に直したもの(会場の座標・m)。
 * cyl: 胴と脚の輪切り(楕円の柱) 6つずつ [cx, cz, a, b, yLo, yHi]
 * ell: 頭と髪(楕円の玉) 6つずつ [cx, cy, cz, rx, ry, rz]
 * cap: 腕(両端の丸い棒) 8つずつ [ax, ay, az, bx, by, bz, r, 種類(1=体の一部 2=上げた腕)]
 * phone: スマホ(薄い楕円の柱) [cx, cz, a, b, yLo, yHi]
 */
export interface Prims { cyl: number[]; ell: number[]; cap: number[]; phone: number[] | null }

export function primsOf(b: Body, x: number, y0: number, z: number): Prims {
  const sh = shapeOf(b.model), h = b.h, wx = h * b.wk;
  const cyl: number[] = [], ell: number[] = [], cap: number[] = [];
  for (const bd of sh.bands) cyl.push(x, z + bd[3] * h, bd[2] * wx, bd[4] * h, y0 + bd[0] * h, y0 + bd[1] * h);
  ell.push(x + sh.head.c[0] * wx, y0 + sh.head.c[1] * h, z + sh.head.c[2] * h, sh.head.r[0] * h, sh.head.r[1] * h, sh.head.r[2] * h);
  const hr = sh.hair[b.hair], k = b.hairK, hc = sh.head.c;
  // 髪は頭の中心から hairK 倍にふくらませる
  ell.push(x + (hc[0] + (hr.c[0] - hc[0]) * k) * h, y0 + (hc[1] + (hr.c[1] - hc[1]) * k) * h, z + (hc[2] + (hr.c[2] - hc[2]) * k) * h, hr.r[0] * k * h, hr.r[1] * k * h, hr.r[2] * k * h);
  for (let s = 0; s < 2; s++) {
    const o = s * 9, u = b.uj, kind = b.up[s] ? 2 : 1;
    const P = (i: number) => [x + u[o + i] * wx, y0 + u[o + i + 1] * h, z + u[o + i + 2] * h];
    const S = P(0), E = P(3), H = P(6);
    cap.push(S[0], S[1], S[2], E[0], E[1], E[2], sh.rUp * h, kind);
    cap.push(E[0], E[1], E[2], H[0], H[1], H[2], sh.rLo * h, kind);
    // 手は平たく、向きによって太くも細くも見える。中間の大きさの玉を、手の中心から少し指先寄りに置く
    const fl = Math.hypot(H[0] - E[0], H[1] - E[1], H[2] - E[2]) || 1, hl = (HAND_LEN * 0.5 * h) / fl;
    const hx = H[0] + (H[0] - E[0]) * hl, hy = H[1] + (H[1] - E[1]) * hl, hz = H[2] + (H[2] - E[2]) * hl;
    cap.push(hx, hy, hz, hx, hy, hz, HAND_R * h, kind);
  }
  const ph = b.phone ? [x + b.phone.x, z + b.phone.z, PHONE_W / 2, 0.012, y0 + b.phone.y - PHONE_H, y0 + b.phone.y] : null;
  return { cyl, ell, cap, phone: ph };
}

export { BODY_SHAPE };
