import { shopReturn } from "@/lib/shopReturn";
import type { Omise } from "./anPrototype";
import { SHOPS } from "./copy";

/** 店の中のトップへ戻る口で帰ってきた時の、その店の番目（SHOPS の並び）。形3だけ。店からでない時と、ほかの形は -1 */
export function shopReturnAt(omise: 0 | Omise): number {
  const from = omise === 3 ? shopReturn() : null;
  return from === null ? -1 : SHOPS.findIndex((s) => s.to.replace(/\/$/, "") === from);
}
