/**
 * Cloudflare Pages Function: POST /api/oshiten-line
 *
 * 推し転の「お見送り会で言うひとこと」を、ほかの人のゲームでも使ってよいと許可をもらった時だけ受け取る受付係（Hop 決定 2026-12-25）。
 * 届いた物はすぐにはゲームに出ない。人が選んだ物だけを、後からゲームに足す。
 *
 * 本文: { t: ひとこと, v: 合う返し方 s|k|n|l, l: 言葉 ja|en|ko|th|tw }
 * 返事: { ok: true } か { ok: false, reason }。reason は preview・bad_request・contact・too_many・server
 *
 * 文は直さない。決まりに合わなければ断る（許可をもらった文と、残る文を同じにするため）。
 * ひとことの棚に残すのは 文・返し方・言葉・日付 だけ。連投よけの値は別の棚（rate_limit_log）に約1時間だけ置き、ひとこととは結びつけない。
 * 受け取るのは本番の住所だけ。確認用URLも本番と同じ棚に書けてしまうので、そこでは残さずに preview と返す。
 */

import { readJsonLimited } from "../_shared/bodyLimit";
import { logBackground } from "../_shared/background";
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
/** 同じ接続元から1時間に受け取る数 */
const PER_IP_PER_HOUR = 5;
/** 画面は見た目で100字まで。飾りの記号を重ねた字があるので、符号の数はその4倍まで許す（棚の check と同じ） */
const MAX_CHARS = 400;
const MAX_BODY_BYTES = 4096;

/** 見えない字と、字の向きを変える印。画面（game.js の lnClean）が先に取り除いているので、入っていれば画面から来た物ではない */
// eslint-disable-next-line no-control-regex
const HIDDEN = /[\u0000-\u001F\u007F\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/;
/** 住所（URL）・メール・アカウント名・電話番号のような物。連絡先を預からないために断る */
const CONTACT = /https?:|www\.|\.(?:com|net|jp|me|gg|ly|org)\b|@[a-z0-9_.-]{2,}|\d(?:[-\s().]*\d){8,}/i;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
const refuse = (reason: string, status: number) => json({ ok: false, reason }, status);

export async function onRequest(context: {
  request: Request;
  env: Env;
  waitUntil(p: Promise<unknown>): void;
}): Promise<Response> {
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
  if (!line || line !== line.trim() || HIDDEN.test(line) || Array.from(line).length > MAX_CHARS) return refuse("bad_request", 400);
  if (CONTACT.test(line.normalize("NFKC"))) return refuse("contact", 400);

  if (!PROD_HOSTS.has(url.hostname)) return refuse("preview", 403);
  if (!env.VITE_SUPABASE_URL || !env.SUPABASE_SECRET_KEY || !env.TURNSTILE_SECRET) {
    console.error("oshiten-line: env missing");
    return refuse("server", 500);
  }

  const rest = `${env.VITE_SUPABASE_URL}/rest/v1`;
  const headers = {
    apikey: env.SUPABASE_SECRET_KEY,
    Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`,
    "Content-Type": "application/json",
    Prefer: "return=minimal",
  };

  const ip = reporterKey(request.headers.get("CF-Connecting-IP") ?? "");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${ENDPOINT}:${ip}:${env.TURNSTILE_SECRET}`));
  const ipHash = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const since = encodeURIComponent(new Date(Date.now() - 60 * 60 * 1000).toISOString());

  try {
    // 連投よけ。調べられない時は断る（棚が使えないなら、保存もできない見込みなので）
    const seen = await fetch(
      `${rest}/rate_limit_log?select=id&endpoint=eq.${ENDPOINT}&ip_hash=eq.${ipHash}&created_at=gt.${since}&limit=${PER_IP_PER_HOUR}`,
      { headers },
    );
    if (!seen.ok) {
      console.error("oshiten-line: rate check failed", seen.status);
      return refuse("server", 503);
    }
    if (((await seen.json()) as unknown[]).length >= PER_IP_PER_HOUR) return refuse("too_many", 429);

    const saved = await fetch(`${rest}/oshiten_lines`, {
      method: "POST",
      headers,
      body: JSON.stringify({ line, reply, lang }),
    });
    // 409＝同じ文がもうある。預かれているので、送れた時と同じに返す
    if (!saved.ok && saved.status !== 409) {
      const why = await saved.text();
      console.error("oshiten-line: insert failed", saved.status);
      return why.includes("daily limit") ? refuse("too_many", 429) : refuse("server", 503);
    }
  } catch (e) {
    console.error("oshiten-line: threw", String(e));
    return refuse("server", 503);
  }

  context.waitUntil(
    logBackground(
      ENDPOINT,
      fetch(`${rest}/rate_limit_log`, { method: "POST", headers, body: JSON.stringify({ ip_hash: ipHash, endpoint: ENDPOINT }) }),
      fetch(`${rest}/rate_limit_log?endpoint=eq.${ENDPOINT}&created_at=lt.${since}`, { method: "DELETE", headers }),
    ),
  );
  return json({ ok: true });
}
