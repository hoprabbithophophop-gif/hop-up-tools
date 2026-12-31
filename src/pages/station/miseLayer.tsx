// ?an=5&omise=1〜3（お店側の試作）の文字の層: 店の押せる所と名札・主役の名前と一言・掲示板・「‹ ›」。
// 置き場所は ./miseLayout.ts の1つの式から取り、同じ値を立体（three/mise.ts）と平面の絵（art/MiseArt.tsx）へ渡す。
// 払いの手触り（替わる距離・速い払い・戻る動き）は narabeLayer.tsx と同じ値にそろえる
import { Fragment, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode, type Ref } from "react";
import { LAYER, OMISE, SHOPS, UI, type Copy } from "./copy";
import type { Omise } from "./anPrototype";
import type { NaraHandle } from "./narabeLayer";
import { bubbleCeil } from "./plateLayout";
import { countOf, miseLayout, writeMise, type MiseLayout } from "./miseLayout";
import { shopReturnAt } from "./shopReturnAt";
import { panelMid, panelScale, PILLAR } from "./pillarShape";
import { calm, drip, leave, rippling, soothe, swipeDrop } from "./water";
import "./mise.css";

// narabeLayer.tsx・narabe.ts と同じ値
const SETTLE_MS = 280;
const FLICK = 0.2;
const SWIPE = 0.45;
const PULL = 0.16;
/** 離した時に1軒進む量（指の動きで幅の約21%。375 で 80px、320 で 70px） */
const NEAR = 0.475;
const HINT = { wait: 2600, ms: 1200, by: 0.2, key: "hut-station-omisehint" };
/** 形3: これだけ（px）見えていれば、キーボードで選べる店に数える */
const SEEN = 8;
/** 店が替わる動きの、この割合まで来たら波紋を出す（手前に着くのと同時に広がる）。お店側を開いた時は、少し置いて1滴だけ */
const WAVE_AT = 0.55;
const FIRST_DROP = 450;
/** 指が触れてから波紋を出すまで。すぐに払い始めた時は、触った波紋を出さない */
const TOUCH_WAIT = 110;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** 形3: 脇の店を押して主役にした直後、同じ所（48px 以内）をもう1度押しても、その店や隣の店を押した事にしない（parts.tsx の窓の2度押しと同じ値） */
const AGAIN = { ms: 500, px: 48 };
/** 主役の度合い k から、名札（形1・2だけ）と一言の濃さを決める。形3は、払いの真ん中を過ぎたらすぐ次の店の一言を出し、主役が分からない所を残さない */
const capFade = (omise: Omise, k: number) => (omise === 3 ? clamp01((k - 0.5) / 0.05) : clamp01((k - 0.55) / 0.3));
const plateFade = (k: number) => 1 - clamp01((k - 0.55) / 0.3);
const ph = (text: string) =>
  (OMISE.breaks[text] ?? text).split("|").map((p, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {p}
    </Fragment>
  ));
const Line = ({ c }: { c: Copy }) => (
  <>
    {c.kari && (
      <span className="st-kari" aria-hidden="true">
        {UI.kariMark}
      </span>
    )}
    {ph(c.text)}
  </>
);
/** 形3 の壁の掲示板: 端末の字を大きくしている時、紙や見出しからはみ出す分だけ、板の中身を同じ割合で縮める。
 *  ふつうの字の大きさでは何もしない */
function fitWall(root: HTMLElement) {
  const wall = root.querySelector<HTMLElement>(".ms-wall");
  const ins = [...(wall?.querySelectorAll<HTMLElement>(".ms-paper-in") ?? [])];
  const head = wall?.querySelector<HTMLElement>(".ms-wall-h");
  if (!wall || !head || !ins.length) return;
  const set = (k: number) => {
    head.style.transform = k < 1 ? `scale(${k})` : "";
    for (const e of ins) {
      e.style.width = k < 1 ? `${100 / k}%` : "";
      e.style.transform = k < 1 ? `scale(${k}) translateY(-50%)` : "";
    }
  };
  set(1);
  let k = Math.min(1, wall.clientHeight / head.scrollHeight);
  for (const e of ins) if (e.scrollWidth > e.clientWidth) k = Math.min(k, (e.parentElement!.clientWidth - 2) / e.scrollWidth);
  if (k < 1) set(k);
  // 縮めて行の折れ方が替わった後の高さで、もう一度だけ合わせる
  const tall = Math.min(1, ...ins.map((e) => e.parentElement!.clientHeight / (e.offsetHeight * k)));
  if (tall < 1) set(k * tall);
}

export function MiseLayer({ ref, omise, reduced, quiet, newsMark, newsAria, papers: PAPERS, onEnter, onMove, onBoard }: { ref: Ref<NaraHandle>; omise: Omise; reduced: boolean; quiet: boolean; newsMark: ReactNode; newsAria: string; /** 掲示板の貼り紙の数 */ papers: number; onEnter: (to: string, external: boolean) => void; /** 主役の店が替わった時 */ onMove: () => void; onBoard: () => void }) {
  const N = countOf(omise);
  const rootRef = useRef<HTMLDivElement>(null);
  // 店へ行って戻った時は、出かけた時の主役のまま開く（今の履歴の1件にだけ覚える）
  const [center, setCenter] = useState(() => {
    const st = window.history.state;
    // 店の中のトップへ戻る口で帰ってきた時は、その店。まだ主役を書いていない1件（帰ってきた直後）の時だけ見る
    const v = st?.omiseAt === undefined ? shopReturnAt(omise) : st?.stationSide === "back" ? Number(st?.omiseAt) : 0;
    return Number.isInteger(v) && v >= 0 && v < N ? v : 0;
  });
  const pos = useRef(center);
  const f = useRef(center);
  const base = useRef(center);
  const anim = useRef(0);
  const dragging = useRef(false);
  /** 人が動かした（払った・押した）動きの途中か。教える動きは数えない */
  const moved = useRef(false);
  const again = useRef<{ x: number; y: number; at: number } | null>(null);
  const widthRef = useRef(375);
  const plateW = useRef<number[]>([]);

  const place = (el: HTMLElement | null, l: number, t: number, w: number, h: number, z?: number) => {
    if (!el) return;
    el.style.transform = `translate(${l.toFixed(1)}px, ${t.toFixed(1)}px)`;
    el.style.width = `${w.toFixed(1)}px`;
    el.style.height = `${h.toFixed(1)}px`;
    if (z !== undefined) el.style.zIndex = String(z);
  };
  const last = useRef<MiseLayout | null>(null);
  /** 形3: 店 j の、手前の店に隠れていない横の範囲（画面の中だけ） */
  const seenOf = (L: MiseLayout, j: number, W: number): [number, number] => {
    const q = L.items[j];
    // 手前は、今いちばん大きい店（動いている途中でも合うように）
    const c = L.items.reduce((m, o, i) => (o.w > L.items[m].w ? i : m), 0);
    let l = Math.max(0, q.cx - q.w / 2);
    let r = Math.min(W, q.cx + q.w / 2);
    const way = Math.sign(j - c);
    for (let i = c; i !== j; i += way) {
      const o = L.items[i];
      if (way > 0) l = Math.max(l, o.cx + o.w / 2);
      else r = Math.min(r, o.cx - o.w / 2);
    }
    return [l, r];
  };
  /** 形3: キーボードで選んでいる店の枠。脇の店は主役の後ろに重なるので、枠だけを一番上に出す
   *  （押せる所ごと上へ出すと、主役の端を押した時に脇の店が取ってしまう） */
  const paintRing = (L: MiseLayout) => {
    const root = rootRef.current;
    const ring = root?.querySelector<HTMLElement>(".ms-ring");
    if (!root || !ring) return;
    const a = document.activeElement;
    const i = a instanceof HTMLElement && root.contains(a) && a.matches(".ms-hit:focus-visible") ? Number(a.dataset.ms) : -1;
    const q = L.items[i];
    ring.hidden = !q;
    if (!q) return;
    // 形3: 枠は、手前の店に隠れていない所だけを囲む（枠が、ほかの店の絵の上に出ないように）
    const [from, to] = omise === 3 ? seenOf(L, i, root.clientWidth) : [q.cx - q.w / 2, q.cx + q.w / 2];
    // 画面の端の店では、枠の線（外へ5px）が切れないように内側へ寄せる
    const l = Math.max(from, 5);
    const r = Math.min(to, root.clientWidth - 5);
    // 画面を縮めて店が見えなくなった時は、枠も消す（細い線だけが端に残らないように）
    if (r - l < SEEN) {
      ring.hidden = true;
      return;
    }
    place(ring, l, q.feet - q.h, r - l, q.h);
  };
  const showRing = () => {
    if (last.current) paintRing(last.current);
  };

  /** 形3: キーボードで選べるのは、手前の店と1軒隣。2軒隣は、半分より広く見えている時だけ（細くしか見えない店は、どの店を選んでいるか分からないため） */
  const paintTabs = (root: HTMLElement, L: MiseLayout, W: number) => {
    const c = pos.current;
    L.items.forEach((q, j) => {
      const el = root.querySelector<HTMLElement>(`[data-ms="${j}"]`);
      if (!el) return;
      const [l, r] = seenOf(L, j, W);
      const far = Math.abs(j - c);
      const t = far === 0 || (far === 1 && r - l >= SEEN) || (far === 2 && r - l > q.w / 2) ? 0 : -1;
      // 選べる店にも必ず書く。書いた店と書いていない店が混ざると、Safari の Tab が書いていない店を飛ばす
      if (el.getAttribute("tabindex") !== String(t)) el.setAttribute("tabindex", String(t));
    });
  };

  /** 今の画面の大きさで、店 at を手前にした時の並び */
  const layoutFor = (root: HTMLElement, hero: HTMLElement, at: number): MiseLayout => {
    const H = hero.clientHeight;
    const wall = root.querySelector<HTMLElement>(".ms-wall");
    const top = wall ? wall.offsetTop + wall.offsetHeight + 6 : 8;
    const ceil = bubbleCeil(hero);
    return miseLayout({ omise, W: hero.clientWidth, H, top, bottom: Math.floor(Number.isFinite(ceil) ? ceil : H - 100) - 5, plateW: plateW.current }, at);
  };

  const paint = () => {
    const root = rootRef.current;
    const hero = root?.closest<HTMLElement>(".st-hero");
    if (!root || !hero || hero.clientWidth < 1) return;
    const W = hero.clientWidth;
    widthRef.current = W;
    const L = layoutFor(root, hero, f.current);
    last.current = L;
    const big = Math.max(...L.items.map((q) => q.w));
    L.items.forEach((q, i) => {
      // 形3 は店どうしが重なるので、手前（大きい）の店を上にする
      const z = 2 + Math.round((omise === 3 ? q.w / big : q.k) * 10);
      place(root.querySelector(`[data-ms="${i}"]`), q.cx - q.w / 2, q.feet - q.h, q.w, q.h, z);
      const p = root.querySelector<HTMLElement>(`[data-ms-plate="${i}"]`);
      const small = plateFade(q.k);
      if (p) {
        p.style.transform = `translate(${q.plate.l.toFixed(1)}px, ${q.plate.t.toFixed(1)}px)`;
        p.style.opacity = small.toFixed(2);
        p.style.pointerEvents = small < 0.5 ? "none" : "";
        p.style.zIndex = String(14 + i);
      }
      const s = root.querySelector<HTMLElement>(`[data-ms-line="${i}"]`);
      if (s) {
        // 名札と店を結ぶ線（離れて置いた時だけ見える）
        const len = q.plate.t - q.feet;
        s.style.transform = `translate(${q.cx.toFixed(1)}px, ${q.feet.toFixed(1)}px)`;
        s.style.height = `${Math.max(0, len).toFixed(1)}px`;
        s.style.opacity = small.toFixed(2);
      }
      const c = root.querySelector<HTMLElement>(`[data-ms-cap="${i}"]`);
      if (c) {
        const a = capFade(omise, q.k);
        c.style.opacity = a.toFixed(2);
        c.style.visibility = a > 0 ? "visible" : "hidden";
      }
    });
    if (omise === 3 && f.current === pos.current) paintTabs(root, L, W);
    paintRing(L);
    const cap = root.querySelector<HTMLElement>(".ms-cap");
    place(cap, L.caption.l, L.caption.t, L.caption.r - L.caption.l, L.caption.b - L.caption.t);
    for (const k of ["prev", "next"] as const) place(root.querySelector(`[data-ms-go="${k}"]`), L[k].l, L[k].t, L[k].r - L[k].l, L[k].b - L[k].t);
    if (omise === 3) leave(hero, f.current);
    writeMise(hero, L);
  };
  const heroOf = () => rootRef.current?.closest<HTMLElement>(".st-hero") ?? null;
  /** まだ波紋を出していない、新しい主役（形3だけ） */
  const wave = useRef(-1);
  const still = useRef(reduced);
  /** 開いた時の1滴を、もう出したか・取りやめたか */
  const opened = useRef(false);
  still.current = reduced;
  /** 今の並びでの、店 i の広告の絵の広さ */
  const adArea = (i: number) => {
    const q = last.current?.items[i];
    if (!q) return 0;
    const u = q.w / PILLAR.W;
    return PILLAR.PW * PILLAR.PH * (panelScale(q.h / u) * u) ** 2;
  };
  const touching = useRef(0);
  /** 払い始めたら、触った波紋はまだ出さず、出ていれば静かに収める */
  const untouch = () => {
    window.clearTimeout(touching.current);
    const hero = heroOf();
    if (hero) soothe(hero);
  };
  const ripple = () => {
    const i = wave.current;
    const hero = heroOf();
    wave.current = -1;
    // 動きを減らす設定では波紋を出さず、いつもの絵だけにする
    if (i < 0 || !hero || still.current) return;
    // 輪は大きい1個だけ（Hop の決定 2026-12-27）。すぐに元の店へ戻った時は、残っている輪に足さない
    if (rippling(hero, i)) return;
    drip(hero, i, [swipeDrop(i)], adArea(i));
  };
  /** 触った所から波紋を広げる */
  const touch = (i: number, e: PointerEvent<HTMLElement>) => {
    const hero = heroOf();
    if (omise !== 3 || reduced || i !== pos.current || !hero) return;
    const r = e.currentTarget.getBoundingClientRect();
    const u = r.width / PILLAR.W;
    const k = panelScale(r.height / u) * u;
    const x = (e.clientX - (r.left + r.right) / 2) / (PILLAR.PW * k) + 0.5;
    const y = (e.clientY - (r.bottom - panelMid(r.height / u) * u)) / (PILLAR.PH * k) + 0.5;
    window.clearTimeout(touching.current);
    if (x > 0 && x < 1 && y > 0 && y < 1)
      touching.current = window.setTimeout(() => {
        if (!still.current && i === pos.current) drip(hero, i, [{ at: 0, x, y, a: 0.85 }], adArea(i), 2);
      }, TOUCH_WAIT);
  };
  const animateTo = (to: number) => {
    cancelAnimationFrame(anim.current);
    const from = f.current;
    if (reduced || Math.abs(from - to) < 1e-4) {
      moved.current = false;
      f.current = to;
      paint();
      ripple();
      return;
    }
    const t0 = performance.now();
    const step = (t: number) => {
      const k = clamp01((t - t0) / SETTLE_MS);
      f.current = from + (to - from) * (1 - Math.pow(1 - k, 3));
      paint();
      if (k >= WAVE_AT) ripple();
      if (k < 1) anim.current = requestAnimationFrame(step);
      else moved.current = false;
    };
    anim.current = requestAnimationFrame(step);
  };
  const goTo = (to: number) => {
    const t = Math.max(0, Math.min(N - 1, to));
    if (t !== pos.current) onMove();
    if (omise === 3 && t !== pos.current) {
      wave.current = t;
      // 先に店を替えたら、開いた時の1滴は出さない（替えた先の広告で輪が2個になる）
      opened.current = true;
    }
    pos.current = t;
    moved.current = true;
    // 形3: 選べる店は、動き終わった形で先に決める（動いている間に Tab を押しても、隣の店を飛ばさないように）
    const root = rootRef.current;
    const hero = heroOf();
    if (omise === 3 && root && hero && hero.clientWidth > 0) paintTabs(root, layoutFor(root, hero, t), hero.clientWidth);
    // 形3: 店を選んでいる時は、選んでいる所も新しい主役へ移る（見えない店に選んでいる枠を残さない。電車側の発車案内と同じ）
    const a = document.activeElement;
    if (omise === 3 && a instanceof HTMLElement && a.matches("[data-ms]") && rootRef.current?.contains(a)) rootRef.current.querySelector<HTMLElement>(`[data-ms="${t}"]`)?.focus({ preventScroll: true });
    animateTo(t);
    setCenter(t);
  };
  const api = useRef<NaraHandle>(null!);
  api.current = {
    grab() {
      if (reduced) return;
      dragging.current = true;
      moved.current = true;
      untouch();
      cancelAnimationFrame(anim.current);
      base.current = f.current;
    },
    drag(dx) {
      if (reduced || !dragging.current) return;
      let v = Math.max(pos.current - 1, Math.min(pos.current + 1, base.current - dx / (widthRef.current * SWIPE)));
      if (v < 0 || v > N - 1) {
        const over = v < 0 ? -v : v - (N - 1);
        const soft = PULL * (1 - Math.exp(-over / PULL));
        v = v < 0 ? -soft : N - 1 + soft;
      }
      f.current = v;
      cancelAnimationFrame(anim.current);
      anim.current = requestAnimationFrame(paint);
    },
    release(dx, v) {
      if (!reduced && !dragging.current) {
        if (f.current !== pos.current) animateTo(pos.current);
        return;
      }
      dragging.current = false;
      const flick = Math.abs(v) >= FLICK && Math.abs(dx) > 24 ? -Math.sign(v) : 0;
      const d = f.current - pos.current;
      let go = Math.abs(d) >= NEAR ? Math.sign(d) : 0;
      if (flick) go = d * flick < 0 && base.current === pos.current ? 0 : flick;
      if (reduced) go = Math.abs(dx) > 60 ? -Math.sign(dx) : 0;
      goTo(pos.current + go);
    },
    cancel() {
      if (!dragging.current) return;
      dragging.current = false;
      animateTo(pos.current);
    },
    step(d) {
      dragging.current = false;
      goTo(pos.current + d);
    },
    guide() {
      api.current.step(omise === 3 && pos.current === N - 1 ? -1 : 1);
    },
  };
  useImperativeHandle(ref, () => ({ grab: () => api.current.grab(), drag: (dx) => api.current.drag(dx), release: (dx, v) => api.current.release(dx, v), cancel: () => api.current.cancel(), step: (d) => api.current.step(d), guide: () => api.current.guide?.() }), []);

  const measure = () => {
    plateW.current = [...(rootRef.current?.querySelectorAll<HTMLElement>("[data-ms-plate]") ?? [])].map((p) => p.offsetWidth);
  };
  useLayoutEffect(() => {
    if (rootRef.current) fitWall(rootRef.current);
    measure();
    paint();
  });
  useEffect(() => {
    const root = rootRef.current;
    const hero = root?.closest<HTMLElement>(".st-hero");
    if (!root || !hero) return;
    let raf = 0;
    const redo = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        fitWall(root);
        measure();
        paint();
      });
    };
    const ro = new ResizeObserver(redo);
    ro.observe(hero);
    hero.querySelectorAll(".st-bubble-wrap, .ms-wall, .ms-wall-h, .ms-plate").forEach((x) => ro.observe(x));
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      cancelAnimationFrame(anim.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // お店側を開いた時・読み直した時・店から戻った時に、1滴だけ落とす（払う前の人にも、触れる物だと伝わるように）。
  // 窓を閉じただけの時は出さない。動きを減らす設定では出さない
  useEffect(() => {
    const hero = heroOf();
    if (omise !== 3 || !hero) return;
    if (reduced) return calm(hero);
    if (quiet || opened.current) return;
    const t = window.setTimeout(() => {
      if (opened.current) return;
      opened.current = true;
      if (!dragging.current) drip(hero, pos.current, [swipeDrop(pos.current)], adArea(pos.current));
    }, FIRST_DROP);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced, quiet, omise]);
  useEffect(() => {
    const hero = heroOf();
    return () => {
      window.clearTimeout(touching.current);
      if (hero) calm(hero);
    };
  }, []);
  // 見えている間だけ、今の主役を履歴の1件に書く（窓が開いている間の履歴には書かない）
  useEffect(() => {
    if (quiet) return;
    const st = window.history.state;
    if (st && typeof st === "object" && st.overlay) return;
    window.history.replaceState({ ...(st ?? {}), omiseAt: center }, "");
  }, [center, quiet]);
  // 開いて少しした後に1回だけ、次の店が寄って戻る（払えると分かるように）。先に触った人・動きを減らす設定の人には出さない
  useEffect(() => {
    if (reduced || quiet) return;
    const key = `${HINT.key}-${omise}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
    } catch {
      return;
    }
    let raf = 0;
    const stop = () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
      window.removeEventListener("pointerdown", stop, true);
      window.removeEventListener("keydown", stop, true);
      if (!dragging.current && f.current !== pos.current) animateTo(pos.current);
      try {
        window.sessionStorage.setItem(key, "1");
      } catch {
        /* 覚えられない端末では、開くたびに1回出る */
      }
    };
    const timer = window.setTimeout(() => {
      const from = pos.current;
      const dir = from < N - 1 ? 1 : -1;
      const t0 = performance.now();
      const step = (t: number) => {
        if (dragging.current || pos.current !== from) return;
        const k = clamp01((t - t0) / HINT.ms);
        f.current = k < 1 ? from + dir * HINT.by * Math.sin(Math.PI * k) ** 2 : from;
        paint();
        if (k < 1) raf = requestAnimationFrame(step);
        else stop();
      };
      raf = requestAnimationFrame(step);
    }, HINT.wait);
    window.addEventListener("pointerdown", stop, true);
    window.addEventListener("keydown", stop, true);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
      window.removeEventListener("pointerdown", stop, true);
      window.removeEventListener("keydown", stop, true);
      if (!dragging.current && f.current !== pos.current) {
        f.current = pos.current;
        paint();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced, quiet]);

  /** 形3: 脇の店は重なって並び、横44pxまで広げた押せる所が隣の店の絵にかかる。押した所の絵の店を選ぶ（絵の外なら一番近い店） */
  const aim = (i: number, e: MouseEvent) => {
    const hit = e.currentTarget;
    const root = rootRef.current;
    if (omise !== 3 || e.detail === 0 || !root || i === pos.current || !hit.classList.contains("ms-hit")) return i;
    // 押した点の一番上がこの店でない時と、ちょうど真ん中の時は、指ではなく名前で選ばれた物（読み上げなど）。選ばれた店のままにする
    const q = hit.getBoundingClientRect();
    const middle = Math.hypot(e.clientX - (q.left + q.right) / 2, e.clientY - (q.top + q.bottom) / 2) < 0.8;
    if (middle || document.elementFromPoint(e.clientX, e.clientY)?.closest(".ms-hit") !== hit) return i;
    let best = i;
    let near = Infinity;
    let wide = 0;
    root.querySelectorAll<HTMLElement>("[data-ms]").forEach((el, j) => {
      if (j === pos.current) return;
      const r = el.getBoundingClientRect();
      const d = Math.max(r.left - e.clientX, e.clientX - r.right, 0);
      // 重なった所は、手前（大きい）の店
      if (d < near || (d === near && r.width > wide)) [best, near, wide] = [j, d, r.width];
    });
    return best;
  };
  /** 主役は店に入る。脇は、押すと主役になる */
  const press = (at: number) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const i = aim(at, e);
    // 押した場所の分かる押し方だけ止める。detail が 0 の押し方（Chrome と Safari の Enter など）は止めない。
    // 読み上げや Firefox の Enter は 1 で来る物があり、その時は同じ所の2度押しと同じ扱いになる
    const g = again.current;
    if (omise === 3 && e.detail > 0 && g && performance.now() - g.at < AGAIN.ms && Math.hypot(e.clientX - g.x, e.clientY - g.y) <= AGAIN.px) {
      e.preventDefault();
      return;
    }
    if (i !== pos.current) {
      e.preventDefault();
      again.current = { x: e.clientX, y: e.clientY, at: performance.now() };
      goTo(i);
      return;
    }
    // 店がまだ動いている間に触った時は、入らない（止めるつもりの指で店へ移らないように）。
    // 形3は、教える動きの間に触った時だけは入る（人が動かした物ではないので、押した店が決まっている）
    if ((omise !== 3 || moved.current) && Math.abs(f.current - pos.current) > 0.08) {
      e.preventDefault();
      return;
    }
    const s = SHOPS[i];
    if (!s) {
      e.preventDefault();
      onBoard();
    } else {
      e.preventDefault();
      onEnter(s.to, !!s.external);
    }
  };
  const nameOf = (i: number) => SHOPS[i]?.name ?? UI.bulletinTitle;
  const parts = (i: number) =>
    (SHOPS[i]?.nameParts ?? [nameOf(i)]).map((p, j) => (
      <Fragment key={j}>
        {j > 0 && <wbr />}
        {p}
      </Fragment>
    ));
  /** 貼り紙。形3の壁の掲示板では、新着の印をお知らせの紙に付ける（見出しの横に置くと、4枚の幅が取れない） */
  const papers = (mark?: ReactNode) => (
    <span className="ms-papers" aria-hidden="true">
      {[UI.bulletinNews, UI.bulletinTerms, UI.bulletinPrivacy, UI.bulletinContact].map((t, i) => (
        <span key={t}>
          {omise === 3 ? (
            <span className="ms-paper-in">
              <b>{ph(t)}</b>
              {i === 0 && mark}
            </span>
          ) : (
            <>
              <b>{ph(t)}</b>
              {i === 0 && mark}
            </>
          )}
        </span>
      ))}
    </span>
  );
  const arrow = (k: "prev" | "next") => {
    const to = center + (k === "prev" ? -1 : 1);
    const ok = to >= 0 && to < N;
    return (
      <button type="button" className="nb-arrow ms-go" data-ms-go={k} aria-disabled={ok ? undefined : true} onClick={() => ok && api.current.step(k === "prev" ? -1 : 1)} aria-label={ok ? OMISE.toAria(nameOf(to)) : OMISE.endAria(k)}>
        <span aria-hidden="true">{k === "prev" ? LAYER.centerPrev : LAYER.centerNext}</span>
      </button>
    );
  };
  const cur = SHOPS[center];
  return (
    <div ref={rootRef} className={`st-plates ms-layer is-o${omise}`}>
      <h2 className="st-visually-hidden">{UI.shopsTitle}</h2>
      {omise !== 1 && (
        <button type="button" className="ms-wall ms-board" onClick={onBoard} aria-label={`${LAYER.backBoardOpenAria(PAPERS)}${newsAria}`}>
          <span className="ms-wall-h" aria-hidden="true">
            {UI.bulletinTitle}
            {omise !== 3 && newsMark}
          </span>
          {papers(omise === 3 ? newsMark : undefined)}
        </button>
      )}
      {Array.from({ length: N }, (_, i) => {
        const s = SHOPS[i];
        const main = i === center;
        const aria = !main ? OMISE.toAria(nameOf(i)) : s ? `${s.fullName ? `${s.fullName}（${s.name}）` : s.name}` : `${LAYER.backBoardOpenAria(PAPERS)}${newsAria}`;
        return (
          <Fragment key={i}>
            {s ? (
              <a className={`ms-hit${main ? " is-main" : ""}`} data-ms={i} href={s.to} aria-label={aria} aria-describedby={main ? `ms-line-${i}` : undefined} onClick={press(i)} onPointerDown={(e) => touch(i, e)} onFocus={showRing} onBlur={showRing} draggable={false} />
            ) : (
              <button type="button" className={`ms-hit ms-board is-stand${main ? " is-main" : ""}`} data-ms={i} aria-label={aria} onClick={press(i)}>
                {papers()}
              </button>
            )}
            {/* 形3 は、脇の店に札を付けない（2026-12-26 Hop の決定）。名前は、押せる所の読み上げの名前に残す */}
            {omise !== 3 && (
              <>
                <span className="ms-line" data-ms-line={i} aria-hidden="true" />
                <span className="st-plate ms-plate" data-ms-plate={i} aria-hidden="true" onClick={press(i)}>
                  <span>{parts(i)}</span>
                  {!s && newsMark && <i className="ms-dot" />}
                </span>
              </>
            )}
          </Fragment>
        );
      })}
      {omise === 3 && <span className="ms-ring" aria-hidden="true" hidden />}
      {arrow("prev")}
      <div className="ms-cap">
        {Array.from({ length: N }, (_, i) => (
          <a key={i} className="ms-cap-in" data-ms-cap={i} href={SHOPS[i]?.to ?? "#"} tabIndex={-1} aria-hidden="true" onClick={press(i)} draggable={false}>
            <span className="ms-cap-name">
              {nameOf(i)}
              {!SHOPS[i] && newsMark}
            </span>
            <span className="ms-cap-line" id={`ms-line-${i}`}>
              <Line c={SHOPS[i]?.line ?? OMISE.boardLine} />
            </span>
          </a>
        ))}
      </div>
      {arrow("next")}
      <p className="st-visually-hidden" aria-live="polite">
        {OMISE.nowAria(cur?.name ?? UI.bulletinTitle, center + 1, N)}
      </p>
    </div>
  );
}
