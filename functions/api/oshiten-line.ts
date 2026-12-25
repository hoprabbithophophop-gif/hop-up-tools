/**
 * Cloudflare Pages Function: POST /api/oshiten-line
 *
 * 推し転の「お見送り会で言うひとこと」を、ほかの人のゲームでも使ってよいと許可をもらった時だけ受け取る受付係（Hop 決定 2026-12-25）。
 * 届いた物はすぐにはゲームに出ない。人が選んだ物だけを、後からゲームに足す。
 *
 * 本文: { t: ひとこと, v: 合う返し方 s|k|n|l, l: 言葉 ja|en|ko|th|tw }
 * 返事: { ok: true } か { ok: false, reason }。reason は preview・bad_request・long・contact・many・full・closed・server
 *
 * 文は直さない。決まりに合わなければ断る（許可をもらった文と、残る文を同じにするため）。
 * ひとことの棚に残すのは 文・返し方・言葉・日付 だけ。接続元を元に戻せない形にした印は、連投よけのために別の棚（rate_limit_log）へ約1時間だけ置く。
 * 回数の上限は、倉庫の窓口 oshiten_line_add が順番に数えて決める。
 * 受け取るのは本番の住所だけ。確認用URLも本番と同じ棚に書けてしまうので、そこでは残さずに preview と返す。
 */

import { readJsonLimited } from "../_shared/bodyLimit";
import { reporterKey } from "../_shared/reporterKey";
import { OLD_HOST, SITE_HOST } from "../_shared/siteUrl";

interface Env {
  VITE_SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  /** 接続元を元に戻せない形にする時に混ぜる秘密の値（ほかの受付係と同じ物） */
  TURNSTILE_SECRET?: string;
}

const PROD_HOSTS = new Set([SITE_HOST, OLD_HOST]);
const REPLIES = new Set(["s", "k", "n", "l"]);
const LANGS = new Set(["ja", "en", "ko", "th", "tw"]);
const ENDPOINT = "oshiten-line";
/** 画面は見た目で100字まで。飾りの記号を重ねた字があるので、符号の数はその4倍まで許す（棚の check と同じ） */
const MAX_CHARS = 400;
const MAX_BODY_BYTES = 4096;

/** 正しい形の絵文字。中に見えない印を含むので、下の見えない字の検査より先に外す（画面の game.js の LNHID と同じ並び） */
const EMOJI =
  /\u{1F3F4}\u{E0067}\u{E0062}(?:\u{E0065}\u{E006E}\u{E0067}|\u{E0073}\u{E0063}\u{E0074}|\u{E0077}\u{E006C}\u{E0073})\u{E007F}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}[\uFE0E\uFE0F\u{1F3FB}-\u{1F3FF}]?(?:\u200D\p{Extended_Pictographic}[\uFE0E\uFE0F\u{1F3FB}-\u{1F3FF}]?)*/gu;
/** 見えない字・字の向きを変える印・半分に割れた字・1つの字に重ねすぎた記号。画面が先に取り除くので、入っていれば窓に見せた文と違う物になる */
const HIDDEN = /[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}\p{Variation_Selector}\u034F\u115F\u1160\u3164\uFFA0\u2800]|\p{M}{5,}/u;
/** 住所（URL）・メール・アカウント名・電話番号のような物。連絡先を預からないために断る。「www…」や日付や「you...me」は通す */
const CONTACT = [
  /https?:\/\/|(?<![a-z0-9])www\.[a-z0-9]/i,
  /[a-z0-9-]+\.[a-z]{2,}\/\w/i,
  /(?<![.a-z0-9])[a-z0-9-]{2,}\.(?:com|net|org|co|jp|info|dev|tv|gg|ly|app)(?![a-z0-9])/i,
  /[\w.+-]+@[\w-]+\.[a-z]{2,}/i,
  /(?<![a-z0-9])@[a-z0-9_]{4,}/i,
  /(?<!\d)(?:\+\d|0)(?:[-\s()ー−‐‑–—・/._]{0,2}\d){9,12}(?!\d)/,
];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
const refuse = (reason: string, status: number) => json({ ok: false, reason }, status);

export async function onRequest(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });

  // よそのページが、開いた人の知らない間に送らせるのを断る
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin) return refuse("bad_request", 403);

  const read = await readJsonLimited(request, MAX_BODY_BYTES);
  if (read.response) return read.response;
  const body = (read.value ?? {}) as { t?: unknown; v?: unknown; l?: unknown };
  const { t: line, v: reply, l: lang } = body;
  if (typeof line !== "string" || typeof reply !== "string" || typeof lang !== "string") return refuse("bad_request", 400);
  if (!REPLIES.has(reply) || !LANGS.has(lang)) return refuse("bad_request", 400);
  if (!line || line !== line.replace(/\s+/g, " ").trim() || HIDDEN.test(line.replace(EMOJI, ""))) return refuse("bad_request", 400);
  if (Array.from(line).length > MAX_CHARS) return refuse("long", 400);
  const plain = line.normalize("NFKC");
  if (CONTACT.some((re) => re.test(plain))) return refuse("contact", 400);

  if (!PROD_HOSTS.has(url.hostname)) return refuse("preview", 403);
  if (!env.VITE_SUPABASE_URL || !env.SUPABASE_SECRET_KEY || !env.TURNSTILE_SECRET) {
    console.error("oshiten-line: env missing");
    return refuse("server", 500);
  }

  const ip = reporterKey(request.headers.get("CF-Connecting-IP") ?? "");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${ENDPOINT}:${ip}:${env.TURNSTILE_SECRET}`));
  const ipHash = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");

  try {
    const res = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/rpc/oshiten_line_add`, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_SECRET_KEY,
        Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_line: line, p_reply: reply, p_lang: lang, p_ip_hash: ipHash }),
    });
    const answer = res.ok ? await res.json() : null;
    if (answer === "ok") return json({ ok: true });
    if (answer === "many" || answer === "full" || answer === "closed") return refuse(answer, 429);
    console.error("oshiten-line: save failed", res.status);
  } catch (e) {
    console.error("oshiten-line: threw", String(e));
  }
  return refuse("server", 503);
}
