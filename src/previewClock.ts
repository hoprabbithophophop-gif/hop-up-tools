// 【見るための枝 feature/kiyono-bd-preview だけの仕掛け。本線にも feature/kiyono-bd にも混ぜない】
// 端末の時計をいじらずに、清野桃々姫さんのバースデー回（12/22 0:00〜）の見え方を確かめるための版。
// 1) ページの時計を「2026-12-22 0:00:30（日本時間）」から進むようにずらす（開いた瞬間がその時刻）。
// 2) 本番の倉庫へ書き込む送信（保存の受付・記録の書き込み・閉じる瞬間の送信）は、外へ出さずに「成功した」返事を返す。
//    読み取り（ほかの人の盛り上がり等）はそのまま本物を読む。
// 3) いっしょに遊んでいる人の部屋（リアルタイム）は、本物とは別の部屋名にしてある（useHiTensionRealtime.ts）。
const TARGET = Date.parse("2026-12-22T00:00:30+09:00");
const RealDate = Date;
const SHIFT = TARGET - RealDate.now();

// deno-lint-ignore no-explicit-any
const Shifted: any = function (this: unknown, ...args: unknown[]) {
  if (!(this instanceof Shifted)) return new RealDate(RealDate.now() + SHIFT).toString();
  // @ts-expect-error 引数はそのまま渡す
  return args.length === 0 ? new RealDate(RealDate.now() + SHIFT) : new RealDate(...args);
};
Shifted.prototype = RealDate.prototype;
Shifted.now = () => RealDate.now() + SHIFT;
Shifted.parse = RealDate.parse;
Shifted.UTC = RealDate.UTC;
(globalThis as unknown as { Date: unknown }).Date = Shifted;

// 読むだけのデータベースの関数（ここに無い関数は止める）
const READ_RPC = /\/rest\/v1\/rpc\/(hi_heatmap|hi_diamond_replay|crossword_is_hidden)(\?|$)/;
const realFetch = globalThis.fetch.bind(globalThis);
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const write = method !== "GET" && method !== "HEAD";
  if (/\/rest\/v1\/rpc\/get_server_time/.test(url)) return json(RealDate.now() + SHIFT);
  if (write && /\/functions\/v1\//.test(url)) {
    console.info("[見るための版] 送信を止めた:", url);
    return json({ ok: true, inserted: 1 });
  }
  if (write && /\/rest\/v1\//.test(url) && !READ_RPC.test(url)) {
    console.info("[見るための版] 書き込みを止めた:", url);
    return new Response(null, { status: 201 });
  }
  if (write && /^\/api\/|\/\/[^/]+\/api\//.test(url)) {
    console.info("[見るための版] 送信を止めた:", url);
    return json({ ok: true });
  }
  return realFetch(input, init);
};
if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
  navigator.sendBeacon = () => true;
}

export {};
