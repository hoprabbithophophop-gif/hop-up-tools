import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import UpfcDummyPreview from "./UpfcDummyPreview";
import FavoritePicker, { type Favorites } from "./FavoritePicker";
import MemberFilterInput from "./MemberFilterInput";
import { OG_MEMBERS, OG_GROUP_LABEL } from "@/data/ogMembers";
import { eventGroupKey, dedupeEventTwins, eventTwinKey } from "@/lib/eventGrouping";
import { loadVenueGeo, geoForLocation, mapSearchUrl } from "@/lib/venueGeo";
import { getSupabase } from "../../lib/supabase";
import { usePageReady } from "../../lib/pageReady";
import {
  generateIcs,
  downloadIcs,
  generateGoogleCalendarUrl,
  generateYahooCalendarUrl,
  generateSubscriptionSlug,
  cleanFcTitle,
  type IcsEvent,
} from "../../lib/ics";
import type { EventLeadSetting, RetentionMode } from "../../lib/icsCore";
import {
  deleteSubscriptionIcs,
  restoreSubscription,
  subscriptionUrls,
  type SubscriptionUrls,
} from "../../lib/icsSubscription";
import {
  readInputs,
  readEventLead,
  readEventLeadOverrides,
  writeSlug,
  writeRetention,
  writeIncludedIds,
  readDismissedIds,
  writeDismissedIds,
  readIncludedIds,
  onInputsChanged,
  readWatchAddedIds,
  writeWatchAddedIds,
  writeEventLead,
  writeEventLeadOverrides,
  clearPublished,
  applyRestoredSubscription,
  reloadAfterRestore,
  DEFAULT_EVENT_LEAD,
} from "./subscriptionStore";
import { exportBackup, parseBackup, replaceWithBackup } from "./backup";
import { useSubscriptionSaver, type SubscriptionSaver } from "./useSubscriptionSaver";
import {
  parseUpfcText,
  matchApplications,
  type ParsedApplication,
  type FcNewsRow,
  type MatchResult,
  LATER_ROUND_RE,
} from "../../lib/parseUpfcText";
import { type OtherLayout, isOtherDeadline, upcomingOthers } from "./otherDeadlines";
import { mihonLayout, buildMihonRows, pickMihonMarks } from "./mihon";
import { Kasane, FoldButton, kasaneConfig, keepPreviewParams, previousVisit, isFresh, NEAR_MS, type KasaneConfig, type KasaneCard, type KasaneGo } from "./kasane";

// ─── 型定義 ───────────────────────────────────────────────

interface Deadline {
  id: string;
  news_uid: string;
  type: string;
  label: string;
  deadline_at: string;
  location?: string | null;
  open_at?: string | null; // 公演(type=event)の開場時刻。通知・カレンダー開始を開場着基準にする
  created_at?: string;
  fc_news: { title: string; detail_url: string; category: string };
}

// 公演の予定メモに入れる開場・開演の行（開場が取れている公演のみ）
function doorsLine(dl: Deadline): string {
  if (dl.type !== "event" || !dl.open_at) return "";
  const fmt = (d: Date) => d.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
  return "\n開場 " + fmt(new Date(dl.open_at)) + " / 開演 " + fmt(new Date(dl.deadline_at));
}

interface ElineupGoodsRow {
  product_url: string;
  product_name: string;
  event_name: string | null;
  sale_end_at: string | null;
}

// e-LineUPグッズを「イベント＋締切」単位でまとめ、締切パイプライン(Deadline)に乗せる形へ変換。
// 同一イベントの複数商品は同じ受付締切なので1件に集約する。
// fc_deadlines.id はUUID。購読の注文票にはUUIDの行だけを載せる（疑似的な行を除くため）
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 締切データを「全件」取り寄せる。
 *
 * 以前は1回の取得で上限500件だったため、対象が540件に増えた時点で先の40件が
 * 画面から静かに消えていた（黙って欠ける＝このツールで一番やってはいけない壊れ方）。
 * 件数がどれだけ増えても漏れないよう、返ってこなくなるまで繰り返し取り寄せる。
 * サーバー側にも1回あたりの上限があるため、上限を上げるだけでは同じ問題が再発しうる。
 */
const DEADLINE_PAGE_SIZE = 1000;
const DEADLINE_MAX_PAGES = 20; // 万一終わらないときの安全弁（= 最大2万件）

async function fetchAllDeadlines(sb: ReturnType<typeof getSupabase>): Promise<Deadline[]> {
  const since = new Date(Date.now() - 60 * 86400000).toISOString();
  const rows: Deadline[] = [];
  let total: number | null = null;
  // 進める幅は「届いた件数」。Supabase の上限（Max rows）が1000より小さくても大きくても正しく回る（2026-09-19 監査）
  for (let from = 0, page = 0; page < DEADLINE_MAX_PAGES; page++) {
    const { data, error, count } = await sb
      .from("fc_deadlines")
      .select("*, fc_news(title, detail_url, category)", { count: "exact" })
      .gte("deadline_at", since)
      .order("deadline_at", { ascending: true })
      .order("id", { ascending: true }) // 同時刻の並びを固定して取りこぼし・重複を防ぐ
      .range(from, from + DEADLINE_PAGE_SIZE - 1);
    if (error || count == null) throw new Error("fetch failed");
    total = count;
    const batch = (data as Deadline[]) ?? [];
    rows.push(...batch);
    from += batch.length;
    if (rows.length >= total || batch.length === 0) break;
  }
  // 届いた数とデータベースの件数が食い違えば、静かに欠けた画面を出さず「取得に失敗」へ倒す
  if (total == null || rows.length !== total) throw new Error("row count mismatch");
  return rows;
}

// 記事は増える一方で消えないので、1000件ずつ順に取り切る（1000件を超えた日に画面ごと止まらないように。2026-09-19 監査）
async function fetchAllNews(sb: ReturnType<typeof getSupabase>): Promise<FcNewsRow[]> {
  const PAGE = 1000;
  const rows: FcNewsRow[] = [];
  let total: number | null = null;
  for (let from = 0, pages = 0; pages < 20; pages++) {
    const res = await sb
      .from("fc_news")
      .select("uid, title, category, detail_url", { count: "exact" })
      .order("uid", { ascending: true })
      .range(from, from + PAGE - 1);
    if (res.error || res.count == null) throw new Error("fetch failed");
    total = res.count;
    const got = (res.data ?? []) as FcNewsRow[];
    rows.push(...got);
    from += got.length;
    if (rows.length >= total || got.length === 0) break;
  }
  if (total == null || rows.length !== total) throw new Error("row count mismatch");
  return rows;
}

function buildGoodsDeadlines(rows: ElineupGoodsRow[]): Deadline[] {
  const byKey = new Map<string, { ev: string; saleEnd: string; url: string }>();
  for (const r of rows) {
    if (!r.sale_end_at) continue;
    const ev = (r.event_name || r.product_name || "グッズ").trim();
    const key = ev + "|" + r.sale_end_at;
    if (!byKey.has(key)) byKey.set(key, { ev, saleEnd: r.sale_end_at, url: r.product_url });
  }
  return [...byKey.entries()].map(([key, g]) => ({
    id: "goods:" + key,
    news_uid: "goods:" + g.ev,
    type: "goods_sale_end",
    label: "グッズ締切",
    deadline_at: g.saleEnd,
    fc_news: { title: g.ev + " グッズ", detail_url: g.url, category: "グッズ" },
  }));
}

// UPFC記事タイトル / e-LineUPイベント名を突き合わせ用キーに正規化する。
// UPFC「アンジュルム 長野桃羽…2026オリジナルグッズ公開！」と
// e-LineUP「アンジュルム 長野桃羽…2026」を一致させるため、グッズ告知の接尾辞・装飾・空白・
// 引用符の表記揺れ（'26 / ’26）を全部落としてから比較する。
function normGoodsKey(s: string): string {
  return s
    .replace(/オリジナルグッズ公開|グッズ公開|オリジナルグッズ|のお知らせ|グッズ/g, "")
    .replace(/[’'＇`]/g, "")
    .replace(/[！!]/g, "")
    .replace(/[　\s]+/g, "")
    .trim();
}

// 1グッズ販売期間（通販開始=UPFC, 受付締切=e-LineUP）。ガントの独立行になる。
interface GoodsPeriod {
  id: string;        // tooltip識別用（"goodsperiod:" + key）
  label: string;     // イベント名
  start: Date | null; // 通販開始（UPFC）。未ペアなら null
  end: Date;         // 受付締切（e-LineUP）
  url: string;       // e-LineUP商品ページ
}

// e-LineUP締切(goods_sale_end)とUPFC通販開始(goods_sale_start)をイベント名で突き合わせ、
// 開始も締切も揃った「販売期間」だけを返す（開始が無いものはガントに出さず一覧側に任せる）。
function buildGoodsPeriods(deadlines: Deadline[]): GoodsPeriod[] {
  const startByKey = new Map<string, Date>();
  for (const dl of deadlines) {
    if (dl.type === "goods_sale_start") {
      startByKey.set(normGoodsKey(dl.fc_news.title), new Date(dl.deadline_at));
    }
  }
  const periods: GoodsPeriod[] = [];
  for (const dl of deadlines) {
    if (dl.type !== "goods_sale_end") continue;
    const key = normGoodsKey(dl.fc_news.title);
    let start = startByKey.get(key) ?? null;
    if (!start && key) {
      // 完全一致しなければ片方がもう片方を含む関係で照合（地域付き等の揺れ吸収）
      for (const [k, v] of startByKey) {
        if (k && (k.includes(key) || key.includes(k))) { start = v; break; }
      }
    }
    if (!start) continue; // 開始が分からない＝期間バーにできない
    // 月次まとめ通販（「○月通販公開！」）はタイトルが長いので「N月通販」に整える
    let label = dl.fc_news.title.replace(/\s*グッズ$/, "");
    const monthly = label.match(/(\d+)\s*月通販/);
    if (monthly) label = monthly[1] + "月通販";
    periods.push({
      id: "goodsperiod:" + key,
      label,
      start,
      end: new Date(dl.deadline_at),
      url: dl.fc_news.detail_url,
    });
  }
  return periods;
}

// input に Result を統合（締切確認）。旧 "result" は input にエイリアス。
type Tab = "input" | "calendar" | "subscribe";

interface GanttPeriod {
  newsUid: string;
  start: Date;
  end: Date;
  type: "apply" | "payment" | "sale";
  color: string;
  kind: "applied" | "watchlist" | "other";
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() &&
         a.getMonth() === b.getMonth() &&
         a.getDate() === b.getDate();
}

// BEYOOOOONDS のサブユニット込みグループ定義
const GROUP_KEYS: { key: string; label: string; subKeys?: string[] }[] = [
  { key: "モーニング娘", label: "モーニング娘。'26" },
  { key: "アンジュルム", label: "アンジュルム" },
  { key: "Juice=Juice", label: "Juice=Juice" },
  { key: "つばきファクトリー", label: "つばきファクトリー" },
  // BEYOOOOONDS を選ぶとサブユニット記事も一緒に表示
  { key: "BEYOOOOONDS", label: "BEYOOOOONDS", subKeys: ["CHICA#TETSU", "雨ノ森 川海", "SeasoningS"] },
  { key: "CHICA#TETSU", label: "CHICA#TETSU" },
  { key: "雨ノ森 川海", label: "雨ノ森 川海" },
  { key: "SeasoningS", label: "SeasoningS" },
  { key: "OCHA NORMA", label: "OCHA NORMA" },
  { key: "ロージークロニクル", label: "ロージークロニクル" },
  { key: "ハロプロ研修生", label: "ハロプロ研修生" },
];

function titleMatchesGroup(title: string, g: { key: string; subKeys?: string[] }): boolean {
  return title.includes(g.key) || (g.subKeys ?? []).some((sk) => title.includes(sk));
}

const MONTH_EN = [
  "JAN.", "FEB.", "MAR.", "APR.", "MAY.", "JUN.",
  "JUL.", "AUG.", "SEP.", "OCT.", "NOV.", "DEC.",
];

const TYPE_LABEL_EN: Record<string, string> = {
  apply_start: "Entry Start",
  apply_end:   "Entry Deadline",
  result:      "Lottery Result",
  payment:     "Payment Due",
  sale_start:  "Sale Start",
  sale_end:    "Sale End",
  other:       "Other",
};

// ─── メインコンポーネント ──────────────────────────────────

export default function FcTicketPage() {
  useEffect(() => { document.title = "FC 締切リマインダー | hop-up-tools"; }, []);
  const [mihon] = useState(mihonLayout);
  const [kasane] = useState(kasaneConfig);

  // タブをURL(?tab=)に反映して履歴に積む → ブラウザの戻る/進むでタブ移動できる
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: Tab = (() => {
    const t = searchParams.get("tab");
    if (t === "input" || t === "result") return "input"; // Result は input に統合（旧URL互換）
    if (t === "subscribe") return "subscribe";
    return "calendar";
  })();
  const setTab = (t: Tab) => {
    const keep = keepPreviewParams(searchParams);
    setSearchParams(t === "calendar" ? keep : { ...keep, tab: t });
  };
  const [pasteText, setPasteText] = useState<string>(() => {
    try { return localStorage.getItem("fc-input-text") ?? ""; }
    catch { return ""; }
  });
  const [allNews, setAllNews] = useState<FcNewsRow[]>([]);
  const [allDeadlines, setAllDeadlines] = useState<Deadline[]>([]);
  const [matchResults, setMatchResults] = useState<MatchResult[]>([]);
  // 締切確認タブ: 解析後は入力欄を畳んで結果に集中（再入力バーで開き直せる）
  const [inputCollapsed, setInputCollapsed] = useState(true);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  usePageReady(!loading);
  const [watchlist, setWatchlistState] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("fc-watchlist") ?? "[]"); }
    catch { return []; }
  });
  const [applied, setAppliedState] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("fc-applied") ?? "[]"); }
    catch { return []; }
  });
  const [paid, setPaidState] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("fc-paid") ?? "[]"); }
    catch { return []; }
  });

  const matchedUids = new Set(matchResults.flatMap((r) => r.matched.map((m) => m.uid)));

  function setWatchlist(uids: string[]) {
    // 「気になる」を外したら、気になるで同期に入れた予定をまとめて外す（自分で入れた物・推しや貼り付けで入った物は残す）。
    // 外した記録には入れない＝また気になるにすれば戻る（2026-09-29 Hop 決定）
    const removed = new Set(watchlist.filter((u) => !uids.includes(u)));
    if (removed.size > 0) {
      const watchAdded = readWatchAddedIds();
      // 同期の最初の選択で入った分（気になるで入れた記録に無い物）も、他の理由が無ければ外す（2026-09-29 Hop 決定）。
      // 他の理由＝貼り付けに当たる・推しに当たる・申込済み・入金済み
      // 読み方は同期画面と同じ（欄が無い古い形でも空として扱い、途中で止まらないように）
      const favorites: Favorites = (() => {
        try {
          const v = JSON.parse(localStorage.getItem("fc-sub-favorites") ?? "null");
          return { members: v?.members ?? [], groups: v?.groups ?? [] };
        } catch { return { members: [], groups: [] }; }
      })();
      const includedNow = new Set(readIncludedIds());
      const otherReason = (d: Deadline) =>
        matchedUids.has(d.news_uid) || applied.includes(d.news_uid) || paid.includes(d.news_uid) ||
        (!favoritesAreEmpty(favorites) && titleMatchesFavorites(d.fc_news.title, favorites));
      const drop = allDeadlines
        .filter((d) => removed.has(d.news_uid) && (watchAdded.has(d.id) || (includedNow.has(d.id) && !otherReason(d))))
        .map((d) => d.id);
      if (drop.length > 0) {
        for (const id of drop) watchAdded.delete(id);
        writeWatchAddedIds(watchAdded);
        const inc = new Set(readIncludedIds());
        for (const id of drop) inc.delete(id);
        writeIncludedIds(inc);
      }
    }
    setWatchlistState(uids);
    localStorage.setItem("fc-watchlist", JSON.stringify(uids));
  }
  function setApplied(uids: string[]) {
    setAppliedState(uids);
    localStorage.setItem("fc-applied", JSON.stringify(uids));
  }
  function setPaid(uids: string[]) {
    setPaidState(uids);
    localStorage.setItem("fc-paid", JSON.stringify(uids));
  }

  // 同期（カレンダー購読）の保存の係。どの画面を開いていても働くよう、常に動いているここで1回だけ呼ぶ。
  // 同期画面の中に置くと、カレンダー画面で付けた「入金済み」が届かない（実際に起きた不具合）。
  // 公式記事の一覧が届き、保存済みの貼り付けの判定まで済んだか。済む前に送ると、
  // 貼り付けから判定した当選・入金済みが抜けた設定がサーバーに残りうる（2026-09-28 監査）
  const [syncReady, setSyncReady] = useState(false);
  const saver = useSubscriptionSaver(matchResults, paid, syncReady, watchlist);

  // 同期の今の状態（同期用URLがあるか・どの予定が同期に入っているか）。設定が書き換わるたびに読み直す
  const [syncInputs, setSyncInputs] = useState(() => readInputs());
  useEffect(() => onInputsChanged(() => setSyncInputs(readInputs())), []);
  const syncState = useMemo<SyncState>(() => {
    const included = new Set(syncInputs.includedIds);
    const includedTwinKeys = new Set(allDeadlines.filter((d) => d.type === "event" && included.has(d.id)).map(eventTwinKey));
    return { hasSlug: !!syncInputs.slug, included, includedTwinKeys };
  }, [syncInputs, allDeadlines]);

  // 同期済みなら、「気になる」にした公演のこれからの締切を同期に入れる（2026-09-29 Hop 決定）。
  // どの画面を開いていても働くよう、ここで持つ。自分で外した予定は戻さない。複数回公演の回は自分で選ぶ。
  // 入れた予定は記録しておき、気になるを外した時にまとめて外す（setWatchlist）
  useEffect(() => {
    if (!syncReady || !syncInputs.slug || allDeadlines.length === 0) return;
    const now = new Date();
    const watch = new Set(watchlist);
    const included = new Set(readIncludedIds());
    const dismissed = readDismissedIds();
    const appliedS = new Set(applied);
    const paidS = new Set(paid);
    const multiGroups = multiShowGroupKeys(allDeadlines);
    const toAdd: string[] = [];
    for (const dl of allDeadlines) {
      if (!watch.has(dl.news_uid) || !UUID_RE.test(dl.id)) continue;
      if (new Date(dl.deadline_at) < now) continue;
      if (!SUBSCRIPTION_TYPES_TO_SUBSCRIBE.includes(dl.type)) continue;
      if (included.has(dl.id) || dismissed.has(dl.id)) continue;
      if (dl.type === "event" && multiGroups.has(eventGroupKey(dl.fc_news.title))) continue;
      if (dl.type === "apply_end" && (appliedS.has(dl.news_uid) || paidS.has(dl.news_uid))) continue;
      if (dl.type === "payment" && paidS.has(dl.news_uid)) continue;
      toAdd.push(dl.id);
    }
    if (toAdd.length === 0) return;
    const watchAdded = readWatchAddedIds();
    for (const id of toAdd) watchAdded.add(id);
    writeWatchAddedIds(watchAdded);
    writeIncludedIds(new Set([...included, ...toAdd])); // 合図が出て、保存の係が送信する
  }, [watchlist, allDeadlines, syncReady, syncInputs.slug, applied, paid]);

  // Supabase から全データを取得
  useEffect(() => {
    const sb = getSupabase();
    Promise.all([
      fetchAllNews(sb),
      fetchAllDeadlines(sb),
      sb
        .from("elineup_goods")
        .select("product_url, product_name, event_name, sale_end_at")
        .not("sale_end_at", "is", null)
        .gte("sale_end_at", new Date(Date.now() - 7 * 86400000).toISOString()),
      // 会場名→座標の辞書（カレンダー予定の地図タップ用）。描画前に揃えておく
      loadVenueGeo(sb),
    ]).then(([newsRows, deadlines, goodsRes]) => {
      const sample = mihon || kasane ? buildMihonRows(deadlines, new Date()) : [];
      setAllNews(newsRows);
      const goodsDeadlines = buildGoodsDeadlines((goodsRes.data as ElineupGoodsRow[]) ?? []);
      setAllDeadlines([...deadlines, ...sample, ...goodsDeadlines]);
      setLoading(false);
    }).catch(() => {
      setFetchError(true);
      setLoading(false);
    });
  }, [mihon, kasane]);

  // allNews ロード完了後、保存済み入力テキストがあれば自動パース
  useEffect(() => {
    if (allNews.length === 0) return;
    if (pasteText.trim()) setMatchResults(matchApplications(parseUpfcText(pasteText), allNews));
    setSyncReady(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allNews]);

  // 確認用の住所の重ねる形で、端末に申込済み・気になるの記録が無い時だけ、見本の印を画面の中だけで足す。
  // 保存しない・同期に送らない。印を1つでも付け外ししたら、見本はやめて本物の記録だけにする
  const [mihonMarksOff, setMihonMarksOff] = useState(false);
  const mihonMarks = useMemo(() => {
    if (!kasane || mihonMarksOff || !syncReady) return null;
    if (applied.length > 0 || paid.length > 0 || watchlist.length > 0 || pasteText.trim()) return null;
    return pickMihonMarks(allDeadlines, new Date());
  }, [kasane, mihonMarksOff, syncReady, applied.length, paid.length, watchlist.length, pasteText, allDeadlines]);
  // 見本を出している間は本物の記録が空なので、見本に無かった物（新しく付けた印）だけを残す
  const dropMihon = (shown: string[] | undefined, uids: string[]) => (shown ? uids.filter((u) => !shown.includes(u)) : uids);

  function handleAnalyze() {
    if (!pasteText.trim()) return;
    const parsed = parseUpfcText(pasteText);
    const results = matchApplications(parsed, allNews);
    setMatchResults(results);
    setInputCollapsed(true); // 解析したら入力欄を畳んで結果を前面に
    if (tab !== "input") setTab("input");
  }

  return (
    <SyncStateContext.Provider value={syncState}>
    <div className={`bg-surface text-on-surface font-[Inter,sans-serif] pb-20 ${kasane && tab === "calendar" ? "h-dvh flex flex-col overflow-hidden" : "min-h-screen"}`}>
      <Header tab={tab} setTab={setTab} />

      {/* 注意書きバナー */}
      <div className="w-full bg-surface-container-low border-b border-outline-variant/20 px-6 py-2 text-center text-[0.625rem] text-outline tracking-wide">
        本ツールはβ版の非公式ツールです。利用者ご自身の責任においてご利用ください。不具合のご連絡は、トップページの<Link to="/#contact" className="underline text-primary">「お問い合わせ」</Link>からお願いします。
      </div>

      {/* 反映できていないときの帯。どの画面にいても見えるようにする。
          出す条件は「送ろうとして失敗した」ときだけ（isStuck）。未送信そのもの(hasUnsaved)で出すと、
          チェックを1つ付けた瞬間から帯が出て急かすことになる。
          再試行中も下ろさない——点いたり消えたりする方が不安になるため。
          ※文言・見た目は仮。後で調整する。 */}
      {saver.isStuck && (
        <div className="w-full bg-surface-container-low px-6 py-2 flex items-center justify-center gap-3 text-[0.6875rem]">
          <span className="material-symbols-outlined text-sm text-error">cloud_off</span>
          <span className="text-on-surface">
            {saver.saveState === "saving" ? "変更を反映しています…" : "変更がまだ反映されていません"}
          </span>
          <button
            onClick={saver.saveNow}
            disabled={saver.saveState === "saving"}
            className="uppercase tracking-widest font-bold text-primary underline underline-offset-2 disabled:opacity-40 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-64 text-outline text-xs uppercase tracking-widest">
          Loading...
        </div>
      ) : fetchError ? (
        <div className="flex flex-col items-center justify-center h-64 gap-4">
          <p className="text-sm text-on-surface">データ取得に失敗しました</p>
          <button
            onClick={() => window.location.reload()}
            className="text-xs uppercase tracking-widest text-primary border border-primary px-6 py-2 hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
          >
            再読み込み
          </button>
        </div>
      ) : (
        <>
          {tab === "input" && (
            <>
              {(!inputCollapsed || matchResults.length === 0) ? (
                <InputScreen
                  pasteText={pasteText}
                  setPasteText={setPasteText}
                  onAnalyze={handleAnalyze}
                  onCalendar={() => setTab("calendar")}
                  compact={matchResults.length > 0}
                  onCollapse={matchResults.length > 0 ? () => setInputCollapsed(true) : undefined}
                />
              ) : (
                <ReInputBar onExpand={() => setInputCollapsed(false)} />
              )}
              {matchResults.length > 0 && (
                <ResultScreen
                  matchResults={matchResults}
                  allDeadlines={allDeadlines}
                  onSubscribe={() => setTab("subscribe")}
                />
              )}
            </>
          )}
          {tab === "calendar" && (
            <CalendarScreen
              allDeadlines={allDeadlines}
              allNews={allNews}
              watchlist={mihonMarks ? mihonMarks.watch : watchlist}
              onWatchlistChange={(u) => { setMihonMarksOff(true); setWatchlist(dropMihon(mihonMarks?.watch, u)); }}
              applied={mihonMarks ? mihonMarks.applied : applied}
              onAppliedChange={(u) => {
                setMihonMarksOff(true);
                const kept = dropMihon(mihonMarks?.applied, u);
                setApplied(kept);
                // 見本の気になるに「申込んだ」を押した時は、ふだんと同じく気になるにも入れる
                const alsoWatch = mihonMarks ? kept.filter((x) => mihonMarks.watch.includes(x)) : [];
                if (alsoWatch.length > 0) setWatchlist(alsoWatch);
              }}
              paid={paid}
              onPaidChange={(u) => { setMihonMarksOff(true); setPaid(mihonMarks ? u.filter((x) => !mihonMarks.applied.includes(x)) : u); }}
              matchedUids={matchedUids}
              onGoSubscribe={() => setTab("subscribe")}
              otherLayout={mihon ?? "none"}
              kasane={kasane}
              ready={syncReady}
              onGoImport={() => setTab("input")}
            />
          )}
          {tab === "subscribe" && (
            <SubscribeScreen
              allDeadlines={allDeadlines}
              matchResults={matchResults}
              watchlist={watchlist}
              onWatchlistChange={setWatchlist}
              applied={applied}
              onAppliedChange={setApplied}
              paid={paid}
              saver={saver}
            />
          )}
        </>
      )}

      <BottomNav tab={tab} setTab={setTab} />
    </div>
    </SyncStateContext.Provider>
  );
}

// ─── 共通ヘッダー ─────────────────────────────────────────

function Header({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  return (
    <header className="flex items-center justify-between w-full px-6 py-4 bg-surface sticky top-0 z-40 border-b border-outline-variant/20">
      <div className="flex items-center gap-4">
        <a href="/" className="material-symbols-outlined text-primary">arrow_back</a>
        <h1 className="text-2xl font-black tracking-tighter text-primary uppercase">DEADLINES</h1>
      </div>
      <nav className="hidden md:flex gap-8">
        {(["calendar", "input", "subscribe"] as Tab[]).map((t) => (
          <button
            key={t}
            data-demo-id={t === 'calendar' ? 'nav-calendar' : undefined}
            onClick={() => setTab(t)}
            className={`text-[0.6875rem] font-bold uppercase tracking-widest px-2 py-1 transition-colors cursor-pointer ${
              tab === t
                ? "text-primary underline decoration-2 underline-offset-4"
                : "text-outline hover:text-primary"
            }`}
          >
            {t === "input" ? "Import" : t === "calendar" ? "Calendar" : "Sync"}
          </button>
        ))}
      </nav>
    </header>
  );
}

// ─── 画面A: 入力 ──────────────────────────────────────────

function ReInputBar({ onExpand }: { onExpand: () => void }) {
  return (
    <div className="px-4 pt-6 max-w-7xl mx-auto w-full">
      <button
        onClick={onExpand}
        className="w-full flex items-center justify-between bg-surface-container-low px-5 py-3 text-left hover:bg-surface-container transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2 text-[0.6875rem] font-bold uppercase tracking-widest text-outline">
          <span className="material-symbols-outlined text-base">edit</span>
          再入力（貼り直す）
        </span>
        <span className="material-symbols-outlined text-outline">expand_more</span>
      </button>
    </div>
  );
}

function InputScreen({
  pasteText,
  setPasteText,
  onAnalyze,
  onCalendar,
  compact = false,
  onCollapse,
}: {
  pasteText: string;
  setPasteText: (v: string) => void;
  onAnalyze: () => void;
  onCalendar: () => void;
  compact?: boolean;
  onCollapse?: () => void;
}) {
  const [helpOpen, setHelpOpen] = useState(false);

  return (
    <>
    <main className={compact ? "px-4 pt-6" : "flex-grow flex items-center justify-center px-4 py-12"}>
      <div className="w-full max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-0 border border-outline-variant/20 bg-surface-container-lowest">
        {/* 左カラム（デスクトップのみ） */}
        <div className="hidden md:flex md:col-span-3 bg-surface-container-low p-8 flex-col justify-between border-r border-outline-variant/20">
          <div>
            <span className="text-[0.6875rem] font-bold uppercase tracking-[0.2em] text-outline mb-8 block">
              Information
            </span>
            <p className="text-[3.5rem] font-black leading-none text-primary mb-4">01</p>
            <p className="text-xs font-bold leading-tight uppercase tracking-tighter">
              Automatic extraction of deadline dates from your UPFC ticket status list.
            </p>
          </div>
          <div className="mt-auto">
            <a
              href="https://www.upfc.jp/helloproject/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-bold underline decoration-1 underline-offset-4 hover:text-primary transition-colors"
            >
              UPFC 公式サイト ↗
            </a>
          </div>
        </div>

        {/* 右カラム: 入力エリア */}
        <div className="md:col-span-9 p-8 md:p-16 flex flex-col">
          <div className="mb-12">
            <h2 className="text-[1.5rem] font-medium tracking-tight mb-2">Import Schedule</h2>
            <div className="h-1 w-12 bg-primary mb-8" />
          </div>

          <div className="relative mb-8">
            <div className="flex items-center gap-2 mb-4">
              <label className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline">
                Source Data
              </label>
              <button
                type="button"
                data-demo-id="help-btn"
                onClick={() => setHelpOpen(true)}
                className="w-5 h-5 rounded-full border border-outline text-outline text-[0.625rem] font-bold leading-none flex items-center justify-center hover:border-primary hover:text-primary transition-colors cursor-pointer"
                aria-label="コピー範囲の説明を見る"
              >
                ?
              </button>
            </div>
            <textarea
              data-demo-id="upfc-textarea"
              className="w-full h-64 bg-transparent border-b border-outline-variant/40 py-4 text-sm resize-none focus:outline-none focus:border-b-2 focus:border-primary transition-all placeholder:italic placeholder:text-outline/50"
              placeholder="UPFCのチケット申込状況をコピペしてください"
              value={pasteText}
              onChange={(e) => {
                setPasteText(e.target.value);
                try { localStorage.setItem("fc-input-text", e.target.value); } catch { /* ignore */ }
              }}
            />
            <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-outline">
                <span className="material-symbols-outlined text-sm">content_copy</span>
                <a
                  href="https://www.upfc.jp/helloproject/mypage/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[0.6875rem] font-bold uppercase tracking-widest hover:text-primary transition-colors"
                >
                  UPFC 申込状況ページ ↗
                </a>
              </div>
              <p className="text-[0.6875rem] text-outline italic">
                貼り付けたテキスト自体はサーバーに送信されません。同期用URLを発行した場合は、当選・入金済みの公演の情報が送信されます。
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-6 items-start">
            <button
              onClick={onAnalyze}
              disabled={!pasteText.trim()}
              data-demo-id="analyze-btn"
              className="bg-primary text-on-primary-fixed px-12 py-5 text-sm font-bold uppercase tracking-[0.2em] hover:bg-secondary transition-colors w-full sm:w-auto disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            >
              {compact ? "再確認" : "締切を確認"}
            </button>
            {compact && onCollapse ? (
              <button
                onClick={onCollapse}
                className="group flex items-center gap-2 text-[0.6875rem] font-bold uppercase tracking-widest text-outline hover:text-primary transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">expand_less</span>
                <span>閉じる</span>
              </button>
            ) : (
              <>
                <button
                  onClick={onCalendar}
                  className="group flex items-center gap-2 text-[0.6875rem] font-bold uppercase tracking-widest text-outline hover:text-primary transition-all cursor-pointer"
                >
                  <span>コピペせずにカレンダーから探す</span>
                  <span className="material-symbols-outlined text-sm group-hover:translate-x-1 transition-transform">
                    arrow_forward
                  </span>
                </button>
                <p className="text-[0.625rem] text-outline-variant">
                  ※ チケット申込にはHello! Projectオフィシャルファンクラブへの加入が必要です
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </main>

    {/* ヘルプモーダル */}
    {helpOpen && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
        onClick={() => setHelpOpen(false)}
      >
        <div
          className="bg-surface-container-lowest w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-sm shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/20">
            <h2 className="text-sm font-bold uppercase tracking-widest">コピー範囲の説明</h2>
            <button
              type="button"
              data-demo-id="help-close-btn"
              onClick={() => setHelpOpen(false)}
              className="text-outline hover:text-primary transition-colors cursor-pointer"
              aria-label="閉じる"
            >
              <span className="material-symbols-outlined text-xl">close</span>
            </button>
          </div>
          {/* 下の余白は、画面の下に固定した帯に最後の断り書きが隠れないようにするため */}
          <div className="px-6 pt-6 pb-20 flex flex-col gap-6">
            <p className="text-sm leading-relaxed text-on-surface-variant">
              Hello! Projectオフィシャルファンクラブにログイン後、マイページの「チケット申込状況」を開き、下のピンクの枠内をすべて選択してコピーしてください。
            </p>
            <ol className="text-xs text-on-surface-variant flex flex-col gap-1 list-decimal list-inside">
              <li>Hello! Projectオフィシャルファンクラブにログインしてマイページを開く</li>
              <li>「チケット申込状況」タブをクリック</li>
              <li>公演リストの最初から最後までを選択</li>
              <li>コピーしてテキストエリアにペースト<br /><span className="text-outline">PC: Ctrl+C / ⌘C　スマホ: 長押し→「コピー」</span></li>
            </ol>
            <UpfcDummyPreview />
            <p className="text-[0.6875rem] text-outline italic">
              ※ コピーしたテキスト自体は、サーバーには送信されません。同期用URLを発行した場合は、当選・入金済みの公演の情報が送信されます。
            </p>
          </div>
        </div>
      </div>
    )}
    </>
  );
}

// ─── 画面B: 抽出結果 ──────────────────────────────────────

function ResultScreen({
  matchResults,
  allDeadlines,
  onSubscribe,
}: {
  matchResults: MatchResult[];
  allDeadlines: Deadline[];
  onSubscribe: () => void;
}) {
  const matched = matchResults.filter((r) => r.matched.length > 0);
  const unmatched = matchResults.filter((r) => r.matched.length === 0);

  // マッチした公演に紐づく未来の締切を取得（(type, deadline_at) でデデュープ）
  function deadlinesFor(uids: string[]): Deadline[] {
    const seen = new Set<string>();
    return allDeadlines
      .filter((d) => uids.includes(d.news_uid))
      // 申込開始・当落確認は非表示（当落確認はメール通知あり、申込開始は不要）
      // 申込締切（apply_end）は表示する（抽選前のケースで残り期間を確認できる）
      .filter((d) => d.type !== "apply_start" && d.type !== "result")
      .filter((d) => {
        const key = `${d.type}-${d.deadline_at}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }

  // 今日締切のものがあるか
  const today = new Date();
  const urgentCount = matched.filter((r) => {
    const dls = deadlinesFor(r.matched.map((n) => n.uid));
    return dls.some((d) => {
      const diff = (new Date(d.deadline_at).getTime() - today.getTime()) / 86400000;
      return diff >= 0 && diff < 3;
    });
  }).length;

  if (matchResults.length === 0) return null; // 結果が無い時は呼び出し側で非表示

  return (
    <main className="pt-8 pb-32 px-6 max-w-7xl mx-auto">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-0 md:gap-14">
        {/* 左カラム */}
        <aside className="md:col-span-4 flex flex-col gap-8 mb-10 md:mb-0">
          <div>
            <span className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline">Section</span>
            <h2 className="text-5xl font-extrabold tracking-tighter leading-none mt-2">
              RESULT<br />ANALYSIS
            </h2>
          </div>
          <div className="bg-surface-container-low p-6 space-y-4">
            <p className="text-sm font-medium leading-relaxed">
              {matched.length}件の公演がマッチしました。
              {unmatched.length > 0 && `${unmatched.length}件はデータが見つかりませんでした。`}
            </p>
            {urgentCount > 0 && (
              <div className="border-t border-outline-variant/20 pt-4">
                <span className="text-[0.6875rem] font-bold uppercase tracking-widest text-tertiary">Urgent</span>
                <p className="text-2xl font-black">{String(urgentCount).padStart(2, "0")}</p>
              </div>
            )}
          </div>
          <button
            onClick={onSubscribe}
            className="bg-primary text-on-primary-fixed px-6 py-4 text-left transition-colors hover:bg-secondary cursor-pointer flex items-start gap-3"
          >
            <span className="material-symbols-outlined">sync</span>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest mb-1">カレンダーアプリに同期</p>
              <p className="text-[0.6875rem] opacity-90 leading-tight">iPhone標準カレンダーに自動同期</p>
            </div>
          </button>
        </aside>

        {/* 右カラム: 結果リスト */}
        <section className="md:col-span-8 space-y-12">
          {matched.map((r) => {
            const uids = r.matched.map((n) => n.uid);
            const dls = deadlinesFor(uids);
            return (
              <ResultArticle key={r.parsed.title} parsed={r.parsed} deadlines={dls} />
            );
          })}

          {/* マッチしなかった公演 */}
          {unmatched.length > 0 && (
            <div className="opacity-50">
              <div className="border-b border-outline-variant/20 pb-2 mb-2">
                <span className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline">
                  Not Found ({unmatched.length})
                </span>
              </div>
              <p className="text-xs text-outline-variant mb-3">
                データに見つからない公演、または締切がすべて終了した公演です。
              </p>
              {unmatched.map((r) => (
                <p key={r.parsed.title} className="text-sm text-on-surface-variant py-2 border-b border-outline-variant/20">
                  {r.parsed.status} — {r.parsed.title}
                </p>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function ResultArticle({
  parsed,
  deadlines,
}: {
  parsed: ParsedApplication;
  deadlines: Deadline[];
}) {
  const isRejected = parsed.status.includes("落選");
  const isCompleted = parsed.status.includes("入金済") || parsed.status.includes("当選");
  // 入金締切を払い済みの見た目にするのは「入金済」の時だけ。「当選」はまだ入金していない状態（Hop 確認 2026-09-29）
  const isPaidUp = parsed.status.includes("入金済");
  const hasFutureDeadlines = deadlines.length > 0;

  const borderClass = isRejected
    ? "border-outline-variant"
    : hasFutureDeadlines
    ? "border-primary border-b-2"
    : "border-outline-variant";

  return (
    <article className={`relative ${isCompleted && !hasFutureDeadlines ? "opacity-60" : ""}`}>
      <div className={`flex justify-between items-baseline border-b pb-2 ${borderClass}`}>
        <h3 className={`text-xl font-black tracking-tight ${isRejected ? "text-on-surface-variant" : ""}`}>
          {parsed.title}
        </h3>
        <StatusBadge status={parsed.status} hasFuture={hasFutureDeadlines} />
      </div>

      {hasFutureDeadlines ? (
        <div className="mt-6 space-y-6">
          {Object.entries(
            deadlines.reduce<Record<string, Deadline[]>>((acc, dl) => {
              (acc[dl.news_uid] ??= []).push(dl);
              return acc;
            }, {})
          ).map(([uid, dls]) => (
            <div key={uid}>
              {/* 複数記事にまたがる場合のみサブヘッダーを表示 */}
              {new Set(deadlines.map((d) => d.news_uid)).size > 1 && (
                <p className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline mb-2 px-1">
                  {dls[0].fc_news.title.replace(/[『』「」【】〔〕]/g, "").replace(/のお知らせ.*$/, "").replace(/^.+?(FC|先行)/, "$1")}
                </p>
              )}
              <div className="space-y-4">
                {dls.map((dl, idx) => (
                  <DeadlineRow key={dl.id} dl={dl} paidUp={isPaidUp && dl.type === "payment" && !LATER_ROUND_RE.test(dl.fc_news.title)} isFirst={idx === 0} />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-4 text-sm text-on-surface-variant">
          {isRejected ? (
            <p>落選しました。次回の募集をお待ちください。</p>
          ) : (
            <p>今後の締切はありません。</p>
          )}
        </div>
      )}
    </article>
  );
}

// ─── カレンダー追加ボタン（サービス選択ドロップダウン） ────────────────────

// 同期（カレンダー購読）の今の状態。1件ずつの「カレンダーに追加」を、同期済みの人には出さないために使う。
// 同期で届く予定を1件ずつも入れると、同じ予定がカレンダーに2つ入る（2026-09-29 Hop 決定・案A）
interface SyncState {
  hasSlug: boolean;
  included: Set<string>;
  includedTwinKeys: Set<string>; // 同期に入っている公演の回（双子の記事のどれで入れていても同じ回とみなす）
}
const SyncStateContext = createContext<SyncState>({ hasSlug: false, included: new Set(), includedTwinKeys: new Set() });

/**
 * 1件ずつ入れるボタンの置き換え。
 * 同期していない人・同期では配れない予定（e-LineUP の疑似的な行など）には、今までどおり1件ずつの追加を出す。
 * 同期済みなら、同期に入っている予定は「同期で届いています」、外している予定は「同期に入れる」を出す。
 */
function AddOrSyncButton({ dl, event, urgent = false, past = false, demoid }: {
  dl: Deadline; event: IcsEvent; urgent?: boolean; past?: boolean; demoid?: string;
}) {
  const sync = useContext(SyncStateContext);
  if (!sync.hasSlug || !UUID_RE.test(dl.id)) {
    return <AddToCalendarButton event={event} urgent={urgent} past={past} demoid={demoid} />;
  }
  const inSync = sync.included.has(dl.id) || (dl.type === "event" && sync.includedTwinKeys.has(eventTwinKey(dl)));
  if (inSync) {
    return (
      <span className={`flex items-center gap-2 px-2 py-3 text-xs font-bold uppercase tracking-widest ${urgent ? "" : "text-on-surface"}`}>
        <span className="material-symbols-outlined text-sm">check</span>
        同期で届いています
      </span>
    );
  }
  // 過ぎた締切・入金済みの入金締切（past）は、同期に入れても意味が無いので何も出さない
  if (past) return null;
  function addToSync() {
    const dismissed = readDismissedIds();
    if (dismissed.delete(dl.id)) writeDismissedIds(dismissed);
    writeIncludedIds(new Set([...readIncludedIds(), dl.id])); // 合図が出て、保存の係が送信する
  }
  return (
    <button
      onClick={addToSync}
      className="flex items-center justify-center gap-2 px-6 py-3 text-xs font-bold uppercase tracking-widest transition-colors cursor-pointer border border-primary text-primary hover:bg-surface-container-low"
    >
      <span className="material-symbols-outlined text-sm">add</span>
      同期に入れる
    </button>
  );
}

// 「気になる」の付け外し。栞のアイコンの下に今の状態を文字で添える（アイコンだけだと押せる物か分からないため・2026-09-29 Hop 決定・案C）
function WatchToggle({ watched, onClick, demoId, inline = false, quiet = false }: { watched: boolean; onClick: () => void; demoId?: string; inline?: boolean; quiet?: boolean }) {
  return (
    <button
      onClick={onClick}
      data-demo-id={demoId}
      className={inline ? "flex items-center gap-1 min-h-11 cursor-pointer flex-shrink-0 transition-colors" : "flex flex-col items-center gap-0.5 cursor-pointer flex-shrink-0 transition-colors"}
      style={{ color: watched ? "#000000" : "#9aa0a6" }}
      aria-pressed={watched}
      title={watched ? "気になるから外す" : "気になるに入れる"}
    >
      <span
        className="material-symbols-outlined text-xl leading-none"
        aria-hidden={inline || quiet ? true : undefined}
        style={{ fontVariationSettings: `'FILL' ${watched ? 1 : 0}, 'wght' 400, 'GRAD' 0, 'opsz' 24` }}
      >bookmark</span>
      <span className="text-[0.625rem] font-bold leading-none whitespace-nowrap">{watched ? "気になる中" : "気になる"}</span>
    </button>
  );
}

function AddToCalendarButton({
  event,
  urgent = false,
  past = false,
  demoid,
}: {
  event: IcsEvent;
  urgent?: boolean;
  past?: boolean;
  demoid?: string;
}) {
  const [open, setOpen] = useState(false);
  const [dropUp, setDropUp] = useState(true);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  function handleToggle() {
    if (!open && ref.current) {
      // ボタン上部に150px以上スペースがあれば上展開、なければ下展開
      const rect = ref.current.getBoundingClientRect();
      setDropUp(rect.top > 150);
    }
    setOpen((v) => !v);
  }

  function handleGoogle() {
    window.open(generateGoogleCalendarUrl(event), "_blank", "noopener");
    setOpen(false);
  }

  function handleYahoo() {
    window.open(generateYahooCalendarUrl(event), "_blank", "noopener");
    setOpen(false);
  }

  function handleIcs() {
    const ics = generateIcs(event);
    downloadIcs(ics, "fc-" + event.uid.slice(0, 8) + ".ics");
    setOpen(false);
  }

  const menuItem = "w-full px-4 py-2.5 text-left text-xs font-bold hover:bg-surface-container flex items-center gap-2 cursor-pointer whitespace-nowrap";
  const menuPos = dropUp ? "bottom-full mb-1" : "top-full mt-1";

  return (
    <div ref={ref} className="relative">
      <button
        onClick={handleToggle}
        data-demo-id={demoid}
        className={`flex items-center justify-center gap-2 px-6 py-3 text-xs font-bold uppercase tracking-widest transition-colors cursor-pointer ${
          past
            ? "bg-surface-container text-outline hover:bg-surface-container-high"
            : urgent
            ? "bg-white text-primary hover:bg-surface-container-low"
            : "bg-primary text-on-primary-fixed hover:bg-secondary"
        }`}
      >
        <span className="material-symbols-outlined text-sm">calendar_add_on</span>
        カレンダーに追加
      </button>
      {open && (
        <div className={`absolute right-0 ${menuPos} z-20 bg-surface-container-lowest border border-primary min-w-[11rem] text-on-surface`}>
          <button onClick={handleGoogle} data-demo-id="google-cal-btn" className={menuItem}>
            <span className="material-symbols-outlined text-sm">open_in_new</span>
            Google カレンダー
          </button>
          <div className="border-t border-outline-variant/20" />
          <button onClick={handleYahoo} className={menuItem}>
            <span className="material-symbols-outlined text-sm">open_in_new</span>
            Yahoo! カレンダー
          </button>
          <div className="border-t border-outline-variant/20" />
          <button onClick={handleIcs} className={menuItem}>
            <span className="material-symbols-outlined text-sm">download</span>
            Apple / その他
          </button>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status, hasFuture }: { status: string; hasFuture: boolean }) {
  if (status.includes("落選"))
    return <span className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline">Rejected</span>;
  if (status.includes("入金済"))
    return <span className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline">Completed</span>;
  if (hasFuture)
    return (
      <span className="text-[0.6875rem] font-bold uppercase tracking-widest bg-primary text-on-primary-fixed px-2 py-1">
        Action Required
      </span>
    );
  return <span className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline">{status}</span>;
}

/** 締切1件 → カレンダーの予定。カレンダー画面の各締切と、Android の同期画面の「1件ずつ追加」で共用する */
function deadlineToCalEvent(dl: Deadline): IcsEvent {
  const deadline = new Date(dl.deadline_at);
  // 公演(event)は「開演〜2時間」の予定として扱う。締切類は「締切の1時間前〜締切」。
  const isEvent = dl.type === "event";
  // 座標が引けない会場は、当日詰まないように予定メモへ地図検索リンクを入れる
  const geo = geoForLocation(dl.location);
  // 公演は開場時刻があれば予定の開始＝開場（通知もiOSの出発時刻も開場着基準になる）
  const openAt = isEvent && dl.open_at ? new Date(dl.open_at) : null;
  return {
    uid: dl.id + "@hop-up-tools",
    summary: "【" + dl.label + "】" + cleanFcTitle(dl.fc_news.title),
    description: dl.fc_news.title + doorsLine(dl) + "\n" + dl.fc_news.detail_url +
      (dl.location && !geo ? "\n地図で探す: " + mapSearchUrl(dl.location) : ""),
    dtstart: isEvent ? (openAt ?? deadline) : new Date(deadline.getTime() - 3600000),
    dtend: isEvent ? new Date(deadline.getTime() + 7200000) : deadline,
    location: dl.location ?? undefined,
    geo,
  };
}

function DeadlineRow({ dl, paidUp = false, isFirst = false }: { dl: Deadline; paidUp?: boolean; isFirst?: boolean }) {
  const deadline = new Date(dl.deadline_at);
  const now = new Date();
  const diffDays = (deadline.getTime() - now.getTime()) / 86400000;
  const isPast = diffDays < 0 || paidUp;
  const isUrgent = !paidUp && diffDays >= 0 && diffDays < 3;

  const calEvent = deadlineToCalEvent(dl);

  const dateStr = deadline.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric", weekday: "short" });
  const timeStr = deadline.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });

  return (
    <div
      className={`p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
        isPast
          ? "bg-surface-container-lowest opacity-50"
          : isUrgent
          ? "bg-tertiary-container text-on-tertiary-container"
          : "bg-surface-container-low"
      }`}
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          {isUrgent && (
            <span className="bg-tertiary text-on-tertiary-container text-[0.625rem] font-bold px-2 py-0.5 uppercase tracking-tighter">
              {diffDays < 1 ? "Today" : `${Math.ceil(diffDays)}日後`}
            </span>
          )}
          <span className={`text-[0.6875rem] font-bold uppercase tracking-widest ${isUrgent ? "opacity-80" : "text-outline"}`}>
            {TYPE_LABEL_EN[dl.type] ?? dl.label}
          </span>
        </div>
        <p className={`text-2xl font-black tracking-tighter ${isUrgent ? "" : "text-on-surface"}`}>
          {dl.label} {dateStr} {timeStr}
        </p>
      </div>
      <AddOrSyncButton dl={dl} event={calEvent} urgent={isUrgent} past={isPast} demoid={isFirst ? "add-calendar-btn" : undefined} />
    </div>
  );
}

// ─── 画面C: カレンダー ────────────────────────────────────

function CalendarScreen({
  allDeadlines,
  allNews,
  watchlist,
  onWatchlistChange,
  applied,
  onAppliedChange,
  paid,
  onPaidChange,
  matchedUids,
  onGoSubscribe,
  otherLayout: otherLayoutProp = "none",
  kasane = null,
  ready = true,
  onGoImport,
}: {
  allDeadlines: Deadline[];
  allNews: FcNewsRow[];
  watchlist: string[];
  onWatchlistChange: (uids: string[]) => void;
  applied: string[];
  onAppliedChange: (uids: string[]) => void;
  paid: string[];
  onPaidChange: (uids: string[]) => void;
  matchedUids: Set<string>;
  onGoSubscribe: () => void;
  otherLayout?: OtherLayout;
  kasane?: KasaneConfig | null;
  ready?: boolean;
  onGoImport?: () => void;
}) {
  // 重ねる形では年表の印（案2）で出す
  const otherLayout: OtherLayout = kasane ? "gantt" : otherLayoutProp;
  // now: 60秒ごとに更新（今日ライン用）。today: その日の0時。
  // 毎レンダーで new Date() しない＝参照が安定し、ガント等のメモ化が効く
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const today = useMemo(() => {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d;
  }, [now]);

  // 同期用URL発行済みか。発行済みなら気になる追加で自動配信されるため、単発カレンダー登録は出さない（二重登録防止）
  const hasSubscription = (() => {
    try { return !!localStorage.getItem("fc-sub-slug"); } catch { return false; }
  })();

  // centerDate: スクロール連動（月ヘッダー・サマリー・タイムラインに反映）
  const [centerDate, setCenterDate] = useState<Date>(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  // selectedDate: クリック連動（選択日の詳細パネル）
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);

  const [calFilter, setCalFilter] = useState<"all" | "mine">("all");
  const [ganttGroupFilter, setGanttGroupFilter] = useState<string>("");
  const [ganttMemberFilter, setGanttMemberFilter] = useState<string>("");
  const [watchlistSearch, setWatchlistSearch] = useState("");
  const [watchlistGroups, setWatchlistGroups] = useState<string[]>([]);
  const [pendingCalendarUid, setPendingCalendarUid] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [tooltipUid, setTooltipUid] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const year = centerDate.getFullYear();
  const month = centerDate.getMonth();

  const stripRef = useRef<HTMLDivElement>(null);
  const DOW_JA = ["日", "月", "火", "水", "木", "金", "土"];
  const CELL_WIDTH = 48; // 44px幅 + 4px gap

  // 日付ストリップ: today-30〜today+90
  const stripDates: Date[] = useMemo(() => {
    const dates: Date[] = [];
    for (let i = -30; i <= 90; i++) {
      dates.push(new Date(today.getFullYear(), today.getMonth(), today.getDate() + i));
    }
    return dates;
  }, [today]);
  const STRIP_TODAY_IDX = 30;
  // ガント再構築の鍵（毎レンダーではなく分が変わった時だけ今日ラインを動かす）
  const minuteKey = Math.floor(now.getTime() / 60000);

  // 今日にスクロール（初回マウント時。重ねる形は照合を待ってから年表を組み立てるので、組み立てた時）
  const stripMountKey = kasane ? ready : true;
  useEffect(() => {
    if (!stripRef.current) return;
    const containerWidth = stripRef.current.clientWidth;
    const initialScroll = STRIP_TODAY_IDX * CELL_WIDTH - containerWidth / 2 + CELL_WIDTH / 2;
    stripRef.current.scrollLeft = initialScroll;
  }, [stripMountKey]);

  // スクロール連動: 中心付近の日付でcenterDateを更新
  // （メモ化したガントから呼ばれても安全なように、比較は最新値で行う関数型更新）
  function handleStripScroll() {
    if (!stripRef.current) return;
    const { scrollLeft, clientWidth } = stripRef.current;
    const PADDING = 16;
    const idx = Math.round((scrollLeft + clientWidth / 2 - PADDING - CELL_WIDTH / 2) / CELL_WIDTH);
    const clamped = Math.max(0, Math.min(stripDates.length - 1, idx));
    const d = stripDates[clamped];
    setCenterDate((prev) =>
      d.getFullYear() === prev.getFullYear() && d.getMonth() === prev.getMonth() ? prev : d
    );
  }

  // 選択中バーの行ハイライトと選択中日付セルの反転。ガント本体はメモ化していて
  // タップでは再描画されないので、DOMのスタイルだけ直接切り替える。
  // 依存配列なし＝ガントが（分更新等で）作り直された後も毎回適用し直す。
  useEffect(() => {
    const root = stripRef.current;
    if (!root) return;
    root.querySelectorAll<HTMLElement>("[data-gantt-uid]").forEach((el) => {
      el.style.background = el.dataset.ganttUid === tooltipUid ? "rgba(0,0,0,0.06)" : "transparent";
    });
    const selKey = selectedDate ? selectedDate.toDateString() : null;
    root.querySelectorAll<HTMLElement>("[data-day-cell]").forEach((el) => {
      const sel = el.dataset.dayCell === selKey;
      const dow = Number(el.dataset.dow);
      el.style.background = sel ? "#000000" : (el.dataset.bgDefault ?? "transparent");
      const dowEl = el.children[0] as HTMLElement | undefined;
      const numEl = el.children[1] as HTMLElement | undefined;
      if (dowEl) dowEl.style.color = sel ? "rgba(255,255,255,0.75)" : dow === 0 ? "#ba1a1a" : dow === 6 ? "#585f6c" : "#999";
      if (numEl) numEl.style.color = sel ? "#fff" : dow === 0 ? "#ba1a1a" : dow === 6 ? "#585f6c" : "";
    });
  });

  const watchlistSet = useMemo(() => new Set(watchlist), [watchlist]);
  const appliedSet = useMemo(() => new Set(applied), [applied]);
  const paidSet = useMemo(() => new Set(paid), [paid]);

  // 「行く公演（回）」セット: Subscribe で選んだ included（localStorage）を読む。
  // カレンダーは表示のみ（濃淡・旗）＝タブ再マウント時に最新を読めば十分。
  const goingSet = useMemo<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem("fc-sub-included") ?? "[]")); }
    catch { return new Set(); }
  }, []);
  // 公演を薄く出すか: 関わってる受付（申込/気になる）の公演で、行く回に選ばれていないもの。
  // 関わってない公演（ただの閲覧）は薄くしない。
  const isShowSkipped = (dl: Deadline) =>
    dl.type === "event"
    && (matchedUids.has(dl.news_uid) || watchlistSet.has(dl.news_uid))
    && !goingSet.has(dl.id);

  function toggleApplied(uid: string) {
    if (appliedSet.has(uid)) {
      onAppliedChange(applied.filter((u) => u !== uid));
      // 申込解除したら入金済みも解除
      onPaidChange(paid.filter((u) => u !== uid));
      // 同期の画面の「申込んだ」で外れたこの記事の申込締切（外した記録にある、これからの物）を同期に戻す（Hop 決定 2026-09-28）
      const dismissed = readDismissedIds();
      const now = new Date();
      const back = allDeadlines.filter((dl) => dl.news_uid === uid && dl.type === "apply_end" && dismissed.has(dl.id) && new Date(dl.deadline_at) >= now).map((dl) => dl.id);
      if (back.length > 0) {
        for (const id of back) dismissed.delete(id);
        writeDismissedIds(dismissed);
        writeIncludedIds(new Set([...readIncludedIds(), ...back]));
      }
    } else {
      onAppliedChange([...applied, uid]);
      // 申込時にwatchlistにも追加
      if (!watchlistSet.has(uid)) onWatchlistChange([...watchlist, uid]);
    }
  }

  function togglePaid(uid: string) {
    if (paidSet.has(uid)) {
      onPaidChange(paid.filter((u) => u !== uid));
    } else {
      onPaidChange([...paid, uid]);
    }
  }

  // apply_end 締切日マップ（気になるセクション用）
  const { applyEndByUid, paymentByUid } = useMemo(() => {
    const applyEndByUid = new Map<string, Date>();
    const paymentByUid = new Map<string, Date>();
    for (const dl of allDeadlines) {
      if (dl.type === "apply_end") applyEndByUid.set(dl.news_uid, new Date(dl.deadline_at));
      if (dl.type === "payment") paymentByUid.set(dl.news_uid, new Date(dl.deadline_at));
    }
    return { applyEndByUid, paymentByUid };
  }, [allDeadlines]);

  // watchlist トグル
  function toggleWatchlist(uid: string) {
    if (watchlistSet.has(uid)) {
      onWatchlistChange(watchlist.filter((u) => u !== uid));
      if (pendingCalendarUid === uid) setPendingCalendarUid(null);
    } else {
      onWatchlistChange([...watchlist, uid]);
      setPendingCalendarUid(uid); // 追加時にカレンダー登録を提案
    }
  }

  // フィルター適用済み締切リスト
  const filteredDeadlines = useMemo(
    () =>
      calFilter === "mine"
        ? allDeadlines.filter((dl) => matchedUids.has(dl.news_uid) || watchlistSet.has(dl.news_uid) || (!!kasane && isOtherDeadline(dl)))
        : allDeadlines,
    [allDeadlines, calFilter, matchedUids, watchlistSet, kasane],
  );

  // 締切の種別（ドット色分け用）

  // ─── Gantt 期間構築 ───────────────────────────────────────
  const ganttPeriods: GanttPeriod[] = useMemo(() => {
    const grouped = new Map<string, Record<string, Date>>();
    for (const dl of filteredDeadlines) {
      if (!grouped.has(dl.news_uid)) grouped.set(dl.news_uid, {});
      grouped.get(dl.news_uid)![dl.type] = new Date(dl.deadline_at);
    }
    const periods: GanttPeriod[] = [];
    for (const [uid, dates] of grouped) {
      const kind: GanttPeriod["kind"] = matchedUids.has(uid) ? "applied"
        : watchlistSet.has(uid) ? "watchlist" : "other";
      if (dates.apply_end) {
        const applyStart = dates.apply_start ?? new Date(dates.apply_end.getTime() - 7 * 86400000);
        periods.push({ newsUid: uid, start: applyStart, end: dates.apply_end, type: "apply", color: "#000000", kind });
      }
      if (dates.payment) {
        periods.push({ newsUid: uid, start: dates.payment, end: dates.payment, type: "payment", color: "#585f6c", kind });
      }
      if (dates.sale_end) {
        periods.push({ newsUid: uid, start: dates.sale_start ?? dates.sale_end, end: dates.sale_end, type: "sale", color: "#777777", kind });
      }
    }
    return periods;
  }, [filteredDeadlines, matchedUids, watchlistSet]);


  // グッズ販売期間（通販開始↔受付締切のペア）。ガントの独立行として描く。
  const goodsPeriods = useMemo(() => buildGoodsPeriods(filteredDeadlines), [filteredDeadlines]);

  // 公演（回）をグループ（eventGroupKey）別に: ガントの旗マーカー用。双子は1回だけ。going=行く回。
  const showsByGroup = useMemo(() => {
    const map = new Map<string, { key: string; date: Date; going: boolean }[]>();
    const seen = new Set<string>();
    for (const dl of filteredDeadlines) {
      if (dl.type !== "event") continue;
      const tk = eventTwinKey(dl);
      if (seen.has(tk)) continue;
      seen.add(tk);
      const g = eventGroupKey(dl.fc_news.title);
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push({ key: tk, date: new Date(dl.deadline_at), going: goingSet.has(dl.id) });
    }
    return map;
  }, [filteredDeadlines, goingSet]);

  // 要対応締切のみ（apply_end / payment）— result・apply_start 等は件数に含めない
  const actionableTypes = new Set(["apply_end", "payment"]);
  const actionableDeadlines = filteredDeadlines.filter((dl) => actionableTypes.has(dl.type));

  // 同一公演の重複event行は1枚のカードに畳む
  const selectedDeadlines = selectedDate
    ? dedupeEventTwins(filteredDeadlines.filter((dl) => isSameDay(new Date(dl.deadline_at), selectedDate))).deduped
    : [];
  const selectedActionCount = selectedDate
    ? actionableDeadlines.filter((dl) => isSameDay(new Date(dl.deadline_at), selectedDate)).length
    : 0;

  // 本日の要対応締切（タイプ別）
  const todayActionable = actionableDeadlines.filter((dl) => isSameDay(new Date(dl.deadline_at), today));
  const todayPayment = todayActionable.filter((dl) => dl.type === "payment").length;
  const todayApply   = todayActionable.filter((dl) => dl.type === "apply_end").length;
  // 直近3日以内の要対応締切（Daily Summaryの大見出し用）
  const upcomingActionable = actionableDeadlines.filter((dl) => {
    const diff = (new Date(dl.deadline_at).getTime() - today.getTime()) / 86400000;
    return diff >= 0 && diff < 3;
  });
  const upcomingPayment = upcomingActionable.filter((dl) => dl.type === "payment").length;
  const upcomingApply   = upcomingActionable.filter((dl) => dl.type === "apply_end").length;
  // 直近3日以内の入金締切（申込済み・未入金のみ）
  const urgentPayment = filteredDeadlines.filter((dl) => {
    if (dl.type !== "payment") return false;
    if (!appliedSet.has(dl.news_uid)) return false;
    if (paidSet.has(dl.news_uid)) return false;
    const diff = (new Date(dl.deadline_at).getTime() - today.getTime()) / 86400000;
    return diff >= 0 && diff < 3;
  }).length;

  const newsMap = useMemo(() => new Map(allNews.map((n) => [n.uid, n])), [allNews]);

  // Ganttツールチップ用: newsUid → 全締切種別／入金バー開始日: payment_start → result → 申込締切日 の優先順
  const { deadlinesByNewsUid, paymentStartByUid, resultByUid } = useMemo(() => {
    const deadlinesByNewsUid = new Map<string, Record<string, Date>>();
    const paymentStartByUid = new Map<string, Date>();
    const resultByUid = new Map<string, Date>();
    for (const dl of filteredDeadlines) {
      if (!deadlinesByNewsUid.has(dl.news_uid)) deadlinesByNewsUid.set(dl.news_uid, {});
      deadlinesByNewsUid.get(dl.news_uid)![dl.type] = new Date(dl.deadline_at);
      if (dl.type === "payment_start") paymentStartByUid.set(dl.news_uid, new Date(dl.deadline_at));
      if (dl.type === "result") resultByUid.set(dl.news_uid, new Date(dl.deadline_at));
    }
    return { deadlinesByNewsUid, paymentStartByUid, resultByUid };
  }, [filteredDeadlines]);

  // 重ねる形では、絞り込みを年表・締切順・気になるで共有する（年表のグループ・メンバーの絞り込みを使う）
  const wSearch = kasane ? ganttMemberFilter : watchlistSearch;
  const wGroups = useMemo(() => (kasane ? (ganttGroupFilter ? [ganttGroupFilter] : []) : watchlistGroups), [kasane, ganttGroupFilter, watchlistGroups]);
  // 気になる公演候補（申込締切がある公演 or すでにwatchlist済み）
  // ソート含めて重いので、入力が変わった時だけ計算し直す
  const { watchlistCandidates, availableGroups, activeCandidates, doneCandidates, appliedActive, appliedDone } = useMemo(() => {
  const watchlistCandidates = allNews.filter(
    (n) => watchlistSet.has(n.uid) || applyEndByUid.has(n.uid)
  );

  const availableGroups = GROUP_KEYS.filter((g) =>
    watchlistCandidates.some((n) => titleMatchesGroup(n.title, g))
  );

  const filteredCandidates = watchlistCandidates.filter((n) => {
    if (wSearch && !n.title.includes(wSearch)) return false;
    if (wGroups.length > 0 && !wGroups.some((key) => {
      const g = GROUP_KEYS.find((x) => x.key === key);
      return g ? titleMatchesGroup(n.title, g) : false;
    })) return false;
    return true;
  }).sort(byUrgency);
  function byUrgency(a: FcNewsRow, b: FcNewsRow) {
    const now = new Date();
    const aPayment = paymentByUid.get(a.uid);
    const bPayment = paymentByUid.get(b.uid);
    const aApplyEnd = applyEndByUid.get(a.uid);
    const bApplyEnd = applyEndByUid.get(b.uid);
    const aExpired = !!(aApplyEnd && aApplyEnd < now);
    const bExpired = !!(bApplyEnd && bApplyEnd < now);

    // 入金待ち（申込済み・未入金・入金期限あり）を最優先
    const aUrgent = appliedSet.has(a.uid) && !paidSet.has(a.uid) && !!aPayment;
    const bUrgent = appliedSet.has(b.uid) && !paidSet.has(b.uid) && !!bPayment;
    if (aUrgent !== bUrgent) return aUrgent ? -1 : 1;
    if (aUrgent && bUrgent) return aPayment!.getTime() - bPayment!.getTime();

    // 終了済みは末尾
    if (aExpired !== bExpired) return aExpired ? 1 : -1;

    // 申込受付中（申込締切が未来）を入金期間中（申込締切が過去）より上
    const aApplyFuture = !!(aApplyEnd && aApplyEnd > now);
    const bApplyFuture = !!(bApplyEnd && bApplyEnd > now);
    if (aApplyFuture !== bApplyFuture) return aApplyFuture ? -1 : 1;

    // 申込受付中同士は申込締切が近い順
    if (aApplyFuture && bApplyFuture) return aApplyEnd!.getTime() - bApplyEnd!.getTime();

    // 入金期間中同士は入金締切が近い順
    if (!aApplyFuture && !bApplyFuture) {
      if (!aPayment && !bPayment) return 0;
      if (!aPayment) return 1;
      if (!bPayment) return -1;
      return aPayment.getTime() - bPayment.getTime();
    }

    return 0;
  }

  // 完了・終了済み：最終締切（入金締切 or 申込締切）が過去のもの
  const now2 = new Date();
  const isDone = (uid: string) => {
    const lastDeadline = paymentByUid.get(uid) ?? applyEndByUid.get(uid);
    return !!(lastDeadline && lastDeadline < now2);
  };
  const activeCandidates = filteredCandidates.filter((n) => !isDone(n.uid));
  const doneCandidates   = filteredCandidates.filter((n) =>  isDone(n.uid)).sort((a, b) => {
    const aLast = (paymentByUid.get(a.uid) ?? applyEndByUid.get(a.uid))?.getTime() ?? 0;
    const bLast = (paymentByUid.get(b.uid) ?? applyEndByUid.get(b.uid))?.getTime() ?? 0;
    return bLast - aLast; // 直近に締切だったものが上
  });

  // 重ねる形の「申込済み」: 申込んだ・入金した・貼り付けで当たった公演
  const appliedAll = allNews.filter((n) => appliedSet.has(n.uid) || paidSet.has(n.uid) || matchedUids.has(n.uid)).sort(byUrgency);
  // 申込締切か入金締切が手元にある記事だけを数える。締切の無い物（古い公演・グッズ公開の記事）は完了・終了済みへ
  const hasTicketDeadline = (uid: string) => applyEndByUid.has(uid) || paymentByUid.has(uid);
  const appliedActive = appliedAll.filter((n) => hasTicketDeadline(n.uid) && !isDone(n.uid));
  const appliedDone = appliedAll.filter((n) => !hasTicketDeadline(n.uid) || isDone(n.uid)).sort((a, b) => {
    const aLast = (paymentByUid.get(a.uid) ?? applyEndByUid.get(a.uid))?.getTime() ?? 0;
    const bLast = (paymentByUid.get(b.uid) ?? applyEndByUid.get(b.uid))?.getTime() ?? 0;
    return bLast - aLast;
  });

  return { watchlistCandidates, availableGroups, activeCandidates, doneCandidates, appliedActive, appliedDone };
  // minuteKey: ソート内の「現在時刻」基準を分単位で追従させる
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allNews, watchlistSet, appliedSet, paidSet, matchedUids, applyEndByUid, paymentByUid, wSearch, wGroups, minuteKey]);

  // ─── 重ねる形（確認用の住所と手元だけ）で使う物。フックは途中の return より前に置く ───
  const [prevVisit] = useState(() => (kasane ? previousVisit() : null));
  const [showAppliedDone, setShowAppliedDone] = useState(false);
  const [legendOpen, setLegendOpen] = useState<Record<string, boolean>>({});
  const toggleLegend = (k: string) => setLegendOpen((v) => ({ ...v, [k]: !v[k] }));
  const [filterOpen, setFilterOpen] = useState(false);
  const [liveMsg, setLiveMsg] = useState("");
  const [focusNext, setFocusNext] = useState<{ scroll: string; uid: string | null; act: string } | null>(null);
  const dateOpener = useRef<HTMLElement | null>(null);
  const dateDialogRef = useRef<HTMLDivElement | null>(null);
  const dateDialogOpen = !!kasane && selectedDeadlines.length > 0;
  // Esc は手前の小さな物から1枚ずつ閉じる（吹き出し → 日付の詳細）
  useEffect(() => {
    if (!kasane || (!tooltipUid && !dateDialogOpen)) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (tooltipUid) setTooltipUid(null);
      else setSelectedDate(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [kasane, tooltipUid, dateDialogOpen]);
  // 日付の詳細の窓: 開いたら×へ、閉じたら押した所へ戻す
  useEffect(() => {
    if (!kasane) return;
    if (dateDialogOpen) {
      if (!dateOpener.current) dateOpener.current = document.activeElement as HTMLElement | null;
      dateDialogRef.current?.querySelector<HTMLElement>("[data-dialog-close]")?.focus();
    } else if (dateOpener.current) {
      const back = dateOpener.current;
      dateOpener.current = null;
      if (back.isConnected) back.focus();
    }
  }, [kasane, dateDialogOpen, selectedDate]);
  // 申込んだ・入金した等の後は、次の行の同じボタンへ（無ければカードの先頭へ）
  useEffect(() => {
    if (!focusNext) return;
    const scroll = document.querySelector<HTMLElement>(`[data-kasane-scroll="${focusNext.scroll}"]`);
    const target = focusNext.uid ? scroll?.querySelector<HTMLElement>(`[data-row-uid="${CSS.escape(focusNext.uid)}"] [data-act="${focusNext.act}"]`) : null;
    (target ?? scroll)?.focus();
    setFocusNext(null);
  }, [focusNext]);
  const actAndMove = (e: React.MouseEvent<HTMLElement>, act: string, uid: string, msg: string, run: () => void) => {
    if (kasane) {
      const btn = e.currentTarget;
      const scroll = btn.closest<HTMLElement>("[data-kasane-scroll]");
      let nextUid: string | null = null;
      if (scroll) {
        const all = [...scroll.querySelectorAll<HTMLElement>(`[data-act="${act}"]`)];
        for (const b of all.slice(all.indexOf(btn) + 1)) {
          const u = b.closest<HTMLElement>("[data-row-uid]")?.dataset.rowUid;
          if (u && u !== uid) { nextUid = u; break; }
        }
      }
      setFocusNext({ scroll: scroll?.dataset.kasaneScroll ?? "", uid: nextUid, act });
      setLiveMsg((m) => (m === msg ? msg + "\u200b" : msg));
    }
    run();
  };
  const ah = kasane ? true : undefined; // 重ねる形では、絵の文字と区切りの「｜」を読み上げから外す
  // 重ねる形の中では、下の部品（カレンダーに追加など）の絵の文字も、名前として読み上げないようにする
  useEffect(() => {
    if (!kasane || !ready) return;
    const root = document.querySelector("main[data-kasane]");
    if (!root) return;
    const quiet = () => root.querySelectorAll("span.material-symbols-outlined:not([aria-hidden]):not([aria-label])").forEach((el) => el.setAttribute("aria-hidden", "true"));
    quiet();
    const mo = new MutationObserver(quiet);
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [kasane, ready]);
  const isMineApplied = (uid: string) => appliedSet.has(uid) || paidSet.has(uid) || matchedUids.has(uid);
  const watchActive = kasane ? activeCandidates.filter((n) => !isMineApplied(n.uid)) : activeCandidates;
  const watchDone = kasane ? doneCandidates.filter((n) => !isMineApplied(n.uid)) : doneCandidates;

  const filterToggle = (<>
            <div className="flex gap-px">
              {(["all", "mine"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setCalFilter(f)}
                  className={`${kasane ? "px-2 min-h-11" : "px-3"} py-1 text-[0.6875rem] font-bold uppercase tracking-widest cursor-pointer transition-colors ${
                    calFilter === f
                      ? "bg-primary text-on-primary-fixed"
                      : "bg-surface-container text-outline hover:bg-surface-container-high"
                  }`}
                >
                  {f === "all" ? "すべて" : "自分の公演のみ"}
                </button>
              ))}
            </div>
  </>);
  const renderWatchRow = (news: FcNewsRow) => {
              const applyEnd = applyEndByUid.get(news.uid);
              const paymentEnd = paymentByUid.get(news.uid);
              const isWatched = watchlistSet.has(news.uid);
              // 重ねる形では、貼り付けの照合で当たった公演も「申込んだ」印と同じ扱いにする（取消は貼り付け側で）
              const isApplied = kasane ? isMineApplied(news.uid) : appliedSet.has(news.uid);
              const appliedByPaste = !!kasane && !appliedSet.has(news.uid) && !paidSet.has(news.uid) && matchedUids.has(news.uid);
              const isPaid = paidSet.has(news.uid);
              const isPending = pendingCalendarUid === news.uid;
              const now3 = new Date();
              const inPaymentPeriod = !!(paymentEnd && paymentEnd > now3 && (!applyEnd || applyEnd < now3));
              const isPaymentUrgent = isApplied && !isPaid && paymentEnd
                && (paymentEnd.getTime() - Date.now()) / 86400000 < 3;
              const applyEndStr = applyEnd
                ? applyEnd.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric", weekday: "short" }) +
                  " " + applyEnd.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })
                : null;
              const paymentEndStr = paymentEnd
                ? paymentEnd.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric", weekday: "short" }) +
                  " " + paymentEnd.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })
                : null;
              const calEvent: IcsEvent | null = applyEnd ? {
                uid: news.uid + "@hop-up-tools-watchlist",
                summary: news.title + "【申込締切】",
                description: news.detail_url,
                dtstart: new Date(applyEnd.getTime() - 3600000),
                dtend: applyEnd,
              } : null;
              // 色 + ボーダー幅の両方で状態を区別（色覚異常対応）
              const cardStyle: React.CSSProperties = isPaymentUrgent
                ? { borderLeft: "4px solid #ba1a1a", background: "#ffffff" }  // 太さ4px = 緊急
                : isApplied
                ? { borderLeft: "2px solid #000000", background: "#ffffff" }  // 太さ2px = 要対応
                : inPaymentPeriod
                ? { borderLeft: "2px solid transparent", background: "#e1e3e4" }
                : { borderLeft: "2px solid transparent", background: "#f3f4f5" };
              const dateLines = (<>
                      {isApplied && paymentEndStr && (
                        <p className={`mt-0.5 font-bold ${isPaymentUrgent ? "text-xs text-error" : "text-xs text-outline"}`}
                           style={isPaymentUrgent ? { fontSize: "0.75rem", letterSpacing: "0.02em" } : undefined}>
                          {isPaymentUrgent ? "⚠ 入金締切 " : "入金締切 "}{paymentEndStr}
                        </p>
                      )}
                      {!isApplied && inPaymentPeriod && paymentEndStr && (
                        <p className="text-xs text-outline mt-0.5">
                          入金締切 {paymentEndStr}（申込締切は終了）
                        </p>
                      )}
                      {!isApplied && !inPaymentPeriod && applyEndStr && (
                        <p className="text-xs text-outline mt-0.5">
                          申込締切 {applyEndStr}
                        </p>
                      )}
              </>);
              const actions = (tall: boolean) => (<>
                      {!isApplied && !inPaymentPeriod && (
                        <button
                          onClick={(e) => actAndMove(e, "apply", news.uid, "申込済みにしました", () => toggleApplied(news.uid))}
                          data-act={kasane ? "apply" : undefined}
                          className={`flex items-center gap-1 text-[0.5625rem] font-bold uppercase tracking-widest px-2 py-1.5 border border-outline text-outline hover:bg-surface-container-highest cursor-pointer transition-colors whitespace-nowrap${tall ? " min-h-11" : ""}`}
                        >
                          <span className="material-symbols-outlined text-[0.75rem] leading-none" aria-hidden={ah}>check_small</span>
                          申込んだ
                        </button>
                      )}
                      {isApplied && !isPaid && (
                        <>
                          <button
                            onClick={(e) => actAndMove(e, "pay", news.uid, "入金済みにしました", () => togglePaid(news.uid))}
                            data-act={kasane ? "pay" : undefined}
                            className={`text-[0.5625rem] font-bold uppercase tracking-widest px-2 py-1.5 bg-primary text-on-primary-fixed hover:bg-secondary cursor-pointer transition-colors whitespace-nowrap${tall ? " min-h-11" : ""}`}
                          >
                            入金した
                          </button>
                          {!appliedByPaste && (
                          <button
                            onClick={(e) => actAndMove(e, "unapply", news.uid, "申込済みを取り消しました", () => toggleApplied(news.uid))}
                            data-act={kasane ? "unapply" : undefined}
                            className={`text-[0.5625rem] font-bold uppercase tracking-widest px-2 py-1.5 border border-error text-error hover:bg-error-container cursor-pointer transition-colors whitespace-nowrap${tall ? " min-h-11 ml-2" : ""}`}
                            title="申込済みを取り消す"
                          >
                            申込取消
                          </button>
                          )}
                        </>
                      )}
                      {isPaid && (
                        <button
                          onClick={(e) => actAndMove(e, "unpay", news.uid, "入金済みを取り消しました", () => togglePaid(news.uid))}
                          data-act={kasane ? "unpay" : undefined}
                          className={`text-[0.5625rem] font-bold uppercase tracking-widest px-2 py-1.5 border border-outline text-outline hover:bg-surface-container-highest cursor-pointer transition-colors whitespace-nowrap${tall ? " min-h-11" : ""}`}
                          title="入金済みを取り消す"
                        >
                          取り消す
                        </button>
                      )}
              </>);
              return (
                <div key={news.uid} data-row-uid={kasane ? news.uid : undefined}>
                  {kasane ? (
                    <div className="px-3 pt-2 pb-1" style={cardStyle}>
                      <a
                        href={news.detail_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-bold leading-tight hover:underline block break-words"
                      >
                        {news.title}
                      </a>
                      <div className="flex items-center gap-2">
                        <WatchToggle
                          inline
                          watched={isWatched}
                          onClick={() => toggleWatchlist(news.uid)}
                          demoId={!isWatched && news.title.includes('BEYOOOOONDS') ? 'watchlist-beyo-hotel-add-btn' : undefined}
                        />
                        <div className="flex-1 min-w-0">{dateLines}</div>
                        <div className="flex gap-1 flex-shrink-0">{actions(true)}</div>
                      </div>
                    </div>
                  ) : (
                  <div className="flex items-center gap-4 px-4 py-4" style={cardStyle}>
                    <WatchToggle
                      watched={isWatched}
                      onClick={() => toggleWatchlist(news.uid)}
                      demoId={!isWatched && news.title.includes('BEYOOOOONDS') ? 'watchlist-beyo-hotel-add-btn' : undefined}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <a
                          href={news.detail_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-bold leading-tight hover:underline block break-words"
                        >
                          {news.title}
                        </a>
                      </div>
                      {dateLines}
                    </div>
                    {/* 申込/入金ボタン */}
                    <div className="flex flex-col gap-1 flex-shrink-0">
                      {actions(false)}
                    </div>
                  </div>
                  )}
                  {/* 追加直後のカレンダー登録提案 */}
                  {isPending && calEvent && (
                    hasSubscription ? (
                      // 同期用URL発行済み → 単発登録は出さない（二重登録防止）。気になるに入れた公演は親の処理が同期に入れる
                      <div className="flex items-center gap-3 px-4 py-3 bg-surface-container-high border-l-2 flex-wrap" style={{ borderColor: "#000000" }}>
                        <span className="material-symbols-outlined text-sm flex-shrink-0" style={{ color: "#000000" }}>check_circle</span>
                        <span className="text-xs font-bold flex-1">この公演のこれからの締切を同期に入れました。カレンダーには🔖の印つきで届きます。</span>
                        <button
                          onClick={() => setPendingCalendarUid(null)}
                          className="px-3 py-1.5 text-[0.625rem] font-bold uppercase tracking-widest text-outline hover:text-primary cursor-pointer transition-colors"
                        >OK</button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 px-4 py-3 bg-surface-container-high border-l-2" style={{ borderColor: "#000000" }}>
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className="material-symbols-outlined text-sm flex-shrink-0" style={{ color: "#000000" }}>calendar_add_on</span>
                          <span className="text-xs font-bold flex-1">申込期日をカレンダーに登録しますか？</span>
                          <div className="flex gap-2 flex-wrap">
                            <button
                              data-demo-id="watchlist-google-cal-btn"
                              onClick={() => { window.open(generateGoogleCalendarUrl(calEvent), "_blank", "noopener"); setPendingCalendarUid(null); }}
                              className="px-3 py-1.5 text-[0.625rem] font-bold uppercase tracking-widest bg-primary text-on-primary-fixed hover:bg-secondary cursor-pointer transition-colors"
                            >Google</button>
                            <button
                              onClick={() => { window.open(generateYahooCalendarUrl(calEvent), "_blank", "noopener"); setPendingCalendarUid(null); }}
                              className="px-3 py-1.5 text-[0.625rem] font-bold uppercase tracking-widest bg-primary text-on-primary-fixed hover:bg-secondary cursor-pointer transition-colors"
                            >Yahoo!</button>
                            <button
                              onClick={() => { const ics = generateIcs(calEvent); downloadIcs(ics, "fc-watchlist-" + news.uid.slice(0, 8) + ".ics"); setPendingCalendarUid(null); }}
                              className="px-3 py-1.5 text-[0.625rem] font-bold uppercase tracking-widest bg-primary text-on-primary-fixed hover:bg-secondary cursor-pointer transition-colors"
                            >Apple / その他</button>
                            <button
                              onClick={() => setPendingCalendarUid(null)}
                              className="px-3 py-1.5 text-[0.625rem] font-bold uppercase tracking-widest text-outline hover:text-primary cursor-pointer transition-colors"
                            >スキップ</button>
                          </div>
                        </div>
                        <button
                          onClick={onGoSubscribe}
                          className="text-[0.625rem] text-outline hover:text-primary cursor-pointer transition-colors text-left underline underline-offset-2"
                        >毎回入れるのが面倒なら → まとめて同期する（Sync）</button>
                      </div>
                    )
                  )}
                </div>
              );
  };
  const renderDoneRow = (news: FcNewsRow) => {
                  const applyEnd  = applyEndByUid.get(news.uid);
                  const paymentEnd = paymentByUid.get(news.uid);
                  const isPaid    = paidSet.has(news.uid);
                  const lastDeadline = paymentEnd ?? applyEnd;
                  const lastLabel    = paymentEnd ? "入金締切" : "申込締切";
                  const lastDateStr  = lastDeadline
                    ? lastDeadline.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric", weekday: "short" }) +
                      " " + lastDeadline.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })
                    : null;
                  return (
                    <div key={news.uid} className="flex items-center gap-4 px-4 py-3 bg-surface-container-low">
                      {watchlistSet.has(news.uid) && (
                        <WatchToggle watched quiet={!!kasane} onClick={() => toggleWatchlist(news.uid)} />
                      )}
                      <div className="flex-1 min-w-0">
                        <a
                          href={news.detail_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-bold leading-tight hover:underline block break-words"
                        >
                          {news.title}
                        </a>
                        {lastDateStr && (
                          <p className="text-xs text-outline mt-0.5">{lastLabel} {lastDateStr}</p>
                        )}
                      </div>
                      {isPaid && (
                        <span className="flex-shrink-0 text-[0.5625rem] font-bold uppercase tracking-widest px-1.5 py-0.5 bg-primary text-on-primary-fixed">入金済</span>
                      )}
                    </div>
                  );
  };
  const rowLegend = (<>
        {/* カード状態の凡例 */}
        <div className="flex gap-4 text-[0.625rem] text-outline mb-4 flex-wrap">
          <span className="flex items-center gap-1.5">
            <span className="w-1 h-4 inline-block flex-shrink-0" style={{ background: "#ba1a1a" }} />
            入金急ぎ（3日以内）
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-0.5 h-4 inline-block flex-shrink-0 bg-black" />
            申込済み
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-4 h-4 inline-block flex-shrink-0" style={{ background: "#e1e3e4" }} />
            入金期間中
          </span>
        </div>
  </>);
  const ganttLegend = (<>
            <div className="flex items-center gap-3 text-[0.625rem] text-outline tracking-widest flex-wrap">
              <span className="flex items-center gap-1"><span className="w-2 h-2 bg-primary inline-block" />申込済み</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 inline-block" style={{ background: "#585f6c" }} />気になる</span>
              {calFilter === "all" && <span className="flex items-center gap-1"><span className="w-2 h-2 bg-outline-variant inline-block" />その他</span>}
              <span className="text-outline-variant" aria-hidden={ah}>｜</span>
              <span className="flex items-center gap-1">
                <span className="w-5 h-2 inline-block bg-primary" style={{ opacity: 0.5 }} />
                <span className="text-[0.6875rem] font-bold uppercase tracking-widest">申込期間</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-5 h-2 inline-block overflow-hidden" style={{ backgroundColor: "#f8f9fa" }}>
                  <svg width="20" height="8" style={{ display: "block" }}>
                    {Array.from({ length: 5 }, (_, i) => {
                      const x = -8 + i * 8;
                      return <line key={i} x1={x} y1={8} x2={x + 8} y2={0} stroke="#585f6c" strokeWidth="1.5" />;
                    })}
                  </svg>
                </span>
                <span className="text-[0.6875rem] font-bold uppercase tracking-widest">入金期間</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block w-0.5 h-3 bg-secondary relative">
                  <span className="absolute -top-0.5 -left-0.5 w-2 h-2 bg-secondary inline-block" style={{ transform: "rotate(45deg)" }} />
                </span>
                <span className="text-[0.6875rem] font-bold uppercase tracking-widest ml-1.5">当落発表</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-5 h-2 inline-block overflow-hidden" style={{ background: "#585f6c" }}>
                  <svg width="20" height="8" style={{ display: "block" }}>
                    {Array.from({ length: 4 }, (_, i) => (
                      <g key={i}>
                        <circle cx={3 + i * 6} cy={2.5} r={1} fill="rgba(255,255,255,0.6)" />
                        <circle cx={6 + i * 6} cy={5.5} r={1} fill="rgba(255,255,255,0.6)" />
                      </g>
                    ))}
                  </svg>
                </span>
                <span className="text-[0.6875rem] font-bold uppercase tracking-widest">グッズ販売期間</span>
              </span>
              {otherLayout === "gantt" && (
                <span className="flex items-center gap-1">
                  <span className="inline-block relative" style={{ width: 2, height: 12, background: "#585f6c", marginLeft: 3 }}>
                    <span className="absolute inline-block" style={{ top: -1, left: -3, width: 8, height: 6, background: "#585f6c", clipPath: "polygon(0 0, 100% 0, 50% 100%)" }} />
                  </span>
                  <span className="text-[0.6875rem] font-bold uppercase tracking-widest">チケット以外の締切</span>
                </span>
              )}
              <span className="text-outline-variant">{kasane ? <><span aria-hidden="true">｜</span> バーをタップで詳細</> : "｜ バーをタップで詳細"}</span>
            </div>
  </>);
  const ganttGroups = (<>
          <div className="flex gap-1 flex-wrap">
            {GROUP_KEYS.filter((g) => !["CHICA#TETSU", "雨ノ森 川海", "SeasoningS"].includes(g.key) && allNews.some((n) => titleMatchesGroup(n.title, g))).map((g) => (
              <button
                key={g.key}
                onClick={() => setGanttGroupFilter(ganttGroupFilter === g.key ? "" : g.key)}
                aria-pressed={kasane ? ganttGroupFilter === g.key : undefined}
                className={`px-2 py-0.5 text-[0.625rem] font-bold tracking-wide cursor-pointer transition-colors border ${
                  ganttGroupFilter === g.key
                    ? "bg-primary text-on-primary-fixed border-primary"
                    : "bg-transparent text-outline border-outline-variant hover:border-primary hover:text-primary"
                }`}
              >
                {g.label}
              </button>
            ))}
            <MemberFilterInput value={ganttMemberFilter} onChange={setGanttMemberFilter} />
          </div>
  </>);
  // 年表に描く行（申込の帯・グッズ販売・チケット以外の締切）。重ねる形のタブの件数と印もここから数える
  const ganttRows = useMemo(() => {
    const TOTAL_DAYS = stripDates.length;
    const MS_PER_DAY = 86400000;
    // ガントバー: apply期間のみ、今日以降に締切があるもの
    const gantRows = ganttPeriods
      .filter((p) => {
        if (p.type !== "apply") return false;
        if (p.end.getTime() < today.getTime()) return false;
        if (p.start.getTime() > stripDates[TOTAL_DAYS - 1].getTime() + MS_PER_DAY) return false;
        const news = allNews.find((n) => n.uid === p.newsUid);
        if (ganttGroupFilter) {
          if (!news) return false;
          const g = GROUP_KEYS.find((k) => k.key === ganttGroupFilter);
          if (!g || !titleMatchesGroup(news.title, g)) return false;
        }
        if (ganttMemberFilter) {
          if (!news || !news.title.includes(ganttMemberFilter)) return false;
        }
        return true;
      })
      .sort((a, b) => a.end.getTime() - b.end.getTime());

    // グッズ販売期間行: 締切が今日以降・ウィンドウ内・フィルタ適用
    const goodsRows = goodsPeriods.filter((g) => {
      if (g.end.getTime() < today.getTime()) return false;
      if (g.start!.getTime() > stripDates[TOTAL_DAYS - 1].getTime() + MS_PER_DAY) return false;
      if (ganttGroupFilter) {
        const grp = GROUP_KEYS.find((k) => k.key === ganttGroupFilter);
        if (!grp || !titleMatchesGroup(g.label, grp)) return false;
      }
      if (ganttMemberFilter && !g.label.includes(ganttMemberFilter)) return false;
      return true;
    });

    // チケット以外の締切の行（出し方が gantt の時だけ）
    const otherRows = otherLayout !== "gantt" ? [] : filteredDeadlines.filter((d) => {
      if (!isOtherDeadline(d)) return false;
      const t = new Date(d.deadline_at).getTime();
      if (t < today.getTime()) return false;
      if (t > stripDates[TOTAL_DAYS - 1].getTime() + MS_PER_DAY) return false;
      if (ganttGroupFilter) {
        const grp = GROUP_KEYS.find((k) => k.key === ganttGroupFilter);
        if (!grp || !titleMatchesGroup(d.fc_news.title, grp)) return false;
      }
      if (ganttMemberFilter && !d.fc_news.title.includes(ganttMemberFilter)) return false;
      return true;
    });
    return { gantRows, goodsRows, otherRows };
  }, [ganttPeriods, goodsPeriods, filteredDeadlines, today, stripDates, allNews, ganttGroupFilter, ganttMemberFilter, otherLayout]);
  const ganttBody = (<>
        {/* 左: イベントラベル固定列／右: タイムライン横スクロール */}
        {/* ガント全体をメモ化: バータップ（ツールチップ開閉）ではこの巨大なツリーを再構築しない。
            選択中バーのグレー強調はuseEffectでDOMに直接付け外しする */}
        <div style={{ margin: "0 -16px", display: "flex", alignItems: "flex-start" }}>
          {useMemo(() => {
            const TOTAL_DAYS = stripDates.length; // 121
            const contentWidth = TOTAL_DAYS * CELL_WIDTH + 32; // +32 for 16px padding each side
            const stripStart = stripDates[0].getTime();
            const MS_PER_DAY = 86400000;
            const LANE_H = 26;         // 各レーンの高さ（左ラベル列と右バーで共有し行を揃える）
            const LABEL_W = "40%";     // 左ラベル列の幅（残り60%がタイムライン）
            const HEADER_SPACER = 64;  // 日付ヘッダー高さ相当（左列の上端を右ペインの先頭行に揃える）

            const { gantRows, goodsRows, otherRows } = ganttRows;

            // ── イベント単位クラスタ: 申込各種＋グッズを eventGroupKey で束ねる ──
            // チケット記事(★FC会員限定★/「」/受付種別/のお知らせ等)とグッズ記事(オリジナルグッズ公開！)を
            // 同じ正規化キーに落として同一イベントとして束ねる。クラスタは最寄り締切が近い順。
            const ck = (t: string) =>
              eventGroupKey(t)
                .replace(/オリジナルグッズ公開|グッズ公開|オリジナルグッズ|グッズ/g, "")
                .replace(/[’'＇`！!]/g, "")
                .replace(/[　\s]+/g, "")
                .trim();
            const KNOWN_RECEPTIONS = ["FC先行受付", "NEXT先行受付", "FC2次受付", "FC3次受付", "FC追加受付", "当日券予約販売", "当日券予約受付", "当日券販売", "開催決定"];
            // 「開催決定！」記事はそのイベント最初のFC受付（apply期間あり）なので 1次受付 と表示する
            const laneLabel = (t: string) => {
              const k = KNOWN_RECEPTIONS.find((kw) => t.includes(kw));
              if (!k) return "申込";
              return k === "開催決定" ? "FC1次受付" : k;
            };

            type Cluster = { key: string; name: string; ticketRows: { p: GanttPeriod; label: string }[]; goods: GoodsPeriod | null; others: Deadline[]; nearest: number };
            const clusterMap = new Map<string, Cluster>();
            const ensureCluster = (key: string, name: string) => {
              let c = clusterMap.get(key);
              if (!c) { c = { key, name, ticketRows: [], goods: null, others: [], nearest: Infinity }; clusterMap.set(key, c); }
              return c;
            };
            for (const p of gantRows) {
              const t = newsMap.get(p.newsUid)?.title ?? "";
              const c = ensureCluster(ck(t) || p.newsUid, eventGroupKey(t) || t);
              if (eventGroupKey(t)) c.name = eventGroupKey(t); // チケット由来の名前を優先
              c.ticketRows.push({ p, label: laneLabel(t) });
              c.nearest = Math.min(c.nearest, p.end.getTime());
            }
            for (const g of goodsRows) {
              const c = ensureCluster(ck(g.label) || g.id, g.label);
              c.goods = g;
              c.nearest = Math.min(c.nearest, g.end.getTime());
            }
            for (const d of otherRows) {
              const t = d.fc_news.title;
              const at = new Date(d.deadline_at);
              const c = ensureCluster(ck(t) || d.id, `${at.getMonth() + 1}/${at.getDate()} ${cleanFcTitle(t)}`);
              c.others.push(d);
              c.nearest = Math.min(c.nearest, new Date(d.deadline_at).getTime());
            }
            const clusters = [...clusterMap.values()].sort((a, b) => a.nearest - b.nearest);
            const clusterLanes = (c: Cluster) => c.ticketRows.length + (c.goods ? 1 : 0) + c.others.length;
            // チケット以外の締切1件だけの行は、行まるごと押せるようにし、押せる高さを44pxにする
            const OTHER_ONLY_H = 44;
            // 重ねる形では、帯と同じ束の中でもチケット以外の締切の印を押せる高さ44pxにする
            const OTHER_LANE_H = kasane ? 44 : LANE_H;
            const othersOnly = (c: Cluster) => c.ticketRows.length === 0 && !c.goods && c.others.length === 1;
            const clusterH = (c: Cluster) => othersOnly(c) ? OTHER_ONLY_H : (clusterLanes(c) - c.others.length) * LANE_H + c.others.length * OTHER_LANE_H + 8; // paddingTop(5)+marginBottom(3)相当
            const openOtherAt = (d: Deadline, x: number, y: number) => {
              setTooltipPos({ x, y });
              setTooltipUid((cur) => (cur === d.id ? null : d.id));
            };

            // ── 1レーン描画: チケット申込（申込バー＋入金斜線＋当落ひし形） ──
            const renderTicketLane = (p: GanttPeriod, label: string, shows: { key: string; date: Date; going: boolean }[] = []) => {
              const left = Math.max(0, (p.start.getTime() - stripStart) / MS_PER_DAY * CELL_WIDTH);
              const right = Math.min(TOTAL_DAYS * CELL_WIDTH, (p.end.getTime() - stripStart) / MS_PER_DAY * CELL_WIDTH);
              const width = Math.max(CELL_WIDTH / 2, right - left);
              const paymentDate = paymentByUid.get(p.newsUid);
              const paymentBarStart = paymentDate ? (paymentStartByUid.get(p.newsUid) ?? resultByUid.get(p.newsUid) ?? p.end) : null;
              const pLeft = paymentBarStart !== null ? Math.max(0, (paymentBarStart.getTime() - stripStart) / MS_PER_DAY * CELL_WIDTH) : null;
              const pRight = paymentDate ? Math.min(TOTAL_DAYS * CELL_WIDTH, (paymentDate.getTime() - stripStart) / MS_PER_DAY * CELL_WIDTH) : null;
              const pWidth = pLeft !== null && pRight !== null ? Math.max(CELL_WIDTH / 2, pRight - pLeft) : null;
              const showPaymentBar = pLeft !== null && pWidth !== null && pRight! > 0 && pLeft < TOTAL_DAYS * CELL_WIDTH;
              const resultDate = resultByUid.get(p.newsUid);
              const resultX = resultDate ? (resultDate.getTime() - stripStart) / MS_PER_DAY * CELL_WIDTH : null;
              const showResultMarker = resultX !== null && resultX >= 0 && resultX <= TOTAL_DAYS * CELL_WIDTH;
              const onClick = (e: React.MouseEvent) => { e.stopPropagation(); setTooltipPos({ x: e.clientX, y: e.clientY }); setTooltipUid((cur) => (cur === p.newsUid ? null : p.newsUid)); };
              return (
                <div key={p.newsUid} data-gantt-uid={p.newsUid} style={{ height: LANE_H, position: "relative" }}>
                  <div className="gantt-bar-apply" style={{ position: "absolute", left, width, top: 4, height: 18, background: "#585f6c", overflow: "hidden", boxSizing: "border-box", cursor: "pointer" }} onClick={onClick}>
                    <span style={{ fontSize: 9, fontWeight: 700, color: "rgba(255,255,255,0.95)", whiteSpace: "nowrap", lineHeight: "18px", display: "inline-block", paddingLeft: 8, paddingRight: 4 }}>{label}</span>
                  </div>
                  {showPaymentBar && (
                    <div className="gantt-bar-payment" style={{ position: "absolute", left: pLeft!, width: pWidth!, top: 4, height: 18, backgroundColor: "#f8f9fa", overflow: "hidden", cursor: "pointer", zIndex: 1 }} onClick={onClick}>
                      <svg width={pWidth!} height={18} style={{ display: "block" }}>
                        {Array.from({ length: Math.ceil((pWidth! + 18) / 8) + 1 }, (_, i) => { const x = -18 + i * 8; return <line key={i} x1={x} y1={18} x2={x + 18} y2={0} stroke="#585f6c" strokeWidth="1.5" />; })}
                      </svg>
                    </div>
                  )}
                  {showResultMarker && (
                    <div style={{ position: "absolute", left: resultX! - 1, top: 2, width: 2, height: LANE_H - 4, background: "#585f6c", zIndex: 2, cursor: "pointer" }} onClick={onClick}>
                      <div style={{ position: "absolute", top: -3, left: -3, width: 8, height: 8, background: "#585f6c", transform: "rotate(45deg)" }} />
                    </div>
                  )}
                  {/* 公演（回）の旗マーカー: 縦線＋頂点に右向き三角。当落ひし形と同じ高さ。行く=濃/行かない=薄 */}
                  {shows.map((s) => {
                    const sx = (s.date.getTime() - stripStart) / MS_PER_DAY * CELL_WIDTH;
                    if (sx < 0 || sx > TOTAL_DAYS * CELL_WIDTH) return null;
                    const fill = s.going ? "#585f6c" : "#cfcfcf";
                    return (
                      <div key={s.key} style={{ position: "absolute", left: sx - 1, top: 2, width: 2, height: LANE_H - 4, background: fill, zIndex: 3 }} title={s.going ? "行く公演" : "行かない公演（Syncで選択）"}>
                        <div style={{ position: "absolute", top: -3, left: 1, width: 7, height: 8, background: fill, clipPath: "polygon(0 0, 100% 50%, 0 100%)" }} />
                      </div>
                    );
                  })}
                </div>
              );
            };

            // ── 1レーン描画: チケット以外の締切（締切の時刻に、縦の線＋下向きの三角の印） ──
            const renderOtherLane = (d: Deadline) => {
              const at = new Date(d.deadline_at);
              const day0 = new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
              const dayX = (day0 - stripStart) / MS_PER_DAY * CELL_WIDTH;
              const rawX = (at.getTime() - stripStart) / MS_PER_DAY * CELL_WIDTH;
              const x = Math.min(Math.max(rawX, dayX + 3), dayX + CELL_WIDTH - 7);
              const labelLeft = x - dayX >= 26;
              const HIT_W = 52;
              const lineAt = labelLeft ? HIT_W - 6 : 6;
              const openTip = (el: HTMLElement, cx: number, cy: number) => {
                const r = el.getBoundingClientRect();
                setTooltipPos(cx === 0 && cy === 0 ? { x: r.left + lineAt, y: r.bottom } : { x: cx, y: cy });
                setTooltipUid((cur) => (cur === d.id ? null : d.id));
              };
              return (
                <div key={d.id} data-gantt-uid={d.id} style={{ height: OTHER_LANE_H, position: "relative", cursor: "pointer" }}
                  onClick={(e) => { e.stopPropagation(); openOtherAt(d, e.clientX, e.clientY); }}>
                  <button
                    type="button"
                    aria-label={`${cleanFcTitle(d.fc_news.title)} ${d.label} ${at.getMonth() + 1}月${at.getDate()}日 ${at.getHours()}時${String(at.getMinutes()).padStart(2, "0")}分`}
                    style={{ position: "absolute", left: x - 1 - lineAt, top: 0, width: HIT_W, height: OTHER_LANE_H, padding: 0, border: 0, background: "transparent", cursor: "pointer" }}
                    onClick={(e) => { e.stopPropagation(); openTip(e.currentTarget, e.clientX, e.clientY); }}
                    onKeyDown={(e) => { if (e.key === "Escape") setTooltipUid((cur) => (cur === d.id ? null : cur)); }}
                  >
                    <span style={{ position: "absolute", ...(labelLeft ? { right: 10 } : { left: 10 }), top: 4 + (OTHER_LANE_H - LANE_H) / 2, fontSize: 9, fontWeight: 700, color: "#585f6c", whiteSpace: "nowrap", lineHeight: "18px" }}>締切</span>
                    <span style={{ position: "absolute", left: lineAt, top: 2 + (OTHER_LANE_H - LANE_H) / 2, width: 2, height: LANE_H - 4, background: "#585f6c" }}>
                      <span style={{ position: "absolute", top: -1, left: -3, width: 8, height: 6, background: "#585f6c", clipPath: "polygon(0 0, 100% 0, 50% 100%)" }} />
                    </span>
                  </button>
                </div>
              );
            };

            // ── 1レーン描画: グッズ販売期間（ドット柄） ──
            const renderGoodsLane = (g: GoodsPeriod) => {
              const gLeft = Math.max(0, (g.start!.getTime() - stripStart) / MS_PER_DAY * CELL_WIDTH);
              const gRight = Math.min(TOTAL_DAYS * CELL_WIDTH, (g.end.getTime() - stripStart) / MS_PER_DAY * CELL_WIDTH);
              const gWidth = Math.max(CELL_WIDTH / 2, gRight - gLeft);
              return (
                <div key={g.id} data-gantt-uid={g.id} style={{ height: LANE_H, position: "relative" }}>
                  <div style={{ position: "absolute", left: gLeft, width: gWidth, top: 4, height: 18, background: "#585f6c", overflow: "hidden", boxSizing: "border-box", cursor: "pointer" }}
                    onClick={(e) => { e.stopPropagation(); setTooltipPos({ x: e.clientX, y: e.clientY }); setTooltipUid((cur) => (cur === g.id ? null : g.id)); }}>
                    <svg width={gWidth} height={18} style={{ position: "absolute", inset: 0, display: "block", pointerEvents: "none" }}>
                      {Array.from({ length: Math.ceil(gWidth / 6) + 1 }, (_, c) => (
                        <g key={c}><circle cx={3 + c * 6} cy={5} r={1.1} fill="rgba(255,255,255,0.55)" /><circle cx={6 + c * 6} cy={13} r={1.1} fill="rgba(255,255,255,0.55)" /></g>
                      ))}
                    </svg>
                    <span style={{ position: "relative", fontSize: 9, fontWeight: 700, color: "rgba(255,255,255,0.95)", whiteSpace: "nowrap", lineHeight: "18px", display: "inline-block", paddingLeft: 8, paddingRight: 4 }}>グッズ販売</span>
                  </div>
                </div>
              );
            };

            // 現在時刻ラインのx座標（分単位でリアルタイム移動。minuteKey=分単位の現在時刻）
            const nowOffsetPx = (minuteKey * 60000 - stripStart) / MS_PER_DAY * CELL_WIDTH;
            const todayLineX = 16 + nowOffsetPx;

            return (
              <>
              {/* 左: イベントラベル固定列（横スクロールしても動かない） */}
              <div style={{ width: LABEL_W, flexShrink: 0, paddingLeft: 16, boxSizing: "border-box" }}>
                <div style={{ height: HEADER_SPACER }} />
                {clusters.map((c, ci) => (
                  <div key={c.key} data-other-row={othersOnly(c) ? c.others[0].id : undefined}
                    onClick={othersOnly(c) ? (e) => openOtherAt(c.others[0], e.clientX, e.clientY) : undefined}
                    style={{ height: clusterH(c), boxSizing: "border-box", display: "flex", alignItems: "center", paddingRight: 8, ...(othersOnly(c) ? { cursor: "pointer" } : {}), ...(ci > 0 ? { borderTop: "1px solid rgba(0,0,0,0.06)" } : {}) }}>
                    <span style={{ fontSize: 10, fontWeight: 800, lineHeight: 1.2, color: "#191c1d", borderLeft: "3px solid #000000", paddingLeft: 6, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } as React.CSSProperties}>
                      {c.name}
                    </span>
                  </div>
                ))}
              </div>
              {/* 右: タイムライン */}
              <div
                ref={stripRef}
                onScroll={handleStripScroll}
                style={{ overflowX: "auto", flex: 1, minWidth: 0, scrollbarWidth: "none", msOverflowStyle: "none" } as React.CSSProperties}
              >
              <div style={{ width: contentWidth, padding: "4px 16px 0" }}>
                {/* 日付ヘッダー行 */}
                <div style={{ display: "flex", gap: 4 }}>
                  {stripDates.map((d, idx) => {
                    const isToday = isSameDay(d, today);
                    const dow = d.getDay();
                    const isMonthStart = d.getDate() === 1;

                    // 選択中スタイルはここでは描かない（useEffectでDOM直接切替＝日付タップでガント全体を再構築しない）
                    return (
                      <div key={idx} style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center", width: 44 }}>
                        {isMonthStart ? (
                          <div style={{ fontSize: 8, fontWeight: 800, letterSpacing: "0.1em", color: "#000000", marginBottom: 2, textTransform: "uppercase" }}>
                            {MONTH_EN[d.getMonth()].replace(".", "")}
                          </div>
                        ) : (
                          <div style={{ height: 14 }} />
                        )}
                        <div
                          data-day-cell={d.toDateString()}
                          data-dow={dow}
                          data-bg-default={isToday ? "rgba(0,0,0,0.08)" : "transparent"}
                          onClick={() => setSelectedDate((prev) => (prev && isSameDay(prev, d) ? null : d))}
                          role={kasane ? "button" : undefined}
                          tabIndex={kasane ? 0 : undefined}
                          aria-label={kasane ? `${d.getMonth() + 1}月${d.getDate()}日(${DOW_JA[dow]})` : undefined}
                          onKeyDown={kasane ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedDate((prev) => (prev && isSameDay(prev, d) ? null : d)); } } : undefined}
                          style={{
                            width: 44,
                            padding: "4px 0",
                            textAlign: "center",
                            cursor: "pointer",
                            borderRadius: 0,
                            background: isToday ? "rgba(0,0,0,0.08)" : "transparent",
                            userSelect: "none",
                          }}
                        >
                          <div style={{ fontSize: 9, fontWeight: 700, marginBottom: 1, color: dow === 0 ? "#ba1a1a" : dow === 6 ? "#585f6c" : "#999" }}>
                            {DOW_JA[dow]}
                          </div>
                          <div style={{ fontSize: 16, fontWeight: 800, lineHeight: 1, color: dow === 0 ? "#ba1a1a" : dow === 6 ? "#585f6c" : undefined }}>
                            {d.getDate()}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* ガントバーエリア */}
                <div style={{ position: "relative", paddingTop: 8, paddingBottom: 12 }}>
                  {/* 区切り線 */}
                  <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 1, background: "rgba(0,0,0,0.06)" }} />

                  {/* 今日ライン */}
                  <div style={{
                    position: "absolute",
                    left: todayLineX - 16, // paddingを引いてrelative内の座標に
                    top: 0,
                    bottom: 0,
                    width: 1,
                    background: "#ba1a1a",
                    opacity: 0.35,
                    pointerEvents: "none",
                  }} />

                  {clusters.length === 0 ? (
                    <div style={{ height: 32, display: "flex", alignItems: "center", fontSize: 10, color: "#bbb" }}>
                      表示できる予定なし
                    </div>
                  ) : (
                    clusters.map((cluster, ci) => (
                      <div key={cluster.key} data-other-row={othersOnly(cluster) ? cluster.others[0].id : undefined}
                        onClick={othersOnly(cluster) ? (e) => openOtherAt(cluster.others[0], e.clientX, e.clientY) : undefined}
                        style={{ height: clusterH(cluster), boxSizing: "border-box", paddingTop: othersOnly(cluster) ? (OTHER_ONLY_H - OTHER_LANE_H) / 2 : 5, paddingBottom: othersOnly(cluster) && kasane ? 0 : 3, overflow: "hidden", ...(othersOnly(cluster) ? { cursor: "pointer" } : {}), ...(ci > 0 ? { borderTop: "1px solid rgba(0,0,0,0.06)" } : {}) }}>
                        {cluster.ticketRows.map(({ p, label }, ri) => renderTicketLane(p, label, ri === 0 ? (showsByGroup.get(cluster.name) ?? []) : []))}
                        {cluster.goods && renderGoodsLane(cluster.goods)}
                        {cluster.others.map(renderOtherLane)}
                      </div>
                    ))
                  )}
                </div>
              </div>
              </div>
              </>
            );
          // setSelectedDate/setTooltip*/stripRef/handleStripScrollは安定（または最新値参照に変更済み）なので依存に含めない。
          // selectedDate/tooltipUidも含めない（選択スタイルはuseEffectでDOM直接切替）
          // eslint-disable-next-line react-hooks/exhaustive-deps
          }, [stripDates, today, minuteKey, ganttPeriods, goodsPeriods, showsByGroup, allNews, newsMap, ganttGroupFilter, ganttMemberFilter, paymentByUid, paymentStartByUid, resultByUid, otherLayout, filteredDeadlines, ganttRows, kasane])}
        </div>
  </>);
  const groupBusy = !!ganttGroupFilter || !!ganttMemberFilter;
  const filterFold = (key: string) => (
    <FoldButton label="絞り込み" open={filterOpen} onToggle={() => setFilterOpen((v) => !v)} controls={`kasane-filter-${key}`} busy={groupBusy} />
  );
  const filterPanel = (key: string) => filterOpen && <div id={`kasane-filter-${key}`} className="mb-4">{ganttGroups}</div>;
  const legendFold = (key: string) => (
    <FoldButton label="凡例" open={!!legendOpen[key]} onToggle={() => toggleLegend(key)} controls={`kasane-legend-${key}`} />
  );
  const nenpyoSection = kasane ? (<>
      <section className="mb-8">
        <div className="flex flex-wrap items-center gap-x-1.5 min-h-11">
          <h2 className="flex flex-col leading-none shrink-0">
            <span className="text-sm font-black tracking-tighter">{MONTH_EN[month]}</span>
            <span className="text-[0.625rem] font-bold tracking-widest text-outline">{year}</span>
          </h2>
          <div className="shrink-0 whitespace-nowrap">{filterToggle}</div>
          <div className="ml-auto flex gap-1">{legendFold("nenpyo")}{filterFold("nenpyo")}</div>
        </div>
        {legendOpen.nenpyo && <div id="kasane-legend-nenpyo" className="mb-4">{ganttLegend}</div>}
        {filterPanel("nenpyo")}
        {ganttBody}
      </section>
  </>) : (<>
      {/* 月ヘッダー + フィルタートグル */}
      <section className="mb-8">
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="text-5xl font-black tracking-tighter leading-none">
            {MONTH_EN[month]}
          </h2>
          <span className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline">{year}</span>
        </div>

        {/* フィルター + 凡例エリア */}
        <div className="flex flex-col gap-2 mb-4">
          {/* 行1: すべて / 気になる+申込済み トグル + 凡例 */}
          <div className="flex items-center gap-3 flex-wrap">
            {filterToggle}
            {ganttLegend}
          </div>
          {/* 行2: グループフィルター */}
          {ganttGroups}
        </div>

        {ganttBody}
      </section>
  </>);
  const tooltipNode = (<>
      {/* Ganttツールチップ */}
      {tooltipUid && (() => {
        const news = newsMap.get(tooltipUid);
        const dates = deadlinesByNewsUid.get(tooltipUid) ?? {};
        const fmtDate = (d: Date) => {
          const DOW = ["日","月","火","水","木","金","土"];
          const h = d.getHours();
          const m = d.getMinutes();
          const time = (h !== 0 || m !== 0) ? ` ${h}:${String(m).padStart(2,"0")}` : "";
          return `${d.getMonth()+1}/${d.getDate()}(${DOW[d.getDay()]})${time}`;
        };
        // 重ねる形では、吹き出しを線でなく影で縁取り、タブの段より下に出す
        const tipEdge: React.CSSProperties = kasane ? { border: "none", boxShadow: "0 4px 16px rgba(0,0,0,0.12)" } : {};
        const minTop = kasane ? (document.querySelector("[data-kasane-stage]")?.getBoundingClientRect().top ?? 0) + 8 : 8;
        // ツールチップ位置: 右端対策・下半分は上向き
        const tipW = 240;
        const tipH = 200; // 最大高さ概算
        const x = tooltipPos.x + tipW > window.innerWidth - 8
          ? tooltipPos.x - tipW - 8
          : tooltipPos.x + 8;
        const y = tooltipPos.y > window.innerHeight / 2
          ? tooltipPos.y - tipH - 8
          : tooltipPos.y + 8;

        // ── チケット以外の締切のツールチップ ──
        const otherTip = otherLayout === "gantt" ? filteredDeadlines.find((d) => d.id === tooltipUid && isOtherDeadline(d)) : undefined;
        if (otherTip) {
          return (
            <div style={{ position: "fixed", inset: 0, zIndex: 50 }} onClick={() => setTooltipUid(null)}>
              <div
                style={{ position: "fixed", left: Math.max(8, x), top: Math.max(minTop, y), width: tipW, background: "#ffffff", border: "1px solid #000000", borderRadius: 0, padding: "12px 14px", zIndex: 51, fontSize: 11, ...tipEdge }}
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ fontWeight: 700, fontSize: 11, lineHeight: 1.4, marginBottom: 10, color: "#191c1d" }}>
                  {otherTip.fc_news.title}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ textTransform: "uppercase", letterSpacing: "0.05em", fontSize: "0.6875rem", fontWeight: 700, color: "#777" }}>{otherTip.label}</span>
                  <span style={{ fontWeight: 700, color: "#ba1a1a", fontSize: 10 }}>{fmtDate(new Date(otherTip.deadline_at))}</span>
                </div>
                <a
                  href={otherTip.fc_news.detail_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: "block", marginTop: 10, padding: "7px 0", textAlign: "center", background: "#000000", color: "#ffffff", borderRadius: 0, fontSize: "0.6875rem", fontWeight: 700, textDecoration: "none", letterSpacing: "0.05em", textTransform: "uppercase" }}
                  onClick={(e) => e.stopPropagation()}
                >
                  お知らせを開く →
                </a>
              </div>
            </div>
          );
        }

        // ── グッズ販売期間のツールチップ ──
        const goodsTip = goodsPeriods.find((gp) => gp.id === tooltipUid);
        if (goodsTip) {
          return (
            <div style={{ position: "fixed", inset: 0, zIndex: 50 }} onClick={() => setTooltipUid(null)}>
              <div
                style={{ position: "fixed", left: Math.max(8, x), top: Math.max(minTop, y), width: tipW, background: "#ffffff", border: "1px solid #000000", borderRadius: 0, padding: "12px 14px", zIndex: 51, fontSize: 11, ...tipEdge }}
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ fontWeight: 700, fontSize: 11, lineHeight: 1.4, marginBottom: 10, color: "#191c1d" }}>
                  {goodsTip.label}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ textTransform: "uppercase", letterSpacing: "0.05em", fontSize: "0.6875rem", fontWeight: 700, color: "#777" }}>通販開始</span>
                    <span style={{ fontWeight: 700, color: "#191c1d", fontSize: 10 }}>{fmtDate(goodsTip.start!)}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ textTransform: "uppercase", letterSpacing: "0.05em", fontSize: "0.6875rem", fontWeight: 700, color: "#777" }}>{kasane ? "通販締切" : "受付締切"}</span>
                    <span style={{ fontWeight: 700, color: "#ba1a1a", fontSize: 10 }}>{fmtDate(goodsTip.end)}</span>
                  </div>
                </div>
                {goodsTip.url && (
                  <a
                    href={goodsTip.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ display: "block", marginTop: 10, padding: "7px 0", textAlign: "center", background: "#000000", color: "#ffffff", borderRadius: 0, fontSize: "0.6875rem", fontWeight: 700, textDecoration: "none", letterSpacing: "0.05em", textTransform: "uppercase" }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    商品ページを開く →
                  </a>
                )}
              </div>
            </div>
          );
        }

        return (
          <div
            style={{ position: "fixed", inset: 0, zIndex: 50 }}
            onClick={() => setTooltipUid(null)}
          >
            <div
              style={{
                position: "fixed",
                left: Math.max(8, x),
                top: Math.max(minTop, y),
                width: tipW,
                background: "#ffffff",
                border: "1px solid #000000",
                borderRadius: 0,
                boxShadow: "none",
                padding: "12px 14px",
                zIndex: 51,
                fontSize: 11,
                ...tipEdge,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ fontWeight: 700, fontSize: 11, lineHeight: 1.4, marginBottom: 10, color: "#191c1d" }}>
                {news?.title}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                {dates.apply_start && (
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#474747", fontSize: 10 }}>
                    <span style={{ textTransform: "uppercase", letterSpacing: "0.05em", fontSize: "0.6875rem", fontWeight: 700, color: "#777" }}>申込開始</span>
                    <span style={{ fontWeight: 700, color: "#191c1d" }}>{fmtDate(dates.apply_start)}</span>
                  </div>
                )}
                {dates.apply_end && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ textTransform: "uppercase", letterSpacing: "0.05em", fontSize: "0.6875rem", fontWeight: 700, color: "#777" }}>申込締切</span>
                    <span style={{ fontWeight: 700, color: "#ba1a1a", fontSize: 10 }}>{fmtDate(dates.apply_end)}</span>
                  </div>
                )}
                {dates.payment && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ textTransform: "uppercase", letterSpacing: "0.05em", fontSize: "0.6875rem", fontWeight: 700, color: "#777" }}>入金締切</span>
                    <span style={{ fontWeight: 700, color: "#585f6c", fontSize: 10 }}>{fmtDate(dates.payment)}</span>
                  </div>
                )}
                {dates.result && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ textTransform: "uppercase", letterSpacing: "0.05em", fontSize: "0.6875rem", fontWeight: 700, color: "#777" }}>当落確認</span>
                    <span style={{ fontWeight: 700, color: "#191c1d", fontSize: 10 }}>{fmtDate(dates.result)}</span>
                  </div>
                )}
              </div>
              {news?.detail_url && (
                <a
                  href={news.detail_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "block",
                    marginTop: 10,
                    padding: "7px 0",
                    textAlign: "center",
                    background: "#000000",
                    color: "#ffffff",
                    borderRadius: 0,
                    fontSize: "0.6875rem",
                    fontWeight: 700,
                    textDecoration: "none",
                    letterSpacing: "0.05em",
                    textTransform: "uppercase",
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  申込ページを開く →
                </a>
              )}
            </div>
          </div>
        );
      })()}
  </>);
  const selectedSection = (<>
      {/* 選択日の詳細 */}
      {selectedDeadlines.length > 0 && (
        <section className="mb-12">
          <header className="flex items-center gap-4 mb-6">
            <div className="h-10 w-1 bg-primary" />
            <div>
              <span className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline">
                Selected Date
              </span>
              <h3 className="text-xl font-bold uppercase leading-none">
                {selectedDate && `${MONTH_EN[selectedDate.getMonth()].replace(".", "")} ${selectedDate.getDate()}, ${selectedDate.getFullYear()}`}
              </h3>
            </div>
          </header>
          <div className="flex flex-col gap-6">
            {selectedDeadlines.map((dl) => (
              <CalendarDeadlineCard key={dl.id} dl={dl} dimmed={isShowSkipped(dl)} quiet={!!kasane} />
            ))}
          </div>
        </section>
      )}
  </>);
  const summarySection = (<>
      {/* Daily Summary */}
      <section className="mb-12 grid grid-cols-1 md:grid-cols-2 gap-px bg-outline-variant/20">
        <div className="bg-surface py-12 pr-12">
          <h3 className="text-[0.6875rem] font-bold uppercase tracking-[0.3em] mb-4 text-outline">
            Upcoming / 3 Days
          </h3>
          <div className="flex items-baseline gap-3 mb-2">
            <span className="text-7xl font-black tracking-tighter">{upcomingActionable.length}</span>
            <span className="text-sm font-bold uppercase text-outline">Deadlines</span>
          </div>
          <div className="flex gap-3 mt-3">
            {upcomingPayment > 0 && (
              <span className="text-[0.625rem] font-bold uppercase tracking-widest px-2 py-1 bg-error text-on-error">
                入金 {upcomingPayment}件
              </span>
            )}
            {upcomingApply > 0 && (
              <span className="text-[0.625rem] font-bold uppercase tracking-widest px-2 py-1 bg-tertiary-container text-on-tertiary-container">
                申込 {upcomingApply}件
              </span>
            )}
            {upcomingActionable.length === 0 && (
              <span className="text-[0.625rem] text-outline">直近3日間に締切なし</span>
            )}
          </div>
        </div>
        <div className="bg-surface py-12 pl-12 flex flex-col justify-end">
          <div className="space-y-4">
            <div className="flex justify-between items-end">
              <span className="text-[0.625rem] font-bold uppercase">3日以内の未入金</span>
              <span className="text-xl font-bold" style={{ color: urgentPayment > 0 ? "var(--color-error)" : undefined }}>
                {urgentPayment}
              </span>
            </div>
            <div className="w-full h-1 bg-outline-variant/20">
              <div
                className="h-full bg-error"
                style={{ width: urgentPayment > 0 ? "100%" : "0%" }}
              />
            </div>
            <div className="flex justify-between items-end">
              <span className="text-[0.625rem] font-bold uppercase">本日の締切</span>
              <span className="text-xl font-bold">{todayActionable.length}</span>
            </div>
            <div className="w-full h-1 bg-outline-variant/20">
              <div className="h-full bg-primary" style={{ width: todayActionable.length > 0 ? "100%" : "0%" }} />
            </div>
          </div>
        </div>
      </section>
  </>);
  const goodsSection = (<>
      {/* ─── グッズ締切フォールバック（通販開始が照合できずガント未掲載のものだけ・慎ましく） ─── */}
      {(() => {
        const startKeys = allDeadlines
          .filter((d) => d.type === "goods_sale_start")
          .map((d) => normGoodsKey(d.fc_news.title))
          .filter(Boolean);
        const isPaired = (title: string) => {
          const k = normGoodsKey(title);
          return !!k && startKeys.some((sk) => sk === k || sk.includes(k) || k.includes(sk));
        };
        const goods = allDeadlines
          .filter((d) => d.type === "goods_sale_end" && new Date(d.deadline_at) >= now && !isPaired(d.fc_news.title))
          .sort((a, b) => new Date(a.deadline_at).getTime() - new Date(b.deadline_at).getTime());
        if (goods.length === 0) return null;
        return (
          <section className="mb-8">
            <p className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline mb-2">{kasane ? "通販締切" : "グッズ締切"}</p>
            <div className="flex flex-col">
              {goods.map((d) => {
                const end = new Date(d.deadline_at);
                const dateStr = end.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric", weekday: "short" });
                const timeStr = end.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
                return (
                  <a
                    key={d.id}
                    href={d.fc_news.detail_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 py-1.5 border-b border-outline-variant/10 text-outline hover:text-primary transition-colors"
                  >
                    <span className="material-symbols-outlined text-sm flex-shrink-0" aria-hidden={ah}>shopping_bag</span>
                    <span className="flex-1 min-w-0 truncate text-xs text-on-surface">{d.fc_news.title}</span>
                    <span className="text-[0.6875rem] flex-shrink-0">{dateStr} {timeStr}</span>
                  </a>
                );
              })}
            </div>
          </section>
        );
      })()}
  </>);
  const otherListSection = (<>
      {/* ─── チケット以外の締切（出し方が list の時だけ。グッズ締切と同じ形） ─── */}
      {otherLayout === "list" && (() => {
        const others = upcomingOthers(allDeadlines, now);
        if (others.length === 0) return null;
        return (
          <section className="mb-8">
            <h3 className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline mb-2">チケット以外の締切</h3>
            <div className="flex flex-col">
              {others.map((d) => {
                const end = new Date(d.deadline_at);
                const dateStr = end.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric", weekday: "short" });
                const timeStr = end.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
                return (
                  <a
                    key={d.id}
                    href={d.fc_news.detail_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${cleanFcTitle(d.fc_news.title)} ${d.label} ${dateStr} ${timeStr}（新しいタブで開く）`}
                    className="flex items-start gap-2 py-2.5 border-b border-outline-variant/10 text-outline hover:text-primary transition-colors"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-sm flex-shrink-0">event_note</span>
                    <span className="flex-1 min-w-0 break-words text-xs text-on-surface">{cleanFcTitle(d.fc_news.title)}</span>
                    <span className="text-[0.6875rem] flex-shrink-0 text-on-surface">{dateStr} {timeStr}</span>
                  </a>
                );
              })}
            </div>
          </section>
        );
      })()}
  </>);
  const clearAllButton = (<>
              <button
                onClick={() => setConfirmClearAll(true)}
                className="text-[0.6875rem] text-outline hover:text-primary uppercase tracking-widest cursor-pointer transition-colors"
              >
                すべて解除
              </button>
  </>);
  const clearAllConfirm = (<>
        {/* すべて解除 確認パネル */}
        {confirmClearAll && (
          <div className="mb-4 p-3 border border-error bg-error-container text-on-error-container text-sm flex flex-col gap-2">
            <p className="font-bold">気になるリストを全件削除しますか？</p>
            <div className="flex gap-2">
              <button
                onClick={() => { onWatchlistChange([]); setPendingCalendarUid(null); setConfirmClearAll(false); }}
                className="flex-1 py-2 text-xs font-bold bg-error text-on-error cursor-pointer"
              >
                削除する
              </button>
              <button
                onClick={() => setConfirmClearAll(false)}
                className="flex-1 py-2 text-xs font-bold border border-outline cursor-pointer"
              >
                キャンセル
              </button>
            </div>
          </div>
        )}
  </>);
  const watchTools = (<>
        {clearAllConfirm}

        {rowLegend}

        {/* グループフィルター */}
        {availableGroups.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-4">
            <button
              onClick={() => setWatchlistGroups([])}
              className={`px-3 py-1 text-[0.625rem] font-bold uppercase tracking-widest cursor-pointer transition-colors ${
                watchlistGroups.length === 0
                  ? "bg-primary text-on-primary-fixed"
                  : "bg-surface-container-high text-outline hover:bg-surface-container-highest hover:text-primary"
              }`}
            >
              すべて
            </button>
            {availableGroups.map((g) => {
              const active = watchlistGroups.includes(g.key);
              return (
                <button
                  key={g.key}
                  data-demo-id={g.key === 'BEYOOOOONDS' ? 'watchlist-filter-beyooooonds' : undefined}
                  onClick={() =>
                    setWatchlistGroups(
                      active
                        ? watchlistGroups.filter((k) => k !== g.key)
                        : [...watchlistGroups, g.key]
                    )
                  }
                  className={`px-3 py-1 text-[0.625rem] font-bold uppercase tracking-widest cursor-pointer transition-colors ${
                    active
                      ? "bg-primary text-on-primary-fixed"
                      : "bg-surface-container-high text-outline hover:bg-surface-container-highest hover:text-primary"
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        )}

        {/* 検索 */}
        <div className="mb-4 flex items-center gap-2 border-b border-outline-variant pb-2">
          <span className="material-symbols-outlined text-outline text-lg">search</span>
          <input
            type="text"
            placeholder="公演名で検索…"
            value={watchlistSearch}
            onChange={(e) => setWatchlistSearch(e.target.value)}
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-outline-variant"
          />
          {watchlistSearch && (
            <button onClick={() => setWatchlistSearch("")} className="material-symbols-outlined text-outline text-sm cursor-pointer">
              close
            </button>
          )}
        </div>
  </>);
  const watchSection = (<>
      {/* ─── 気になる公演 ─── */}
      <section className="mb-16">
        <header className="flex items-center gap-4 mb-6">
          <div className="h-10 w-1 bg-primary" />
          <div>
            <span className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline">
              Watchlist
            </span>
            <h3 className="text-xl font-bold uppercase leading-none">気になる公演</h3>
          </div>
          {watchlist.length > 0 && (
            <div className="ml-auto flex items-center gap-4">
              <span className="text-[0.6875rem] font-bold text-outline uppercase tracking-widest">
                {watchlist.length} 件
              </span>
                {clearAllButton}
            </div>
          )}
        </header>

        {watchTools}

        {/* リスト */}
        {watchActive.length === 0 && watchDone.length === 0 ? (
          <p className="text-sm text-outline py-8 text-center">
            {watchlistSearch ? "該当なし" : "公演の左の「気になる」を押して追加できます"}
          </p>
        ) : (
          <div className="flex flex-col gap-px">
            {watchActive.map(renderWatchRow)}
          </div>
        )}

        {/* 完了・終了済みセクション */}
        {watchDone.length > 0 && (
          <div className="mt-4">
            <button
              onClick={() => setShowCompleted((v) => !v)}
              className="flex items-center gap-2 text-[0.625rem] font-bold uppercase tracking-widest text-outline hover:text-primary cursor-pointer transition-colors py-2"
            >
              <span className="material-symbols-outlined text-sm">
                {showCompleted ? "expand_less" : "expand_more"}
              </span>
              完了・終了済み {watchDone.length}件
            </button>
            {showCompleted && (
              <div className="flex flex-col gap-px opacity-50">
                {watchDone.map(renderDoneRow)}
              </div>
            )}
          </div>
        )}
      </section>
  </>);

  if (kasane) {
    // 貼り付けの照合が終わるまでは組み立てない（手前のカードと件数を照合の前に決めないため。待つ間は動かさない）
    if (!ready) {
      return (
        <main className="flex-1 min-h-0 flex items-center justify-center text-outline text-xs uppercase tracking-widest" data-kasane-wait>
          Loading...
        </main>
      );
    }
    const nowMs = now.getTime();
    const DUE_TYPES = new Set(["apply_end", "payment", "sale_end", "other", "goods_sale_end"]);
    const grpKey = ganttGroupFilter ? GROUP_KEYS.find((k) => k.key === ganttGroupFilter) : undefined;
    const passGroup = (title: string) => (!grpKey || titleMatchesGroup(title, grpKey)) && (!ganttMemberFilter || title.includes(ganttMemberFilter));
    // これからの締切のうち、もう済ませた物（申込んだ・貼り付けで当たった公演の申込締切、入金した公演の入金締切）を除く
    const dueBase = allDeadlines
      .filter((d) => DUE_TYPES.has(d.type) && Date.parse(d.deadline_at) >= nowMs)
      .filter((d) => !(d.type === "apply_end" && isMineApplied(d.news_uid)))
      .filter((d) => !(d.type === "payment" && paidSet.has(d.news_uid)))
      .sort((a, b) => Date.parse(a.deadline_at) - Date.parse(b.deadline_at));
    const shownIds = calFilter === "mine" ? new Set(filteredDeadlines.map((d) => d.id)) : null;
    const due = dueBase.filter((d) => (!shownIds || shownIds.has(d.id)) && passGroup(d.fc_news.title));
    const nearAt = (t: number) => t >= nowMs && t - nowMs <= NEAR_MS;
    const isNear = (d: Deadline) => nearAt(Date.parse(d.deadline_at));
    const fresh = (d: Deadline) => isFresh(d.created_at, prevVisit, nowMs);
    const kLabel = (d: Deadline) => (d.type === "goods_sale_end" ? "通販締切" : d.label === "販売終了" ? "販売締切" : d.label);

    // 年表のタブ: 年表に描かれている行だけを数える（すべて/自分の公演のみ・グループ・メンバーの絞り込みも効く）
    const { gantRows, goodsRows, otherRows } = ganttRows;
    const applyEndDl = new Map<string, Deadline>();
    for (const d of filteredDeadlines) if (d.type === "apply_end") applyEndDl.set(d.news_uid, d);
    let nenNear = 0;
    let nenFresh = 0;
    for (const p of gantRows) {
      const pay = paymentByUid.get(p.newsUid);
      if ((!isMineApplied(p.newsUid) && nearAt(p.end.getTime())) || (pay && !paidSet.has(p.newsUid) && nearAt(pay.getTime()))) nenNear++;
      if (isFresh(applyEndDl.get(p.newsUid)?.created_at, prevVisit, nowMs)) nenFresh++;
    }
    for (const g of goodsRows) if (nearAt(g.end.getTime())) nenNear++;
    for (const d of otherRows) { if (isNear(d)) nenNear++; if (fresh(d)) nenFresh++; }
    const nenCount = gantRows.length + goodsRows.length + otherRows.length;

    // 申込済み・気になるの件数と印は、公演の数で数える
    const nearNews = new Set(dueBase.filter(isNear).map((d) => d.news_uid));
    const freshNews = new Set(dueBase.filter(fresh).map((d) => d.news_uid));
    const newsStat = (list: FcNewsRow[]) => ({ near: list.filter((n) => nearNews.has(n.uid)).length, fresh: list.filter((n) => freshNews.has(n.uid)).length });
    const watchedTop = watchActive.filter((n) => watchlistSet.has(n.uid));
    const watchRest = watchActive.filter((n) => !watchlistSet.has(n.uid));
    const s = {
      nenpyo: { near: nenNear, fresh: nenFresh },
      due: { near: due.filter(isNear).length, fresh: due.filter(fresh).length },
      applied: newsStat(appliedActive),
      watch: newsStat(watchedTop),
    };
    const frontOrder = kasane.cards === 4 ? (["applied", "watch", "due"] as const) : (["applied", "watch"] as const);
    const front = kasane.mae === "nenpyo" ? "nenpyo"
      : kasane.mae === "kotei" ? (kasane.cards === 4 ? "due" : "nenpyo")
      : (frontOrder.find((k) => s[k].near > 0) ?? "nenpyo");

    const fmtDue = (d: Deadline) => {
      const end = new Date(d.deadline_at);
      const dateStr = isSameDay(end, today) ? "今日" : end.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric", weekday: "short" });
      const timeStr = end.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
      return { dateStr, timeStr };
    };
    // 締切順のリンクは公式サイト（https://www.upfc.jp）の物だけ
    const safeHref = (u: string | undefined) => (u && u.startsWith("https://www.upfc.jp/") ? u : undefined);
    const dueRow = (d: Deadline) => {
      const { dateStr, timeStr } = fmtDue(d);
      const near = isNear(d);
      const href = safeHref(d.fc_news.detail_url);
      const title = cleanFcTitle(d.fc_news.title);
      const inner = (<>
        <span className={`w-14 flex-shrink-0 text-[0.6875rem] font-bold leading-tight ${near ? "text-error" : "text-on-surface"}`}>
          {dateStr}<br />{timeStr}
        </span>
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-1.5 text-[0.625rem] font-bold tracking-widest text-outline">
            {kLabel(d)}
            {fresh(d) && <span className="px-1 leading-4 bg-primary text-on-primary-fixed">新着</span>}
          </span>
          <span className="block text-xs text-on-surface break-words">{title}</span>
        </span>
      </>);
      const cls = "flex items-start gap-3 px-3 py-2.5 bg-surface-container-low";
      const name = `${kLabel(d)} ${dateStr} ${timeStr} ${title}${fresh(d) ? " 新着" : ""}`;
      return href ? (
        <a key={d.id} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${name}（新しいタブで開く）`} className={`${cls} hover:bg-surface-container transition-colors`}>
          {inner}
        </a>
      ) : (
        <div key={d.id} className={cls}>{inner}</div>
      );
    };
    const nearList = due.filter(isNear);
    const laterList = due.filter((d) => !isNear(d));
    const dueEmpty = groupBusy ? "絞り込みに当たる締切はありません" : calFilter === "mine" ? "自分の公演の締切はありません" : "これからの締切はありません";
    const dueCard = (
      <div className="pt-1 pb-6">
        <div className="flex flex-wrap items-center gap-x-2 min-h-11">
          <div className="shrink-0 whitespace-nowrap">{filterToggle}</div>
          <div className="ml-auto flex gap-2">{filterFold("due")}</div>
        </div>
        {filterPanel("due")}
        {due.length === 0 ? (
          <p className="text-sm text-outline py-8 text-center">{dueEmpty}</p>
        ) : (
          <>
            {nearList.length > 0 && (
              <section className="mt-2 mb-6">
                <h3 className="text-[0.6875rem] font-bold uppercase tracking-widest text-error mb-1">間近（3日以内）</h3>
                <div className="flex flex-col gap-px">{nearList.map(dueRow)}</div>
              </section>
            )}
            {laterList.length > 0 && (
              <section className="mt-2">
                <h3 className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline mb-1">4日目以降</h3>
                <div className="flex flex-col gap-px">{laterList.map(dueRow)}</div>
              </section>
            )}
          </>
        )}
      </div>
    );

    const doneToggle = (open: boolean, onClick: () => void, n: number) => (
      <button
        type="button"
        onClick={onClick}
        aria-expanded={open}
        className="flex items-center gap-2 min-h-11 text-[0.625rem] font-bold uppercase tracking-widest text-outline hover:text-primary cursor-pointer transition-colors"
      >
        <span className="material-symbols-outlined text-sm" aria-hidden="true">{open ? "expand_less" : "expand_more"}</span>
        完了・終了済み {n}件
      </button>
    );

    const appliedCard = (go: KasaneGo) => (
      <div className="pt-1 pb-6">
        <div className="flex items-center min-h-11">
          <div className="ml-auto flex gap-2">{legendFold("applied")}</div>
        </div>
        {legendOpen.applied && <div id="kasane-legend-applied">{rowLegend}</div>}
        {appliedActive.length === 0 ? (
          <div className="py-6 flex flex-col items-center gap-3 text-center">
            <p className="text-sm text-outline">申込済みの公演はまだありません</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => go("watch")}
                className="min-h-11 px-4 text-[0.6875rem] font-bold tracking-widest bg-primary text-on-primary-fixed hover:bg-secondary cursor-pointer transition-colors"
              >気になるのカードへ</button>
              {onGoImport && (
                <button
                  type="button"
                  onClick={onGoImport}
                  className="min-h-11 px-4 text-[0.6875rem] font-bold tracking-widest bg-surface-container text-on-surface hover:bg-surface-container-high cursor-pointer transition-colors"
                >IMPORT へ</button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-px">{appliedActive.map(renderWatchRow)}</div>
        )}
        {appliedDone.length > 0 && (
          <div className="mt-4">
            {doneToggle(showAppliedDone, () => setShowAppliedDone((v) => !v), appliedDone.length)}
            {showAppliedDone && <div className="flex flex-col gap-px opacity-50">{appliedDone.map(renderDoneRow)}</div>}
          </div>
        )}
      </div>
    );

    const watchCard = (
      <div className="pt-1 pb-6">
        <div className="flex flex-wrap items-center gap-x-3 min-h-11">
          <span className="text-[0.6875rem] font-bold text-outline uppercase tracking-widest">{watchedTop.length} 件</span>
          <div className="ml-auto flex gap-1">{legendFold("watch")}{filterFold("watch")}</div>
        </div>
        {legendOpen.watch && <div id="kasane-legend-watch">{rowLegend}</div>}
        {filterPanel("watch")}
        {watchedTop.length > 0 ? (
          <div className="flex flex-col gap-px">{watchedTop.map(renderWatchRow)}</div>
        ) : (
          <p className="text-sm text-outline py-6 text-center">{groupBusy ? "該当なし" : "公演の左の「気になる」を押して追加できます"}</p>
        )}
        {watchlist.length > 0 && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="min-h-11 text-[0.6875rem] text-outline hover:text-primary tracking-widest cursor-pointer transition-colors"
            >気になるをすべて外す</button>
          </div>
        )}
        {clearAllConfirm}
        {watchRest.length > 0 && (
          <section className="mt-4">
            <h3 className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline mb-1">受付中の公演</h3>
            <div className="flex flex-col gap-px">{watchRest.map(renderWatchRow)}</div>
          </section>
        )}
        {watchDone.length > 0 && (
          <div className="mt-4">
            {doneToggle(showCompleted, () => setShowCompleted((v) => !v), watchDone.length)}
            {showCompleted && <div className="flex flex-col gap-px opacity-50">{watchDone.map(renderDoneRow)}</div>}
          </div>
        )}
      </div>
    );

    // 日付の詳細は窓として出す（名前・閉じ込め・奥は押せない）
    const selLabel = selectedDate ? `${selectedDate.getMonth() + 1}月${selectedDate.getDate()}日(${DOW_JA[selectedDate.getDay()]})の締切` : "";
    const trapTab = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== "Tab") return;
      const f = [...e.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
      if (f.length === 0) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const selectedOverlay = dateDialogOpen && (
      <div
        ref={dateDialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={selLabel}
        onKeyDown={trapTab}
        className="absolute inset-0 z-10 bg-surface-container-lowest overflow-y-auto overscroll-contain px-4 pt-4"
        data-kasane-selected
      >
        <button
          type="button"
          data-dialog-close
          onClick={() => setSelectedDate(null)}
          aria-label="閉じる"
          className="absolute top-2 right-2 w-11 h-11 flex items-center justify-center material-symbols-outlined text-outline hover:text-primary cursor-pointer transition-colors"
        >close</button>
        {selectedSection}
      </div>
    );

    const ganttBusy = groupBusy || calFilter === "mine";
    const cards: KasaneCard[] = [
      { key: "nenpyo", label: "年表", count: nenCount, ...s.nenpyo, busy: ganttBusy, content: <div className="pt-1">{nenpyoSection}{goodsSection}</div>, overlay: selectedOverlay || undefined },
      ...(kasane.cards === 4 ? [{ key: "due", label: "締切順", count: due.length, ...s.due, busy: ganttBusy, content: dueCard }] : []),
      { key: "applied", label: "申込済み", count: appliedActive.length, ...s.applied, content: appliedCard },
      { key: "watch", label: "気になる", count: watchedTop.length, ...s.watch, busy: groupBusy, content: watchCard },
    ];

    return (
      <main className="flex-1 min-h-0 flex flex-col w-full max-w-4xl mx-auto pt-3" data-kasane={kasane.cards}>
        <Kasane cards={cards} front={front} ugoki={kasane.ugoki} modal={dateDialogOpen} />
        <p className="sr-only" aria-live="polite" data-kasane-live>{liveMsg}</p>
        {tooltipNode}
      </main>
    );
  }

  return (
    <main className="max-w-4xl mx-auto px-4 md:px-0 pb-8">
      {nenpyoSection}

      {tooltipNode}

      {selectedSection}

      {summarySection}

      {goodsSection}

      {otherListSection}

      {watchSection}
    </main>
  );
}

function CalendarDeadlineCard({ dl, dimmed = false, quiet = false }: { dl: Deadline; dimmed?: boolean; quiet?: boolean }) {
  const deadline = new Date(dl.deadline_at);
  const now = new Date();
  const diffDays = (deadline.getTime() - now.getTime()) / 86400000;
  const isUrgent = diffDays >= 0 && diffDays < 3;

  const isEvent = dl.type === "event";
  // 座標が引けない会場は、当日詰まないように予定メモへ地図検索リンクを入れる
  const geo = geoForLocation(dl.location);
  // 公演は開場時刻があれば予定の開始＝開場（通知もiOSの出発時刻も開場着基準になる）
  const openAt = isEvent && dl.open_at ? new Date(dl.open_at) : null;
  const calEvent: IcsEvent = {
    uid: dl.id + "@hop-up-tools",
    summary: "【" + dl.label + "】" + cleanFcTitle(dl.fc_news.title),
    description: dl.fc_news.title + doorsLine(dl) + "\n" + dl.fc_news.detail_url +
      (dl.location && !geo ? "\n地図で探す: " + mapSearchUrl(dl.location) : ""),
    dtstart: isEvent ? (openAt ?? deadline) : new Date(deadline.getTime() - 3600000),
    dtend: isEvent ? new Date(deadline.getTime() + 7200000) : deadline,
    location: dl.location ?? undefined,
    geo,
  };

  const timeStr = deadline.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });

  return (
    <div
      className={`p-6 border-l-4 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-surface-container-lowest ${dimmed ? "border-outline-variant" : isUrgent ? "border-tertiary" : "border-primary"}`}
      style={dimmed ? { opacity: 0.45 } : undefined}
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          {isUrgent && (
            <span className="bg-tertiary-container text-on-tertiary-container text-[0.625rem] font-bold px-2 py-0.5 uppercase tracking-tighter">
              Today
            </span>
          )}
          <span className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline">
            {TYPE_LABEL_EN[dl.type] ?? dl.label}
          </span>
          <span className="text-[0.6875rem] text-outline">{timeStr}</span>
        </div>
        <h4 className="text-base font-bold leading-tight">
          <a
            href={dl.fc_news.detail_url}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
          >
            {dl.fc_news.title.length > 50
              ? dl.fc_news.title.slice(0, 50) + "…"
              : dl.fc_news.title}
          </a>
        </h4>
        <p className="text-xs text-on-surface-variant">{dl.fc_news.category}</p>
        {dl.location && (
          <p className="text-xs text-outline flex items-center gap-1">
            <span className="material-symbols-outlined text-sm" aria-hidden={quiet ? true : undefined}>place</span>{dl.location}
          </p>
        )}
      </div>
      <div className="flex items-center gap-3">
        <AddOrSyncButton dl={dl} event={calEvent} past={diffDays < 0} demoid="watchlist-add-calendar-btn" />
      </div>
    </div>
  );
}

// ─── 画面D: 購読 ──────────────────────────────────────────

const SUBSCRIPTION_TYPES_TO_SUBSCRIBE = ["apply_start", "apply_end", "result", "payment_start", "payment", "sale_start", "sale_end", "event", "goods_sale_end"];

// 推しを登録していれば自動チェックする「申込前に動く」種別
const FAVORITE_ACTIONABLE_TYPES = ["apply_start", "apply_end", "sale_start", "sale_end", "event", "goods_sale_end"];

// 申込「確定」状態（もう申込締切の通知は要らない）を表すstatusキーワード
const APPLIED_STATUS_KEYWORDS = ["申込済", "当選", "落選", "入金済", "入金待ち", "当選取消"];

// 公演の出発通知設定（ユーザー設定）。
// hours = 当日「◯時間前」(1〜24・null=当日の通知なし)、dayBefore = 前日にも通知。
// 時間はネイティブselectで選ぶ＝iPhoneではホイールUIになる。
// 型は ../../lib/icsCore の EventLeadSetting と共通（注文票としてサーバーへ送るため）。
// 既定値と読み込みは subscriptionStore に集約した（設定値の出入口を1箇所にするため）。
const EVENT_LEAD_HOURS = Array.from({ length: 24 }, (_, i) => i + 1);

// 行に表示する現在値。開場が分かる公演は「開場の」、無ければ「開場(推定)の」（実態通りのラベル）。
// 開場が取れていない公演は、種類ごとの見積もり分だけ開演から巻き戻した時刻を「仮の開場」として
// 通知の基準にしている（supabase/functions/_shared/icsAssemble.ts の doorsGapMinutes）。
// 通知(VALARM)そのものの組み立ては注文票を受け取ったサーバー側で行う。ここは画面表示用の文言だけ。
function leadLabel(lead: EventLeadSetting, hasOpenTime: boolean): string {
  if (lead.hours == null && !lead.dayBefore) return "なし";
  const parts: string[] = [];
  if (lead.dayBefore) parts.push("前日");
  if (lead.hours != null) parts.push((hasOpenTime ? "開場の" : "開場(推定)の") + lead.hours + "時間前");
  return parts.join("＋");
}

// ─── 推し（favorites）によるタイトル自動マッチ ────────────────
// ③全体イベント用キーワード（全グループ出演 → 推しがいれば該当）
const WHOLE_EVENT_KEYWORDS = ["ハロ！コン", "ハロコン", "ひなフェス", "Hello! Project 20", "ハロー！プロジェクト 20"];

// グループ名 → タイトル中の検出キー（GROUP_KEYS と同じ語幹）
const GROUP_TITLE_KEYS: Record<string, string[]> = {
  "モーニング娘。'26": ["モーニング娘"],
  "アンジュルム": ["アンジュルム"],
  "Juice=Juice": ["Juice=Juice"],
  "つばきファクトリー": ["つばきファクトリー"],
  "BEYOOOOONDS": ["BEYOOOOONDS", "CHICA#TETSU", "雨ノ森 川海", "SeasoningS"],
  "OCHA NORMA": ["OCHA NORMA"],
  "ロージークロニクル": ["ロージークロニクル"],
};

const OG_NAME_LIST = OG_MEMBERS.map((m) => m.name);

function favoritesAreEmpty(f: Favorites): boolean {
  return f.members.length === 0 && f.groups.length === 0;
}

// タイトルが推し（①メンバー名 ②グループ名 ③全体イベント）に該当するか
function titleMatchesFavorites(title: string, f: Favorites): boolean {
  // ① 推しメンバー名
  if (f.members.some((name) => title.includes(name))) return true;
  // ② 推しグループ名（OG枠は OGメンバー名のいずれか）
  for (const g of f.groups) {
    if (g === OG_GROUP_LABEL) {
      if (OG_NAME_LIST.some((name) => title.includes(name))) return true;
    } else {
      const keys = GROUP_TITLE_KEYS[g];
      if (keys && keys.some((k) => title.includes(k))) return true;
    }
  }
  // ③ 全体イベント（推しを1人でも登録していれば）
  if (!favoritesAreEmpty(f) && WHOLE_EVENT_KEYWORDS.some((k) => title.includes(k))) return true;
  return false;
}

// 締切リストを公演キーで束ねる（出現順＝最早締切順を維持）
function groupDeadlinesByEvent(deadlines: Deadline[]): { key: string; deadlines: Deadline[] }[] {
  const map = new Map<string, Deadline[]>();
  for (const dl of deadlines) {
    const key = eventGroupKey(dl.fc_news.title);
    const arr = map.get(key);
    if (arr) arr.push(dl);
    else map.set(key, [dl]);
  }
  return [...map.entries()].map(([key, dls]) => ({ key, deadlines: dls }));
}

// 公演（回）が2つ以上ある公演グループ（eventGroupKey）の集合。
// ＝1日2〜3部 or 複数日程。これらは「行く回」をユーザーに選ばせる＝チェック初期OFF対象。
// 単独公演（回が1つ）はこの集合に入らない＝従来どおり自動ON。区別は eventTwinKey（公演キー＋開演時刻）の数。
function multiShowGroupKeys(deadlines: Deadline[]): Set<string> {
  const byGroup = new Map<string, Set<string>>();
  for (const dl of deadlines) {
    if (dl.type !== "event") continue;
    const g = eventGroupKey(dl.fc_news.title);
    if (!byGroup.has(g)) byGroup.set(g, new Set());
    byGroup.get(g)!.add(eventTwinKey(dl));
  }
  const multi = new Set<string>();
  for (const [g, keys] of byGroup) if (keys.size >= 2) multi.add(g);
  return multi;
}

function computeDefaultIncluded(
  deadlines: Deadline[],
  matchResults: MatchResult[],
  watchlistSet: Set<string>,
  appliedSet: Set<string>,
  paidSet: Set<string>,
  favorites: Favorites,
): Set<string> {
  const now = new Date();
  const statusByNewsUid = new Map<string, string>();
  for (const r of matchResults) {
    for (const m of r.matched) {
      statusByNewsUid.set(m.uid, r.parsed.status);
    }
  }

  // 自分が関わる公演（貼った/申込済/入金済）の eventGroupKey 集合。
  // 部や当落で出し分けず、この公演グループの「これから来る予定」は全部チェックする方針。
  // （過去の締切は下の時間フィルタで自然に除外されるので、入金済の人に過ぎた申込締切が出る等は起きない）
  const involvedGroups = new Set<string>();
  // 申込が確定した news_uid（申込締切の通知はもう不要）／入金済の news_uid（入金締切も不要）。
  // ※ news_uid 単位で判定。グループ単位で消すと二次募集・別部を巻き込むのでNG。
  const appliedUids = new Set<string>();
  const paidUids = new Set<string>();
  for (const dl of deadlines) {
    const st = statusByNewsUid.get(dl.news_uid) ?? "";
    const involved = statusByNewsUid.has(dl.news_uid) || appliedSet.has(dl.news_uid) || paidSet.has(dl.news_uid);
    if (involved) involvedGroups.add(eventGroupKey(dl.fc_news.title));
    if (appliedSet.has(dl.news_uid) || paidSet.has(dl.news_uid) || APPLIED_STATUS_KEYWORDS.some((k) => st.includes(k))) {
      appliedUids.add(dl.news_uid);
    }
    if (paidSet.has(dl.news_uid) || st.includes("入金済")) paidUids.add(dl.news_uid);
  }

  // 複数回公演グループ（行く回を選ばせる＝初期OFF対象）。単独公演は含まれない＝従来どおり自動ON。
  const multiGroups = multiShowGroupKeys(deadlines);

  const included = new Set<string>();
  for (const dl of deadlines) {
    if (new Date(dl.deadline_at) < now) continue;
    if (!SUBSCRIPTION_TYPES_TO_SUBSCRIBE.includes(dl.type)) continue;
    // 複数回ある公演（1日2〜3部 or 複数日程）は常に初期OFF＝行く回をユーザーが選ぶ（全通で一括ONも可）。
    // 単独公演・締切類は従来どおり下のロジックでON。気になる経由でも一貫してOFFにするため先頭でガード。
    if (dl.type === "event" && multiGroups.has(eventGroupKey(dl.fc_news.title))) continue;

    // 関わる公演 = 二次/追加受付・公演予定・グッズ含め、未来の予定を全部ON
    if (involvedGroups.has(eventGroupKey(dl.fc_news.title))) {
      // 申込済→申込締切は配信しない。ただし貼り付けからの判定だけのときは、2次・追加受付の締切は入れる
      // （貼り付けは先行と2次受付の両方の記事に当たるため）。画面で「申込んだ」「入金済み」を押した記録は尊重する
      if (dl.type === "apply_end" && appliedUids.has(dl.news_uid)
        && (appliedSet.has(dl.news_uid) || paidSet.has(dl.news_uid) || !LATER_ROUND_RE.test(dl.fc_news.title))) continue;
      // 入金済→入金締切は配信しない。申込締切と同じく、貼り付けからの判定だけなら2次・追加受付の締切は入れる
      if (dl.type === "payment" && paidUids.has(dl.news_uid)
        && (paidSet.has(dl.news_uid) || !LATER_ROUND_RE.test(dl.fc_news.title))) continue;
      included.add(dl.id);
      continue;
    }

    // 推し・気になる = 申込前に動く予定だけON
    if (watchlistSet.has(dl.news_uid) || titleMatchesFavorites(dl.fc_news.title, favorites)) {
      if (FAVORITE_ACTIONABLE_TYPES.includes(dl.type)) included.add(dl.id);
    }
  }
  return included;
}

function statusBadgeFor(newsUid: string, title: string, matchResults: MatchResult[], appliedSet: Set<string>, paidSet: Set<string>): { label: string; tone: "primary" | "muted" | "danger" } | null {
  // 2次・追加受付の記事には貼り付けの結果（先行の当選・入金済・落選）を当てない。
  // 申込状況には公演名しか無く、先行と2次の両方の記事に当たってしまうため（Hop 決定 2026-09-29）
  const m = LATER_ROUND_RE.test(title) ? undefined : matchResults.find((r) => r.matched.some((mm) => mm.uid === newsUid));
  if (m) {
    if (m.parsed.status.includes("入金済")) return { label: "入金済", tone: "muted" };
    if (m.parsed.status.includes("当選")) return { label: "当選", tone: "primary" };
    if (m.parsed.status.includes("落選")) return { label: "落選", tone: "danger" };
    return { label: "申込済み", tone: "primary" };
  }
  if (paidSet.has(newsUid)) return { label: "入金済", tone: "muted" };
  if (appliedSet.has(newsUid)) return { label: "申込済み", tone: "primary" };
  return null;
}

// Android の同期画面で「追加」を押した締切の id 一覧（端末内のみ）
const GCAL_OPENED_KEY = "fc-gcal-opened";

/** 貼り付けた同期URL（https:// と webcal:// のどちらでも）か、slug そのものから slug を取り出す。取れなければ null */
function slugFromSyncUrl(input: string): string | null {
  const m = input.trim().match(/^(?:(?:https?|webcal):\/\/\S*\/fc-ics\/)?([a-z0-9]{32})(?:\.ics)?(?:[?#]\S*)?$/);
  return m ? m[1] : null;
}

/** 端末の一覧（fc-paid・fc-watchlist）に足す。読み書きに失敗しても止めない */
function mergeStoredList(key: string, add: unknown) {
  if (!Array.isArray(add)) return;
  try {
    const cur: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    const base = Array.isArray(cur) ? cur.filter((x): x is string => typeof x === "string") : [];
    const extra = add.filter((x): x is string => typeof x === "string");
    localStorage.setItem(key, JSON.stringify([...new Set([...base, ...extra])]));
  } catch { /* ignore */ }
}

function SubscribeScreen({
  allDeadlines,
  matchResults,
  watchlist,
  onWatchlistChange,
  applied,
  onAppliedChange,
  paid,
  saver,
}: {
  allDeadlines: Deadline[];
  matchResults: MatchResult[];
  watchlist: string[];
  onWatchlistChange: (uids: string[]) => void;
  applied: string[];
  onAppliedChange: (uids: string[]) => void;
  paid: string[];
  saver: SubscriptionSaver;
}) {
  const watchlistSet = useMemo(() => new Set(watchlist), [watchlist]);
  const appliedSet = useMemo(() => new Set(applied), [applied]);
  const paidSet = useMemo(() => new Set(paid), [paid]);

  const [slug, setSlug] = useState<string | null>(() => readInputs().slug);
  const [retention, setRetention] = useState<RetentionMode>(() => readInputs().retention);
  // 公演の出発通知（全体の既定値＋公演ごとの上書き）
  const [eventLead, setEventLead] = useState<EventLeadSetting>(readEventLead);
  const [eventLeadOverrides, setEventLeadOverrides] = useState<Record<string, EventLeadSetting>>(readEventLeadOverrides);
  const [includedIds, setIncludedIds] = useState<Set<string>>(() => new Set(readInputs().includedIds));
  // 端末の一覧がこの画面の外（気になるの自動追加・同期に入れる等）で書き換わったら読み直す。
  // 古い画面の値のまま付け外しすると、足された予定を「自分で外した」と誤って記録してしまうため
  useEffect(() => onInputsChanged(() => setIncludedIds(new Set(readIncludedIds()))), []);
  const [favorites, setFavorites] = useState<Favorites>(() => {
    try {
      const saved = localStorage.getItem("fc-sub-favorites");
      if (saved) {
        const v = JSON.parse(saved);
        return { members: v.members ?? [], groups: v.groups ?? [] };
      }
    } catch { /* ignore */ }
    return { members: [], groups: [] };
  });
  const [initialized, setInitialized] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [publishedUrls, setPublishedUrls] = useState<SubscriptionUrls | null>(() => slug ? subscriptionUrls(slug) : null);
  const [copied, setCopied] = useState(false);
  // Android の Google カレンダーアプリは同期用URL（購読）を登録できないため、1件ずつ追加する一覧に置き換える。
  // ?device=android で Android 扱いにできる（確認用）
  const [isAndroid] = useState(() => {
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("device") === "android") return true;
    return typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
  });
  // Android: 追加画面を開いた締切の id（この端末に記録）
  const [gcalOpened, setGcalOpened] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(GCAL_OPENED_KEY) ?? "[]")); } catch { return new Set(); }
  });
  // Android: 「パソコンで同期用URLを登録する」で既存の同期用URLの欄を開いているか
  const [showPcSync, setShowPcSync] = useState(false);
  // 前に発行した同期URLからの引き継ぎ（まだURLが無い時だけ出す）
  const [showRestore, setShowRestore] = useState(false);
  const [restoreInput, setRestoreInput] = useState("");
  const [restoring, setRestoring] = useState(false);
  // バックアップの読み込みの失敗は、押したボタンのそばに出す（同期用URLの欄のエラーは画面の上の方で見えないため）
  const [backupError, setBackupError] = useState<string | null>(null);
  const backupFileRef = useRef<HTMLInputElement>(null);
  // 自動保存の表示。送信は「画面を離れたとき」が主役で、開いたままのときは保険が働く。
  // 触っている間は saveState が idle のままなので、ここには何も出ない。
  const saveState = saver.saveState;

  // ?focus=<公演キー>: 予定メモの「通知の変更」リンクから該当公演へ直行（スクロール＋一瞬ハイライト）
  const [searchParams, setSearchParams] = useSearchParams();
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  const [highlightKey, setHighlightKey] = useState<string | null>(null);
  useEffect(() => {
    const f = searchParams.get("focus");
    if (!f) return;
    setPendingFocus(f);
    // 消費したらURLから外す（リロード・履歴戻りで毎回スクロールさせない）
    const next = new URLSearchParams(searchParams);
    next.delete("focus");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  // 初回マウント時、保存済みincludedが無い場合だけ自動デフォルト計算
  useEffect(() => {
    if (initialized) return;
    if (allDeadlines.length === 0) return;
    const saved = (() => { try { return localStorage.getItem("fc-sub-included"); } catch { return null; } })();
    if (saved) {
      setInitialized(true);
      return;
    }
    // 最初の選択は端末にも保存する。送信の係と自動追加は端末の一覧を正とするため、
    // 画面の中だけに置くと、初回の発行が空で送られたり自動追加で消えたりする（2026-09-28 QA）
    const initial = computeDefaultIncluded(allDeadlines, matchResults, watchlistSet, appliedSet, paidSet, favorites);
    setIncludedIds(initial);
    writeIncludedIds(initial);
    setInitialized(true);
  }, [allDeadlines, matchResults, watchlistSet, appliedSet, paidSet, favorites, initialized]);

  // 付け外しはすべてここを通る。外した予定は「外した記録」に残し、入れ直したら記録から消す。
  // 自動で足す処理（推し・貼り付け）はこの記録を飛ばす。記録が無いと、開くたびに貼り付けの判定が
  // やり直されて、外した予定が戻ってしまう（2026-09-28 QA で確認・Hop 決定で合流前に直す）
  // recordDismissed=false は推しの解除でまとめて外す時。推しをやめた結果で外れただけなので、
  // 同じ推しを登録し直したら戻す（Hop 決定 2026-09-28）
  function persistIncluded(next: Set<string>, recordDismissed = true) {
    const dismissed = readDismissedIds();
    // 外した物の判定は、画面の手元の値でなく端末に保存された最新の一覧と比べる
    if (recordDismissed) for (const id of readIncludedIds()) if (!next.has(id)) dismissed.add(id);
    for (const id of next) dismissed.delete(id);
    writeDismissedIds(dismissed);
    setIncludedIds(next);
    writeIncludedIds(next);
  }

  function persistFavorites(next: Favorites) {
    setFavorites(next);
    try { localStorage.setItem("fc-sub-favorites", JSON.stringify(next)); } catch { /* ignore */ }
  }

  // 推しを解除したら、その推し由来で付いたチェックをまとめて外すか確認する。
  // 残ってる推しにも一致する予定、Importで貼った/申込済/入金済/気になる登録の予定は外さない（推し以外の理由を尊重）。
  function handleFavoritesChange(next: Favorites) {
    const removed: Favorites = {
      members: favorites.members.filter((m) => !next.members.includes(m)),
      groups: favorites.groups.filter((g) => !next.groups.includes(g)),
    };
    persistFavorites(next);
    if (favoritesAreEmpty(removed)) return;
    const matchedNewsUids = new Set(matchResults.flatMap((r) => r.matched.map((m) => m.uid)));
    const now = new Date();
    const toRemove: string[] = [];
    for (const dl of allDeadlines) {
      if (!includedIds.has(dl.id)) continue;
      if (new Date(dl.deadline_at) < now) continue;
      if (!titleMatchesFavorites(dl.fc_news.title, removed)) continue;
      if (titleMatchesFavorites(dl.fc_news.title, next)) continue;
      if (matchedNewsUids.has(dl.news_uid) || appliedSet.has(dl.news_uid) || paidSet.has(dl.news_uid) || watchlistSet.has(dl.news_uid)) continue;
      toRemove.push(dl.id);
    }
    if (toRemove.length === 0) return;
    const names = [...removed.members, ...removed.groups].join("・");
    if (!confirm("「" + names + "」に一致する予定のチェックをまとめて外しますか？")) return;
    persistIncluded(new Set([...includedIds].filter((id) => !toRemove.includes(id))), false);
  }

  // 推しを追加・変更したら、該当する「申込前に動く」予定を自動でチェックに追加（追加のみ・手動の外しは尊重）
  useEffect(() => {
    if (!initialized) return;
    if (favoritesAreEmpty(favorites)) return;
    const multiGroups = multiShowGroupKeys(allDeadlines); // 複数回公演は自動追加しない（行く回はユーザーが選ぶ）
    const dismissed = readDismissedIds();
    const now = new Date();
    const toAdd: string[] = [];
    for (const dl of allDeadlines) {
      if (new Date(dl.deadline_at) < now) continue;
      if (!FAVORITE_ACTIONABLE_TYPES.includes(dl.type)) continue;
      if (includedIds.has(dl.id) || dismissed.has(dl.id)) continue; // 自分で外した予定は戻さない
      if (dl.type === "event" && multiGroups.has(eventGroupKey(dl.fc_news.title))) continue; // 複数回公演は初期OFF維持
      if (titleMatchesFavorites(dl.fc_news.title, favorites)) toAdd.push(dl.id);
    }
    // 土台は端末に保存された最新の一覧（同じ描画でもう一方の自動追加が先に書いた分を消さないため）
    if (toAdd.length > 0) persistIncluded(new Set([...readIncludedIds(), ...toAdd]));
    // includedIds は依存に含めない（追加のたびに再発火させない）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favorites, initialized, allDeadlines]);

  // Importで貼り直したら、その公演グループの未来の予定を自動でチェックに追加（追加のみ・手動の外しは尊重）
  useEffect(() => {
    if (!initialized) return;
    if (matchResults.length === 0) return;
    const matchedUids = new Set(matchResults.flatMap((r) => r.matched.map((m) => m.uid)));
    const statusByUid = new Map<string, string>();
    for (const r of matchResults) for (const m of r.matched) statusByUid.set(m.uid, r.parsed.status);
    const isApplied = (uid: string) => appliedSet.has(uid) || paidSet.has(uid) || APPLIED_STATUS_KEYWORDS.some((k) => (statusByUid.get(uid) ?? "").includes(k));
    const isPaid = (uid: string) => paidSet.has(uid) || (statusByUid.get(uid) ?? "").includes("入金済");
    const involved = new Set<string>();
    for (const dl of allDeadlines) {
      if (matchedUids.has(dl.news_uid)) involved.add(eventGroupKey(dl.fc_news.title));
    }
    if (involved.size === 0) return;
    const multiGroups = multiShowGroupKeys(allDeadlines); // 複数回公演は自動追加しない（行く回はユーザーが選ぶ／全通）
    const dismissed = readDismissedIds();
    const now = new Date();
    const toAdd: string[] = [];
    for (const dl of allDeadlines) {
      if (new Date(dl.deadline_at) < now) continue;
      if (!SUBSCRIPTION_TYPES_TO_SUBSCRIBE.includes(dl.type)) continue;
      if (includedIds.has(dl.id) || dismissed.has(dl.id)) continue; // 自分で外した予定は戻さない
      if (dl.type === "event" && multiGroups.has(eventGroupKey(dl.fc_news.title))) continue; // 複数回公演は初期OFF維持
      // 申込済→申込締切は再追加しない。ただし貼り付けからの判定だけのときは、2次・追加受付の締切は入れる（要らなければ外せる）。
      // 貼り付けの公演名は先行の記事と2次受付の記事の両方に当たり、両方が申込済みに見えるため（2026-09-28 QA・Hop 決定）。
      // 画面で「申込んだ」を押して外した物は、開き直しても戻さない
      if (dl.type === "apply_end" && isApplied(dl.news_uid)
        && (appliedSet.has(dl.news_uid) || paidSet.has(dl.news_uid) || !LATER_ROUND_RE.test(dl.fc_news.title))) continue;
      // 入金済→入金締切は再追加しない。申込締切と同じく、貼り付けからの判定だけなら2次・追加受付の締切は入れる
      if (dl.type === "payment" && isPaid(dl.news_uid)
        && (paidSet.has(dl.news_uid) || !LATER_ROUND_RE.test(dl.fc_news.title))) continue;
      if (involved.has(eventGroupKey(dl.fc_news.title))) toAdd.push(dl.id);
    }
    if (toAdd.length > 0) persistIncluded(new Set([...readIncludedIds(), ...toAdd]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchResults, initialized, allDeadlines]);

  // 外した記録から、もう締切の一覧に無い古い予定を捨てる（記録が増え続けないように）。
  // 一覧の取得に失敗して空の時は捨てない（全部消えてしまうため）
  useEffect(() => {
    if (allDeadlines.length === 0) return;
    const known = new Set(allDeadlines.map((dl) => dl.id));
    const dismissed = readDismissedIds();
    const kept = [...dismissed].filter((id) => known.has(id));
    if (kept.length !== dismissed.size) writeDismissedIds(kept);
  }, [allDeadlines]);

  // ── 自動保存は親（FcTicketPage）の保存の係が受け持つ ──
  // 以前はこの画面の中に係がいたため、カレンダー画面で付けた「入金済み」が届かなかった。
  // いまは設定値を subscriptionStore 経由で書き、合図を受けた親の係が送信する。
  // ここに保存のタイマーやリスナーを再び置かないこと（係が2人になると二重送信の元になる）。
  const includedRef = useRef(includedIds); includedRef.current = includedIds;
  const slugRef = useRef(slug); slugRef.current = slug;

  // チェックの付け外しは双子セット（畳まれた同一公演の全id）単位で同期させる
  function toggleDeadline(id: string) {
    const twins = twinIdsOf(id);
    const anyIn = twins.some((t) => includedIds.has(t));
    const next = new Set(includedIds);
    for (const t of twins) { if (anyIn) next.delete(t); else next.add(t); }
    persistIncluded(next);
  }

  // 全通：この公演の回（type=event）を全部ON（行く宣言）。既に全部ONなら解除。締切類は触らない。
  function toggleGoAllShows(dls: Deadline[]) {
    const events = dls.filter((d) => d.type === "event");
    const allIn = events.every((d) => twinIdsOf(d.id).some((t) => includedIds.has(t)));
    const next = new Set(includedIds);
    for (const d of events) {
      for (const t of twinIdsOf(d.id)) { if (allIn) next.delete(t); else next.add(t); }
    }
    persistIncluded(next);
  }

  function persistRetention(mode: RetentionMode) {
    setRetention(mode);
    writeRetention(mode); // 合図が出て、親の保存の係がまとめて送る
  }

  function persistEventLead(next: EventLeadSetting) {
    setEventLead(next);
    writeEventLead(next);
  }

  // 公演ごとの上書き。null=上書き解除（既定値に戻す）
  function persistEventLeadOverride(key: string, v: EventLeadSetting | null) {
    const next = { ...eventLeadOverrides };
    if (v === null) delete next[key]; else next[key] = v;
    setEventLeadOverrides(next);
    writeEventLeadOverrides(next);
  }

  // 申込締切の行で「申込んだ」＝申込済を記録＋その申込締切を配信から外す（自動保存で反映）
  function markApplied(dl: Deadline) {
    if (!appliedSet.has(dl.news_uid)) onAppliedChange([...applied, dl.news_uid]);
    if (includedIds.has(dl.id)) {
      const next = new Set(includedIds);
      next.delete(dl.id);
      persistIncluded(next);
    }
  }

  const now = new Date();
  const futureDeadlinesRaw = allDeadlines
    .filter((dl) => SUBSCRIPTION_TYPES_TO_SUBSCRIBE.includes(dl.type))
    .filter((dl) => new Date(dl.deadline_at) >= now)
    .filter((dl) => {
      // 関連のあるものだけ表示: matched / watchlist / applied / 既に同期対象
      return (
        matchResults.some((r) => r.matched.some((m) => m.uid === dl.news_uid)) ||
        watchlistSet.has(dl.news_uid) ||
        appliedSet.has(dl.news_uid) ||
        includedIds.has(dl.id) ||
        titleMatchesFavorites(dl.fc_news.title, favorites)
      );
    })
    .sort((a, b) => new Date(a.deadline_at).getTime() - new Date(b.deadline_at).getTime());

  // 同一公演の「公演」行が複数のお知らせから生えて二重になるのを畳む（表示は代表1行）
  const { deduped: futureDeadlines, twinIdsByRepId } = dedupeEventTwins(futureDeadlinesRaw);
  // 代表id → 双子全id（畳んでいない行は自分だけ）。チェックの判定・操作はこの単位で行う
  const twinIdsOf = (id: string) => twinIdsByRepId.get(id) ?? [id];
  const isIncluded = (dl: Deadline) => twinIdsOf(dl.id).some((id) => includedIds.has(id));
  // ステータスバッジ（当選/入金済等）は双子のどのお知らせ由来でも拾う
  const dlById = new Map(futureDeadlinesRaw.map((d) => [d.id, d]));
  const badgeForTwins = (dl: Deadline) => {
    for (const id of twinIdsOf(dl.id)) {
      const src = dlById.get(id) ?? dl;
      const b = statusBadgeFor(src.news_uid, src.fc_news.title, matchResults, appliedSet, paidSet);
      if (b) return b;
    }
    return null;
  };

  // 完了済み (入金済 or paid) のDeadlineを分離
  // 当選・入金済みの複数回公演で、まだ行く回が1つも選ばれていない公演グループ。
  // 申込状況の一覧ではどの回が当たったか分からないので自動では選ばない。代わりに行く回を選ぶよう促し、
  // 完了済みの欄にしまわず見える所に出す（選ばないと出発の通知が届かないため・2026-09-29）
  const needsShowPick = new Set<string>();
  {
    // 複数回かどうかは、自動で選ばない側（初回の既定・自動追加）と同じく過去の回も含めて数える。
    // これからの回だけで数えると、初日が過ぎて残り1回の公演で、自動でも選ばれず案内も出なくなる（2026-09-29 監査）
    const multiGroups = multiShowGroupKeys(allDeadlines);
    const showsByGroup = new Map<string, Deadline[]>();
    for (const dl of futureDeadlines) {
      if (dl.type !== "event") continue;
      const k = eventGroupKey(dl.fc_news.title);
      showsByGroup.set(k, [...(showsByGroup.get(k) ?? []), dl]);
    }
    for (const [k, shows] of showsByGroup) {
      if (!multiGroups.has(k)) continue;
      if (shows.some((d) => isIncluded(d))) continue;
      const attending = shows.some((d) => {
        const label = badgeForTwins(d)?.label;
        return label === "当選" || label === "入金済";
      });
      if (attending) needsShowPick.add(k);
    }
  }

  // 公演の行は複数の記事から1行に畳まれることがあるので、畳んだ全部の記事を見る（代表が2次受付の記事でも先行の入金済みを拾う）
  // その記事が入金済みか（画面で押した入金済み、または貼り付けの結果の入金済）。Android の1件ずつ追加の一覧でも使う
  const isPaidNews = (src: Deadline) => {
    if (paidSet.has(src.news_uid)) return true;
    // 2次・追加受付は貼り付けの結果では完了扱いにしない（statusBadgeFor と同じ理由）
    if (LATER_ROUND_RE.test(src.fc_news.title)) return false;
    const status = matchResults.find((r) => r.matched.some((m) => m.uid === src.news_uid))?.parsed.status ?? "";
    return status.includes("入金済");
  };
  const completedDeadlines = futureDeadlines.filter((dl) =>
    !(dl.type === "event" && needsShowPick.has(eventGroupKey(dl.fc_news.title))) &&
    twinIdsOf(dl.id).some((id) => isPaidNews(dlById.get(id) ?? dl)));
  const activeDeadlines = futureDeadlines.filter((dl) => !completedDeadlines.includes(dl));

  // 公演単位グルーピング（配信する予定を公演キーで束ねて表示）
  const activeGroups = groupDeadlinesByEvent(activeDeadlines);
  const completedGroups = groupDeadlinesByEvent(completedDeadlines);

  // pendingFocus の公演が画面に現れたらスクロール＋ハイライト。
  // 依存配列なし＝毎レンダー後に試行：データ読込前にリンクを開いても、読込完了の再レンダーで自然に発火する。
  useEffect(() => {
    if (!pendingFocus) return;
    if (!showCompleted && completedGroups.some((g) => g.key === pendingFocus)) {
      setShowCompleted(true); // 完了済み側に居る公演は折りたたみを開いてから（次のレンダーで続き）
      return;
    }
    const el = document.querySelector(`[data-event-group="${CSS.escape(pendingFocus)}"]`);
    if (!el) return; // まだ描画されていない（該当公演がデータに無い場合は何もしないまま）
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    const key = pendingFocus;
    setHighlightKey(key);
    setPendingFocus(null);
    window.setTimeout(() => setHighlightKey((cur) => (cur === key ? null : cur)), 2000);
  });

  // 初回の「発行」ボタン。2回目以降の保存は親の保存の係（useSubscriptionSaver）が受け持つ。
  // ここでやるのは「まだURLが無いなら発行する」ことと、失敗を画面に出すことだけ。
  async function handlePublish() {
    const ids = includedRef.current;
    if (ids.size === 0) {
      setError("配信する予定が1つも選択されていません。");
      return;
    }
    // サーバーが読み直せるのは fc_deadlines に実在する行（idはUUID）だけ。
    // 画面には過去、e-LineUP由来の疑似的な行（id="goods:イベント名|日時"）が混ざっていた時期があり、
    // その選択がブラウザに残っていると発行が丸ごと失敗する。UUIDの形のものだけを注文票に載せる。
    //
    // ここで「今画面に読み込めている予定か」までは絞らないこと。画面の読み込みには件数の上限が
    // あるため、遠い先の予定が読み込まれていないことがあり、絞ると選んだはずの予定が
    // 注文票から静かに消える。実在しないidはサーバー側で自然に外れるので絞る必要がない。
    if ([...ids].filter((id) => UUID_RE.test(id)).length === 0) {
      setError("配信する予定が1つも選択されていません。");
      return;
    }
    setError(null);
    setPublishing(true);
    try {
      let useSlug = slugRef.current;
      if (!useSlug) {
        useSlug = generateSubscriptionSlug();
        setSlug(useSlug);
        writeSlug(useSlug); // 合図が出て、親の保存の係が送信する
      }
      setPublishedUrls(subscriptionUrls(useSlug));
      // 送る前に画面の選択を端末へ揃える（送信の係は端末の一覧から注文票を作る）
      writeIncludedIds(ids);
      // 送信そのものは保存の係に任せる（成功したときだけ「送信済み」の印が付く）
      const ok = await saver.saveImmediately();
      if (!ok && saver.lastError) {
        setError("URLの発行に失敗しました: " + saver.lastError);
      }
    } catch (e) {
      setError("URLの発行に失敗しました: " + (e instanceof Error ? e.message : String(e)));
    } finally {
      setPublishing(false);
    }
  }

  async function handleDelete() {
    if (!slug) return;
    if (!confirm("同期用URLを無効化します。\nスマホのカレンダーアプリでも同期の解除をお願いします。\niPhoneでは、カレンダーアプリの「カレンダー」ボタンで一覧を開き、このカレンダーの横の i ボタンから解除できます。")) return;
    setDeleting(true);
    try {
      await deleteSubscriptionIcs(slug);
      setSlug(null);
      setPublishedUrls(null);
      clearPublished(); // 購読URLと「送信済み」の印を消す（設定値は残す）
    } catch (e) {
      setError("削除に失敗しました: " + (e instanceof Error ? e.message : String(e)));
    } finally {
      setDeleting(false);
    }
  }

  // 前の同期URLの設定を読み戻し、この端末の記録に足してから読み込み直す。
  // 読み込み直すと、同じ同期ファイルの続きとして保存の係が送り直す（送信済みの印は消してある）
  async function handleRestore() {
    const restoreSlug = slugFromSyncUrl(restoreInput);
    if (!restoreSlug) {
      setError("同期URLの形になっていません"); // 文言【仮】
      return;
    }
    setError(null);
    setRestoring(true);
    const r = await restoreSubscription(restoreSlug);
    if (!r.ok) {
      setRestoring(false);
      // 文言【仮】（見つからない・古い形式・その他）
      if (r.code === "not_found") setError("この同期URLは見つかりませんでした。無効化したか、1年以上使われずに削除された可能性があります");
      else if (r.code === "legacy") setError("この同期URLは古い形式のため引き継げません");
      else setError("引き継ぎに失敗しました。時間をおいてもう一度お試しください");
      return;
    }
    applyRestoredSubscription(restoreSlug, r.order);
    mergeStoredList("fc-paid", r.order.paidNewsUids);
    mergeStoredList("fc-watchlist", r.order.watchNewsUids);
    reloadAfterRestore();
  }

  // バックアップのファイルを読み、形を確かめてから今の端末の記録を置き換える
  async function handleImportBackup(file: File) {
    let text: string;
    try { text = await file.text(); } catch {
      setBackupError("ファイルを読み込めませんでした"); // 文言【仮】
      return;
    }
    const data = parseBackup(text);
    if (!data) {
      setBackupError("バックアップのファイルではありません"); // 文言【仮】
      return;
    }
    if (!confirm("今の端末の記録を、このファイルの内容で置き換えます。よろしいですか？")) return; // 文言【仮】
    setBackupError(null);
    replaceWithBackup(data);
    reloadAfterRestore();
  }

  function handleCopy() {
    if (!publishedUrls) return;
    navigator.clipboard.writeText(publishedUrls.https).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  // 双子は1公演として数える（＝実際にカレンダーへ配信される予定数と一致させる）
  const includedCount = dedupeEventTwins(allDeadlines.filter((dl) => includedIds.has(dl.id))).deduped.length;

  // Android: Googleカレンダーに1件ずつ追加する一覧。同期に入れた予定（双子は畳む）のうち、
  // まだ終わっていないもの（締切類は締切が今より後、公演は開演+2時間が今より後）を日時の早い順に。入金済みの入金締切は出さない
  const gcalList = isAndroid
    ? dedupeEventTwins(allDeadlines.filter((dl) => includedIds.has(dl.id))).deduped
        .filter((dl) => {
          const t = new Date(dl.deadline_at).getTime();
          return dl.type === "event" ? t + 7200000 > now.getTime() : t > now.getTime();
        })
        .filter((dl) => !(dl.type === "payment" && isPaidNews(dl)))
        .sort((a, b) => new Date(a.deadline_at).getTime() - new Date(b.deadline_at).getTime())
    : [];
  const gcalPendingCount = gcalList.filter((dl) => !gcalOpened.has(dl.id)).length;

  function openInGoogleCalendar(dl: Deadline) {
    window.open(generateGoogleCalendarUrl(deadlineToCalEvent(dl)), "_blank", "noopener");
    const next = new Set(gcalOpened);
    next.add(dl.id);
    setGcalOpened(next);
    try { localStorage.setItem(GCAL_OPENED_KEY, JSON.stringify([...next])); } catch { /* ignore */ }
  }

  // 同期用URLの欄の中身（URLを発行する／カレンダーに追加／URLをコピー）。Android では「パソコンで同期用URLを登録する」で開く
  const syncUrlBody = !publishedUrls ? (
    <div className="space-y-3">
      <button
        onClick={() => handlePublish()}
        disabled={publishing || includedCount === 0}
        className="bg-primary text-on-primary-fixed px-8 py-4 text-sm font-bold uppercase tracking-[0.2em] hover:bg-secondary transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
      >
        {publishing ? "発行中…" : "URLを発行する"}
      </button>
      {/* 操作の瞬間の一言（段階表示） */}
      <p className="text-xs text-on-surface-variant">
        登録すると、選んだ締切がカレンダーに自動で並びます。このツールを開くと、新しい締切が自動で追加されます。
      </p>
      {/* 前の同期URLからの引き継ぎ。文言【仮】（開閉の文字ボタン・入力欄の案内・引き継ぐ） */}
      <button
        onClick={() => setShowRestore((v) => !v)}
        className="text-xs text-outline underline hover:text-primary cursor-pointer"
      >
        前に発行した同期URLがある方
      </button>
      {showRestore && (
        <>
        {/* 文言【仮】 */}
        <p className="text-xs text-on-surface-variant">前の端末の同期画面にある「URLをコピー」で控えたURLを貼り付けてください。</p>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={restoreInput}
            onChange={(e) => setRestoreInput(e.target.value)}
            placeholder="前の同期URLを貼り付け"
            className="flex-1 min-w-0 px-3 py-2 text-sm bg-transparent border border-outline-variant outline-none focus:border-primary"
          />
          <button
            onClick={() => void handleRestore()}
            disabled={restoring || restoreInput.trim() === ""}
            className="bg-primary text-on-primary-fixed px-4 py-2 text-xs font-bold uppercase tracking-widest hover:bg-secondary transition-colors cursor-pointer flex-shrink-0 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            引き継ぐ
          </button>
        </div>
        </>
      )}
    </div>
  ) : (
    <div className="space-y-4">
      {/* 主役：カレンダーに追加（この端末で同期を登録） */}
      <a
        href={publishedUrls.webcal}
        className="bg-primary text-on-primary-fixed w-full px-6 py-4 text-sm font-bold uppercase tracking-[0.2em] hover:bg-secondary transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
      >
        <span className="material-symbols-outlined text-base">calendar_add_on</span>
        カレンダーに追加
      </a>
      <p className="text-xs text-on-surface-variant">
        ※ iPhoneは追加時の「通知を削除」をオフにすると、締切前の通知が届きます。
      </p>
      {/* 脇役：コピー（別端末用） */}
      <button
        onClick={handleCopy}
        className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline hover:text-primary transition-colors cursor-pointer inline-flex items-center gap-1"
      >
        <span className="material-symbols-outlined text-sm">content_copy</span>
        {copied ? "コピーしました" : "URLをコピー"}
      </button>
    </div>
  );

  return (
    <main className="pt-8 pb-32 px-6 max-w-4xl mx-auto">
      {/* 自動保存トースト：フッターナビの上に固定表示（スクロール位置に関係なく必ず見える）。
          失敗中(isStuck)は上の帯が同じことを言うので、ここでは重ねて出さない。 */}
      {saveState !== "idle" && !saver.isStuck && (
        <div
          className="fixed left-1/2 -translate-x-1/2 bottom-24 z-[60] px-3 py-1.5 text-[0.625rem] font-bold uppercase tracking-widest pointer-events-none inline-flex items-center gap-1.5"
          style={{ background: "#ffffff", color: "#777", border: "1px solid rgba(0,0,0,0.06)", boxShadow: "0 1px 8px rgba(0,0,0,0.10)" }}
          aria-live="polite"
        >
          <span className="material-symbols-outlined text-sm" style={{ color: "#bbb" }}>{saveState === "saving" ? "cloud_sync" : "cloud_done"}</span>
          {saveState === "saving" ? "保存中…" : "保存しました"}
        </div>
      )}
      <div className="mb-8">
        <span className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline">Section</span>
        <h2 className="text-5xl font-extrabold tracking-tighter leading-none mt-2">
          SYNC
        </h2>
        <p className="text-sm text-on-surface-variant mt-3">
          カレンダーアプリに自動で同期される専用URLを発行します。
        </p>
      </div>

      {/* 推しを登録セクション */}
      <FavoritePicker favorites={favorites} onChange={handleFavoritesChange} />

      {/* 配信する予定セクション */}
      <section className="mb-8">
        <div className="flex items-baseline justify-between border-b border-outline-variant/30 pb-2 mb-4">
          <h3 className="text-[0.6875rem] font-bold uppercase tracking-widest">配信する予定</h3>
          <span className="text-[0.6875rem] text-outline">{includedCount}件選択中</span>
        </div>

        {activeDeadlines.length === 0 && completedDeadlines.length === 0 && (
          <p className="text-sm text-on-surface-variant py-8 text-center">
            まず Import タブで申込状況を貼り付けるか、Calendar タブで気になる公演を追加してください。
          </p>
        )}

        <div className="space-y-4">
          {activeGroups.map((g) => {
            // 全通ボタン: 回（公演）が2つ以上ある受付だけ。回を全部「行く」に一括ON。
            const showDls = g.deadlines.filter((d) => d.type === "event");
            const isMultiShow = new Set(showDls.map((d) => eventTwinKey(d))).size >= 2;
            const allShowsGoing = showDls.length > 0 && showDls.every((d) => isIncluded(d));
            return (
              <div
                key={g.key}
                data-event-group={g.key}
                className="-mx-2 px-2 py-1"
                style={{ background: highlightKey === g.key ? "rgba(0,0,0,0.07)" : "transparent", transition: "background 0.7s ease" }}
              >
                <div className="flex items-center gap-2 mb-1">
                  {/* 公演名のチェック（まるごとON/OFF）は置かない。全通と重なるため（2026-09-29 Hop 決定・案C） */}
                  <span className="text-sm font-bold leading-snug flex-1 min-w-0">{g.key}</span>
                  {isMultiShow && (
                    <button
                      onClick={() => toggleGoAllShows(g.deadlines)}
                      className="text-[0.625rem] font-bold uppercase tracking-widest text-outline hover:text-primary cursor-pointer flex-shrink-0"
                      title="この公演の回を全部「行く」にする"
                    >
                      {allShowsGoing ? "全通解除" : "全通"}
                    </button>
                  )}
                  <span className="text-[0.625rem] text-outline flex-shrink-0">{g.deadlines.length}件</span>
                </div>
                {needsShowPick.has(g.key) && (
                  <p className="pl-5 mb-1 text-[0.6875rem] font-bold text-primary">
                    行く回にチェックを入れてください。チェックした回にだけ出発の通知が届きます。
                  </p>
                )}
                <div className="space-y-1 pl-5">
                  {g.deadlines.map((dl) => (
                    <DeadlineCheckRow
                      key={dl.id}
                      dl={dl}
                      checked={isIncluded(dl)}
                      onToggle={() => toggleDeadline(dl.id)}
                      statusBadge={badgeForTwins(dl)}
                      hideTitle
                      onMarkApplied={dl.type === "apply_end" && !appliedSet.has(dl.news_uid) ? () => markApplied(dl) : undefined}
                      eventLead={dl.type === "event" ? (eventLeadOverrides[eventTwinKey(dl)] ?? eventLead) : undefined}
                      eventLeadOverridden={dl.type === "event" && !!eventLeadOverrides[eventTwinKey(dl)]}
                      onEventLeadChange={dl.type === "event" ? (v) => persistEventLeadOverride(eventTwinKey(dl), v) : undefined}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {completedDeadlines.length > 0 && (
          <div className="mt-4">
            <button
              onClick={() => setShowCompleted(!showCompleted)}
              className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline hover:text-primary cursor-pointer"
            >
              {showCompleted ? "▾" : "▸"} 完了済みの予定 ({completedDeadlines.length})
            </button>
            {showCompleted && (
              <div className="mt-2 space-y-4 opacity-60">
                {completedGroups.map((g) => (
                  <div
                    key={g.key}
                    data-event-group={g.key}
                    className="-mx-2 px-2 py-1"
                    style={{ background: highlightKey === g.key ? "rgba(0,0,0,0.07)" : "transparent", transition: "background 0.7s ease" }}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-bold leading-snug">{g.key}</span>
                      <span className="text-[0.625rem] text-outline ml-auto flex-shrink-0">{g.deadlines.length}件</span>
                    </div>
                    <div className="space-y-1 pl-5">
                      {g.deadlines.map((dl) => (
                        <DeadlineCheckRow
                          key={dl.id}
                          dl={dl}
                          checked={isIncluded(dl)}
                          onToggle={() => toggleDeadline(dl.id)}
                          statusBadge={badgeForTwins(dl)}
                          hideTitle
                          eventLead={dl.type === "event" ? (eventLeadOverrides[eventTwinKey(dl)] ?? eventLead) : undefined}
                          eventLeadOverridden={dl.type === "event" && !!eventLeadOverrides[eventTwinKey(dl)]}
                          onEventLeadChange={dl.type === "event" ? (v) => persistEventLeadOverride(eventTwinKey(dl), v) : undefined}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 公演の通知タイミング（出発の目安） */}
      <section className="mb-8">
        <div className="flex items-baseline justify-between border-b border-outline-variant/30 pb-2 mb-4">
          <h3 className="text-[0.6875rem] font-bold uppercase tracking-widest">公演の通知</h3>
        </div>
        <div className="flex items-center gap-4 flex-wrap">
          <select
            value={eventLead.hours ?? "none"}
            onChange={(e) => persistEventLead({ ...eventLead, hours: e.target.value === "none" ? null : Number(e.target.value) })}
            className="bg-surface-container-low border border-outline-variant/30 px-4 py-2 text-sm cursor-pointer"
          >
            <option value="none">当日の通知なし</option>
            {EVENT_LEAD_HOURS.map((h) => (
              <option key={h} value={h}>公演の{h}時間前</option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={eventLead.dayBefore}
              onChange={(e) => persistEventLead({ ...eventLead, dayBefore: e.target.checked })}
              className="w-4 h-4 cursor-pointer"
            />
            前日にも通知
          </label>
        </div>
        <p className="text-[0.6875rem] text-outline mt-2">
          ※ 出発の目安に通知します。会場までの距離・準備時間に合わせて選んでください。同じ日に2部以上ある時は、最初の公演にだけ通知します。開場時刻が分かる公演は、開場の時間を基準にします。遠征などで余裕が欲しい公演は、一覧の「通知:」から公演ごとに変更できます。
        </p>
        <p className="text-[0.6875rem] text-outline mt-1">
          ※ 通知の時間はこの画面で変更できます（カレンダーアプリ側では予定ごとに変更できません。変更後はカレンダーの自動更新で反映されます）。
        </p>
      </section>

      {/* 保持期限セレクト */}
      <section className="mb-8">
        <div className="flex items-baseline justify-between border-b border-outline-variant/30 pb-2 mb-4">
          <h3 className="text-[0.6875rem] font-bold uppercase tracking-widest">保持期限</h3>
        </div>
        <select
          value={retention}
          onChange={(e) => persistRetention(e.target.value as RetentionMode)}
          className="w-full md:w-auto bg-surface-container-low border border-outline-variant/30 px-4 py-2 text-sm cursor-pointer"
        >
          <option value="after-event-1m">公演終了+1ヶ月後に自動削除（推奨）</option>
          <option value="6m">6ヶ月後に自動削除</option>
          <option value="forever">自分で削除するまで保持</option>
        </select>
        <p className="text-[0.6875rem] text-outline mt-2">
          ※ 終了した予定は毎日の自動更新でカレンダーから整理されます（カレンダーアプリ側の同期タイミングにより反映が遅れる場合あり）。
        </p>
      </section>

      {/* URL発行/表示エリア */}
      <section className="mb-8">
        {isAndroid ? (
          <>
            {/* 文言【仮】（見出し・未追加の件数・説明・空の時・追加済みの印・パソコンで登録） */}
            <div className="flex items-baseline justify-between border-b border-outline-variant/30 pb-2 mb-4">
              <h3 className="text-[0.6875rem] font-bold uppercase tracking-widest">Googleカレンダーに追加</h3>
              <span className="text-[0.6875rem] text-outline">未追加 {gcalPendingCount}件</span>
            </div>
            <p className="text-xs text-on-surface-variant mb-3">
              Androidでは、Googleカレンダーに1件ずつ追加します。通知はGoogleカレンダー側の設定に従います。開いたGoogleカレンダーの画面で保存すると追加されます。締切が変わっても、追加した予定は自動では直りません。
            </p>
            {gcalList.length === 0 ? (
              <p className="text-sm text-on-surface-variant py-8 text-center">同期に入れた締切はありません</p>
            ) : (
              <div className="space-y-1">
                {gcalList.map((dl) => {
                  const d = new Date(dl.deadline_at);
                  const dateStr = d.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric", weekday: "short" });
                  const timeStr = d.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
                  return (
                    <div key={dl.id} className="flex items-center gap-3 p-3 bg-surface-container-lowest">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="text-xs font-bold text-on-surface">{dl.label}</span>
                          <span className="text-xs font-bold">{dateStr} {timeStr}</span>
                        </div>
                        <p className="text-xs text-on-surface-variant truncate">{cleanFcTitle(dl.fc_news.title)}</p>
                      </div>
                      {gcalOpened.has(dl.id) ? (
                        <span className="text-[0.6875rem] text-outline flex-shrink-0">✓ 追加画面を開きました</span>
                      ) : (
                        <button
                          onClick={() => openInGoogleCalendar(dl)}
                          className="bg-primary text-on-primary-fixed px-4 py-2 text-xs font-bold uppercase tracking-widest hover:bg-secondary transition-colors cursor-pointer flex-shrink-0"
                        >
                          追加
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <button
              onClick={() => setShowPcSync((v) => !v)}
              className="mt-4 text-xs text-outline underline hover:text-primary cursor-pointer"
            >
              パソコンで同期用URLを登録する
            </button>
            {showPcSync && (
              <div className="mt-4 space-y-3">
                {/* 文言【仮】。Google公式（37100）: URLでの登録はパソコンのブラウザでだけできる */}
                <p className="text-xs text-on-surface-variant">
                  パソコンのブラウザでGoogleカレンダーを開き、左側の「他のカレンダー」の横の「＋」から「URLで追加」を選んで、ここで発行した同期用URLを貼り付けてください。Googleカレンダーのスマホのアプリからは登録できません。
                </p>
                {syncUrlBody}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex items-baseline justify-between border-b border-outline-variant/30 pb-2 mb-4">
              <h3 className="text-[0.6875rem] font-bold uppercase tracking-widest">同期用URL</h3>
            </div>

            {syncUrlBody}
          </>
        )}

        {error && (
          <p className="mt-4 text-sm text-tertiary bg-tertiary-container/30 px-4 py-3">{error}</p>
        )}
      </section>

      {/* 注意事項（普段は畳んでおく＝知りたい人だけ開く） */}
      <section className="mb-8">
        <details className="group">
          <summary className="flex items-center justify-between border-b border-outline-variant/30 pb-2 cursor-pointer list-none select-none">
            <h3 className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline">このツールについて</h3>
            <span className="material-symbols-outlined text-base text-outline transition-transform group-open:rotate-180">expand_more</span>
          </summary>
          <ul className="text-xs text-on-surface-variant space-y-2 list-disc list-inside mt-4">
            <li>本ツールは、締切を忘れないためのリマインダーです。予定にチェックを付けても、公演への申込・入金は完了しません。申込は、各公式ページにて行ってください。</li>
            <li>入力された申込状況および登録内容は、利用者の端末内に保存されます。同期用URLを発行した場合は、選択した予定の一覧、当選・入金済みの公演、「気になる」に指定した公演、通知と保持期限の設定がサーバーに保存されます。貼り付けられたテキスト自体は送信されません。詳細はプライバシーポリシーをご確認ください。</li>
            <li>カレンダーに登録すると、保存した締切が自動で表示されます。新しい締切はこのツールを開いた時に自動で追加、終わった予定は自動で整理されます。反映のタイミングはカレンダーアプリと端末の設定によります。iPhoneのカレンダーアプリですぐ反映したい時は、「カレンダー」ボタンでカレンダーの一覧を開き、一覧を下に引っ張って更新を試してください。含まれるのは予定と、入金済みと「気になる」の印・通知の設定だけで、お名前・ログイン情報・カードなどの支払い方法は入りません。</li>
            <li>iPhoneで通知が届かない時は、「設定 → 通知 → カレンダー」の通知がオンになっているかをご確認ください。位置情報の設定はオフのままでも通知は届きます。</li>
            <li>「設定 → プライバシーとセキュリティ → 位置情報サービス → システムサービス → 位置情報に基づく通知」をオンにすると、公演の予定にiPhoneが計算する出発時刻の通知も使えます（任意です）。位置情報はiPhoneの中で使われるだけで、このツールや運営者に送られることはありません。</li>
            <li>カレンダーアプリによっては読み取り専用で表示されます（編集できません）。</li>
            <li>このリンクは、ご本人専用です。保存した予定が含まれるため、第三者に共有しないでください。</li>
          </ul>
        </details>
      </section>

      {/* バックアップ（端末の記録をファイルに書き出す・読み込む）。文言【仮】（見出し・2つのボタン） */}
      <section className="mb-8">
        <div className="flex items-baseline justify-between border-b border-outline-variant/30 pb-2 mb-4">
          <h3 className="text-[0.6875rem] font-bold uppercase tracking-widest">バックアップ</h3>
        </div>
        {/* 文言【仮】 */}
        <p className="text-xs text-on-surface-variant mb-3">
          ファイルには同期用URLも含まれます。第三者に渡さないでください。iPhoneでは、書き出したファイルは通常「ファイル」アプリの「ダウンロード」に入ります。
        </p>
        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => exportBackup()}
            className="text-xs uppercase tracking-widest text-primary border border-primary px-6 py-2 hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
          >
            ファイルに書き出す
          </button>
          <button
            onClick={() => backupFileRef.current?.click()}
            className="text-xs uppercase tracking-widest text-primary border border-primary px-6 py-2 hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
          >
            ファイルから読み込む
          </button>
          <input
            ref={backupFileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // 同じファイルを選び直しても反応するように
              if (file) void handleImportBackup(file);
            }}
          />
        </div>
        {backupError && (
          <p className="mt-4 text-sm text-tertiary bg-tertiary-container/30 px-4 py-3">{backupError}</p>
        )}
      </section>

      {/* URL無効化 */}
      {slug && (
        <section className="mt-12 pt-6 border-t border-outline-variant/30">
          <h3 className="text-[0.6875rem] font-bold uppercase tracking-widest text-outline mb-2">URLを無効化する</h3>
          <p className="text-xs text-on-surface-variant mb-3">
            同期用URLを無効にし、サーバーに保管した設定とカレンダー用のファイルを削除します。反映まで少し時間がかかることがあります。カレンダーアプリに登録した分は、アプリ側でも削除してください。iPhoneでは、カレンダーアプリの「カレンダー」ボタンで一覧を開き、このカレンダーの横の i ボタンから解除できます。流出が疑われる場合や、もう使わない場合に。
          </p>
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="text-xs font-bold uppercase tracking-widest text-tertiary border border-tertiary px-4 py-2 hover:bg-tertiary hover:text-on-tertiary-container transition-colors cursor-pointer disabled:opacity-30"
          >
            {deleting ? "削除中…" : "URLを無効化"}
          </button>
        </section>
      )}

      {/* 応援（A・常設フッター） */}
      <footer className="mt-12 pt-6 border-t border-outline-variant/30">
        <p className="text-sm text-on-surface-variant mb-3">
          このツールは無料で運営しています。余裕があれば、サーバー代の維持に応援していただけると助かります。
        </p>
        <a
          href="https://ofuse.me/hopuptools"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block bg-primary text-on-primary-fixed px-6 py-3 text-xs font-bold uppercase tracking-widest hover:bg-secondary transition-colors cursor-pointer"
        >
          応援する
        </a>
        <p className="text-[0.6875rem] text-outline mt-3">
          ※任意です。なくても全機能そのまま使えます。いただいた応援はサーバー代・運営の維持に使います（利益目的の運営ではありません）。
        </p>
      </footer>
    </main>
  );
}

function DeadlineCheckRow({
  dl,
  checked,
  onToggle,
  statusBadge,
  hideTitle = false,
  onMarkApplied,
  eventLead,
  eventLeadOverridden = false,
  onEventLeadChange,
}: {
  dl: Deadline;
  checked: boolean;
  onToggle: () => void;
  statusBadge: { label: string; tone: "primary" | "muted" | "danger" } | null;
  hideTitle?: boolean;
  onMarkApplied?: () => void;
  /** 公演行のみ: この公演に効いている出発通知設定（上書き or 既定値） */
  eventLead?: EventLeadSetting;
  eventLeadOverridden?: boolean;
  /** 公演行のみ: 上書きの保存（null=既定に戻す） */
  onEventLeadChange?: (v: EventLeadSetting | null) => void;
}) {
  const deadline = new Date(dl.deadline_at);
  const dateStr = deadline.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric", weekday: "short" });
  const timeStr = deadline.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
  const [leadOpen, setLeadOpen] = useState(false);
  const leadPrefix = dl.open_at ? "開場の" : "開演の";

  const badgeClass = statusBadge?.tone === "danger"
    ? "bg-tertiary-container text-on-tertiary-container"
    : statusBadge?.tone === "muted"
    ? "bg-surface-container text-outline"
    : "bg-primary text-on-primary-fixed";

  return (
    <label className="flex items-start gap-3 p-3 bg-surface-container-lowest hover:bg-surface-container-low cursor-pointer transition-colors">
      <input
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        className="mt-1 w-4 h-4 cursor-pointer flex-shrink-0"
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className="text-xs font-bold text-on-surface">
            {dl.label}
          </span>
          <span className="text-xs font-bold">{dateStr} {timeStr}</span>
          {statusBadge && (
            <span className={`text-[0.5625rem] font-bold uppercase tracking-widest px-1.5 py-0.5 ${badgeClass}`}>
              {statusBadge.label}
            </span>
          )}
        </div>
        {!hideTitle && (
          <p className="text-xs text-on-surface-variant truncate">{dl.fc_news.title}</p>
        )}
        {onMarkApplied && (
          <button
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onMarkApplied(); }}
            className="mt-1 text-[0.625rem] font-bold uppercase tracking-widest text-outline hover:text-primary cursor-pointer"
          >
            申込んだ → この通知を消す
          </button>
        )}
        {/* 公演ごとの出発通知設定（遠征などで余裕が欲しい公演だけ個別に変えられる） */}
        {onEventLeadChange && eventLead && (
          <div
            className="mt-1"
            onClick={(e) => {
              // 行全体が<label>なので、エディタ内のクリックでチェックが切り替わるのを防ぐ
              e.stopPropagation();
              if (!(e.target as HTMLElement).closest("input,select,button")) e.preventDefault();
            }}
          >
            {!leadOpen ? (
              <button
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setLeadOpen(true); }}
                className="text-[0.625rem] font-bold uppercase tracking-widest text-outline hover:text-primary cursor-pointer"
              >
                通知: {leadLabel(eventLead, !!dl.open_at)}{eventLeadOverridden ? "（この公演だけ変更中）" : ""}
              </button>
            ) : (
              <div className="flex items-center gap-3 flex-wrap mt-1">
                <select
                  value={eventLead.hours ?? "none"}
                  onChange={(e) => onEventLeadChange({ ...eventLead, hours: e.target.value === "none" ? null : Number(e.target.value) })}
                  className="bg-surface-container-low border border-outline-variant/30 px-2 py-1 text-xs cursor-pointer"
                >
                  <option value="none">当日の通知なし</option>
                  {EVENT_LEAD_HOURS.map((h) => (
                    <option key={h} value={h}>{leadPrefix}{h}時間前</option>
                  ))}
                </select>
                <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={eventLead.dayBefore}
                    onChange={(e) => onEventLeadChange({ ...eventLead, dayBefore: e.target.checked })}
                    className="w-3.5 h-3.5 cursor-pointer"
                  />
                  前日にも通知
                </label>
                {eventLeadOverridden && (
                  <button
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); onEventLeadChange(null); }}
                    className="text-[0.625rem] font-bold uppercase tracking-widest text-outline hover:text-primary cursor-pointer"
                  >
                    既定に戻す
                  </button>
                )}
                <button
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); setLeadOpen(false); }}
                  className="text-[0.625rem] font-bold uppercase tracking-widest text-outline hover:text-primary cursor-pointer"
                >
                  閉じる
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </label>
  );
}

// ─── ボトムナビ ───────────────────────────────────────────

function BottomNav({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const items: { t: Tab; icon: string; label: string }[] = [
    { t: "calendar",  icon: "calendar_today", label: "Calendar" },
    { t: "input",     icon: "content_paste",  label: "Import" },
    { t: "subscribe", icon: "sync",           label: "Sync" },
  ];

  return (
    <nav className="fixed bottom-0 left-0 w-full z-50 flex justify-around items-center px-4 py-3 bg-surface border-t border-outline-variant/20">
      {items.map(({ t, icon, label }) => (
        <button
          key={t}
          onClick={() => setTab(t)}
          className={`flex flex-col items-center justify-center transition-all cursor-pointer active:scale-95 ${
            tab === t ? "text-primary scale-110" : "text-outline opacity-60 hover:text-primary"
          }`}
        >
          <span
            className="material-symbols-outlined mb-1"
            style={{ fontVariationSettings: tab === t ? "'FILL' 1" : "'FILL' 0" }}
          >
            {icon}
          </span>
          <span className="text-[0.6875rem] font-bold uppercase tracking-widest">{label}</span>
        </button>
      ))}
    </nav>
  );
}

// ─── ユーティリティ ───────────────────────────────────────

function typeColor(type: string): string {
  const map: Record<string, string> = {
    apply_end:   "#000000", // primary — 申込締切（最重要）
    payment:     "#585f6c", // secondary — 入金締切
    result:      "#777777", // outline — 当落確認
    apply_start: "#c6c6c6", // outline-variant — 申込開始（情報）
    sale_start:  "#c6c6c6",
    sale_end:    "#777777",
  };
  return map[type] ?? "#c6c6c6";
}
