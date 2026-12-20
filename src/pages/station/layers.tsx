// 「縦に伸ばさない。1画面の中で重ねる」（軸5・Hop が固定 2026-12-20）の試作の部品。
// 電車4本の行き先表示（件数と印つき）・重ねて開く一覧の切り替え・メディアと SNS の行・景色の中に吊る発車案内（?an=2）
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cleanFcTitle } from "@/lib/icsCore";
import { NEAR_MS, type MiniItem } from "./anPrototype";
import { DISCLAIMER_SHORT, LAYER, UI } from "./copy";
import type { FcItem, VideoItem } from "./data";
import { CopyText, fmtDeadline, fmtPublished } from "./parts";

export type Line4 = "fc" | "media" | "youtube" | "sns";
/** 並びは景色の電車の並び（左から メディア・チケット・YouTube・SNS）。切り替えのタブ・Tab キーの順もこれ（decisions.md 12-20） */
export const LINES4: Line4[] = ["media", "fc", "youtube", "sns"];
export const LINE_NAME: Record<Line4, string> = { fc: LAYER.ticket, media: LAYER.media, youtube: UI.boardYoutube, sns: LAYER.sns };
export const LINE_DOT: Record<Line4, string> = { fc: "var(--st-mint-d)", media: "var(--st-lav-d)", youtube: "var(--st-peach-d)", sns: "var(--st-sky-d)" };

export interface LineState {
  status: "loading" | "ok" | "error";
  count: number;
  /** 読む上限に当たっていて、本当はもっとある（YouTube の300本） */
  capped: boolean;
  fresh: number;
  near: number;
  /** メンバーのタブを見ている時、グループ全体には推しの分より多い新着か間近がある */
  more: boolean;
}

export interface Items4 {
  fc: FcItem[];
  videos: VideoItem[];
  media: MiniItem[];
  sns: MiniItem[];
}

/** 推しで絞っている時の印（今見ているタブの色の丸と、その名前） */
export interface FilterMark {
  color: string;
  label: string;
}

const listOf = (it: Items4, l: Line4): { enteredAt: number }[] => (l === "fc" ? it.fc : l === "youtube" ? it.videos : l === "media" ? it.media : it.sns);
export const freshOf = (it: Items4, l: Line4, since: number) => listOf(it, l).filter((x) => x.enteredAt > since).length;
export const nearOf = (it: Items4, l: Line4, now: number) => (l === "fc" ? it.fc.filter((f) => f.deadlineAt - now < NEAR_MS).length : 0);

export function lineStates(
  cur: Items4,
  sinceOf: (l: Line4) => number,
  now: number,
  status: Record<Line4, LineState["status"]>,
  cappedOf: (l: Line4, count: number) => boolean,
  moreOf: (l: Line4, fresh: number, near: number) => boolean,
): Record<Line4, LineState> {
  const out = {} as Record<Line4, LineState>;
  for (const l of LINES4) {
    const count = listOf(cur, l).length;
    const fresh = freshOf(cur, l, sinceOf(l));
    const near = nearOf(cur, l, now);
    out[l] = { status: status[l], count, capped: cappedOf(l, count), fresh, near, more: status[l] === "ok" && moreOf(l, fresh, near) };
  }
  return out;
}

const countText = (s: LineState) => `${s.count}${s.capped ? "+" : ""}`;

function stateLabel(name: string, s: LineState, filter: FilterMark | null): string {
  if (s.status !== "ok") return name;
  const parts = [`${countText(s)}${UI.countUnit}`];
  if (s.fresh) parts.push(`${UI.newMark}${s.fresh}${UI.countUnit}`);
  if (s.near) parts.push(`${LAYER.nearLong}${s.near}${UI.countUnit}`);
  if (s.more) parts.push(LAYER.allMarkLong);
  return `${name}（${filter ? `${LAYER.filterOf(filter.label)} ` : ""}${parts.join("、")}）`;
}

/** 件数（推しで絞っている時は、今見ているタブの色の丸を前に付ける） */
function Count({ s, filter }: { s: LineState; filter: FilterMark | null }) {
  if (s.status !== "ok") return null;
  return (
    <>
      {filter && <span className="st-dot ly-filter-dot" style={{ background: filter.color }} />}
      <span className="ly-count">{countText(s)}</span>
    </>
  );
}

/** 印: 新着と期限間近と、グループ全体の分。狭い所では数を省き、広い所では数を添える（件数は別に出る） */
function Marks({ s }: { s: LineState }) {
  if (s.status !== "ok" || (!s.fresh && !s.near && !s.more)) return null;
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
      {s.more && <span className="ly-mark is-all">{LAYER.allMark}</span>}
    </span>
  );
}

/** 停まっている電車の上の行き先表示（4本の形）。名前・件数・印。押すと、その電車の一覧が景色の上に重なって開く */
export function TrainPlate4({ line, anchor, s, onOpen, bare, filter }: { line: Line4; anchor: string; s: LineState; onOpen: () => void; bare?: boolean; filter: FilterMark | null }) {
  const name = LINE_NAME[line];
  const lit = s.status === "ok" && (s.fresh > 0 || s.near > 0);
  return (
    <button
      type="button"
      className={`st-plate is-train ly-plate${lit ? " is-new" : ""}${bare ? " is-bare" : ""}`}
      data-3d-anchor={anchor}
      style={{ ["--line" as string]: LINE_DOT[line] }}
      onClick={onOpen}
      // ?an=2 は、すぐ上の吊った発車案内のタブに件数と印が出ているので、読み上げの名前は短く
      aria-label={bare ? LAYER.openListOf(name) : `${stateLabel(name, s, filter)} ${LAYER.openList}`}
    >
      <span className="ly-plate-top" aria-hidden="true">
        <span className="st-plate-name">{name}</span>
        {!bare && <Count s={s} filter={filter} />}
      </span>
      {/* ?an=2 は札は名前だけ（光り方で印のある電車は分かる） */}
      {!bare && <Marks s={s} />}
    </button>
  );
}

/** 切り替えのタブの1つ */
export interface TabItem<K extends string> {
  key: K;
  name: string;
  aria: string;
  dot?: string;
  sub?: ReactNode;
}

/** タブの列（矢印キー・Home・End で移り、Tab キーでは列に1回だけ止まる）。電車の切り替えと、店と掲示板の切り替えで同じ部品 */
export function KeyTabs<K extends string>({ items, current, onPick, idPrefix, label, className, autoFocus }: { items: TabItem<K>[]; current: K; onPick: (k: K) => void; idPrefix: string; label: string; className?: string; /** 窓を開いた時、選んでいるタブに居場所を置く */ autoFocus?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    const i = items.findIndex((t) => t.key === current);
    let n = -1;
    if (e.key === "ArrowRight") n = (i + 1) % items.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + items.length) % items.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = items.length - 1;
    if (n < 0) return;
    e.preventDefault();
    const k = items[n].key;
    onPick(k);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-key="${k}"]`)?.focus());
  };
  return (
    <div className={`ly-tabs${className ? ` ${className}` : ""}`} role="tablist" aria-label={label} ref={ref} onKeyDown={onKey} data-noswipe>
      {items.map((t) => {
        const on = t.key === current;
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${t.key}`}
            aria-selected={on}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={on ? 0 : -1}
            data-autofocus={autoFocus && on ? "" : undefined}
            data-key={t.key}
            data-line={t.key}
            className={`ly-tab${on ? " is-on" : ""}${t.dot ? " has-dot" : ""}`}
            style={t.dot ? { ["--line" as string]: t.dot } : undefined}
            onClick={() => onPick(t.key)}
            aria-label={t.aria}
          >
            <span className="ly-tab-name" aria-hidden="true">{t.name}</span>
            <span className="ly-tab-sub" aria-hidden="true">{t.sub}</span>
          </button>
        );
      })}
    </div>
  );
}

/** 重ねて開く一覧・吊った発車案内の上の、電車の切り替え */
export function LineTabs({ current, states, onPick, idPrefix, filter, autoFocus }: { current: Line4; states: Record<Line4, LineState>; onPick: (l: Line4) => void; idPrefix: string; filter: FilterMark | null; autoFocus?: boolean }) {
  const items: TabItem<Line4>[] = LINES4.map((l) => ({
    key: l,
    name: LINE_NAME[l],
    aria: stateLabel(LINE_NAME[l], states[l], filter),
    dot: LINE_DOT[l],
    sub: (
      <>
        <Count s={states[l]} filter={filter} />
        <Marks s={states[l]} />
      </>
    ),
  }));
  return <KeyTabs items={items} current={current} onPick={onPick} idPrefix={idPrefix} label={LAYER.linesLabel} autoFocus={autoFocus} />;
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
    <>
      <ul className="st-full">
        {items.map((it) => (
          <li key={it.id}>
            <div className="st-full-row is-nolink">
              <MiniRowBody item={it} line={line} isNew={it.enteredAt > newSince} />
            </div>
          </li>
        ))}
      </ul>
      {/* 全部を出した画面の下の、機械で集めた情報の断り（完成の線 場面4-2。FC締切と YouTube の一覧と同じ） */}
      <p className="st-disclaimer">
        <CopyText c={DISCLAIMER_SHORT} />
      </p>
    </>
  );
}

/** 一覧の見出しの下に添える、その電車で何が取れるかの短い言葉（decisions.md 12-20。言葉は Hop が直すまで仮）。
 *  添える言葉の無い電車でも同じ高さを空けておく（電車を替えた時に1行目が上下しないように） */
export function LineHint({ line }: { line: Line4 }) {
  const c = LAYER.hints[line];
  return c ? <CopyText c={c} className="ly-hint" /> : <span className="ly-hint" aria-hidden="true" />;
}

/** 吊った発車案内の1行の題名: 頭に並ぶハッシュタグは省く（狭い1行で中身が見えるように） */
const dropLeadingTags = (t: string) => t.replace(/^(?:\s*[#＃][^\s#＃]+)+\s*/, "") || t;

function hangRows(line: Line4, cur: Items4, rows: number, now: number, newSince: number): ReactNode {
  if (line === "fc")
    return cur.fc.slice(0, rows).map((it) => {
      const near = it.deadlineAt - now < NEAR_MS;
      return (
        <span className="ly-hang-row" key={it.id}>
          <span className={`ly-hang-time${near ? " is-soon" : ""}`}>{fmtDeadline(it.deadlineAt, now)}</span>
          <span className="ly-hang-text">{cleanFcTitle(it.title)}</span>
          {it.enteredAt > newSince && <span className="st-new">{UI.newMark}</span>}
        </span>
      );
    });
  if (line === "youtube")
    return cur.videos.slice(0, rows).map((it) => (
      <span className="ly-hang-row" key={it.id}>
        <span className="ly-hang-time">{fmtPublished(it.publishedAt)}</span>
        <span className="ly-hang-text">{dropLeadingTags(it.title)}</span>
        {it.enteredAt > newSince && <span className="st-new">{UI.newMark}</span>}
      </span>
    ));
  return (line === "media" ? cur.media : cur.sns).slice(0, rows).map((it) => (
    <span className="ly-hang-row" key={it.id}>
      <MiniRowBody item={it} line={line} isNew={it.enteredAt > newSince} compact />
    </span>
  ));
}

function hangBody(line: Line4, s: LineState, cur: Items4, rows: number, now: number, newSince: number, emptyText: string): ReactNode {
  if (s.status === "loading") return <span className="ly-hang-msg">{UI.boardLoading}</span>;
  if (s.status === "error") return <span className="ly-hang-msg">{LAYER.boardError}</span>;
  if (s.count === 0) return <span className="ly-hang-msg">{emptyText}</span>;
  return hangRows(line, cur, rows, now, newSince);
}

/** ?an=2: 景色の中に吊る発車案内。4本を1枚に重ね、選んだ電車の次の数本を出す。押すと、その電車の一覧が重なって開く。
 *  広い画面（wide）では、タブで重ねずに4本を横に並べて全部出す（concept「広い画面では発車案内に出せる本数を増やす」） */
export function HangBoard({
  line,
  states,
  onPick,
  onOpen,
  rows,
  cur,
  now,
  newSinceOf,
  emptyText,
  filter,
  wide,
}: {
  line: Line4;
  states: Record<Line4, LineState>;
  onPick: (l: Line4) => void;
  onOpen: (l: Line4) => void;
  rows: number;
  cur: Items4;
  now: number;
  newSinceOf: (l: Line4) => number;
  emptyText: string;
  filter: FilterMark | null;
  wide: boolean;
}) {
  if (wide)
    return (
      <div className="ly-hang is-wide">
        <span className="st-wires ly-hang-wires" aria-hidden="true" />
        <div className="ly-hang-board ly-hang-cols">
          {LINES4.map((l) => {
            const s = states[l];
            return (
              <button key={l} type="button" className="ly-hang-col" style={{ ["--line" as string]: LINE_DOT[l] }} onClick={() => onOpen(l)} aria-label={LAYER.openListOf(LINE_NAME[l])} aria-describedby={`ly-hang-st-${l} ly-hang-rows-${l}`}>
                <span className="ly-hang-colhead" aria-hidden="true">
                  <span className="ly-hang-colname">{LINE_NAME[l]}</span>
                  <span className="ly-tab-sub">
                    <Count s={s} filter={filter} />
                    <Marks s={s} />
                  </span>
                </span>
                <span className="st-visually-hidden" id={`ly-hang-st-${l}`}>{stateLabel(LINE_NAME[l], s, filter)}</span>
                <span className="ly-hang-rows" id={`ly-hang-rows-${l}`}>{hangBody(l, s, cur, rows, now, newSinceOf(l), emptyText)}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  const s = states[line];
  return (
    <div className="ly-hang">
      <span className="st-wires ly-hang-wires" aria-hidden="true" />
      <div className="ly-hang-board">
        <LineTabs current={line} states={states} onPick={onPick} idPrefix="ly-hang" filter={filter} />
        <div id="ly-hang-panel" role="tabpanel" aria-labelledby={`ly-hang-tab-${line}`}>
          <button type="button" className="ly-hang-body" onClick={() => onOpen(line)} aria-label={LAYER.openListOf(LINE_NAME[line])} aria-describedby="ly-hang-rows">
            <span className="ly-hang-rows" id="ly-hang-rows">
              {hangBody(line, s, cur, rows, now, newSinceOf(line), emptyText)}
            </span>
            <span className="ly-hang-all" aria-hidden="true">
              {LAYER.openList}
              <span> ›</span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** ?an=3: 電車の隣に立つ電光掲示板。見出しに電車の名前・件数・印をまとめ（電車の上の名札は出さない）、その電車の新しい物を3行出す。
 *  押すと、その電車の一覧が景色の上に重なって開く。置き場所は立体（または平面の絵）が決める（plateLayout.ts の planBoards） */
export function TrainBoard({ line, s, cur, now, newSince, emptyText, filter, onOpen }: { line: Line4; s: LineState; cur: Items4; now: number; newSince: number; emptyText: string; filter: FilterMark | null; onOpen: () => void }) {
  const name = LINE_NAME[line];
  const lit = s.status === "ok" && (s.fresh > 0 || s.near > 0);
  return (
    <button
      type="button"
      className={`ly-board${lit ? " is-lit" : ""}`}
      data-board={line}
      data-visible="false"
      style={{ ["--line" as string]: LINE_DOT[line] }}
      onClick={onOpen}
      aria-label={`${stateLabel(name, s, filter)} ${LAYER.openList}`}
      aria-describedby={`ly-board-rows-${line}`}
    >
      <span className="ly-board-head" aria-hidden="true">
        <span className="ly-board-name">{name}</span>
        <Count s={s} filter={filter} />
        <Marks s={s} />
      </span>
      <span className="ly-board-rows" id={`ly-board-rows-${line}`}>
        {hangBody(line, s, cur, 3, now, newSince, emptyText)}
      </span>
    </button>
  );
}
