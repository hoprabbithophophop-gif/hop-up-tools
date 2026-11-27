// 観客を作り、整理番号の順に入場させる。
// 埋まる順番は決め打ちで書かない。1人ずつに「狙い」を持たせ、空いている中で狙いに一番合う場所を取らせる
// (電車の席が端から埋まるのと同じ理屈)。
import { hash01, mulberry32, MEMBER_HOME_X, MEMBERS } from "./model.ts";
import type { Aim, Person, Placed, Spot, Venue } from "./model.ts";

// 身長のばらつき。出典: 令和5年国民健康・栄養調査 第2部 身体状況調査の結果
// 「第14表 身長・体重の平均値及び標準偏差」(e-Stat)。20代・30代・40代の平均と標準偏差(cm)。
// 年代の混ぜ方(3つを同じ割合)と男女比(半々)は【仮】。
const HEIGHT_STATS = {
  male: [[170.3, 6.3], [171.5, 5.4], [171.2, 5.8]],
  female: [[157.6, 5.6], [158.4, 5.7], [158.5, 5.5]],
} as const;
const FEMALE_RATIO = 0.5; // 【仮】
const WOMEN_AREA_USE = 0.5; // 女性のうち女性限定エリアを使う割合【仮】
const FILM_RATIO = 0.7; // スマホで撮る人の割合【仮】
/** 垂直の腕の人が出る割合【仮】(数回に1回、いても1人) */
export const VERTICAL_ARM_CHANCE = 1 / 3;
// 推しの人気の偏り(まん中の人形ほど多い)【仮】
const OSHI_WEIGHT = [0.1, 0.16, 0.24, 0.24, 0.16, 0.1];

function normal(rng: () => number): number {
  const u = Math.max(1e-9, rng());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

function makePerson(rng: () => number, no: number): Person {
  const female = rng() < FEMALE_RATIO;
  const cls = HEIGHT_STATS[female ? "female" : "male"][Math.floor(rng() * 3)];
  const h = Math.min(1.95, Math.max(1.4, (cls[0] + cls[1] * normal(rng)) / 100));
  let r = rng();
  let oshi = MEMBERS - 1;
  for (let i = 0; i < MEMBERS; i++) { r -= OSHI_WEIGHT[i]; if (r < 0) { oshi = i; break; } }
  const a = rng();
  // 背が高い人は端に行きやすい(遠慮する)
  const edgeP = h > 1.78 ? 0.5 : 0.12;
  const aim: Aim = a < edgeP ? "edge" : a < edgeP + (1 - edgeP) * 0.47 ? "front" : "oshi";
  return {
    no, female, h, aim, oshi,
    womenArea: female && rng() < WOMEN_AREA_USE,
    films: rng() < FILM_RATIO,
    // スマホは顔の前(てっぺんが あご の少し上〜頭のてっぺん)。現場でそうお願いされていて守られている(Hop の言葉 2026-11-27)
    armOff: -0.14 + rng() * 0.14,
    armPhase: rng() * 6.283,
    armSide: rng() < 0.5 ? -1 : 1,
    vertical: false,
    tone: rng(),
  };
}

export interface Crowd {
  seed: number;
  /** 番号つきの観客。people[no - 1] */
  people: Person[];
  /** 優先エリアの外に元からいる人(番号なし) */
  extras: { person: Person; spotId: number }[];
}

export function genCrowd(seed: number, venue: Venue): Crowd {
  const rng = mulberry32(seed * 7919 + (venue.kind === "mall" ? 1 : 2));
  const people: Person[] = [];
  for (let no = 1; no <= venue.tickets; no++) people.push(makePerson(rng, no));
  if (rng() < VERTICAL_ARM_CHANCE) {
    const idx = Math.floor(rng() * venue.tickets * 0.6);
    people[idx].vertical = true;
    people[idx].films = true;
  } else {
    rng();
  }
  const extras: Crowd["extras"] = [];
  const outside = venue.spots.filter((s) => s.zone !== "floor");
  for (const s of outside) {
    const take = rng() < 0.35;
    const p = makePerson(rng, 0);
    if (take) extras.push({ person: p, spotId: s.id });
  }
  return { seed, people, extras };
}

function cost(p: Person, s: Spot, venue: Venue): number {
  // 優先入場では「前に行きたい」が誰にとっても一番強い(Hop の言葉 2026-11-27)。
  // 1列ぶんの重みを 1 とし、左右の好みは全部足しても 2列ぶんに届かない大きさにする。
  // 推しの立ち位置は数秒ごとに変わるので、推し側への寄りは弱い。
  const target = MEMBER_HOME_X[p.oshi] * 1.4;
  const dx = Math.min(3, Math.abs(s.x - target));
  const noise = hash01(p.no * 131 + 7, s.id) * 0.4;
  const ax = Math.abs(s.x) / venue.areaHalfW; // 0=まん中 1=端
  // 最前列は誰にとっても特別(柵に手が届く・前に頭が無い)
  const rail = s.row === 0 ? -0.7 : 0;
  if (p.aim === "front") return s.row + ax * 0.7 + dx * 0.2 + noise + rail;
  if (p.aim === "oshi") return s.row + dx * 0.4 + ax * 0.2 + noise + rail;
  // 端に寄る人も前には行く。同じ列なら端を選ぶ
  return s.row + (1 - ax) * 1.4 + noise + rail;
}

export interface EntryResult {
  placed: Placed[];
  /** 入った順(番号と場所) */
  order: { no: number; spotId: number }[];
  /** 自分の番が来た時に空いていた場所 */
  freeAtTurn: number[];
}

/**
 * 番号順に入場させる。playerSpotId が -1 なら自分の番の手前で止める。
 * 自分は playerNo 番の人と入れ替わる(その番号の観客は来ない)。同じ種なら、ほかの人は同じ人のまま。
 */
export function simulateEntry(venue: Venue, crowd: Crowd, playerNo: number, playerSpotId: number): EntryResult {
  const taken = new Uint8Array(venue.spots.length);
  const placed: Placed[] = [];
  const order: EntryResult["order"] = [];
  for (const e of crowd.extras) {
    const s = venue.spots[e.spotId];
    taken[s.id] = 1;
    placed.push({ ...e.person, x: s.x, z: s.z, floorY: s.floorY, spotId: s.id });
  }
  const floor = venue.spots.filter((s) => s.zone === "floor");
  let freeAtTurn: number[] = [];
  for (let no = 1; no <= venue.tickets; no++) {
    if (no === playerNo) {
      freeAtTurn = venue.spots.filter((s) => !taken[s.id]).map((s) => s.id);
      if (playerSpotId < 0) break;
      taken[playerSpotId] = 1;
      order.push({ no, spotId: playerSpotId });
      continue;
    }
    const p = crowd.people[no - 1];
    let best: Spot | null = null;
    let bestC = Infinity;
    for (const pass of [0, 1]) {
      for (const s of floor) {
        if (taken[s.id]) continue;
        // 女性限定エリアは使う人だけ。使う人はそこが空いている限りそこへ(1周目)。空きが無ければどこでも(2周目)
        if (pass === 0 && s.women !== p.womenArea) continue;
        if (pass === 1 && s.women && !p.female) continue;
        const c = cost(p, s, venue);
        if (c < bestC) { bestC = c; best = s; }
      }
      if (best) break;
    }
    if (!best) continue;
    taken[best.id] = 1;
    // 人はきっちり格子には並ばない。立つ位置を少しだけずらす【仮】
    placed.push({ ...p, x: best.x + (hash01(p.no, 9001) - 0.5) * 0.2, z: best.z + (hash01(p.no, 9002) - 0.5) * 0.12, floorY: best.floorY, spotId: best.id });
    order.push({ no, spotId: best.id });
  }
  return { placed, order, freeAtTurn };
}
