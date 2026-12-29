/**
 * Cloudflare Pages Function: /api/hi-sessions?video_id=...
 *
 * hi-tension の客席・歴代累計に使うセッション一覧を返す。
 *   ?part=roster     … 名簿だけ（目盛り表の 2 列を抜いた全行＋挙げた回数）
 *   ?part=seg&seg=N  … N 番目の 60 秒区間のタップだけ
 *   part 無し        … 全件（画面が名簿を読めなかった時の控えの道）
 * 返すデータの形は、画面が倉庫（Supabase）を直接読んだ時と同じ。
 * 画面は、ここが失敗した時だけ倉庫を直接読む。
 *
 * ── 写しから配る（2026-12-28）──
 * 前は45秒だけの写しだったので、来る人がまばらな時はほぼ毎回、倉庫から全件を読んでいた。
 * 今は「配る形に切り分け済みの写し」を長く置き、倉庫には数分に1回「変わったか」だけを聞く。
 * 全件を読み直すのは、新しい挙手があって中身が変わった時だけ。
 *
 *   写しの置き場所: 大元は KV（HI_SNAPSHOT。無料枠で1日1,000回まで書ける）。その手前に、配る場所ごとの
 *   エッジの写し。KV がつながっていない・書けない（枠を使い切った、25MB を超えた）時は、エッジだけで動く。
 *
 *   前に確かめてから  3分以内      … 何も聞かずに写しを配る
 *                     3〜6分       … 写しをすぐ配り、裏で確かめる
 *                     6分より前    … 先に確かめる（4秒待っても終わらなければ、今ある写しを配る）
 *   「変わっていない」と言われても、読んでから6時間たった写しは読み直す（印のほうが止まっていても固まらない）。
 *   倉庫が混んで確かめられない・読み直せない時も、今ある写しを配る。
 *   写しが無い・壊れている時は、倉庫から読んで作る。それも駄目なら 502（画面が直接読む道へ回る）。
 *   ?check=（何か）を付けると、必ず先に確かめてから配る（保存の試しの台本 check-save.mjs が使う）。
 */

import type { HiFullRow } from './_hi-sessions-parts';
import {
  cut,
  fullRows,
  isHead,
  makeSnapshot,
  packSnapshot,
  rosterForDay,
  todayUtc,
  unpackSnapshot,
  type Snapshot,
  type SnapshotHead,
} from './_hi-sessions-snapshot';

interface KVLike {
  get(key: string, type: 'arrayBuffer'): Promise<ArrayBuffer | null>;
  put(key: string, value: Uint8Array, options: { expirationTtl: number }): Promise<void>;
}

interface Env {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  HI_SNAPSHOT?: KVLike;
}

type Ctx = { env: Env; waitUntil(p: Promise<unknown>): void };

const MIN = 60_000;
/** 確かめてからこの間は、倉庫に何も聞かない。 */
const FRESH_MS = 3 * MIN;
/** ここまでは写しをすぐ配って裏で確かめる。過ぎていたら先に確かめる。＝新しい挙手の遅れの上限の目安。 */
const BACKGROUND_MS = 6 * MIN;
/** 先に確かめる時に、待つ上限。 */
const WAIT_MS = 4_000;
/** 印が同じでも、読んでからこれだけたったら読み直す。 */
const MAX_AGE_MS = 6 * 60 * MIN;
/** KV に書く間隔の下限（1映像・配る場所ごと）。書ける回数は1日1,000回まで。間の写しはエッジに置く。 */
const KV_EVERY_MS = 10 * MIN;
/** KV に置く最少の人数。少ない映像は1回で読めるので、書ける回数を使わない（でたらめな番号で使い切られるのも防ぐ）。 */
const KV_MIN_ROWS = 100;
/** KV から自動で消えるまで（秒）。30日だれも作り直さなかった映像は片づく。 */
const KV_KEEP_SECONDS = 30 * 86_400;
/** ?check= で必ず確かめるのは、映像ごとにこの間隔で1回まで。間に来た分はふだんの配り方にする。 */
const CHECK_EVERY_MS = 5_000;
/** 確かめている間・失敗した後に、ほかの人が重ねて聞きに行かないようにする間。 */
const RETRY_MS = MIN;
/** 「変わったか」を聞く時の上限。 */
const VERSION_TIMEOUT_MS = 2_000;
/** エッジに置く長さ（秒）。中身の新しさは上の決まりで見るので、長く置いてよい。 */
const KEEP_SECONDS = 86_400;
/** 1件も挙手が無い映像は、短くだけ覚える（KV には書かない）。 */
const EMPTY_SECONDS = 45;

/** PostgREST の1ページ上限。view が1000行超でもページングして全件返す。 */
const PAGE = 1000;
/** 従来クライアントと同じ列だけ取る（形を変えない）。 */
const SELECT =
  'session_hash,member_id,is_today,bucket_indices,bucket_indices_20,played_date,special_mode,special_event_key';

/** エッジに置く「今の写し」の札。checkedAt = 最後に倉庫で確かめた時刻、until = それまでは聞きに行かない。 */
type Current = { head: SnapshotHead; checkedAt: number; until: number };

/** この処理の中で、映像ごとに最後に確かめ始めた時刻。ほぼ同時に来た人が、札が書かれる前に重ねて聞きに行くのを防ぐ。 */
const asking = new Map<string, number>();
/** 同じく、最後に ?check= で確かめた時刻。 */
const checked = new Map<string, number>();

export async function onRequest(context: { request: Request } & Ctx): Promise<Response> {
  const { env } = context;
  const url = new URL(context.request.url);
  const videoId = url.searchParams.get('video_id');
  const part = url.searchParams.get('part');
  const segRaw = url.searchParams.get('seg');
  const seg = segRaw == null ? NaN : Number(segRaw);

  if (part && part !== 'roster' && part !== 'seg') return new Response('unknown part', { status: 400 });
  if (part === 'seg' && (!Number.isInteger(seg) || seg < 0)) return new Response('bad seg', { status: 400 });

  // 必要情報が無い・映像の番号の形でない時は「空っぽ」を返す（壊さない）。
  if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId) || !env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) {
    return json(part === 'roster' ? '{"sessions":[],"maxBucket":0}' : '[]', 'no-store');
  }

  const store = new Store(context, `${url.origin}${url.pathname}?video_id=${videoId}`, videoId);
  const now = Date.now();
  const force = url.searchParams.has('check') && now - (checked.get(videoId) ?? 0) >= CHECK_EVERY_MS;
  if (force) checked.set(videoId, now);
  const cur = await store.current();
  const fresh = !force && !!cur && now < cur.until;

  // いちばん多い道: 確かめたばかりで、欲しい所がエッジにある。
  if (cur && fresh) {
    const hit = await store.part(cur.head, part, seg);
    if (hit != null) return reply(hit, cur.head, part);
  }

  // 確かめる番なら、写しを取り出す前に札を延ばす（取り出している間に来た人が重ねて聞きに行かないように）。
  if (cur && !fresh) await store.putCurrent({ ...cur, until: now + RETRY_MS });

  const snap = await store.snapshot(cur);
  if (!snap) {
    const made = await refresh(context, store, videoId, null);
    return made ? answer(made, part, seg) : new Response('upstream error', { status: 502 });
  }
  if (fresh) {
    context.waitUntil(part ? store.putParts(snap) : store.putFull(snap)); // エッジに無かった所を置き直す
    return answer(snap, part, seg);
  }

  if (!force && now - (asking.get(videoId) ?? 0) < RETRY_MS) return answer(snap, part, seg);
  asking.set(videoId, now);
  const checkedAt = cur?.checkedAt ?? 0;
  if (!cur) await store.putCurrent({ head: snap.head, checkedAt, until: now + RETRY_MS });
  const work = refresh(context, store, videoId, snap);
  if (force) return answer((await work) ?? snap, part, seg);
  context.waitUntil(work);
  if (now - checkedAt < BACKGROUND_MS) return answer(snap, part, seg);
  const latest = await Promise.race([work, new Promise<null>((r) => setTimeout(() => r(null), WAIT_MS))]);
  return answer(latest ?? snap, part, seg);
}

/**
 * 倉庫に「変わったか」を聞き、変わっていたら読み直して写しを作り替える。
 * 変わっていなければ今の写しを、倉庫が答えない時は null を返す。
 */
async function refresh(ctx: Ctx, store: Store, videoId: string, old: Snapshot | null): Promise<Snapshot | null> {
  try {
    // 印は中身より先に取る。読んでいる間に増えたら印が古いままになり、次の確かめで読み直される。
    const version = await loadVersion(ctx.env, videoId);
    if (version === undefined && old) return null; // 倉庫が答えない。重い読み直しまで重ねない
    if (old && version != null && version === old.head.version && Date.now() - old.head.builtAt < MAX_AGE_MS) {
      await store.putCurrent({ head: old.head, checkedAt: Date.now(), until: Date.now() + FRESH_MS });
      return old;
    }
    const rows = await loadAllRows(ctx.env, videoId);
    if (!rows) return null;
    const made = makeSnapshot(rows, version ?? null);
    ctx.waitUntil(store.save(made, rows.length, !old));
    return made;
  } catch (e) {
    console.warn('[hi-sessions] refresh failed:', e);
    return null;
  }
}

/** 合計の表（映像×回ごとに1行）から印を作る。表が無い時は null、倉庫が答えない時は undefined。 */
async function loadVersion(env: Env, videoId: string): Promise<string | null | undefined> {
  try {
    const res = await fetch(
      `${env.VITE_SUPABASE_URL}/rest/v1/hi_heatmap_totals?video_id=eq.${videoId}` +
        `&select=event_key,rev&order=event_key.asc`,
      { headers: dbHeaders(env), signal: AbortSignal.timeout(VERSION_TIMEOUT_MS) },
    );
    if (res.status === 404) return null;
    if (!res.ok) return undefined;
    return JSON.stringify(await res.json());
  } catch {
    return undefined;
  }
}

/** Supabase の全行を、1000 行ずつめくって集める。途中で失敗したら null（取れた分だけを渡すことはしない）。 */
async function loadAllRows(env: Env, videoId: string): Promise<HiFullRow[] | null> {
  const all: HiFullRow[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const res = await fetch(
      `${env.VITE_SUPABASE_URL}/rest/v1/hi_aggregations?video_id=eq.${videoId}` +
        `&select=${SELECT}&order=session_hash.asc&limit=${PAGE}&offset=${offset}`,
      { headers: dbHeaders(env) },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as HiFullRow[];
    for (const r of rows) all.push(r);
    if (rows.length < PAGE) break; // 最終ページ
    if (offset > 500_000) break; // 暴走ブレーキ（理論上届かない）
  }
  return all;
}

function dbHeaders(env: Env): Record<string, string> {
  return {
    apikey: env.VITE_SUPABASE_ANON_KEY as string,
    Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}`,
    Accept: 'application/json',
  };
}

/** 写しの置き場所。どの読み書きも、失敗したら「無かった」ことにして先へ進む。 */
class Store {
  // @ts-ignore caches は CF Workers/Pages のグローバル
  private cache = caches.default as Cache;
  /** KV にある写しを作った時刻（読んだ時に覚える）。 */
  private kvBuiltAt = 0;
  constructor(private ctx: Ctx, private base: string, private videoId: string) {}

  private key = (tail: string) => new Request(`${this.base}&${tail}`, { method: 'GET' });
  private partKey = (id: string, name: string) => this.key(`__snap=${id}&__part=${name}`);
  private kvKey = () => `hi-sessions/v1/${this.videoId}`;

  private async match(key: Request): Promise<Response | undefined> {
    try { return await this.cache.match(key); } catch { return undefined; }
  }
  private async put(key: Request, body: BodyInit, seconds = KEEP_SECONDS): Promise<void> {
    try {
      await this.cache.put(key, new Response(body, { headers: { 'Cache-Control': `public, s-maxage=${seconds}` } }));
    } catch (e) { console.warn('[hi-sessions] edge put failed:', e); }
  }

  async current(): Promise<Current | null> {
    try {
      const c = (await (await this.match(this.key('__cur=1')))?.json()) as Current | undefined;
      return c && isHead(c.head) && typeof c.checkedAt === 'number' && typeof c.until === 'number' ? c : null;
    } catch { return null; }
  }
  putCurrent = (c: Current, seconds?: number) => this.put(this.key('__cur=1'), JSON.stringify(c), seconds);

  /** エッジにある1切れ。名簿は日付を合わせるので文字で返す。 */
  async part(head: SnapshotHead, part: string | null, seg: number): Promise<BodyInit | null> {
    if (part === 'seg' && seg >= head.segs.length) return '[]';
    const res = await this.match(this.partKey(head.id, part === 'seg' ? String(seg) : part ?? fullName()));
    if (!res) return null;
    try { return part === 'roster' ? await res.text() : res.body; } catch { return null; }
  }
  async putParts(s: Snapshot, seconds?: number): Promise<void> {
    await Promise.all([
      this.put(this.partKey(s.head.id, 'roster'), cut(s, s.head.roster), seconds),
      ...s.head.segs.map((span, i) => this.put(this.partKey(s.head.id, String(i)), cut(s, span), seconds)),
    ]);
  }

  /** 全件をまとめた形（part を付けない古い呼び方）。組み立てが重いので、できた物を置く。 */
  putFull = (s: Snapshot) => this.put(this.partKey(s.head.id, fullName()), JSON.stringify(fullRows(s, todayUtc())), FRESH_MS / 1000);

  /** 写しの束。KV を見て、札の写しより古ければエッジの束も見て、新しいほうを使う。 */
  async snapshot(cur: Current | null): Promise<Snapshot | null> {
    let best: Snapshot | null = null;
    try {
      best = unpackSnapshot(await this.ctx.env.HI_SNAPSHOT?.get(this.kvKey(), 'arrayBuffer'));
      this.kvBuiltAt = best?.head.builtAt ?? 0;
    } catch (e) { console.warn('[hi-sessions] kv get failed:', e); }
    if (best && (!cur || best.head.builtAt >= cur.head.builtAt)) return best;
    try {
      const edge = unpackSnapshot(await (await this.match(this.key('__pack=1')))?.arrayBuffer());
      if (edge && (!best || edge.head.builtAt > best.head.builtAt)) best = edge;
    } catch { /* エッジが読めない時は KV の物を使う */ }
    return best;
  }

  async save(s: Snapshot, rows: number, first: boolean): Promise<void> {
    const empty = rows === 0 && first;
    const seconds = empty ? EMPTY_SECONDS : KEEP_SECONDS;
    await this.putParts(s, seconds); // 切れ端を先に、札を最後に（札だけあって中身が無い時間を作らない）
    const packed = packSnapshot(s);
    let inKv = false;
    if (this.ctx.env.HI_SNAPSHOT && rows >= KV_MIN_ROWS && s.head.builtAt - this.kvBuiltAt >= KV_EVERY_MS) {
      try { await this.ctx.env.HI_SNAPSHOT.put(this.kvKey(), packed, { expirationTtl: KV_KEEP_SECONDS }); inKv = true; }
      catch (e) { console.warn('[hi-sessions] kv put failed:', e); }
    }
    if (!inKv) await this.put(this.key('__pack=1'), packed, seconds);
    const now = Date.now();
    await this.putCurrent({ head: s.head, checkedAt: now, until: now + FRESH_MS }, seconds);
  }
}

/** 全件の形は「今日の席」を中に含むので、日付ごとに分けて置く。 */
const fullName = () => `full-${todayUtc()}`;

/** 写しの束から、頼まれた所を返す。 */
function answer(s: Snapshot, part: string | null, seg: number): Response {
  if (!part) return json(JSON.stringify(fullRows(s, todayUtc())));
  if (part === 'roster') return reply(new TextDecoder().decode(cut(s, s.head.roster)), s.head, part);
  return json(seg < s.head.segs.length ? cut(s, s.head.segs[seg]) : '[]');
}

/** 名簿の「今日の席」は、写しを作った日ではなく配る日で決める。 */
function reply(body: BodyInit, head: SnapshotHead, part: string | null): Response {
  const today = todayUtc();
  return json(part === 'roster' && head.day !== today ? rosterForDay(body as string, today) : body);
}

function json(body: BodyInit, cacheControl = 'public, s-maxage=45'): Response {
  return new Response(body, {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cacheControl },
  });
}
