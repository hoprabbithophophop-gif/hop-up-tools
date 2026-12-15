// このサイトの正式な住所（Hop 決定 2026-12-15）。古い住所も今までどおり開ける。画面の側は src/lib/siteUrl.ts
export const SITE_HOST = 'hop-up.dev';
export const OLD_HOST = 'hop-up-tools.pages.dev';

/** 共有カードに書く住所。古い住所で開かれた時も正式な住所にする。確認用の住所ではそのまま */
export function formalUrl(url: URL): URL {
  const u = new URL(url);
  if (u.host === OLD_HOST) u.host = SITE_HOST;
  return u;
}

/** 入口のファイルに入っている正式な住所の印（canonical）を、その住所自身へ書き換える係。
 *  シェアの住所（色つき・再生リスト）は入口のファイルを親のページと分け合うので、そのままだと親を指し、
 *  印をたどる取得役に、親のページの絵と文でカードを作られるおそれがある（そう動くかは未確認）。確認用の住所でも hop-up.dev を指す */
export const canonicalTo = (pathAndQuery: string) => ({
  element(el: { setAttribute(name: string, value: string): void }) {
    el.setAttribute('href', `https://${SITE_HOST}${pathAndQuery}`);
  },
});
