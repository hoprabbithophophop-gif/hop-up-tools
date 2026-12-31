// 駅のトップページの情報の読み込みと、推しメン・グループでの絞り方。
// 読むのは今ある倉庫の棚（fc_deadlines + fc_news / youtube_videos / hello_members）と、駅の電車の棚の返事（feed.ts）。書き込みはしない。
import { getSupabase } from "@/lib/supabase";
import { fetchFeed, type Feed } from "./feed";

export interface Member {
  name: string;
  group: string;
  active: boolean;
  order: number | null;
  color: string | null;
}

export interface FcItem {
  id: string;
  /** 記事の番号（表示を止める時の目印） */
  uid: string;
  /** 名前を探すための、そろえた題名 */
  n: string;
  kind: string;
  deadlineAt: number;
  enteredAt: number;
  title: string;
  /** FCの公式サイトの住所。確かめられない時は null（その行は公式へのリンクにしない） */
  url: string | null;
  /** 公式スケジュールの一般発売・配信・キャンペーン。締切ではなく始まる日で、グループと名前は公式の印に従う（groups が空はハロプロ全体） */
  official?: { groups: string[]; names: string[]; allDay: boolean };
}

export interface VideoItem {
  id: string;
  /** 名前を探すための、そろえた題名と説明文の冒頭 */
  nTitle: string;
  nHead: string;
  title: string;
  channel: string;
  publishedAt: number;
  enteredAt: number;
  desc: string;
  tags: string[];
  url: string;
}

export type Part<T> = { ok: true; value: T } | { ok: false };
export interface StationData {
  /** まだ届いていない棚は、欄が無い */
  members?: Part<Member[]>;
  fc?: Part<FcItem[]>;
  videos?: Part<VideoItem[]>;
  /** メディア・SNS・チケットの公式分 */
  feed?: Part<Feed>;
}

/** FC締切の発車案内に出す種類（docs/station-top/decisions.md） */
export const FC_KINDS = ["apply_end", "payment", "goods_sale_end", "sale_end"] as const;

/** 案内端末に並べるグループの順（名簿の棚のグループ名。サイトのほかの画面のグループの並びと同じ） */
export const GROUP_ORDER = ["モーニング娘。", "アンジュルム", "Juice=Juice", "つばきファクトリー", "BEYOOOOONDS", "OCHA NORMA", "ロージークロニクル", "ハロプロ研修生"];

/** グループの記事の題名に出てくる書き方。モーニング娘。は年の印（'26 など）が付くので「。」の前まで、
 *  BEYOOOOONDS は中のユニットの名前だけの記事も拾う（FC締切リマインダーのグループの決まりと同じ） */
export function groupWords(group: string): string[] {
  if (group === "モーニング娘。") return ["モーニング娘"];
  if (group === "BEYOOOOONDS") return ["BEYOOOOONDS", "CHICA#TETSU", "雨ノ森 川海", "SeasoningS"];
  return [group];
}

// 名前の探し方: フルネームで探す（名字だけでは探さない）。空白の有無と、よくある字の書き分け（﨑と崎など）はそろえてから比べる
const VARIANTS: [RegExp, string][] = [[/﨑/g, "崎"], [/髙/g, "高"], [/濵/g, "浜"], [/邊|邉/g, "辺"], [/澤/g, "沢"], [/𠮷/g, "吉"]];
export function norm(s: string): string {
  let t = s.normalize("NFKC").replace(/[\s　]+/g, "");
  for (const [re, to] of VARIANTS) t = t.replace(re, to);
  return t;
}

/** YouTube で名前を探す範囲: 題名と、説明文の冒頭（倉庫には説明文の初めの部分だけが入っている） */
const DESC_HEAD = 200;

export function fcHasName(item: FcItem, name: string): boolean {
  if (item.official) return item.official.names.some((n) => norm(n) === norm(name));
  return item.n.includes(norm(name));
}
export function videoHasName(item: VideoItem, name: string): boolean {
  const n = norm(name);
  return item.nTitle.includes(n) || item.nHead.includes(n);
}

/** グループ全体: グループの書き方が題名にある・YouTube はグループの印がある・在籍中でも卒業していても、そのグループのメンバーのフルネームがある */
export function fcInGroup(item: FcItem, group: string, groupMembers: Member[]): boolean {
  if (item.official) return item.official.groups.includes(group);
  if (groupWords(group).some((w) => item.n.includes(norm(w)))) return true;
  return groupMembers.some((m) => fcHasName(item, m.name));
}
export function videoInGroup(item: VideoItem, group: string, groupMembers: Member[]): boolean {
  const words = groupWords(group);
  if (item.tags.some((tag) => tag === group || words.includes(tag))) return true;
  if (words.some((w) => item.nTitle.includes(norm(w)))) return true;
  return groupMembers.some((m) => videoHasName(item, m.name));
}

// どのグループの書き方もどのメンバーの名前も無い情報（ハロプロ全体の公演・月ごとの通販など）。
// 推しメンを選んだ人にも黙って欠けないよう、どのグループの「グループ全体」にも出す（docs/station-top/decisions.md）
const ALL_GROUP_WORDS = GROUP_ORDER.flatMap(groupWords);
export function fcUnclaimed(item: FcItem, members: Member[]): boolean {
  if (item.official) return item.official.groups.length === 0;
  if (ALL_GROUP_WORDS.some((w) => item.n.includes(norm(w)))) return false;
  return !members.some((m) => fcHasName(item, m.name));
}
export function videoUnclaimed(item: VideoItem, members: Member[]): boolean {
  if (item.tags.some((tag) => GROUP_ORDER.includes(tag) || ALL_GROUP_WORDS.includes(tag))) return false;
  if (ALL_GROUP_WORDS.some((w) => item.nTitle.includes(norm(w)))) return false;
  return !members.some((m) => videoHasName(item, m.name));
}

/** 在籍中のメンバーを名簿の並び順で */
export function activeMembersOf(members: Member[], group: string): Member[] {
  return members
    .filter((m) => m.group === group && m.active)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
}

const PAGE = 1000;

// ─── 倉庫から来た値の守り（形のおかしい行は飛ばし、残りは出す） ───
/** 幅の無い字と、字の向きを変える見えない字を取る（題名に混ざると、空の行や逆さの字になる）。絵文字をつなぐ字（200D）は残す */
const seen0 = (v: string) => v.replace(/[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "");
const str = (v: unknown): string | null => (typeof v === "string" && seen0(v).trim() !== "" ? seen0(v) : null);
/** 入った時刻が今より先なら今にする（先の時刻のままだと、見ても「新着」が消えない） */
const entered = (t: number) => Math.min(t, Date.now());
/** 色は「#」と6桁（3桁）の形だけ使う。それ以外は使わない（外の住所を読み込ませない） */
const safeColor = (v: unknown): string | null => (typeof v === "string" && /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(v.trim()) ? v.trim() : null);
/** 「公式のページへ」にしてよいのは、FCの公式サイトの https の住所だけ */
const OFFICIAL_HOSTS = new Set(["www.upfc.jp", "upfc.jp"]);
export function safeOfficialUrl(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && OFFICIAL_HOSTS.has(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}
const time = (v: unknown): number | null => {
  if (typeof v !== "string") return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
};

async function fetchMembers(): Promise<Member[]> {
  const { data, error } = await getSupabase()
    .from("hello_members")
    .select("name, group_name, active, display_order, color")
    .range(0, PAGE - 1);
  if (error) throw error;
  const out: Member[] = [];
  for (const r of data ?? []) {
    const name = str(r.name);
    const group = str(r.group_name);
    if (!name || !group) continue;
    const order = r.display_order == null ? null : Number(r.display_order);
    out.push({ name, group, active: r.active === true, order: Number.isFinite(order) ? order : null, color: safeColor(r.color) });
  }
  return out;
}

async function fetchFc(): Promise<FcItem[]> {
  const now = new Date().toISOString();
  const { data, error } = await getSupabase()
    .from("fc_deadlines")
    .select("id, news_uid, type, deadline_at, created_at, fc_news(title, detail_url)")
    .in("type", FC_KINDS as unknown as string[])
    .gt("deadline_at", now)
    .order("deadline_at", { ascending: true })
    .order("id", { ascending: true })
    .range(0, PAGE - 1);
  if (error) throw error;
  const seen = new Set<string>();
  const out: FcItem[] = [];
  for (const r of (data ?? []) as unknown as { id: unknown; news_uid: unknown; type: unknown; deadline_at: unknown; created_at: unknown; fc_news: unknown }[]) {
    const news = (Array.isArray(r.fc_news) ? r.fc_news[0] : r.fc_news) as { title?: unknown; detail_url?: unknown } | null | undefined;
    const title = str(news?.title);
    const deadlineAt = time(r.deadline_at);
    const kind = typeof r.type === "string" && (FC_KINDS as readonly string[]).includes(r.type) ? r.type : null;
    if (!title || deadlineAt == null || !kind || r.id == null) continue;
    // 同じ記事の同じ種類・同じ時刻は1本にする（複数の部で同じ締切が並ぶため）
    const key = `${r.news_uid}|${r.type}|${r.deadline_at}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: String(r.id),
      uid: String(r.news_uid),
      n: norm(title),
      kind,
      deadlineAt,
      enteredAt: entered(time(r.created_at) ?? 0),
      title,
      url: safeOfficialUrl(news?.detail_url),
    });
  }
  return out;
}

/** 動画は新しい順に、直近の300本まで（だいたい2か月分） */
export const VIDEO_LIMIT = 300;
/** 倉庫に入ってから30日を超えた動画は出さない（YouTube の開発者の決まり III.E.4。題名などを取り直していないため） */
const VIDEO_DAYS = 30;

async function fetchVideos(): Promise<VideoItem[]> {
  const { data, error } = await getSupabase()
    .from("youtube_videos")
    .select("video_id, title, channel_name, published_at, scraped_at, description_short, group_tags")
    .eq("is_active_content", true)
    .gt("scraped_at", new Date(Date.now() - VIDEO_DAYS * 86400000).toISOString())
    .order("published_at", { ascending: false })
    .limit(VIDEO_LIMIT);
  if (error) throw error;
  const ids = new Set<string>();
  const out: VideoItem[] = [];
  for (const r of data ?? []) {
    const id = str(r.video_id);
    const title = str(r.title);
    const publishedAt = time(r.published_at);
    // 動画IDは YouTube の形（英数字と - _）だけ。同じ動画は1本にする
    if (!id || !/^[A-Za-z0-9_-]{6,20}$/.test(id) || ids.has(id) || !title || publishedAt == null) continue;
    ids.add(id);
    const desc = typeof r.description_short === "string" ? r.description_short : "";
    out.push({
      id,
      nTitle: norm(title),
      nHead: norm(desc.slice(0, DESC_HEAD)),
      title,
      channel: typeof r.channel_name === "string" ? r.channel_name : "",
      publishedAt,
      enteredAt: entered(time(r.scraped_at) ?? publishedAt),
      desc,
      tags: Array.isArray(r.group_tags) ? r.group_tags.filter((t: unknown): t is string => typeof t === "string") : [],
      url: `https://youtu.be/${id}`,
    });
  }
  return out;
}

// 棚ごとに分けて読む。1つの棚が読めなくても、ほかの発車案内は出す
/** 返事が来ない棚を、読めなかった事にするまで（後から届いたら、そこで出す） */
const SHELF_WAIT_MS = 15000;
/** 表示を止めた印を、締切と動画が待つ長さ。遅い時は先に出し、印が届いたところで消す。読めない時は出したままにする【仮】 */
const STOPS_WAIT_MS = 4000;
/** 4つの棚を同時に読み始め、届いた物から順に渡す（1つが遅くても、ほかの電車は先に出す） */
export function startStation(): { listen: (f: (d: StationData) => void) => () => void } {
  let got: StationData = {};
  let tell: ((d: StationData) => void) | null = null;
  const put = (p: StationData) => {
    got = { ...got, ...p };
    tell?.(got);
  };
  const shelf = <K extends keyof StationData>(k: K, read: Promise<unknown>) => {
    const give = (p: Part<unknown>) => put({ [k]: p } as StationData);
    const t = setTimeout(() => give({ ok: false }), SHELF_WAIT_MS);
    read.then(
      (value) => give({ ok: true, value }),
      () => give({ ok: false }),
    ).finally(() => clearTimeout(t));
  };
  shelf("members", fetchMembers());
  const feed = fetchFeed();
  shelf("feed", feed);
  let off = new Set<string>();
  const fcShown = (l: FcItem[]) => (off.has("fc") ? [] : l.filter((f) => !off.has(`fc:${f.uid}`) && !off.has(`fc:${f.url}`)));
  const videosShown = (l: VideoItem[]) => (off.has("youtube") ? [] : l.filter((v) => !off.has(`youtube:${v.id}`)));
  const marked = feed.then(
    (f) => {
      off = f.stops;
      if (off.size && got.fc?.ok) put({ fc: { ok: true, value: fcShown(got.fc.value) } });
      if (off.size && got.videos?.ok) put({ videos: { ok: true, value: videosShown(got.videos.value) } });
    },
    () => undefined,
  );
  const wait = Promise.race([marked, new Promise((r) => setTimeout(r, STOPS_WAIT_MS))]);
  shelf("fc", Promise.all([fetchFc(), wait]).then(([l]) => fcShown(l)));
  shelf("videos", Promise.all([fetchVideos(), wait]).then(([l]) => videosShown(l)));
  return {
    listen(f) {
      tell = f;
      f(got);
      return () => {
        tell = null;
      };
    },
  };
}
