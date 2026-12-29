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
 *
 * ■ 端末を2台以上で使う時（2026-12-30）
 * 送ると倉庫の中身を丸ごと上書きする。そこで、送る前に倉庫の今の中身を読み、ほかの端末で変わった所を
 * この端末に写してから送る（計算は subscriptionMerge.ts）。倉庫に無ければ、別の端末で無効化されたと
 * みなして送らない。送ると、無効化した同期用URLが生き返ってしまう。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { LATER_ROUND_RE, type MatchResult } from "../../lib/parseUpfcText";
import type { OrderTicket } from "../../lib/icsCore";
import { restoreSubscription, uploadSubscriptionIcs } from "../../lib/icsSubscription";
import { applyChange, contentOfOrder, mergeRemote, sameContent, toSyncContent, type MergeResult } from "./subscriptionMerge";
import {
  addReadTime, clearFreshSlug, isFreshSlug, isReloadPending, markRevoked, matchLastSavedSig, onInputsChanged, readAttendingRestored, readBase, readInputs,
  readLastSavedSig, readReadTimes, writeAttendingRestored, writeBase, writeEventLead, writeEventLeadOverrides, writeLastSavedSig, writeRetention,
} from "./subscriptionStore";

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

/**
 * 倉庫の中身を読んでからこの時間がたっていれば、変更した時と送る前に読み直す。
 * 長くすると、その間に別の端末で足した公演を上書きで消す。読む回数には1時間30回の上限があるので、
 * 続けて使っていて回数が増えたら間隔を延ばす。
 */
const READ_EVERY_MS = 60000;
const READ_EVERY_BUSY_MS = 5 * 60000;
const BUSY_READS_PER_HOUR = 15;
/** 画面を離れる時の送信は、1往復足すと間に合わないことがある。この時間のうちに読めていて、読み直しの途中でもなければ、そのまま送る */
const READ_BEFORE_LEAVE_MS = 30 * 60000;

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

/** いま送るべき注文票。送れない状態（未発行・対象ゼロ）なら null */
function buildOrder(matchResults: MatchResult[], paid: string[], watchlist: string[]): { slug: string; order: OrderTicket } | null {
  const built = currentOrder(matchResults, paid, watchlist);
  return built && built.order.includedIds.length > 0 ? built : null;
}

/** この端末の今の中身。対象ゼロでも返す（ほかの端末との突き合わせに使う） */
function currentOrder(matchResults: MatchResult[], paid: string[], watchlist: string[]): { slug: string; order: OrderTicket } | null {
  const inputs = readInputs();
  if (!inputs.slug) return null; // まだ発行していない＝送る先が無い
  const includedIds = inputs.includedIds.filter((id) => UUID_RE.test(id));
  return {
    slug: inputs.slug,
    order: {
      v: 2,
      includedIds,
      retention: inputs.retention,
      eventLead: inputs.eventLead,
      eventLeadOverrides: inputs.eventLeadOverrides,
      attendingNewsUids: computeAttendingNewsUids(matchResults, paid),
      paidNewsUids: computePaidNewsUids(matchResults, paid),
      watchNewsUids: computeWatchNewsUids(watchlist, matchResults, paid),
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

/** ほかの端末で変わった分のうち、親の画面が持つ記録（選んだ予定・入金済み・気になる）を書き換える係 */
export type ApplyRemote = (change: Pick<MergeResult, "included" | "paid" | "watch">) => void;

export function useSubscriptionSaver(matchResults: MatchResult[], paid: string[], ready: boolean, watchlist: string[], applyRemote: ApplyRemote): SubscriptionSaver {
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [isStuck, setIsStuck] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  // タイマーから最新値を読むためのref
  const matchResultsRef = useRef(matchResults); matchResultsRef.current = matchResults;
  const paidRef = useRef(paid); paidRef.current = paid;
  const watchlistRef = useRef(watchlist); watchlistRef.current = watchlist;
  const readyRef = useRef(ready); readyRef.current = ready;
  const applyRemoteRef = useRef(applyRemote); applyRemoteRef.current = applyRemote;
  /** 倉庫の中身を最後に読めた時刻・読もうとした時刻 */
  const readOkAtRef = useRef(0);
  const readTriedAtRef = useRef(0);
  const readingRef = useRef<Promise<boolean> | null>(null);
  const timerRef = useRef<number | null>(null);
  const retryIndexRef = useRef(0);
  const inFlightRef = useRef(false);
  const savedToastTimerRef = useRef<number | null>(null);

  /** 読み直す頃合いか（at＝前に読んだ時刻） */
  const readIsOld = useCallback((at: number) => {
    return Date.now() - at > (readReadTimes().length < BUSY_READS_PER_HOUR ? READ_EVERY_MS : READ_EVERY_BUSY_MS);
  }, []);

  /** いま未送信かどうかを見て、画面表示を合わせる */
  const refreshUnsaved = useCallback(() => {
    const sig = signatureOf(buildOrder(matchResultsRef.current, paidRef.current, watchlistRef.current));
    const unsaved = sig !== null && sig !== readLastSavedSig();
    setHasUnsaved(unsaved);
    return unsaved;
  }, []);

  /**
   * 倉庫の今の中身を読み、ほかの端末で変わった所をこの端末に写す。
   * 読めた時（倉庫にもう無いと分かった時も）だけ true。読めなかった時に送ると、ほかの端末の分を消しうる。
   */
  const readRemote = useCallback((): Promise<boolean> => {
    if (readingRef.current) return readingRef.current;
    const run = async (): Promise<boolean> => {
      const slug = readInputs().slug;
      if (!slug || isFreshSlug(slug)) return true; // 突き合わせる相手がまだ無い
      readTriedAtRef.current = Date.now();
      const r = await restoreSubscription(slug);
      // 読んでいる間に、この端末で無効化・発行し直し・引き継ぎがあれば何もしない
      if (readInputs().slug !== slug || isReloadPending()) return true;
      if (!r.ok) {
        if (r.code === "not_found") { markRevoked(); return true; }
        if (r.code !== "legacy") return false;
        readOkAtRef.current = Date.now(); // 古い形の控えは突き合わせられない。今までどおり送って新しい形にする
        return true;
      }
      const remote = toSyncContent(r.order);
      const mine = currentOrder(matchResultsRef.current, paidRef.current, watchlistRef.current);
      const local = mine && contentOfOrder(mine.order);
      if (!remote || !local) return false;
      addReadTime();
      const base = readBase(slug);
      const m = mergeRemote(base.content, local, remote, base.own);
      writeBase(slug, remote);
      readOkAtRef.current = Date.now();
      // 入金済みから「行く」になった分は、入金済みの記録の側に入る。両方に入れると、入金済みを取り消しても行く公演のまま残る
      const paidThere = new Set(remote.paidNewsUids);
      const attending = { added: m.attending.added.filter((u) => !paidThere.has(u)), removed: m.attending.removed };
      if (attending.added.length + attending.removed.length > 0) writeAttendingRestored(applyChange(readAttendingRestored(), attending));
      // この後すぐに送る分にも入るよう、画面の描き直しを待たずに手元の値も替える
      paidRef.current = applyChange(paidRef.current, m.paid);
      watchlistRef.current = applyChange(watchlistRef.current, m.watch);
      if ([m.included, m.paid, m.watch].some((c) => c.added.length + c.removed.length > 0)) applyRemoteRef.current(m);
      if (m.retention) writeRetention(m.retention);
      if (m.eventLead) writeEventLead(m.eventLead);
      if (m.eventLeadOverrides) writeEventLeadOverrides(m.eventLeadOverrides);
      // 写した結果が倉庫と同じになったら、送る必要は無い。違うのに「送信済み」の印が付いていれば
      // （別の端末の上書きで消えていた）、印を外して送り直す
      const after = buildOrder(matchResultsRef.current, paidRef.current, watchlistRef.current);
      const content = after && contentOfOrder(after.order), sig = signatureOf(after);
      if (content && sig) {
        if (sameContent(content, remote)) matchLastSavedSig(sig);
        else if (sig === readLastSavedSig()) matchLastSavedSig("");
      }
      return true;
    };
    readingRef.current = run().finally(() => { readingRef.current = null; });
    return readingRef.current;
  }, []);

  const doSave = useCallback(async (leaving = false): Promise<boolean> => {
    if (inFlightRef.current) return false;
    // 引き継ぎ・読み込みの直後の読み込み直し中は送らない（画面の古い値が混ざるため。読み込み直した後に送り直す）
    if (isReloadPending()) return false;
    if (!readyRef.current) return false; // データが揃うまでは送らない（揃った時に下の起動時の処理が送る）
    let built = buildOrder(matchResultsRef.current, paidRef.current, watchlistRef.current);
    let sig = signatureOf(built);
    // 送るものが無くなった（同期をやめた等）／送る必要が消えた（元の状態に戻した）場合は、
    // 失敗の帯も一緒に下ろす。ここで下ろさないと、送る相手も直す手立ても無いのに
    // 「反映されていません」が出たままになり、Retryを押しても何も起きない状態に陥る。
    if (!built || sig === null) { setHasUnsaved(false); setIsStuck(false); return false; }
    if (sig === readLastSavedSig()) { setHasUnsaved(false); setIsStuck(false); return true; } // 送る必要なし

    inFlightRef.current = true;
    setSaveState("saving");
    try {
      // 読みに行っている途中か、最後の読み取りに失敗していれば、離れる時でも読めてから送る。
      // 倉庫の返事に7秒かかり、待たずに送って無効化した同期用URLが生き返った（2026-12-30 確認用URLで確認）。
      // 待つ間に画面が閉じたら送られないが、送信済みの印は付かないので、次に開いた時に送り直す
      const readPending = readTriedAtRef.current > readOkAtRef.current;
      if (!isFreshSlug(built.slug) && (leaving ? readPending || Date.now() - readOkAtRef.current > READ_BEFORE_LEAVE_MS : readIsOld(readOkAtRef.current))) {
        if (!(await readRemote())) throw new Error("同期の今の設定を読めませんでした");
        built = buildOrder(matchResultsRef.current, paidRef.current, watchlistRef.current);
        sig = signatureOf(built);
        // 別の端末で無効化されていた／写した結果、送る必要が無くなった
        if (!built || sig === null || sig === readLastSavedSig()) {
          retryIndexRef.current = 0;
          setLastError(null);
          setHasUnsaved(false);
          setIsStuck(false);
          setSaveState("idle");
          return built !== null;
        }
      }
      await uploadSubscriptionIcs(built.slug, built.order);
      // 送っている間にこの端末で無効化・引き継ぎをしていたら、印を付けない
      if (readInputs().slug !== built.slug) { setSaveState("idle"); return false; }
      // ★ 印を書き換えるのは、送信が成功したここだけ
      writeLastSavedSig(sig);
      const sent = contentOfOrder(built.order);
      if (sent) writeBase(built.slug, sent);
      if (isFreshSlug(built.slug)) { clearFreshSlug(); readOkAtRef.current = Date.now(); }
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
  }, [readRemote, readIsOld]);

  /** 変更を受けて、少し待ってから送る。
   *  ここで「保存中」にはしない——まだ何も送っていないのに表示だけ先に動かすと、
   *  チェックを1つ付けるたびに画面が反応して、見張られているように見える。
   *  表示が動くのは、実際に送り始めた doSave の中だけ。 */
  const scheduleSave = useCallback(() => {
    if (!refreshUnsaved() || !readyRef.current) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => { void doSave(); }, DEBOUNCE_MS);
    // 変更したまま画面を離れても間に合うよう、しばらく読んでいなければ先に読んでおく
    if (readIsOld(Math.max(readOkAtRef.current, readTriedAtRef.current))) void readRemote();
  }, [doSave, refreshUnsaved, readRemote, readIsOld]);

  // 設定値の変更（どの画面からでも）を受け取る
  useEffect(() => onInputsChanged(scheduleSave), [scheduleSave]);

  // 入金済み・貼り付け結果の変更を受け取る（これらは親が持っている状態）
  useEffect(() => { scheduleSave(); }, [paid, matchResults, watchlist, scheduleSave]);

  // 起動時（データが揃った時）：ほかの端末で変わった分を写し、前回送れなかった変更や、30日たった送り直しがあれば送る
  useEffect(() => {
    if (!ready) return;
    // 何度も開き直した時は、読む回数の上限に当たらないよう、少し前に読んだ分で済ませる
    const times = readReadTimes(), last = times[times.length - 1] ?? 0;
    const skip = times.length >= BUSY_READS_PER_HOUR && !readIsOld(last);
    if (skip) readOkAtRef.current = last;
    void (skip ? Promise.resolve(true) : readRemote()).then(() => { if (refreshUnsaved()) void doSave(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // 離脱時（タブを閉じる・隠れる）に保留中を即送信
  useEffect(() => {
    function flush() {
      if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
      void doSave(true);
    }
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
      else if (readyRef.current && readIsOld(Math.max(readOkAtRef.current, readTriedAtRef.current))) void readRemote();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
      if (timerRef.current) clearTimeout(timerRef.current);
      if (savedToastTimerRef.current) clearTimeout(savedToastTimerRef.current);
    };
  }, [doSave, readRemote, readIsOld]);

  const saveNow = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    retryIndexRef.current = 0;
    void doSave();
  }, [doSave]);

  return { saveState, hasUnsaved, isStuck, lastError, saveNow, saveImmediately: () => doSave() };
}
