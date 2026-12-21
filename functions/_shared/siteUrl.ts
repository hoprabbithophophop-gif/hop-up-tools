// このサイトの正式な住所（Hop 決定 2026-12-15）。古い住所も今までどおり開ける。画面の側は src/lib/siteUrl.ts
export const SITE_HOST = 'hop-up.dev';
export const OLD_HOST = 'hop-up-tools.pages.dev';

/** 共有カードに書く住所。古い住所で開かれた時も正式な住所にする。確認用の住所ではそのまま */
export function formalUrl(url: URL): URL {
  const u = new URL(url);
  if (u.host === OLD_HOST) u.host = SITE_HOST;
  return u;
}
