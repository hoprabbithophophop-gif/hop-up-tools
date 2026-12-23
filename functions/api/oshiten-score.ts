/**
 * Cloudflare Pages Function: POST /api/oshiten-score
 *
 * 推し転の1回の遊びの数を受け取り、点だけを返す受付係（Hop 決定 2026-12-24）。
 * 受け取るのは数だけ（手を振れた数・返しの数など）。ひとこと・名前・端末の印は受け取らない。どこにも残さない。
 *
 * 返事: 200 { score: 0〜100 } ／ 形が違う 400 ／ 大きすぎる 413 ／ POST 以外 405 ／ 配点の設定が無い 503
 * 画面は、点の数字が返ってこなければ「もう一度」のボタンを出す（ほかの結果はそのまま見られる）。
 */

import { readJsonLimited } from "../_shared/bodyLimit";
import { readPlay, readWeights, scoreOf } from "../_shared/oshitenScore";

const MAX_BODY_BYTES = 600;
const HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const refuse = (status: number, reason: string, more: Record<string, string> = {}) =>
  new Response(JSON.stringify({ ok: false, reason }), { status, headers: { ...HEADERS, ...more } });

export async function onRequest(context: { request: Request; env: { OSHITEN_SCORE?: string } }): Promise<Response> {
  const { request, env } = context;
  if (request.method !== "POST") return refuse(405, "method", { Allow: "POST" });

  const read = await readJsonLimited(request, MAX_BODY_BYTES);
  if (read.response) return read.response;
  const play = readPlay(read.value);
  if (!play) return refuse(400, "bad_request");

  const weights = readWeights(env.OSHITEN_SCORE);
  if (!weights) {
    console.error("[oshiten-score] 配点の設定 OSHITEN_SCORE が無いか、壊れている");
    return refuse(503, "not_ready");
  }
  return new Response(JSON.stringify({ score: scoreOf(play, weights) }), { status: 200, headers: HEADERS });
}
