import { shopReturn } from "@/lib/shopReturn";
import type { Omise } from "./anPrototype";
import { SHOPS } from "./copy";

// 掲示板の貼り紙から出かけたページ（お知らせ・規約・ポリシー）の「トップへ戻る」で帰ってきた時は、掲示板のあるお店側で開く【仮】。
// 店の帰り道（お店側の同じ店に戻る。Hop 2026-12-24）にそろえた。サイトマップは別の道具へ行くための紙なので、覚えない。
// 出かけたまま別の道を回って来た人を後ろ向きで迎えないよう、30分で忘れる
const KEY_BOARD = "hut-station-board";
const FORGET_MS = 30 * 60000;
const BOARD_PAGE = /^\/(news|terms|privacy)(\/|$)/;
export function leaveBoard(to: string): void {
  if (!BOARD_PAGE.test(to)) return;
  try {
    window.sessionStorage.setItem(KEY_BOARD, String(Date.now()));
  } catch {
    /* 覚えられない端末では電車側に帰る */
  }
}
export function boardReturn(): boolean {
  try {
    const v = Number(window.sessionStorage.getItem(KEY_BOARD));
    return v > 0 && Date.now() - v < FORGET_MS;
  } catch {
    return false;
  }
}
export function clearBoardReturn(): void {
  try {
    window.sessionStorage.removeItem(KEY_BOARD);
  } catch {
    /* 読めない端末では何も残っていない */
  }
}

/** 店の中のトップへ戻る口で帰ってきた時の、その店の番目（SHOPS の並び）。形3だけ。店からでない時と、ほかの形は -1 */
export function shopReturnAt(omise: 0 | Omise): number {
  const from = omise === 3 ? shopReturn() : null;
  return from === null ? -1 : SHOPS.findIndex((s) => s.to.replace(/\/$/, "") === from);
}
