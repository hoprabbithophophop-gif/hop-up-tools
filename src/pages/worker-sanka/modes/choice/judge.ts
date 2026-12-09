/**
 * 遊び方「選択肢から選ぶ」の判定（画面から切り離した、計算だけの部品）。
 *
 * - 問題は10か所。i か所目の締め切りは、そのコールの1音目の動画の秒。
 * - i か所目に答えられるのは、1つ前の締め切りを過ぎてから i か所目の締め切りまで。
 * - 押した瞬間の動画の秒が締め切り以下で、選んだ物が正解なら1点。早押しの加点は無い。
 * - 1か所につき答えは1回だけ。締め切りを一度過ぎたか所は、巻き戻しても開き直さない。
 * 正誤は選択肢の番号（0が正解）で持ち、並び位置や文字では持たない。
 */

export type ChoiceOption = {
  /** 0 が正解、1・2 がはずれ */
  id: 0 | 1 | 2;
  text: string;
};

export type Answer = {
  slot: number;
  optionId: 0 | 1 | 2;
  /** 押した瞬間の動画の秒 */
  atSec: number;
};

export type Verdict = "correct" | "wrong" | "missed";

/**
 * 動画の秒 sec の時に答えられるか所。全部の締め切りを過ぎていたら -1。
 * opens を渡した時は、opens[i] を過ぎるまでは i か所目を開かない（開く前の間は -1）。
 */
export function slotAt(sec: number, deadlines: number[], opens?: number[]): number {
  for (let i = 0; i < deadlines.length; i++) {
    if (sec <= deadlines[i]) return opens && sec <= opens[i] ? -1 : i;
  }
  return -1;
}

/** 次に締め切りが来るか所（開く前の間も含む）。全部過ぎていたら -1 */
export function upcomingAt(sec: number, deadlines: number[]): number {
  for (let i = 0; i < deadlines.length; i++) if (sec <= deadlines[i]) return i;
  return -1;
}

/** そのか所が締まっているか（これまでに見た一番先の秒が、締め切りを過ぎたか） */
export function isClosed(slot: number, deadlines: number[], maxSeenSec: number): boolean {
  return maxSeenSec > deadlines[slot];
}

/**
 * 押した答えを受け付けるか。受け付けるなら記録する Answer を、受け付けないなら null を返す。
 * 締め切りを過ぎてから押した物・すでに答えたか所・締まったか所は受け付けない。
 */
export function acceptAnswer(
  slot: number,
  optionId: 0 | 1 | 2,
  atSec: number,
  deadlines: number[],
  maxSeenSec: number,
  answers: Answer[],
  opens?: number[],
): Answer | null {
  if (slot < 0 || slot >= deadlines.length) return null;
  if (answers.some((a) => a.slot === slot)) return null;
  if (isClosed(slot, deadlines, maxSeenSec)) return null;
  if (atSec > deadlines[slot]) return null;
  // 前のか所の締め切りより前（まだ開いていない）に押した物も受け付けない
  if (opens) {
    if (atSec <= opens[slot]) return null;
  } else if (slot > 0 && atSec <= deadlines[slot - 1]) return null;
  return { slot, optionId, atSec };
}

export function verdictOf(slot: number, answers: Answer[]): Verdict {
  const a = answers.find((x) => x.slot === slot);
  if (!a) return "missed";
  return a.optionId === 0 ? "correct" : "wrong";
}

/** 点数は正解の数だけ */
export function scoreOf(answers: Answer[]): number {
  return answers.filter((a) => a.optionId === 0).length;
}

/** 選択肢の並びを混ぜる。同じ回・同じか所なら同じ並び（描き直しで入れ替わらないように） */
export function shuffleOptions(options: ChoiceOption[], seed: number): ChoiceOption[] {
  const out = [...options];
  let s = (seed * 2654435761) >>> 0 || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
