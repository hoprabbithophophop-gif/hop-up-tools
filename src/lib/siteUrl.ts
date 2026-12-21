// このサイトの正式な住所（Hop 決定 2026-12-15）。古い住所（hop-up-tools.pages.dev）も今までどおり開ける。
// 受付係（functions/）の側は functions/_shared/siteUrl.ts
export const SITE_ORIGIN = "https://hop-up.dev";
const OLD_ORIGIN = "https://hop-up-tools.pages.dev";

/** 人に渡す住所の頭。古い住所で開いている時も正式な住所にする。確認用・手元では、今開いている住所のまま */
export const shareOrigin = () => (window.location.origin === OLD_ORIGIN ? SITE_ORIGIN : window.location.origin);
