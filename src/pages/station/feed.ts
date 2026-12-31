// 駅の電車のうち、メディア・SNS・チケットの公式分の情報の読み口。
// 本物は倉庫の station_feed() の返事1つ。確認用の住所と手元では見本を流し、&feed=live を付けた時だけ本物を読む。
// 見本も本物も同じ形（Feed）にそろえてから画面へ渡すので、画面の側は区別しない。
import { getSupabase } from "@/lib/supabase";
import { isPreview, mihonMedia, mihonSns, type MiniItem } from "./anPrototype";
import type { FcItem } from "./data";

export type AccountService = "x" | "instagram" | "tiktok" | "blog";
export interface Account {
  service: AccountService;
  account: string;
  url: string;
  group: string | null;
  /** 個人のアカウントの持ち主。グループの物は null */
  owner: string | null;
}
export interface Feed {
  /** 出どころが止まっていて（3日取れていない）、出せる物が無い電車 */
  down: { media: boolean; sns: boolean };
  /** 自分で表示を止めている電車 */
  stopped: Record<"media" | "sns" | "fc" | "youtube", boolean>;
  /** 出どころごとの今。電車の説明の文を、実際に並ぶ物に合わせるため */
  source: Record<"hp" | "blog" | "diary", "ok" | "stale" | "stopped">;
  media: MiniItem[];
  sns: MiniItem[];
  /** 公式の一般発売・配信・キャンペーン。チケットの電車に、FC締切と近い順に混ぜる */
  tickets: FcItem[];
  accounts: Account[];
  /** 表示を止めた FC締切と動画（"fc"・"fc:記事の番号か元ページの住所"・"youtube"・"youtube:動画の番号"） */
  stops: Set<string>;
}

/** 見本を流しているか。本番の住所ではいつも本物 */
export const feedIsSample = (): boolean => isPreview() && new URLSearchParams(window.location.search).get("feed") !== "live";

// ─── 届いた値の守り（形のおかしい行は飛ばし、残りは出す） ───
type Raw = Record<string, unknown>;
const UNSEEN = /[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
const text = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.replace(UNSEEN, "").trim() : "";
  return s || null;
};
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.map(text).filter((s): s is string => !!s) : []);
const time = (v: unknown): number | null => {
  const t = typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : null;
};
function https(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username ? u.href : null;
  } catch {
    return null;
  }
}
const rows = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter((x): x is Raw => !!x && typeof x === "object") : []);
const TICKET_KINDS = new Map([["一般発売", "general_sale"], ["配信", "stream"], ["キャンペーン", "campaign"]]);
/** 入口の並び */
const SERVICES: string[] = ["x", "instagram", "tiktok", "blog"];

/** 時刻の無い物は日本の日付。端末の時計がどの国でも同じ日付で出るよう、端末の側の0時に直す */
const dayStart = (t: number) => {
  const jst = new Date(t + 9 * 3600000);
  return new Date(jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate()).getTime();
};

export function readFeed(raw: unknown): Feed {
  const d = raw as Raw | null;
  if (!d || typeof d !== "object" || d.v !== 1) throw new Error("station_feed");
  const now = Date.now();
  const state = new Map(rows(d.sources).map((s) => [s.key, s.state]));
  const of = (k: string) => (state.get(k) === "ok" ? "ok" : state.get(k) === "stopped" ? "stopped" : "stale");
  const source: Feed["source"] = { hp: of("hp"), blog: of("blog"), diary: of("diary") };
  const stops = new Set(texts(d.stops));
  const sns = [source.blog, source.diary];
  const out: Feed = {
    down: { media: source.hp === "stale", sns: !sns.includes("ok") && sns.includes("stale") },
    stopped: { media: source.hp === "stopped", sns: sns.every((s) => s === "stopped"), fc: stops.has("fc"), youtube: stops.has("youtube") },
    source,
    media: [],
    sns: [],
    tickets: [],
    accounts: [],
    stops,
  };
  const ids = new Set<string>();
  for (const r of rows(d.items)) {
    const id = text(r.id);
    const name = text(r.name);
    const kind = text(r.kind);
    const raw = time(r.at);
    const allDay = r.all_day === true;
    const at = raw !== null && allDay ? dayStart(raw) : raw;
    if (!id || ids.has(id) || !name || !kind || at === null) continue;
    ids.add(id);
    const groups = texts(r.groups);
    const names = texts(r.members);
    const enteredAt = Math.min(time(r.first_seen) ?? 0, now);
    const url = https(r.url);
    const ticket = TICKET_KINDS.get(kind);
    if (r.line === "ticket" && ticket) out.tickets.push({ id, uid: id, n: "", kind: ticket, deadlineAt: at, enteredAt, title: name, url, official: { groups, names, allDay } });
    else if (r.line === "media" || r.line === "sns") out[r.line].push({ id, at, allDay, enteredAt, kind, source: name, groups, names, url });
  }
  out.media.sort((a, b) => a.at - b.at);
  out.sns.sort((a, b) => b.at - a.at);
  for (const a of rows(d.accounts)) {
    const account = text(a.account);
    const url = https(a.url);
    if (account && url && SERVICES.includes(String(a.service))) out.accounts.push({ service: a.service as AccountService, account, url, group: text(a.group), owner: text(a.owner) });
  }
  // グループの物を先に、その後に個人の物
  out.accounts.sort((a, b) => Number(!!a.owner) - Number(!!b.owner) || (a.owner ?? "").localeCompare(b.owner ?? "", "ja") || SERVICES.indexOf(a.service) - SERVICES.indexOf(b.service));
  return out;
}

/** 見本。アカウントの入口だけは、前から持っている公式の名簿のグループの物を使う */
async function sampleFeed(): Promise<Feed> {
  const { OFFICIAL_ACCOUNT_GROUPS, xAccountUrl, igAccountUrl } = await import("@/data/officialAccounts");
  const { GROUP_ORDER } = await import("./data");
  const accounts: Account[] = [];
  for (const g of OFFICIAL_ACCOUNT_GROUPS) {
    const group = GROUP_ORDER.find((n) => g.label.startsWith(n)) ?? null;
    if (!group) continue;
    if (g.x[0]) accounts.push({ service: "x", account: g.x[0], url: xAccountUrl(g.x[0]), group, owner: null });
    if (g.ig[0]) accounts.push({ service: "instagram", account: g.ig[0], url: igAccountUrl(g.ig[0]), group, owner: null });
  }
  return { down: { media: false, sns: false }, stopped: { media: false, sns: false, fc: false, youtube: false }, source: { hp: "ok", blog: "ok", diary: "ok" }, media: mihonMedia(), sns: mihonSns(), tickets: [], accounts, stops: new Set() };
}

export async function fetchFeed(): Promise<Feed> {
  if (feedIsSample()) return sampleFeed();
  const read = async () => {
    const { data, error } = await getSupabase().rpc("station_feed");
    if (error) throw error;
    return readFeed(data);
  };
  // 表示を止めた印もここで届くので、1回のつまずきであきらめない
  return read().catch(() => new Promise((r) => setTimeout(r, 1500)).then(read));
}
