/**
 * Cloudflare Pages Function: ランキングだけを見る画面（/crossword/<問題番号>/ranking）
 *
 * 直下に 404.html があるので、受付係のいない札つきの住所は 404 になる。この画面を 200 で開けるように、
 * 文字の入っていない入口（app-shell.html）を返す。中身は今までどおりブラウザの中で組み立てる。
 * 番号の形でない住所は 404。番号の形なら、問題があるかは確かめずに 200（棚への問い合わせを足さない）。
 */
import { notFound, pageShell } from '../../_shared/pageShell';

interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
}

const ID_RE = /^[A-Za-z0-9_-]{8}$/;

export async function onRequest(context: {
  request: Request;
  env: Env;
  params: { id?: string | string[] };
}): Promise<Response> {
  const url = new URL(context.request.url);
  const id = Array.isArray(context.params.id) ? context.params.id[0] : context.params.id;
  // 問題の番号の形でない住所は、問題が無いと確かに言えるので「無い」と返す（画面は今までどおり）
  if (!id || !ID_RE.test(id)) return notFound(context.env.ASSETS, url, '/app-shell');
  return pageShell(context.env.ASSETS, url);
}
