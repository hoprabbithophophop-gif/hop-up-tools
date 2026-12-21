// このサイトの正式な住所（Hop 決定 2026-12-15）。古い住所（hop-up-tools.pages.dev）も今までどおり開ける。
// 受付係（functions/）の側は functions/_shared/siteUrl.ts
export const SITE_ORIGIN = "https://hop-up.dev";
const OLD_ORIGIN = "https://hop-up-tools.pages.dev";

/** 人に渡す住所（共有の文・共有リンク）の頭。hop-up.dev はまだ公表していないので、公表までは古い住所を出す
 *  （Hop 2026-12-22「共有に添付してあるURL未公開のドメインになってるやないか」）。公表したらここを SITE_ORIGIN に戻す */
export const SHARE_SITE_ORIGIN = OLD_ORIGIN;
/** 人に渡す住所の頭。本番（どちらの住所で開いていても）は SHARE_SITE_ORIGIN。確認用・手元では、今開いている住所のまま */
export const shareOrigin = () =>
  window.location.origin === OLD_ORIGIN || window.location.origin === SITE_ORIGIN ? SHARE_SITE_ORIGIN : window.location.origin;
