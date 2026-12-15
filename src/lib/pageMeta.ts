// ページごとの題名。元は src/data/page-meta.json の1か所（最初に届く題名・説明文・正式な住所の印は、組み立ての時に scripts/prerender/apply.mjs が同じ表から入れる）。
import meta from "../data/page-meta.json";

const pages: Record<string, { title: string }> = meta.pages;
const sameAs: Record<string, string> = meta.sameAs;

/** その住所の題名。表に無い住所は、道具の中の画面（問題・作る・振り練習など）なら親の道具の題名、それ以外はサイト全体の題名 */
export function titleFor(pathname: string): string {
  const p = pathname.replace(/\/+$/, "") || "/";
  const own = sameAs[p] ?? p;
  const key = Object.prototype.hasOwnProperty.call(pages, own) ? own : meta.tools.find((t) => p.startsWith(`${t}/`));
  return (key ? pages[key] : meta.default).title;
}
