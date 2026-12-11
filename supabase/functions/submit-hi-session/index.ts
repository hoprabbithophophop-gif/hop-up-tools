import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// 受け入れる動画ID。ハイ！テンション3本 + 大坪さん回の差し替え動画 + 灰toダイヤモンド💎(ImXkCr22kCU=Promotion Edit・2026-09-06追加 / _56xLKRcVYM=YOKOOOOOHAMA ARENA Live Edit.・2026-09-07追加)
const VALID_VIDEO_IDS = new Set(["mn1wkO0Ysbw", "WU-IF-cLPCY", "ZLs8GVsbEgY", "Jp0gynDq-5w", "ImXkCr22kCU", "_56xLKRcVYM"]);
// 現役12人 + 灰toダイヤモンド💎のMVに映る卒業メンバー shimakura / yamazaki（2026-09-07追加。DBの札 hi_sessions_member_id_check と対）
const VALID_MEMBER_IDS = new Set([
  "nishida", "eguchi", "takase", "maeda", "okamura",
  "kiyono", "hirai", "kobayashi", "satoyoshi",
  "kojima", "otsubo", "sugiyama",
  "shimakura", "yamazaki",
]);
// スペシャル回（お祝い等）のキーは、名簿で照らさず形だけ見る（2026-12-11 変更）。
// 前は回ごとに名簿へ足す作りで、平井さん回（hirai_bd_2026）を足し忘れ、遊んでくれた人の記録を断っていた。
// 英小文字・数字・下線だけ・64字以内なら通す。画面側（events.ts）に回を足すだけで保存できる。
const EVENT_KEY_PATTERN = /^[a-z0-9_]{1,64}$/;
const MAX_TIMESTAMPS_LEN = 5000;
const MAX_TIMESTAMP_VALUE = 600;
// 1回の送信で受ける色（メンバー）の数の上限。灰toダイヤモンド💎は曲中に色を替えられるので、色ごとの記録をまとめて1件で送る（2026-09-07）
const MAX_SESSIONS_PER_REQUEST = 20;
const RATE_LIMIT_PER_MIN = 10;
const ENDPOINT_NAME = "submit-hi-session";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info",
};

// IP は秘密の値（サービス用の鍵）を混ぜてから変換する。混ぜないと IPv4 の全件を試せば元に戻せてしまう（2026-09-28）
async function hashIp(ip: string, secret: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${ENDPOINT_NAME}:${ip}:${secret}`));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function jsonResp(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
    },
  });
}

/** 1色ぶんの記録（member_id と押した時刻）の検査。問題があればエラー名を返す */
function validateEntry(entry: { member_id?: unknown; timestamps?: unknown }): string | null {
  if (typeof entry.member_id !== "string" || !VALID_MEMBER_IDS.has(entry.member_id)) return "invalid_member_id";
  if (!Array.isArray(entry.timestamps)
      || entry.timestamps.length === 0
      || entry.timestamps.length > MAX_TIMESTAMPS_LEN) return "invalid_timestamps_length";
  const ts = entry.timestamps as unknown[];
  if (!ts.every(t => typeof t === "number" && Number.isFinite(t) && t >= 0 && t <= MAX_TIMESTAMP_VALUE)) return "invalid_timestamps_value";
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return jsonResp({ error: "method_not_allowed" }, 405);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonResp({ error: "invalid_json" }, 400);
  }

  const payload = body as {
    video_id?: unknown;
    member_id?: unknown;
    timestamps?: unknown;
    // 複数の色をまとめて送る形（灰toダイヤモンド💎）。member_id / timestamps とどちらか一方
    sessions?: unknown;
    anonymous_session_id?: unknown;
    special_mode?: unknown;
    special_event_key?: unknown;
  };

  if (typeof payload.video_id !== "string" || !VALID_VIDEO_IDS.has(payload.video_id)) {
    return jsonResp({ error: "invalid_video_id" }, 400);
  }
  // 従来の1色の形も、色ごとにまとめた形も、同じ「1色ぶんの記録」の並びに揃えてから検査する
  let entries: { member_id?: unknown; timestamps?: unknown }[];
  if (payload.sessions !== undefined) {
    if (!Array.isArray(payload.sessions) || payload.sessions.length === 0 || payload.sessions.length > MAX_SESSIONS_PER_REQUEST) {
      return jsonResp({ error: "invalid_sessions_length" }, 400);
    }
    entries = payload.sessions as { member_id?: unknown; timestamps?: unknown }[];
    // 同じ色が2回出てきたら送り手の不具合なので断る
    const ids = entries.map(e => e && typeof e === "object" ? e.member_id : undefined);
    if (new Set(ids).size !== ids.length) return jsonResp({ error: "duplicate_member_id" }, 400);
  } else {
    entries = [{ member_id: payload.member_id, timestamps: payload.timestamps }];
  }
  for (const e of entries) {
    if (!e || typeof e !== "object") return jsonResp({ error: "invalid_session_entry" }, 400);
    const err = validateEntry(e);
    if (err) return jsonResp({ error: err }, 400);
  }
  if (typeof payload.anonymous_session_id !== "string"
      || payload.anonymous_session_id.length < 8
      || payload.anonymous_session_id.length > 64) {
    return jsonResp({ error: "invalid_session_id" }, 400);
  }
  // スペシャル回キー：null/未指定=通常練習。指定時は形（英小文字・数字・下線、64字以内）だけ見る。
  let specialEventKey: string | null = null;
  if (payload.special_event_key !== undefined && payload.special_event_key !== null) {
    if (typeof payload.special_event_key !== "string" || !EVENT_KEY_PATTERN.test(payload.special_event_key)) {
      return jsonResp({ error: "invalid_special_event_key" }, 400);
    }
    specialEventKey = payload.special_event_key;
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return jsonResp({ error: "server_misconfigured" }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceKey);

  // クライアント IP を取得(プロキシ経由なので x-forwarded-for を優先)
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || req.headers.get("cf-connecting-ip")
    || "unknown");
  const ipHash = await hashIp(ip, serviceKey);

  // rate limit: 過去1分の IP×endpoint で何件 insert したか（色をまとめた1回の送信は1件と数える）
  const oneMinAgoIso = new Date(Date.now() - 60_000).toISOString();
  const { count, error: countError } = await supabase
    .from("rate_limit_log")
    .select("id", { count: "exact", head: true })
    .eq("ip_hash", ipHash)
    .eq("endpoint", ENDPOINT_NAME)
    .gte("created_at", oneMinAgoIso);

  if (countError) {
    return jsonResp({ error: "rate_check_failed" }, 500);
  }
  if ((count ?? 0) >= RATE_LIMIT_PER_MIN) {
    return jsonResp({ error: "rate_limited" }, 429);
  }

  const { error: logError } = await supabase
    .from("rate_limit_log")
    .insert({ ip_hash: ipHash, endpoint: ENDPOINT_NAME });
  if (logError) {
    return jsonResp({ error: "rate_log_failed" }, 500);
  }

  const rows = entries.map(e => ({
    video_id: payload.video_id as string,
    member_id: e.member_id as string,
    timestamps: e.timestamps as number[],
    anonymous_session_id: payload.anonymous_session_id as string,
    special_mode: payload.special_mode === true,
    special_event_key: specialEventKey,
  }));
  const { error: insertError } = await supabase
    .from("hi_sessions")
    .insert(rows);

  if (insertError) {
    return jsonResp({ error: "insert_failed", detail: insertError.message }, 500);
  }

  return jsonResp({ ok: true, inserted: rows.length });
});
