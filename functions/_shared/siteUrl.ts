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

/** 正式な住所の印（canonical）をページに出すか。印は SITE_HOST を指し、スマホの共有ボタンが印の住所を渡すおそれがあるので、
 *  hop-up.dev を公表するまでは出さない（Hop 2026-12-30）。公表したら、この1行を true にするだけで全部のページに戻る。
 *  組み立て（scripts/prerender/apply.mjs）と確かめの台本（scripts/verify/page-meta/）も、この行の字を読む */
export const SHOW_CANONICAL: boolean = false;

/** 入口のファイルに入っている正式な住所の印（canonical）を、その住所自身へ書き換える係。
 *  シェアの住所（色つき・再生リスト）は入口のファイルを親のページと分け合うので、そのままだと親を指し、
 *  印をたどる取得役に、親のページの絵と文でカードを作られるおそれがある（そう動くかは未確認）。確認用の住所でも hop-up.dev を指す。
 *  SHOW_CANONICAL が false の間は、入口のファイルに印が無いので何も起きない */
export const canonicalTo = (pathAndQuery: string) => ({
  element(el: { setAttribute(name: string, value: string): void }) {
    el.setAttribute('href', `https://${SITE_HOST}${pathAndQuery}`);
  },
});
