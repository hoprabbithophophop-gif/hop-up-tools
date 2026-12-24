// 店（道具）の中から駅のトップへ帰る口に付ける荷札。駅のお店側が、どの店から帰ってきたかを知るために使う（Hop 2026-12-24）。
// <Link to="/" state={fromShop("/crossword")}> のように渡す。住所の文字と見た目は変わらない。店でないページの住所なら、駅は読み流す

/** path は店の住所（駅の SHOPS の to と同じ物。終わりの / は有っても無くてもよい） */
export const fromShop = (path: string) => ({ fromShop: path });

/** 今の履歴の1件に付いている荷札（react-router は state を history.state.usr に入れる）。無ければ null */
export function shopReturn(): string | null {
  if (typeof window === "undefined") return null;
  const v = window.history.state?.usr?.fromShop;
  return typeof v === "string" ? v.replace(/\/$/, "") : null;
}
