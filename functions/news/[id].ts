/**
 * Cloudflare Pages Function: /news/<記事のid>
 *
 * そのお知らせの入口のファイル（news/<番号>.html）の <head> に、そのお知らせ1件ぶんのカード用メタタグを差し込んで返す。
 * SNSにURLを貼った時に、サイト共通の文言ではなく記事の題名が出るようにするもの。
 *
 * 出るのは題名だけにしてある。本文の書き出しを添えると、
 * 謝罪の一言目だけが切り出されて軽く見えるため（Hop指摘 2026-09-11）。
 *
 * 記事の題名は /news.json から読む。これは src/data/news.json の写しで、
 * ビルドの時に作られる（package.json の build を参照）。
 * こうしておくと、お知らせを足す時に直す場所は src/data/news.json だけで済む。
 *
 * 絵はまだ用意していないので、文字だけのカードになる。
 * 途中で何かあっても、カードが出ないだけで記事は普通に開ける作りにしてある。
 *
 * ※ この仕組みは /news/ の下に来た要求を全部受け取る。記事に貼っている
 *    /news/*.png のような画像もここへ来るので、ファイルへの要求は素通しする。
 *    素通ししないと画像の代わりにページのHTMLが返り、絵が壊れる（2026-09-11 に一度やった）。
 */

import { formalUrl } from '../_shared/siteUrl';
import { pageShell } from '../_shared/pageShell';
import { buildMetaTags } from '../_shared/ogp';

interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
}

interface NewsItem {
  id: string;
  title: string;
}

const SITE = 'hop-up-tools';

export async function onRequest(context: {
  request: Request;
  env: Env;
  params: { id?: string | string[] };
}): Promise<Response> {
  const { request, env, params } = context;
  const url = new URL(request.url);

  const id = Array.isArray(params.id) ? params.id[0] : params.id;

  // 拡張子が付いていれば画像などのファイル。本来のファイルをそのまま返す
  if (!id || id.includes('.')) return env.ASSETS.fetch(request);

  // お知らせ1件ごとの入口のファイル（news/<番号>.html）。組み立ての時に記事の文字を入れて作ってある
  const indexRes = await pageShell(env.ASSETS, url);

  try {
    const res = await env.ASSETS.fetch(
      new Request(new URL('/news.json', url.origin).toString())
    );
    if (!res.ok) return indexRes;

    const all = (await res.json()) as NewsItem[];
    const item = all.find((n) => n.id === id);
    // 無いお知らせは「無い」と返す（番号 404）。見た目は今までと同じで、画面はお知らせのページが「見つからない」と出す
    if (!item) return new Response(indexRes.body, { status: 404, headers: indexRes.headers });

    const metaHtml = buildMetaTags({
      canonicalUrl: `${formalUrl(url).origin}/news/${id}`,
      title: `お知らせ | ${item.title}`,
      description: SITE,
    });

    // @ts-ignore
    return new HTMLRewriter()
      .on('head', {
        element(el: { append(c: string, o: { html: boolean }): void }) {
          el.append(metaHtml, { html: true });
        },
      })
      .transform(indexRes);
  } catch {
    // カードは諦めて、素の index.html をそのまま返す
    return indexRes;
  }
}
