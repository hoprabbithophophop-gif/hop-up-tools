/**
 * 駅の電車に出す情報を、1日1回集める係。倉庫の時計（pg_cron）が呼ぶ。
 *
 * job=hp    公式サイト: スケジュールの画面1枚・年ごとの予定ファイル1〜2個・リンク一覧1枚
 * job=blog  アメブロの更新通知（リンク一覧に載っていて、どのグループの物か分かるブログだけ）
 * job=diary 研修生のリハーサル日記の一覧1枚（記事の中は読まない）
 *
 * 決まり: 毎回 robots.txt を先に読んで従う。1件ずつ間を空けて読む。断られたら（403・429）その日はやめる。ログインしない。
 *         読んだページは残さない・記録に出さない。知らせと返事に出すのは、件数と失敗の札だけ。
 * dry=1 を付けると、読むだけで棚に書かず、件数だけを返す（ページの形が合うかを確かめる時に使う）。
 *
 * 呼べるのは、棚の中の合言葉（station_keys）を持つ人だけ。合言葉は倉庫が自分で作る。
 * 環境変数は倉庫が自動で入れる SUPABASE_URL・SUPABASE_SERVICE_ROLE_KEY と、前からある DISCORD_WEBHOOK_URL だけ。
 */
import {
  blogFeedUrl, DIARY_LIST, FeedError, HP_LINKS, HP_SCHEDULE, norm, pageRefuses, readAccounts, readBlog, readDiary, readProfiles, readSchedule,
  robotsAllows, robotsRules, scheduleUrl, yearsToRead, type FeedRow, type Shape,
} from "../_shared/stationFeed.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const DB = env("SUPABASE_URL");
const KEY = env("SUPABASE_SERVICE_ROLE_KEY");
const GAP_MS = Number(env("STATION_GAP_MS") || 1500);
const MAX_BYTES = 12_000_000;
const MAX_BLOGS = 70;
/** 倉庫の受付係は150秒で切られる。読み取りはここまでに終え、残りを保存と知らせに使う */
const BUDGET_MS = 105_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// ─── 棚 ───
async function db<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${DB}/rest/v1/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new FeedError(`db_${r.status}`);
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}

// ─── 読みに行く ───
class Reader {
  private last = 0;
  private rules = new Map<string, ReturnType<typeof robotsRules>>();
  reads = 0;
  private until: number;
  constructor(until: number) {
    this.until = until;
  }
  private async get(url: string, rules: ReturnType<typeof robotsRules>, hops = 0): Promise<{ status: number; text: string }> {
    const wait = this.last + GAP_MS - Date.now();
    if (Date.now() + Math.max(wait, 0) > this.until - 1000) throw new OutOfTime("out_of_time");
    if (wait > 0) await sleep(wait);
    this.last = Date.now();
    this.reads++;
    let next: string | null;
    try {
      const r = await fetch(url, { headers: { Accept: "text/html,application/json,application/xml;q=0.9,*/*;q=0.8" }, redirect: "manual", signal: AbortSignal.timeout(Math.min(25000, this.until - Date.now())) });
      next = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
      if (!next) return { status: r.status, text: await bodyOf(r) };
      await r.body?.cancel();
    } catch (e) {
      throw e instanceof FeedError ? e : new FeedError("no_answer");
    }
    // 転送は、行く前に確かめる。別のサイトへは行かない（そのサイトの決まりを読んでいないため）
    const to = URL.canParse(next, url) ? new URL(next, url) : null;
    if (!to || to.protocol !== "https:" || to.origin !== new URL(url).origin || hops >= 3) throw new FeedError("moved_away");
    if (!robotsAllows(rules, to.href)) throw new FeedError("robots_refused");
    return this.get(to.href, rules, hops + 1);
  }
  async read(url: string): Promise<string> {
    const origin = new URL(url).origin;
    let rules = this.rules.get(origin);
    if (!rules) {
      const r = await this.get(`${origin}/robots.txt`, []);
      // 決まりの紙が無い（404）時だけ、決まり無しとして進む。読めない時は進まない
      if (r.status !== 200 && r.status !== 404 && r.status !== 410) throw new FeedError(`robots_${r.status}`);
      rules = r.status === 200 ? robotsRules(r.text) : [];
      this.rules.set(origin, rules);
    }
    if (!robotsAllows(rules, url)) throw new FeedError("robots_refused");
    const r = await this.get(url, rules);
    if (r.status === 403 || r.status === 429) throw new Refused(`refused_${r.status}`);
    if (r.status !== 200) throw new FeedError(`http_${r.status}`);
    if (pageRefuses(r.text)) throw new FeedError("page_refused");
    return r.text;
  }
}
class Refused extends FeedError {}
class OutOfTime extends FeedError {}
/** 少しずつ読み、大きすぎたら途中でやめる */
async function bodyOf(r: Response): Promise<string> {
  if (!r.body) return "";
  const d = new TextDecoder();
  let text = "";
  let size = 0;
  for (const reader = r.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) return text + d.decode();
    size += value.byteLength;
    if (size > MAX_BYTES) { await reader.cancel(); throw new FeedError("too_big"); }
    text += d.decode(value, { stream: true });
  }
}

type Prune = "all" | { prefix: string; from: string }[];
/** partial: 取れなかった所の札。保存はするが、前の回と違う時は知らせる */
interface Result { rows: FeedRow[]; prune: Prune; accounts?: unknown[]; shape: Shape; partial: string[] }

async function roster(): Promise<{ groupOf: Map<string, string>; display: Map<string, string> }> {
  const m = await db<{ name: string; group_name: string }[]>("hello_members?select=name,group_name&active=eq.true");
  if (m.length < 30) throw new FeedError("few_members");
  return { groupOf: new Map(m.map((x) => [norm(x.name), x.group_name])), display: new Map(m.map((x) => [norm(x.name), x.name])) };
}

async function hp(reader: Reader, now: number, before: Shape): Promise<Result> {
  const { groupOf, display } = await roster();
  const p = readProfiles(await reader.read(HP_SCHEDULE));
  const files: unknown[] = [];
  for (const y of yearsToRead(p, now)) {
    let t: string;
    try {
      t = await reader.read(scheduleUrl(p, y));
    } catch (e) {
      // 来年の分は、まだ置かれていない事がある
      if (files.length && e instanceof FeedError && e.message === "http_404") continue;
      throw e;
    }
    try {
      files.push(JSON.parse(t));
    } catch {
      throw new FeedError("hp_json_broken");
    }
  }
  const { rows, shape } = await readSchedule(files, p, groupOf, now);
  const partial: string[] = [];
  if ((shape.unknown_kind as string[]).length) partial.push("new_kind");
  if ((shape.no_group as number) > rows.length * 0.3) partial.push("no_group");
  // 前の回はいくつもあった種類が、急に0件になった（分類の名前が変わったおそれ）
  for (const k of ["TV", "RADIO", "MAGAZINE", "WEB", "RELEASE", "TICKET", "STREAM", "EVENT"]) if (Number(before[k] ?? 0) >= 3 && !shape[k]) partial.push(`gone_${k}`);
  for (const r of rows) r.members = r.members.map((m) => display.get(norm(m)) ?? m);
  // 入口の一覧が読めない時は、予定だけ入れて、入口は前の分を残す。止めてある時は読みにも行かない
  let accounts: ReturnType<typeof readAccounts> | undefined;
  if (!(await db<boolean>("rpc/station_is_stopped", { p_key: "links" }))) {
    try {
      accounts = readAccounts(await reader.read(HP_LINKS), p, groupOf);
      for (const a of accounts) if (a.owner) a.owner = display.get(norm(a.owner)) ?? a.owner;
      shape.accounts = accounts.length;
    } catch (e) {
      if (!(e instanceof FeedError)) throw e;
      partial.push(`links_${e.message}`);
    }
  }
  return { rows, prune: "all", accounts, shape, partial };
}

async function blog(reader: Reader, now: number): Promise<Result> {
  const { groupOf, display } = await roster();
  const list = (await db<{ account: string; group_name: string; owner: string | null }[]>("rpc/station_blogs", {})).slice(0, MAX_BLOGS);
  if (!list.length) throw new FeedError("blog_no_list");
  const out: Result = { rows: [], prune: [], shape: { blogs: list.length }, partial: [] };
  let ok = 0;
  for (const b of list) {
    try {
      const { rows, oldest } = readBlog(await reader.read(blogFeedUrl(b.account)), b.account, b.group_name, b.owner, groupOf, display, now);
      ok++;
      out.rows.push(...rows);
      if (oldest !== null) (out.prune as { prefix: string; from: string }[]).push({ prefix: `blog:${b.account}:`, from: new Date(oldest).toISOString() });
    } catch (e) {
      if (!(e instanceof FeedError)) throw e;
      // 断られた・決まりで禁止・時間切れなら、そこで読むのをやめ、集め終えた分だけ入れる
      if (e instanceof Refused || e instanceof OutOfTime || /^robots/.test(e.message)) {
        if (!ok) throw e;
        out.partial.push(e.message);
        break;
      }
    }
  }
  out.shape.failed = list.length - ok;
  if (!ok) throw new FeedError("blog_all_failed");
  if (!out.partial.length && list.length - ok > list.length * 0.2) out.partial.push("many_blogs_failed");
  out.shape.named = out.rows.filter((r) => r.members.length).length;
  return out;
}

async function diary(reader: Reader, now: number): Promise<Result> {
  const { groupOf, display } = await roster();
  const { rows, shape } = readDiary(await reader.read(DIARY_LIST), groupOf, display, now);
  return { rows, prune: "all", shape, partial: [] };
}

const JOBS = { hp, blog, diary } as const;
type Job = keyof typeof JOBS;

/** 届いたら true */
async function tell(text: string): Promise<boolean> {
  const hook = env("DISCORD_WEBHOOK_URL");
  if (!hook) return false;
  try {
    const r = await fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: text, allowed_mentions: { parse: [] } }), signal: AbortSignal.timeout(10000) });
    if (!r.ok) console.error("station-collect: 知らせが断られた", r.status);
    return r.ok;
  } catch {
    console.error("station-collect: 知らせを送れなかった");
    return false;
  }
}

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function handle(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const given = req.headers.get("x-station-key") ?? "";
  if (!/^[0-9a-f]{64}$/.test(given)) return json({ error: "forbidden" }, 403);
  let key = "";
  try {
    key = (await db<{ key: string }[]>("station_keys?select=key&name=eq.collect"))[0]?.key ?? "";
  } catch {
    return json({ error: "db" }, 503);
  }
  if (!key || !same(given, key)) return json({ error: "forbidden" }, 403);

  const q = new URL(req.url).searchParams;
  const job = q.get("job") as Job;
  if (!Object.hasOwn(JOBS, job)) return json({ error: "job" }, 400);
  const dry = q.get("dry") === "1";
  const now = Date.now();
  const reader = new Reader(now + BUDGET_MS);
  let shape: Shape = {};
  try {
    // 止めた出どころは、表示だけでなく読みに行くのもやめる
    if (!dry && (await db<boolean>("rpc/station_is_stopped", { p_key: job }))) return json({ job, stopped: true });
    const before = dry ? {} : (await db<Shape | null>("rpc/station_begin", { p_source: job })) ?? {};
    const r = await JOBS[job](reader, now, before);
    shape = { ...r.shape, rows: r.rows.length, partial: r.partial };
    const saved = dry ? "ok" : await db<string>("rpc/station_save", { p_source: job, p_rows: r.rows, p_prune: r.prune === "all" ? null : r.prune, p_accounts: r.accounts ?? null, p_shape: shape });
    if (!saved.startsWith("ok")) throw new FeedError(saved);
    if (saved === "ok_stop_lost") await tell(`駅の電車（${job}）: 表示を止めてある物が、公式の一覧から消えました。終わっただけなら何もしなくて大丈夫です。題名などを大きく変えて載った時は隠せないので、画面で確かめてください。`);
    // 一部だけ取れない時は、前に届いた知らせと札が違う時と、続いて1週間たった時に知らせる。届かなかった知らせは、次の回にもう1度送る
    const labels = r.partial.join("・");
    const lately = typeof before.told_at === "string" && now - Date.parse(before.told_at) < 7 * 86400000;
    if (!dry && labels && !(before.told === labels && lately)) {
      if (await tell(`駅の電車の集める係（${job}）が、一部だけ取れませんでした。理由の札: ${labels}。取れた分は入れました。`)) await db("rpc/station_told", { p_source: job, p_told: labels }).catch(() => {});
    }
    return json({ job, ok: true, dry, reads: reader.reads, shape });
  } catch (e) {
    const why = e instanceof FeedError ? e.message : "unexpected";
    if (!(e instanceof FeedError)) console.error("station-collect", job, (e as Error)?.name);
    if (!dry) {
      await db("rpc/station_fail", { p_source: job, p_why: why }).catch(() => {});
      await tell(`駅の電車の集める係（${job}）が失敗しました。理由の札: ${why}。前に集めた分は、最後に成功してから3日で自動で隠れます。`);
    }
    return json({ job, ok: false, dry, why, reads: reader.reads }, 200);
  }
}

Deno.serve(handle);
