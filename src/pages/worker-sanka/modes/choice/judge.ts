/**
 * 遊び方「選択肢から選ぶ」の判定（画面から切り離した、計算だけの部品）。
 *
 * - 問題は10か所。i か所目の3択は、そのコールの1音目（opens[i]）を過ぎたら開き、
 *   そのコールの最後の1音（deadlines[i]）で締め切る（Hop 決定・2026-12-09「そうして」）。
 * - i か所目に答えられるのは、opens[i] を過ぎてから deadlines[i] まで。
 * - 押した瞬間の動画の秒が締め切り以下で、選んだ物が正解なら1点。早押しの加点は無い。
 * - 1か所につき答えは1回だけ。締め切りを一度過ぎたか所は、巻き戻しても開き直さない。
 * 正誤は選択肢の番号（0が正解）で持ち、並び位置や文字では持たない。
 */

/**
 * 選べる時間の広げ幅【仮】（Hop の言葉・2026-12-11「選択可能なタイミングをもうちょっと伸ばしたい」）。
 * 3択はコールの1音目の OPEN_LEAD_SEC 前に出し、最後の1音の CLOSE_TAIL_SEC 後に締め切る。
 * 2つの合計は、コールの言い終わりから次のコールの1音目までの一番短い間（約0.27秒）より短くする
 * （超えると前後の問題が同時に開く）。
 */
export const OPEN_LEAD_SEC = 0.15;
export const CLOSE_TAIL_SEC = 0.1;

/** コールの秒から、各か所の開く秒と締め切りの秒を出す */
export function windowsOf(calls: { sec: number; endSec: number }[]): { opens: number[]; deadlines: number[] } {
  return {
    opens: calls.map((c) => c.sec - OPEN_LEAD_SEC),
    deadlines: calls.map((c) => c.endSec + CLOSE_TAIL_SEC),
  };
}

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

/** 動画の秒 sec の時に答えられるか所。開く前の間と、全部の締め切りを過ぎた後は -1 */
export function slotAt(sec: number, deadlines: number[], opens: number[]): number {
  for (let i = 0; i < deadlines.length; i++) {
    if (sec <= deadlines[i]) return sec <= opens[i] ? -1 : i;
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
  opens: number[],
): Answer | null {
  if (slot < 0 || slot >= deadlines.length) return null;
  if (answers.some((a) => a.slot === slot)) return null;
  if (isClosed(slot, deadlines, maxSeenSec)) return null;
  if (atSec > deadlines[slot]) return null;
  // 前のか所の締め切りより前（まだ開いていない）に押した物も受け付けない
  if (atSec <= opens[slot]) return null;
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
