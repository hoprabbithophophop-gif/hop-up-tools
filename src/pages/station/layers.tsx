// 「縦に伸ばさない。1画面の中で重ねる」（軸5・Hop が固定 2026-12-20）の試作の部品。
// 電車4本の行き先表示（件数と印つき）・重ねて開く一覧の電車の切り替え・メディアと SNS の行・景色の中に吊る発車案内（?an=2）
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cleanFcTitle } from "@/lib/icsCore";
import { NEAR_MS, type MiniItem } from "./anPrototype";
import { LAYER, UI } from "./copy";
import type { FcItem, VideoItem } from "./data";
import { CopyText, fmtDeadline, fmtPublished } from "./parts";

export type Line4 = "fc" | "media" | "youtube" | "sns";
/** 並びは Hop の決定（12月20日）の順: チケット・メディア・YouTube・SNS */
export const LINES4: Line4[] = ["fc", "media", "youtube", "sns"];
export const LINE_NAME: Record<Line4, string> = { fc: LAYER.ticket, media: LAYER.media, youtube: UI.boardYoutube, sns: LAYER.sns };
export const LINE_DOT: Record<Line4, string> = { fc: "var(--st-mint-d)", media: "var(--st-lav-d)", youtube: "var(--st-peach-d)", sns: "var(--st-sky-d)" };

export interface LineState {
  status: "loading" | "ok" | "error";
  count: number;
  fresh: number;
  near: number;
}

export interface Items4 {
  fc: FcItem[];
  videos: VideoItem[];
  media: MiniItem[];
  sns: MiniItem[];
}

export function lineStates(cur: Items4, newSince: number, now: number, st: { fc: LineState["status"]; youtube: LineState["status"] }): Record<Line4, LineState> {
  return {
    fc: { status: st.fc, count: cur.fc.length, fresh: cur.fc.filter((f) => f.enteredAt > newSince).length, near: cur.fc.filter((f) => f.deadlineAt - now < NEAR_MS).length },
    media: { status: "ok", count: cur.media.length, fresh: cur.media.filter((m) => m.enteredAt > newSince).length, near: 0 },
    youtube: { status: st.youtube, count: cur.videos.length, fresh: cur.videos.filter((v) => v.enteredAt > newSince).length, near: 0 },
    sns: { status: "ok", count: cur.sns.length, fresh: cur.sns.filter((s) => s.enteredAt > newSince).length, near: 0 },
  };
}

function stateLabel(name: string, s: LineState): string {
  if (s.status !== "ok") return name;
  const parts = [`${s.count}${UI.countUnit}`];
  if (s.fresh) parts.push(`${UI.newMark}${s.fresh}${UI.countUnit}`);
  if (s.near) parts.push(`${LAYER.nearLong}${s.near}${UI.countUnit}`);
  return `${name}（${parts.join("、")}）`;
}

/** 印: 新着と期限間近。狭い所では数を省き、広い所では数を添える（件数は別に出る） */
function Marks({ s }: { s: LineState }) {
  if (s.status !== "ok" || (!s.fresh && !s.near)) return null;
  return (
    <span className="ly-marks" aria-hidden="true">
      {s.near > 0 && (
        <span className="ly-mark is-near">
          {LAYER.near}
          <span className="ly-mark-n">{s.near}</span>
        </span>
      )}
      {s.fresh > 0 && (
        <span className="ly-mark is-new">
          {UI.newMark}
          <span className="ly-mark-n">{s.fresh}</span>
        </span>
      )}
    </span>
  );
}

/** 停まっている電車の上の行き先表示（4本の形）。名前・件数・印。押すと、その電車の一覧が景色の上に重なって開く */
export function TrainPlate4({ line, anchor, s, onOpen, bare }: { line: Line4; anchor: string; s: LineState; onOpen: () => void; bare?: boolean }) {
  const name = LINE_NAME[line];
  const lit = s.status === "ok" && (s.fresh > 0 || s.near > 0);
  return (
    <button
      type="button"
      className={`st-plate is-train ly-plate${lit ? " is-new" : ""}${bare ? " is-bare" : ""}`}
      data-3d-anchor={anchor}
      style={{ ["--line" as string]: LINE_DOT[line] }}
      onClick={onOpen}
      aria-label={`${stateLabel(name, s)} ${LAYER.openList}`}
    >
      <span className="ly-plate-top" aria-hidden="true">
        <span className="st-plate-name">{name}</span>
        {!bare && s.status === "ok" && <span className="ly-count">{s.count}</span>}
      </span>
      {/* ?an=2 は、すぐ上の吊った発車案内に件数と印が出ているので、札は名前だけ（光り方で印のある電車は分かる） */}
      {!bare && <Marks s={s} />}
    </button>
  );
}

/** 重ねて開く一覧・吊った発車案内の上の、電車の切り替え（矢印キーで移れる） */
export function LineTabs({ current, states, onPick, idPrefix }: { current: Line4; states: Record<Line4, LineState>; onPick: (l: Line4) => void; idPrefix: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    const i = LINES4.indexOf(current);
    let n = -1;
    if (e.key === "ArrowRight") n = (i + 1) % LINES4.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + LINES4.length) % LINES4.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = LINES4.length - 1;
    if (n < 0) return;
    e.preventDefault();
    onPick(LINES4[n]);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-line="${LINES4[n]}"]`)?.focus());
  };
  return (
    <div className="ly-tabs" role="tablist" aria-label={LAYER.linesLabel} ref={ref} onKeyDown={onKey} data-noswipe>
      {LINES4.map((l) => {
        const on = l === current;
        const s = states[l];
        return (
          <button
            key={l}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${l}`}
            aria-selected={on}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={on ? 0 : -1}
            data-line={l}
            className={`ly-tab${on ? " is-on" : ""}`}
            style={{ ["--line" as string]: LINE_DOT[l] }}
            onClick={() => onPick(l)}
            aria-label={stateLabel(LINE_NAME[l], s)}
          >
            <span className="ly-tab-name" aria-hidden="true">{LINE_NAME[l]}</span>
            <span className="ly-tab-sub" aria-hidden="true">
              {s.status === "ok" && <span className="ly-count">{s.count}</span>}
              <Marks s={s} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ─── メディアと SNS の1行 ───
const WD = ["日", "月", "火", "水", "木", "金", "土"];
const fmtDay = (t: number) => {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`;
};
export function MiniRowBody({ item, line, isNew, compact }: { item: MiniItem; line: "media" | "sns"; isNew: boolean; compact?: boolean }) {
  // 雑誌は発売日だけ、テレビ・ラジオは放送の日時
  const time = line === "media" ? (item.kind === "雑誌" ? `${fmtDay(item.at)} ${LAYER.onSale}` : fmtPublished(item.at)) : fmtPublished(item.at);
  const sub = line === "media" ? `${item.source}・${item.group}` : `${item.name ?? item.group}・${item.source}`;
  if (compact)
    return (
      <>
        <span className="ly-hang-time">{time}</span>
        <span className="ly-hang-text">{sub}</span>
        {isNew && <span className="st-new">{UI.newMark}</span>}
      </>
    );
  return (
    <>
      <span className="st-row-top">
        <span className="st-row-time is-plain">{time}</span>
        <span className="st-kind">{item.kind}</span>
        {isNew && <span className="st-new">{UI.newMark}</span>}
      </span>
      <span className="st-row-title">{sub}</span>
    </>
  );
}

export function MiniList({ line, items, newSince }: { line: "media" | "sns"; items: MiniItem[]; newSince: number }) {
  return (
    <ul className="st-full">
      {items.map((it) => (
        <li key={it.id}>
          <div className="st-full-row is-nolink">
            <MiniRowBody item={it} line={line} isNew={it.enteredAt > newSince} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** 一覧の見出しの下に添える、その電車で何が取れるかの短い言葉（decisions.md 12-20。言葉は Hop が直すまで仮） */
export function LineHint({ line }: { line: Line4 }) {
  const c = LAYER.hints[line];
  return c ? <CopyText c={c} className="ly-hint" /> : null;
}

/** ?an=2: 景色の中に吊る発車案内。4本を1枚に重ね、選んだ電車の次の数本を出す。押すと、その電車の一覧が重なって開く */
export function HangBoard({
  line,
  states,
  onPick,
  onOpen,
  rows,
  cur,
  now,
  newSince,
  emptyText,
}: {
  line: Line4;
  states: Record<Line4, LineState>;
  onPick: (l: Line4) => void;
  onOpen: (l: Line4) => void;
  rows: number;
  cur: Items4;
  now: number;
  newSince: number;
  emptyText: string;
}) {
  const s = states[line];
  let body: ReactNode;
  if (s.status === "loading") body = <span className="ly-hang-msg">{UI.boardLoading}</span>;
  else if (s.status === "error") body = <span className="ly-hang-msg">{UI.boardError}</span>;
  else if (s.count === 0) body = <span className="ly-hang-msg">{emptyText}</span>;
  else if (line === "fc")
    body = cur.fc.slice(0, rows).map((it) => {
      const near = it.deadlineAt - now < NEAR_MS;
      return (
        <span className="ly-hang-row" key={it.id}>
          <span className={`ly-hang-time${near ? " is-soon" : ""}`}>{fmtDeadline(it.deadlineAt, now)}</span>
          <span className="ly-hang-text">{cleanFcTitle(it.title)}</span>
          {it.enteredAt > newSince && <span className="st-new">{UI.newMark}</span>}
        </span>
      );
    });
  else if (line === "youtube")
    body = cur.videos.slice(0, rows).map((it) => (
      <span className="ly-hang-row" key={it.id}>
        <span className="ly-hang-time">{fmtPublished(it.publishedAt)}</span>
        <span className="ly-hang-text">{it.title}</span>
        {it.enteredAt > newSince && <span className="st-new">{UI.newMark}</span>}
      </span>
    ));
  else
    body = (line === "media" ? cur.media : cur.sns).slice(0, rows).map((it) => (
      <span className="ly-hang-row" key={it.id}>
        <MiniRowBody item={it} line={line} isNew={it.enteredAt > newSince} compact />
      </span>
    ));
  return (
    <div className="ly-hang">
      <span className="st-wires ly-hang-wires" aria-hidden="true" />
      <div className="ly-hang-board">
        <LineTabs current={line} states={states} onPick={onPick} idPrefix="ly-hang" />
        <div id="ly-hang-panel" role="tabpanel" aria-labelledby={`ly-hang-tab-${line}`}>
        <button type="button" className="ly-hang-body" onClick={() => onOpen(line)}>
          <span className="ly-hang-rows">{body}</span>
          <span className="ly-hang-all">
            {LAYER.openList}
            <span aria-hidden="true"> ›</span>
          </span>
        </button>
        </div>
      </div>
    </div>
  );
}
