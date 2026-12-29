/**
 * 同じ同期用URLを2台以上の端末で使う時の突き合わせ（画面も端末の記録も触らない計算だけ）。
 *
 * ■ なぜ要るか
 * 端末は選んだ予定を丸ごと送って倉庫を上書きする。突き合わせずに送ると、もう片方の端末で足した
 * 公演が消え、締切の予定がカレンダーから無くなる（2026-12-30 に手元で確認）。
 *
 * ■ やり方
 * 「最後に合わせた時の中身（base）」と「倉庫の今の中身（remote）」の差だけを、この端末に写す。
 * ただ足し合わせると、外した予定や「申込んだ」で消した締切が戻ってくるので、足し合わせにはしない。
 * base が無い端末だけは、外した物か知らない物かを見分けられないので、消さずに足すだけにする。
 */
import type { EventLeadSetting, OrderTicket, RetentionMode } from "../../lib/icsCore";

export interface SyncContent {
  includedIds: string[];
  retention: RetentionMode;
  eventLead: EventLeadSetting;
  eventLeadOverrides: Record<string, EventLeadSetting>;
  attendingNewsUids: string[];
  paidNewsUids: string[];
  watchNewsUids: string[];
}

export interface ListChange { added: string[]; removed: string[] }

export interface MergeResult {
  included: ListChange;
  attending: ListChange;
  paid: ListChange;
  watch: ListChange;
  /** 倉庫の側で変わっていた時だけ入る */
  retention?: RetentionMode;
  eventLead?: EventLeadSetting;
  eventLeadOverrides?: Record<string, EventLeadSetting>;
}

const RETENTIONS = ["after-event-1m", "6m", "forever"];
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

function isLead(v: unknown): v is EventLeadSetting {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return (o.hours === null || typeof o.hours === "number") && typeof o.dayBefore === "boolean";
}

/** 倉庫や端末の記録から読んだ物を、決まった形にそろえる。形が違えば null */
export function toSyncContent(v: unknown): SyncContent | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o.includedIds) || !RETENTIONS.includes(o.retention as string) || !isLead(o.eventLead)) return null;
  const overrides: Record<string, EventLeadSetting> = {};
  if (typeof o.eventLeadOverrides === "object" && o.eventLeadOverrides !== null) {
    for (const [k, x] of Object.entries(o.eventLeadOverrides)) if (isLead(x)) overrides[k] = x;
  }
  return {
    includedIds: strings(o.includedIds),
    retention: o.retention as RetentionMode,
    eventLead: { hours: o.eventLead.hours, dayBefore: o.eventLead.dayBefore },
    eventLeadOverrides: overrides,
    attendingNewsUids: strings(o.attendingNewsUids),
    paidNewsUids: strings(o.paidNewsUids),
    watchNewsUids: strings(o.watchNewsUids),
  };
}

export const contentOfOrder = (order: OrderTicket): SyncContent | null => toSyncContent(order);

const leadKey = (l: EventLeadSetting | undefined) => (l ? `${l.hours}/${l.dayBefore}` : "");
const listKey = (l: string[]) => [...new Set(l)].sort().join(",");

/** 並び順の違いを無視して、中身が同じか */
export function sameContent(a: SyncContent, b: SyncContent): boolean {
  const ovr = (c: SyncContent) => JSON.stringify(Object.keys(c.eventLeadOverrides).sort().map((k) => [k, leadKey(c.eventLeadOverrides[k])]));
  return listKey(a.includedIds) === listKey(b.includedIds)
    && a.retention === b.retention
    && leadKey(a.eventLead) === leadKey(b.eventLead)
    && ovr(a) === ovr(b)
    && listKey(a.attendingNewsUids) === listKey(b.attendingNewsUids)
    && listKey(a.paidNewsUids) === listKey(b.paidNewsUids)
    && listKey(a.watchNewsUids) === listKey(b.watchNewsUids);
}

function diffList(base: string[] | null, local: string[], remote: string[]): ListChange {
  const l = new Set(local), r = new Set(remote);
  if (!base) return { added: remote.filter((x) => !l.has(x)), removed: [] };
  const b = new Set(base);
  return {
    added: remote.filter((x) => !b.has(x) && !l.has(x)),
    removed: base.filter((x) => !r.has(x) && l.has(x)),
  };
}

/**
 * 倉庫の側で起きた変化のうち、この端末にまだ無い物を出す。両方で変えた設定は、この端末の値を残す。
 *
 * canRemove=false は、base が前の版の送信済みの印から作った物の時。前の版は端末2台で上書きし合うので、
 * 倉庫に無いのは「外した」のか「上書きで消えた」のか分からない。外すと、消えた公演が端末の側からも消える。
 */
export function mergeRemote(base: SyncContent | null, local: SyncContent, remote: SyncContent, canRemove = true): MergeResult {
  const attendingRemote = new Set(remote.attendingNewsUids);
  const watch = diffList(base?.watchNewsUids ?? null, local.watchNewsUids, remote.watchNewsUids);
  const result: MergeResult = {
    included: diffList(base?.includedIds ?? null, local.includedIds, remote.includedIds),
    attending: diffList(base?.attendingNewsUids ?? null, local.attendingNewsUids, remote.attendingNewsUids),
    paid: diffList(base?.paidNewsUids ?? null, local.paidNewsUids, remote.paidNewsUids),
    // 当選・入金済みになった公演は「気になる」の一覧から外れて送られてくる。気になるをやめたわけではないので外さない
    watch: { added: watch.added, removed: watch.removed.filter((u) => !attendingRemote.has(u)) },
  };
  if (!canRemove) for (const c of [result.included, result.attending, result.paid, result.watch]) c.removed = [];
  if (!base) return result;
  if (remote.retention !== base.retention && local.retention === base.retention) result.retention = remote.retention;
  if (leadKey(remote.eventLead) !== leadKey(base.eventLead) && leadKey(local.eventLead) === leadKey(base.eventLead)) result.eventLead = remote.eventLead;
  const next = { ...local.eventLeadOverrides };
  let changed = false;
  for (const k of new Set([...Object.keys(base.eventLeadOverrides), ...Object.keys(remote.eventLeadOverrides)])) {
    const b = base.eventLeadOverrides[k], r = remote.eventLeadOverrides[k], l = local.eventLeadOverrides[k];
    if (leadKey(r) === leadKey(b) || leadKey(l) !== leadKey(b)) continue;
    if (r) next[k] = r; else delete next[k];
    changed = true;
  }
  if (changed) result.eventLeadOverrides = next;
  return result;
}

export const applyChange = (list: string[], c: ListChange): string[] => {
  const drop = new Set(c.removed);
  return [...new Set([...list.filter((x) => !drop.has(x)), ...c.added])];
};

/**
 * 前の版の端末には「最後に合わせた時の中身」の控えが無い。代わりに、送信済みの印（useSubscriptionSaver の
 * signatureOf が | でつないだ文字列）から組み立てる。読めない時は null。
 */
export function contentFromSignature(slug: string, sig: string | null): SyncContent | null {
  const p = (sig ?? "").split("|");
  if (p.length < 8 || p[0] !== slug) return null;
  const list = (s: string) => (s === "" ? [] : s.split(","));
  try {
    return toSyncContent({
      includedIds: list(p[1]),
      retention: p[2],
      eventLead: JSON.parse(p[3]),
      // 公演ごとの通知の鍵には | が入るので、前と後ろを数えて残りを全部つなぐ
      eventLeadOverrides: JSON.parse(p.slice(4, -3).join("|")),
      attendingNewsUids: list(p[p.length - 3]),
      paidNewsUids: list(p[p.length - 2]),
      watchNewsUids: list(p[p.length - 1]),
    });
  } catch { return null; }
}
