/**
 * Cloudflare Pages Function: /app-shell
 *
 * app-shell.html は受付係が中身として使う入口のファイル（scripts/prerender/apply.mjs）。住所として直接開かれた時は「無い」と返す。
 * 受付係からの取り寄せ（ASSETS.fetch）はこの受付係を通らないので、入口のファイルとしては今までどおり使える。
 */
import { notFound } from './_shared/pageShell';

interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
}

export async function onRequest(context: { request: Request; env: Env }): Promise<Response> {
  return notFound(context.env.ASSETS, new URL(context.request.url));
}
