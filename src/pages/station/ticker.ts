// 発車案内の題名を、駅の電光掲示板のように右から左へ流す（2026-12-26 Hop の決定）。1行に入る題名は止めたまま。
// 3行の流れ始めは順にずらす（3行とも頭が見えず、誰の情報か分からない間を減らす【仮】2026-12-31）。
// 頭を見せて止まる → 左へ流れて消える → 右から入って頭に戻る、の繰り返し。
// 動きを減らす設定の人には滑らせず、同じ1行の中で、題名の続きへ数秒ごとに差し替える（まだ続く時は末尾に「…」）
import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type RefObject } from "react";
import { loadTextFont } from "@/lib/webFonts";

/** 頭で止まる時間（ms）と、流れる速さ（px/秒。15px の字で、1秒に3字ほど） */
const REST = 1800;
const SPEED = 46;
/** 次の行が流れ始めるまでのずれ（ms） */
const STAGGER = 3500;
/** 滑らせない時に、1回に見せる長さ（ms） */
const TURN = 3000;

/** 滑らせない時の1回分: 題名のどこからどこまでを見せるか（px）と、続きがあるか */
interface Page {
  l: number;
  r: number;
  more: boolean;
}
interface Run {
  key: string;
  w: number;
  a?: Animation;
  pages?: Page[];
  at: number;
}

const segments = (s: string): string[] => {
  const Seg = (Intl as { Segmenter?: new () => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
  return Seg ? Array.from(new Seg().segment(s), (x) => x.segment) : Array.from(s);
};

/** 題名を、幅 vw に入る分ずつに、字の切れ目で分ける */
function pagesOf(el: HTMLElement, w: number, vw: number): Page[] {
  const box = el.getBoundingClientRect();
  const z = w / (box.width || w);
  const ends: number[] = [];
  const range = document.createRange();
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const t = walk.currentNode as Text;
    let i = 0;
    for (const c of segments(t.data)) {
      range.setStart(t, i);
      range.setEnd(t, (i += c.length));
      ends.push((range.getBoundingClientRect().right - box.left) * z);
    }
  }
  const dots = parseFloat(getComputedStyle(el).fontSize) || 14;
  // 字4つ分も入らないほど狭い時（字をとても大きくしている端末）は、差し替えても読めないので、頭だけを見せる
  if (vw < dots * 4) return [{ l: 0, r: Math.min(w, Math.max(ends[0] ?? 0, ...ends.filter((x) => x <= vw - dots))), more: true }];
  const out: Page[] = [];
  for (let l = 0; w - l > 1; ) {
    if (w - l <= vw + 1) {
      out.push({ l, r: w, more: false });
      break;
    }
    const fit = ends.filter((x) => x > l + 1 && x <= l + vw - dots);
    // 入る字が無くても、必ず次の字の切れ目まで進む（進まないと、ここから出られずに画面が固まる）
    const r = fit.length ? Math.max(...fit) : Math.min(w, ...ends.filter((x) => x > l + 1));
    out.push({ l, r, more: true });
    l = r;
  }
  return out;
}

function showPage(el: HTMLElement, w: number, p: Page | null) {
  const view = el.parentElement!;
  el.style.transform = p ? `translateX(${-p.l}px)` : "";
  el.style.clipPath = p ? `inset(0 ${w - p.r}px 0 ${p.l}px)` : "";
  view.classList.toggle("has-more", !!p?.more);
  if (p) view.style.setProperty("--cut", `${p.r - p.l}px`);
  else view.style.removeProperty("--cut");
}
const drop = (el: HTMLElement, r: Run) => {
  r.a?.cancel();
  if (r.pages && el.parentElement) showPage(el, 0, null);
};

/** box の中の .ly-flow を流す。run の間だけ動き、主役になるたびに頭から始まる。
 *  wait の間は、その場で止めて待つ。paged は、滑らせずに続きへ差し替える（動きを減らす設定）。
 *  返す物はボタンに付ける: マウスや指が乗っている間と、キーボードで選んでいる間は止まる */
export function useTicker(box: RefObject<HTMLElement | null>, run: boolean, wait: boolean, paged: boolean) {
  const [over, setOver] = useState(false);
  const [focus, setFocus] = useState(false);
  /** 最後に触ったのがキーボードか。ボタンを指で押しても「選んだ」にならない端末（iPhone など）では、窓を閉じて選ぶ所が板へ戻った時に
   *  :focus-visible が付く事があり、それだけで見分けると題名が止まったままになる */
  const byKey = useRef(false);
  useEffect(() => {
    const key = () => {
      byKey.current = true;
    };
    const point = () => {
      byKey.current = false;
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", point, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", point, true);
    };
  }, []);
  const hold = over || focus || wait;
  const runs = useRef(new Map<HTMLElement, Run>());
  const now = useRef({ run, hold, paged });
  now.current = { run, hold, paged };
  const sync = useRef(() => {});
  sync.current = () => {
    const root = box.current;
    if (!root) return;
    const { run, hold, paged } = now.current;
    const seen = new Set<HTMLElement>();
    root.querySelectorAll<HTMLElement>(".ly-flow").forEach((el, i) => {
      const view = el.parentElement!;
      // 板は縮めて描く事があるので、見た目の幅ではなく組んだ時の幅で比べる
      const w = el.offsetWidth;
      const vw = view.clientWidth;
      const flows = run && vw > 0 && w > vw + 1;
      view.classList.toggle("is-flowing", flows);
      if (!flows) return;
      seen.add(el);
      const key = `${paged}|${vw}|${el.textContent}`;
      const old = runs.current.get(el);
      // 流し始めると字の箱の作りが替わり、同じ題名でも幅が1px ほど違って読める事がある。その差では頭へ戻さない
      if (old?.key !== key || Math.abs(old.w - w) > 2) {
        if (old) drop(el, old);
        if (paged) {
          const pages = pagesOf(el, w, vw);
          runs.current.set(el, { key, w, pages, at: 0 });
          showPage(el, w, pages[0]);
          return;
        }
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
          { duration: all, iterations: Infinity, easing: "linear", delay: i * STAGGER },
        );
        runs.current.set(el, { key, w, a, at: 0 });
      }
      const { a } = runs.current.get(el)!;
      if (!a) return;
      if (hold) a.pause();
      else if (a.playState !== "running") a.play();
    });
    for (const [el, r] of runs.current)
      if (!seen.has(el)) {
        drop(el, r);
        runs.current.delete(el);
      }
  };
  useLayoutEffect(() => sync.current());
  useEffect(() => {
    if (!run || hold) return;
    const t = window.setInterval(() => {
      // 字の形や大きさが後から替わって、題名の幅が替わっていたら、測り直して頭から
      const before = new Map(runs.current);
      sync.current();
      if (!paged) return;
      for (const [el, r] of runs.current) {
        if (!r.pages || r.pages.length < 2 || before.get(el) !== r) continue;
        r.at = (r.at + 1) % r.pages.length;
        showPage(el, el.offsetWidth, r.pages[r.at]);
      }
    }, TURN);
    return () => window.clearInterval(t);
  }, [paged, run, hold]);
  useEffect(() => {
    const root = box.current;
    if (!root) return;
    // 板の幅が替わった時と、字の形が届いて題名の幅が替わった時に、測り直す
    const ro = new ResizeObserver(() => sync.current());
    ro.observe(root);
    let alive = true;
    void loadTextFont()
      .then(() => document.fonts?.ready)
      .then(() => alive && sync.current());
    const all = runs.current;
    return () => {
      alive = false;
      ro.disconnect();
      for (const [el, r] of all) drop(el, r);
      all.clear();
    };
  }, [box]);
  return {
    onPointerEnter: () => setOver(true),
    onPointerLeave: () => setOver(false),
    onPointerCancel: () => setOver(false),
    onFocus: (e: FocusEvent<HTMLElement>) => setFocus(byKey.current && e.currentTarget.matches(":focus-visible")),
    onBlur: () => setFocus(false),
  };
}
