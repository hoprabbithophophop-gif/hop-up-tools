/**
 * Cloudflare Pages Function: /crossword/<8字の問題番号>
 *
 * 問題が読めて隠されていなければ、入口のファイル（_shared/pageShell.ts）の <head> に、その問題の題名とシェア画像のカード用メタタグを差し込んで返す。
 * 手本は functions/hai-to-diamond/[[path]].ts・functions/_shared/haiToDiamondCard.ts・functions/news/[id].ts。
 *
 * /crossword/list などの決まった住所は、それぞれの入口のファイルをそのまま返す。
 * 形の合わない番号・棚が0件と答えた番号（無い問題・隠された問題）は、番号 404 で文字の入っていない入口を返す（2026-12-12）。
 * 読み込みの失敗・時間切れは、何も差し込まずに入口のファイルを 200 で返す（実在の問題を 404 にしないため）。
 *
 * 問題は公開用の鍵（anon）で読む。RLS が隠された問題を返さないので、「無い」と「隠された」は同じ扱いになる。
 * 画像の住所は保存の受付係が置く場所。置けていなかった・通報で消された問題は、先に HEAD で確かめて、無ければ絵の無い札にする。
 *
 * 棚への問い合わせと画像の確かめは、合わせて LOOKUP_TIMEOUT_MS までしか待たない。超えたら名札なしの素の index.html を返す
 * （2026-10-26 レビューの直し。前は上限が無く、棚が止まると共有リンクのページそのものが届かなかった）。
 * 番号と同じ8字の形でも、画面の決まった住所（/crossword/tutorial）は問題ではないので問い合わせない。
 */

import { formalUrl, SHOW_CANONICAL, SITE_HOST } from '../_shared/siteUrl';
import { notFound, ownPage, pageShell } from '../_shared/pageShell';
import { buildMetaTags } from '../_shared/ogp';
import { ogpPublicUrl } from '../_shared/crosswordOgp';

interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

const ID_RE = /^[A-Za-z0-9_-]{8}$/;
/** 番号と同じ8字の形をした、画面の決まった住所（src/App.tsx の /crossword/〜。問題の番号ではない） */
const RESERVED = new Set(['tutorial']);
/** 棚への問い合わせと画像の確かめを、合わせて待つ上限（ミリ秒） */
const LOOKUP_TIMEOUT_MS = 1500;
/** カードの説明文 */
const DESCRIPTION = 'クロスワード | hop-up-tools';

/** 画像が置かれているか。失敗・例外は「無い」扱い */
async function imageExists(imageUrl: string, signal: AbortSignal): Promise<boolean> {
  try {
    return (await fetch(imageUrl, { method: 'HEAD', signal })).ok;
  } catch {
    return false;
  }
}

export async function onRequest(context: {
  request: Request;
  env: Env;
  params: { id?: string | string[] };
}): Promise<Response> {
  const { request, env, params } = context;
  const url = new URL(request.url);

  // /crossword/list・create・mine・tutorial は、それぞれの入口のファイルをそのまま返す
  const own = await ownPage(env.ASSETS, url);
  if (own) return own;

  // 問題の番号の住所は、文字の入っていない入口を返す（画面はブラウザの中で問題を読んで組み立てる）
  const indexRes = await pageShell(env.ASSETS, url);
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  // 番号の形でない住所は、問題が無いと確かに言えるので「無い」と返す（画面は今までどおり「この問題は見つかりません」）
  if (!id || !ID_RE.test(id) || RESERVED.has(id)) return notFound(env.ASSETS, url, '/app-shell');
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) return indexRes;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
  try {
    const res = await fetch(
      `${env.VITE_SUPABASE_URL}/rest/v1/crossword_puzzles?id=eq.${id}&select=title&limit=1`,
      {
        headers: {
          apikey: env.VITE_SUPABASE_ANON_KEY,
          Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      },
    );
    if (!res.ok) return indexRes;
    const rows = (await res.json()) as { title?: unknown }[];
    // 棚が「0件」と答えた時だけ「無い」と返す（隠された問題も同じ扱い）。時間切れ・失敗の時は 200 のまま（実在の問題を 404 にしないため）
    if (Array.isArray(rows) && rows.length === 0) return notFound(env.ASSETS, url, '/app-shell');
    const title = rows[0]?.title;
    if (typeof title !== 'string' || title === '') return indexRes;

    const imageUrl = ogpPublicUrl(env.VITE_SUPABASE_URL, id);
    const metaHtml = buildMetaTags({
      canonicalUrl: `${formalUrl(url).origin}/crossword/${id}`,
      title,
      description: DESCRIPTION,
      image: (await imageExists(imageUrl, controller.signal)) ? imageUrl : undefined,
    });
    // 正式な住所の印。問題はそれぞれ別の中身なので、一覧ではなく自分の番号の住所を指す（番号は ID_RE に通った物だけ）。公表までは出さない
    const canonical = SHOW_CANONICAL ? `<link rel="canonical" href="https://${SITE_HOST}/crossword/${id}">\n` : '';
    // 画像の確かめの途中で時間切れになったら、名札は付けずに素のページを返す
    if (controller.signal.aborted) return indexRes;

    // @ts-ignore
    return new HTMLRewriter()
      // 問題の番号の住所は共通の入口を使うので、題名を道具の名前にする（画面が付ける題名と同じ。src/data/page-meta.json）
      .on('title', { element(el: { setInnerContent(c: string): void }) { el.setInnerContent(DESCRIPTION); } })
      .on('head', {
        element(el: { append(c: string, o: { html: boolean }): void }) {
          el.append(`${canonical}${metaHtml}`, { html: true });
        },
      })
      .transform(indexRes);
  } catch {
    // カードは諦めて（時間切れも含む）、素の index.html をそのまま返す
    return indexRes;
  } finally {
    clearTimeout(timer);
  }
}
