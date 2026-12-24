/**
 * Cloudflare Pages Function: POST /api/oshiten-count
 *
 * 推し転の「結果ページが出た」「共有や保存のボタンが押された」「このツールを応援する が押された」を、日ごとに数える受付係（Hop 決定 2026-11-28）。
 * 画面は何人かに1人の割合でしか合図を送らない（割合は画面側の CNT_RATE。受付係の1日の枠を使い切らないため）。
 * 残すのは「日付・何が・割合・回数」だけ。接続元も端末の印も残さない。
 *
 * 本文: { e: 数える物の名前, r: 何人に1人の割合か }
 *   細かい物はまとめて { m: { 名前: 回数, … }, r } で届く（Hop 決定 2026-12-25）。名前は _shared/oshitenCountNames.ts にある物だけを数える
 * 訳がおかしい所の知らせも、同じ棚に「t＋言葉＋_＋行の印」の名前で数える（下の isTrFlag）。
 * 返事は、数えた時も数えなかった時も 204（中身なし）。POST 以外は 405、壊れた本文は 400、大きすぎる本文は 413。
 * 画面は返事を待たないし、数えに失敗しても遊びは止めない。
 *
 * 数えるのは本番の住所に届いた合図だけ。確認用URLの受付係も本番と同じ棚に書けてしまうので、
 * 受付係が自分の住所を見て、本番でなければ何もせずに返す（数が混ざらないように）。
 */

import { readJsonLimited } from "../_shared/bodyLimit";
import { logBackground } from "../_shared/background";
import { OLD_HOST, SITE_HOST } from "../_shared/siteUrl";
import { OSHITEN_BATCH_NAMES } from "../_shared/oshitenCountNames";
import { OSHITEN_TR_IDS, OSHITEN_TR_LANGS } from "../_shared/oshitenTrIds";

interface Env {
  VITE_SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
}

/** 正式な住所と古い住所。どちらに届いた合図も同じ棚で数える */
const PROD_HOSTS = new Set([SITE_HOST, OLD_HOST]);
/** 数える物。絞る時はここから行を消す（画面が送ってきても数えなくなる） */
// line・slow・calm・num＝結果の画面まで来た回のうち、設定をふつうから変えていた回（ひとこと入り／剥がしを下げた／動きを下げた／人数が300以外）。
// 変えていたかどうかだけを数える。ひとことの中身や設定の数字は受け取らない
// open・start・tut・half＝どこでやめたかを見る節目（開いた／始まった／練習を終えた／列の半分。Hop 2026-12-02）
const EVENTS = new Set(["open", "start", "tut", "half", "result", "share", "save", "x", "ofuse", "line", "slow", "calm", "num",
  // 練習のどの段まで進んだか（手を振る・笑顔・聞く・ノリ・個別）と、点を10点ごとに分けた物（Hop 2026-12-25）
  "tut1", "tut2", "tut3", "tut4", "tut5"]);
/** 受け取る割合。決まった値だけにする（外から割合を変えて送られても、棚の行が増えないように。棚の check と同じ並び） */
const RATES = new Set([1, 10, 100, 1000, 10000]);
const MAX_BODY_BYTES = 1200;
/** まとめて送られた物の上限。1つの名前は1回の遊びで話しかけてくる人数を超えない（500枚で70人ほど） */
const MAX_ITEMS = 50;
const MAX_EACH = 100;

/**
 * 訳がおかしい所を知らせる（訳の言葉の時だけ画面に出る）。名前は「t＋言葉＋_＋行の印」（例 tko_1x2y3z）。くじ無しなので割合は1だけ。
 * 数えるのは、決まった言葉と、訳の表にある行の印だけ（scripts/oshiten-tr-ids.mjs が作る一覧）。外から好きな名前を送られても、棚の行は増えない。
 * 残るのは「どの言葉のどの行が何回押されたか」だけで、文や名前や接続元は受け取らない。
 */
const isTrFlag = (event: string, rate: number): boolean => {
  const m = /^t([a-z]{2,5})_([0-9a-z]{1,7})$/.exec(event);
  return rate === 1 && !!m && OSHITEN_TR_LANGS.has(m[1]) && OSHITEN_TR_IDS.has(m[2]);
};

/** まとめて届いた物から、数えてよい名前と回数だけを取り出す。1つも無ければ null */
function readBatch(m: unknown): Record<string, number> | null {
  if (!m || typeof m !== "object" || Array.isArray(m)) return null;
  const all = Object.entries(m);
  if (all.length > MAX_ITEMS) return null;
  const ok = all.filter(([k, v]) => OSHITEN_BATCH_NAMES.has(k) && Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAX_EACH);
  return ok.length ? (Object.fromEntries(ok) as Record<string, number>) : null;
}

const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function onRequest(context: {
  request: Request;
  env: Env;
  waitUntil(p: Promise<unknown>): void;
}): Promise<Response> {
  const { request, env } = context;
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });

  const read = await readJsonLimited(request, MAX_BODY_BYTES);
  if (read.response) return read.response;
  const body = read.value as { e?: unknown; r?: unknown; m?: unknown } | null;
  const event = body && typeof body.e === "string" ? body.e : "";
  const rate = body && typeof body.r === "number" ? body.r : 0;
  const batch = RATES.has(rate) ? readBatch(body?.m) : null;
  const single = (EVENTS.has(event) || /^p_/.test(event) && OSHITEN_BATCH_NAMES.has(event)) && RATES.has(rate);
  if (!batch && !single && !isTrFlag(event, rate)) return done();

  if (!PROD_HOSTS.has(new URL(request.url).hostname)) return done();
  if (!env.VITE_SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return done();

  context.waitUntil(
    logBackground(
      "oshiten-count",
      fetch(`${env.VITE_SUPABASE_URL}/rest/v1/rpc/${batch ? "oshiten_count_add_many" : "oshiten_count_add"}`, {
        method: "POST",
        headers: {
          apikey: env.SUPABASE_SECRET_KEY,
          Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(batch ? { p_items: batch, p_rate: rate } : { p_event: event, p_rate: rate }),
      }),
    ),
  );
  return done();
}
