// ?an=5（見上げる形・ゆがめない版）の文字の層: 電車の脇か間に吊る発車案内・電車の見えない押せる所・中央を替える札・今何本目かの点。
// 置き場所と大きさは ./narabe.ts の1つの計算から取り、同じ値を立体と平面の絵へ渡す（./narabeBus.ts）。立体が出る前も後も同じ部品のまま
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type KeyboardEvent, type Ref } from "react";
import { CopyText } from "./parts";
import { LAYER } from "./copy";
import { Count, LINES4, LINE_DOT, LINE_NAME, Marks, hangBody, hangRowList, stateLabel, type FilterMark, type Items4, type Line4, type LineState, type Zentai } from "./layers";
import { PULL, SWIPE, boardDims, layoutAt, makePlan, mod, warmPlan, type Narabe, type Plan } from "./narabe";
import { writeLayout } from "./narabeBus";
import { plateBand } from "./plateLayout";
import "./narabe.css";

const N = LINES4.length;
const SETTLE_MS = 280;
/** 離した時に1本進める、払いの速さ（px/ms）と、進んだ量 */
const FLICK = 0.2;
const NEAR_HALF = 0.4;

export interface NaraHandle {
  /** 指を置いた所からの横の動き（px）。指についてくる */
  drag(dx: number): void;
  /** 指を離した。v は離す直前の速さ（px/ms） */
  release(dx: number, v: number): void;
  /** 1本ぶん替える（札・キーボード・トラックパッド） */
  step(d: 1 | -1): void;
}

export function NarabeLayer({
  ref,
  narabe,
  center,
  onCenter,
  reduced,
  states,
  cur,
  now,
  newSinceOf,
  emptyText,
  filter,
  zentai,
  onOpen,
}: {
  ref: Ref<NaraHandle>;
  narabe: Narabe;
  center: number;
  onCenter: (i: number) => void;
  reduced: boolean;
  states: Record<Line4, LineState>;
  cur: Items4;
  now: number;
  newSinceOf: (l: Line4) => number;
  emptyText: string;
  filter: FilterMark | null;
  zentai: Zentai;
  onOpen: (l: Line4) => void;
}) {
  const ring = narabe !== 1;
  const rootRef = useRef<HTMLDivElement>(null);
  /** 止まる先（2・3 は輪なので 0〜3 を越えて増減する）と、今の位置 */
  const pos = useRef(center);
  const f = useRef(center);
  const anim = useRef(0);
  const plan = useRef<{ key: string; P: Plan } | null>(null);

  /** 親の景色の箱（親の ref は子の処理より後に付くので、自分の位置から探す） */
  const heroOf = () => rootRef.current?.closest<HTMLElement>(".st-hero") ?? null;

  /** 画面の大きさ・帯・見出しの幅が替わった時だけ、並べ方の決まりを作り直す */
  const ensurePlan = () => {
    const hero = heroOf();
    const root = rootRef.current;
    if (!hero || !root) return null;
    const W = hero.clientWidth;
    const H = hero.clientHeight;
    if (W < 1 || H < 1) return null;
    const band = plateBand(hero);
    const top = Math.round(Number.isFinite(band.top) ? band.top : 8);
    const bottom = Math.round(Number.isFinite(band.bottom) ? band.bottom : H - 8);
    const labelW = LINES4.map((l) => Math.max(46, Math.ceil(root.querySelector<HTMLElement>(`[data-board="${l}"] .nb-side`)?.offsetWidth ?? 0) + 12));
    const key = `${W}x${H}|${top}|${bottom}|${labelW}`;
    if (plan.current?.key === key) return plan.current.P;
    const d = boardDims(W);
    const P = makePlan({ narabe, W, H, top, bottom, labelW, labelH: d.label, centerW: d.centerW, centerMinW: d.minW, centerH: d.center });
    plan.current = { key, P };
    root.style.setProperty("--nb-in", `${P.centerW - 4}px`);
    return P;
  };

  const paint = () => {
    const hero = heroOf();
    const root = rootRef.current;
    const P = plan.current?.P;
    if (!hero || !root || !P) return;
    const L = layoutAt(P, f.current);
    // 止まった所では画素の境目にそろえる（字がにじまない）
    const rest = Math.abs(f.current - Math.round(f.current)) < 1e-4;
    const px = (v: number) => (rest ? Math.round(v) : v).toFixed(2);
    LINES4.forEach((l, i) => {
      const b = L.boards[i];
      const n = L.trains[i].nose;
      const el = root.querySelector<HTMLElement>(`[data-board="${l}"]`);
      if (el) {
        el.style.transform = `translate(${px(b.l)}px, ${px(b.t)}px)`;
        el.style.width = `${px(b.r - b.l)}px`;
        el.style.height = `${px(b.b - b.t)}px`;
        el.style.setProperty("--k", b.k.toFixed(3));
        // 見えないほど薄い間も、選んでいる所を失わないように visibility では消さない
        el.style.opacity = b.a.toFixed(2);
        el.style.pointerEvents = b.a < 0.3 ? "none" : "";
        el.style.zIndex = String(2 + Math.round(b.k * 10));
        // 吊り線: 上にある物に当たる手前まで
        let up = Math.min(46, b.t - P.in.top);
        for (const q of [...L.trains.map((t) => t.nose), ...L.boards.filter((o, j) => j !== i && o.a > 0.1)]) if (q.l < b.r - 4 && q.r > b.l + 4 && q.b <= b.t + 1) up = Math.min(up, b.t - q.b - 2);
        el.style.setProperty("--wire", `${Math.max(0, up).toFixed(1)}px`);
      }
      const loco = root.querySelector<HTMLElement>(`[data-loco="${l}"]`);
      if (loco) {
        const x0 = Math.max(0, n.l);
        const x1 = Math.min(P.in.W, n.r);
        loco.style.transform = `translate(${x0.toFixed(1)}px, ${n.t.toFixed(1)}px)`;
        loco.style.width = `${Math.max(0, x1 - x0).toFixed(1)}px`;
        loco.style.height = `${(n.b - n.t).toFixed(1)}px`;
        loco.style.zIndex = String(Math.max(0, 60 - Math.round(L.trains[i].d)) > 50 ? 1 : 0);
      }
    });
    for (const k of ["prev", "next"] as const) {
      const a = root.querySelector<HTMLElement>(`[data-center="${k}"]`);
      const r = P[k];
      if (!a) continue;
      a.style.transform = `translate(${r.l}px, ${r.t}px)`;
      a.style.width = `${r.r - r.l}px`;
      a.style.height = `${r.b - r.t}px`;
      // 端に着く途中で消す（先頭が下に来る）
      a.style.opacity = L[k] ? "" : "0";
      a.style.pointerEvents = L[k] ? "" : "none";
    }
    const dots = root.querySelector<HTMLElement>(".nb-dots");
    if (dots) {
      const at = P.dots;
      if (at) dots.style.transform = `translate(${at.l}px, ${at.t}px)`;
      dots.style.opacity = L.dots ? "1" : "0";
      const c = mod(Math.round(f.current), N);
      dots.querySelectorAll<HTMLElement>("i").forEach((d, i) => d.classList.toggle("is-on", i === c));
    }
    writeLayout(hero, L, narabe);
  };

  const animateTo = (to: number) => {
    cancelAnimationFrame(anim.current);
    const from = f.current;
    if (reduced || Math.abs(from - to) < 1e-4) {
      f.current = to;
      paint();
      return;
    }
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / SETTLE_MS));
      f.current = from + (to - from) * (1 - Math.pow(1 - k, 3));
      paint();
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  };
  /** 止まる先を決めて動かす */
  const goTo = (to: number) => {
    const t = ring ? to : Math.max(0, Math.min(N - 1, to));
    pos.current = t;
    animateTo(t);
    if (mod(t, N) !== center) onCenter(mod(t, N));
  };
  const dragging = useRef(false);
  const api = useRef<NaraHandle>(null!);
  api.current = {
    drag(dx) {
      if (reduced) return;
      if (!dragging.current) {
        dragging.current = true;
        cancelAnimationFrame(anim.current);
      }
      const W = plan.current?.P.in.W ?? window.innerWidth;
      let d = Math.max(-1, Math.min(1, -dx / (W * SWIPE)));
      let v = pos.current + d;
      // 端の先は、少しだけ引っ張れる
      if (!ring && (v < 0 || v > N - 1)) {
        const over = v < 0 ? -v : v - (N - 1);
        const soft = PULL * (1 - Math.exp(-over / PULL));
        v = v < 0 ? -soft : N - 1 + soft;
        d = v - pos.current;
      }
      f.current = pos.current + d;
      cancelAnimationFrame(anim.current);
      anim.current = requestAnimationFrame(paint);
    },
    release(dx, v) {
      dragging.current = false;
      const W = plan.current?.P.in.W ?? window.innerWidth;
      const d = -dx / (W * SWIPE);
      const s = Math.sign(d);
      // 払った向きへ十分に速いか、半分近くまで来ていたら1本進める。途中で戻す向きに払ったら戻す
      const go = (Math.abs(d) >= NEAR_HALF && -v * s > -FLICK) || (-v * s >= FLICK && Math.abs(dx) > 24) || (reduced && Math.abs(dx) > 70);
      goTo(pos.current + (go ? s : 0));
    },
    step(d) {
      dragging.current = false;
      goTo(pos.current + d);
    },
  };
  useImperativeHandle(ref, () => ({ drag: (dx) => api.current.drag(dx), release: (dx, v) => api.current.release(dx, v), step: (d) => api.current.step(d) }), []);

  // 中身と画面の大きさに合わせて置き直す。外から中央が替わった時（一覧の窓で電車を替えた時）は、動かさずに合わせる
  useLayoutEffect(() => {
    if (mod(pos.current, N) !== center) {
      cancelAnimationFrame(anim.current);
      const c = mod(pos.current, N);
      const d = ring ? ((center - c + 6) % N) - 2 : center - c;
      pos.current += d;
      f.current = pos.current;
    }
    ensurePlan();
    paint();
  });
  useEffect(() => {
    const hero = heroOf();
    if (!hero) return;
    let raf = 0;
    let idle = 0;
    const warm = () => {
      window.clearTimeout(idle);
      idle = window.setTimeout(() => {
        const P = plan.current?.P;
        if (P && !dragging.current && warmPlan(P)) warm();
      }, 60);
    };
    const redo = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        ensurePlan();
        paint();
        warm();
      });
    };
    const ro = new ResizeObserver(redo);
    ro.observe(hero);
    // 一言と吹き出しの高さが替わった時（字の形が届いた時など）も、使ってよい上下の範囲が替わる
    hero.querySelectorAll(".st-head, .st-concourse").forEach((x) => ro.observe(x));
    warm();
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      cancelAnimationFrame(anim.current);
      window.clearTimeout(idle);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canGo = (d: 1 | -1) => ring || (center + d >= 0 && center + d < N);
  const boardEl = (i: number) => rootRef.current?.querySelector<HTMLElement>(`[data-board="${LINES4[mod(i, N)]}"]`);
  const onKey = (e: KeyboardEvent) => {
    const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    if (!canGo(d)) return;
    // 選んでいる所も、新しい中央の発車案内へ移る
    boardEl(center + d)?.focus({ preventScroll: true });
    api.current.step(d);
  };
  const press = (d: 1 | -1) => {
    // 端まで来て札が消える時は、選んでいる所を反対の札へ移す
    if (!ring && (center + d === 0 || center + d === N - 1)) rootRef.current?.querySelector<HTMLElement>(`[data-center="${d < 0 ? "next" : "prev"}"]`)?.focus({ preventScroll: true });
    api.current.step(d);
  };
  const arrow = (k: "prev" | "next") => {
    const d = k === "prev" ? -1 : 1;
    const ok = canGo(d);
    return (
      <button type="button" className="nb-arrow" data-center={k} data-off={ok ? undefined : ""} onClick={() => ok && press(d)} aria-label={ok ? LAYER.naraToAria(LINE_NAME[LINES4[mod(center + d, N)]]) : undefined} aria-hidden={ok ? undefined : true} tabIndex={ok ? undefined : -1}>
        <span aria-hidden="true">{k === "prev" ? LAYER.centerPrev : LAYER.centerNext}</span>
      </button>
    );
  };
  return (
    <div ref={rootRef} className="st-plates nb-layer" onKeyDown={onKey}>
      <h2 className="st-visually-hidden">{LAYER.linesLabel}</h2>
      {/* 電車の先頭の範囲の、見えない押せる所（キーボードと読み上げは発車案内で同じ働き） */}
      {LINES4.map((l) => (
        <button key={`loco-${l}`} type="button" className="ly-loco nb-loco" data-loco={l} tabIndex={-1} aria-hidden="true" onClick={() => onOpen(l)} />
      ))}
      {LINES4.map((l, i) => (
        <NaraBoard key={l} line={l} center={i === center} s={states[l]} cur={cur} now={now} newSince={newSinceOf(l)} emptyText={emptyText} filter={filter} zentai={zentai} onOpen={() => onOpen(l)} />
      ))}
      {arrow("prev")}
      {arrow("next")}
      <span className="nb-dots" aria-hidden="true">
        {LINES4.map((l) => (
          <i key={l} />
        ))}
      </span>
      <p className="st-visually-hidden" aria-live="polite">
        {LAYER.naraNowAria(LINE_NAME[LINES4[center]], center + 1, N)}
      </p>
    </div>
  );
}

/** 発車案内1枚。見出しだけの形（脇）と3行の形（中央）を同じ箱に重ねて持ち、箱の大きさと --k（0〜1）で続けて変える */
function NaraBoard({ line, center, s, cur, now, newSince, emptyText, filter, zentai, onOpen }: { line: Line4; center: boolean; s: LineState; cur: Items4; now: number; newSince: number; emptyText: string; filter: FilterMark | null; zentai: Zentai; onOpen: () => void }) {
  const name = LINE_NAME[line];
  const sample = line === "media" || line === "sns";
  const lit = s.status === "ok" && (s.fresh > 0 || s.near > 0);
  const ready = s.status === "ok" && s.count > 0;
  const headRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    // 見出しが箱に入らない時は、印の数を外す（読み上げの名前と一覧で分かる）
    const h = headRef.current;
    if (!h) return;
    h.classList.remove("is-tight", "is-tight2");
    if (h.scrollWidth > h.clientWidth + 1) h.classList.add("is-tight");
    if (h.scrollWidth > h.clientWidth + 1) h.classList.add("is-tight2");
  });
  return (
    <button
      type="button"
      className={`nb-board${lit ? " is-lit" : ""}`}
      data-board={line}
      style={{ ["--line" as string]: LINE_DOT[line] }}
      onClick={onOpen}
      aria-label={`${stateLabel(sample ? `${name} ${LAYER.sampleTag}` : name, s, filter, zentai, true)}${s.status === "error" ? ` ${LAYER.sideError.text}` : s.status === "loading" ? ` ${LAYER.sideLoading.text}` : ""} ${LAYER.openList}`}
      aria-describedby={center ? `nb-rows-${line}` : undefined}
    >
      <span className="nb-face">
        <span className="nb-side" aria-hidden="true">
          <span className="nb-name">{name}</span>
          <span className="nb-sidemark ly-board">
            {s.status === "error" ? (
              <span className="nb-stat is-error">{LAYER.sideError.text}</span>
            ) : s.status === "loading" ? (
              <span className="nb-stat">{LAYER.sideLoading.text}</span>
            ) : (
              <Marks s={s} one zentai={zentai} />
            )}
          </span>
        </span>
        <span className="nb-main ly-board">
          <span className="ly-board-head" ref={headRef} aria-hidden="true">
            <span className="ly-board-name">{name}</span>
            {sample ? <span className="ly-sample">{LAYER.sampleTag}</span> : <Count s={s} filter={filter} zentai={zentai} />}
            <Marks s={s} one zentai={zentai} />
          </span>
          <span className="ly-board-rows" id={`nb-rows-${line}`}>
            {ready ? (
              hangRowList(line, cur, now, newSince, true).slice(0, 3)
            ) : s.status === "ok" ? (
              <span className="ly-hang-msg">
                <CopyText c={LAYER.boardEmptyShort} />
              </span>
            ) : (
              hangBody(line, s, cur, 3, now, newSince, emptyText)
            )}
          </span>
        </span>
      </span>
    </button>
  );
}
