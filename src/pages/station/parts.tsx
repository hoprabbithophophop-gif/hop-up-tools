// 駅のトップページの部品（発車案内・ホーム・うさぎ・窓）。絵そのものは ./art にある。
import { Fragment, createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link } from "react-router-dom";
import { useDialog } from "../crossword/components/useDialog";
import { cleanFcTitle } from "@/lib/icsCore";
import { Rabbit } from "./art";
import { DISCLAIMER_SHORT, FC_KIND, UI, officialGo, type Copy, type GuideLine } from "./copy";
import type { FcItem, Member, VideoItem } from "./data";

/** 平面の絵を出している間 true（立体が使えない端末と、立体の準備が済むまでの間） */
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
export function fmtDeadline(t: number, now: number, allDay = false): string {
  const d = new Date(t);
  const days = Math.round((dayStart(t) - dayStart(now)) / 86400000);
  const at = allDay ? "" : ` ${hm(d)}`;
  if (days === 0) return `今日${at}`;
  if (days === 1) return `明日${at}`;
  return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})${at}`;
}
export function fmtPublished(t: number): string {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]}) ${hm(d)}`;
}

// ─── 発車案内の1行 ───────────────────────────────
function FcRowBody({ item, now, isNew, kariMark = true, soonMark = false }: { item: FcItem; now: number; isNew: boolean; kariMark?: boolean; /** 試作 ?an=3: 間近の行に、色だけでなく小さい印も付ける */ soonMark?: boolean }) {
  const kind = Object.prototype.hasOwnProperty.call(FC_KIND, item.kind) ? FC_KIND[item.kind] : undefined;
  const soon = !item.official && item.deadlineAt - now < 86400000 * 2;
  return (
    <>
      <span className="st-row-top">
        <span className={`st-row-time${soon ? " is-soon" : ""}`}>{fmtDeadline(item.deadlineAt, now, item.official?.allDay)}</span>
        {soon && soonMark && <span className="st-soon-mark">{UI.soonMark}</span>}
        <span className="st-kind">{kind?.label ?? item.kind}</span>
        {isNew && <span className="st-new">{UI.newMark}</span>}
      </span>
      {kind && <CopyText c={kariMark ? kind.hint : { ...kind.hint, kari: false }} className="st-row-hint" />}
      <span className="st-row-title">{item.official ? item.title : cleanFcTitle(item.title)}</span>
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
  goTo,
  goLabel,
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
  /** 発車案内の下に置く、その道具への入口 */
  goTo?: string;
  goLabel?: string;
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
      {/* 読み上げで見出しから見出しへ飛べるように、見えない見出しを置く */}
      <h2 className="st-visually-hidden">{title}</h2>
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
      {goTo && goLabel && (
        <Link className="st-board-go" to={goTo}>
          {goLabel} <span aria-hidden="true">→</span>
        </Link>
      )}
    </div>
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
  breaks,
  stayOn,
  say,
  keep,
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
  /** 台詞の、折ってよい所（「|」で区切った文）。渡した時だけ、言葉の途中で折らない */
  breaks?: Record<string, string>;
  /** この行き先の台詞が出ている間は、次の台詞へ送らない */
  stayOn?: GuideLine["to"];
  /** 今だけの知らせ（ページを開けている・開けなかった）。出ている間は、いつもの台詞を待たせる。again があれば、押すともう一度試す */
  say?: (Copy & { again?: () => void; onSkip: () => void }) | null;
  /** 今は言わないが、後で出る事がある台詞。見えない形で敷いて、出た時に吹き出しの高さが変わらないようにする */
  keep: Copy[];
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
    if (reduced || !active || paused || w <= RABBIT_W + 30) {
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
  const stay = !!stayOn && lines[Math.min(idx, lines.length - 1)]?.to === stayOn;
  useEffect(() => {
    if (!active || hold || stay || say || lines.length < 2) return;
    const t = setTimeout(() => setIdx((i) => (i + 1) % lines.length), reduced ? 8000 : 6000);
    return () => clearTimeout(t);
  }, [idx, active, hold, stay, !!say, lines.length, reduced, linesKey]);

  const line: Copy | undefined = say ?? lines[Math.min(idx, lines.length - 1)];
  const laneW = laneRef.current?.clientWidth ?? 0;
  const tailX = Math.max(22, Math.min(laneW - 22, floorLeft + x + RABBIT_W / 2));
  const moveStyle = { transitionDuration: `${dur}s` };

  const next = () => (say ? say.onSkip() : setIdx((i) => (i + 1) % Math.max(1, lines.length)));
  return (
    <div className="st-lane" ref={laneRef}>
      <p className="st-visually-hidden" aria-live="polite">
        {active && say ? say.text : ""}
      </p>
      {line && (
        <div className="st-bubble-wrap">
        <button
          type="button"
          className="st-bubble"
          aria-disabled={say && !say.again ? true : undefined}
          onClick={() => (say ? say.again?.() : onGo(line as GuideLine))}
          onPointerEnter={() => setHold(true)}
          onPointerLeave={() => setHold(false)}
          // キーボードで選んだ時だけ止める。指で押した後に窓から戻ってきた時は止めない（うさぎを黙らせない）
          onFocus={(e) => setHold(e.currentTarget.matches(":focus-visible"))}
          onBlur={() => setHold(false)}
        >
          {/* 台詞を全部同じ場所に重ねて置き、今の1つだけを見せる。吹き出しの高さは一番長い台詞で決まり、切り替わっても下の物が動かない */}
          <span className="st-bubble-stack">
            {[...lines, ...keep.filter((k) => !lines.some((l) => l.text === k.text))].map((l, i) => (
              breaks?.[l.text] ? (
                <span key={i + linesKey} className={`st-bubble-text is-words${l.text === line?.text ? " is-on" : ""}`}>
                  {l.kari && (
                    <span className="st-kari" aria-hidden="true">
                      {UI.kariMark}
                    </span>
                  )}
                  {breaks[l.text].split("|").map((w, k) => (
                    <Fragment key={k}>
                      {k > 0 && <wbr />}
                      {w}
                    </Fragment>
                  ))}
                </span>
              ) : (
                <CopyText c={l} key={i + linesKey} className={`st-bubble-text${l.text === line?.text ? " is-on" : ""}`} />
              )
            ))}
          </span>
          <span className="st-bubble-tail" style={{ transform: `translateX(${tailX}px)`, ...moveStyle }} aria-hidden="true" />
        </button>
        {/* 止まっている間も、自分で次の台詞へ送れる（キーボード・読み上げ・読むのが早い人のため） */}
        {lines.length > 1 && (
          <button type="button" className="st-bubble-next" onClick={next} aria-label={say && !say.again ? UI.guideStop : UI.guideNext}>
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
/** 試作（?an=1・2）で、窓から窓へ移る時に立てる印。次に開く窓は、今の窓の履歴の1段をそのまま引き継ぐ（積み直さない） */
export const overlayHandoff = { pending: false };
/** 「閉じる」を続けて2回押した時の2回目が、窓の消えた後ろの物（貼り紙・発車案内）に当たらないよう、少しの間だけ「押す」を受け付けない。
 *  止めるのは、閉じるのに押した所のすぐ近くと、押した場所の分からない押し方（detail が 0。Chrome と Safari の Enter など）だけ。離れた所の物は、閉じてすぐ押せる。
 *  時刻だけで決めるので、止まったまま残らない。払う動きは止めない */
const AFTER_CLOSE_MS = 700;
/** 「同じ所をもう1度押した」と見る近さ（px。指の太さで少しずれる分） */
const SAME_SPOT = 48;
/** 端末の「戻る」で閉じた時は、指が画面に無いので短く */
const AFTER_BACK_MS = 350;
/** 横長の掲示板が窓の「閉じる」の真下に来るので、「閉じる」のあった所だけは、窓が下がり切ってすぐの分まで見る */
const CLOSER_SPOT_MS = 500;
let spotUntil = -Infinity;
let spotAt: { x: number; y: number } | null = null;
let blockUntil = -Infinity;
let blockAt: { x: number; y: number } | null = null;
/** 開いた直後は、開くのに押した所をもう1度押しても、上がってきた窓の中のリンクに当たらないようにする（窓が上がり切るまでと、続けて押す間） */
const AFTER_OPEN_MS = 500;
/** 最後に押した所 */
let lastPress: { x: number; y: number; at: number } | null = null;
const notePress = (e: PointerEvent) => void (lastPress = { x: e.clientX, y: e.clientY, at: performance.now() });
if (typeof window !== "undefined") window.addEventListener("pointerdown", notePress, true);
let guarding = false;
function swallowClick(e: MouseEvent) {
  const now = performance.now();
  const near = (p: { x: number; y: number }) => Math.hypot(e.clientX - p.x, e.clientY - p.y) <= SAME_SPOT;
  const closer = now < spotUntil && spotAt && e.detail > 0 && near(spotAt);
  if (!closer && (now >= blockUntil || (blockAt && e.detail > 0 && !near(blockAt)))) return;
  e.preventDefault();
  e.stopPropagation();
}
/** at が無い時（端末の「戻る」）は、どこを押しても受け付けない */
function guardAfterClose(ms: number, at: { x: number; y: number } | null) {
  blockUntil = Math.max(blockUntil, performance.now() + ms);
  blockAt = at;
  if (guarding) return;
  guarding = true;
  window.addEventListener("click", swallowClick, true);
}

/** 振り向いた直後、同じ所をもう1度押しても、着いた側のその場所にある物に当たらないようにする。
 *  turnMs は振り向きにかかる時間（動きを減らす設定では 0）。着くまでと、着いて少しの間だけ止める */
export function guardAfterTurn(turnMs: number) {
  if (lastPress && performance.now() - lastPress.at < 1000) guardAfterClose(Math.max(AFTER_OPEN_MS, turnMs + 160), lastPress);
}

/** 窓を戻るボタンでも閉じられるようにする（@/hooks/useBackClose と同じ働き）。
 *  layered の時だけ: 開発中の二重の呼び出しで履歴を2段積まない・窓から窓へ移る時は履歴の1段を引き継ぐ */
export function useStationBackClose(onClose: () => void, layered: boolean): () => void {
  const cb = useRef(onClose);
  cb.current = onClose;
  const entered = useRef(false);
  // 窓が下がっている間にもう1度「閉じる」を押しても、2段戻って駅の外へ出ないようにする
  const closing = useRef(false);
  useEffect(() => {
    // 新しい形では、どちら側のどの店にいたかも写す（窓を開いたまま読み直しても、同じ所で開くように。StationPage.tsx の dropStaleOverlay）
    const { stationSide, omiseAt } = window.history.state ?? {};
    if (!layered) window.history.pushState({ overlay: true }, "");
    else if (!entered.current) {
      entered.current = true;
      const adopt = overlayHandoff.pending && window.history.state?.overlay === true;
      overlayHandoff.pending = false;
      if (!adopt) window.history.pushState({ overlay: true, stationSide, omiseAt }, "");
    }
    const onPop = () => {
      // 端末の「戻る」で閉じ始めた時も、下がっている間の「閉じる」や Esc を数えない
      if (!closing.current) {
        const r = document.querySelector(".st-sheet-close")?.getBoundingClientRect();
        spotAt = r ? { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 } : null;
        spotUntil = performance.now() + CLOSER_SPOT_MS;
        guardAfterClose(AFTER_BACK_MS, null);
      }
      closing.current = true;
      overlayClosing.tell?.();
      cb.current();
    };
    // 次の窓が開いたら、前の窓の押し止めは終わり（同じ所にある、次の窓の「閉じる」を1回で効かせる）
    blockUntil = spotUntil = -Infinity;
    if (layered && lastPress && performance.now() - lastPress.at < 1000) guardAfterClose(AFTER_OPEN_MS, lastPress);
    lastPress = null;
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
    };
    // 開いた時に1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    overlayClosing.tell?.();
    guardAfterClose(AFTER_CLOSE_MS, lastPress);
    window.history.back();
  }, []);
}

const SHEET_LEAVE_MS = 200;
/** 窓が閉じ始めた時に知らせる口（別のページへ移るのを待つ間に自分で窓を閉じたら、移るのをやめるため） */
export const overlayClosing: { tell: (() => void) | null } = { tell: null };
export function Sheet({
  title,
  onClose,
  children,
  labelId,
  closerRef,
  className,
  layered = false,
  headExtra,
  notice,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  labelId: string;
  closerRef?: { current: (() => void) | null };
  /** 試作（?an=1・2）の重ねる一覧は、電車を切り替えても高さが変わらないよう、高さを決めて開く */
  className?: string;
  /** 試作（?an=1・2）の窓: 閉じる時も0.2秒で下がる（動きを減らす設定では即座）・見出しを下へ払うと閉じる・窓から窓へ移る時は履歴を引き継ぐ */
  layered?: boolean;
  /** 見出しの横（閉じるの左）に置く物 */
  headExtra?: ReactNode;
  /** 窓の下の端に浮かせる、今だけの知らせ */
  notice?: string;
}) {
  const [leaving, setLeaving] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onPopClose = () => {
    if (!layered || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return onClose();
    setLeaving(true);
    leaveTimer.current = setTimeout(onClose, SHEET_LEAVE_MS);
  };
  useEffect(() => () => {
    if (leaveTimer.current) clearTimeout(leaveTimer.current);
  }, []);
  const close = useStationBackClose(onPopClose, layered);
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
  // 見出しを下へ払うと閉じる（片手で閉じやすいように。試作の窓だけ）
  const drag = useRef<{ y: number; id: number; dy: number; moving: boolean } | null>(null);
  const onHeadDown = (e: React.PointerEvent) => {
    if (!layered || e.button !== 0) return;
    drag.current = { y: e.clientY, id: e.pointerId, dy: 0, moving: false };
  };
  const onHeadMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.dy = Math.max(0, e.clientY - d.y);
    if (!d.moving && d.dy > 8) {
      d.moving = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (d.moving && ref.current) {
      ref.current.style.transition = "none";
      ref.current.style.transform = `translateY(${d.dy}px)`;
    }
  };
  const onHeadUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId || !d.moving) return;
    const el = ref.current;
    if (el) el.style.transition = "";
    if (d.dy > 72) close();
    else if (el) el.style.transform = "";
  };
  return (
    <div className={`st-sheet-back station-art${className ? ` ${className}-back` : ""}${leaving ? " is-leaving" : ""}`} onClick={close} data-noswipe>
      <div className={`st-sheet${className ? ` ${className}` : ""}${leaving ? " is-leaving" : ""}`} role="dialog" aria-modal="true" aria-labelledby={labelId} ref={ref} onClick={(e) => e.stopPropagation()}>
        <div className="st-sheet-head" onPointerDown={onHeadDown} onPointerMove={onHeadMove} onPointerUp={onHeadUp} onPointerCancel={onHeadUp}>
          {layered && <span className="ly-grab" aria-hidden="true" />}
          <h2 id={labelId} className="st-sheet-title">
            {title}
          </h2>
          {headExtra}
          <button type="button" className="st-sheet-close" onClick={close}>
            {UI.sheetClose}
          </button>
        </div>
        <div className="st-sheet-body">{children}</div>
        <p className="st-sheet-notice" role="status">{notice}</p>
      </div>
    </div>
  );
}

// 窓を開いた時は、最初に見える分だけ並べて窓を早く出す。残りは窓が上がり切ってから、手の空いた時に少しずつ足す
const LIST_FIRST = 12;
const LIST_STEP = 30;
const LIST_AFTER_MS = 320; // 窓が下から上がる動き（0.28秒）の後
function useGrowingCount(total: number): number {
  const [n, setN] = useState(LIST_FIRST);
  useEffect(() => {
    if (n >= total) return;
    let idle = 0;
    const ric = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 16));
    const cic = window.cancelIdleCallback ?? window.clearTimeout;
    const t = window.setTimeout(
      () => {
        idle = ric(() => setN((x) => Math.min(total, x + LIST_STEP)), { timeout: 200 });
      },
      n === LIST_FIRST ? LIST_AFTER_MS : 0,
    );
    return () => {
      window.clearTimeout(t);
      if (idle) cic(idle);
    };
  }, [n, total]);
  return Math.min(n, total);
}

export function FullList({ line, fc, videos, now, newSince, kariFirstOnly, soonMark }: { line: LineKey; fc: FcItem[]; videos: VideoItem[]; now: number; newSince: number; /** 試作: 種類の説明の仮の札は1行目にだけ付ける */ kariFirstOnly?: boolean; soonMark?: boolean }) {
  const count = useGrowingCount(line === "fc" ? fc.length : videos.length);
  return (
    <>
      <ul className="st-full">
        {line === "fc"
          ? fc.slice(0, count).map((it, i) => (
              <li key={it.id}>
                {it.url ? (
                  <a className="st-full-row" href={it.url} target="_blank" rel="noopener noreferrer">
                    <FcRowBody item={it} now={now} isNew={it.enteredAt > newSince} kariMark={!kariFirstOnly || i === 0} soonMark={soonMark} />
                    <span className="st-full-go">{it.official ? officialGo(it.url) : UI.sheetOfficial}</span>
                  </a>
                ) : (
                  <div className="st-full-row is-nolink">
                    <FcRowBody item={it} now={now} isNew={it.enteredAt > newSince} kariMark={!kariFirstOnly || i === 0} soonMark={soonMark} />
                  </div>
                )}
              </li>
            ))
          : videos.slice(0, count).map((it) => (
              <li key={it.id}>
                <a className="st-full-row" href={it.url} target="_blank" rel="noopener noreferrer">
                  <VideoRowBody item={it} isNew={it.enteredAt > newSince} />
                  <span className="st-full-go">{UI.sheetYoutube}</span>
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

/** グループ名の折り返してよい所に <wbr> を入れる（ひらがな→カタカナの境目と、長いカタカナの「ー」の後）。それ以外の所では折らない */
function withBreaks(name: string): ReactNode {
  const cuts = new Set<number>();
  for (let i = 1; i < name.length; i++) {
    if (/[\u3041-\u309f]/.test(name[i - 1]) && /[\u30a0-\u30ff]/.test(name[i])) cuts.add(i);
  }
  const kana = name.match(/[\u30a0-\u30ff]{8,}/);
  if (kana && kana.index !== undefined) {
    const mid = kana.index + kana[0].length / 2;
    let best = -1;
    for (let i = kana.index + 1; i < kana.index + kana[0].length - 1; i++) if (name[i - 1] === "ー" && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
    if (best > 0) cuts.add(best);
  }
  if (!cuts.size) return name;
  const out: ReactNode[] = [];
  let last = 0;
  for (const c of [...cuts].sort((x, y) => x - y)) {
    out.push(name.slice(last, c), <wbr key={c} />);
    last = c;
  }
  out.push(name.slice(last));
  return out;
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
                <span>{withBreaks(g.name)}</span>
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
