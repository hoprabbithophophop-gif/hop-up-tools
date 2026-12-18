// 駅のトップページの部品（発車案内・ホーム・うさぎ・窓）。絵そのものは ./art にある。
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link } from "react-router-dom";
import { useDialog } from "../crossword/components/useDialog";
import { useBackClose } from "@/hooks/useBackClose";
import { cleanFcTitle } from "@/lib/icsCore";
import { Rabbit, Train } from "./art";
import { DISCLAIMER_SHORT, FC_KIND, UI, type Copy, type GuideLine } from "./copy";
import type { FcItem, Member, VideoItem } from "./data";

/** 立体（Three.js）が使えない端末の時だけ true。その時は平面の絵を代わりに出す */
export const No3dContext = createContext(false);

/** 仮の文。Hop が確認用の画面で直すまで、画面に「仮」の札を付けて出す */
export function CopyText({ c, className }: { c: Copy; className?: string }) {
  return (
    <span className={className}>
      {c.kari && (
        <span className="st-kari" aria-hidden="true">
          {UI.kariMark}
        </span>
      )}
      {c.text}
    </span>
  );
}

// ─── 日時の書き方 ───────────────────────────────
const WD = ["日", "月", "火", "水", "木", "金", "土"];
function dayStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
const hm = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
/** 締切: 今日・明日はそう書く。それ以外は 12/20(日) 23:59 */
export function fmtDeadline(t: number, now: number): string {
  const d = new Date(t);
  const days = Math.round((dayStart(t) - dayStart(now)) / 86400000);
  if (days === 0) return `今日 ${hm(d)}`;
  if (days === 1) return `明日 ${hm(d)}`;
  return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]}) ${hm(d)}`;
}
export function fmtPublished(t: number): string {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]}) ${hm(d)}`;
}

// ─── 発車案内の1行 ───────────────────────────────
function FcRowBody({ item, now, isNew }: { item: FcItem; now: number; isNew: boolean }) {
  const kind = Object.prototype.hasOwnProperty.call(FC_KIND, item.kind) ? FC_KIND[item.kind] : undefined;
  const soon = item.deadlineAt - now < 86400000 * 2;
  return (
    <>
      <span className="st-row-top">
        <span className={`st-row-time${soon ? " is-soon" : ""}`}>{fmtDeadline(item.deadlineAt, now)}</span>
        <span className="st-kind">{kind?.label ?? item.kind}</span>
        {isNew && <span className="st-new">{UI.newMark}</span>}
      </span>
      {kind && <CopyText c={kind.hint} className="st-row-hint" />}
      <span className="st-row-title">{cleanFcTitle(item.title)}</span>
    </>
  );
}
function VideoRowBody({ item, isNew }: { item: VideoItem; isNew: boolean }) {
  return (
    <>
      <span className="st-row-top">
        <span className="st-row-time is-plain">{fmtPublished(item.publishedAt)}</span>
        <span className="st-row-channel">{item.channel}</span>
        {isNew && <span className="st-new">{UI.newMark}</span>}
      </span>
      <span className="st-row-title">{item.title}</span>
    </>
  );
}

export type LineKey = "fc" | "youtube";

/** 天井から吊り下げた発車案内。押すと全部が出る。中の「次の数本」はここでは押せない（全部の画面から公式へ飛ぶ） */
export function Board({
  id,
  line,
  title,
  fc,
  videos,
  rows,
  now,
  newSince,
  status,
  emptyText,
  onOpenAll,
}: {
  id: string;
  line: LineKey;
  title: string;
  fc?: FcItem[];
  videos?: VideoItem[];
  rows: number;
  now: number;
  newSince: number;
  status: "loading" | "ok" | "error";
  emptyText: string;
  onOpenAll: () => void;
}) {
  const items = line === "fc" ? fc ?? [] : videos ?? [];
  const shown = items.slice(0, rows);
  const total = items.length;
  let body: ReactNode;
  if (status === "loading") body = <span className="st-board-msg">{UI.boardLoading}</span>;
  else if (status === "error") body = <span className="st-board-msg">{UI.boardError}</span>;
  else if (total === 0) body = <span className="st-board-msg">{emptyText}</span>;
  else
    body = (
      <span className="st-rows">
        {line === "fc"
          ? (shown as FcItem[]).map((it) => (
              <span className="st-row" key={it.id}>
                <FcRowBody item={it} now={now} isNew={it.enteredAt > newSince} />
              </span>
            ))
          : (shown as VideoItem[]).map((it) => (
              <span className="st-row" key={it.id}>
                <VideoRowBody item={it} isNew={it.enteredAt > newSince} />
              </span>
            ))}
      </span>
    );
  const canOpen = status === "ok" && total > 0;
  // 読み上げの名前は「FC締切 全部見る（26件）」だけにし、中の行は説明として読ませる
  return (
    <div className="st-board-wrap" id={id}>
      <span className="st-wires" aria-hidden="true" />
      <button
        type="button"
        className={`st-board st-line-${line}`}
        onClick={canOpen ? onOpenAll : undefined}
        aria-disabled={!canOpen}
        aria-label={canOpen ? `${title} ${UI.boardOpenAll}（${total}${UI.countUnit}）` : title}
        aria-describedby={`${id}-body`}
        data-board={line}
      >
        <span className="st-board-head" aria-hidden="true">
          <span className="st-board-title">{title}</span>
          {canOpen && (
            <span className="st-board-all">
              {UI.boardOpenAll}
              <span className="st-board-count">{total}</span>
            </span>
          )}
        </span>
        <span id={`${id}-body`}>{body}</span>
      </button>
    </div>
  );
}

/** 建設中のホーム（押しても何も起きない。壊れない） */
export function ConstructionHome({ label, children }: { label: string; children: ReactNode }) {
  const no3d = useContext(No3dContext);
  return (
    <div className="st-cons" role="group" aria-label={`${label}（${UI.underConstruction}）`}>
      <span className="st-cons-board" aria-hidden="true">
        <span className="st-cons-name">{label}</span>
        <span className="st-cons-state">{UI.underConstruction}</span>
      </span>
      {/* 立体の柵はこの場所に描かれる */}
      <span className="st-cons-art" aria-hidden="true" data-3d="barrier">
        {no3d && children}
      </span>
    </div>
  );
}

// ─── ホーム（電車の入るところ）。押すと道具が開く ───────────────
type TrainPos = "out" | "in" | "leaving";
function useTrainPos(arrived: boolean, reduced: boolean): [TrainPos, boolean, () => void] {
  const [pos, setPos] = useState<TrainPos>(reduced && arrived ? "in" : "out");
  const [instant, setInstant] = useState(true);
  const first = useRef(true);
  useEffect(() => {
    if (reduced) {
      setInstant(true);
      setPos(arrived ? "in" : "out");
      return;
    }
    // 最初の入線は、画面が出てから少し待つ（波が引くのと重ならないように）
    const delay = first.current ? 700 : 60;
    first.current = false;
    if (arrived) {
      setInstant(true);
      setPos("out");
      const t = setTimeout(() => {
        setInstant(false);
        setPos("in");
      }, delay);
      return () => clearTimeout(t);
    }
    setPos((p) => {
      if (p === "in") {
        setInstant(false);
        return "leaving";
      }
      return p;
    });
  }, [arrived, reduced]);
  // 出ていった電車は、見えない所で右の入口へ戻しておく（次はまた右から入ってくる）
  const onEnd = () => {
    setPos((p) => {
      if (p !== "leaving") return p;
      setInstant(true);
      return "out";
    });
  };
  return [pos, instant, onEnd];
}

export function TrainHome({
  to,
  name,
  goLabel,
  color,
  colorDark,
  paint,
  arrived,
  reduced,
}: {
  to: string;
  name: string;
  goLabel: string;
  color: string;
  colorDark: string;
  /** 立体の電車の車体の色 */
  paint: string;
  arrived: boolean;
  reduced: boolean;
}) {
  const no3d = useContext(No3dContext);
  const [pos, instant, onEnd] = useTrainPos(arrived, reduced);
  return (
    <Link to={to} className={`st-home${pos === "out" && !arrived ? " is-empty" : ""}`} style={{ ["--line" as string]: color, ["--line-d" as string]: colorDark }} data-3d-clip aria-label={`${goLabel}（${name}のホーム${arrived ? `・${UI.badgeLabel}` : ""}）`}>
      <span className="st-home-plate" aria-hidden="true">
        <span className="st-home-name">{name}</span>
        <span className="st-home-go">
          {goLabel}
          <span className="st-nobr">&nbsp;→</span>
        </span>
      </span>
      <span className="st-track" aria-hidden="true">
        {/* 出ていく途中で面が隠れると transitionend が来ないので、取り消された時も同じく片付ける */}
        {/* 電車の位置はこの箱の動き（CSS）で決まり、立体の電車はこの箱の中に描かれる */}
        <span
          className={`st-trainbox st-trainbox-${pos}${instant ? " is-instant" : ""}`}
          onTransitionEnd={onEnd}
          onTransitionCancel={onEnd}
          data-3d="train"
          data-color={paint}
        >
          {no3d && <Train color={color} colorDark={colorDark} arrived={pos === "in"} />}
        </span>
        <span className="st-rails" />
      </span>
    </Link>
  );
}

// ─── 駅員うさぎ ───────────────────────────────
const RABBIT_W = 60;
const SPEED = 46; // px/秒

/** 吹き出しは幅いっぱい・高さ固定（台詞が変わっても下の物が動かないように。軸2）。
 *  その下に、左に aside（案内端末）、右にうさぎがウロウロする床。床には押せる物を置かない */
export function RabbitLane({
  lines,
  onGo,
  onTurn,
  turnLabel,
  reduced,
  active,
  rabbitRef,
  aside,
  children,
}: {
  lines: GuideLine[];
  onGo: (line: GuideLine) => void;
  onTurn: () => void;
  turnLabel: string;
  reduced: boolean;
  active: boolean;
  rabbitRef: RefObject<HTMLButtonElement | null>;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  const laneRef = useRef<HTMLDivElement>(null);
  const floorRef = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [floorLeft, setFloorLeft] = useState(0);
  const [x, setX] = useState(0);
  const [dur, setDur] = useState(0);
  const [walking, setWalking] = useState(false);
  const [facing, setFacing] = useState<"left" | "right">("left");
  const [idx, setIdx] = useState(0);
  const [hold, setHold] = useState(false);
  // 指やマウスが床に来た時・うさぎを選んだ時は、その場で立ち止まる（動く的は押しにくい）
  const [paused, setPaused] = useState(false);
  const xRef = useRef(0);
  xRef.current = x;
  const no3d = useContext(No3dContext);

  useLayoutEffect(() => {
    const floor = floorRef.current;
    const lane = laneRef.current;
    if (!floor || !lane) return;
    // 床の左端は、変形（振り向きの回転）の影響を受けない offsetLeft を足し上げて測る
    const measure = () => {
      setW(floor.clientWidth);
      // .st-lane が位置の基準（position: relative）なので、床の offsetLeft がそのまま通り道の中の左端になる
      setFloorLeft(floor.offsetParent === lane ? floor.offsetLeft : floor.getBoundingClientRect().left - lane.getBoundingClientRect().left);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(floor);
    ro.observe(lane);
    measure();
    return () => ro.disconnect();
  }, [active]);

  useEffect(() => {
    if (w <= 0) return;
    setX((cur) => (cur === 0 ? Math.max(0, (w - RABBIT_W) * 0.62) : Math.min(cur, Math.max(0, w - RABBIT_W))));
  }, [w]);

  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 見えている側が変わったら、立ち止まりを解く
  useEffect(() => {
    if (!active) setPaused(false);
  }, [active]);
  useEffect(() => () => {
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
  }, []);
  const stopHere = (autoResume = false) => {
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
    if (autoResume) resumeTimer.current = setTimeout(() => setPaused(false), 3000);
    const btn = rabbitRef.current;
    if (btn) {
      const m = new DOMMatrixReadOnly(getComputedStyle(btn).transform);
      if (Number.isFinite(m.m41)) setX(m.m41);
    }
    setDur(0);
    setWalking(false);
    setPaused(true);
  };

  useEffect(() => {
    if (reduced || !active || paused || w <= RABBIT_W + 40) {
      setWalking(false);
      return;
    }
    let alive = true;
    let t: ReturnType<typeof setTimeout>;
    let cur = xRef.current;
    const step = () => {
      if (!alive) return;
      const max = w - RABBIT_W;
      let next = Math.random() * max;
      if (Math.abs(next - cur) < 50) next = cur > max / 2 ? Math.max(0, cur - 80) : Math.min(max, cur + 80);
      const d = Math.abs(next - cur) / SPEED;
      setFacing(next < cur ? "left" : "right");
      setDur(d);
      setWalking(true);
      setX(next);
      cur = next;
      t = setTimeout(() => {
        if (!alive) return;
        setWalking(false);
        t = setTimeout(step, 1400 + Math.random() * 2200);
      }, d * 1000);
    };
    t = setTimeout(step, 1600);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [reduced, active, paused, w]);

  // 案内を切り替え続ける。読んでいる間（指やマウスが乗っている・選んでいる間）は止める
  const linesKey = lines.map((l) => l.text).join("|");
  useEffect(() => setIdx(0), [linesKey]);
  useEffect(() => {
    if (!active || hold || lines.length < 2) return;
    const t = setTimeout(() => setIdx((i) => (i + 1) % lines.length), reduced ? 8000 : 6000);
    return () => clearTimeout(t);
  }, [idx, active, hold, lines.length, reduced, linesKey]);

  const line = lines[Math.min(idx, lines.length - 1)];
  const laneW = laneRef.current?.clientWidth ?? 0;
  const tailX = Math.max(22, Math.min(laneW - 22, floorLeft + x + RABBIT_W / 2));
  const moveStyle = { transitionDuration: `${dur}s` };

  const next = () => setIdx((i) => (i + 1) % Math.max(1, lines.length));
  return (
    <div className="st-lane" ref={laneRef}>
      {line && (
        <div className="st-bubble-wrap">
        <button
          type="button"
          className="st-bubble"
          onClick={() => onGo(line)}
          onPointerEnter={() => setHold(true)}
          onPointerLeave={() => setHold(false)}
          // キーボードで選んだ時だけ止める。指で押した後に窓から戻ってきた時は止めない（うさぎを黙らせない）
          onFocus={(e) => setHold(e.currentTarget.matches(":focus-visible"))}
          onBlur={() => setHold(false)}
        >
          {/* 台詞を全部同じ場所に重ねて置き、今の1つだけを見せる。吹き出しの高さは一番長い台詞で決まり、切り替わっても下の物が動かない */}
          <span className="st-bubble-stack">
            {lines.map((l, i) => (
              <CopyText c={l} key={i + linesKey} className={`st-bubble-text${l === line ? " is-on" : ""}`} />
            ))}
          </span>
          <span className="st-bubble-tail" style={{ transform: `translateX(${tailX}px)`, ...moveStyle }} aria-hidden="true" />
        </button>
        {/* 止まっている間も、自分で次の台詞へ送れる（キーボード・読み上げ・読むのが早い人のため） */}
        {lines.length > 1 && (
          <button type="button" className="st-bubble-next" onClick={next} aria-label={UI.guideNext}>
            <span aria-hidden="true">▶</span>
          </button>
        )}
        </div>
      )}
      <div className={`st-lane-row${aside ? "" : " is-solo"}`}>
        {aside}
        <div
          className="st-floor"
          ref={floorRef}
          onPointerEnter={(e) => e.pointerType === "mouse" && stopHere()}
          onPointerLeave={(e) => e.pointerType === "mouse" && setPaused(false)}
        >
          {children}
          <button
            type="button"
            ref={rabbitRef}
            className="st-rabbitbtn"
            style={{ transform: `translateX(${x}px)`, ...moveStyle }}
            onClick={onTurn}
            onPointerDown={(e) => stopHere(e.pointerType !== "mouse")}
            // キーボードで選んだ時だけ立ち止まる（押して振り向いた後に、行った先のうさぎが止まったままにならないように）
            onFocus={(e) => e.currentTarget.matches(":focus-visible") && stopHere()}
            onBlur={() => setPaused(false)}
            aria-label={turnLabel}
            data-noswipe
            data-3d="rabbit"
            data-facing={facing}
            data-walking={walking ? "true" : "false"}
          >
            {no3d ? <Rabbit facing={facing} walking={walking} /> : <span className="st-rabbit-space" />}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── 窓（下から出る） ───────────────────────────────
export function Sheet({
  title,
  onClose,
  children,
  labelId,
  closerRef,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  labelId: string;
  closerRef?: { current: (() => void) | null };
}) {
  const close = useBackClose(onClose);
  useEffect(() => {
    if (!closerRef) return;
    closerRef.current = close;
    return () => {
      closerRef.current = null;
    };
  }, [closerRef, close]);
  const ref = useDialog<HTMLDivElement>({ onClose: close });
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <div className="st-sheet-back station-art" onClick={close} data-noswipe>
      <div className="st-sheet" role="dialog" aria-modal="true" aria-labelledby={labelId} ref={ref} onClick={(e) => e.stopPropagation()}>
        <div className="st-sheet-head">
          <h2 id={labelId} className="st-sheet-title">
            {title}
          </h2>
          <button type="button" className="st-sheet-close" onClick={close}>
            {UI.sheetClose}
          </button>
        </div>
        <div className="st-sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function FullList({ line, fc, videos, now, newSince }: { line: LineKey; fc: FcItem[]; videos: VideoItem[]; now: number; newSince: number }) {
  return (
    <>
      <ul className="st-full">
        {line === "fc"
          ? fc.map((it) => (
              <li key={it.id}>
                {it.url ? (
                  <a className="st-full-row" href={it.url} target="_blank" rel="noopener noreferrer">
                    <FcRowBody item={it} now={now} isNew={it.enteredAt > newSince} />
                    <span className="st-full-go">{UI.sheetOfficial}</span>
                  </a>
                ) : (
                  <div className="st-full-row is-nolink">
                    <FcRowBody item={it} now={now} isNew={it.enteredAt > newSince} />
                  </div>
                )}
              </li>
            ))
          : videos.map((it) => (
              <li key={it.id}>
                <a className="st-full-row" href={it.url} target="_blank" rel="noopener noreferrer">
                  <VideoRowBody item={it} isNew={it.enteredAt > newSince} />
                  <span className="st-full-go">{UI.sheetOfficial}</span>
                </a>
              </li>
            ))}
      </ul>
      <p className="st-disclaimer">
        <CopyText c={DISCLAIMER_SHORT} />
      </p>
    </>
  );
}

export function KioskPicker({
  groups,
  membersOf,
  current,
  onPick,
  onClear,
}: {
  groups: { name: string; color: string }[];
  membersOf: (group: string) => Member[];
  current: { group: string; name: string } | null;
  onPick: (m: Member) => void;
  onClear: () => void;
}) {
  const [group, setGroup] = useState<string | null>(current?.group ?? null);
  // グループを選んだ後・選び直す時は、次に読む見出しへ選ぶ場所を移す（押したボタンが消えて迷子にならないように）
  const stepRef = useRef<HTMLParagraphElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    stepRef.current?.focus();
  }, [group]);
  const choose = (g: string | null) => {
    moved.current = true;
    setGroup(g);
  };
  const clear = current && (
    <button type="button" className="st-text-btn is-clear" onClick={onClear}>
      {UI.kioskClear}
    </button>
  );
  if (!group) {
    return (
      <>
        {clear}
        <p className="st-step" ref={stepRef} tabIndex={-1}>
          {UI.kioskGroupStep}
        </p>
        <ul className="st-pick">
          {groups.map((g) => (
            <li key={g.name}>
              <button type="button" className="st-pick-btn" onClick={() => choose(g.name)} data-autofocus={g.name === groups[0]?.name ? true : undefined}>
                <span className="st-dot" style={{ background: g.color }} aria-hidden="true" />
                {g.name}
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  }
  const list = membersOf(group);
  return (
    <>
      {clear}
      <button type="button" className="st-text-btn is-back" onClick={() => choose(null)}>
        <span aria-hidden="true">← </span>
        {UI.kioskBackToGroups}
      </button>
      <p className="st-step" ref={stepRef} tabIndex={-1}>
        {group} の{UI.kioskMemberStep}
      </p>
      <ul className="st-pick is-members">
        {list.map((m) => {
          const on = current?.group === m.group && current?.name === m.name;
          return (
            <li key={m.name}>
              <button type="button" className={`st-pick-btn${on ? " is-on" : ""}`} aria-pressed={on} onClick={() => onPick(m)}>
                <span className="st-dot" style={{ background: m.color ?? "var(--st-lav)" }} aria-hidden="true" />
                {m.name}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
