// 確認用ページだけで使う作り物のデータ（2026-12-20 第1段の見本）。本線へ入れる前にこのファイルごと外す。
// 動くのはこの枝の確認用の住所と手元だけ。本番の住所・本番の各デプロイの固有住所では、住所の後ろに何を付けても何も起きない。
// 倉庫には何も書かない。作り物は締切の一覧にだけ足し、お知らせの一覧（貼り付けの照合に使う）には足さない。
import type { OtherLayout } from "./otherDeadlines";

const PREVIEW_HOSTS = ["feature-fc-other-deadlines.hop-up-tools.pages.dev", "localhost", "127.0.0.1"];

/** ?mihon=1 今のまま / 2 年表に出す / 3 一覧を足す。確認用ページと手元以外では null */
export function mihonLayout(): OtherLayout | null {
  if (typeof window === "undefined") return null;
  if (!PREVIEW_HOSTS.includes(window.location.hostname)) return null;
  const v = new URLSearchParams(window.location.search).get("mihon");
  if (v === "1") return "none";
  if (v === "2") return "gantt";
  if (v === "3") return "list";
  return null;
}

type Row = {
  id: string;
  news_uid: string;
  type: string;
  label: string;
  deadline_at: string;
  created_at: string;
  fc_news: { title: string; detail_url: string; category: string };
};

const LIST_URL = "https://www.upfc.jp/helloproject/news_list.php?@rst=all";

/**
 * 端末に申込済み・気になるの記録が無い時に、画面の中だけで出す見本の印（保存しない・同期に送らない）。
 * 本物の記事から、入金締切がこれからの物を申込済みに2件、申込締切がこれからの物を気になるに2件選ぶ
 */
export function pickMihonMarks(deadlines: { news_uid: string; type: string; deadline_at: string }[], now: Date): { applied: string[]; watch: string[] } {
  const soonest = (type: string, skip: Set<string>) => {
    const seen = new Set<string>();
    return deadlines
      .filter((d) => d.type === type && !d.news_uid.includes(":") && new Date(d.deadline_at) > now && !skip.has(d.news_uid))
      .sort((a, b) => Date.parse(a.deadline_at) - Date.parse(b.deadline_at))
      .map((d) => d.news_uid)
      .filter((u) => (seen.has(u) ? false : (seen.add(u), true)));
  };
  const applied = soonest("payment", new Set()).slice(0, 2);
  const watch = soonest("apply_end", new Set(applied)).slice(0, 2);
  return { applied, watch };
}

const dayAt = (base: Date, addDays: number, h: number, m: number) => {
  const d = new Date(base);
  d.setDate(d.getDate() + addDays);
  d.setHours(h, m, 0, 0);
  return d;
};
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** 本物の締切を見て、作り物の締切4件を足す: チケットの締切と同じ日・3日以内・新しい締切だけの日・長い題名 */
export function buildMihonRows(real: { type: string; deadline_at: string }[], now: Date): Row[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const realDays = real.map((d) => new Date(d.deadline_at));
  const nextApplyEnd = real
    .filter((d) => d.type === "apply_end" && new Date(d.deadline_at) >= now)
    .map((d) => new Date(d.deadline_at))
    .sort((a, b) => a.getTime() - b.getTime())[0];
  let sameAsTicket = nextApplyEnd ? dayAt(nextApplyEnd, 0, 18, 0) : dayAt(today, 7, 18, 0);
  if (sameAsTicket <= now) sameAsTicket = dayAt(nextApplyEnd ?? today, 0, 23, 59);
  let onlyNew = dayAt(today, 5, 23, 59);
  for (let i = 5; i <= 30; i++) {
    const d = dayAt(today, i, 23, 59);
    if (!realDays.some((r) => sameDay(r, d)) && !sameDay(d, sameAsTicket)) { onlyNew = d; break; }
  }
  // 入った時刻: 1件目と3件目は今（重ねる形の「新着」の見本）、残りは3日前
  const justNow = new Date(now).toISOString();
  const daysAgo = new Date(now.getTime() - 3 * 86400000).toISOString();
  const specs: { title: string; label: string; at: Date; created: string }[] = [
    { title: "見本：会員限定企画 応募のお知らせ", label: "応募締切", at: dayAt(today, 1, 23, 59), created: justNow },
    { title: "見本：会報の読者アンケート 受付のお知らせ", label: "受付締切", at: sameAsTicket, created: daysAgo },
    { title: "見本：誕生日メッセージ 受付のお知らせ", label: "受付締切", at: onlyNew, created: justNow },
    { title: "見本：会員限定 冬の特別企画 メッセージカードの受付と、受付期間中のご注意についてのお知らせ 長い題名の見本です", label: "受付締切", at: dayAt(today, 12, 12, 0), created: daysAgo },
  ];
  return specs.map((s, i) => {
    const uid = `mihon:${i + 1}`;
    return {
      id: uid,
      news_uid: uid,
      type: "other",
      label: s.label,
      deadline_at: s.at.toISOString(),
      created_at: s.created,
      fc_news: { title: s.title, detail_url: LIST_URL, category: "その他" },
    };
  });
}
