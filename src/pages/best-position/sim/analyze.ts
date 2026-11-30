// 答え合わせの計算。「その番号・その身長で取れたはずの最良」と、上から見た色地図を作る。
import { SONG_LEN } from "./model.ts";
import type { Placed, Spot, Venue } from "./model.ts";
import { simulateEntry } from "./crowd.ts";
import type { Crowd } from "./crowd.ts";
import { aimAt, crowdOccs, dollOccs, evalView, oshiPoints } from "./view.ts";
import type { CamPose } from "./view.ts";
import { DEFAULT_RAISE, HALF_STEP, HIGH_ZONE, camHeight, sizeQuality } from "./run.ts";

/** 自分がその場所に立てるか(女性限定エリアは選んだ人だけ。選んだ人は優先エリアの中ではそこだけ) */
export function canStand(s: Spot, womenArea: boolean): boolean {
  if (s.zone !== "floor") return true;
  return s.women === womenArea;
}
/**
 * 自分の番で選べる場所。選んだエリアの空きが1つも無い時は、優先エリアのほかの空きも選べる
 * (観客の入場と同じ扱い。どこにも立てない人を作らない)。
 */
export function standable(venue: Venue, freeIds: number[], womenArea: boolean): Spot[] {
  const free = freeIds.map((id) => venue.spots[id]);
  const mine = free.filter((s) => canStand(s, womenArea));
  if (mine.some((s) => s.zone === "floor")) return mine;
  return free;
}

/**
 * その場所・その構え方で、推しにまっすぐ向け続けた時に見える量の平均(0〜1)。
 * 寄り方は荒れない範囲(3倍まで)でいちばん得な倍率を使ったものとして、大きさだけを見る。
 */
export function meanVisible(venue: Venue, placed: Placed[], spot: Spot, h: number, oshi: number,
  raise: number, step: number, samples: number, skipSpotId = -1): number {
  const cam = { x: spot.x + step * HALF_STEP, y: spot.floorY + camHeight(h, raise), z: spot.z };
  let sum = 0;
  for (let i = 0; i < samples; i++) {
    const t = ((i + 0.5) / samples) * SONG_LEN;
    const pts = oshiPoints(venue, oshi, t);
    const a = aimAt(cam, pts.body[2]);
    const pose: CamPose = { ...cam, yaw: a.yaw, pitch: a.pitch, zoom: 3 };
    const ev = evalView(venue, pose, pts, crowdOccs(placed, t, skipSpotId), dollOccs(venue, t, oshi));
    sum += (0.5 * ev.face + 0.5 * ev.body) * sizeQuality(ev.size);
  }
  return sum / samples;
}

export interface BestResult {
  /** 最良の量(0〜1) */
  value: number;
  spotId: number;
  raise: number;
  step: number;
}
const RAISES = [0.4, DEFAULT_RAISE, HIGH_ZONE];
const STEPS = [-1, 0, 1];

/** 1つの場所での最良(構え方を総当たり)。その場所に立った時の、後から入る人の並びも作り直す */
export function bestAtSpot(venue: Venue, crowd: Crowd, playerNo: number, spot: Spot, h: number, oshi: number, samples: number): BestResult {
  const placed = simulateEntry(venue, crowd, playerNo, spot.id).placed;
  let best: BestResult = { value: -1, spotId: spot.id, raise: DEFAULT_RAISE, step: 0 };
  for (const raise of RAISES) for (const step of STEPS) {
    const v = meanVisible(venue, placed, spot, h, oshi, raise, step, samples);
    if (v > best.value) best = { value: v, spotId: spot.id, raise, step };
  }
  return best;
}

const pause = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * その番号・その身長で取れたはずの最良。空いていた場所を粗く全部見てから、上位だけ細かく見直す。
 * 画面を固めないよう、少しずつ進めて合間に息をつく。
 */
export async function findBest(venue: Venue, crowd: Crowd, playerNo: number, h: number, oshi: number, womenArea: boolean,
  onProgress?: (p: number) => void, yieldEvery = 12): Promise<BestResult> {
  const free = standable(venue, simulateEntry(venue, crowd, playerNo, -1).freeAtTurn, womenArea);
  const coarse: { s: Spot; v: number }[] = [];
  for (let i = 0; i < free.length; i++) {
    const s = free[i];
    const placed = simulateEntry(venue, crowd, playerNo, s.id).placed;
    coarse.push({ s, v: meanVisible(venue, placed, s, h, oshi, HIGH_ZONE, 0, 18) });
    if (i % yieldEvery === yieldEvery - 1) { onProgress?.((0.7 * i) / free.length); await pause(); }
  }
  coarse.sort((a, b) => b.v - a.v);
  let best: BestResult = { value: 0, spotId: free.length ? free[0].id : -1, raise: DEFAULT_RAISE, step: 0 };
  const top = coarse.slice(0, 10);
  for (let i = 0; i < top.length; i++) {
    const b = bestAtSpot(venue, crowd, playerNo, top[i].s, h, oshi, 60);
    if (b.value > best.value) best = b;
    onProgress?.(0.7 + (0.3 * (i + 1)) / top.length);
    await pause();
  }
  return best;
}

/** 上から見た色地図。全部の場所について、自分の身長でふつうに構えた時に推しが見えていた量(0〜1) */
export async function heatMap(venue: Venue, placed: Placed[], h: number, oshi: number, yieldEvery = 40): Promise<Float32Array> {
  const out = new Float32Array(venue.spots.length);
  for (let i = 0; i < venue.spots.length; i++) {
    const s = venue.spots[i];
    out[i] = meanVisible(venue, placed, s, h, oshi, DEFAULT_RAISE, 0, 24, s.id);
    if (i % yieldEvery === yieldEvery - 1) await pause();
  }
  return out;
}

/**
 * 答え合わせの止め絵に使う時刻と向き。その場所・構え方で、推しがいちばんよく見えていた時刻を選ぶ(3倍で推しに向けた形)。
 */
export function bestMoment(venue: Venue, placed: Placed[], spot: Spot, h: number, oshi: number, raise: number, step: number, samples = 30): { t: number; pose: CamPose; v: number } {
  const cam = { x: spot.x + step * HALF_STEP, y: spot.floorY + camHeight(h, raise), z: spot.z };
  let best = { t: SONG_LEN / 2, pose: { ...cam, yaw: 0, pitch: 0, zoom: 3 } as CamPose, v: -1 };
  for (let i = 0; i < samples; i++) {
    const t = ((i + 0.5) / samples) * SONG_LEN;
    const pts = oshiPoints(venue, oshi, t);
    const a = aimAt(cam, pts.body[2]);
    const pose: CamPose = { ...cam, yaw: a.yaw, pitch: a.pitch, zoom: 3 };
    const ev = evalView(venue, pose, pts, crowdOccs(placed, t), dollOccs(venue, t, oshi));
    const v = (0.5 * ev.face + 0.5 * ev.body) * sizeQuality(ev.size);
    if (v > best.v) best = { t, pose, v };
  }
  return best;
}

/** 同じ時刻に、別の場所から推しへ向けた向き(見比べ用) */
export function poseAt(venue: Venue, spot: Spot, h: number, oshi: number, raise: number, step: number, t: number): CamPose {
  const cam = { x: spot.x + step * HALF_STEP, y: spot.floorY + camHeight(h, raise), z: spot.z };
  const a = aimAt(cam, oshiPoints(venue, oshi, t).body[2]);
  return { ...cam, yaw: a.yaw, pitch: a.pitch, zoom: 3 };
}
