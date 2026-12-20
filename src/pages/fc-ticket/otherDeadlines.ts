// チケット以外の締切（締切の棚の種類 other）の出し方。
// 2026-12-20 第1段: 出し方を見比べている途中。本番では "none"（今までどおり、日付を押した時の一覧だけ）。
export type OtherLayout = "none" | "gantt" | "list";

export const OTHER_TYPE = "other";

export function isOtherDeadline(dl: { type: string }): boolean {
  return dl.type === OTHER_TYPE;
}

/** 今日以降の締切を、近い順に */
export function upcomingOthers<T extends { type: string; deadline_at: string }>(list: T[], now: Date): T[] {
  return list
    .filter((d) => isOtherDeadline(d) && new Date(d.deadline_at) >= now)
    .sort((a, b) => new Date(a.deadline_at).getTime() - new Date(b.deadline_at).getTime());
}
