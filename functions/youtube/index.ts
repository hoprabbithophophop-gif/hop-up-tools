/**
 * Cloudflare Pages Function: /youtube
 *
 * ?p= パラメータがある場合に Supabase からプレイリストを取得し、
 * このページの入口のファイル（youtube.html）の <head> に OGP / Twitter Card メタタグを注入して返す。
 * og:image は YouTube のサムネイルそのもの（i.ytimg.com）を指す。こちらで切り抜いたり配ったりしない（2026-09-28）。
 */

import { canonicalTo, formalUrl } from '../_shared/siteUrl';
import { pageShell } from '../_shared/pageShell';
import { fetchOgpData, buildMetaTags } from '../_shared/ogp';
import { withoutAds } from '../_shared/stripAds';

interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

export async function onRequest(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const playlistId = url.searchParams.get('p');

  // 広告の読み込みを外した写しを返す（理由は _shared/stripAds.ts）。下の3つの戻り道すべてがこの写しを使う
  const indexRes = await withoutAds(
    await pageShell(env.ASSETS, url)
  );

  if (!playlistId || !env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) {
    return indexRes;
  }

  try {
    const ogp = await fetchOgpData(playlistId, env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
    if (!ogp) return indexRes;

    // サムネイルは YouTube の置き場所をそのまま教える（切り抜かない・自サイトから配らない）
    const cardImageUrl = ogp.thumbnailUrl;

    const metaHtml = buildMetaTags({
      canonicalUrl: formalUrl(url).toString(),
      title: ogp.ogTitle,
      description: ogp.ogDescription,
      image: cardImageUrl,
    });

    // @ts-ignore
    return new HTMLRewriter()
      // /youtube/pickup は /youtube へ移る住所なので、どちらも /youtube の方を指す
      .on('link[rel="canonical"]', canonicalTo(`/youtube?p=${encodeURIComponent(playlistId)}`))
      .on('head', {
        element(el: { append(c: string, o: { html: boolean }): void }) {
          el.append(metaHtml, { html: true });
        },
      })
      .transform(indexRes);
  } catch {
    return indexRes;
  }
}
