// 「縦に伸ばさない。1画面の中で重ねる」（軸5・Hop が固定 2026-12-20）の試作の部品。
// 電車4本の行き先表示（件数と印つき）・重ねて開く一覧の切り替え・メディアと SNS の行・景色の中に吊る発車案内（?an=2）
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { blogLabel } from "@/data/officialBlogs";
import { cleanFcTitle } from "@/lib/icsCore";
import { NEAR_MS, type MiniItem } from "./anPrototype";
import { feedIsSample, type Account, type Feed } from "./feed";
import { DISCLAIMER_SHORT, FC_KIND, LAYER, UI, officialGo } from "./copy";
import { GROUP_ORDER, type FcItem, type VideoItem } from "./data";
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
  /** 自分で表示を止めている（0件とは言わない） */
  off?: boolean;
  /** 出どころが3日止まっている（読み直しても直らない） */
  down?: boolean;
  /** メンバーのタブを見ている時、グループ全体には推しの分より多い新着か間近がある */
  more: boolean;
  /** メンバーのタブを見ている時の、グループ全体の件数・新着・間近（?an=3 の「全体」の印の直し案で使う） */
  all?: { count: number; fresh: number; near: number };
}

/** ?an=3 の「全体」の印の直し案（住所の &zentai=）。0 今の形「全体」 ／ 1 全体の新着か間近の数を添える ／ 2 件数を「推しの分／全体」の2つ並べる */
export type Zentai = 0 | 1 | 2;
/** ?an=3 の、電光掲示板が読めない時の逃げ道（住所の &nige=。数字を並べると重ねる）。
 *  0 なし ／ 1 2行に減らす ／ 2 1行ずつめくる（動きを減らす設定では止めた2行） ／ 3 字を11pxにする ／ 4 サイトの一言を隠す ／ 5 題名を横に流す（動きを減らす設定では止める） */
export type Nige = number[];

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
/** 見本の中身の電車。見本に「新着」を付けると偽の合図になるので付けない【仮】。本物の棚を読む時は、どの電車も見本ではない */
export const isSampleLine = (l: Line4) => (l === "media" || l === "sns") && feedIsSample();
export const freshOf = (it: Items4, l: Line4, since: number) => (isSampleLine(l) ? [] : listOf(it, l)).filter((x) => x.enteredAt > since).length;
export const nearOf = (it: Items4, l: Line4, now: number) => (l === "fc" ? it.fc.filter((f) => !f.official && f.deadlineAt - now < NEAR_MS).length : 0);

export function lineStates(
  cur: Items4,
  sinceOf: (l: Line4) => number,
  now: number,
  status: Record<Line4, LineState["status"]>,
  cappedOf: (l: Line4, count: number) => boolean,
  moreOf: (l: Line4, fresh: number, near: number) => boolean,
  allOf?: (l: Line4) => LineState["all"],
): Record<Line4, LineState> {
  const out = {} as Record<Line4, LineState>;
  for (const l of LINES4) {
    const count = listOf(cur, l).length;
    const fresh = freshOf(cur, l, sinceOf(l));
    const near = nearOf(cur, l, now);
    out[l] = { status: status[l], count, capped: cappedOf(l, count), fresh, near, more: status[l] === "ok" && moreOf(l, fresh, near), all: allOf?.(l) };
  }
  return out;
}

const countText = (s: LineState) => `${s.count}${s.capped ? "+" : ""}`;
/** 全体の印の直し案1: 見出しの印と同じ順（間近 → 新着）で、グループ全体に間近があれば間近を先に出す */
export const allNearFirst = (s: LineState) => !!s.all && s.all.near > s.near;

export function stateLabel(name: string, s: LineState, filter: FilterMark | null, zentai: Zentai = 0, an3 = false): string {
  if (s.status !== "ok") return name;
  if (s.off) return `${name}（${LAYER.boardStopped}）`;
  // ?an=3 の読み上げは「300+件」でなく「300件以上」
  const parts = [an3 && s.capped ? LAYER.countAtLeast(s.count) : `${countText(s)}${UI.countUnit}`];
  if (s.fresh) parts.push(`${UI.newMark}${s.fresh}${UI.countUnit}`);
  if (s.near) parts.push(`${LAYER.nearLong}${s.near}${UI.countUnit}`);
  if (zentai === 2 && filter && s.all) parts.push(LAYER.allCountLong(s.all.count));
  else if (zentai === 1 && s.more && s.all) parts.push(allNearFirst(s) ? LAYER.allNearLong(s.all.near) : LAYER.allFreshLong(s.all.fresh));
  else if (s.more) parts.push(LAYER.allMarkLong);
  return `${name}（${filter ? `${LAYER.filterOf(filter.label)} ` : ""}${parts.join("、")}）`;
}

/** 失敗と読込中の時に、名前の後ろに続けて読み上げる言葉 */
export const stateWord = (s: LineState) => (s.status === "error" ? ` ${s.down ? LAYER.sourceDown : UI.boardError}` : s.status === "loading" ? ` ${LAYER.sideLoading}` : "");

/** 件数（推しで絞っている時は、今見ているタブの色の丸を前に付ける）。zentai=2 の時は、メンバーのタブでグループ全体の件数を後ろに並べる */
export function Count({ s, filter, zentai = 0 }: { s: LineState; filter: FilterMark | null; zentai?: Zentai }) {
  if (s.status !== "ok" || s.off) return null;
  return (
    <>
      {filter && <span className="st-dot ly-filter-dot" style={{ background: filter.color }} />}
      <span className="ly-count">{countText(s)}</span>
      {zentai === 2 && filter && s.all && (
        <span className="ly-count is-all">
          {LAYER.allMark} {s.all.count}
        </span>
      )}
    </>
  );
}

/** 印: 新着と期限間近と、グループ全体の分。狭い所では数を省き、広い所では数を添える（件数は別に出る）。
 *  one: 電光掲示板の見出しでは、印は1つだけ（間近 → 新着 → 全体 の順。新着の行は3行の中にも印が付く） */
export function Marks({ s, one, zentai = 0 }: { s: LineState; one?: boolean; zentai?: Zentai }) {
  const allMark = s.more && zentai !== 2;
  if (s.status !== "ok" || (!s.fresh && !s.near && !allMark)) return null;
  const near = s.near > 0;
  const fresh = s.fresh > 0 && !(one && near);
  const all = allMark && !(one && (near || s.fresh > 0));
  const allText =
    zentai === 1 && s.all ? (
      <>
        {LAYER.allMark}
        <span className="ly-mark-w"> {allNearFirst(s) ? LAYER.near : UI.newMark}</span>
        <span className="ly-mark-n">{allNearFirst(s) ? s.all.near : s.all.fresh}</span>
      </>
    ) : (
      LAYER.allMark
    );
  return (
    <span className="ly-marks" aria-hidden="true">
      {near && (
        <span className="ly-mark is-near">
          {LAYER.near}
          <span className="ly-mark-n">{s.near}</span>
        </span>
      )}
      {fresh && (
        <span className="ly-mark is-new">
          {UI.newMark}
          <span className="ly-mark-n">{s.fresh}</span>
        </span>
      )}
      {all && <span className={`ly-mark is-all${zentai === 1 ? " is-num" : ""}`}>{allText}</span>}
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
export function LineTabs({ current, states, onPick, idPrefix, filter, autoFocus, zentai = 0, an3 = false, tellState = false }: { current: Line4; states: Record<Line4, LineState>; onPick: (l: Line4) => void; idPrefix: string; filter: FilterMark | null; autoFocus?: boolean; zentai?: Zentai; an3?: boolean; /** 失敗と読込中を、発車案内と同じ印と言葉でタブにも出す */ tellState?: boolean }) {
  const items: TabItem<Line4>[] = LINES4.map((l) => ({
    key: l,
    name: LINE_NAME[l],
    aria: `${stateLabel(LINE_NAME[l], states[l], filter, zentai, an3)}${tellState ? stateWord(states[l]) : ""}`,
    dot: LINE_DOT[l],
    sub: (
      <>
        <Count s={states[l]} filter={filter} zentai={zentai} />
        <Marks s={states[l]} zentai={zentai} />
        {tellState && states[l].status === "error" && <span className="ly-mark is-stat is-error">{LAYER.sideError}</span>}
        {states[l].status === "ok" && states[l].off && <span className="ly-mark is-stat">{LAYER.tabStopped}</span>}
        {tellState && states[l].status === "loading" && <span className="ly-mark is-stat">{LAYER.sideLoading}</span>}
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
/** グループの並び。空はハロプロ全体、3組より多い時は先頭と残りの数。見ているタブのグループを先頭にする */
const groupsText = (all: string[], mine?: string | null) => {
  const g = mine && all.includes(mine) ? [mine, ...all.filter((x) => x !== mine)] : all;
  return g.length === 0 ? LAYER.everyGroup : g.length > 3 ? LAYER.groupsMore(g[0], g.length - 1) : g.join("・");
};
/** 1行の行き先の言葉 */
const goText = (kind: string, url: string) => (kind === "ブログ" ? LAYER.goBlog : kind === "日記" ? LAYER.goDiary : officialGo(url));
export function MiniRowBody({ item, line, isNew, compact, now, group }: { /** 見ているタブのグループ */ group?: string | null; item: MiniItem; line: "media" | "sns"; isNew: boolean; compact?: boolean; /** 電光掲示板の短い日時の書き方にする時の今の時刻 */ now?: number }) {
  // 雑誌は発売日だけ、テレビ・ラジオは放送の日時
  // 発売日・日記のように時刻の無い物は、日付だけ
  const sale = item.kind === "雑誌" || item.kind === "発売";
  const md = (t: number) => `${new Date(t).getMonth() + 1}/${new Date(t).getDate()}`;
  const time =
    now !== undefined
      ? sale
        ? `${md(item.at)} ${LAYER.onSale}`
        : item.allDay
          ? md(item.at)
          : fmtBoardTime(item.at, now)
      : item.kind === "雑誌"
        ? `${fmtDay(item.at)} ${LAYER.onSale}`
        : item.allDay
          ? fmtDay(item.at)
          : fmtPublished(item.at);
  const groups = groupsText(item.groups, group);
  // 放送局の名前が分からない時は、札と同じ言葉をくり返さない。雑誌と発売は見出しが長いので、グループを先に書く（後ろだと「…」で消える）
  const sub = line === "media" ? (!compact && item.source === item.kind ? groups : sale ? `${groups}・${item.source}` : `${item.source}・${groups}`) : `${item.names.join("・") || groups}・${item.source}`;
  if (compact)
    return (
      <>
        <span className="ly-hang-time">{time}</span>
        <span className="ly-hang-text">
          <span className="ly-flow">{sub}</span>
        </span>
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

export function MiniList({ line, items, newSince, group }: { line: "media" | "sns"; items: MiniItem[]; newSince: number; group?: string | null }) {
  return (
    <>
      <ul className="st-full">
        {items.map((it) => (
          <li key={it.id}>
            {it.url ? (
              <a className="st-full-row" href={it.url} target="_blank" rel="noopener noreferrer">
                <MiniRowBody item={it} line={line} isNew={it.enteredAt > newSince} group={group} />
                <span className="st-full-go">{goText(it.kind, it.url)}</span>
              </a>
            ) : (
              <div className="st-full-row is-nolink">
                <MiniRowBody item={it} line={line} isNew={it.enteredAt > newSince} />
              </div>
            )}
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

/** 入口の名前。1つのグループにブログがいくつもあるので、期などの呼び名があれば添える */
const accountName = (a: Account) => {
  const blog = a.service === "blog" && !a.owner ? blogLabel(a.account) : a.account;
  return blog !== a.account ? `${LAYER.accountNames.blog} ${blog}` : LAYER.accountNames[a.service];
};
/** 締切を先に出した一覧の、後から届く分の札。待つ間も届いた後も同じ高さにして、下の行を動かさない */
export function LateTickets({ status, down, count, name, onShow }: { /** メンバーのタブなら、その子の名前 */ name: string | null; status: LineState["status"]; down: boolean; count: number; onShow: () => void }) {
  return (
    <div className="ly-late" role="status">
      {status === "loading" ? LAYER.lateLoading : down ? LAYER.downTicket.text : status === "error" ? LAYER.lostTicket.text : count ? <button type="button" onClick={onShow}>{LAYER.lateShow(count)}</button> : LAYER.lateNone(name)}
    </div>
  );
}

/** 開いた時に読込中だった一覧が、読み終わったか失敗したかを、読み上げにだけ1回知らせる */
export function LoadedNote({ name, s }: { name: string; s: LineState }) {
  const [waited] = useState(s.status === "loading");
  return (
    <p className="st-visually-hidden" role="status">
      {!waited || s.status === "loading" ? "" : s.status === "error" ? `${name} ${LAYER.boardError}` : s.off ? `${name} ${LAYER.boardStopped}` : LAYER.listLoaded(name, `${countText(s)}${UI.countUnit}`)}
    </p>
  );
}

/** 見ているタブに出す入口。グループごとに分ける */
export const accountBlocks = (accounts: Account[], group: string | null, name: string | null) =>
  GROUP_ORDER.filter((g) => !group || g === group)
    .map((g) => ({ g, list: accounts.filter((a) => a.group === g && (a.owner === null || (name ? a.owner === name : !!group))) }))
    .filter((b) => b.list.length > 0);

/** SNS の一覧の終わりの、公式アカウントの入口。グループごとに並べる（新着は出さない） */
export function AccountList({ accounts, group, name, disclaimer }: { /** 上に並ぶ物が無い時は、断りもここに出す（入口も機械で集めた物のため） */ disclaimer: boolean; accounts: Account[]; /** 見ているタブのグループ。null は全部 */ group: string | null; /** メンバーのタブなら、その子の名前 */ name: string | null }) {
  const blocks = accountBlocks(accounts, group, name);
  if (!blocks.length) return null;
  return (
    <section className="ly-accounts" aria-labelledby="ly-accounts-title">
      {disclaimer && (
        <p className="st-disclaimer">
          <CopyText c={DISCLAIMER_SHORT} />
        </p>
      )}
      <h3 id="ly-accounts-title" className="ly-accounts-title">{LAYER.accountsTitle}</h3>
      {blocks.map(({ g, list }) => (
        <div key={g} className="ly-accounts-group">
          <h4 className="ly-accounts-name">{g}</h4>
          <ul>
            {list.map((a) => {
              // 同じ名前の入口が2つ以上ある時だけ、アカウント名で見分ける
              const same = list.filter((b) => b.owner === a.owner && accountName(b) === accountName(a)).length > 1;
              const label = `${a.owner ? `${a.owner} ` : ""}${accountName(a)}${same ? ` @${a.account}` : ""}`;
              return (
                <li key={a.url}>
                  <a href={a.url} target="_blank" rel="noopener noreferrer" aria-label={a.owner ? label : `${g} ${label}`}>{label}</a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** 一覧の見出しの下に添える、その電車で何が取れるかの短い言葉（decisions.md 12-20。言葉は Hop が直すまで仮）。
 *  添える言葉の無い電車でも同じ高さを空けておく（電車を替えた時に1行目が上下しないように） */
export function LineHint({ line, feed, loading, fcLost }: { line: Line4; feed: Feed | null; loading: boolean; /** 締切だけ読めていない */ fcLost: boolean }) {
  const src = feedIsSample() ? null : feed?.source;
  if (feed?.stopped[line] && !(line === "fc" && feed.tickets.length)) return <span className="ly-hint" aria-hidden="true" />;
  // 説明の文は、いま実際に並ぶ物に合わせる。一部が止まっている時は、その事も書く
  const c = isSampleLine(line)
    ? LAYER.hintSample
    : line === "fc" && feed?.stopped.fc
      ? LAYER.hintOfficialOnly
      : line === "fc" && src?.hp === "stopped"
      ? LAYER.hintFcOnly
      : line === "sns" && src?.blog === "stopped"
        ? LAYER.hintDiaryOnly
        : line === "sns" && src?.diary === "stopped"
          ? LAYER.hintBlogOnly
          : LAYER.hints[line];
  const lost = line === "fc" && fcLost && feed?.tickets.length
    ? LAYER.lostFc
    : loading || feedIsSample()
    ? null
    : line === "fc" && (!src || src.hp === "stale")
      ? (src ? LAYER.downTicket : LAYER.lostTicket)
      : line === "sns" && src?.blog === "stale" && src.diary === "ok"
        ? LAYER.lostBlog
        : line === "sns" && src?.diary === "stale" && src.blog === "ok"
          ? LAYER.lostDiary
          : null;
  return (
    <>
      {c ? <CopyText c={c} className="ly-hint" /> : <span className="ly-hint" aria-hidden="true" />}
      {lost && <CopyText c={lost} className="ly-hint is-lost" />}
    </>
  );
}

/** 電光掲示板の短い日時（?an=3 だけ）: 今日は「14:00」、明日・昨日は「明日 7:00」、それより先と前は「12/22」 */
/** near: 締切が近い行。日付だけだと何時までか分からないので、時刻も出す */
export function fmtBoardTime(t: number, now: number, near = false): string {
  const d = new Date(t);
  const day = (x: number) => {
    const y = new Date(x);
    y.setHours(0, 0, 0, 0);
    return y.getTime();
  };
  const days = Math.round((day(t) - day(now)) / 86400000);
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  if (days === 0) return hm;
  if (days === 1) return `${LAYER.tomorrow} ${hm}`;
  // 昨日の分は時刻を省く（過ぎた物は日だけ分かればよく、題名の頭を残す）
  if (days === -1) return LAYER.yesterday;
  return `${d.getMonth() + 1}/${d.getDate()}${near ? ` ${hm}` : ""}`;
}

const officialTitle = (it: FcItem) => {
  const kind = FC_KIND[it.kind]?.label ?? "";
  return it.title.includes(kind) ? it.title : `${kind} ${it.title}`;
};
const fmtBoardDay = (t: number) => `${new Date(t).getMonth() + 1}/${new Date(t).getDate()}`;
/** 発車案内の行。short は電光掲示板（?an=3）の短い日時の書き方 */
export function hangRowList(line: Line4, cur: Items4, now: number, newSince: number, short = false): ReactNode[] {
  if (line === "fc")
    return cur.fc.map((it) => {
      const near = !it.official && it.deadlineAt - now < NEAR_MS;
      return (
        <span className="ly-hang-row" key={it.id}>
          <span className={`ly-hang-time${near ? " is-soon" : ""}`}>{short ? (it.official?.allDay ? fmtBoardDay(it.deadlineAt) : fmtBoardTime(it.deadlineAt, now, near)) : fmtDeadline(it.deadlineAt, now, it.official?.allDay)}</span>
          <span className="ly-hang-text">
            {/* 締切でない公式の物は、何の日かを題名の前に書く */}
            <span className="ly-flow">{it.official ? officialTitle(it) : cleanFcTitle(it.title)}</span>
          </span>
          {/* 電光掲示板の行: 間近は色だけでなく小さい印でも出す（新着と両方の時は、見出しの順に合わせて間近を出す） */}
          {short && near ? <span className="st-soon-mark">{UI.soonMark}</span> : it.enteredAt > newSince && <span className="st-new">{UI.newMark}</span>}
          {short && <span className="st-visually-hidden">。</span>}
        </span>
      );
    });
  if (line === "youtube")
    return cur.videos.map((it) => (
      <span className="ly-hang-row" key={it.id}>
        <span className="ly-hang-time">{short ? fmtBoardTime(it.publishedAt, now) : fmtPublished(it.publishedAt)}</span>
        <span className="ly-hang-text">
          <span className="ly-flow">{it.title}</span>
        </span>
        {it.enteredAt > newSince && <span className="st-new">{UI.newMark}</span>}
        {short && <span className="st-visually-hidden">。</span>}
      </span>
    ));
  return (line === "media" ? cur.media : cur.sns).map((it) => (
    <span className="ly-hang-row" key={it.id}>
      <MiniRowBody item={it} line={line} isNew={it.enteredAt > newSince} compact now={short ? now : undefined} />
      {/* 読み上げで行と行がくっつかないよう、見えない区切りを入れる */}
      {short && <span className="st-visually-hidden">。</span>}
    </span>
  ));
}
function hangRows(line: Line4, cur: Items4, rows: number, now: number, newSince: number): ReactNode {
  return hangRowList(line, cur, now, newSince).slice(0, rows);
}

export function hangBody(line: Line4, s: LineState, cur: Items4, rows: number, now: number, newSince: number, emptyText: string): ReactNode {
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
 *  押すと、その電車の一覧が景色の上に重なって開く。置き場所は立体（または平面の絵）が決める（plateLayout.ts の planBoards）。
 *  見本の電車（メディア・SNS）は、件数の代わりに「見本」の札を出す */
export function TrainBoard({
  line,
  s,
  cur,
  now,
  newSince,
  emptyText,
  filter,
  onOpen,
  zentai = 0,
  nige = [],
  reduced,
  rows,
  track,
  extraClass = "",
}: {
  line: Line4;
  s: LineState;
  cur: Items4;
  now: number;
  newSince: number;
  emptyText: string;
  filter: FilterMark | null;
  onOpen: () => void;
  zentai?: Zentai;
  nige?: Nige;
  reduced: boolean;
  /** 印なしの既定で決めた行の数（3・1・0。0 は見出しだけ）。決めていない時は逃げ道の印に従う */
  rows?: number;
  /** ?an=4 &tsuri=2: 見出しの前の番線の札 */
  track?: string;
  extraClass?: string;
}) {
  const name = LINE_NAME[line];
  const lit = s.status === "ok" && (s.fresh > 0 || s.near > 0);
  const sample = isSampleLine(line);
  const has = (n: number) => nige.includes(n);
  const flip = rows === undefined && has(2) && !reduced;
  const rowsN = rows ?? (has(1) || (has(2) && reduced) ? 2 : 3);
  const ready = s.status === "ok" && s.count > 0;
  const all = ready ? hangRowList(line, cur, now, newSince, true).slice(0, 3) : [];
  // めくる・流すは、指やマウスが乗っている間とキーボードで選んでいる間は止める（吹き出しと同じ）
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const hold = hover || focus;
  // 1行ずつめくる: 3件を3秒ごとに替える（動きを減らす設定では止めた2行）
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (!flip || hold || all.length < 2) return;
    const t = window.setInterval(() => setPage((p) => (p + 1) % all.length), 3000);
    return () => window.clearInterval(t);
  }, [flip, hold, all.length]);
  // 題名を横に流す: 枠からはみ出す題名だけ、はみ出した分を往復で流す（動きを減らす設定では流さない）
  const rowsRef = useRef<HTMLSpanElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const flow = has(5) && !reduced;
  useLayoutEffect(() => {
    // 見出しが箱に入らない時は、印の数を外し、それでも入らない時は「全体」の後ろの言葉も外す（どちらも読み上げの名前と一覧で分かる）
    const head = btnRef.current?.querySelector<HTMLElement>(".ly-board-head");
    if (head) {
      const over = () => head.scrollWidth > head.clientWidth + 1;
      head.classList.remove("is-tight", "is-tight2");
      if (over()) head.classList.add("is-tight");
      if (over()) head.classList.add("is-tight2");
    }
    const box = rowsRef.current;
    if (!box) return;
    // 時刻の列の幅を、その台のいちばん長い時刻にそろえる（題名の書き出しが行ごとにずれないように）。
    // そろえると題名の頭4文字が見えない行が増える狭い箱では、そろえない
    const times = [...box.querySelectorAll<HTMLElement>(".ly-hang-time")];
    for (const t of times) t.style.minWidth = "";
    const tw = Math.max(0, ...times.map((t) => Math.ceil(t.getBoundingClientRect().width)));
    const head4 = () =>
      [...box.querySelectorAll<HTMLElement>(".ly-hang-text")].filter((x) => {
        const tn = x.querySelector(".ly-flow")?.firstChild;
        if (!tn || tn.nodeType !== 3) return false;
        const rg = document.createRange();
        rg.setStart(tn, 0);
        rg.setEnd(tn, Math.min(4, (tn as Text).length));
        // はみ出す時は末尾の「…」（字の幅の約1文字分）が4文字目の後ろに要る
        const need = rg.getBoundingClientRect().width + (x.scrollWidth > x.clientWidth + 1 ? parseFloat(getComputedStyle(x).fontSize) : 0);
        return need > x.clientWidth + 0.5;
      }).length;
    const before = head4();
    for (const t of times) t.style.minWidth = `${tw}px`;
    if (head4() > before) for (const t of times) t.style.minWidth = "";
    for (const f of box.querySelectorAll<HTMLElement>(".ly-flow")) {
      // 字の span は行の中の要素なので、はみ出した分も含めた幅を箱の大きさで測る
      const over = flow ? Math.ceil(f.getBoundingClientRect().width) - (f.parentElement?.clientWidth ?? 0) : 0;
      if (over > 2) {
        f.style.setProperty("--flow", `${-over}px`);
        f.style.setProperty("--flow-dur", `${Math.max(4, over / 18 + 3)}s`);
        f.classList.add("is-on");
      } else f.classList.remove("is-on");
    }
  });
  return (
    <button
      ref={btnRef}
      type="button"
      className={`ly-board${lit ? " is-lit" : ""}${nige.map((n) => ` is-nige${n}`).join("")}${flip ? " is-flip" : ""}${hold ? " is-hold" : ""}${extraClass}`}
      data-board={line}
      data-visible="false"
      data-rows={flip ? 1 : rowsN}
      style={{ ["--line" as string]: LINE_DOT[line] }}
      onClick={onOpen}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      // 見本の電車は「メディア 見本（9件、…）」と、名前のすぐ後に見本と読む（括弧を2つ続けない）
      aria-label={`${track ? `${track} ` : ""}${stateLabel(sample ? `${name} ${LAYER.sampleTag}` : name, s, filter, zentai, true)} ${LAYER.openList}`}
      aria-describedby={rowsN > 0 ? `ly-board-rows-${line}` : undefined}
    >
      <span className="ly-board-head" aria-hidden="true">
        {track && <span className="ly-track">{track}</span>}
        <span className="ly-board-name">{name}</span>
        {sample ? <span className="ly-sample">{LAYER.sampleTag}</span> : <Count s={s} filter={filter} zentai={zentai} />}
        <Marks s={s} one zentai={zentai} />
      </span>
      {rowsN > 0 && (
      <span className="ly-board-rows" id={`ly-board-rows-${line}`} ref={rowsRef}>
        {!ready ? (
          s.status === "ok" && s.count === 0 ? (
            // 0件の時は、電光掲示板の中だけ短い文にする（長い文だと「…い」で切れて結論が見えない）
            <span className="ly-hang-msg">
              <CopyText c={LAYER.boardEmptyShort} />
            </span>
          ) : (
            hangBody(line, s, cur, rowsN, now, newSince, emptyText)
          )
        ) : flip ? (
          <>
            {/* 読み上げには3件とも渡し、見た目は1件ずつ */}
            <span className="st-visually-hidden">{all}</span>
            <span className="ly-flip" key={page} aria-hidden="true">
              {all[page % all.length]}
            </span>
          </>
        ) : (
          all.slice(0, rowsN)
        )}
      </span>
      )}
    </button>
  );
}
