/**
 * Cloudflare Pages Function: POST /api/oshiten-score
 *
 * 推し転の1回の遊びの数を受け取り、点だけを返す受付係（Hop 決定 2026-12-24）。
 * 受け取るのは数だけ（手を振れた数・返しの数など）。ひとこと・名前・端末の印は受け取らない。どこにも残さない。
 * 配点は Supabase の表 oshiten_score_weights から読む。確認用の住所では確認用の行、本番の住所では本番の行を使う
 * （確認用で配点を試しても、本番の点は変わらない）。
 *
 * 返事: 200 { score: 0〜100 } ／ 形が違う 400 ／ 大きすぎる 413 ／ POST 以外 405 ／ 配点が読めない 503
 * 画面は、点の数字が返ってこなければ「もう一度」のボタンを出す（ほかの結果はそのまま見られる）。
 */

import { readJsonLimited } from "../_shared/bodyLimit";
import { readPlay, readWeights, scoreOf, type Weights } from "../_shared/oshitenScore";
import { OLD_HOST, SITE_HOST } from "../_shared/siteUrl";

interface Env {
  VITE_SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
}

const PROD_HOSTS = new Set([SITE_HOST, OLD_HOST]);
const MAX_BODY_BYTES = 600;
/** 読んだ配点を覚えておく長さ。表を何度も読みに行かないため。配点を変えると、長くてもこの時間で全員に効く */
const KEEP_MS = 5 * 60_000;
/** 画面は6秒であきらめるので、それより先に切る */
const DB_TIMEOUT_MS = 4000;

const HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const refuse = (status: number, reason: string, more: Record<string, string> = {}) =>
  new Response(JSON.stringify({ ok: false, reason }), { status, headers: { ...HEADERS, ...more } });

const kept = new Map<string, { weights: Weights; at: number }>();

/** 配点を読む。読めない時は、前に読んだ物があればそれを使う（倉庫が少し止まっても点が出るように） */
async function loadWeights(env: Env, row: "preview" | "production"): Promise<Weights | null> {
  const had = kept.get(row);
  if (had && Date.now() - had.at < KEEP_MS) return had.weights;
  if (env.VITE_SUPABASE_URL && env.SUPABASE_SECRET_KEY) {
    try {
      const res = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/oshiten_score_weights?env=eq.${row}&select=weights`, {
        headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}` },
        signal: AbortSignal.timeout(DB_TIMEOUT_MS),
      });
      const rows = res.ok ? ((await res.json()) as { weights?: unknown }[]) : [];
      const weights = readWeights(rows[0]?.weights);
      if (weights) {
        kept.set(row, { weights, at: Date.now() });
        return weights;
      }
      console.error(`[oshiten-score] 配点の行 ${row} が読めない（${res.status}）`);
    } catch (e) {
      console.error(`[oshiten-score] 倉庫から配点を読めない: ${e instanceof Error ? e.name : "unknown"}`);
    }
  } else console.error("[oshiten-score] 倉庫につなぐ設定が無い");
  return had?.weights ?? null;
}

export async function onRequest(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  if (request.method !== "POST") return refuse(405, "method", { Allow: "POST" });

  const read = await readJsonLimited(request, MAX_BODY_BYTES);
  if (read.response) return read.response;
  const play = readPlay(read.value);
  if (!play) return refuse(400, "bad_request");

  const weights = await loadWeights(env, PROD_HOSTS.has(new URL(request.url).hostname) ? "production" : "preview");
  if (!weights) return refuse(503, "not_ready");
  return new Response(JSON.stringify({ score: scoreOf(play, weights) }), { status: 200, headers: HEADERS });
}
