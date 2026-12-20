// 確認用ページだけで使う作り物のデータ（2026-12-20 第1段の見本）。本線へ入れる前にこのファイルごと外す。
// 本番の住所（hop-up.dev・hop-up-tools.pages.dev）では、住所の後ろに何を付けても何も起きない。
// 倉庫には何も書かない。作り物の行の id は UUID の形にしないので、同期の保存の係にも送られない。
import type { OtherLayout } from "./otherDeadlines";

const PREVIEW_HOST = /^[a-z0-9-]+\.hop-up-tools\.pages\.dev$/;

/** ?mihon=1 今のまま / 2 年表に出す / 3 一覧を足す。確認用ページと手元以外では null */
export function mihonLayout(): OtherLayout | null {
  if (typeof window === "undefined") return null;
  const h = window.location.hostname;
  if (!(PREVIEW_HOST.test(h) || h === "localhost" || h === "127.0.0.1")) return null;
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
  fc_news: { title: string; detail_url: string; category: string };
};
type News = { uid: string; title: string; category: string; detail_url: string };

const LIST_URL = "https://www.upfc.jp/helloproject/news_list.php?@rst=all";

const dayAt = (base: Date, addDays: number, h: number, m: number) => {
  const d = new Date(base);
  d.setDate(d.getDate() + addDays);
  d.setHours(h, m, 0, 0);
  return d;
};
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** 本物の締切を見て、作り物の締切4件を足す: チケットの締切と同じ日・3日以内・新しい締切だけの日・長い題名 */
export function buildMihonRows(real: { type: string; deadline_at: string }[], now: Date): { deadlines: Row[]; news: News[] } {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const realDays = real.map((d) => new Date(d.deadline_at));
  const nextApplyEnd = real
    .filter((d) => d.type === "apply_end" && new Date(d.deadline_at) >= now)
    .map((d) => new Date(d.deadline_at))
    .sort((a, b) => a.getTime() - b.getTime())[0];
  const sameAsTicket = nextApplyEnd ? dayAt(nextApplyEnd, 0, 18, 0) : dayAt(today, 7, 18, 0);
  let onlyNew = dayAt(today, 5, 23, 59);
  for (let i = 5; i <= 30; i++) {
    const d = dayAt(today, i, 23, 59);
    if (!realDays.some((r) => sameDay(r, d)) && !sameDay(d, sameAsTicket)) { onlyNew = d; break; }
  }
  const specs: { title: string; label: string; at: Date }[] = [
    { title: "見本：会員限定企画 応募のお知らせ", label: "応募締切", at: dayAt(today, 1, 23, 59) },
    { title: "見本：会報の読者アンケート 受付のお知らせ", label: "受付締切", at: sameAsTicket },
    { title: "見本：誕生日メッセージ 受付のお知らせ", label: "受付締切", at: onlyNew },
    { title: "見本：会員限定 冬の特別企画 メッセージカードの受付と、受付期間中のご注意についてのお知らせ 長い題名の見本です", label: "受付締切", at: dayAt(today, 12, 12, 0) },
  ];
  const deadlines: Row[] = [];
  const news: News[] = [];
  specs.forEach((s, i) => {
    const uid = `mihon:${i + 1}`;
    news.push({ uid, title: s.title, category: "その他", detail_url: LIST_URL });
    deadlines.push({
      id: uid,
      news_uid: uid,
      type: "other",
      label: s.label,
      deadline_at: s.at.toISOString(),
      fc_news: { title: s.title, detail_url: LIST_URL, category: "その他" },
    });
  });
  return { deadlines, news };
}
