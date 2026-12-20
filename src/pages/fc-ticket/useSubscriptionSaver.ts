/**
 * 同期（カレンダー購読）の保存の係。
 *
 * ■ 置き場所
 * 画面のどこにいても働く必要があるので、常に動いている親（FcTicketPage）で1回だけ呼ぶ。
 * 以前は同期画面の中にいたため、カレンダー画面で付けた「入金済み」が届かなかった。
 *
 * ■ 設計の芯（このツールの哲学：壊れたら静かに消えるのではなく、鳴りすぎる側に倒す）
 * - 「送信済み」の印は、サーバーへの送信が成功したときだけ書き換える。
 *   画面を開いた瞬間に印を引き直すと、まだ送っていない変更が「送った扱い」になって永久に消える。
 * - 送信に失敗したら、未送信のまま保持して自動で再試行する。黙って諦めない。
 * - 印は端末に残すので、ページを閉じて開き直しても未送信を見つけて送り直せる。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { LATER_ROUND_RE, type MatchResult } from "../../lib/parseUpfcText";
import type { OrderTicket } from "../../lib/icsCore";
import { uploadSubscriptionIcs } from "../../lib/icsSubscription";
import { isReloadPending, onInputsChanged, readAttendingRestored, readInputs, readLastSavedSig, writeLastSavedSig } from "./subscriptionStore";

/** fc_deadlines.id はUUID。画面だけの疑似的な行を注文票に載せない（載せると発行が丸ごと失敗する） */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 編集してから送るまでの待ち時間。
 *
 * 主役は「画面を離れたとき」の送信（タブを閉じる・別アプリへ切り替え・画面ロック）で、
 * こちらはその取りこぼしを拾う保険。画面を開いたまま長く放置した場合だけ働く。
 * 短くすると、考えている間・チェックを付け外ししている間にも送信が走り、
 * 画面に「保存中」が点滅して急かされているように見える（2秒だった頃の実害）。
 */
const DEBOUNCE_MS = 30000;
/** 失敗したときの再試行の間隔。だんだん延ばして、諦めはしない */
const RETRY_DELAYS_MS = [5000, 15000, 60000, 300000];

export type SaveState = "idle" | "saving" | "saved" | "failed";

/**
 * 「行く」と判定された news_uid（当選 or 入金済）。
 * 貼り付けテキストの中身ではなく、この判定結果(○×)だけを注文票に含める
 * （サーバーには生テキストを送らない約束を維持する）。
 */
export function computeAttendingNewsUids(matchResultsList: MatchResult[], paidList: string[]): string[] {
  // 前の同期URLから引き継いだ「行く公演」も含める。当選・未入金は貼り付けた文が無いと判定できず、
  // 引き継いだ直後の保存で出発の通知が消えてしまうため
  const attending = new Set([...paidList, ...readAttendingRestored()]);
  for (const r of matchResultsList) {
    const st = r.parsed.status;
    if (!(st.includes("入金済") || (st.includes("当選") && !st.includes("当選取消")))) continue;
    for (const m of r.matched) attending.add(m.uid);
  }
  return [...attending].sort();
}

/**
 * 「入金が済んだ」公演だけを集める。
 * attendingNewsUids は当選も入金済も混ぜた「行く公演」なので、
 * 入金締切の予定を【入金済み】に書き換えるにはこちらを別に持つ必要がある。
 */
export function computePaidNewsUids(matchResultsList: MatchResult[], paidList: string[]): string[] {
  const paidSet = new Set(paidList);
  for (const r of matchResultsList) {
    if (!r.parsed.status.includes("入金済")) continue;
    // 2次・追加受付の記事は貼り付けの判定では入金済みにしない（LATER_ROUND_RE の説明参照）。画面の「入金済み」は上で入っている
    for (const m of r.matched) if (!LATER_ROUND_RE.test(m.title)) paidSet.add(m.uid);
  }
  return [...paidSet].sort();
}

/** 確認用ページの作り物（mihon:）は、気になる・入金済み・行く公演の欄にも載せない */
const notMihon = (uid: string) => !uid.startsWith("mihon:");

/** いま送るべき注文票。送れない状態（未発行・対象ゼロ）なら null */
function buildOrder(matchResults: MatchResult[], paid: string[], watchlist: string[]): { slug: string; order: OrderTicket } | null {
  const inputs = readInputs();
  if (!inputs.slug) return null; // まだ発行していない＝送る先が無い
  const includedIds = inputs.includedIds.filter((id) => UUID_RE.test(id));
  if (includedIds.length === 0) return null;
  return {
    slug: inputs.slug,
    order: {
      v: 2,
      includedIds,
      retention: inputs.retention,
      eventLead: inputs.eventLead,
      eventLeadOverrides: inputs.eventLeadOverrides,
      attendingNewsUids: computeAttendingNewsUids(matchResults, paid).filter(notMihon),
      paidNewsUids: computePaidNewsUids(matchResults, paid).filter(notMihon),
      watchNewsUids: computeWatchNewsUids(watchlist, matchResults, paid).filter(notMihon),
    },
  };
}

/**
 * 🔖の印を付ける news_uid。「気になる」にしている公演のうち、行く公演（当選・入金済み）ではない物。
 * 行くと決まった公演は印を外し、ふつうの予定として見せる（2026-09-29 Hop 決定）
 */
export function computeWatchNewsUids(watchlist: string[], matchResultsList: MatchResult[], paidList: string[]): string[] {
  const attending = new Set(computeAttendingNewsUids(matchResultsList, paidList));
  return [...new Set(watchlist)].filter((u) => !attending.has(u)).sort();
}

/** 内容の指紋。これが前回の送信成功時と違えば未送信 */
function signatureOf(built: { slug: string; order: OrderTicket } | null): string | null {
  if (!built) return null;
  const o = built.order;
  return [
    built.slug,
    o.includedIds.join(","),
    o.retention,
    JSON.stringify(o.eventLead),
    JSON.stringify(o.eventLeadOverrides),
    o.attendingNewsUids.join(","),
    (o.paidNewsUids ?? []).join(","),
    (o.watchNewsUids ?? []).join(","),
  ].join("|");
}

export interface SubscriptionSaver {
  saveState: SaveState;
  /** 未送信の変更を抱えているか（送る前の待ち時間も含む）。画面表示には使わない */
  hasUnsaved: boolean;
  /**
   * 送ろうとして失敗し、まだ反映できていない状態。画面に帯を出す判断はこれで行う。
   * hasUnsaved で出すと、チェックを付けた瞬間から帯が出て急かすことになる。
   * 一度成功するまで下ろさない（再試行中も出したままにして、点いたり消えたりさせない）。
   */
  isStuck: boolean;
  /** 直近の失敗理由（画面表示用・無ければ null） */
  lastError: string | null;
  /** 「いま送る」ボタン用 */
  saveNow: () => void;
  /** 発行ボタンから使う。成功したら印を更新して true */
  saveImmediately: () => Promise<boolean>;
}

export function useSubscriptionSaver(matchResults: MatchResult[], paid: string[], ready: boolean, watchlist: string[]): SubscriptionSaver {
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [isStuck, setIsStuck] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  // タイマーから最新値を読むためのref
  const matchResultsRef = useRef(matchResults); matchResultsRef.current = matchResults;
  const paidRef = useRef(paid); paidRef.current = paid;
  const watchlistRef = useRef(watchlist); watchlistRef.current = watchlist;
  const readyRef = useRef(ready); readyRef.current = ready;
  const timerRef = useRef<number | null>(null);
  const retryIndexRef = useRef(0);
  const inFlightRef = useRef(false);
  const savedToastTimerRef = useRef<number | null>(null);

  /** いま未送信かどうかを見て、画面表示を合わせる */
  const refreshUnsaved = useCallback(() => {
    const sig = signatureOf(buildOrder(matchResultsRef.current, paidRef.current, watchlistRef.current));
    const unsaved = sig !== null && sig !== readLastSavedSig();
    setHasUnsaved(unsaved);
    return unsaved;
  }, []);

  const doSave = useCallback(async (): Promise<boolean> => {
    if (inFlightRef.current) return false;
    // 引き継ぎ・読み込みの直後の読み込み直し中は送らない（画面の古い値が混ざるため。読み込み直した後に送り直す）
    if (isReloadPending()) return false;
    if (!readyRef.current) return false; // データが揃うまでは送らない（揃った時に下の起動時の処理が送る）
    const built = buildOrder(matchResultsRef.current, paidRef.current, watchlistRef.current);
    const sig = signatureOf(built);
    // 送るものが無くなった（同期をやめた等）／送る必要が消えた（元の状態に戻した）場合は、
    // 失敗の帯も一緒に下ろす。ここで下ろさないと、送る相手も直す手立ても無いのに
    // 「反映されていません」が出たままになり、Retryを押しても何も起きない状態に陥る。
    if (!built || sig === null) { setHasUnsaved(false); setIsStuck(false); return false; }
    if (sig === readLastSavedSig()) { setHasUnsaved(false); setIsStuck(false); return true; } // 送る必要なし

    inFlightRef.current = true;
    setSaveState("saving");
    try {
      await uploadSubscriptionIcs(built.slug, built.order);
      // ★ 印を書き換えるのは、送信が成功したここだけ
      writeLastSavedSig(sig);
      retryIndexRef.current = 0;
      setLastError(null);
      setHasUnsaved(false);
      setIsStuck(false);
      setSaveState("saved");
      if (savedToastTimerRef.current) clearTimeout(savedToastTimerRef.current);
      savedToastTimerRef.current = window.setTimeout(() => setSaveState("idle"), 2000);
      return true;
    } catch (e) {
      setLastError(e instanceof Error ? e.message : String(e));
      setHasUnsaved(true);
      setIsStuck(true);
      setSaveState("failed");
      // 諦めずに間を空けて再試行（最後の間隔で打ち止めにせず繰り返す）
      const delay = RETRY_DELAYS_MS[Math.min(retryIndexRef.current, RETRY_DELAYS_MS.length - 1)];
      retryIndexRef.current += 1;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => { void doSave(); }, delay);
      return false;
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  /** 変更を受けて、少し待ってから送る。
   *  ここで「保存中」にはしない——まだ何も送っていないのに表示だけ先に動かすと、
   *  チェックを1つ付けるたびに画面が反応して、見張られているように見える。
   *  表示が動くのは、実際に送り始めた doSave の中だけ。 */
  const scheduleSave = useCallback(() => {
    if (!refreshUnsaved() || !readyRef.current) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => { void doSave(); }, DEBOUNCE_MS);
  }, [doSave, refreshUnsaved]);

  // 設定値の変更（どの画面からでも）を受け取る
  useEffect(() => onInputsChanged(scheduleSave), [scheduleSave]);

  // 入金済み・貼り付け結果の変更を受け取る（これらは親が持っている状態）
  useEffect(() => { scheduleSave(); }, [paid, matchResults, watchlist, scheduleSave]);

  // 起動時（データが揃った時）：前回送れなかった変更や、30日たった送り直しがあれば送る
  useEffect(() => {
    if (ready && refreshUnsaved()) void doSave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // 離脱時（タブを閉じる・隠れる）に保留中を即送信
  useEffect(() => {
    function flush() {
      if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
      void doSave();
    }
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
      if (timerRef.current) clearTimeout(timerRef.current);
      if (savedToastTimerRef.current) clearTimeout(savedToastTimerRef.current);
    };
  }, [doSave]);

  const saveNow = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    retryIndexRef.current = 0;
    void doSave();
  }, [doSave]);

  return { saveState, hasUnsaved, isStuck, lastError, saveNow, saveImmediately: doSave };
}
