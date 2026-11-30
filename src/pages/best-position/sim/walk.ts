// 入場の動き(自分の目線で並ぶ・歩く)。どこへ歩けるか、どの道を通るかを決める。絵は描かない。
import type { Person, Spot, Venue } from "./model.ts";

export interface P2 { x: number; z: number }

/** 歩く速さ(m/秒)【仮】。混んだ会場の中をゆっくり歩く速さ */
export const WALK_SPEED = 1.3;
/** 前の人が入口を通る間隔(秒)【仮】 */
export const ENTER_GAP = 0.8;
/** 開いた時に、自分の前に並んでいる人の数(これより前の番号は、もう入っている所から始める)【仮】 */
export const QUEUE_SHOW = 8;
/** 列の1人ぶんの間隔(m) */
const QUEUE_PITCH = 0.62;

/** 列の k 番目(0 = 入口のすぐ後ろ)の立つ位置 */
export function queuePos(venue: Venue, k: number): P2 {
  // まっすぐ並ばず、少しだけ左右にずれる
  return { x: venue.gateX + (k % 2 ? 0.06 : -0.05), z: venue.gateZ + 0.45 + k * QUEUE_PITCH };
}

/** 並んでいる時・歩いている時の姿(まだ撮影の前なので、スマホを下ろしている) */
export function phoneDown<T extends Person>(p: T): T {
  return { ...p, vertical: false, films: false, armOff: -9 };
}

/** 道の長さ */
export function pathLen(path: P2[]): number {
  let d = 0;
  for (let i = 1; i < path.length; i++) d += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  return d;
}

/** 道の上で、歩き始めから d(m) 進んだ所 */
export function along(path: P2[], d: number): P2 {
  let left = Math.max(0, d);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= seg && seg > 0) { const k = left / seg; return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }; }
    left -= seg;
  }
  return { ...path[path.length - 1] };
}

/** 先に入った人が、入口から自分の場所まで歩く道(後ろの空いた所を横へ回ってから、前へ詰める) */
export function entrantPath(venue: Venue, spot: Spot): P2[] {
  const behind = Math.min(venue.gateZ - 0.2, spot.z + venue.pitch * 1.1);
  return [{ x: venue.gateX, z: venue.gateZ }, { x: spot.x, z: behind }, { x: spot.x, z: spot.z }];
}

/** 優先エリアの格子で、となりの場所(1列おきに半人ぶんずれた並び) */
function neighbors(venue: Venue, s: Spot): Spot[] {
  const out: Spot[] = [];
  const at = (row: number, col: number) => (row >= 0 && row < venue.rows && col >= 0 && col < venue.cols ? venue.spots[row * venue.cols + col] : null);
  const odd = s.row % 2 === 1;
  for (const [dr, dc] of [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, odd ? 1 : -1], [1, odd ? 1 : -1]]) {
    const n = at(s.row + dr, s.col + dc);
    if (n) out.push(n);
  }
  return out;
}

/**
 * 今いる所から、空いている場所だけを通って target まで歩く道。
 * taken = 人が立っている場所。優先エリアの中どうしの時だけ道を探し、つながっていなければまっすぐ歩く。
 */
export function walkPath(venue: Venue, taken: Set<number>, from: P2, target: Spot): P2[] {
  const straight = [from, { x: target.x, z: target.z }];
  if (target.zone !== "floor") return straight;
  const floor = venue.spots.filter((s) => s.zone === "floor" && !taken.has(s.id));
  // 歩き始める場所: いちばん近い空き(入口の外にいる時は、いちばん後ろの列の空きから)
  let start: Spot | null = null, bd = Infinity;
  for (const s of floor) {
    const d = Math.hypot(s.x - from.x, s.z - from.z);
    if (d < bd) { bd = d; start = s; }
  }
  if (!start) return straight;
  const prev = new Map<number, number>([[start.id, -1]]);
  const q = [start];
  while (q.length) {
    const s = q.shift()!;
    if (s.id === target.id) break;
    for (const n of neighbors(venue, s)) {
      if (taken.has(n.id) || prev.has(n.id)) continue;
      prev.set(n.id, s.id);
      q.push(n);
    }
  }
  if (!prev.has(target.id)) return straight;
  const ids: number[] = [];
  for (let id = target.id; id >= 0; id = prev.get(id)!) ids.push(id);
  ids.reverse();
  const path: P2[] = [from];
  for (const id of ids) path.push({ x: venue.spots[id].x, z: venue.spots[id].z });
  return simplify(path, taken, venue);
}

/** 道の角を減らす(途中の点を飛ばしても人に当たらない所は、まっすぐつなぐ) */
function simplify(path: P2[], taken: Set<number>, venue: Venue): P2[] {
  const people = venue.spots.filter((s) => s.zone === "floor" && taken.has(s.id));
  const clear = (a: P2, b: P2) => {
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    for (const p of people) {
      const t = L > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / (L * L))) : 0;
      if (Math.hypot(a.x + (b.x - a.x) * t - p.x, a.z + (b.z - a.z) * t - p.z) < 0.3) return false;
    }
    return true;
  };
  const out = [path[0]];
  let i = 0;
  while (i < path.length - 1) {
    let j = path.length - 1;
    while (j > i + 1 && !clear(path[i], path[j])) j--;
    out.push(path[j]);
    i = j;
  }
  return out;
}

/** 床の点(x,z)のいちばん近くにある、立てる場所。maxD より遠ければ null */
export function nearestStandable(venue: Venue, selectable: Set<number>, x: number, z: number, zones: Spot["zone"][], maxD: number): Spot | null {
  let best: Spot | null = null, bd = maxD;
  for (const id of selectable) {
    const s = venue.spots[id];
    if (!zones.includes(s.zone)) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
