// 1曲ぶんの進行と採点。決まった刻みで進め、操作の記録から同じ場面を何度でも作り直せるようにする(見返し用)。
import { ARM_FWD, MEMBER_HOME_X, SONG_LEN } from "./model.ts";
import type { Placed, Spot, Venue } from "./model.ts";
import { aimAt, crowdOccs, dollOccs, evalView, focusCover, hitOccs, occOfBody, oshiPoints } from "./view.ts";
import { bodyOfPlayer } from "./body.ts";
import type { CamPose, Occ, ViewEval } from "./view.ts";

export const TICK = 1 / 30;
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 5;
/** 腕の高さのつまみがこれより下なら「膝を曲げる」 */
export const KNEE_ZONE = 0.12;
/** これより上は「上げすぎ」 */
export const HIGH_ZONE = 0.85;
export const DEFAULT_RAISE = 0.6;
export const KNEE_DROP = 0.22;
export const HALF_STEP = 0.25;
const SHAKE_RAD = (5 * Math.PI) / 180;

export interface Input { yaw: number; pitch: number; zoom: number; raise: number; step: number }

export interface RunSetup {
  venue: Venue;
  /** 自分以外の全員(入場が終わった後の並び) */
  placed: Placed[];
  spot: Spot;
  /** 自分の身長(m) */
  h: number;
  oshi: number;
  /** 使っているスマホのカメラ(なければ機種がわからない時の目安) */
  lens?: Lens;
}

/** カメラ(スマホ)の高さ。床から */
export function camHeight(h: number, raise: number): number {
  // ふつうの構え(DEFAULT_RAISE)は顔の前(目の少し下)。上げると頭の上へ、下げると胸の前へ
  const low = h - 0.32, mid = h - 0.06, top = h * 1.17 + 0.04;
  if (raise < KNEE_ZONE) return low - KNEE_DROP;
  if (raise <= DEFAULT_RAISE) return low + ((mid - low) * (raise - KNEE_ZONE)) / (DEFAULT_RAISE - KNEE_ZONE);
  return mid + ((top - mid) * (raise - DEFAULT_RAISE)) / (1 - DEFAULT_RAISE);
}
export function camPos(setup: RunSetup, raise: number, step: number) {
  return { x: setup.spot.x + step * HALF_STEP, y: setup.spot.floorY + camHeight(setup.h, raise), z: setup.spot.z };
}
/** 自分の体(真後ろの人から見た時の邪魔になる形) */
export function playerOcc(setup: RunSetup, raise: number, step: number): Occ {
  const knee = raise < KNEE_ZONE;
  const x = setup.spot.x + step * HALF_STEP;
  // 膝を曲げた時は体ごと下がる(足元を床より下に置く形で表す)
  const drop = knee ? KNEE_DROP : 0;
  const body = bodyOfPlayer(setup.h, camHeight(setup.h, raise) + drop);
  return occOfBody(body, x, setup.spot.floorY - drop, setup.spot.z);
}
/**
 * 真後ろの人が立つ場所。「後ろ」は、推しの基準の立ち位置を向いて立った時の背中側に半歩。
 * (観客は推しのほうを向いて立つので、同じ推しを見ている人にとっての真ん前が自分になる)
 */
export function behindPos(setup: RunSetup): { x: number; z: number } {
  const s = setup.spot;
  const dx = s.x - MEMBER_HOME_X[setup.oshi], dz = s.z + 1.5;
  const len = Math.hypot(dx, dz) || 1;
  return { x: s.x + (dx / len) * 0.5, z: s.z + (dz / len) * 0.5 };
}
export const BEHIND_H = 1.5;
/** 真後ろの150cmの人のカメラ(ふつうの高さで構えて、推しにまっすぐ向けている) */
export function behindPose(setup: RunSetup, t: number): CamPose {
  const b = behindPos(setup);
  const cam = { x: b.x, y: setup.spot.floorY + camHeight(BEHIND_H, DEFAULT_RAISE), z: b.z };
  const pts = oshiPoints(setup.venue, setup.oshi, t);
  const a = aimAt(cam, pts.body[2]);
  return { ...cam, yaw: a.yaw, pitch: a.pitch, zoom: 1.5 };
}
/** 真後ろの人の場所に元からいる観客(その人と入れ替えて見る) */
export function behindSkipSpot(setup: RunSetup): number {
  const b = behindPos(setup);
  for (const p of setup.placed) if (Math.abs(p.x - b.x) < 0.3 && Math.abs(p.z - b.z) < 0.3 && p.floorY === setup.spot.floorY) return p.spotId;
  return -1;
}
/** すぐ後ろに人がいるか(腕を上げすぎた時に怒られるかどうか) */
export function someoneBehind(setup: RunSetup): boolean {
  const s = setup.spot;
  return setup.placed.some((p) => p.floorY === s.floorY && Math.abs(p.x - s.x) < 0.45 && p.z > s.z + 0.2 && p.z < s.z + 1.2);
}

export interface RunState {
  t: number;
  kneeTotal: number;
  kneeStreak: number;
  highStreak: number;
  angry: number;
  focusNear: number;
  /** 点数の元(見えていた量×時間) */
  sum: number;
  /** 真後ろの人の見え具合の合計(監査用。点数にも画面にも混ぜない) */
  behindSum: number;
  /** 真後ろの人の点のうち、自分の体・腕で隠した量の合計(監査用) */
  behindBlockedByMe: number;
  time: number;
}
export function newRun(): RunState {
  return { t: 0, kneeTotal: 0, kneeStreak: 0, highStreak: 0, angry: 0, focusNear: 0, sum: 0, behindSum: 0, behindBlockedByMe: 0, time: 0 };
}

export interface Frame {
  pose: CamPose;
  /** ブレの強さ 0〜1 */
  shake: number;
  angry: boolean;
  knee: boolean;
  /** ピントが手前に取られている度合い 0〜1 */
  focusNear: number;
  /** 画質の荒れ 0〜1 */
  grain: number;
  ev: ViewEval;
  /** この刻みで点数に入った量 0〜1 */
  gain: number;
}

/** スマホのカメラ。stops = 画質が落ちない倍率(1倍を含む)、max = 寄れる最大の倍率 */
export interface Lens { stops: number[]; max: number }
/** 機種がわからない時(今までと同じ。1倍のカメラで5倍まで) */
export const DEFAULT_LENS: Lens = { stops: [1], max: ZOOM_MAX };
/** その倍率が、画質が落ちない倍率から何倍デジタルで寄っているか */
export function digitalOf(zoom: number, lens: Lens = DEFAULT_LENS): number {
  let s = 1;
  for (const x of lens.stops) if (x <= zoom + 1e-6 && x > s) s = x;
  return zoom / s;
}
export function zoomQuality(zoom: number, lens: Lens = DEFAULT_LENS): number {
  const d = digitalOf(zoom, lens);
  return d <= 3 ? 1 : Math.max(0.7, 1 - (0.3 * (d - 3)) / 2);
}
export function sizeQuality(size: number): number { return Math.min(1, Math.max(0.4, size / 0.1)); }
export function grainOf(zoom: number, lens: Lens = DEFAULT_LENS): number { return Math.min(1, Math.max(0, (digitalOf(zoom, lens) - 2) / 3)); }

function wobble(t: number, k: number): number {
  return (Math.sin(t * 23.1 + k) + Math.sin(t * 37.7 + k * 2.3) + Math.sin(t * 11.3 + k * 4.1)) / 3;
}

/** 1刻み進める。st を書き換えて、その刻みの画面の情報を返す */
export function stepRun(setup: RunSetup, st: RunState, input: Input, behind: boolean, behindSkip: number, dt = TICK): Frame {
  const t = st.t;
  const knee = input.raise < KNEE_ZONE;
  if (knee) { st.kneeTotal += dt; st.kneeStreak += dt; } else st.kneeStreak = 0;
  // 後ろに人がいればその人に止められて、いなくても伸ばしきった腕が続かずにブレる
  void behind;
  const high = input.raise > HIGH_ZONE;
  st.highStreak = high ? st.highStreak + dt : 0;
  if (st.highStreak > 1) st.angry = Math.min(1, st.angry + dt * 3);
  else st.angry = Math.max(0, st.angry - dt * 1.5);
  const kneeAmp = knee ? Math.min(0.45, 0.12 + st.kneeStreak * 0.05) : 0;
  const shake = Math.max(st.angry, kneeAmp);

  const c = camPos(setup, input.raise, input.step);
  const lens = setup.lens ?? DEFAULT_LENS;
  const zoom = Math.min(lens.max, Math.max(ZOOM_MIN, input.zoom));
  const pose: CamPose = {
    ...c,
    yaw: input.yaw + shake * SHAKE_RAD * wobble(t, 0.7),
    pitch: input.pitch + shake * SHAKE_RAD * wobble(t, 2.9),
    zoom,
  };
  const occs = crowdOccs(setup.placed, t);
  const pts = oshiPoints(setup.venue, setup.oshi, t);
  const dolls = dollOccs(setup.venue, t, setup.oshi);
  const ev = evalView(setup.venue, pose, pts, occs, dolls);
  const near = focusCover(pose, occs) >= 0.5 ? 1 : 0;
  st.focusNear += (near - st.focusNear) * Math.min(1, dt * 4);
  const quality = (1 - 0.5 * shake) * (st.focusNear > 0.5 ? 0.4 : 1) * zoomQuality(zoom, lens) * sizeQuality(ev.size);
  const gain = (0.5 * ev.face + 0.5 * ev.body) * quality;
  st.sum += gain * dt;

  // 真後ろの150cmの人の見え具合
  const bp = behindPose(setup, t);
  const bOccs = behindSkip >= 0 ? crowdOccs(setup.placed, t, behindSkip) : occs;
  const me = playerOcc(setup, input.raise, input.step);
  const withMe = evalView(setup.venue, bp, pts, [...bOccs, me], dolls);
  st.behindSum += (0.5 * withMe.face + 0.5 * withMe.body) * dt;
  const bc = { x: bp.x, y: bp.y, z: bp.z };
  let mine = 0;
  for (const p of [...pts.face, ...pts.body]) if (hitOccs(bc, p, [me])) mine++;
  st.behindBlockedByMe += (mine / 6) * dt;

  st.t += dt;
  st.time += dt;
  return { pose, shake, angry: st.angry > 0.05, knee, focusNear: st.focusNear, grain: grainOf(zoom, lens), ev, gain };
}

export function finished(st: RunState): boolean { return st.t >= SONG_LEN - 1e-6; }
/** 自己満足度(0〜100)。膝を曲げた時間だけ上がる。点数には混ぜない */
export function selfSatisfaction(st: RunState): number { return Math.round((100 * st.kneeTotal) / SONG_LEN); }
export { ARM_FWD };
