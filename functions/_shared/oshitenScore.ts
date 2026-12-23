/**
 * 推し転の点の計算（Hop 決定 2026-12-24：サーバー側で計算し、配点の数字は外から読めないようにする）。
 * 配点の数字は Cloudflare の秘密の設定 OSHITEN_SCORE（JSON 1本）にだけ置く。
 * この倉庫は誰でも見られるので、数字を コード・コメント・試しの台本・コミットの説明 に書かない。
 */

const WEIGHT_KEYS = ["flow", "talk", "quick", "repeat", "mc", "half", "remember", "miss", "busted"] as const;
export type Weights = Record<(typeof WEIGHT_KEYS)[number], number>;

/** 秘密の設定を読む。無い・壊れている・足りない時は null（仮の数字で計算しない） */
export function readWeights(raw: string | undefined): Weights | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown> | null;
    if (!o || typeof o !== "object") return null;
    return WEIGHT_KEYS.every((k) => typeof o[k] === "number" && Number.isFinite(o[k])) ? (o as Weights) : null;
  } catch {
    return null;
  }
}

/** 返しの数: [合った, まあまあ, 合わない, 返せなかった] */
type Four = [number, number, number, number];
export interface Play {
  /** 手を振れた数, 通った数 */
  flow: [number, number];
  /** ふつうの返し */
  talk: Four;
  /** とっさの返し */
  quick: Four;
  /** 全員が話しかけてくる最後の区間の ふつうの返し・とっさの返し */
  talkLast: Four;
  quickLast: Four;
  /** また来た人: 気づけた数, 来た数 */
  repeat: [number, number];
  /** 推し色の服や小物: 気づけた数, 来た数 */
  mc: [number, number];
  /** いつもの人の顔を覚えていた回数 */
  remember: number;
  /** 最後まで隠し通せなかった */
  busted: boolean;
}

/** 1回の遊びで出る数の上限（人数の設定の上限より大きく取った、壊れた数よけ） */
const MAX = 5000;
const count = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= MAX;
const list = (v: unknown, n: number): v is number[] => Array.isArray(v) && v.length === n && v.every(count);
const pair = (v: unknown): v is [number, number] => list(v, 2) && v[0] <= v[1];

/** 届いた本文を確かめる。形が違う・辻褄が合わない時は null */
export function readPlay(v: unknown): Play | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!pair(o.flow) || !pair(o.repeat) || !pair(o.mc) || !count(o.remember) || typeof o.busted !== "boolean") return null;
  if (!list(o.talk, 4) || !list(o.quick, 4) || !list(o.talkLast, 4) || !list(o.quickLast, 4)) return null;
  const good = o.talk[0] + o.quick[0] + o.talkLast[0] + o.quickLast[0];
  if (o.remember > good) return null;
  return o as unknown as Play;
}

const rate = (a: number, b: number) => (b ? a / b : 1);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

export function scoreOf(p: Play, w: Weights): number {
  // 最後の区間は、合った返しだけを割合に入れる（ほかは分母にも入れない）。合わない返しの引き算は、最後の区間も同じ
  const part = (a: Four, last: Four) => rate(a[0] + a[1] * w.half + last[0], sum(a) + last[0]);
  const miss = p.talk[2] + p.quick[2] + p.talkLast[2] + p.quickLast[2];
  const raw =
    rate(...p.flow) * w.flow +
    part(p.talk, p.talkLast) * w.talk +
    rate(...p.repeat) * w.repeat +
    rate(...p.mc) * w.mc +
    part(p.quick, p.quickLast) * w.quick +
    p.remember * w.remember -
    miss * w.miss -
    (p.busted ? w.busted : 0);
  return Math.max(0, Math.min(100, Math.round(raw)));
}
