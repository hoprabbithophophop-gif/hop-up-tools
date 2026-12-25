// 発車案内の題名を、駅の電光掲示板のように右から左へ流す（2026-12-26 Hop の決定）。1行に入る題名は止めたまま。
// 頭を見せて止まる → 左へ流れて消える → 右から入って頭に戻る、の繰り返し。動きを減らす設定の人には流さず、末尾を「…」にする（narabe.css）
import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type RefObject } from "react";

/** 頭で止まる時間（ms）と、流れる速さ（px/秒。12〜14px の字で、1秒に3字ほど） */
const REST = 1800;
const SPEED = 42;

interface Run {
  key: string;
  a: Animation;
}

/** box の中の .ly-flow を流す。run の間だけ動き、主役になるたびに頭から始まる。
 *  返す物はボタンに付ける: マウスや指が乗っている間と、キーボードで選んでいる間は止まる */
export function useTicker(box: RefObject<HTMLElement | null>, run: boolean) {
  const [over, setOver] = useState(false);
  const [focus, setFocus] = useState(false);
  const hold = over || focus;
  const runs = useRef(new Map<HTMLElement, Run>());
  const now = useRef({ run, hold });
  now.current = { run, hold };
  const sync = useRef(() => {});
  sync.current = () => {
    const root = box.current;
    if (!root) return;
    const { run, hold } = now.current;
    const seen = new Set<HTMLElement>();
    root.querySelectorAll<HTMLElement>(".ly-flow").forEach((el) => {
      const view = el.parentElement!;
      // 板は縮めて描く事があるので、見た目の幅ではなく組んだ時の幅で比べる
      const w = el.offsetWidth;
      const vw = view.clientWidth;
      const flows = run && vw > 0 && w > vw + 1;
      view.classList.toggle("is-flowing", flows);
      if (!flows) return;
      seen.add(el);
      const key = `${w}|${vw}`;
      const old = runs.current.get(el);
      if (old?.key !== key) {
        old?.a.cancel();
        const out = (w / SPEED) * 1000;
        const all = REST + out + (vw / SPEED) * 1000;
        const a = el.animate(
          [
            { transform: "translateX(0)", offset: 0 },
            { transform: "translateX(0)", offset: REST / all },
            { transform: `translateX(${-w}px)`, offset: (REST + out) / all },
            { transform: `translateX(${vw}px)`, offset: (REST + out) / all },
            { transform: "translateX(0)", offset: 1 },
          ],
          { duration: all, iterations: Infinity, easing: "linear" },
        );
        runs.current.set(el, { key, a });
      }
      const { a } = runs.current.get(el)!;
      if (hold) a.pause();
      else if (a.playState !== "running") a.play();
    });
    for (const [el, r] of runs.current)
      if (!seen.has(el)) {
        r.a.cancel();
        runs.current.delete(el);
      }
  };
  useLayoutEffect(() => sync.current());
  useEffect(() => {
    const root = box.current;
    if (!root) return;
    // 板の幅が替わった時と、字の形が届いて題名の幅が替わった時に、測り直す
    const ro = new ResizeObserver(() => sync.current());
    ro.observe(root);
    let alive = true;
    void document.fonts?.ready.then(() => alive && sync.current());
    const all = runs.current;
    return () => {
      alive = false;
      ro.disconnect();
      for (const r of all.values()) r.a.cancel();
      all.clear();
    };
  }, [box]);
  return {
    onPointerEnter: () => setOver(true),
    onPointerLeave: () => setOver(false),
    onPointerCancel: () => setOver(false),
    onFocus: (e: FocusEvent<HTMLElement>) => setFocus(e.currentTarget.matches(":focus-visible")),
    onBlur: () => setFocus(false),
  };
}
