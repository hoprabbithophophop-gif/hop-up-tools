// ?an=5: 文字の層が決めた並べ方の値を、立体と平面の絵へ渡す窓口（1つの値を3つの層で使う）
import type { Layout, Narabe } from "./narabe";

interface Slot {
  now: { L: Layout; narabe: Narabe } | null;
  subs: Set<() => void>;
}
const slots = new WeakMap<HTMLElement, Slot>();
const slotOf = (el: HTMLElement) => {
  let s = slots.get(el);
  if (!s) slots.set(el, (s = { now: null, subs: new Set() }));
  return s;
};
export const readLayout = (el: HTMLElement) => slots.get(el)?.now ?? null;
export function writeLayout(el: HTMLElement, L: Layout, narabe: Narabe) {
  const s = slotOf(el);
  s.now = { L, narabe };
  // 動きを減らす設定では、立体はこの値が変わった時だけ描き直す（three/stage.ts）
  el.dataset.focus = `${L.f.toFixed(4)}|${L.p.toFixed(1)}|${L.yh.toFixed(1)}|${L.F.toFixed(1)}`;
  s.subs.forEach((f) => f());
}
export function onLayout(el: HTMLElement, f: () => void) {
  const s = slotOf(el);
  s.subs.add(f);
  return () => void s.subs.delete(f);
}
