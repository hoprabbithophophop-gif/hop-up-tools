// 駅の電車（メディア・SNS・チケットの公式分）に出す情報の、読み取りの決まり。通信も保存もしない（station-collect が使う。手元の試験もこれを使う）。
//
// 残すのは「名前・日付・元ページへのリンク」だけ（Hop の決定 2026-12-20・12-31）。本文・画像・説明文は、読んでも返さない。
// 読み取りは決まった手順だけで行い、集めた物をAIに渡さない（公式のサイトポリシー）。
// 不具合を調べる時も、本文でなく shape（件数と失敗の種類）だけを見る。

export type Line = "media" | "ticket" | "sns";

/** 棚の1行 */
export interface FeedRow {
  id: string;
  line: Line;
  kind: string;
  /** 名前。テレビ・ラジオ・WEB は放送局や配信先の名前（番組名は残さない）。アメブロと日記はブログの呼び名（記事の題名は残さない） */
  name: string;
  groups: string[];
  members: string[];
  at: string;
  all_day: boolean;
  url: string;
}
export interface AccountRow {
  service: "x" | "instagram" | "tiktok" | "blog";
  account: string;
  url: string;
  group_name: string | null;
  owner: string | null;
}
export type Shape = Record<string, number | string | string[]>;

/** 読み取りに失敗した理由。知らせる文にはこの札だけを出す */
export class FeedError extends Error {}

export const GROUPS = ["モーニング娘。", "アンジュルム", "Juice=Juice", "つばきファクトリー", "BEYOOOOONDS", "OCHA NORMA", "ロージークロニクル", "ハロプロ研修生"];
const GROUP_OF_SLUG: Record<string, string> = {
  morningmusume: "モーニング娘。",
  angerme: "アンジュルム",
  juicejuice: "Juice=Juice",
  tsubakifactory: "つばきファクトリー",
  beyooooonds: "BEYOOOOONDS",
  ochanorma: "OCHA NORMA",
  rosychronicle: "ロージークロニクル",
  helloprokenshusei: "ハロプロ研修生",
  helloprokenshuseihokkaido: "ハロプロ研修生",
};

export const HP = "https://helloproject.com";
export const UPFC = "https://www.upfc.jp";
export const HP_SCHEDULE = `${HP}/schedule/`;
export const HP_LINKS = `${HP}/link/`;
export const DIARY_LIST = `${UPFC}/helloproject/artist/trcontents_list.php?@uid=KENSYUSEI&@rst=all`;

const HOUR = 3600000;
const DAY = 24 * HOUR;
const JST = 9 * HOUR;

// ─── 小道具 ───
const VARIANTS: [RegExp, string][] = [[/﨑/g, "崎"], [/髙/g, "高"], [/濵/g, "浜"], [/邊|邉/g, "辺"], [/澤/g, "沢"], [/𠮷/g, "吉"]];
/** 文字か数だけを文字にする。箱などの変な値は空にする */
const str = (v: unknown): string => (typeof v === "string" || typeof v === "number" ? String(v) : "");
/** 名前の比べ方は画面（src/pages/station/data.ts の norm）と同じ */
export function norm(s: string): string {
  let t = s.normalize("NFKC").replace(/[\s　]+/g, "");
  for (const [re, to] of VARIANTS) t = t.replace(re, to);
  return t;
}
export function decode(s: string): string {
  return s
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, h) => cp(parseInt(h, 16)))
    .replace(/&#(\d{1,7});/g, (_, d) => cp(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}
const cp = (n: number) => (n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : "");
// deno-lint-ignore no-control-regex
const UNSEEN = /[\u0000-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
const clean = (v: unknown, max = 120): string => (typeof v === "string" ? Array.from(v.slice(0, 5000).replace(/<[^>]{0,500}>/g, " ").replace(UNSEEN, " ").replace(/\p{Surrogate}/gu, "").replace(/\s+/g, " ").trim()).slice(0, max).join("") : "");
async function hash(s: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, 10).map((x) => x.toString(16).padStart(2, "0")).join("");
}
const jst = (y: number, m: number, d: number, h = 0, mi = 0) => Date.UTC(y, m - 1, d, h, mi) - JST;
/** その日の0時（日本時間） */
const dayOf = (t: number) => Math.floor((t + JST) / DAY) * DAY - JST;

/** 元ページへのリンク。https だけ。「/」から始まる物は base の中の住所 */
export function safeUrl(v: unknown, base: string): string | null {
  if (typeof v !== "string" || !v.trim()) return null;
  try {
    const u = new URL(v.trim(), base);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return u.href.length <= 500 ? u.href : null;
  } catch {
    return null;
  }
}

// ─── robots.txt ───
interface Rule { allow: boolean; path: string }
/** 「*」あての決まりだけを読む */
export function robotsRules(text: string): Rule[] {
  const rules: Rule[] = [];
  let agents: string[] = [];
  let inRules = false;
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, "").trim().match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const f = m[1].toLowerCase();
    const v = m[2].trim();
    if (f === "user-agent") {
      if (inRules) { agents = []; inRules = false; }
      agents.push(v.toLowerCase());
    } else if (f === "allow" || f === "disallow") {
      inRules = true;
      if (agents.includes("*") && v) rules.push({ allow: f === "allow", path: v });
    }
  }
  return rules;
}
/** 「*」は何でも、終わりの「$」はそこで終わり */
function robotsHit(rule: string, p: string): boolean {
  const end = rule.endsWith("$");
  const parts = (end ? rule.slice(0, -1) : rule).split("*");
  if (!p.startsWith(parts[0])) return false;
  let at = parts[0].length;
  for (const x of parts.slice(1)) {
    const i = p.indexOf(x, at);
    if (i < 0) return false;
    at = i + x.length;
  }
  return !end || at === p.length || (parts.length > 1 && p.length - parts.at(-1)!.length >= at - parts.at(-1)!.length && p.endsWith(parts.at(-1)!));
}
/** 一番長く当たった決まりに従う。同じ長さなら許可 */
export function robotsAllows(rules: Rule[], url: string): boolean {
  const u = new URL(url);
  const p = u.pathname + u.search;
  let best: Rule | null = null;
  for (const r of rules) {
    if (robotsHit(r.path, p) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  }
  return !best || best.allow;
}
/** ページの中の「機械で集めないで」の印 */
export const pageRefuses = (html: string): boolean =>
  (html.slice(0, 200000).match(/<meta\b[^>]{0,2000}>/gi) ?? []).some((t) => /name\s*=\s*["']?robots/i.test(t) && /\b(noindex|none|noarchive|nosnippet)\b/i.test(t));

// ─── 公式サイト: スケジュールの画面から、版の名前と名簿 ───
export interface Profiles {
  versionDir: string;
  years: number[];
  /** 番号 → グループ名 */
  groupOf: Map<number, string>;
  /** 番号 → メンバー名 */
  memberOf: Map<number, string>;
  /** 人・グループの SNS とブログの住所 */
  owned: { url: string; owner: string | null; group: string | null }[];
}
// deno-lint-ignore no-explicit-any
type Any = any;
/** Astro の埋め込みデータの包みをほどく */
function unwrap(v: Any): Any {
  if (Array.isArray(v) && v.length === 2 && typeof v[0] === "number") {
    const [t, x] = v;
    if (t === 1 && Array.isArray(x)) return x.map(unwrap);
    if (t === 0 && x && typeof x === "object" && !Array.isArray(x)) return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, unwrap(y)]));
    return x;
  }
  if (v && typeof v === "object" && !Array.isArray(v)) return Object.fromEntries(Object.entries(v).map(([k, y]) => [k, unwrap(y)]));
  return v;
}
export function readProfiles(html: string): Profiles {
  const props = /<astro-island\b[^>]{0,2000}?\bprops="([^"]*versionDir[^"]*)"/.exec(html)?.[1];
  if (!props) throw new FeedError("hp_no_island");
  let d: Any;
  try {
    d = unwrap(JSON.parse(decode(props)));
  } catch {
    throw new FeedError("hp_island_broken");
  }
  if (typeof d?.versionDir !== "string" || !/^[A-Za-z0-9_-]{5,80}$/.test(d.versionDir)) throw new FeedError("hp_no_version");
  const groupOf = new Map<number, string>();
  const memberOf = new Map<number, string>();
  const owned: Profiles["owned"] = [];
  for (const [id, p] of Object.entries((d.allProfiles ?? {}) as Record<string, Any>)) {
    const n = Number(id);
    const group = p?.type === "group" ? GROUP_OF_SLUG[p.slug] ?? null : null;
    const member = p?.type === "member" ? clean(p.nameJa, 20).replace(/\s+/g, "") : "";
    if (group) groupOf.set(n, group);
    if (member) memberOf.set(n, member);
    if (!group && !member) continue;
    const own = (url: unknown) => typeof url === "string" && owned.push({ url, owner: member || null, group });
    for (const s of Array.isArray(p.sns) ? p.sns : []) own(s?.link);
    for (const b of Array.isArray(p.blogSlug) ? p.blogSlug : p.blogSlug ? [p.blogSlug] : []) if (typeof b === "string" && /^[A-Za-z0-9_-]+$/.test(b)) own(`https://ameblo.jp/${b}/`);
  }
  if (groupOf.size < 5 || memberOf.size < 30) throw new FeedError("hp_few_profiles");
  const years = (Array.isArray(d.years) ? d.years : []).map(Number).filter((y: number) => y > 2000 && y < 2100);
  return { versionDir: d.versionDir, years, groupOf, memberOf, owned };
}
export const scheduleUrl = (p: Profiles, year: number) => `${HP}/json/${p.versionDir}/${year}_schedules.json`;

/** 読む年: 今年と、60日先までに年をまたぐ時は来年も */
export function yearsToRead(p: Profiles, now: number): number[] {
  const y = (t: number) => new Date(t + JST).getUTCFullYear();
  return [...new Set([y(now), y(now + 60 * DAY)])].filter((x) => !p.years.length || p.years.includes(x));
}

// ─── 公式サイト: 予定 ───
/** 行き先の住所 → 放送局の名前。無い住所は「テレビ」「ラジオ」「WEB」とだけ出す（番組名は残さない） */
const STATIONS: Record<string, string> = {
  "mbs.jp": "MBS", "mbs1179.com": "MBSラジオ", "tv-tokyo.co.jp": "テレビ東京", "bs4.jp": "BS日テレ", "tbs.co.jp": "TBS", "tbsradio.jp": "TBSラジオ",
  "ybs.jp": "山梨放送", "hbc.co.jp": "北海道放送", "tv-asahi.co.jp": "テレビ朝日", "ktv.jp": "カンテレ", "teletama.jp": "テレ玉", "tochigi-tv.jp": "とちぎテレビ",
  "ntv.co.jp": "日本テレビ", "htb.co.jp": "HTB", "fujitv.co.jp": "フジテレビ", "menkoi-tv.co.jp": "岩手めんこいテレビ", "uhb.jp": "北海道文化放送", "fukushima-tv.co.jp": "福島テレビ",
  "ytv.co.jp": "読売テレビ", "nihon-eiga.com": "日本映画専門チャンネル", "oab.co.jp": "大分朝日放送", "nib.jp": "長崎国際テレビ", "ibc.co.jp": "IBC岩手放送", "atv.jp": "青森テレビ",
  "akita-abs.co.jp": "秋田放送", "hicbc.com": "CBC", "jorf.co.jp": "ラジオ日本", "nack5.co.jp": "NACK5", "fmosaka.net": "FM大阪", "fmfuji.jp": "FM FUJI", "rkb.jp": "RKB", "rcc.jp": "RCC",
  "rnb.co.jp": "南海放送", "kbs-kyoto.co.jp": "KBS京都", "interfm.co.jp": "interfm", "stv.jp": "STV", "1242.com": "ニッポン放送", "air-g.co.jp": "AIR-G'", "e-radio.co.jp": "e-radio",
  "youtube.com": "YouTube", "youtu.be": "YouTube", "abema.tv": "ABEMA", "tver.jp": "TVer", "nicovideo.jp": "ニコニコ", "radiko.jp": "radiko",
  "nbc-radio.jp": "NBC長崎放送", "fmokinawa.co.jp": "FM沖縄", "obs-oita.co.jp": "OBS大分放送", "rsk.co.jp": "RSK", "rokinawa.co.jp": "ラジオ沖縄", "nhk.jp": "NHK", "nhk.or.jp": "NHK",
};
export function stationName(url: string | null, kind: string): string {
  if (!url) return kind;
  const h = new URL(url).hostname.split(".");
  for (let i = 0; i < h.length - 1; i++) {
    const s = STATIONS[h.slice(i).join(".")];
    if (s) return s;
  }
  return kind;
}

const KINDS: Record<string, { line: Line; kind: string }> = {
  TV: { line: "media", kind: "テレビ" },
  RADIO: { line: "media", kind: "ラジオ" },
  MAGAZINE: { line: "media", kind: "雑誌" },
  WEB: { line: "media", kind: "WEB" },
  RELEASE: { line: "media", kind: "発売" },
  TICKET: { line: "ticket", kind: "一般発売" },
  STREAM: { line: "ticket", kind: "配信" },
  EVENT: { line: "ticket", kind: "キャンペーン" },
};
/** 電車に出さない分類（公演日・出演日は電車にしない。2026-12-20） */
const KNOWN_OTHERS = new Set(["CONCERT", "STAGE", "BIRTHDAY", "ANNIVERSARY", "OTHER"]);
/** EVENT のうち、CD などのキャンペーンに当たる物 */
const CAMPAIGN = /発売記念|リリース|キャンペーン|予約|受付|特典会|お話し会|おはなし会|サイン会|チェキ|撮影会|握手会|個別|ミニライブ|オンライン.{0,6}会/;
/** 毎週くり返す物は「次の1回」だけにする分類 */
const SERIES = new Set(["TV", "RADIO", "WEB"]);
const AHEAD = { series: 14 * DAY, other: 120 * DAY };

/** "21:00" と、深夜の "25:30" を読む */
function clock(v: unknown): number | null {
  const m = typeof v === "string" ? /^\s*(\d{1,2})[:：](\d{2})/.exec(v) : null;
  if (!m || Number(m[1]) > 30 || Number(m[2]) > 59) return null;
  return Number(m[1]) * HOUR + Number(m[2]) * 60000;
}

export async function readSchedule(files: unknown[], p: Profiles, roster: Map<string, string>, now: number): Promise<{ rows: FeedRow[]; shape: Shape }> {
  const shape: Shape = { all: 0, bad: 0, event_other: 0, no_station: 0, no_group: 0, unknown_kind: [] };
  const unknown = new Set<string>();
  const today = dayOf(now);
  const picked = new Map<string, FeedRow>();
  for (const f of files as Any[]) {
    if (!Array.isArray(f?.items)) throw new FeedError("hp_no_items");
    for (const it of f.items) {
      (shape.all as number)++;
      const cat = typeof it?.category === "string" ? it.category : "";
      const k = Object.hasOwn(KINDS, cat) ? KINDS[cat] : null;
      if (!k) {
        if (!KNOWN_OTHERS.has(cat)) unknown.add(/^[A-Z_]{1,20}$/.test(cat) ? cat : "?");
        continue;
      }
      const d = /^(\d{4})-(\d\d)-(\d\d)/.exec(str(it.date));
      if (!d) { (shape.bad as number)++; continue; }
      const day = jst(Number(d[1]), Number(d[2]), Number(d[3]));
      const start = clock(it.schedule?.start);
      const at = day + (start ?? 0);
      if (start === null ? day < today : at < now) continue;
      if (at > now + (SERIES.has(cat) ? AHEAD.series : AHEAD.other)) continue;
      const title = clean(decode(str(it.title?.content)));
      if (!title) { (shape.bad as number)++; continue; }
      if (cat === "EVENT" && !CAMPAIGN.test(title)) { (shape.event_other as number)++; continue; }
      const link = safeUrl(it.link?.link, HP);
      const ids = (v: unknown) => (Array.isArray(v) ? v.map((x) => Number(str(x) || NaN)) : []);
      let groups = [...new Set(ids(it.artistsSearch).map((n) => p.groupOf.get(n)).filter((g): g is string => !!g))].sort((a, b) => GROUPS.indexOf(a) - GROUPS.indexOf(b));
      const everyone = groups.length >= GROUPS.length;
      const members = everyone ? [] : [...new Set(ids(it.membersSearch).map((n) => p.memberOf.get(n)).filter((m): m is string => !!m))].sort();
      // グループの印が無い物は、人の印からグループを決める。それでも分からない物は、全体の物に見せないよう出さない
      if (!groups.length) groups = [...new Set(members.map((m) => roster.get(norm(m))).filter((g): g is string => !!g && GROUPS.includes(g)))];
      if (!groups.length) { (shape.no_group as number)++; continue; }
      const onAir = SERIES.has(cat);
      const name = onAir ? stationName(link, k.kind) : title;
      if (onAir && name === k.kind) (shape.no_station as number)++;
      const key = [cat, title, link ?? "", groups.join(",")].join("|");
      const id = `hp:${await hash(SERIES.has(cat) ? key : `${key}|${d[0]}|${start ?? ""}`)}`;
      const row: FeedRow = { id, line: k.line, kind: k.kind, name, groups: everyone ? [] : groups, members, at: new Date(at).toISOString(), all_day: start === null, url: link ?? HP_SCHEDULE };
      const had = picked.get(id);
      if (!had || had.at > row.at) picked.set(id, row);
    }
  }
  if ((shape.all as number) < 20) throw new FeedError("hp_few_items");
  const rows = [...picked.values()].sort((a, b) => (a.at < b.at ? -1 : 1));
  if (!rows.length) throw new FeedError("hp_nothing_ahead");
  // 日付の欄の書き方が変わると、ほとんどの行が読めなくなる
  if ((shape.bad as number) > (shape.all as number) * 0.05) throw new FeedError("hp_many_bad");
  shape.unknown_kind = [...unknown];
  for (const [n, { kind }] of Object.entries(KINDS)) shape[n] = rows.filter((r) => r.kind === kind).length;
  return { rows, shape };
}

// ─── 公式サイト: リンク一覧の、貼られた住所だけ ───
const X_NOT = new Set(["intent", "share", "search", "hashtag", "i", "home", "explore", "settings", "login", "signup", "tos", "privacy"]);
const IG_NOT = new Set(["p", "reel", "reels", "explore", "stories", "accounts", "tv", "direct"]);
export function accountOf(raw: string): { service: AccountRow["service"]; account: string; url: string } | null {
  const u = raw.startsWith("//") ? `https:${raw}` : raw;
  let m: RegExpExecArray | null;
  if ((m = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/@?([A-Za-z0-9_]{1,15})(?:[/?#]|$)/i.exec(u))) return X_NOT.has(m[1].toLowerCase()) ? null : { service: "x", account: m[1], url: `https://x.com/${m[1]}` };
  if ((m = /^https?:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9._]{1,30})(?:[/?#]|$)/i.exec(u))) return IG_NOT.has(m[1].toLowerCase()) ? null : { service: "instagram", account: m[1], url: `https://www.instagram.com/${m[1]}/` };
  if ((m = /^https?:\/\/(?:www\.)?tiktok\.com\/@([A-Za-z0-9._]{1,30})(?:[/?#]|$)/i.exec(u))) return { service: "tiktok", account: m[1], url: `https://www.tiktok.com/@${m[1]}` };
  if ((m = /^https?:\/\/(?:s\.)?ameblo\.jp\/([A-Za-z0-9_-]{1,40})(?:[/?#]|$)/i.exec(u))) return { service: "blog", account: m[1], url: `https://ameblo.jp/${m[1]}/` };
  return null;
}
/** グループで書いているブログ。公式の名簿の欄で持ち主が分からない時に使う（src/data/officialBlogs.ts の名簿と同じ。更新が止まった物も、入口としては並べる） */
const GROUP_BLOGS: Record<string, string[]> = {
  "モーニング娘。": ["morningmusume-9ki", "morningmusume-10ki", "mm-12ki", "morningm-13ki", "morningmusume15ki", "morningmusume16ki"],
  "アンジュルム": ["angerme-new", "angerme-ss-shin", "angerme-amerika", "smileage-submember"],
  "Juice=Juice": ["juicejuice-official"],
  "つばきファクトリー": ["tsubaki-factory", "tsubaki-factory-new"],
  "BEYOOOOONDS": ["beyooooonds", "beyooooonds-blog", "beyooooonds-chicatetsu", "beyooooonds-rfro"],
  "OCHA NORMA": ["ocha-norma"],
  "ロージークロニクル": ["rosychronicle"],
};
const groupOfBlog = (id: string) => Object.keys(GROUP_BLOGS).find((g) => GROUP_BLOGS[g].includes(id.toLowerCase())) ?? null;
const accKey = (a: { service: string; account: string }) => `${a.service}:${a.account.toLowerCase()}`;
/** roster: 名簿の棚の「メンバー名（そろえた字）→ グループ」 */
export function readAccounts(html: string, p: Profiles, roster: Map<string, string>): AccountRow[] {
  const owners = new Map<string, { owner: string | null; group: string | null }>();
  // グループの持ち物を後から書き、同じ住所が人とグループの両方にある時はグループの物にする
  for (const o of [...p.owned].sort((a, b) => Number(!!a.group) - Number(!!b.group))) {
    const a = accountOf(o.url);
    if (a) owners.set(accKey(a), { owner: o.owner, group: o.group ?? (o.owner ? roster.get(norm(o.owner)) ?? null : null) });
  }
  const out = new Map<string, AccountRow>();
  let seen = 0;
  for (const m of html.matchAll(/<a\b[^>]{0,1000}?\bhref\s*=\s*["']([^"']{1,1000})["']/gi)) {
    const a = accountOf(decode(m[1]).trim());
    if (!a || out.has(accKey(a))) continue;
    const o = owners.get(accKey(a));
    const group = o?.group ?? (a.service === "blog" ? groupOfBlog(a.account) : null);
    seen++;
    // どのグループの物か分からない入口は、残さない
    if (group) out.set(accKey(a), { ...a, group_name: group, owner: o?.owner ?? null });
  }
  if (seen < 10 || !out.size) throw new FeedError("link_few_accounts");
  return [...out.values()];
}

// ─── 名簿から、題名の中のフルネームを探す ───
export function namesIn(text: string, roster: Map<string, string>): string[] {
  const t = norm(text);
  return [...roster.keys()].filter((n) => n.length >= 3 && t.includes(n));
}

// ─── アメブロの更新通知 ───
export const blogFeedUrl = (id: string) => `https://rssblog.ameba.jp/${id}/rss20.xml`;
export const SNS_KEEP = 14 * DAY;
export function readBlog(xml: string, id: string, group: string, owner: string | null, roster: Map<string, string>, display: Map<string, string>, now: number): { rows: FeedRow[]; oldest: number | null } {
  if (!/<rss\b|<channel\b/i.test(xml)) throw new FeedError("blog_not_feed");
  const rows = new Map<string, FeedRow>();
  let oldest: number | null = null;
  for (const part of xml.split(/<item\b/i).slice(1, 101)) {
    const item = part.slice(0, 200000).split(/<\/item>/i)[0];
    const pick = (tag: string) => {
      const m = new RegExp(`<${tag}\\b[^>]{0,200}>([\\s\\S]{0,3000}?)</${tag}>`, "i").exec(item);
      return m ? decode(m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1")).trim() : "";
    };
    const url = safeUrl(pick("link").replace(/^http:/, "https:"), "https://ameblo.jp");
    const at = Date.parse(pick("pubDate"));
    const title = pick("title");
    // 更新通知に差し込まれる広告（題名の頭が PR:）と、ほかの住所へ行く行は使わない
    if (!url || !Number.isFinite(at) || /^\s*PR\s*[:：]/i.test(title)) continue;
    const entry = /^https:\/\/ameblo\.jp\/([^/]+)\/entry-(\d{1,20})\.html/.exec(url);
    if (!entry || entry[1].toLowerCase() !== id.toLowerCase()) continue;
    oldest = Math.min(oldest ?? at, at);
    if (at < now - SNS_KEEP || at > now + HOUR) continue;
    // 個人のブログは持ち主。グループで書くブログは、題名にあるフルネーム（題名そのものは残さない）
    const members = owner ? [norm(owner)] : namesIn(title, roster);
    rows.set(entry[2], { id: `blog:${id}:${entry[2]}`, line: "sns", kind: "ブログ", name: "アメブロ", groups: [group], members: members.map((m) => display.get(m) ?? m), at: new Date(at).toISOString(), all_day: false, url: `https://ameblo.jp/${id}/entry-${entry[2]}.html` });
  }
  return { rows: [...rows.values()], oldest };
}

// ─── 研修生のリハーサル日記（FCサイトの、誰でも見られる一覧） ───
// 一覧の細かい形はまだ見ていない。「日記の1件へのリンク」と「その中か直前の日付」だけを手がかりにし、合わなければ失敗にして何も出さない
export function readDiary(html: string, roster: Map<string, string>, display: Map<string, string>, now: number): { rows: FeedRow[]; shape: Shape } {
  if (/name\s*=\s*["']?(password|passwd|login_pw)/i.test(html) && !/trcontents/i.test(html)) throw new FeedError("diary_needs_login");
  const links = [...html.matchAll(/<a\b[^>]{0,1000}?\bhref\s*=\s*["']([^"']{0,500}trcontents[^"']{0,500})["'][^>]{0,1000}>([\s\S]{0,5000}?)<\/a>/gi)].filter((m) => !/trcontents_list/i.test(m[1]));
  const rows = new Map<string, FeedRow>();
  let noDate = 0;
  let from = 0;
  for (const m of links) {
    const url = safeUrl(decode(m[1]), `${UPFC}/helloproject/artist/`);
    const before = html.slice(Math.max(from, m.index - 400), m.index);
    from = m.index + m[0].length;
    if (!url || new URL(url).hostname !== "www.upfc.jp") continue;
    const DATE = /(20\d\d)\s*[./年-]\s*(\d{1,2})\s*[./月-]\s*(\d{1,2})/g;
    const d = [...m[2].matchAll(DATE)][0] ?? [...before.matchAll(DATE)].pop();
    if (!d) { noDate++; continue; }
    const at = jst(Number(d[1]), Number(d[2]), Number(d[3]));
    if (at < now - SNS_KEEP || at > now + DAY) continue;
    const id = `diary:${diaryId(url)}`;
    if (rows.has(id)) continue;
    const members = namesIn(m[2].replace(/<[^>]*>/g, ""), roster).map((n) => display.get(n) ?? n);
    rows.set(id, { id, line: "sns", kind: "日記", name: "リハーサル日記", groups: ["ハロプロ研修生"], members, at: new Date(at).toISOString(), all_day: true, url });
  }
  const shape: Shape = { links: links.length, no_date: noDate, rows: rows.size, named: [...rows.values()].filter((r) => r.members.length).length };
  if (!links.length) throw new FeedError("diary_no_links");
  if (noDate > links.length / 2) throw new FeedError("diary_no_dates");
  return { rows: [...rows.values()], shape };
}
/** 日記の1件の番号。住所の uid から取り、無ければ住所そのもの */
function diaryId(url: string): string {
  return (/[?&]@?uid=([A-Za-z0-9_-]+)/i.exec(url)?.[1] ?? url.replace(/^https:\/\/[^/]+/, "")).slice(0, 100);
}
