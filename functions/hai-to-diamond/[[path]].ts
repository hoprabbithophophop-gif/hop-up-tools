/**
 * Cloudflare Pages Function: /hai-to-diamond と /hai-to-diamond/<色>/<構図>
 *
 * シェアのリンクに乗った色と構図の札を読んで、その色の💎1個の絵を OGP に出す。
 * 札が決まりに合わない住所（段の数が違う・一覧に無い色や番号）は、全員の💎の絵の看板にする。
 *
 * 素の /hai-to-diamond（末尾に / が付いた形も）も、実際にはこのファイルが受ける。
 * その時 params.path は undefined で届くので、札なし＝全員の💎の看板になる。
 * 隣の index.ts は動かないが、_routes.json に素の住所を載せ続けるために残してある（消さないこと。理由は index.ts の頭）。
 */

import { parseCardTag, respondWithCard } from '../_shared/haiToDiamondCard';
import { notFound, ownPage } from '../_shared/pageShell';

interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
}

export async function onRequest(context: {
  request: Request;
  env: Env;
  params: { path?: string | string[] };
}): Promise<Response> {
  const { request, env, params } = context;
  // /hai-to-diamond/about（説明のページ）は、その入口のファイルをそのまま返す
  if (Array.isArray(params.path) && params.path.filter((s) => s !== '').length === 1) {
    const own = await ownPage(env.ASSETS, new URL(request.url));
    if (own) return own;
  }
  // 画面が灰toダイヤモンドになるのは、札なしと「色/構図」の2段の時だけ（src/App.tsx の ROUTES）。
  // ほかの段の数は画面が「ページが見つかりません」なので、番号も 404 で返す（2026-12-12）
  const segs = Array.isArray(params.path) ? params.path.filter((s) => s !== '') : [];
  if (segs.length !== 0 && segs.length !== 2) return notFound(env.ASSETS, new URL(request.url));
  return respondWithCard(request, env, parseCardTag(params.path));
}
