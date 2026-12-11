/**
 * Cloudflare Pages Function: ランキングだけを見る画面（/crossword/<問題番号>/ranking）
 *
 * 直下に 404.html があるので、受付係のいない札つきの住所は 404 になる。この画面を 200 で開けるように、
 * 文字の入っていない入口（app-shell.html）を返す。中身は今までどおりブラウザの中で組み立てる。
 */
import { pageShell } from '../../_shared/pageShell';

interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
}

export async function onRequest(context: { request: Request; env: Env }): Promise<Response> {
  return pageShell(context.env.ASSETS, new URL(context.request.url));
}
