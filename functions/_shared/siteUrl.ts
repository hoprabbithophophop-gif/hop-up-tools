// このサイトの正式な住所（Hop 決定 2026-12-15）。古い住所も今までどおり開ける。画面の側は src/lib/siteUrl.ts
export const SITE_HOST = 'hop-up.dev';
export const OLD_HOST = 'hop-up-tools.pages.dev';

/** 共有カードに書く住所。hop-up.dev はまだ公表していないので、公表までは本番のどちらの住所で開かれても古い住所にする
 *  （Hop 2026-12-22）。公表したら「古い住所 → SITE_HOST」に戻す。確認用の住所ではそのまま */
export function formalUrl(url: URL): URL {
  const u = new URL(url);
  if (u.host === SITE_HOST) u.host = OLD_HOST;
  return u;
}
