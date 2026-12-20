// 重ねる形（タブ付きカード）の試作 2026-12-20。動くのはこの枝の確認用の住所と手元だけ。本線へ入れる前に外すか決める。
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

const PREVIEW_HOSTS = ["feature-fc-other-deadlines.hop-up-tools.pages.dev", "localhost", "127.0.0.1"];
const isPreviewHost = () => typeof window !== "undefined" && PREVIEW_HOSTS.includes(window.location.hostname);

export type KasaneConfig = { cards: 3 | 4; mae: "auto" | "nenpyo" | "kotei"; ugoki: "first" | "itsumo" };

/** ?kasane=4（既定）/ 3 / 0（今の形）、&mae=nenpyo / kotei、&ugoki=itsumo。確認用の住所と手元以外では null。127.0.0.1 は印が無ければ今の形（事前描画の写しと機械の検査が使うため） */
export function kasaneConfig(): KasaneConfig | null {
  if (!isPreviewHost()) return null;
  const q = new URLSearchParams(window.location.search);
  const k = q.get("kasane");
  if (k === "0") return null;
  if (k === null && window.location.hostname === "127.0.0.1") return null;
  const mae = q.get("mae");
  return {
    cards: k === "3" ? 3 : 4,
    mae: mae === "nenpyo" ? "nenpyo" : mae === "kotei" ? "kotei" : "auto",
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

const todayKey = () => new Date().toDateString();

type Seen = { day: string | null; prev: number | null; last: number | null };
function readSeen(): Seen {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (!raw) return { day: null, prev: null, last: null };
    const v = JSON.parse(raw);
    if (typeof v === "number") return { day: null, prev: null, last: v > 0 ? v : null }; // 前の形（時刻だけ）
    const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : null);
    return { day: typeof v?.day === "string" ? v.day : null, prev: num(v?.prev), last: num(v?.last) };
  } catch { return { day: null, prev: null, last: null }; }
}

/** 新着の物差しにする前回の時刻。日付単位: その日最初に開いた時の前回の時刻を、その日の間は持ち続ける */
export function previousVisit(): number | null {
  const s = readSeen();
  return s.day === todayKey() ? s.prev : s.last;
}

/** 画面にデータを出した後に呼ぶ。今日の前回の時刻は変えず、最後に開いた時刻だけ今にする */
function writeVisit() {
  try {
    const s = readSeen();
    const day = todayKey();
    const prev = s.day === day ? s.prev : s.last;
    localStorage.setItem(SEEN_KEY, JSON.stringify({ day, prev, last: Date.now() }));
  } catch { /* 書けない端末は毎回はじめて扱い */ }
}

/** 前回より後に棚へ入った物。前回が無ければ24時間以内に入った物 */
export function isFresh(createdAt: string | undefined, prev: number | null, nowMs: number): boolean {
  if (!createdAt) return false;
  const t = Date.parse(createdAt);
  if (Number.isNaN(t)) return false;
  return prev !== null ? t > prev : nowMs - t < 86400000;
}

function shouldAnimate(ugoki: KasaneConfig["ugoki"]): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if (ugoki === "itsumo") return true;
  try { return localStorage.getItem(ANIM_DAY_KEY) !== todayKey(); } catch { return true; }
}

export type KasaneGo = (key: string) => void;
export type KasaneCard = {
  key: string;
  label: string;
  count: number;
  near: number;
  fresh: number;
  busy?: boolean;
  content: ReactNode | ((go: KasaneGo) => ReactNode);
  overlay?: ReactNode;
};

const DURATION = 420;
const EASE = "cubic-bezier(0.4, 0, 0.2, 1)";
// 動いている間だけ、上がってくるカードの上の縁に影を付ける
const LIFT = "0 -8px 20px rgba(0,0,0,0.16)";
const LIFT_NONE = "0 -8px 20px rgba(0,0,0,0)"; // 下で待っている間は、影がカードの置き場の下の端ににじまないよう透明にしておく
const cap = (n: number) => (n > 99 ? "99+" : String(n));

/** カードの中の見出し・凡例・絞り込みを畳む開閉 */
export function FoldButton({ label, open, onToggle, controls, busy = false }: { label: string; open: boolean; onToggle: () => void; controls: string; busy?: boolean }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className="shrink-0 flex items-center gap-0.5 h-11 pl-1 text-[0.6875rem] font-bold text-outline hover:text-primary cursor-pointer transition-colors whitespace-nowrap"
    >
      {label}
      {busy && <span className="px-1 leading-4 bg-primary text-on-primary-fixed">絞り込み中</span>}
      <span className="material-symbols-outlined text-base" aria-hidden="true">{open ? "expand_less" : "expand_more"}</span>
    </button>
  );
}

export function Kasane({ cards, front, ugoki, modal = false }: { cards: KasaneCard[]; front: string; ugoki: KasaneConfig["ugoki"]; modal?: boolean }) {
  const [animate] = useState(() => shouldAnimate(ugoki));
  // 重なる順: 手前に残るカードを最後に
  const [order] = useState(() => [...cards.map((c) => c.key).filter((k) => k !== front), front]);
  const [phase, setPhase] = useState<"anim" | "done">(animate ? "anim" : "done");
  // selected: 読み上げとキーボードの「選ばれている」カード（最初から手前）。shownTab: 見た目の下線（動きに合わせて移る）
  const [selected, setSelected] = useState(front);
  const [shownTab, setShownTab] = useState(animate ? order[0] : front);
  const panels = useRef<Record<string, HTMLDivElement | null>>({});
  const stage = useRef<HTMLDivElement | null>(null);
  const running = useRef<Animation[]>([]);
  const settled = useRef(!animate);

  // データを画面に出した後に、今日の前回の時刻を書く
  useEffect(() => { writeVisit(); }, []);

  function finish() {
    setPhase("done");
    if (ugoki !== "itsumo") {
      try { localStorage.setItem(ANIM_DAY_KEY, todayKey()); } catch { /* 書けない端末は毎回動く */ }
    }
  }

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
        setShownTab(k);
        finish();
      };
      running.current.push(a);
    });
    if (!ok) { settled.current = true; running.current.forEach((a) => a.cancel()); running.current = []; setShownTab(front); finish(); }
    // 見た目の下線は、いま上がってきているカードに合わせて順に移す（動きの時刻から読むので、止めても合う）
    let raf = 0;
    const follow = () => {
      if (settled.current) return;
      const list = running.current;
      let cur = -1;
      list.forEach((a, i) => { if (Number(a.currentTime ?? 0) >= i * stagger + DURATION * 0.55) cur = i; });
      if (cur >= 0) setShownTab(order[cur]);
      raf = requestAnimationFrame(follow);
    };
    if (ok) raf = requestAnimationFrame(follow);
    return () => { cancelAnimationFrame(raf); running.current.forEach((a) => a.cancel()); running.current = []; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 落ち着いた時に、居場所がカードの中（押せなくなっていた所）なら手前のタブへ移す
  useEffect(() => {
    if (phase !== "done") return;
    const a = document.activeElement;
    if (a && stage.current?.contains(a)) document.getElementById(`kasane-tab-${selected}`)?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  function select(k: string) {
    if (!settled.current) {
      settled.current = true;
      running.current.forEach((a) => a.cancel());
      running.current = [];
      finish();
    }
    setSelected(k);
    setShownTab(k);
  }
  const go: KasaneGo = (k) => {
    select(k);
    requestAnimationFrame(() => document.getElementById(`kasane-tab-${k}`)?.focus());
  };

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const i = cards.findIndex((c) => c.key === selected);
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

  const anim = phase === "anim";
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div
        role="tablist"
        aria-label="締切のカード"
        className="grid shrink-0 gap-px"
        style={{ gridTemplateColumns: `repeat(${cards.length}, minmax(0, 1fr))` }}
        onKeyDown={onKeyDown}
        inert={modal}
      >
        {cards.map((c) => {
          const on = c.key === shownTab;
          const name = `${c.label} ${c.count}件${c.near > 0 ? ` 締切間近 ${c.near}件` : ""}${c.fresh > 0 ? ` 新着 ${c.fresh}件` : ""}${c.busy ? " 絞り込み中" : ""}`;
          return (
            <button
              key={c.key}
              type="button"
              role="tab"
              id={`kasane-tab-${c.key}`}
              aria-controls={`kasane-panel-${c.key}`}
              aria-selected={c.key === selected}
              aria-label={name}
              tabIndex={c.key === selected ? 0 : -1}
              onClick={() => select(c.key)}
              className={`flex flex-col items-start justify-start min-w-0 min-h-11 pl-4 pr-0.5 pt-2 pb-1.5 text-left cursor-pointer transition-colors border-b-2 ${
                on ? "bg-surface-container-lowest text-primary border-primary" : "bg-surface-container text-secondary border-transparent hover:text-primary"
              }`}
            >
              <span className="flex items-baseline gap-1 w-full min-w-0 text-[0.6875rem] font-bold tracking-widest leading-tight">
                <span className="truncate">{c.label}</span>
                <span className="shrink-0">{c.count}</span>
                {c.busy && (
                  <svg className="shrink-0 self-center" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                    <polygon points="0.5,1 9.5,1 6,5 6,9.5 4,8.5 4,5" fill="currentColor" />
                  </svg>
                )}
              </span>
              <span className="flex mt-1 min-h-4 max-w-full overflow-hidden whitespace-nowrap text-[0.625rem] font-bold leading-4" aria-hidden="true">
                {c.near > 0 && <span className="px-[3px] bg-error text-white">間近 {cap(c.near)}</span>}
                {c.fresh > 0 && <span className="px-[3px] bg-primary text-on-primary-fixed">新着 {cap(c.fresh)}</span>}
              </span>
            </button>
          );
        })}
      </div>
      <div ref={stage} className="relative flex-1 min-h-0 overflow-hidden" data-kasane-stage>
        {cards.map((c) => {
          const shown = anim || c.key === selected;
          const z = anim ? order.indexOf(c.key) + 1 : c.key === selected ? 1 : 0;
          return (
            <div
              key={c.key}
              ref={(el) => { panels.current[c.key] = el; }}
              role="tabpanel"
              id={`kasane-panel-${c.key}`}
              aria-labelledby={`kasane-tab-${c.key}`}
              inert={!shown || anim}
              className="absolute inset-0 bg-surface-container-lowest"
              style={{ zIndex: z, visibility: shown ? "visible" : "hidden" }}
            >
              <div className="absolute inset-0 overflow-y-auto overscroll-contain px-4 outline-none" data-kasane-scroll={c.key} tabIndex={-1} inert={modal}>
                {typeof c.content === "function" ? c.content(go) : c.content}
              </div>
              {c.overlay}
            </div>
          );
        })}
      </div>
    </div>
  );
}
