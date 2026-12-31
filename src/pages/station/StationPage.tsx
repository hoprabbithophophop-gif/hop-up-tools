// トップページ「架空の駅」。
// 前側（改札の中）: 路線と電車・吊り下げた発車案内・改札の中の壁際の案内端末・駅員うさぎ
// 後ろ側（振り向いた先）: 手前に改札、その向こうに店6軒と掲示板・駅員うさぎ
// 軸と決まりは docs/station-top/concept.md、完成の判定は docs/station-top/definition-of-done.md、決めたことは docs/station-top/decisions.md
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, Fragment, type MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import ContactModal from "@/components/ContactModal";
import IconCredit from "@/components/IconCredit";
import { SHOP_SHOTS } from "./shopShots";
import { HeroBackArt, HeroFrontArt, Kiosk, Rabbit } from "./art";
import { DISCLAIMER_LONG, GUIDE_BACK, GUIDE_BREAKS, GUIDE_FRONT, GUIDE_GO, GUIDE_LAYER, GUIDE_NARA, GUIDE_OMISE, LAYER, OMISE, SHOPS, SITE, UI, type GuideLine } from "./copy";
import { anMode, autoBoards, isPreview, wakiMode, ikiMode, mejirushiMode, miseGiven, miseMode, narabeMode, omiseGiven, omiseMode, mihonNewsAt, nigeMode, tonariMode, tsuriMode, zentaiMode, type MiniItem } from "./anPrototype";
import { MiageLayer } from "./miageLayer";
import { NarabeLayer, type NaraHandle } from "./narabeLayer";
import { NarabeArt } from "./art/NarabeArt";
import { MiseLayer } from "./miseLayer";
import { boardReturn, clearBoardReturn, leaveBoard, shopReturnAt } from "./shopReturnAt";
import { GO_WAIT_MS, tryPage } from "./goPage";
import { MiseArt } from "./art/MiseArt";
import { WaterArt } from "./art/WaterArt";
import { AccountList, accountBlocks, KeyTabs, LINE_NAME, LateTickets, LoadedNote, LINES4, LineHint, LineTabs, MiniList, TrainBoard, TrainPlate4, freshOf, lineStates, nearOf, isSampleLine, type FilterMark, type Line4, type LineState } from "./layers";
import "./layers.css";
import {
  GROUP_ORDER,
  VIDEO_LIMIT,
  activeMembersOf,
  fcHasName,
  fcInGroup,
  fcUnclaimed,
  startStation,
  videoHasName,
  videoInGroup,
  videoUnclaimed,
  type FcItem,
  type Member,
  type StationData,
  type VideoItem,
} from "./data";
import { Board, CopyText, FullList, KioskPicker, No3dContext, RabbitLane, Sheet, guardAfterTurn, overlayClosing, overlayHandoff, useStationBackClose, type LineKey } from "./parts";
import Stage3D from "./three/Stage3D";
import {
  FIRST_LOOKBACK_MS,
  readOshi,
  readSeen,
  tabKeyAll,
  tabKeyGroup,
  tabKeyMember,
  markSeen,
  writeOshi,
  type Oshi,
} from "./storage";
import { backFits, foldKey, isAutoPick, type AutoPick } from "./plateLayout";
import "./station.css";
import "./three-slots.css";

const CONTACT_HASH = "#contact";
// 掲示板の貼り紙の数（押せない「準備中」は数えない）
const PAPERS = 7;
const TURN_MS = 640;
// 印なしの既定では逃げ道を使わない（めくる・流すは印で選んだ時だけ）
const NIGE_NONE: number[] = [];
/** ?an=3 の印なしのお店側の掲示板の置き方を試す順: 1 店の上の壁 → 4 店の横 → 2 店の並びの端（anPrototype.ts の Mise） */
const MISE_ORDER = [1, 4, 2] as const;

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

interface Tab {
  key: string;
  label: string;
  kind: "all" | "group" | "member";
  group?: string;
  name?: string;
  color?: string | null;
}

type SheetState = { type: "list"; line: Line4 } | { type: "back"; tab: "shops" | "bulletin" } | { type: "kiosk" } | { type: "about-data" } | null;

/** 後で出る事がある台詞（ページを開けている間の知らせと、名簿が届いてから言う案内端末の台詞） */
const KEEP_BACK = [GUIDE_GO.wait, GUIDE_GO.fail];
const KEEP_FRONT = [{ ...GUIDE_FRONT, ...GUIDE_LAYER, ...GUIDE_NARA }.kiosk, ...KEEP_BACK];

/** 「|」の所でだけ折れる文にする */
const cutAt = (text: string) =>
  text.split("|").map((w, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {w}
    </Fragment>
  ));

/** お問い合わせの小窓も、戻るボタンで閉じられるようにする（ほかの窓と同じ。試作では窓から移る時に履歴の1段を引き継ぐ） */
function ContactWithBack({ onClose, layered }: { onClose: () => void; layered: boolean }) {
  const close = useStationBackClose(onClose, layered);
  return <ContactModal onClose={close} />;
}

function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const f = () => setOn(mq.matches);
    f();
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, [query]);
  return on;
}

// グループの色は名簿に無いので、ほかの画面と同じ色を使う（src/data/groups.ts と同じ値）
const GROUP_COLOR: Record<string, string> = {
  "モーニング娘。": "#E5457D",
  アンジュルム: "#FF85AD",
  "Juice=Juice": "#FF9900",
  つばきファクトリー: "#787FDC",
  BEYOOOOONDS: "#ba3cb8",
  "OCHA NORMA": "#41b06c",
  ロージークロニクル: "#bf3b3b",
  ハロプロ研修生: "#33D6AD",
};

const FC_PAINT = "#1f4d3a";
const YT_PAINT = "#6b1f2a";
// 試作（電車4本）の外側の2本の色（店の色の並びから、ほかの電車と重ならない色）
const MEDIA_PAINT = "#3d2a5c";
const SNS_PAINT = "#2a3566";
// ?an=5: 黄色い灯の下で、正面の帯が案内の線と同じ紫・青に見える塗り
const NARA_MEDIA_PAINT = "#3a36c8";
const NARA_SNS_PAINT = "#1b4fc4";

/** 停まっている電車の上に出る行き先表示。新しい情報がある電車には「新着」の印が付く。押すと、その電車の一覧が出る */
function TrainPlate({ anchor, name, isNew, color, onOpen }: { anchor: string; name: string; isNew: boolean; color: string; onOpen: () => void }) {
  return (
    <button
      type="button"
      className={`st-plate is-train${isNew ? " is-new" : ""}`}
      data-3d-anchor={anchor}
      style={{ ["--line" as string]: color }}
      onClick={onOpen}
      aria-label={`${name}の電車 ${UI.boardOpenAll}${isNew ? `（${UI.badgeLabel}）` : ""}`}
    >
      <span className="st-plate-name" aria-hidden="true">{name}</span>
      {isNew && (
        <span className="st-plate-new" aria-hidden="true">
          {UI.newMark}
        </span>
      )}
    </button>
  );
}

/** 払いを教える動きの終わりを待つ、いちばん長い時間（立体が出ない時は、開いて約17秒後に動く） */
const HINT_CAP_MS = 40000;
const NEWS_KEY = "~news";

/** 窓を開いたまま読み直した時の後始末。窓は消えるのに「窓がある」の印だけが履歴に残り、その後どちら側・どの店かを書けなくなるので、印を外す */
function dropStaleOverlay() {
  const st = window.history.state;
  if (!st || typeof st !== "object" || !st.overlay) return;
  const { overlay: _overlay, ...rest } = st;
  window.history.replaceState(rest, "");
}

export default function StationPage() {
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  // 試作の切り替え（確認用の住所と手元だけ。ほかの住所ではいつも今の形）。?an=0 今の形 ／ 1 電車を押すと一覧が重なる ／ 3 電車ごとの隣に電光掲示板・お店側の景色に掲示板
  const [an] = useState(anMode);
  const layered = an !== 0;
  // ?an=4・5（1階から見上げる形）は、視点に関係しない物を ?an=3 から引き継ぐ。an34 は引き継ぐ物、miage は ?an=4 の見上げる形だけの物、nara は ?an=5 だけの物
  const an34 = an === 3 || an === 4 || an === 5;
  const nara = an === 5;
  const [narabe] = useState(narabeMode);
  // ?an=5&omise=1〜3: お店側も払うと店が替わる（試作）。払い・矢印キー・トラックパッドは、見えている側の層へ渡す
  const [omise] = useState(() => (an === 5 ? omiseMode() : 0));
  const naraFrontLayer = useRef<NaraHandle>(null);
  const omiseLayer = useRef<NaraHandle>(null);
  const omiseNow = useRef(false);
  const naraRef = useMemo(() => ({ get current() { return (omiseNow.current ? omiseLayer : naraFrontLayer).current; } }), []);
  // 立体が使えない端末（WebGL が無い等）の時は、平面の絵を代わりに出す
  const [no3d, setNo3d] = useState(false);
  // 立体を描ける端末でも、最初は平面の絵（立体と同じ構図）を出して押せるようにしておき、立体は裏で準備する。
  // 準備が済んで平面の絵の下に立体を描けたら、平面の絵を外す（暗くならない・明滅しない）。振り向きの途中は入れ替えない
  const [stageReady, setStageReady] = useState(false);
  const [shown3d, setShown3d] = useState(false);
  // ?an=4 で立体が出ていない間（準備中と、立体が使えない端末）は、?an=3 の形をそのまま出す【仮】（見上げる構図の平面の絵はまだ無い）
  const miage = an === 4 && shown3d && !no3d;
  const an3Look = an === 3 || (an === 4 && !miage);
  // ?an=4 の見比べ（&tsuri= 吊った発車案内の見せ方、&mejirushi= 確かめ用の目印の点）と、中央の電車（並びの何本目。最初は【仮】チケット）
  const [tsuri] = useState(tsuriMode);
  const [mejirushi] = useState(mejirushiMode);
  const [waki] = useState(wakiMode);
  const [iki] = useState(ikiMode);
  const [center, setCenter] = useState(1);
  const moveCenter = useCallback((d: 1 | -1) => setCenter((c) => Math.max(0, Math.min(LINES4.length - 1, c + d))), []);
  // ?an=3 の見比べ（&tonari= 電光掲示板の置き方、&mise= お店側の掲示板の置き方）
  const [tonariSet] = useState(tonariMode);
  const [miseSet] = useState(miseMode);
  const [miseFixed] = useState(miseGiven);
  // 印なしのお店側は、店の上の壁 → 店の横 → 店の並びの端 の順に、店6軒と掲示板と名札を互いに隠さずに置ける物を選ぶ（下の useLayoutEffect）
  const [miseStep, setMiseStep] = useState(0);
  const mise = miseFixed ? miseSet : MISE_ORDER[miseStep];
  // ?an=3 の「全体」の印の直し案（&zentai=）と、電光掲示板が読めない時の逃げ道（&nige=）
  const [zentai] = useState(zentaiMode);
  const [nigeSet] = useState(nigeMode);
  // 印なしの時は、成り立つ置き方を 脇で3行 → 脇で本物3行・見本1行 → 足元で3行 → 見出しだけ の順に選ぶ（絵の側が測って知らせる。plateLayout.ts の pickAuto）
  const [auto] = useState(autoBoards);
  const [autoPick, setAutoPick] = useState<AutoPick>("2");
  const tonari = auto ? (autoPick === "3" || autoPick === "h3" ? 3 : 2) : tonariSet;
  const nige = auto ? NIGE_NONE : nigeSet;
  // 印なしの既定の行の数: 脇で本物3行・見本1行（2s）、見出しだけ（h2・h3）。決めていない時（印で選んだ時）は undefined
  const rowsOf = (l: Line4): number | undefined => (!auto ? undefined : autoPick === "h2" || autoPick === "h3" ? 0 : autoPick === "2s" && (l === "media" || l === "sns") ? 1 : 3);
  const frontHeroRef = useRef<HTMLDivElement>(null);
  // 絵の側が測って知らせる既定を、描く前の段で受ける（最初の1コマから選んだ形で出す）
  useLayoutEffect(() => {
    const el = frontHeroRef.current;
    if (!el || !an3Look || !auto) return;
    const on = (e: Event) => {
      const p = (e as CustomEvent<AutoPick>).detail;
      if (isAutoPick(p)) setAutoPick(p);
    };
    el.addEventListener("st-autopick", on);
    // 絵の側が先に測って書いていた時（知らせが聞く前に出た時）の分も読む
    const p0 = el.dataset.autoPick;
    if (isAutoPick(p0)) setAutoPick(p0);
    return () => el.removeEventListener("st-autopick", on);
  }, [an3Look, auto]);
  const wide = useMedia("(min-width: 900px)");
  const rows = wide ? 6 : 3;

  // ─── 情報 ───
  // 取り寄せは最初の描画の時に出す（立体の読み込みや準備より先に出ていくように）。
  // ページ移動の波は情報を待たずに引かせ、届くまでは発車案内に読み込み中の文を出す
  const loading = useRef<ReturnType<typeof startStation> | null>(null);
  if (!loading.current) loading.current = startStation();
  const [data, setData] = useState<StationData>({});
  useEffect(() => loading.current?.listen(setData), []);
  const allIn = !!(data.members && data.fc && data.videos);

  // 開いている間に締切を過ぎた物は、その場で消す（1分ごとに見直す）
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);

  const members = useMemo(() => (data.members?.ok ? data.members.value : []), [data]);
  const feed = data.feed?.ok ? data.feed.value : null;
  // 過ぎた物は、その場で消す。時刻の無い物は、その日が終わるまで出す
  const ahead = useCallback((at: number, allDay?: boolean) => at + (allDay ? 86400000 : 0) > now, [now]);
  const fcAll = useMemo(
    () =>
      [...(data.fc?.ok ? data.fc.value : []), ...(layered && feed ? feed.tickets : [])]
        .filter((f) => ahead(f.deadlineAt, f.official?.allDay))
        .sort((a, b) => a.deadlineAt - b.deadlineAt),
    [data, feed, ahead, layered],
  );
  const videosAll = useMemo(() => (data.videos?.ok ? data.videos.value : []), [data]);
  const mediaAll = useMemo<MiniItem[]>(() => (layered && feed ? feed.media.filter((m) => ahead(m.at, m.allDay)) : []), [layered, feed, ahead]);

  // ─── 推しメン（端末の中だけに覚える） ───
  const [oshiRaw, setOshiRaw] = useState<Oshi | null>(() => readOshi());
  // 名簿の届き方。推しメンを選んである人には、名簿が届くまで締切と動画も読み込み中にする（全部の情報が一度出てから、絞られて変わるのを見せない）
  const partStatus = (p: { ok: boolean } | undefined): "loading" | "ok" | "error" => (!p ? "loading" : p.ok ? "ok" : "error");
  const memberStatus = partStatus(data.members);
  const waitOshi = !!oshiRaw && memberStatus === "loading";
  // 締切だけ読めない時も、公式の一般発売などが届いていれば出す（足りない事は一覧に1行書く）
  const fcLost = layered && data.fc?.ok === false;
  const fcStatus = waitOshi ? "loading" : fcLost && !data.feed ? "loading" : fcLost && feed?.tickets.length ? "ok" : partStatus(data.fc);
  const ytStatus = waitOshi ? "loading" : partStatus(data.videos);
  // 在籍中の名簿にいない子（卒業した・名前が変わった）は、選んでいない人と同じ見え方にする（覚えた中身は消さない）
  const oshi = useMemo(() => {
    if (!oshiRaw || !data.members) return null;
    return members.some((m) => m.active && m.group === oshiRaw.group && m.name === oshiRaw.name) ? oshiRaw : null;
  }, [oshiRaw, data, members]);

  const groups = useMemo(
    () =>
      GROUP_ORDER.filter((g) => members.some((m) => m.group === g && m.active)).map((g) => ({ name: g, color: GROUP_COLOR[g] ?? "var(--st-lav-d)" })),
    [members],
  );

  // ─── タブ ───
  const tabs: Tab[] = useMemo(() => {
    if (!oshi) return [{ key: tabKeyAll, label: UI.groupAll, kind: "all" }];
    const act = activeMembersOf(members, oshi.group);
    const me = act.find((m) => m.name === oshi.name);
    const others = act.filter((m) => m.name !== oshi.name);
    return [
      { key: tabKeyGroup(oshi.group), label: UI.groupAll, kind: "group", group: oshi.group, color: GROUP_COLOR[oshi.group] },
      ...(me ? [{ key: tabKeyMember(me.group, me.name), label: me.name, kind: "member" as const, group: me.group, name: me.name, color: me.color }] : []),
      ...others.map((m) => ({ key: tabKeyMember(m.group, m.name), label: m.name, kind: "member" as const, group: m.group, name: m.name, color: m.color })),
    ];
  }, [oshi, members]);

  const defaultTab = oshi ? tabKeyMember(oshi.group, oshi.name) : tabKeyAll;
  const [tabKey, setTabKey] = useState<string>(defaultTab);
  useEffect(() => setTabKey(defaultTab), [defaultTab]);
  // 選んだ直後・情報が届いた直後は tabKey がまだ前の値のことがある。その時は推しメンのタブ（無ければ1枚目）に倒す。
  // グループ全体に倒すと、開いていないのにグループ全体の「見た時刻」が書き換わり、バッジが付かなくなる
  const tab = tabs.find((t) => t.key === tabKey) ?? tabs.find((t) => t.key === defaultTab) ?? tabs[0];

  const snsAll = useMemo<MiniItem[]>(() => (layered && feed ? feed.sns : []), [layered, feed]);
  const groupAllMembers = useCallback((g: string) => members.filter((m) => m.group === g), [members]);
  const itemsFor = useCallback(
    (t: Tab): { fc: FcItem[]; videos: VideoItem[]; media: MiniItem[]; sns: MiniItem[] } => {
      if (t.kind === "all") return { fc: fcAll, videos: videosAll, media: mediaAll, sns: snsAll };
      if (t.kind === "group" && t.group) {
        const gm = groupAllMembers(t.group);
        return {
          fc: fcAll.filter((f) => fcInGroup(f, t.group!, gm) || fcUnclaimed(f, members)),
          videos: videosAll.filter((v) => videoInGroup(v, t.group!, gm) || videoUnclaimed(v, members)),
          media: mediaAll.filter((m) => m.groups.length === 0 || m.groups.includes(t.group!)),
          sns: snsAll.filter((m) => m.groups.includes(t.group!)),
        };
      }
      const name = t.name ?? "";
      return {
        fc: fcAll.filter((f) => fcHasName(f, name)),
        videos: videosAll.filter((v) => videoHasName(v, name)),
        // 【仮】メディアは、その子の名前が付いた物と、誰の名前も付いていないグループの物
        media: mediaAll.filter((m) => m.names.includes(name) || (m.names.length === 0 && m.groups.includes(t.group!))),
        sns: snsAll.filter((m) => m.names.includes(name)),
      };
    },
    [fcAll, videosAll, mediaAll, snsAll, groupAllMembers, members],
  );
  const perTab = useMemo(() => new Map(tabs.map((t) => [t.key, itemsFor(t)])), [tabs, itemsFor]);
  const cur = perTab.get(tab.key) ?? { fc: [], videos: [], media: [], sns: [] };

  // ─── 前と後ろ ───
  // 開いた時は改札の真ん前（前側）。ブラウザの戻るで店から帰ってきた時だけ、出かけた時の側で開く。
  // そのため、どちら側にいたかは今の履歴の1件にだけ書いておく（新しく開いた時や、店の「←」で来た時は前側）。
  // お店側の形3だけは、店の中のトップへ戻る口で帰ってきた時も、お店側のその店で開く（Hop 2026-12-24。shopReturnAt.ts）
  useState(() => an === 5 && dropStaleOverlay());
  const [side, setSide] = useState<"front" | "back">(() => (window.history.state?.stationSide === "back" || (!window.history.state?.stationSide && omise && (omiseGiven() || shopReturnAt(omise) >= 0 || (omise === 3 && boardReturn()))) ? "back" : "front"));
  const [turning, setTurning] = useState<null | { to: "front" | "back"; dir: "left" | "right" }>(null);
  const turningNow = useRef(false);
  // 平面の絵の店の写真は、初めて振り向き始めた時から読む（最初の1画面の読み込みに載せない）
  const [backSeen, setBackSeen] = useState(side === "back");
  if (!backSeen && (side === "back" || turning)) setBackSeen(true);
  const afterTurn = useRef<(() => void) | null>(null);
  turningNow.current = !!turning;
  // ?an=5（お店側の形1・2の見比べは除く）は、振り向き始めた時に、着く側を先に書く。
  // 振り向き終わる前に店や掲示板を押しても、戻った時に押した側で開く
  const turnFix = an === 5 && omise !== 1 && omise !== 2;
  const sideKept = turnFix && turning ? turning.to : side;
  useEffect(() => {
    const st = window.history.state;
    if (st && typeof st === "object" && st.overlay) return; // 窓が開いている間の履歴には書かない
    window.history.replaceState({ ...(st ?? {}), stationSide: sideKept }, "");
    // 窓が閉じる途中で振り向き始めた時のために、着いた時にも書く
  }, [sideKept, turnFix && turning]);

  // ─── 窓 ───
  const [sheet, setSheet] = useState<SheetState>(null);

  // ─── 見たかどうか（端末の中だけ） ───
  const [seen, setSeen] = useState<Record<string, number>>(() => readSeen());
  // この画面を開いている間の「前に見た時刻」。開いたタブのバッジは消えるが、電車と新着の印はこの時刻で決める
  const prevSeen = useRef<Record<string, number>>({});
  const lastView = useRef<string | null>(null);
  const [, force] = useState(0);
  // 試作（電車4本）は、見た記録を「タブ＋電車」の鍵で覚える。書くのは、一覧で開いている電車だけ
  const lineKey = (t: string, l: Line4) => `${t}~${l}`;
  const openedKey = (t: string) => `${t}~tab`;
  // 見た時刻を書くのは、前側が見えていて振り向きの途中でない時だけ（見えていない発車案内を「見た」にしない）
  const frontOpen = side === "front" && !turning;
  const viewKey: string | null = !layered
    ? frontOpen
      ? tab.key
      : null
    : !frontOpen
      ? null
      : sheet?.type === "list"
        ? lineKey(tab.key, sheet.line)
        : null;
  // 一覧を読んでいる途中に公式の分が届いても、行を動かさない（押そうとした行がずれるため）。ボタンで足す
  const onFcList = layered && sheet?.type === "list" && sheet.line === "fc";
  const [held, setHeld] = useState(false);
  // 閉じた時と、届いても足す物も締切も無い時は、ふだんの出し方に戻す
  if (held && (!onFcList || (data.feed && !cur.fc.length))) setHeld(false);
  else if (!held && onFcList && fcStatus === "ok" && !data.feed) setHeld(true);
  // 中身が届いてから「見た」にする（読み込み中の一覧を開いて閉じただけでは、見た事にしない）
  const viewLine = sheet?.type === "list" ? sheet.line : null;
  const viewOk = !layered ? allIn : viewLine === "fc" ? fcStatus === "ok" && !!data.feed && !held : viewLine === "youtube" ? ytStatus === "ok" : memberStatus !== "loading" && !!data.feed;
  useEffect(() => {
    if (!viewOk || !viewKey) return;
    const left = lastView.current;
    // 離れた所は「前に見た時刻」を今にそろえる。戻った時に、もう見た新着で電車がまた入らないように（バッジと同じ見え方）
    if (left && left !== viewKey) prevSeen.current[left] = Date.now();
    lastView.current = viewKey;
    if (prevSeen.current[viewKey] === undefined) {
      prevSeen.current[viewKey] = seen[viewKey] ?? (layered ? seen[tab.key] : undefined) ?? Date.now() - FIRST_LOOKBACK_MS;
      force((n) => n + 1);
    }
    setSeen(markSeen(seen, viewKey, Date.now()));
    // seen は書き込むたびに変わるので、見ている所が変わった時だけ動かす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey, viewOk]);
  // タブそのものを開いた時刻。締切と動画がそろってから書く（まだ届いていない分のバッジまで消さない）
  const tabOk = layered && !!viewKey && fcStatus !== "loading" && ytStatus !== "loading" && !!data.feed && !held;
  useEffect(() => {
    if (tabOk) setSeen((s) => markSeen(s, openedKey(tab.key), Date.now()));
  }, [tabOk, tab.key]);
  const newSince = prevSeen.current[tab.key] ?? Date.now() - FIRST_LOOKBACK_MS;
  // 試作: タブ＋電車ごとの「前に見た時刻」。開くまでは端末に覚えた時刻（無ければ今の形で覚えたタブの時刻、それも無ければ24時間前）
  const sinceFor = (t: string, l: Line4) => isSampleLine(l) ? Infinity : prevSeen.current[lineKey(t, l)] ?? seen[lineKey(t, l)] ?? seen[t] ?? Date.now() - FIRST_LOOKBACK_MS;
  const newSinceOf = (l: Line4) => (layered ? sinceFor(tab.key, l) : newSince);

  const badgeOf = (t: Tab): boolean => {
    if (t.key === tab.key) return false;
    const it = perTab.get(t.key);
    if (!it) return false;
    // タブのバッジは、どの電車の一覧からでもそのタブを開けば消える（完成の線 場面3-2）。電車の「新着」は、その電車の一覧を見るまで残る
    if (layered) return LINES4.some((l) => freshOf(it, l, Math.max(seen[lineKey(t.key, l)] ?? seen[t.key] ?? now - FIRST_LOOKBACK_MS, seen[openedKey(t.key)] ?? 0)) > 0);
    const since = seen[t.key] ?? now - FIRST_LOOKBACK_MS;
    return it.fc.some((f) => f.enteredAt > since) || it.videos.some((v) => v.enteredAt > since);
  };
  const fcArrived = fcStatus === "ok" && cur.fc.some((f) => f.enteredAt > newSinceOf("fc"));
  const ytArrived = ytStatus === "ok" && cur.videos.some((v) => v.enteredAt > newSinceOf("youtube"));
  // メディアと SNS は、返事が読めない時と、出どころが止まっている時に「読み込めません」にする（古い情報を新しい物のように見せない）
  const feedStatus = partStatus(data.feed);
  const miniStatus = (l: "media" | "sns"): LineState["status"] => (memberStatus === "loading" || feedStatus === "loading" ? "loading" : !feed || feed.down[l] ? "error" : "ok");
  const groupTab = tabs.find((t) => t.kind === "group");
  const groupItems = groupTab ? perTab.get(groupTab.key) : undefined;
  const states4 = lineStates(
    cur,
    newSinceOf,
    now,
    { fc: fcStatus, youtube: ytStatus, media: miniStatus("media"), sns: miniStatus("sns") },
    // YouTube は読む上限に当たった時だけ「300+」
    (l, count) => l === "youtube" && videosAll.length >= VIDEO_LIMIT && count >= VIDEO_LIMIT,
    // メンバーのタブを見ている時、グループ全体に推しの分より多い新着か間近があれば「全体」の印
    (l, fresh, near) => tab.kind === "member" && !!groupTab && !!groupItems && (freshOf(groupItems, l, sinceFor(groupTab.key, l)) > fresh || nearOf(groupItems, l, now) > near),
    // ?an=3 の「全体」の印の直し案で、グループ全体の数を添える
    (l) =>
      an34 && tab.kind === "member" && groupTab && groupItems
        ? { count: (l === "fc" ? groupItems.fc : l === "youtube" ? groupItems.videos : l === "media" ? groupItems.media : groupItems.sns).length, fresh: freshOf(groupItems, l, sinceFor(groupTab.key, l)), near: nearOf(groupItems, l, now) }
        : undefined,
  );
  for (const l of LINES4) if (feed?.stopped[l] && states4[l].count === 0) states4[l].off = true;
  for (const l of ["media", "sns"] as const) if (feed?.down[l]) states4[l].down = true;
  // 電車のライト。?an=5 は新着の時だけ点く（2026-12-25 Hop の決定。間近は発車案内の印で伝える）。見比べ用の古い形は前のまま
  const lit4 = (l: Line4) => states4[l].status === "ok" && (states4[l].fresh > 0 || (!nara && states4[l].near > 0));
  // 推しで絞っている時の印: 今見ているタブの色の丸（メンバーの色か、グループの色）
  const filter: FilterMark | null =
    layered && oshi
      ? tab.kind === "member"
        ? { color: tab.color ?? "var(--st-lav)", label: tab.label }
        : { color: GROUP_COLOR[oshi.group] ?? "var(--st-lav-d)", label: LAYER.groupAllOf(oshi.group) }
      : null;

  // ─── ?an=3: 新しいお知らせ（掲示板と「後ろ」の札の印） ───
  // お知らせの日付（日本時間の0時に入った扱い）と、確認用の住所と手元の見本1件で数える。数え方は電車の新着と同じ（前に見た時刻より後、初めての人は直近24時間）。
  // 見たことにするのは、振り向いて掲示板が見えた時。見えている間の印は、この画面を開いている間の「前に見た時刻」で決める
  const [newsAt, setNewsAt] = useState<{ at: number; mihon: boolean }[]>([]);
  useEffect(() => {
    if (!an34) return;
    let alive = true;
    import("../news/news").then((m) => {
      if (alive) setNewsAt([...m.NEWS.map((n) => ({ at: Date.parse(`${n.date}T00:00:00+09:00`), mihon: false })), ...(isPreview() ? [{ at: mihonNewsAt(an34), mihon: true }] : [])]);
    }).catch(() => {}); // 読めない時は、お知らせの「新着」の印が出ないだけ
    return () => {
      alive = false;
    };
  }, [an]);
  const backOpen = side === "back" && !turning;
  const newsPrev = useRef<number | null>(null);
  useEffect(() => {
    if (!an34 || !backOpen) return;
    newsPrev.current = seen[NEWS_KEY] ?? Date.now() - FIRST_LOOKBACK_MS;
    setSeen(markSeen(seen, NEWS_KEY, Date.now()));
    return () => {
      newsPrev.current = null;
    };
    // seen は書き込むたびに変わるので、掲示板が見えた時だけ動かす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [an, backOpen]);
  const newsSince = backOpen && newsPrev.current !== null ? newsPrev.current : (seen[NEWS_KEY] ?? now - FIRST_LOOKBACK_MS);
  const newsFresh = newsAt.filter((n) => n.at > newsSince);
  const newsMihon = newsFresh.some((n) => n.mihon);
  const newsMark =
    an34 && newsFresh.length > 0 ? (
      <span className="ly-marks ly-news-mark" aria-hidden="true">
        <span className="ly-mark is-new">
          {UI.newMark}
          <span className="ly-mark-n">{newsFresh.length}</span>
        </span>
        {newsMihon && <span className="ly-sample">{LAYER.sampleTag}</span>}
      </span>
    ) : null;
  const newsText = an34 && newsFresh.length > 0 ? `${LAYER.newsFreshAria(newsFresh.length)}${newsMihon ? `（${LAYER.sampleTag}）` : ""}` : "";
  const newsAria = newsText ? `、${newsText}` : "";

  // ─── 前と後ろ ───
  const frontRabbit = useRef<HTMLButtonElement>(null);
  const backRabbit = useRef<HTMLButtonElement>(null);
  const turnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const turn = useCallback(
    (to?: "front" | "back", opts?: { dir?: "left" | "right"; then?: () => void }) => {
      const target = to ?? (side === "front" ? "back" : "front");
      if (turning) return;
      if (target === side) {
        opts?.then?.();
        return;
      }
      if (turnFix) guardAfterTurn(reduced ? 0 : TURN_MS);
      const hadFocus = document.activeElement instanceof HTMLElement && !!document.activeElement.closest(".st-face");
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
      const finish = () => {
        // 振り向いた先の面が画面に出てから（React が書き換えた後で）続きをする。先にやると、まだ隠れている面へは送れない
        afterTurn.current = () => {
          if (hadFocus) (target === "back" ? backRabbit : frontRabbit).current?.focus({ preventScroll: true });
          opts?.then?.();
        };
        setSide(target);
        setTurning(null);
      };
      if (reduced) {
        finish();
        return;
      }
      setTurning({ to: target, dir: opts?.dir ?? (target === "back" ? "left" : "right") });
      turnTimer.current = setTimeout(finish, TURN_MS);
    },
    [side, turning, reduced, turnFix],
  );
  useEffect(() => () => {
    if (turnTimer.current) clearTimeout(turnTimer.current);
  }, []);
  useEffect(() => {
    if (turning || !afterTurn.current) return;
    const fn = afterTurn.current;
    afterTurn.current = null;
    const id = requestAnimationFrame(fn);
    return () => cancelAnimationFrame(id);
  }, [side, turning]);

  // 振り向きの間は、うさぎは1匹だけ。出ていく側のうさぎの所から、着く側のうさぎの所へ、ぴょんと跳ねて移る。
  // 両側のうさぎ（とその立体）は振り向きの間だけ隠し、この跳ねるうさぎだけを見せる（動きを減らす設定では振り向き自体がその場の切り替え）
  const hopRef = useRef<HTMLDivElement>(null);
  const [hopFacing, setHopFacing] = useState<"left" | "right">("right");
  useLayoutEffect(() => {
    if (!turning) return;
    const root = rootRef.current;
    const el = hopRef.current;
    const fromBtn = (turning.to === "back" ? frontRabbit : backRabbit).current;
    const toBtn = (turning.to === "back" ? backRabbit : frontRabbit).current;
    if (!root || !el || !fromBtn || !toBtn) return;
    const box = (b: HTMLElement) => {
      const rr = root.getBoundingClientRect();
      const r = b.getBoundingClientRect();
      return { x: r.left - rr.left, b: r.bottom - rr.top, w: r.width };
    };
    const a = box(fromBtn);
    const b0 = box(toBtn);
    setHopFacing(b0.x + b0.w / 2 < a.x + a.w / 2 ? "left" : "right");
    const lift = Math.min(96, window.innerHeight * 0.16);
    const t0 = performance.now();
    let id = 0;
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - t0) / TURN_MS));
      // 着く側のうさぎは、その面が出た直後に位置が決まることがあるので、毎コマ測り直す
      const b = box(toBtn);
      const e = easeInOutCubic(k);
      const w = a.w + (b.w - a.w) * e;
      const x = a.x + (b.x - a.x) * e;
      const bottom = a.b + (b.b - a.b) * e - Math.sin(Math.PI * k) * lift;
      el.style.width = `${w}px`;
      el.style.left = `${x}px`;
      el.style.top = `${bottom - (w * 110) / 80}px`;
      if (k < 1) id = requestAnimationFrame(step);
    };
    step(t0);
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [turning]);

  // 画面を横に払うと振り向く（指でもマウスでも）。横に送れる所（名前タブ）・窓・端から始めた払いは数えない
  const swipe = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  // ?an=4 で前側が見えていて、振り向きの途中でない（払う操作は中央の電車を替える）
  const miageFrontRef = useRef(false);
  miageFrontRef.current = miage && side === "front" && !turning;
  // ?an=5 も同じ。払っている間は中央の値が指についてくる（立体が出る前から効く）
  const naraFrontRef = useRef(false);
  naraFrontRef.current = nara && (side === "front" || !!omise) && !turning;
  omiseNow.current = !!omise && side === "back";
  // x0 は、触った所から払った向きへ 10px の所（払いと認めるまでの量だけ引く。1回に大きく動いても捨てない）
  const naraDrag = useRef<{ on: boolean; x0: number; x: number; t: number; v: number }>({ on: false, x0: 0, x: 0, t: 0, v: 0 });
  /** ?an=5: 払いをやめて、払う前に止まっていた所へ戻す（2本目の指が触れた時・ブラウザが指の動きを取り上げた時） */
  const naraStop = useCallback(() => {
    if (naraDrag.current.on) naraRef.current?.cancel();
    naraDrag.current.on = false;
    swipe.current = null;
  }, []);
  const swiped = useRef(false);
  // 並べ方1: 払えると教える最初の動きが終わるまで、うさぎの「横に払うか…」を出したままにする
  const [hinted, setHinted] = useState(false);
  useEffect(() => {
    // 動きの終わりが届かなかった時も、台詞が止まったままにならないよう、長くてもここまで
    const id = window.setTimeout(() => setHinted(true), HINT_CAP_MS);
    return () => window.clearTimeout(id);
  }, []);
  const overlayOpen = useRef(false);
  /** 払いを数えない所か。?an=5 の前側では、うさぎの上から始めた払いも数える（軽く押した時の振り向きはそのまま） */
  const noSwipe = (el: Element | null | undefined) => !!el?.closest?.("[data-noswipe]") && !(naraFrontRef.current && el.closest(".st-rabbitbtn"));
  const onPointerDown = (e: React.PointerEvent) => {
    // 前の払いの印は、次に触れた時に必ず消す（指で払うと click が出ず、印が残って次のタップを食うため）
    swiped.current = false;
    if (nara && (!e.isPrimary || swipe.current)) return naraStop();
    // 二本指で広げて見ている間の1本指は、画面を動かす方に使う
    if (nara && (window.visualViewport?.scale ?? 1) > 1.01) return;
    const el = e.target as HTMLElement;
    if (overlayOpen.current || e.button !== 0 || noSwipe(el)) return;
    if (e.clientX < 24 || e.clientX > window.innerWidth - 24) return;
    swipe.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    naraDrag.current = { on: false, x0: e.clientX, x: e.clientX, t: performance.now(), v: 0 };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = swipe.current;
    if (!naraFrontRef.current || !s || s.id !== e.pointerId) return;
    const d = naraDrag.current;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!d.on) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        d.on = true;
        d.x0 = s.x + Math.sign(dx) * 10;
        swiped.current = true;
        naraRef.current?.grab();
        rootRef.current?.setPointerCapture?.(e.pointerId);
      } else {
        if (Math.abs(dy) > 10) swipe.current = null; // 縦に動き始めたら、払いとは数えない
        return;
      }
    }
    const t = performance.now();
    if (t > d.t) d.v = d.v * 0.4 + ((e.clientX - d.x) / (t - d.t)) * 0.6;
    d.x = e.clientX;
    d.t = t;
    naraRef.current?.drag(e.clientX - d.x0);
  };
  const onPointerCancel = (e: React.PointerEvent) => {
    if (nara) {
      if (swipe.current?.id === e.pointerId) naraStop();
      return;
    }
    swipe.current = null;
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = swipe.current;
    // ?an=5 は、別の指が離れても払いの記録を消さない
    if (nara && s && s.id !== e.pointerId) return;
    swipe.current = null;
    if (!s || s.id !== e.pointerId) return;
    if (nara && swiped.current) window.setTimeout(() => (swiped.current = false), 60);
    if (naraFrontRef.current) {
      const d = naraDrag.current;
      // 止めてから離した時は、速さを数えない
      if (d.on) naraRef.current?.release(e.clientX - s.x, performance.now() - d.t > 80 ? 0 : d.v);
      d.on = false;
      return;
    }
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    // パソコンで文字をなぞって選んだ時は振り向かない
    const selecting = (window.getSelection()?.toString() ?? "").length > 0;
    if (!selecting && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6 && performance.now() - s.t < 800) {
      swiped.current = true;
      // ?an=4 の前側では、払うと中央の電車が替わる（左へ払うと右の電車が中央へ来る）。振り向くのはうさぎと札
      if (miageFrontRef.current) moveCenter(dx < 0 ? 1 : -1);
      else turn(undefined, { dir: dx < 0 ? "left" : "right" });
    }
  };
  // 払った後に指を離した所のリンクが開かないようにする
  const onClickCapture = (e: React.MouseEvent) => {
    if (swiped.current) {
      swiped.current = false;
      // ?an=5: キーボードで押した時（detail が 0）は、払いのおまけではない
      if (nara && e.detail === 0) return;
      e.preventDefault();
      e.stopPropagation();
    }
  };
  // 指で横に払っていると分かったら、その指の動きではブラウザに画面を流させない。
  // 流させると、指を離した後も勢いで流れている扱いになり、続けて押した1回目が「流れを止める指」として捨てられる
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let start: { x: number; y: number; id: number } | null = null;
    let horizontal = false;
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      const el = e.target as HTMLElement | null;
      horizontal = false;
      if (nara && e.touches.length > 1) naraStop();
      start = e.touches.length === 1 && !(nara && (window.visualViewport?.scale ?? 1) > 1.01) && t && !overlayOpen.current && !noSwipe(el) && t.clientX >= 24 && t.clientX <= window.innerWidth - 24 ? { x: t.clientX, y: t.clientY, id: t.identifier } : null;
    };
    const onMove = (e: TouchEvent) => {
      if (!start || (nara && e.touches.length > 1)) return;
      const t = [...e.touches].find((x) => x.identifier === start!.id);
      if (!t) return;
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (!horizontal && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.6) horizontal = true;
      else if (!horizontal && Math.abs(dy) > 10) start = null; // 縦に動き始めたら、ふつうに画面を縦に動かす
      if (horizontal && e.cancelable) e.preventDefault();
    };
    const onEnd = () => {
      start = null;
      horizontal = false;
    };
    root.addEventListener("touchstart", onStart, { passive: true });
    root.addEventListener("touchmove", onMove, { passive: false });
    root.addEventListener("touchend", onEnd, { passive: true });
    root.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      root.removeEventListener("touchstart", onStart);
      root.removeEventListener("touchmove", onMove);
      root.removeEventListener("touchend", onEnd);
      root.removeEventListener("touchcancel", onEnd);
    };
  }, [nara, naraStop]);
  // ?an=5: 二本指で広げている間は、1本指で縦にも横にも画面を動かせるようにする
  useEffect(() => {
    const vv = window.visualViewport;
    if (!nara || !vv) return;
    const on = () => rootRef.current?.classList.toggle("is-zoomed", vv.scale > 1.01);
    vv.addEventListener("resize", on);
    on();
    return () => vv.removeEventListener("resize", on);
  }, [nara]);
  // ?an=5: 何も選んでいない時も、左右の矢印キーで中央を替える（字を打つ所と、窓が開いている間は奪わない）
  useEffect(() => {
    if (!nara) return;
    const on = (e: KeyboardEvent) => {
      const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (!d || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !naraFrontRef.current || overlayOpen.current) return;
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable], [role=dialog], [role=tablist]")) return;
      e.preventDefault();
      naraRef.current?.step(d);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [nara]);

  // 1回の払いで1度だけ振り向く。振り向いたら鍵を掛け、横の動きが300ms途切れたら外す（指を離した後の惰性で何度も振り向かない）
  const wheelAcc = useRef({ v: 0, t: 0, locked: false, endAt: -1e9 });
  // 振り向きが終わった時刻。詰まって溜まった惰性が1つにまとめられて届いても、終わってすぐは新しい払いと数えない
  useEffect(() => {
    if (!turning) wheelAcc.current.endAt = performance.now();
  }, [turning]);
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (overlayOpen.current || noSwipe(e.target as HTMLElement | null)) return;
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.5) return;
      const a = wheelAcc.current;
      // 間隔は、届いた時刻でなく出た時刻（e.timeStamp）で測る。立体を描いていて手が離せない間に溜まった惰性の続きを、新しい払いと取り違えないように
      const t = e.timeStamp;
      if (t - a.t > 300) {
        a.v = 0;
        a.locked = false;
      }
      a.t = t;
      // 振り向いている間に届いた惰性の続きは、払いとして数えない（止んでから 300ms 静かになるまで次を受け付けない）
      if (turningNow.current) {
        a.locked = true;
        a.v = 0;
        return;
      }
      if (a.locked || t - a.endAt < 300) return;
      a.v += e.deltaX;
      if (Math.abs(a.v) > 160) {
        a.locked = true;
        const dir = a.v > 0 ? 1 : -1;
        a.v = 0;
        if (naraFrontRef.current) naraRef.current?.step(dir);
        else if (miageFrontRef.current) moveCenter(dir);
        else turn(undefined, { dir: e.deltaX > 0 ? "left" : "right" });
      }
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => window.removeEventListener("wheel", onWheel);
  }, [turn, moveCenter]);

  // ─── 名前タブの列（横に送る） ───
  const tabsRef = useRef<HTMLDivElement>(null);
  const [tabsEdge, setTabsEdge] = useState({ left: false, right: false });
  const measureTabs = useCallback(() => {
    const el = tabsRef.current;
    if (!el) return;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setTabsEdge((p) => (p.left === left && p.right === right ? p : { left, right }));
  }, []);
  const scrollTabs = (dir: 1 | -1) => {
    const el = tabsRef.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: reduced ? "auto" : "smooth" });
  };
  // 選んだタブが列の外にあれば、列の中で見える所まで送る（画面全体は動かさない）
  useEffect(() => {
    const el = tabsRef.current;
    const b = el?.querySelector<HTMLElement>(`[data-tab="${CSS.escape(tab.key)}"]`);
    if (!el || !b) return;
    const r = b.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    if (r.left < box.left + 8) el.scrollBy({ left: r.left - box.left - 32, behavior: reduced ? "auto" : "smooth" });
    else if (r.right > box.right - 8) el.scrollBy({ left: r.right - box.right + 32, behavior: reduced ? "auto" : "smooth" });
  }, [tab.key, reduced, oshi, layered ? sheet?.type : null]);
  // パソコンのマウスの縦のホイールで、名前タブの列を横に送る。端まで来たら画面の縦の動きに戻す
  useEffect(() => {
    const el = tabsRef.current;
    if (!el) return;
    measureTabs();
    const ro = new ResizeObserver(measureTabs);
    ro.observe(el);
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const canLeft = el.scrollLeft > 0;
      const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      if ((e.deltaY > 0 && !canRight) || (e.deltaY < 0 && !canLeft)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener("wheel", onWheel);
    };
  }, [oshi, measureTabs, layered ? sheet?.type : null]);
  // 矢印キーで名前タブを移る（タブの列は Tab キーで1回だけ止まる）
  const onTabsKey = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.key === tab.key);
    let n = -1;
    if (e.key === "ArrowRight") n = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = tabs.length - 1;
    if (n < 0) return;
    e.preventDefault();
    const k = tabs[n].key;
    setTabKey(k);
    requestAnimationFrame(() => tabsRef.current?.querySelector<HTMLElement>(`[data-tab="${CSS.escape(k)}"]`)?.focus());
  };

  const [contactOpen, setContactOpen] = useState(false);
  const overlayOpenNow = !!sheet || contactOpen;
  overlayOpen.current = overlayOpenNow;
  // ?an=5: 払っている途中に、振り向いた・窓が開いた・裏へ回った時は、払いをやめて止まる所へ戻す（途中の形で残さない）
  useEffect(() => {
    if (!nara) return;
    if (turning || overlayOpenNow) naraStop();
    const hide = () => document.visibilityState !== "visible" && naraStop();
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [nara, turning, overlayOpenNow, naraStop]);
  useEffect(() => {
    clearBoardReturn();
    // 端末の「戻る」で、画面が丸ごと元のまま出てきた時も消す
    const on = (e: PageTransitionEvent) => e.persisted && clearBoardReturn();
    window.addEventListener("pageshow", on);
    return () => window.removeEventListener("pageshow", on);
  }, []);
  const navigate = useNavigate();
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === CONTACT_HASH) setContactOpen(true);
  }, [hash]);
  const closeContact = () => {
    setContactOpen(false);
    if (window.location.hash === CONTACT_HASH) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  };

  // 窓は戻るボタンでも閉じられるよう、閉じる時は履歴を1つ戻す（窓の中の選ぶ操作で閉じる時も同じ道を通る）
  const sheetCloser = useRef<(() => void) | null>(null);
  const closeSheet = () => (sheetCloser.current ? sheetCloser.current() : setSheet(null));
  // 試作: 窓から別の窓へ移る時は、今の窓の履歴の1段を次の窓がそのまま引き継ぐ（履歴を戻してから積み直すと、
  // 押す操作の無いまま積んだ1段をブラウザの戻るボタンが飛ばし、駅の外へ出てしまう見込みがあるため）
  const swapTo = (fn: () => void) => {
    overlayHandoff.pending = true;
    fn();
  };
  // 窓の中から別のページへ移る時は、今の窓を閉じきって（履歴を戻しきって）から移る
  const afterClose = useRef<(() => void) | null>(null);
  const sheetNow = useRef(sheet);
  sheetNow.current = sheet;
  const closeThen = (fn: () => void) => {
    if (!sheetNow.current) return fn();
    afterClose.current = fn;
    closeSheet();
  };
  useEffect(() => {
    if (sheet || !afterClose.current) return;
    const fn = afterClose.current;
    afterClose.current = null;
    const id = window.setTimeout(fn, 0);
    return () => window.clearTimeout(id);
  }, [sheet]);
  // ─── 別のページへ移る ───
  // 読めたと分かってから移る。通信が切れている時は駅に残り、うさぎの吹き出しで知らせる【仮】（decisions.md 12-31）。
  // 待つ間に、人が振り向く・窓を開く・閉じる・ほかの電車や店へ払うと、移るのをやめる（後から急に画面が替わらないように）。
  // 窓の中から押した時は、窓を開けたまま待つ（勝手に閉じると、やめるつもりの「戻る」が駅の外へ出る「戻る」になる）
  const [goSay, setGoSay] = useState<{ kind: "wait" | "fail"; to: string; external: boolean } | null>(null);
  const goRun = useRef(0);
  const stopGo = useCallback(() => {
    goRun.current++;
    setGoSay(null);
  }, []);
  useEffect(() => () => void goRun.current++, []);
  useEffect(() => {
    if (turning || sheet || contactOpen) stopGo();
  }, [turning, sheet, contactOpen, stopGo]);
  useEffect(() => {
    // 失敗を知らせるために自分で窓を閉じる時（closeThen）は、やめた事にしない
    overlayClosing.tell = () => {
      if (!afterClose.current) stopGo();
    };
    return () => {
      overlayClosing.tell = null;
    };
  }, [stopGo]);
  const goPage = async (to: string, external = false, retry = false) => {
    const run = ++goRun.current;
    const mine = () => goRun.current === run;
    const wait = () => mine() && setGoSay({ kind: "wait", to, external });
    // もう一度試す時は、押した事がすぐ分かるように、先に「開けている」を出す
    if (retry) wait();
    const t = window.setTimeout(wait, GO_WAIT_MS);
    const [r] = await Promise.all([tryPage(to, external), retry ? new Promise((ok) => window.setTimeout(ok, GO_WAIT_MS)) : null]);
    window.clearTimeout(t);
    if (!mine()) return;
    if (r === "fail") return closeThen(() => mine() && setGoSay({ kind: "fail", to, external }));
    const leave = (f: () => void) => {
      if (!mine()) return;
      setGoSay(null);
      if (side === "back" && !external) leaveBoard(to);
      f();
    };
    // 窓の中から移る時は、窓を開いた時の履歴の1段を置き換える（戻るで窓の跡に止まらない）
    if (r === "reload") closeThen(() => leave(() => window.location.assign(to)));
    else leave(() => navigate(to, { replace: !!sheetNow.current }));
  };
  /** 失敗の知らせが出ている間に同じ所を押した時も、押した事がすぐ分かるようにする */
  const openPage = (to: string, external = false) => void goPage(to, external, goSay?.kind === "fail");
  /** リンクの普通の押し方だけを受け取る（新しいタブで開く押し方などは、ブラウザに任せる） */
  const go = (to: string, external = false) => (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    openPage(to, external);
  };
  const say = goSay && { ...(goSay.kind === "wait" ? GUIDE_GO.wait : GUIDE_GO.fail), again: goSay.kind === "fail" ? () => void goPage(goSay.to, goSay.external, true) : undefined, onSkip: stopGo };
  const sheetNotice = sheet && goSay?.kind === "wait" ? GUIDE_GO.wait.text : undefined;

  // 推しメンを選んだ直後は、絞った結果（名前タブと発車案内）が画面に入るところまで送る
  const showResultNext = useRef(false);
  const pickOshi = (m: Member) => {
    const o = { group: m.group, name: m.name };
    setOshiRaw(o);
    writeOshi(o);
    // 同じ人を選び直した時も、その人の案内へ戻す（人が替わらないと、上の「選んだ人のタブへ」が動かない）
    if (nara) setTabKey(tabKeyMember(m.group, m.name));
    showResultNext.current = true;
    closeSheet();
  };
  const clearOshi = () => {
    setOshiRaw(null);
    writeOshi(null);
    closeSheet();
  };

  useEffect(() => {
    if (sheet || !oshi || !showResultNext.current) return;
    showResultNext.current = false;
    requestAnimationFrame(() => {
      const tabsEl = document.querySelector<HTMLElement>(".st-tabs-wrap");
      const board = document.getElementById("board-fc");
      if (!tabsEl || !board) return;
      // 発車案内の1行目まで見えていれば動かさない
      if (board.getBoundingClientRect().top + 140 <= window.innerHeight) return;
      window.scrollTo({ top: tabsEl.getBoundingClientRect().top + window.scrollY, behavior: reduced ? "auto" : "smooth" });
    });
  }, [sheet, oshi, reduced]);

  // 試作: 窓を閉じた後の戻り先。電車の一覧は、窓の中で替えた今の電車の札（?an=3 は電光掲示板）。
  // 窓から窓へ移った後などで戻り先が消えていた時は、開いた物の札へ
  const lastSheet = useRef<SheetState>(null);
  useEffect(() => {
    const p = lastSheet.current;
    lastSheet.current = sheet;
    if (!layered || sheet || !p) return;
    // ?an=5: 見ていた電車を中央にする（窓の中で電車を替えた時と同じ結果にそろえる）
    if (nara && p.type === "list") setCenter(LINES4.indexOf(p.line as Line4));
    const id = requestAnimationFrame(() => {
      const a = document.activeElement as HTMLElement | null;
      const onPlate = !!a?.closest(".st-plates");
      if (a && a !== document.body && !onPlate) return;
      let to: HTMLElement | null = null;
      if (p.type === "list") to = document.querySelector<HTMLElement>(`.st-front [data-3d-anchor="train-${p.line}"], .st-front [data-board="${p.line}"]`);
      else if (p.type === "back" || p.type === "about-data") to = document.querySelector<HTMLElement>(".st-back .ly-bulletinbtn, .st-back [data-back-board], .st-back .ms-board");
      else if (p.type === "kiosk") to = document.querySelector<HTMLElement>(".st-front .st-kioskbtn");
      if (to && to !== a) to.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [sheet, layered, an]);

  const scrollToId = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    const focusable = el.querySelector<HTMLElement>("button, a");
    focusable?.focus({ preventScroll: true });
  };

  const onGuide = (g: GuideLine) => {
    if (layered) {
      // 試作: 下へ送る所が無いので、行き先は重ねて開く一覧
      switch (g.to) {
        case "board-fc":
          // ?an=5 は台詞の言うとおりチケットを開く
          setSheet({ type: "list", line: nara || fcArrived || !ytArrived ? "fc" : "youtube" });
          return;
        case "board-youtube":
          setSheet({ type: "list", line: "youtube" });
          return;
        case "tab-group": {
          const gt = tabs.find((t) => t.kind === "group");
          if (gt) setTabKey(gt.key);
          setSheet({ type: "list", line: "fc" });
          return;
        }
        case "bulletin":
          turn("back", { then: () => setSheet({ type: "back", tab: "bulletin" }) });
          return;
        case "shops":
          setSheet({ type: "back", tab: "shops" });
          return;
        case "swipe":
          if (omise && side === "back") omiseLayer.current?.guide?.();
          else naraRef.current?.step(narabe === 1 && center === LINES4.length - 1 ? -1 : 1);
          return;
      }
    }
    switch (g.to) {
      case "kiosk":
        setSheet({ type: "kiosk" });
        break;
      case "board-fc":
        scrollToId(fcArrived || !ytArrived ? "board-fc" : "board-youtube");
        break;
      case "board-youtube":
        scrollToId("board-youtube");
        break;
      case "tab-group": {
        const g = tabs.find((t) => t.kind === "group");
        if (g) setTabKey(g.key);
        scrollToId("board-fc");
        break;
      }
      case "turn":
        turn("back");
        break;
      case "bulletin":
        turn("back", { then: () => scrollToId("bulletin") });
        break;
      case "shops":
        scrollToId("shops");
        break;
      case "front":
        turn("front");
        break;
    }
  };

  const fcCount = cur.fc.length;
  const frontLines: GuideLine[] = useMemo(() => {
    const L = layered ? { ...GUIDE_FRONT, ...GUIDE_LAYER, ...(nara ? GUIDE_NARA : null) } : GUIDE_FRONT;
    // ?an=5: 払える事を最初に言う。チケットが0件の時は締切の台詞を飛ばす
    if (nara) {
      // 案内端末が押せない間（名簿の読み込み中・読めない時）は、案内端末の台詞を言わない
      const news = fcArrived ? [L.newTicket] : [];
      const deadline = fcCount > 0 && !fcArrived ? [L.fc] : [];
      const video = ytArrived ? [L.youtube] : [];
      const tools = nara ? [L.toFc, L.toVideo] : [];
      if (!oshi) return [L.swipe, ...(groups.length ? [L.kiosk] : []), ...news, ...deadline, L.turn, ...video, ...tools, L.bulletin];
      return [L.swipe, ...news, ...video, ...deadline, ...(tab.kind === "member" ? [L.groupTab] : []), L.turn, ...tools, L.kioskChange, L.bulletin];
    }
    if (!oshi) return [L.kiosk, L.fc, L.turn, ...(ytArrived ? [L.youtube] : []), L.bulletin];
    // 新しい電車の台詞は、電車が来ている方の発車案内へ案内する（FCが来ていなければ YouTube へ）
    const newTrain = { ...L.newTrain, to: fcArrived ? "board-fc" : "board-youtube" } as GuideLine;
    // 推しメンのタブを見ている間は、グループ全体の締切がそこに出ないことを伝える
    const onMemberTab = tab.kind === "member";
    return [...(fcArrived || ytArrived ? [newTrain] : []), L.fc, ...(onMemberTab ? [L.groupTab] : []), ...(ytArrived ? [L.youtube] : []), L.kioskChange, L.turn, L.bulletin];
  }, [oshi, fcArrived, ytArrived, tab.kind, layered, nara, fcCount, groups.length]);
  const backLines: GuideLine[] = useMemo(() => (omise ? [GUIDE_OMISE.swipe, GUIDE_OMISE.shops, GUIDE_BACK.bulletin, GUIDE_OMISE.back] : [GUIDE_BACK.shops, GUIDE_BACK.bulletin, GUIDE_BACK.back]), [omise]);

  const memberName = tab.kind === "member" ? tab.name ?? null : null;
  const snsEmpty = LAYER.blogOff + (feed && accountBlocks(feed.accounts, tab.group ?? null, memberName).some((b) => b.list.some((a) => a.service === "blog")) ? LAYER.blogOffGo : "");
  const emptyText = tab.kind === "member" && tab.name ? UI.boardEmptyMember(tab.name) : UI.boardEmpty;
  // 振り向きの途中は、出ていく面を押せなくする（入ってくる面だけが生きている）
  const frontLive = turning ? turning.to === "front" : side === "front";
  useEffect(() => {
    if (stageReady && !turning && !shown3d && !no3d) setShown3d(true);
  }, [stageReady, turning, shown3d, no3d]);
  const flat = no3d || !shown3d;
  // 平面の絵から立体へ替わる時は、平面の絵の写しを 0.4 秒かけて薄くしてから外す（一度に切り替わって見えないように）。
  // 写しは包みの中に置くので、札の位置は書き換えない（札は立体が書く）
  const [flatFade, setFlatFade] = useState(false);
  useEffect(() => {
    if (!shown3d || no3d || reduced) return;
    setFlatFade(true);
    const t = window.setTimeout(() => setFlatFade(false), 450);
    return () => window.clearTimeout(t);
  }, [shown3d, no3d, reduced]);
  // 平面の絵の後ろ側は、見える時か、立体を描けない端末で手の空いた時に組み立てる（立体の準備中に、隠れた面の絵を組み立てない）
  const [backArtIdle, setBackArtIdle] = useState(false);
  useEffect(() => {
    if (!no3d || backArtIdle) return;
    const ric = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 300));
    const cic = window.cancelIdleCallback ?? window.clearTimeout;
    const id = ric(() => setBackArtIdle(true), { timeout: 3000 });
    return () => cic(id);
  }, [no3d, backArtIdle]);
  // 立体の読み込みと準備は、情報が届いて発車案内を描いた後の手の空いた時に始める（届かなくても 2.5 秒で始める）
  const [start3d, setStart3d] = useState(false);
  useEffect(() => {
    if (start3d) return;
    const go = () => setStart3d(true);
    const ric = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 50));
    const cic = window.cancelIdleCallback ?? window.clearTimeout;
    let idle = 0;
    const raf = allIn ? requestAnimationFrame(() => (idle = ric(go, { timeout: 1000 }))) : 0;
    const t = window.setTimeout(go, 2500);
    return () => {
      cancelAnimationFrame(raf);
      if (idle) cic(idle);
      window.clearTimeout(t);
    };
  }, [allIn, start3d]);
  const backLive = turning ? turning.to === "back" : side === "back";
  const showFront = side === "front" || !!turning;
  const showBack = side === "back" || !!turning;
  // お店側の置き方を、見えている時に測って選ぶ。選んだ形はその画面の大きさの間は保ち、大きさが変わったら最初から選び直す。
  // 測るのは、絵がその置き方と大きさで名札の折り方を決めた後（前の置き方の折り方のまま測ると、選ぶ形が来た道で変わる）。
  // 選び終わるまでは掲示板と名札を出さない（data-mise-deciding。店にかぶる途中の形を見せない）。決まらないまま 1.2 秒たったら出す
  const backHeroRef = useRef<HTMLDivElement>(null);
  const miseKey = useRef("");
  useLayoutEffect(() => {
    const el = backHeroRef.current;
    if (!an34 || omise || miseFixed || !showBack || !el) return;
    let safety = 0;
    // 置き方を変えたら、この回の見張りはもう選ばない（描き直した後の回が選ぶ。古い置き方のまま続けて選ぶと、戻したのを上書きする）
    let asked = false;
    const step = (n: number) => {
      asked = true;
      hold(true);
      setMiseStep(n);
    };
    const hold = (on: boolean) => {
      window.clearTimeout(safety);
      if (!on) {
        if (el.dataset.miseDeciding) delete el.dataset.miseDeciding;
        return;
      }
      if (!el.dataset.miseDeciding) el.dataset.miseDeciding = "1";
      safety = window.setTimeout(() => hold(false), 1200);
    };
    const decide = () => {
      if (asked || el.clientWidth < 1 || el.clientHeight < 1) return;
      const key = `${el.clientWidth}x${el.clientHeight}`;
      if (miseKey.current !== key) {
        miseKey.current = key;
        if (miseStep !== 0) return step(0);
      }
      // 絵がまだ今の形と大きさで描き終えていない時は、選ばずに待つ。ただし店の上の壁に収まる時は、掲示板を先に出す（選び直しは絵が描き終えてから）。
      // 狭い画面の名札はいつも同じ折り方なので、そのまま測る。広い画面は、一段下げる 52px と名札1枚の高さの 44px を見込む
      if (el.dataset.foldFor !== foldKey(el)) return hold(!(miseStep === 0 && backFits(el, el.clientWidth < 700 ? 0 : 52 + 44)));
      if (miseStep < MISE_ORDER.length - 1 && !backFits(el)) step(miseStep + 1);
      else hold(false);
    };
    decide();
    // 大きさが変わった時は次のコマで選び直す（見張りの中で大きさを変え直さない）。絵が折り方を決め直した時は、その場で選び直す（描く前に掲示板を隠せるように）
    let raf = 0;
    const later = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(decide);
    };
    const ro = new ResizeObserver(later);
    ro.observe(el);
    const mo = new MutationObserver(decide);
    mo.observe(el, { attributes: true, attributeFilter: ["data-fold-for", "data-plate-fold"] });
    return () => {
      ro.disconnect();
      mo.disconnect();
      cancelAnimationFrame(raf);
      window.clearTimeout(safety);
    };
  }, [an, miseFixed, showBack, miseStep]);
  const faceClass = (f: "front" | "back") => {
    if (!turning) return "";
    const dir = turning.dir;
    return f === turning.to ? ` is-in from-${dir === "left" ? "right" : "left"}` : ` is-out to-${dir}`;
  };

  const kioskBtn = (
    <button
      type="button"
      className={`st-kioskbtn${oshi ? " is-set" : ""}`}
      onClick={() => setSheet({ type: "kiosk" })}
      disabled={groups.length === 0}
    >
      <span className="st-kiosk-art" aria-hidden="true" data-3d="kiosk" data-glow={oshi ? "false" : "true"}>
        {flat && <Kiosk glow={!oshi} />}
      </span>
      <span className="st-kiosk-label">{UI.kioskLabel}</span>
      {/* 試作: 一覧の中でグループ全体に替えて閉じた時も、今どちらを見ているかが前側で分かるように */}
      <span className="st-kiosk-state">
        {oshi && nara && tab.kind === "group" ? (
          // 狭い画面では、下の札が2段に折れて駅の景色が低くならないよう、グループ名を目には出さない（読み上げには残す）
          <>
            <span className="nb-kiosk-group">{oshi.group} </span>
            {LAYER.groupAllShort}
          </>
        ) : oshi ? (layered && tab.kind === "group" ? LAYER.groupAllOf(oshi.group) : nara && tab.name ? tab.name : oshi.name) : memberStatus === "error" ? UI.kioskError : memberStatus === "loading" ? (oshiRaw?.name ?? LAYER.sideLoading) : UI.kioskOpen}
      </span>
    </button>
  );
  // 試作: 案内端末の横の、振り向いた先（店と掲示板）を知らせる札。押すと振り向く
  const turnChip = (
    <button type="button" className={`ly-turnchip${newsMark ? " is-lit" : ""}`} onClick={() => turn("back")} aria-label={`${an34 ? LAYER.turnChipAria3(SHOPS.length, PAPERS) : LAYER.turnChipAria(SHOPS.length, PAPERS)}${newsAria}`}>
      <span className="ly-turnchip-top">
        <CopyText c={LAYER.turnChip} className="ly-turnchip-label" />
        {newsMark && (
          <span className="ly-mark is-new" aria-hidden="true">
            {UI.newMark}
            <span className="ly-mark-n">{newsFresh.length}</span>
          </span>
        )}
      </span>
      <span className="ly-turnchip-state">{LAYER.backBoardState(SHOPS.length, PAPERS)}</span>
    </button>
  );

  const heroFrontArt = nara ? (
    <NarabeArt colors={[MEDIA_PAINT, FC_PAINT, YT_PAINT, SNS_PAINT]} lit={LINES4.map((l) => lit4(l))} />
  ) : (
    <HeroFrontArt
      fcNew={layered ? lit4("fc") : fcArrived}
      ytNew={layered ? lit4("youtube") : ytArrived}
      fcColor={FC_PAINT}
      ytColor={YT_PAINT}
      outer={layered ? { mediaNew: lit4("media"), snsNew: lit4("sns"), mediaColor: nara ? NARA_MEDIA_PAINT : MEDIA_PAINT, snsColor: nara ? NARA_SNS_PAINT : SNS_PAINT } : undefined}
      boards={an3Look ? tonari : undefined}
    />
  );

  // 名前タブの列（今の形は発車案内の上、試作は重ねて開く一覧の中）
  const nameTabs = oshi ? (
<nav className="st-tabs-wrap" aria-label={UI.tabsLabel} data-noswipe>
              <button type="button" className={`st-tabs-arrow is-prev${tabsEdge.left ? " is-on" : ""}`} tabIndex={-1} aria-hidden="true" onClick={() => scrollTabs(-1)}>
                ‹
              </button>
              <div className="st-tabs" role="tablist" ref={tabsRef} onKeyDown={onTabsKey} onScroll={measureTabs}>
                {tabs.map((t) => {
                  const on = t.key === tab.key;
                  const badge = badgeOf(t);
                  return (
                    <button
                      key={t.key}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      tabIndex={on ? 0 : -1}
                      data-tab={t.key}
                      className={`st-tab${on ? " is-on" : ""}${t.kind === "group" ? " is-group" : ""}`}
                      onClick={() => setTabKey(t.key)}
                    >
                      {t.kind === "member" && <span className="st-dot" aria-hidden="true" style={{ background: t.color ?? "var(--st-lav)" }} />}
                      <span className="st-tab-label">{t.label}</span>
                      {badge && (
                        <span className="st-badge">
                          <span className="st-visually-hidden">{UI.badgeLabel}</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <button type="button" className={`st-tabs-arrow is-next${tabsEdge.right ? " is-on" : ""}`} tabIndex={-1} aria-hidden="true" onClick={() => scrollTabs(1)}>
                ›
              </button>
            </nav>
  ) : null;

  // 後ろ側の店の一覧と掲示板（今の形は最初の1画面より下、試作は重ねて開く窓の中）
  // 試作では窓の中から移るので、窓を開いた時の履歴の1段を置き換えて移る（戻るで駅の窓の跡に止まらない）
  const shopGrid = (
    <ul className="st-shop-grid">
      {SHOPS.map((s) => {
        const inner = (
          <>
            <span className="st-shop-front">
              <span className="st-shop-name">
                <span className="st-shop-name-text">
                  {(s.nameParts ?? [s.name]).map((part, i) => (
                    <Fragment key={i}>
                      {i > 0 && <wbr />}
                      {part}
                    </Fragment>
                  ))}
                </span>
              </span>
            </span>
            <span className="st-shop-line">
              {s.line.kari && (
                <span className="st-kari" aria-hidden="true">
                  {UI.kariMark}
                </span>
              )}
              {cutAt(OMISE.breaks[s.line.text] ?? s.line.text)}
            </span>
          </>
        );
        return (
          <li key={s.key} style={{ ["--shop" as string]: s.color, ["--shop-d" as string]: s.colorDark }}>
            {s.external ? (
              <a
                className="st-shopcard"
                href={s.to}
                aria-label={s.fullName ? `${s.fullName}（${s.name}） ${s.line.text}` : undefined}
                onClick={layered ? go(s.to, true) : undefined}
              >
                {inner}
              </a>
            ) : (
              <Link className="st-shopcard" to={s.to} onClick={go(s.to)}>
                {inner}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
  // 窓から窓へ移る時だけ履歴の1段を引き継ぐ（?an=3 の景色の中の掲示板から開く時は、窓がまだ無いので普通に開く）
  const openAbout = () => (layered && sheet ? swapTo(() => setSheet({ type: "about-data" })) : setSheet({ type: "about-data" }));
  const openContact = () =>
    layered && sheet
      ? swapTo(() => {
          setSheet(null);
          setContactOpen(true);
        })
      : setContactOpen(true);
  // 掲示板の貼り紙（今の形はコルクの板、?an=3 はお店側の景色の中の掲示板。cls だけ替える）。
  // 貼り紙は、窓の中でも景色の中でも、言葉の切れ目でだけ折る（Safari でも効くよう、折ってよい所に <wbr> を入れ、ほかは word-break: keep-all で折らない）
  const ph = (text: string) => (Object.prototype.hasOwnProperty.call(LAYER.paperBreaks, text) ? cutAt(LAYER.paperBreaks[text]) : text);
  const papersOf = (cls: string) => (
    <>
        <li>
          <Link className={cls} onClick={go("/news/2026-09-11-play-count")} to="/news/2026-09-11-play-count" aria-label={UI.bulletinNotice}>
            {ph(UI.bulletinNotice)}
          </Link>
        </li>
        <li>
          <Link className={cls} onClick={go("/news")} to="/news" aria-label={`${UI.bulletinNews}${newsMark ? `（${UI.newMark}）` : ""}`}>
            {UI.bulletinNews}
            {newsMark && (
              <span className="ly-mark is-new ly-paper-new" aria-hidden="true">
                {UI.newMark}
              </span>
            )}
          </Link>
        </li>
        <li>
          <button type="button" className={`${cls} is-long`} onClick={openAbout} aria-label={DISCLAIMER_LONG.title.text}>
            <span>
              {DISCLAIMER_LONG.title.kari && (
                <span className="st-kari" aria-hidden="true">
                  {UI.kariMark}
                </span>
              )}
              {ph(DISCLAIMER_LONG.title.text)}
            </span>
          </button>
        </li>
        <li>
          <Link className={cls} onClick={go("/terms")} to="/terms">
            {UI.bulletinTerms}
          </Link>
        </li>
        <li>
          <Link className={cls} onClick={go("/privacy")} to="/privacy" aria-label={UI.bulletinPrivacy}>
            {ph(UI.bulletinPrivacy)}
          </Link>
        </li>
        <li>
          <Link className={cls} onClick={go("/sitemap")} to="/sitemap">
            {UI.bulletinSitemap}
          </Link>
        </li>
        <li>
          <button type="button" className={cls} onClick={openContact}>
            {UI.bulletinContact}
          </button>
        </li>
        <li>
          <div className={`${cls} is-blank`} aria-label={`${UI.bulletinHave}（${UI.bulletinHaveSoon}）`}>
            <span>{ph(UI.bulletinHave)}</span>
            <span className="st-paper-soon">{UI.bulletinHaveSoon}</span>
          </div>
        </li>
    </>
  );
  const bulletinPapers = (
    <>
      <ul className="st-cork">{papersOf("st-paper")}</ul>
      <p className="st-unofficial">{UI.unofficial}</p>
      <p className="st-credit">
        <IconCredit label="Icons" material />
      </p>
    </>
  );

  const backPanel = (k: "shops" | "bulletin") => (k === "shops" ? <section className="st-shops is-sheet">{shopGrid}</section> : <section className="st-bulletin is-sheet">{bulletinPapers}</section>);

  return (
    <No3dContext.Provider value={flat}>
    <div ref={rootRef} className={`station station-art${no3d ? " is-no3d" : flat ? " is-flat" : ""}${layered ? " is-layered" : ""}${nara ? " is-naramode" : ""}`} onPointerDown={onPointerDown} onPointerMove={nara ? onPointerMove : undefined} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onClickCapture={onClickCapture} onDragStart={(e) => e.preventDefault()}>
      <Stage3D
        rootRef={rootRef}
        side={side}
        turning={turning}
        reduced={reduced}
        start={start3d}
        shown={shown3d && !no3d}
        onReady={() => setStageReady(true)}
        onRewarm={() => {
          setStageReady(false);
          setShown3d(false);
        }}
        onUnavailable={() => setNo3d(true)}
      />
      <div className={`st-stage${turning ? " is-turning" : ""}`}>
        {/* ───────── 前側（改札の中） ───────── */}
        <section className={`st-face st-front${faceClass("front")}`} hidden={!showFront} inert={!frontLive || overlayOpenNow ? true : undefined} aria-label="改札の中">
          {/* 開いた最初の1画面は、まるごと駅の視界（2階の改札を通った先の手すりから、1階のホームと停まっている電車を見下ろす） */}
          <div
            className={`st-hero is-front${layered ? " is-layered" : ""}${an3Look ? ` is-boards${nige.map((n) => ` is-nige${n}`).join("")}` : miage ? " is-boards is-miage" : nara ? " is-boards is-nara" : ""}`}
            data-3d="hero-front"
            data-layout={layered ? "four" : undefined}
            ref={frontHeroRef}
            data-boards={an3Look ? tonari : undefined}
            data-auto={an3Look && auto ? "1" : undefined}
            data-miage={miage ? "1" : undefined}
            data-nara={nara ? narabe : undefined}
            data-3d-ahead={turnFix ? "" : undefined}
            data-tsuri={miage ? tsuri : undefined}
            data-iki={miage && iki !== 1 ? iki : undefined}
            data-fc-new={(layered ? lit4("fc") : fcArrived) ? "true" : "false"}
            data-youtube-new={(layered ? lit4("youtube") : ytArrived) ? "true" : "false"}
            data-media-new={layered ? (lit4("media") ? "true" : "false") : undefined}
            data-sns-new={layered ? (lit4("sns") ? "true" : "false") : undefined}
            data-fc-color={FC_PAINT}
            data-youtube-color={YT_PAINT}
            data-media-color={layered ? (nara ? NARA_MEDIA_PAINT : MEDIA_PAINT) : undefined}
            data-sns-color={layered ? (nara ? NARA_SNS_PAINT : SNS_PAINT) : undefined}
          >
          {flat && heroFrontArt}
          {!flat && flatFade && (
            <div className="st-flat-fade" aria-hidden="true">
              {heroFrontArt}
            </div>
          )}
          <header className="st-head">
            <h1 className="st-site">
              <CopyText c={SITE.name} />
            </h1>
            <p className="st-tagline">
              <CopyText c={SITE.tagline} />
            </p>
          </header>


          {/* 押せる物の並び（Tab の順）を、画面の真ん中の行き先表示 → 下の案内端末とうさぎ、にそろえる */}
          {nara ? (
            <NarabeLayer
              ref={naraFrontLayer}
              narabe={narabe}
              center={center}
              onCenter={setCenter}
              reduced={reduced}
              states={states4}
              cur={cur}
              now={now}
              quiet={overlayOpenNow || !!turning || side !== "front"}
              settled={no3d || (shown3d && !flatFade)}
              onHintDone={() => setHinted(true)}
              newSinceOf={newSinceOf}
              filter={filter}
              zentai={zentai}
              onOpen={(l) => setSheet({ type: "list", line: l })}
            />
          ) : an3Look ? (
            // 電車ごとの隣に立つ電光掲示板（電車の上の名札は出さない。名前・件数・印は掲示板の見出しにまとめる）
            <div className="st-plates ly-boards">
              {/* 読み上げで見出しを飛ぶ人が、掲示板の並びへ一気に行けるように（見えない見出し） */}
              <h2 className="st-visually-hidden">{LAYER.linesLabel}</h2>
              {/* 電車の先頭の車両の範囲の、見えない押せる所。押すとその電車の一覧が開く（キーボードと読み上げは隣の掲示板で同じ働き） */}
              {LINES4.map((l) => (
                <button key={`loco-${l}`} type="button" className="ly-loco" data-loco={l} tabIndex={-1} aria-hidden="true" onClick={() => setSheet({ type: "list", line: l })} />
              ))}
              {LINES4.map((l) => (
                <TrainBoard key={l} line={l} s={states4[l]} cur={cur} now={now} newSince={newSinceOf(l)} emptyText={emptyText} filter={filter} onOpen={() => setSheet({ type: "list", line: l })} zentai={zentai} nige={nige} reduced={reduced} rows={rowsOf(l)} />
              ))}
            </div>
          ) : miage ? (
            <MiageLayer
              heroRef={frontHeroRef}
              center={center}
              onCenter={(i) => {
                stopGo();
                setCenter(Math.max(0, Math.min(LINES4.length - 1, i)));
              }}
              tsuri={tsuri}
              mejirushi={mejirushi}
              waki={waki}
              reduced={reduced}
              states={states4}
              cur={cur}
              now={now}
              newSinceOf={newSinceOf}
              emptyText={emptyText}
              filter={filter}
              zentai={zentai}
              onOpen={(l) => setSheet({ type: "list", line: l })}
            />
          ) : layered ? (
            <div className="st-plates">
              {LINES4.map((l) => (
                <TrainPlate4 key={l} line={l} anchor={`train-${l}`} s={states4[l]} filter={filter} onOpen={() => setSheet({ type: "list", line: l })} />
              ))}
            </div>
          ) : (
          <div className="st-plates">
            <TrainPlate anchor="train-fc" name={UI.boardFc} isNew={fcArrived} color="var(--st-mint)" onOpen={() => setSheet({ type: "list", line: "fc" })} />
            <TrainPlate anchor="train-youtube" name={UI.boardYoutube} isNew={ytArrived} color="var(--st-peach)" onOpen={() => setSheet({ type: "list", line: "youtube" })} />
            {(["tv", "radio", "magazine", "ameblo"] as const).map((k) => (
              <div key={k} className="st-plate is-cons" data-3d-anchor={`cons-${k}`} role="group" aria-label={`${UI.lines[k]}（${UI.underConstruction}）`}>
                <span className="st-plate-name" aria-hidden="true">{UI.lines[k]}</span>
                <span className="st-plate-state" aria-hidden="true">{UI.underConstruction}</span>
              </div>
            ))}
          </div>
          )}
          <div className="st-concourse" data-3d-off={turning ? "" : undefined}>
            <RabbitLane
              lines={frontLines}
              onGo={onGuide}
              onTurn={() => turn("back")}
              turnLabel={an34 ? LAYER.rabbitBack : UI.turnBack}
              reduced={reduced}
              active={side === "front" && !turning}
              breaks={nara ? GUIDE_BREAKS : undefined}
              stayOn={nara && narabe === 1 && !hinted ? "swipe" : undefined}
              say={say}
              keep={KEEP_FRONT}
              rabbitRef={frontRabbit}
              aside={layered ? <div className="ly-aside">{kioskBtn}{turnChip}</div> : kioskBtn}
            >
            </RabbitLane>
          </div>
          </div>

          {!layered && (
          <div className="st-below">
          {nameTabs}

          <div className="st-platforms">
            <Board
              id="board-fc"
              line="fc"
              title={UI.boardFc}
              fc={cur.fc}
              rows={rows}
              now={now}
              newSince={newSince}
              status={fcStatus}
              emptyText={emptyText}
              onOpenAll={() => setSheet({ type: "list", line: "fc" })}
              goTo="/fc-ticket"
              goLabel={UI.homeFc}
            />
            <Board
              id="board-youtube"
              line="youtube"
              title={UI.boardYoutube}
              videos={cur.videos}
              rows={rows}
              now={now}
              newSince={newSince}
              status={ytStatus}
              emptyText={emptyText}
              onOpenAll={() => setSheet({ type: "list", line: "youtube" })}
              goTo="/youtube"
              goLabel={UI.homeYoutube}
            />
          </div>
          <p className="st-unofficial is-front">{UI.unofficial}</p>
          </div>
          )}
        </section>

        {/* ───────── 後ろ側（改札の外） ───────── */}
        <section className={`st-face st-back${faceClass("back")}`} hidden={!showBack} inert={!backLive || overlayOpenNow ? true : undefined} aria-label="改札の外">
          {/* 振り向いた最初の1画面は、店が横一列に並ぶ駅の視界 */}
          <div ref={backHeroRef} className={`st-hero is-back${omise ? ` is-mise is-omise is-omise-${omise}` : an34 ? ` is-mise is-mise-${mise}` : ""}`} data-3d={omise ? "mise-back" : "hero-back"} data-shop-colors={SHOPS.map((s) => s.paint).join(",")} data-mise={an34 && !omise ? mise : undefined} data-omise={omise || undefined}>
            {omise !== 0 && flat && (showBack || backArtIdle) && <MiseArt shots={backSeen} omise={omise} />}
            {omise === 3 && flat && (showBack || backArtIdle) && <WaterArt />}
            {omise !== 0 && (
              <MiseLayer ref={omiseLayer} omise={omise} reduced={reduced} quiet={overlayOpenNow || !!turning || side !== "back"} newsMark={newsMark} newsAria={newsAria} papers={PAPERS} onEnter={openPage} onMove={stopGo} onBoard={() => setSheet({ type: "back", tab: "bulletin" })} />
            )}
            {!omise && flat && (showBack || backArtIdle) && <HeroBackArt colors={SHOPS.map((s) => s.paint)} mise={an34 ? mise : 0} shots={backSeen ? SHOPS.map((s) => SHOP_SHOTS[s.key] ?? "") : null} />}
            <div className="st-concourse is-back" data-3d-off={turning ? "" : undefined}>
              <RabbitLane
                lines={backLines}
                onGo={onGuide}
                onTurn={() => turn("front")}
                turnLabel={an34 ? LAYER.rabbitFront : layered ? LAYER.turnFront : UI.turnFront}
                reduced={reduced}
                active={side === "back" && !turning}
                breaks={nara ? GUIDE_BREAKS : undefined}
                say={say}
                keep={KEEP_BACK}
                rabbitRef={backRabbit}
                aside={
                  an34 ? (
                    // 前側の「後ろ」の札と同じ形・同じ場所の、前側へ戻る札
                    <div className="ly-aside">
                      <button type="button" className="ly-turnchip is-front" onClick={() => turn("front")} aria-label={LAYER.turnChipFrontAria(LINES4.length)}>
                        <span className="ly-turnchip-top">
                          <CopyText c={LAYER.turnChipFront} className="ly-turnchip-label" />
                        </span>
                        <span className="ly-turnchip-state">{LAYER.turnChipFrontState(LINES4.length)}</span>
                      </button>
                    </div>
                  ) : layered ? (
                    // 試作: 店の一覧と掲示板は店の下でなく、改札の外の壁際の板。押すと重なって開く
                    <button type="button" className="st-kioskbtn ly-bulletinbtn" onClick={() => setSheet({ type: "back", tab: "bulletin" })} aria-label={LAYER.backBoardAria(SHOPS.length, PAPERS)}>
                      <span className="ly-bulletin-art" aria-hidden="true" />
                      <span className="st-kiosk-label" aria-hidden="true">
                        <CopyText c={LAYER.backBoard} />
                      </span>
                      <span className="st-kiosk-state" aria-hidden="true">{LAYER.backBoardState(SHOPS.length, PAPERS)}</span>
                    </button>
                  ) : undefined
                }
              />
            </div>
            {an34 &&
              !omise &&
              (mise === 2 ? (
                // 店の並びの端に、店1軒分の掲示板。貼り紙1枚1枚は押せる大きさが取れないので、掲示板全体を押すと貼り紙の窓が開く
                <button type="button" className="ly-backboard is-m2" data-back-board="2" onClick={() => setSheet({ type: "back", tab: "bulletin" })} aria-label={`${LAYER.backBoardOpenAria(PAPERS)}${newsAria}`}>
                  <span className="ly-backboard-h" aria-hidden="true">{UI.bulletinTitle}</span>
                  {newsMark}
                  <span className="ly-bmini" aria-hidden="true">
                    {Array.from({ length: PAPERS + 1 }, (_, i) => (
                      <span key={i} />
                    ))}
                  </span>
                </button>
              ) : (
                <section className={`ly-backboard is-m${mise}`} data-back-board={mise} aria-labelledby="ly-bb-h">
                  <h2 className="ly-backboard-h" id="ly-bb-h">
                    {UI.bulletinTitle}
                    {newsMark}
                    {newsText && <span className="st-visually-hidden">{newsText}</span>}
                  </h2>
                  <ul className="ly-bpapers">{papersOf("ly-bpaper")}</ul>
                  {/* 非公式の断り。アイコンの権利表示は「機械で集めた情報について」の窓の終わりに置く */}
                  <p className="ly-bfoot">{ph(UI.unofficial)}</p>
                </section>
              ))}
            {!omise && <ul className="st-plates is-shops" aria-label={UI.shopsTitle}>
              {SHOPS.map((s, i) => {
                const label = (s.nameParts ?? [s.name]).map((part, j) => (
                  <Fragment key={j}>
                    {j > 0 && <wbr />}
                    {part}
                  </Fragment>
                ));
                const cls = `st-plate is-shop${i % 2 ? " is-low" : ""}`;
                const aria = s.fullName ? `${s.fullName}（${s.name}）` : undefined;
                return (
                  <li key={s.key} className="st-plate-li">
                    {s.external ? (
                      <a className={cls} href={s.to} data-3d-anchor={`shop-${i}`} aria-label={aria}>
                        <span className="st-plate-name">{label}</span>
                      </a>
                    ) : (
                      <Link className={cls} to={s.to} data-3d-anchor={`shop-${i}`}>
                        <span className="st-plate-name">{label}</span>
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>}
          </div>

          {!layered && (
          <div className="st-below">
          <section className="st-shops" id="shops" aria-labelledby="st-shops-h">
            <h2 className="st-h2" id="st-shops-h">
              {UI.shopsTitle}
            </h2>
            {shopGrid}
          </section>

          <section className="st-bulletin" id="bulletin" aria-labelledby="st-bulletin-h">
            <h2 className="st-h2" id="st-bulletin-h">
              {UI.bulletinTitle}
            </h2>
            {bulletinPapers}
          </section>
          </div>
          )}
        </section>
      </div>

      {turning && !reduced && (
        <div ref={hopRef} className="st-hop" aria-hidden="true" data-3d="rabbit" data-facing={hopFacing} data-walking="false" data-hop="true">
          {flat ? <Rabbit facing={hopFacing} walking={false} /> : <span className="st-rabbit-space" />}
        </div>
      )}

      {sheet?.type === "list" && layered && (
        <Sheet
          title={LINE_NAME[sheet.line]}
          labelId="st-sheet-list"
          onClose={() => setSheet(null)}
          closerRef={sheetCloser}
          className={`ly-sheet${an34 ? " is-an3" : ""}`}
          layered
          notice={sheetNotice}
          headExtra={
            // 道具への入口は見出しの横（窓を開いた時の履歴の1段を置き換えて移る。戻るで駅の窓の跡に止まらない）
            sheet.line === "fc" || sheet.line === "youtube" ? (
              <Link className="ly-head-go" onClick={go(sheet.line === "fc" ? "/fc-ticket" : "/youtube")} to={sheet.line === "fc" ? "/fc-ticket" : "/youtube"}>
                {an34 ? ph(sheet.line === "fc" ? UI.homeFc : UI.homeYoutube) : sheet.line === "fc" ? UI.homeFc : UI.homeYoutube}
                <span aria-hidden="true"> →</span>
              </Link>
            ) : undefined
          }
        >
          <LineTabs current={sheet.line} states={states4} onPick={(l) => {
              setSheet({ type: "list", line: l });
              // ?an=5: 窓の中で電車を替えたら、景色の中央もその電車にしておく
              if (nara) setCenter(LINES4.indexOf(l));
            }} idPrefix="ly-sheet" filter={filter} autoFocus zentai={an34 ? zentai : 0} an3={an34} tellState={!!nara} />
          {/* 一覧の枠はキーボードでも止まれる（行に押せる物が無いメディアと SNS でも、矢印・PageDown で下まで読めるように） */}
          <div id="ly-sheet-panel" role="tabpanel" tabIndex={0} aria-labelledby={`ly-sheet-tab-${sheet.line}`} className="ly-panel">
            <LoadedNote key={sheet.line} name={LINE_NAME[sheet.line]} s={states4[sheet.line]} />
            <LineHint line={sheet.line} feed={feed} loading={feedStatus === "loading" || (held && sheet.line === "fc")} fcLost={fcLost} />
            {held && sheet.line === "fc" && <LateTickets status={feedStatus} down={feed?.source.hp === "stale"} name={memberName} count={cur.fc.filter((f) => f.official).length} onShow={() => setHeld(false)} />}
            {nameTabs && <div className="ly-nametabs">{nameTabs}</div>}
            {(() => {
              const l = sheet.line;
              const st = states4[l];
              if (st.status === "loading") return <p className="st-sheet-msg">{nara ? LAYER.sideLoading : UI.boardLoading}</p>;
              if (st.status === "error") 
                return feed && (l === "media" || l === "sns") && feed.down[l] ? (
                  <>
                    <p className="st-sheet-msg">{LAYER.sourceDown}</p>
                    {l === "media" && (
                      <p className="ly-accounts">
                        <a href="https://helloproject.com/schedule/" target="_blank" rel="noopener noreferrer">{LAYER.goSchedule}</a>
                      </p>
                    )}
                  </>
                ) : (
                  <p className="st-sheet-msg">{LAYER.boardError}</p>
                );
              if (l === "fc" && held && !cur.fc.some((f) => !f.official)) return <p className="st-sheet-msg">{LAYER.noDeadlineYet(memberName)}</p>;
              if (st.count === 0) return <p className="st-sheet-msg">{feed?.stopped[l] ? LAYER.lineStopped : l === "sns" && feed?.source.blog === "stopped" ? snsEmpty : emptyText}</p>;
              if (l === "fc" || l === "youtube") return <FullList line={l} fc={held ? cur.fc.filter((f) => !f.official) : cur.fc} videos={cur.videos} now={now} newSince={newSinceOf(l)} kariFirstOnly soonMark={an34} />;
              return <MiniList line={l} items={l === "media" ? cur.media : cur.sns} newSince={newSinceOf(l)} group={tab.group} />;
            })()}
            {sheet.line === "sns" && feed && <AccountList accounts={feed.accounts} group={tab.group ?? null} name={memberName} disclaimer={states4.sns.status !== "ok" || states4.sns.count === 0} />}
            <p className="ly-unofficial">{UI.unofficial}</p>
          </div>
        </Sheet>
      )}
      {sheet?.type === "back" && (
        <Sheet title={sheet.tab === "shops" ? UI.shopsTitle : UI.bulletinTitle} labelId="st-sheet-back" notice={sheetNotice} onClose={() => setSheet(null)} closerRef={sheetCloser} className="is-fit ly-sheet" layered>
          <KeyTabs
            items={(["shops", "bulletin"] as const).map((k) => {
              const n = k === "shops" ? SHOPS.length : PAPERS;
              const name = k === "shops" ? UI.shopsTitle : UI.bulletinTitle;
              return { key: k, name, aria: `${name}（${n}${k === "shops" ? "軒" : an34 ? LAYER.paperUnit : UI.countUnit}）`, sub: <span className="ly-count">{n}</span> };
            })}
            current={sheet.tab}
            onPick={(k) => setSheet({ type: "back", tab: k })}
            idPrefix="ly-back"
            label={LAYER.backTabsLabel}
            className="is-two"
            autoFocus
          />
          <div className="ly-stack">
            <div key={sheet.tab} id="ly-back-panel" role="tabpanel" tabIndex={0} aria-labelledby={`ly-back-tab-${sheet.tab}`} className="ly-panel">
              {backPanel(sheet.tab)}
            </div>
            {/* もう一方の札の中身。高さを取るためだけに敷く（見えない・読み上げない・選べない） */}
            <div className="ly-under" aria-hidden="true">
              {backPanel(sheet.tab === "shops" ? "bulletin" : "shops")}
            </div>
          </div>
        </Sheet>
      )}
      {sheet?.type === "list" && !layered && (sheet.line === "fc" || sheet.line === "youtube") && (
        <Sheet title={sheet.line === "fc" ? UI.boardFc : UI.boardYoutube} labelId="st-sheet-list" onClose={() => setSheet(null)} closerRef={sheetCloser}>
          {tab.kind !== "all" && <p className="st-sheet-sub">{tab.kind === "group" ? `${tab.group} ${UI.groupAll}` : tab.label}</p>}
          {(() => {
            // 電車はいつでも押せるので、読み込み中・失敗・0件の時は発車案内と同じ文を窓にも出す
            const st = sheet.line === "fc" ? fcStatus : ytStatus;
            const n = sheet.line === "fc" ? cur.fc.length : cur.videos.length;
            if (st === "loading") return <p className="st-sheet-msg">{UI.boardLoading}</p>;
            if (st === "error") return <p className="st-sheet-msg">{UI.boardError}</p>;
            if (n === 0) return <p className="st-sheet-msg">{emptyText}</p>;
            return <FullList line={sheet.line as LineKey} fc={cur.fc} videos={cur.videos} now={now} newSince={newSince} />;
          })()}
          {/* 窓を開いた時の履歴の1段を置き換えて移る（戻るで駅の窓の跡に止まらない） */}
          <Link className="st-board-go is-sheet" onClick={go(sheet.line === "fc" ? "/fc-ticket" : "/youtube")} to={sheet.line === "fc" ? "/fc-ticket" : "/youtube"}>
            {sheet.line === "fc" ? UI.homeFc : UI.homeYoutube} <span aria-hidden="true">→</span>
          </Link>
        </Sheet>
      )}
      {sheet?.type === "kiosk" && (
        <Sheet title={UI.kioskTitle} labelId="st-sheet-kiosk" onClose={() => setSheet(null)} closerRef={sheetCloser} layered={layered}>
          <KioskPicker groups={groups} membersOf={(g) => activeMembersOf(members, g)} current={oshi} onPick={pickOshi} onClear={clearOshi} />
        </Sheet>
      )}
      {sheet?.type === "about-data" && (
        <Sheet title={<CopyText c={DISCLAIMER_LONG.title} />} labelId="st-sheet-about" onClose={() => setSheet(null)} closerRef={sheetCloser} layered={layered}>
          <div className="st-about">
            {DISCLAIMER_LONG.body(!!feed && feed.source.blog !== "stopped").map((p, i) => (
              <p key={i}>
                <CopyText c={p} />
              </p>
            ))}
            {/* ?an=3: お店側の景色の掲示板に載せきれないアイコンの権利表示は、この窓の終わりに置く（今の形は掲示板の下） */}
            {an34 && (
              <p className="st-credit is-about">
                <IconCredit label="Icons" material />
              </p>
            )}
          </div>
        </Sheet>
      )}
      {contactOpen && <ContactWithBack onClose={closeContact} layered={layered} />}
    </div>
    </No3dContext.Provider>
  );
}
