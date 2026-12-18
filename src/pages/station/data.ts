// 駅のトップページの情報の読み込みと、推しメン・グループでの絞り方。
// 読むのは今ある倉庫の棚だけ（fc_deadlines + fc_news / youtube_videos / hello_members）。書き込みはしない。
import { getSupabase } from "@/lib/supabase";

export interface Member {
  name: string;
  group: string;
  active: boolean;
  order: number | null;
  color: string | null;
}

export interface FcItem {
  id: string;
  /** 名前を探すための、そろえた題名 */
  n: string;
  kind: string;
  deadlineAt: number;
  enteredAt: number;
  title: string;
  url: string;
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
  members: Part<Member[]>;
  fc: Part<FcItem[]>;
  videos: Part<VideoItem[]>;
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
  return item.n.includes(norm(name));
}
export function videoHasName(item: VideoItem, name: string): boolean {
  const n = norm(name);
  return item.nTitle.includes(n) || item.nHead.includes(n);
}

/** グループ全体: グループの書き方が題名にある・YouTube はグループの印がある・在籍中でも卒業していても、そのグループのメンバーのフルネームがある */
export function fcInGroup(item: FcItem, group: string, groupMembers: Member[]): boolean {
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

async function fetchMembers(): Promise<Member[]> {
  const { data, error } = await getSupabase()
    .from("hello_members")
    .select("name, group_name, active, display_order, color")
    .range(0, PAGE - 1);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    name: String(r.name),
    group: String(r.group_name),
    active: !!r.active,
    order: r.display_order == null ? null : Number(r.display_order),
    color: r.color ? String(r.color) : null,
  }));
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
  for (const r of (data ?? []) as unknown as { id: string; news_uid: string; type: string; deadline_at: string; created_at: string; fc_news: { title: string; detail_url: string } | null }[]) {
    if (!r.fc_news) continue;
    // 同じ記事の同じ種類・同じ時刻は1本にする（複数の部で同じ締切が並ぶため）
    const key = `${r.news_uid}|${r.type}|${r.deadline_at}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: r.id,
      n: norm(r.fc_news.title),
      kind: r.type,
      deadlineAt: Date.parse(r.deadline_at),
      enteredAt: Date.parse(r.created_at),
      title: r.fc_news.title,
      url: r.fc_news.detail_url,
    });
  }
  return out;
}

/** 動画は新しい順に、直近の300本まで（だいたい2か月分） */
const VIDEO_LIMIT = 300;

async function fetchVideos(): Promise<VideoItem[]> {
  const { data, error } = await getSupabase()
    .from("youtube_videos")
    .select("video_id, title, channel_name, published_at, scraped_at, description_short, group_tags")
    .eq("is_active_content", true)
    .order("published_at", { ascending: false })
    .limit(VIDEO_LIMIT);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: String(r.video_id),
    nTitle: norm(String(r.title ?? "")),
    nHead: norm(String(r.description_short ?? "").slice(0, DESC_HEAD)),
    title: String(r.title ?? ""),
    channel: String(r.channel_name ?? ""),
    publishedAt: Date.parse(r.published_at),
    enteredAt: Date.parse(r.scraped_at ?? r.published_at),
    desc: String(r.description_short ?? ""),
    tags: Array.isArray(r.group_tags) ? r.group_tags.map(String) : [],
    url: `https://youtu.be/${r.video_id}`,
  }));
}

// 棚ごとに分けて読む。1つの棚が読めなくても、ほかの発車案内は出す
const part = <T,>(r: PromiseSettledResult<T>): Part<T> => (r.status === "fulfilled" ? { ok: true, value: r.value } : { ok: false });
export async function loadStation(): Promise<StationData> {
  const [members, fc, videos] = await Promise.allSettled([fetchMembers(), fetchFc(), fetchVideos()]);
  return { members: part(members), fc: part(fc), videos: part(videos) };
}
