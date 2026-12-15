// ページごとの題名。元は src/data/page-meta.json の1か所（最初に届く題名・説明文・正式な住所の印は、組み立ての時に scripts/prerender/apply.mjs が同じ表から入れる）。
import meta from "../data/page-meta.json";

const pages: Record<string, { title: string }> = meta.pages;
const sameAs: Record<string, string> = meta.sameAs;

/** その住所の題名。表に無い住所は、サイト全体の題名 */
export function titleFor(pathname: string): string {
  const p = pathname.replace(/\/+$/, "") || "/";
  // シェアのリンクに乗る色と構図の札つきの住所（/hai-to-diamond/<色>/<構図>）は、同じページ
  const key = /^\/hai-to-diamond\/[^/]+\/[^/]+$/.test(p) ? "/hai-to-diamond" : sameAs[p] ?? p;
  return (Object.prototype.hasOwnProperty.call(pages, key) ? pages[key] : meta.default).title;
}
