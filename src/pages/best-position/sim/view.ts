// 見え方の計算。カメラの位置から推しの顔と上半身の数点へ線を引き、
// 途中で観客の頭・体・上げた腕・機材・ほかの人形に当たるかを見る。
// 点数・「取れたはずの最良」・答え合わせの色地図・真後ろの人の見え具合は、全部ここを通す。
import {
  ARM_FWD, ARM_R, HEAD_R, PHONE_H, PHONE_R, MEMBERS, MEMBER_HEIGHT, SHOULDER_DROP, TORSO_B,
  memberPos, shoulderHalf,
} from "./model.ts";
import type { Box, Placed, Venue } from "./model.ts";
import { bodyOfPerson, primsOf } from "./body.ts";
import type { Body, Prims } from "./body.ts";

/** 邪魔になる人ひとりぶんの形 */
export interface Occ {
  x: number; z: number;
  /** 立っている床の高さ */
  y0: number;
  /** 頭のてっぺんの高さ */
  top: number;
  /** 肩幅の半分 */
  a: number;
  armX: number;
  /** 上げた腕(スマホ)のてっぺんの高さ。上げていなければ 0 */
  armTop: number;
  /** 観客と自分は、人型の素材に合わせた部品で当たりを見る(ステージ上の人形には無い) */
  prims?: Prims;
  /** 絵を描く係が読む、体の作り(関節の位置など) */
  body?: Body;
}

export interface CamPose { x: number; y: number; z: number; yaw: number; pitch: number; zoom: number }
export interface P3 { x: number; y: number; z: number }

/** 等倍の時の縦の画角の半分の tan(スマホの広角を縦に持った時。35mm換算26mm相当)【仮】 */
export const TAN_V = 0.692;
export const ASPECT = 9 / 16;

/** 体から、当たりを見る形を作る(x,z=立っている場所、y0=足元の高さ) */
export function occOfBody(body: Body, x: number, y0: number, z: number): Occ {
  return {
    x, z, y0, top: y0 + body.h, a: shoulderHalf(body.sex === "female"),
    armX: x + (body.phone ? body.phone.x : 0), armTop: body.phone ? y0 + body.phone.y : 0,
    prims: primsOf(body, x, y0, z), body,
  };
}
const occCache = new WeakMap<Placed, Occ>();
/** 観客1人ぶん。構えは曲の間じゅう変わらないので、同じ人の分は使い回す */
export function personOcc(p: Placed, t: number): Occ {
  void t;
  let o = occCache.get(p);
  if (!o) { o = occOfBody(bodyOfPerson(p), p.x, p.floorY, p.z); occCache.set(p, o); }
  return o;
}
export function crowdOccs(placed: Placed[], t: number, skipSpotId = -1): Occ[] {
  const out: Occ[] = [];
  for (const p of placed) if (p.spotId !== skipSpotId) out.push(personOcc(p, t));
  return out;
}
export function dollOccs(venue: Venue, t: number, except: number): Occ[] {
  const out: Occ[] = [];
  for (let m = 0; m < MEMBERS; m++) {
    if (m === except) continue;
    const q = memberPos(m, t);
    out.push({ x: q.x, z: q.z, y0: venue.stageH, top: venue.stageH + MEMBER_HEIGHT[m], a: 0.19, armX: q.x, armTop: 0 });
  }
  return out;
}

export interface OshiPoints { face: P3[]; body: P3[]; legs: P3[] }
export function oshiPoints(venue: Venue, m: number, t: number): OshiPoints {
  const q = memberPos(m, t);
  const top = venue.stageH + MEMBER_HEIGHT[m];
  return {
    face: [{ x: q.x, y: top - 0.07, z: q.z }, { x: q.x, y: top - 0.16, z: q.z }],
    body: [
      { x: q.x - 0.15, y: top - 0.32, z: q.z }, { x: q.x + 0.15, y: top - 0.32, z: q.z },
      { x: q.x, y: top - 0.42, z: q.z }, { x: q.x, y: top - 0.62, z: q.z },
    ],
    legs: [{ x: q.x, y: venue.stageH + 0.45, z: q.z }],
  };
}

// 線(o→o+d、0<s<1)が、縦に立った楕円の柱(中心 cx,cz・半径 a,b・高さ yLo〜yHi)に当たるか
function hitCyl(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number,
  cx: number, cz: number, a: number, b: number, yLo: number, yHi: number): boolean {
  const px = (ox - cx) / a, pz = (oz - cz) / b, ex = dx / a, ez = dz / b;
  const A = ex * ex + ez * ez;
  if (A < 1e-12) return false;
  const B = 2 * (px * ex + pz * ez);
  const C = px * px + pz * pz - 1;
  const disc = B * B - 4 * A * C;
  if (disc < 0) return false;
  const sq = Math.sqrt(disc);
  let s1 = (-B - sq) / (2 * A), s2 = (-B + sq) / (2 * A);
  if (s1 < 0.002) s1 = 0.002;
  if (s2 > 0.998) s2 = 0.998;
  if (s1 > s2) return false;
  const ya = oy + dy * s1, yb = oy + dy * s2;
  const lo = ya < yb ? ya : yb, hi = ya < yb ? yb : ya;
  return hi >= yLo && lo <= yHi;
}
function hitSphere(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number,
  cx: number, cy: number, cz: number, r: number): boolean {
  const len2 = dx * dx + dy * dy + dz * dz;
  let s = ((cx - ox) * dx + (cy - oy) * dy + (cz - oz) * dz) / len2;
  if (s < 0.002) s = 0.002; else if (s > 0.998) s = 0.998;
  const qx = ox + dx * s - cx, qy = oy + dy * s - cy, qz = oz + dz * s - cz;
  return qx * qx + qy * qy + qz * qz < r * r;
}
// 線が、楕円の玉(中心 c・半径 r)に当たるか
function hitEll(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number,
  cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): boolean {
  return hitSphere(ox / rx, oy / ry, oz / rz, dx / rx, dy / ry, dz / rz, cx / rx, cy / ry, cz / rz, 1);
}
// 線が、両端の丸い棒(a→b・太さ r)に当たるか(2本の線分のいちばん近い所の距離で見る)
function hitCap(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number,
  ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number): boolean {
  const ex = bx - ax, ey = by - ay, ez = bz - az;
  const wx = ox - ax, wy = oy - ay, wz = oz - az;
  const A = dx * dx + dy * dy + dz * dz, B = dx * ex + dy * ey + dz * ez, C = ex * ex + ey * ey + ez * ez;
  const D = dx * wx + dy * wy + dz * wz, E = ex * wx + ey * wy + ez * wz;
  const den = A * C - B * B;
  let s = den > 1e-12 ? (B * E - C * D) / den : 0;
  if (s < 0.002) s = 0.002; else if (s > 0.998) s = 0.998;
  let u = C > 1e-12 ? (B * s + E) / C : 0;
  if (u < 0) u = 0; else if (u > 1) u = 1;
  s = (B * u - D) / A;
  if (s < 0.002) s = 0.002; else if (s > 0.998) s = 0.998;
  const qx = wx + dx * s - ex * u, qy = wy + dy * s - ey * u, qz = wz + dz * s - ez * u;
  return qx * qx + qy * qy + qz * qz < r * r;
}
function hitPrims(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, p: Prims): 0 | 1 | 2 {
  const e = p.ell, c = p.cyl, k = p.cap;
  for (let i = 0; i < e.length; i += 6) if (hitEll(ox, oy, oz, dx, dy, dz, e[i], e[i + 1], e[i + 2], e[i + 3], e[i + 4], e[i + 5])) return 1;
  for (let i = 0; i < c.length; i += 6) if (hitCyl(ox, oy, oz, dx, dy, dz, c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4], c[i + 5])) return 1;
  for (let i = 0; i < k.length; i += 8) if (hitCap(ox, oy, oz, dx, dy, dz, k[i], k[i + 1], k[i + 2], k[i + 3], k[i + 4], k[i + 5], k[i + 6])) return k[i + 7] as 1 | 2;
  const f = p.phone;
  if (f && hitCyl(ox, oy, oz, dx, dy, dz, f[0], f[1], f[2], f[3], f[4], f[5])) return 2;
  return 0;
}
function hitBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, b: Box): boolean {
  let t0 = 0.002, t1 = 0.998;
  const o = [ox, oy, oz], d = [dx, dy, dz], lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return false; continue; }
    let a = (lo[i] - o[i]) / d[i], c = (hi[i] - o[i]) / d[i];
    if (a > c) { const w = a; a = c; c = w; }
    if (a > t0) t0 = a;
    if (c < t1) t1 = c;
    if (t0 > t1) return false;
  }
  return true;
}

/** 当たった物の種類。0=何にも当たらない 1=頭・体 2=上げた腕 3=機材・ステージ */
export function hitOccs(o: P3, t: P3, occs: Occ[]): 0 | 1 | 2 {
  const dx = t.x - o.x, dy = t.y - o.y, dz = t.z - o.z;
  const l2 = dx * dx + dz * dz;
  for (let i = 0; i < occs.length; i++) {
    const c = occs[i];
    // 手早い足切り(上から見て線から遠い人は飛ばす)
    const s = l2 > 1e-9 ? ((c.x - o.x) * dx + (c.z - o.z) * dz) / l2 : 0;
    if (s < -0.1 || s > 1.1) continue;
    const lx = o.x + dx * s - c.x, lz = o.z + dz * s - c.z;
    if (lx * lx + lz * lz > 0.25) continue;
    if (c.prims) {
      const h = hitPrims(o.x, o.y, o.z, dx, dy, dz, c.prims);
      if (h) return h;
      continue;
    }
    if (hitSphere(o.x, o.y, o.z, dx, dy, dz, c.x, c.top - HEAD_R, c.z, HEAD_R)) return 1;
    if (hitCyl(o.x, o.y, o.z, dx, dy, dz, c.x, c.z, c.a, TORSO_B, c.y0, c.top - SHOULDER_DROP)) return 1;
    if (c.armTop > 0 && (hitCyl(o.x, o.y, o.z, dx, dy, dz, c.armX, c.z - ARM_FWD, ARM_R, ARM_R, c.top - SHOULDER_DROP, c.armTop)
      || hitCyl(o.x, o.y, o.z, dx, dy, dz, c.armX, c.z - ARM_FWD, PHONE_R, 0.02, c.armTop - PHONE_H, c.armTop))) return 2;
  }
  return 0;
}
export function hitBoxes(o: P3, t: P3, boxes: Box[]): boolean {
  const dx = t.x - o.x, dy = t.y - o.y, dz = t.z - o.z;
  for (const b of boxes) if (hitBox(o.x, o.y, o.z, dx, dy, dz, b)) return true;
  return false;
}

/** 点が画面のどこに映るか。xn・yn は画面の中心が 0、端が ±1。depth<=0 は後ろ */
export function project(pose: CamPose, p: P3): { xn: number; yn: number; depth: number } {
  const sy = Math.sin(pose.yaw), cy = Math.cos(pose.yaw), sp = Math.sin(pose.pitch), cp = Math.cos(pose.pitch);
  const vx = p.x - pose.x, vy = p.y - pose.y, vz = p.z - pose.z;
  const depth = vx * sy * cp + vy * sp - vz * cy * cp;
  const rx = vx * cy + vz * sy;
  const uy = -vx * sy * sp + vy * cp + vz * cy * sp;
  const tv = TAN_V / pose.zoom;
  return { xn: rx / (depth * tv * ASPECT), yn: uy / (depth * tv), depth };
}
export function rayDir(pose: CamPose, xn: number, yn: number): P3 {
  const sy = Math.sin(pose.yaw), cy = Math.cos(pose.yaw), sp = Math.sin(pose.pitch), cp = Math.cos(pose.pitch);
  const tv = TAN_V / pose.zoom, a = xn * tv * ASPECT, b = yn * tv;
  return { x: sy * cp + cy * a - sy * sp * b, y: sp + cp * b, z: -cy * cp + sy * a + cy * sp * b };
}

/** その点へカメラをまっすぐ向ける向き */
export function aimAt(cam: P3, p: P3): { yaw: number; pitch: number } {
  const vx = p.x - cam.x, vy = p.y - cam.y, vz = p.z - cam.z;
  return { yaw: Math.atan2(vx, -vz), pitch: Math.atan2(vy, Math.hypot(vx, vz)) };
}

export interface ViewEval {
  /** 顔の点のうち、画面に入っていて隠れていない割合 */
  face: number;
  /** 上半身の点のうち同じ割合 */
  body: number;
  legs: number;
  /** 上半身が画面の縦に占める割合 */
  size: number;
  /** 邪魔の内訳(点の数)。観客の頭・体／上げた腕／機材／ほかの人形／画面の外 */
  byHead: number; byArm: number; byBox: number; byDoll: number; outFrame: number;
}

export function evalView(venue: Venue, pose: CamPose, pts: OshiPoints, occs: Occ[], dolls: Occ[]): ViewEval {
  const ev: ViewEval = { face: 0, body: 0, legs: 0, size: 0, byHead: 0, byArm: 0, byBox: 0, byDoll: 0, outFrame: 0 };
  const cam = { x: pose.x, y: pose.y, z: pose.z };
  const test = (p: P3): boolean => {
    const pr = project(pose, p);
    if (pr.depth <= 0 || Math.abs(pr.xn) > 1 || Math.abs(pr.yn) > 1) { ev.outFrame++; return false; }
    const h = hitOccs(cam, p, occs);
    if (h === 1) { ev.byHead++; return false; }
    if (h === 2) { ev.byArm++; return false; }
    if (hitBoxes(cam, p, venue.boxes)) { ev.byBox++; return false; }
    if (hitOccs(cam, p, dolls)) { ev.byDoll++; return false; }
    return true;
  };
  for (const p of pts.face) if (test(p)) ev.face += 1 / pts.face.length;
  for (const p of pts.body) if (test(p)) ev.body += 1 / pts.body.length;
  const keep = { ...ev };
  for (const p of pts.legs) if (test(p)) ev.legs += 1 / pts.legs.length;
  // 足の点は内訳に数えない
  ev.byHead = keep.byHead; ev.byArm = keep.byArm; ev.byBox = keep.byBox; ev.byDoll = keep.byDoll; ev.outFrame = keep.outFrame;
  const a = project(pose, pts.face[0]), b = project(pose, pts.body[3]);
  ev.size = a.depth > 0 && b.depth > 0 ? Math.abs(a.yn - b.yn) / 2 : 0;
  return ev;
}

/**
 * 確認用。画面を W×H の画素に分け、画素ごとに「計算の上で観客に当たるか」を返す(1=当たる)。行は画面の下から上の順。
 * 絵(stage3d の crowdMask)と突き合わせる。
 */
export function calcMask(pose: CamPose, occs: Occ[], W: number, H: number): Uint8Array {
  const cam = { x: pose.x, y: pose.y, z: pose.z };
  const out = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const d = rayDir(pose, ((i + 0.5) / W) * 2 - 1, ((j + 0.5) / H) * 2 - 1);
    const len = Math.hypot(d.x, d.y, d.z), reach = 60;
    if (hitOccs(cam, { x: cam.x + (d.x / len) * reach, y: cam.y + (d.y / len) * reach, z: cam.z + (d.z / len) * reach }, occs)) out[j * W + i] = 1;
  }
  return out;
}

/** 画面の指定の範囲を格子で見て、手前の観客(near メートル以内。0 なら全部)で埋まっている割合を返す */
export function coverBy(pose: CamPose, occs: Occ[], x0: number, x1: number, y0: number, y1: number, nx: number, ny: number, near: number): number {
  const cam = { x: pose.x, y: pose.y, z: pose.z };
  const list = near > 0 ? occs.filter((c) => (c.x - cam.x) ** 2 + (c.z - cam.z) ** 2 < (near + 0.4) ** 2) : occs;
  const reach = near > 0 ? near : 40;
  let hit = 0;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const d = rayDir(pose, x0 + ((i + 0.5) / nx) * (x1 - x0), y0 + ((j + 0.5) / ny) * (y1 - y0));
      const len = Math.hypot(d.x, d.y, d.z);
      const t = { x: cam.x + (d.x / len) * reach, y: cam.y + (d.y / len) * reach, z: cam.z + (d.z / len) * reach };
      if (hitOccs(cam, t, list)) hit++;
    }
  }
  return hit / (nx * ny);
}
/** ピントを取られるかの判定に使う、画面のまん中あたりが手前の頭で埋まっている割合 */
export function focusCover(pose: CamPose, occs: Occ[]): number {
  return coverBy(pose, occs, -0.3, 0.3, -0.3, 0.3, 5, 5, 1.4);
}
