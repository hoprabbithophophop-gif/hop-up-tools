// ?an=4（1階のホームから見上げる形）の文字の層: 間に吊った発車案内・電車の見えない押せる所・中央を替える札・確かめ用の目印の点。
// 置き場所は、立体の絵と同じ式（./miage.ts）で、景色を曲げたのと同じ写し方に通して決める
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { LAYER } from "./copy";
import { LINES4, LINE_NAME, TrainBoard, type FilterMark, type Items4, type Line4, type LineState, type Zentai } from "./layers";
import { MIAGE, MIAGE_TUNE, fitFocusY, hangPoint, hangX, miageView, noseBox, selfCheck, toScreen, trainBox, type Box } from "./miage";
import { plateBand } from "./plateLayout";

/** 画面の端から離す px（発車案内と札） */
const EDGE = 6;
/** 中央を替える札の幅と、札と中央の台のあいだ */
const BTN = 44;
const ARROW = BTN + 2;
const ANIM_MS = 320;
/** 発車案内どうしの隙間 */
const GAP = 4;
/** 吊る所の台に載る電車のうち、中央の電車に一番近い物までの本数 */
const dist = (lines: Line4[], ci: number) => Math.min(...lines.map((l) => Math.abs(LINES4.indexOf(l) - ci)));

export function MiageLayer({
  heroRef,
  center,
  onCenter,
  tsuri,
  mejirushi,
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
  heroRef: RefObject<HTMLDivElement | null>;
  center: number;
  onCenter: (i: number) => void;
  tsuri: 1 | 2;
  mejirushi: boolean;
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
  const rootRef = useRef<HTMLDivElement>(null);
  // 中央の電車の今の位置（替える途中は小数）
  const focus = useRef(center);
  const anim = useRef(0);
  // 発車案内の中身（3行か見出しだけか）を替える電車。替える途中で、動く位置が半分を越えた時に替える
  // （替え始めの1コマ目に、新しい中央の台が元の位置のまま3行に膨らまないように）。札と読み上げは center のまま
  const [shown, setShown] = useState(center);
  const shownRef = useRef(center);
  const syncShown = () => {
    const r = Math.max(0, Math.min(LINES4.length - 1, Math.round(focus.current)));
    if (r !== shownRef.current) {
      shownRef.current = r;
      setShown(r);
    }
  };

  const layout = () => {
    const hero = heroRef.current;
    const root = rootRef.current;
    if (!hero || !root) return;
    const W = hero.clientWidth;
    const H = hero.clientHeight;
    if (W < 1 || H < 1) return;
    const f = focus.current;
    // 中央の電車の下の端を、吹き出しの上 8px に合わせる（立体の側は data-focus-y を読んで同じ写し方にする）
    const band = plateBand(hero);
    const fy = Number.isFinite(band.bottom) ? fitFocusY(W, H, f, band.bottom - 8) : MIAGE_TUNE.focusY;
    hero.dataset.focus = f.toFixed(3);
    hero.dataset.focusY = fy.toFixed(4);
    const v = miageView(W, H, f, { ...MIAGE_TUNE, focusY: fy });
    const boxes = {} as Record<Line4, Box | null>;
    for (const l of LINES4) boxes[l] = trainBox(v, W, H, l);
    // 電車の機関車の範囲の、見えない押せる所（画面の外へ出る分は切る）
    for (const el of root.querySelectorAll<HTMLElement>("[data-loco]")) {
      const b = boxes[el.dataset.loco as Line4];
      if (!b) continue;
      const l = Math.max(0, Math.round(b.l));
      const r = Math.min(W, Math.round(b.r));
      el.style.left = `${l}px`;
      el.style.top = `${Math.round(b.t)}px`;
      el.style.width = `${Math.max(0, r - l)}px`;
      el.style.height = `${Math.max(0, Math.round(b.b - b.t))}px`;
    }
    // 発車案内: 箱の下の端の真ん中を、吊る所の点に合わせる（画面の端から EDGE px は離す）。
    // 中央の電車の分を先に置き、ほかの台がそれとかぶる時は、かぶらない所まで下げる（吊る線を長くした扱い）
    const hangs: Record<string, [number, number] | null> = {};
    const defs = hangX(tsuri);
    for (const h of defs) hangs[h.key] = hangPoint(v, W, H, h.x);
    const ci0 = Math.round(f);
    const order = [...defs].sort((a, b) => dist(a.lines, ci0) - dist(b.lines, ci0));
    const placed: Box[] = [];
    for (const d of order) {
      const el = root.querySelector<HTMLElement>(`[data-hang="${d.key}"]`);
      const p = hangs[d.key];
      if (!el) continue;
      if (!p) {
        el.dataset.visible = "false";
        continue;
      }
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      // 中央の台は、左右に中央を替える札（ARROW px）の場所を残す
      const side = el.classList.contains("has-center") ? ARROW : 0;
      const l = Math.min(Math.max(p[0] - w / 2, EDGE + side), W - w - EDGE - side);
      // サイトの名前と一言にはかぶせない（その下 4px より上へは出さない）
      let t = Math.max(p[1] - h, Number.isFinite(band.top) ? band.top + 4 : 0);
      for (let i = 0; i < placed.length; i++) {
        const q = placed[i];
        if (l < q.r + GAP && q.l < l + w + GAP && t < q.b + GAP && q.t < t + h + GAP) {
          t = q.b + GAP;
          i = -1;
        }
      }
      placed.push({ l: l - side, t, r: l + w + side, b: t + h });
      if (side) {
        for (const a of root.querySelectorAll<HTMLElement>("[data-center]")) {
          a.style.left = `${Math.round(a.dataset.center === "prev" ? l - ARROW : l + w + ARROW - BTN)}px`;
          a.style.top = `${Math.round(t)}px`;
          a.style.height = `${Math.round(h)}px`;
        }
      }
      el.style.left = `${Math.round(l)}px`;
      el.style.top = `${Math.round(t)}px`;
      el.dataset.visible = "true";
      for (const b of el.querySelectorAll<HTMLElement>("[data-board]")) b.dataset.visible = "true";
    }
    // 確かめ用の目印の点: 電車の先頭の真ん中（丸）と、吊る所（四角）
    if (mejirushi) {
      for (const el of root.querySelectorAll<HTMLElement>("[data-dot]")) {
        const k = el.dataset.dot ?? "";
        const p = k.startsWith("t-")
          ? toScreen(v, W, H, [MIAGE.TRAIN_X[k.slice(2) as Line4], (MIAGE.TRAIN_BOTTOM + MIAGE.TRAIN_TOP) / 2, MIAGE.NOSE_Z])
          : hangs[k.slice(2)];
        el.style.display = p ? "" : "none";
        if (p) el.style.transform = `translate(${p[0]}px, ${p[1]}px)`;
      }
    }
    // 確かめ用（画面には出ない）: 電車の先頭の箱と、往復のずれ
    const arr = (x: Box | null) => (x ? [x.l, x.t, x.r, x.b].map(Math.round) : null);
    hero.dataset.miageBoxes = JSON.stringify(Object.fromEntries(LINES4.map((l) => [l, arr(boxes[l])])));
    hero.dataset.miageNoses = JSON.stringify(Object.fromEntries(LINES4.map((l) => [l, arr(noseBox(v, W, H, l))])));
    hero.dataset.miageCheck = selfCheck(v, W, H).toFixed(3);
  };

  // 中央が替わったら、今の位置から新しい中央まで動かす（動きを減らす設定では、その場で替える）
  useLayoutEffect(() => {
    cancelAnimationFrame(anim.current);
    const from = focus.current;
    if (reduced || from === center) {
      focus.current = center;
      syncShown();
      layout();
      return;
    }
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ANIM_MS);
      const e = 1 - Math.pow(1 - k, 3);
      focus.current = from + (center - from) * e;
      syncShown();
      layout();
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(anim.current);
    // layout は描くたびに新しく作るが、中身は ref だけを読む
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center, reduced]);
  // 中身（行の数・印）が替わった時と、画面の大きさが替わった時も置き直す
  useLayoutEffect(() => {
    layout();
  });
  useLayoutEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(layout);
    });
    ro.observe(hero);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroRef, tsuri, mejirushi]);

  const centerLine = LINES4[center];
  const shownLine = LINES4[shown];
  const board = (l: Line4, extra = "", track?: string) => (
    <TrainBoard
      key={l}
      line={l}
      s={states[l]}
      cur={cur}
      now={now}
      newSince={newSinceOf(l)}
      emptyText={emptyText}
      filter={filter}
      onOpen={() => onOpen(l)}
      zentai={zentai}
      reduced={reduced}
      rows={l === shownLine ? 3 : 0}
      track={track}
      extraClass={`${l === shownLine ? " is-center" : " is-side"}${extra}`}
    />
  );
  // 中央を替える札（払う・キーボードの左右と同じ働き）。中央の発車案内の左右に付ける。端の電車が中央の時は、外側の札は空けておく
  // 端まで来て、選んでいる札が使えなくなる時は、選んでいる所を反対の札へ移す（どこを選んでいるか分からなくならないように）
  const go = (to: number) => {
    const a = document.activeElement as HTMLElement | null;
    const k = a?.dataset?.center;
    if (k && rootRef.current?.contains(a) && ((k === "prev" && to === 0) || (k === "next" && to === LINES4.length - 1))) {
      rootRef.current.querySelector<HTMLElement>(`[data-center="${k === "prev" ? "next" : "prev"}"]`)?.focus();
    }
    onCenter(to);
  };
  const arrow = (k: "prev" | "next") => {
    const to = k === "prev" ? center - 1 : center + 1;
    const ok = to >= 0 && to < LINES4.length;
    return (
      <button
        type="button"
        className={`ly-center-btn is-${k}`}
        data-center={k}
        disabled={!ok}
        onClick={() => ok && go(to)} aria-label={ok ? LAYER.centerToAria(LINE_NAME[LINES4[to]]) : undefined} aria-hidden={ok ? undefined : true} tabIndex={ok ? undefined : -1}>
        <span aria-hidden="true">{k === "prev" ? LAYER.centerPrev : LAYER.centerNext}</span>
      </button>
    );
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft" && center > 0) go(center - 1);
    else if (e.key === "ArrowRight" && center < 3) go(center + 1);
    else return;
    e.preventDefault();
  };
  return (
    <div ref={rootRef} className={`st-plates ly-boards ly-miage is-tsuri${tsuri}`} onKeyDown={onKey}>
      <h2 className="st-visually-hidden">{LAYER.linesLabel}</h2>
      {/* 電車の先頭の範囲の、見えない押せる所。押すとその電車の一覧が開く（キーボードと読み上げは発車案内で同じ働き） */}
      {LINES4.map((l) => (
        <button key={`loco-${l}`} type="button" className="ly-loco" data-loco={l} tabIndex={-1} aria-hidden="true" onClick={() => onOpen(l)} />
      ))}
      {tsuri === 1
        ? LINES4.map((l) => (
            <div key={l} className={`ly-hangbox${l === shownLine ? " has-center" : ""}`} data-hang={l} data-visible="false">
              {board(l)}
            </div>
          ))
        : hangX(2).map((h, i) => {
            const has = h.lines.includes(shownLine);
            return (
              <div key={h.key} className={`ly-hangbox is-split${has ? " has-center" : ""}`} data-hang={h.key} data-visible="false">
                <div className="ly-splitstack">{h.lines.map((l, j) => board(l, " is-half", LAYER.track(i * 2 + j + 1)))}</div>
              </div>
            );
          })}
      {/* 札は中央が替わっても同じ物を動かす（キーボードで札にいる時に、選んでいる所が消えないように） */}
      {arrow("prev")}
      {arrow("next")}
      <p className="st-visually-hidden" aria-live="polite">
        {LAYER.centerNowAria(LINE_NAME[centerLine], center + 1, LINES4.length)}
      </p>
      {mejirushi && (
        <div className="ly-dots" aria-hidden="true">
          {LINES4.map((l) => (
            <span key={`t-${l}`} className="ly-dot is-train" data-dot={`t-${l}`} />
          ))}
          {hangX(tsuri).map((h) => (
            <span key={`h-${h.key}`} className="ly-dot is-hang" data-dot={`h-${h.key}`} />
          ))}
        </div>
      )}
    </div>
  );
}
