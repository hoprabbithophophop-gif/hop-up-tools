// ベスポジの計算の土台。会場の寸法・立てる場所・曲(人形の移動)を決める。
// ここは絵を描く道具(Three.js)に頼らない。乱数は種つきの自前の物だけを使い、同じ番号なら同じ結果になる。
// 寸法の単位はメートル。x は左右(客席から見て右が＋)、z は奥行き(ステージの前の縁が 0、客席側が＋)、y は高さ。

export type VenueKind = "livehouse" | "mall";
export type Zone = "floor" | "side" | "upper";

export interface Spot {
  id: number;
  x: number;
  z: number;
  /** 立つ床の高さ */
  floorY: number;
  zone: Zone;
  row: number;
  col: number;
  /** 女性限定エリアの中か */
  women: boolean;
}

/** 箱の形の邪魔もの(スピーカー・テント・ステージの台) */
export interface Box {
  kind: "stage" | "speaker" | "tent";
  x0: number; x1: number; y0: number; y1: number; z0: number; z1: number;
}

export interface Venue {
  kind: VenueKind;
  stageHalfW: number;
  stageDepth: number;
  stageH: number;
  cols: number;
  rows: number;
  pitch: number;
  firstRowZ: number;
  areaHalfW: number;
  upperY: number;
  spots: Spot[];
  boxes: Box[];
  /** 整理番号の数 */
  tickets: number;
  /** 入口(優先エリアの後ろのまん中)。番号順の列はここから後ろ(＋z)へ伸びる【仮】 */
  gateX: number;
  gateZ: number;
}

// ---- 乱数(種つき) ----
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** 2つの整数から 0〜1 の決まった値を作る(人と場所の相性のゆらぎ用) */
export function hash01(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// ---- 会場 ----
// 寸法はどれも【仮】(実測ではない)。docs/decisions.md に置き方を書いてある。
export const WOMEN_COLS = 6;
export const WOMEN_ROWS = 10;
/** 入口の前後の位置。どちらの会場も、いちばん後ろの列より後ろで、ライブハウス型の後ろの壁(9.6)より手前 */
export const GATE_Z = 9.3;

export function buildVenue(kind: VenueKind): Venue {
  const mall = kind === "mall";
  const stageHalfW = 4;
  const stageDepth = 4;
  const stageH = mall ? 0.9 : 1.1;
  const cols = mall ? 20 : 22;
  const rows = mall ? 16 : 14;
  const pitch = 0.5;
  const firstRowZ = 1.0;
  const upperY = 4.2;
  const spots: Spot[] = [];
  let id = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      // 1列おきに半人ぶんずらす(前の人の肩と肩の間から見る並び)
      const x = (col - (cols - 1) / 2) * pitch + (row % 2 === 1 ? pitch / 2 : 0);
      spots.push({
        id: id++, x, z: firstRowZ + row * pitch, floorY: 0, zone: "floor", row, col,
        women: col < WOMEN_COLS && row < WOMEN_ROWS,
      });
    }
  }
  const boxes: Box[] = [
    { kind: "stage", x0: -stageHalfW, x1: stageHalfW, y0: 0, y1: stageH, z0: -stageDepth, z1: 0 },
    // ステージの前の角のスピーカー
    { kind: "speaker", x0: -5.05, x1: -4.35, y0: 0, y1: 2.3, z0: -0.2, z1: 0.45 },
    { kind: "speaker", x0: 4.35, x1: 5.05, y0: 0, y1: 2.3, z0: -0.2, z1: 0.45 },
  ];
  if (mall) {
    // ステージの奥の両脇のテント
    boxes.push({ kind: "tent", x0: -6.6, x1: -4.3, y0: 0, y1: 2.5, z0: -4.0, z1: -2.6 });
    boxes.push({ kind: "tent", x0: 4.3, x1: 6.6, y0: 0, y1: 2.5, z0: -4.0, z1: -2.6 });
    // ステージの真横に積んだスピーカー(ステージ横から見ると手前に入る)
    boxes.push({ kind: "speaker", x0: -4.7, x1: -4.25, y0: 0, y1: 1.9, z0: -1.45, z1: -1.0 });
    boxes.push({ kind: "speaker", x0: 4.25, x1: 4.7, y0: 0, y1: 1.9, z0: -1.45, z1: -1.0 });
    // ステージ横(優先エリアの外)
    for (const sx of [-1, 1]) {
      let c = 0;
      for (const ax of [6.2, 6.9]) {
        let r = 0;
        for (const z of [-1.9, -1.2, -0.5, 0.2]) {
          spots.push({ id: id++, x: sx * ax, z, floorY: 0, zone: "side", row: r++, col: c, women: false });
        }
        c++;
      }
    }
    // 上の階(吹き抜けの手すり沿い)
    for (let i = 0; i < 11; i++) {
      spots.push({ id: id++, x: -4 + i * 0.8, z: 11.5, floorY: upperY, zone: "upper", row: 0, col: i, women: false });
    }
  }
  return {
    kind, stageHalfW, stageDepth, stageH, cols, rows, pitch, firstRowZ,
    areaHalfW: (cols * pitch) / 2, upperY, spots, boxes, tickets: 300, gateX: 0, gateZ: GATE_Z,
  };
}

// ---- 曲(架空の曲・架空の隊形。人形が「いつどこに立つか」だけ) ----
export const SONG_LEN = 90; // 秒【仮】
export const MEMBERS = 6;
const SEG = 7.5; // 隊形が変わる間隔(秒)
const MOVE = 2.0; // 移動にかける時間(秒)
/** 人形ごとの基準の立ち位置(左右)。入場する観客の「推しの立ち位置側」の狙いに使う */
export const MEMBER_HOME_X = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5];
export const MEMBER_HEIGHT = [1.58, 1.63, 1.55, 1.6, 1.66, 1.57];

function formation(seg: number, m: number): [number, number] {
  const home = MEMBER_HOME_X[m];
  const type = seg % 4;
  const k = Math.floor(seg / 4);
  if (type === 0) return [home, -1.2];
  if (type === 1) {
    const front = (m + k) % 2 === 0;
    return front ? [home * 0.8, -1.0] : [home * 0.8 + (home > 0 ? -0.35 : 0.35), -2.4];
  }
  if (type === 2) return [home * 0.9, -1.0 - Math.abs(home) * (k % 2 === 0 ? 0.5 : -0.5) - (k % 2 === 0 ? 0 : 1.3)];
  // まん中に集まる。回によって左右が入れ替わる
  const flip = k % 2 === 1 ? -1 : 1;
  return [home * 0.45 * flip, (m + k) % 2 === 0 ? -1.0 : -2.0];
}

export function memberPos(m: number, t: number): { x: number; z: number } {
  const tt = Math.max(0, Math.min(SONG_LEN - 0.001, t));
  const seg = Math.floor(tt / SEG);
  const local = tt - seg * SEG;
  const cur = formation(seg, m);
  if (seg === 0 || local >= MOVE) return { x: cur[0], z: cur[1] };
  const prev = formation(seg - 1, m);
  const u = local / MOVE;
  const s = u * u * (3 - 2 * u);
  return { x: prev[0] + (cur[0] - prev[0]) * s, z: prev[1] + (cur[1] - prev[1]) * s };
}

// ---- 人 ----
export type Aim = "front" | "oshi" | "edge";
export interface Person {
  /** 整理番号。番号のない人(優先エリアの外に元からいる人)は 0 */
  no: number;
  female: boolean;
  /** 身長(m) */
  h: number;
  aim: Aim;
  oshi: number;
  /** 女性限定エリアを使う人か */
  womenArea: boolean;
  /** スマホで撮る人か */
  films: boolean;
  /** スマホを上げる高さのくせ(頭のてっぺんからの差・m) */
  armOff: number;
  armPhase: number;
  armSide: number;
  /** 腕を垂直に上げっぱなしの人 */
  vertical: boolean;
  tone: number;
}
export interface Placed extends Person {
  x: number;
  z: number;
  floorY: number;
  spotId: number;
}

// 体の寸法(見え方の計算と絵で同じ値を使う)
export const HEAD_R = 0.115;
export const SHOULDER_DROP = 0.27; // 頭のてっぺんから肩まで
export const TORSO_B = 0.11; // 体の前後の厚みの半分
export const ARM_R = 0.045;
/** スマホと手のかたまり(腕のてっぺんの部分)の半分の幅と高さ */
export const PHONE_R = 0.07;
export const PHONE_H = 0.18;
export const ARM_FWD = 0.14; // 腕は体より少しステージ側
export function shoulderHalf(female: boolean): number { return female ? 0.18 : 0.2; }

/** その人が上げているスマホのてっぺんの高さ(床から)。上げていなければ 0 */
export function armTopOf(p: Person, t: number): number {
  if (p.vertical) return p.h * 1.25;
  if (!p.films) return 0;
  // 顔の前で構える。頭のてっぺんは越えない(揺れは 2cm)
  return Math.min(p.h, p.h + p.armOff + 0.02 * Math.sin(t * 0.6 + p.armPhase));
}
