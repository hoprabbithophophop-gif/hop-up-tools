/**
 * /api/hi-sessions の「写し」を作る・しまう・読む道具箱（`_` 始まりなので URL にはならない）。
 *
 * 写し = ある時点の客席データ1映像ぶんを、配る形（名簿と60秒ごとの区間）に切り分け済みで1つに束ねた物。
 * 配る時は束の中の必要な所をそのまま渡すだけなので、倉庫（Supabase）を読まず、組み立て直しもしない。
 *
 * 束の形: 1行目に目次（JSON）、改行、その後ろに中身が続く。目次の数字は中身の先頭からの位置と長さ（バイト）。
 */

import {
  buildRoster,
  buildSegments,
  segmentCount,
  type HiFullRow,
  type HiRosterRow,
  type HiSegmentRow,
} from './_hi-sessions-parts';

/** 目次。 */
export type SnapshotHead = {
  /** 束の形の版。形を変えたら上げる（前の形の写しは「無い」として扱われ、作り直される）。 */
  v: 1;
  /** この写しの名前。作り直すたびに変わる。 */
  id: string;
  /** 倉庫から読んだ時刻。 */
  builtAt: number;
  /** 倉庫側の合計の表から作った「中身が変わったか」の印。取れなかった時は null。 */
  version: string | null;
  /** 名簿の is_today を計算した日（世界標準時。倉庫の current_date と同じ）。 */
  day: string;
  roster: [number, number];
  segs: [number, number][];
};

type Bytes = Uint8Array<ArrayBuffer>;

export type Snapshot = { head: SnapshotHead; body: Bytes };

export const todayUtc = (now = Date.now()): string => new Date(now).toISOString().slice(0, 10);

/** 倉庫の行から写しを作る。 */
export function makeSnapshot(rows: HiFullRow[], version: string | null, now = Date.now()): Snapshot {
  const enc = new TextEncoder();
  const day = todayUtc(now);
  const roster = buildRoster(rows);
  const chunks: Bytes[] = [enc.encode(JSON.stringify({ ...roster, sessions: withToday(roster.sessions, day) }))];
  for (const seg of buildSegments(rows, segmentCount(roster.maxBucket))) chunks.push(enc.encode(seg));

  const spans: [number, number][] = [];
  let at = 0;
  for (const c of chunks) {
    spans.push([at, c.byteLength]);
    at += c.byteLength;
  }
  const body = new Uint8Array(at);
  chunks.forEach((c, i) => body.set(c, spans[i][0]));
  const id = `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return { head: { v: 1, id, builtAt: now, version, day, roster: spans[0], segs: spans.slice(1) }, body };
}

/** しまう形（1本のバイト列）にする。 */
export function packSnapshot(s: Snapshot): Bytes {
  const head = new TextEncoder().encode(JSON.stringify(s.head) + '\n');
  const out = new Uint8Array(head.byteLength + s.body.byteLength);
  out.set(head, 0);
  out.set(s.body, head.byteLength);
  return out;
}

/** しまってあった物を読む。壊れている・途中で切れている・形の版が違う時は null（＝写しが無いのと同じ扱い）。 */
export function unpackSnapshot(buf: ArrayBuffer | null | undefined): Snapshot | null {
  try {
    if (!buf) return null;
    const all = new Uint8Array(buf);
    const nl = all.indexOf(10);
    if (nl <= 0) return null;
    const head = JSON.parse(new TextDecoder().decode(all.subarray(0, nl))) as SnapshotHead;
    if (!isHead(head)) return null;
    const body = all.subarray(nl + 1);
    // 中身が目次のとおりに隙間なく並び、最後まで届いているか。端の文字も見る。
    let at = 0;
    for (const [i, [off, len]] of [head.roster, ...head.segs].entries()) {
      if (off !== at || len < 2) return null;
      at += len;
      if (at > body.byteLength) return null;
      const [open, close] = i === 0 ? [123, 125] : [91, 93]; // 名簿は { }、区間は [ ]
      if (body[off] !== open || body[at - 1] !== close) return null;
    }
    return at === body.byteLength ? { head, body } : null;
  } catch {
    return null;
  }
}

export function isHead(h: unknown): h is SnapshotHead {
  const x = h as SnapshotHead | null;
  const span = (s: unknown) => Array.isArray(s) && s.length === 2 && s.every((n) => Number.isInteger(n) && n >= 0);
  return (
    !!x && x.v === 1 && typeof x.id === 'string' && Number.isFinite(x.builtAt) && typeof x.day === 'string' &&
    span(x.roster) && Array.isArray(x.segs) && x.segs.length > 0 && x.segs.every(span)
  );
}

export const cut = (s: Snapshot, [off, len]: [number, number]): Bytes => s.body.subarray(off, off + len);

function withToday<T extends { played_date: string; is_today: boolean }>(rows: T[], day: string): T[] {
  return rows.map((r) => ({ ...r, is_today: r.played_date === day }));
}

/** 日付が変わった後に、前の日に作った名簿の is_today を今日に合わせる。 */
export function rosterForDay(rosterJson: string, day: string): string {
  const roster = JSON.parse(rosterJson) as { sessions: HiRosterRow[]; maxBucket: number };
  return JSON.stringify({ ...roster, sessions: withToday(roster.sessions, day) });
}

/** 名簿と区間から、切り分ける前の全件の形に戻す（`part` を付けない呼び方のため）。 */
export function fullRows(s: Snapshot, day: string): HiFullRow[] {
  const dec = new TextDecoder();
  const { sessions } = JSON.parse(dec.decode(cut(s, s.head.roster))) as { sessions: HiRosterRow[] };
  const b10 = new Map<number, number[]>();
  const b20 = new Map<number, number[]>();
  const add = (m: Map<number, number[]>, k: number, v: number[]) => {
    const cur = m.get(k);
    if (cur) for (const x of v) cur.push(x);
    else m.set(k, v);
  };
  for (const span of s.head.segs) {
    for (const r of JSON.parse(dec.decode(cut(s, span))) as HiSegmentRow[]) {
      add(b10, r.session_hash, r.bucket_indices);
      if (r.bucket_indices_20) add(b20, r.session_hash, r.bucket_indices_20);
    }
  }
  return withToday(sessions, day).map(({ hi_count: _drop, ...r }) => ({
    session_hash: r.session_hash,
    member_id: r.member_id,
    is_today: r.is_today,
    bucket_indices: b10.get(r.session_hash) ?? [],
    bucket_indices_20: b20.get(r.session_hash) ?? null,
    played_date: r.played_date,
    special_mode: r.special_mode,
    special_event_key: r.special_event_key,
  }));
}
