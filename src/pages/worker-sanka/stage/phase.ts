/**
 * 「曲の前／曲の最中／曲の後」の区切り（土台が持つ）。
 * 端末ごとの動画の秒だけで決める。壁の時計は使わない（広告・読み込み待ち・一時停止でずれるため）。
 * 区切りは前→最中→後の一方向にだけ進む。巻き戻しても戻らない（もう一度遊ぶ時に頭から）。
 */
import type { Phase } from "./types";
import type { SongRange } from "./song";

/** 曲の終わりの何秒手前から「後」とみなすか。止まる秒ちょうどは読めないことがあるため */
const END_MARGIN_SEC = 0.3;

export function nextPhase(prev: Phase, sec: number | null, playing: boolean, ended: boolean, range: SongRange): Phase {
  if (prev === "after") return "after";
  if (prev === "during") {
    if (ended || (sec !== null && sec >= range.endSec - END_MARGIN_SEC)) return "after";
    return "during";
  }
  // 曲の前: 動画が実際に流れていて、曲の頭を過ぎたら「最中」
  if (playing && sec !== null && sec >= range.startSec) {
    if (sec >= range.endSec - END_MARGIN_SEC) return "after";
    return "during";
  }
  return "before";
}
