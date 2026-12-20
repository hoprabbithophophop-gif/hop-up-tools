// 重ねる形（タブ付きカード）の試作 2026-12-20。動くのはこの枝の確認用の住所と手元だけ。本線へ入れる前に外すか決める。
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

const PREVIEW_HOSTS = ["feature-fc-other-deadlines.hop-up-tools.pages.dev", "localhost", "127.0.0.1"];
const isPreviewHost = () => typeof window !== "undefined" && PREVIEW_HOSTS.includes(window.location.hostname);

export type KasaneConfig = { cards: 3 | 4; mae: "auto" | "nenpyo"; ugoki: "first" | "itsumo" };

/** ?kasane=4（既定）/ 3 / 0（今の形）、&mae=nenpyo、&ugoki=itsumo。確認用の住所と手元以外では null */
export function kasaneConfig(): KasaneConfig | null {
  if (!isPreviewHost()) return null;
  const q = new URLSearchParams(window.location.search);
  const k = q.get("kasane");
  if (k === "0") return null;
  return {
    cards: k === "3" ? 3 : 4,
    mae: q.get("mae") === "nenpyo" ? "nenpyo" : "auto",
    ugoki: q.get("ugoki") === "itsumo" ? "itsumo" : "first",
  };
}

/** 画面の切り替えで住所の印が消えないよう、確認用の住所では見比べの印を持ち越す */
export function keepPreviewParams(current: URLSearchParams): Record<string, string> {
  if (!isPreviewHost()) return {};
  const keep: Record<string, string> = {};
  for (const k of ["kasane", "mae", "ugoki", "mihon"]) {
    const v = current.get(k);
    if (v !== null) keep[k] = v;
  }
  return keep;
}

export const NEAR_MS = 72 * 3600000;
const SEEN_KEY = "fc-kasane-seen";
const ANIM_DAY_KEY = "fc-kasane-anim-day";

let prevVisitCache: number | null | undefined;
/** 前回この画面を開いた時刻（ページを読み込むたびに1回だけ読み、今の時刻に書き換える） */
export function previousVisit(): number | null {
  if (prevVisitCache !== undefined) return prevVisitCache;
  let prev: number | null = null;
  try {
    const v = Number(localStorage.getItem(SEEN_KEY));
    prev = Number.isFinite(v) && v > 0 ? v : null;
    localStorage.setItem(SEEN_KEY, String(Date.now()));
  } catch { /* 書けない端末は毎回はじめて扱い */ }
  prevVisitCache = prev;
  return prev;
}

/** 前回より後に棚へ入った物。前回が無ければ24時間以内に入った物 */
export function isFresh(createdAt: string | undefined, prev: number | null, nowMs: number): boolean {
  if (!createdAt) return false;
  const t = Date.parse(createdAt);
  if (Number.isNaN(t)) return false;
  return prev !== null ? t > prev : nowMs - t < 86400000;
}

const todayKey = () => new Date().toDateString();

function shouldAnimate(ugoki: KasaneConfig["ugoki"]): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if (ugoki === "itsumo") return true;
  try { return localStorage.getItem(ANIM_DAY_KEY) !== todayKey(); } catch { return true; }
}

export type KasaneCard = {
  key: string;
  label: string;
  count: number;
  near: number;
  fresh: number;
  content: ReactNode;
  overlay?: ReactNode;
};

const DURATION = 420;
const EASE = "cubic-bezier(0.4, 0, 0.2, 1)";
// 動いている間だけ、上がってくるカードの上の縁に影を付ける（DESIGN.md の機能シャドウの濃さ）
const LIFT = "0 -6px 16px rgba(0,0,0,0.12)";
const LIFT_NONE = "0 -6px 16px rgba(0,0,0,0)"; // 下で待っている間は、影がカードの置き場の下の端ににじまないよう透明にしておく

/** カードの中の見出し・凡例・絞り込みを畳む開閉 */
export function FoldButton({ label, open, onToggle, controls, busy = false }: { label: string; open: boolean; onToggle: () => void; controls: string; busy?: boolean }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className="ml-auto shrink-0 flex items-center gap-0.5 h-11 pl-1 text-[0.6875rem] font-bold text-outline hover:text-primary cursor-pointer transition-colors whitespace-nowrap"
    >
      {label}
      {busy && <span className="px-1 leading-4 bg-primary text-on-primary-fixed">絞り込み中</span>}
      <span className="material-symbols-outlined text-base" aria-hidden="true">{open ? "expand_less" : "expand_more"}</span>
    </button>
  );
}

export function Kasane({ cards, front, ugoki }: { cards: KasaneCard[]; front: string; ugoki: KasaneConfig["ugoki"] }) {
  const [animate] = useState(() => shouldAnimate(ugoki));
  // 重なる順: 手前に残るカードを最後に
  const [order] = useState(() => [...cards.map((c) => c.key).filter((k) => k !== front), front]);
  const [phase, setPhase] = useState<"anim" | "done">(animate ? "anim" : "done");
  const [active, setActive] = useState(animate ? order[0] : front);
  const panels = useRef<Record<string, HTMLDivElement | null>>({});
  const running = useRef<Animation[]>([]);
  const settled = useRef(!animate);

  useLayoutEffect(() => {
    if (!animate) return;
    const stagger = order.length >= 4 ? 180 : 240;
    let ok = true;
    order.forEach((k, i) => {
      const el = panels.current[k];
      if (!el || typeof el.animate !== "function") { ok = false; return; }
      const a = el.animate([{ transform: "translateY(100%)", boxShadow: LIFT_NONE }, { transform: "translateY(0)", boxShadow: LIFT }], {
        duration: DURATION, delay: i * stagger, easing: EASE, fill: "backwards",
      });
      a.onfinish = () => {
        if (settled.current || i !== order.length - 1) return;
        settled.current = true;
        setActive(k);
        setPhase("done");
      };
      running.current.push(a);
    });
    if (!ok) { settled.current = true; running.current.forEach((a) => a.cancel()); running.current = []; setPhase("done"); setActive(front); }
    // タブの選択は、いま上がってきているカードに合わせて順に移す（動きの時刻から読むので、止めても合う）
    let raf = 0;
    const follow = () => {
      if (settled.current) return;
      const list = running.current;
      let cur = -1;
      // 上がり始めて3分の1を過ぎた（画面の半分ほどまで来た）カードを「いま来たカード」とする
      list.forEach((a, i) => { if (Number(a.currentTime ?? 0) >= i * stagger + DURATION * 0.35) cur = i; });
      if (cur >= 0) setActive(order[cur]);
      raf = requestAnimationFrame(follow);
    };
    if (ok) raf = requestAnimationFrame(follow);
    return () => { cancelAnimationFrame(raf); running.current.forEach((a) => a.cancel()); running.current = []; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!animate || ugoki === "itsumo") return;
    try { localStorage.setItem(ANIM_DAY_KEY, todayKey()); } catch { /* 書けない端末は毎回動く */ }
  }, [animate, ugoki]);

  function select(k: string) {
    settled.current = true;
    if (running.current.length > 0) { running.current.forEach((a) => a.cancel()); running.current = []; }
    setPhase("done");
    setActive(k);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const i = cards.findIndex((c) => c.key === active);
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % cards.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + cards.length) % cards.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = cards.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const k = cards[next].key;
    select(k);
    document.getElementById(`kasane-tab-${k}`)?.focus();
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div
        role="tablist"
        aria-label="締切のカード"
        className="grid shrink-0 gap-px"
        style={{ gridTemplateColumns: `repeat(${cards.length}, minmax(0, 1fr))` }}
        onKeyDown={onKeyDown}
      >
        {cards.map((c) => {
          const on = c.key === active;
          const name = `${c.label} ${c.count}件${c.near > 0 ? ` 期限間近 ${c.near}件` : ""}${c.fresh > 0 ? ` 新着 ${c.fresh}件` : ""}`;
          return (
            <button
              key={c.key}
              type="button"
              role="tab"
              id={`kasane-tab-${c.key}`}
              aria-controls={`kasane-panel-${c.key}`}
              aria-selected={on}
              aria-label={name}
              tabIndex={on ? 0 : -1}
              onClick={() => select(c.key)}
              className={`flex flex-col items-start justify-start min-h-11 px-2 pt-2 pb-1.5 text-left cursor-pointer transition-colors border-b-2 ${
                on ? "bg-surface-container-lowest text-primary border-primary" : "bg-surface-container text-outline border-transparent hover:text-primary"
              }`}
            >
              <span className="flex items-baseline gap-1 w-full min-w-0 text-[0.6875rem] font-bold tracking-widest leading-tight">
                <span className="truncate">{c.label}</span>
                <span className="shrink-0">{c.count}</span>
              </span>
              <span className="flex flex-wrap gap-1 mt-1 min-h-4" aria-hidden="true">
                {c.near > 0 && (
                  <span className="text-[0.5625rem] font-bold leading-4 px-1 bg-error text-white whitespace-nowrap">間近 {c.near}</span>
                )}
                {c.fresh > 0 && (
                  <span className="text-[0.5625rem] font-bold leading-4 px-1 bg-primary text-on-primary-fixed whitespace-nowrap">新着 {c.fresh}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div className="relative flex-1 min-h-0 overflow-hidden">
        {cards.map((c) => {
          const shown = phase === "anim" || c.key === active;
          const z = phase === "anim" ? order.indexOf(c.key) + 1 : c.key === active ? 1 : 0;
          return (
            <div
              key={c.key}
              ref={(el) => { panels.current[c.key] = el; }}
              role="tabpanel"
              id={`kasane-panel-${c.key}`}
              aria-labelledby={`kasane-tab-${c.key}`}
              inert={!shown}
              className="absolute inset-0 bg-surface-container-lowest"
              style={{ zIndex: z, visibility: shown ? "visible" : "hidden" }}
            >
              <div className="absolute inset-0 overflow-y-auto overscroll-contain px-4" data-kasane-scroll={c.key}>
                {c.content}
              </div>
              {c.overlay}
            </div>
          );
        })}
      </div>
    </div>
  );
}
