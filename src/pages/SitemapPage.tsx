// サイトマップ（/sitemap）。今あるページへのリンクだけを並べる。
// 見た目は、器と題・戻るリンクがお知らせのページの定義（src/pages/news/style.ts）、見出しと札がトップの道具の並び（TopPage.tsx の ToolRow）に合わせてある。
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { s } from "./news/style";

/** reload は、ページごと読み直して開く物。/youtube は広告を読み込まない写しを返すので、ほかの画面の読み込みを持ち込まない（functions/_shared/stripAds.ts。張り方は AboutPage.tsx と同じ）。
 *  outside は、React の外の静的なページ（推し転） */
/** about は、その道具の説明ページ（ある道具だけ）。同じ道具の物を1行にまとめ、札の右に「使い方」の札として並べる（Hop の指摘 2026-12-30） */
type Item = { to: string; label: string; reload?: boolean; outside?: boolean; about?: string };

// 並びはトップと同じ順
const SECTIONS: { title: string; items: Item[] }[] = [
  {
    title: "Tools",
    items: [
      { to: "/fc-ticket", label: "FC 締切リマインダー", about: "/fc-ticket/about" },
      { to: "/youtube", label: "HELLO! VIDEO", reload: true, about: "/youtube/about" },
      { to: "/the-ballad", label: "The Balladデータベース", about: "/the-ballad/about" },
      { to: "/hi-tension", label: "ハイ！テンション", about: "/hi-tension/about" },
      { to: "/arigato-beat", label: "ありがとビート", about: "/arigato-beat/about" },
      { to: "/hai-to-diamond", label: "灰toダイヤモンド", about: "/hai-to-diamond/about" },
      { to: "/crossword", label: "クロスワード", about: "/crossword/about" },
      { to: "/oshiten/", label: "推し転", outside: true, about: "/oshiten/about" },
    ],
  },
  {
    title: "Information",
    items: [
      { to: "/news", label: "お知らせ" },
      { to: "/privacy", label: "プライバシーポリシー" },
      { to: "/terms", label: "利用規約" },
    ],
  },
];

// 薄い字は、地の色との濃さの差が 4.5:1 を超える #585f6c にする（AboutPage.tsx と同じ）
const SUB = "#585f6c";
// 押せる高さを 44px 以上にする（字の見た目は変えず、上下の余白だけ広げる）
const back: CSSProperties = { ...s.back, color: SUB, padding: "0.8rem 0", margin: "-0.8rem 0 0.8rem" };

const label: CSSProperties = {
  fontSize: "0.6875rem",
  fontWeight: 700,
  textTransform: "uppercase",
  letterSpacing: "0.1em",
  color: SUB,
  margin: "2.4rem 0 0.8rem",
};

// 字を大きくして1行に入りきらない時は、札を名前の下の段へ落とす。長い英字の名前が箱を押し広げて右の端がずれないよう、箱は字の長さで広げず、名前と「→」の間も字と一緒には広げない（16px）
const CSS = `
.sitemap-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; overflow-wrap: anywhere; min-height: 44px; padding: 0.8rem 1rem; box-sizing: border-box; background: #ffffff; margin-bottom: 2px; text-decoration: none; color: #000; font-size: 1rem; font-weight: 700; letter-spacing: -0.02em; line-height: 1.4; transition: background 0.12s; }
.sitemap-row:hover, .sitemap-about:hover { background: #f3f4f5; }
.sitemap-row.is-wide { padding-right: calc(1rem + 4.8rem + 2px); }
.sitemap-line { display: flex; flex-wrap: wrap; gap: 2px; margin-bottom: 2px; }
.sitemap-line .sitemap-row { flex: 1 1 9rem; min-width: 0; margin-bottom: 0; }
.sitemap-about { display: flex; align-items: center; justify-content: center; flex: none; width: 4.8rem; min-height: 44px; box-sizing: border-box; background: #ffffff; text-decoration: none; color: ${SUB}; font-size: 0.875rem; font-weight: 700; letter-spacing: 0; transition: background 0.12s; }
.sitemap-arrow { color: #c6c6c6; font-size: 0.875rem; font-weight: 400; }
`;

/** align は、同じまとまりに使い方の札を持つ行がある時に付く。使い方の札の無い行でも「→」の位置をほかの行と揃える */
function Row({ to, label, reload, outside, about, align }: Item & { align?: boolean }) {
  const body = <>{label}<span className="sitemap-arrow" aria-hidden="true">→</span></>;
  const cls = align && !about ? "sitemap-row is-wide" : "sitemap-row";
  const main = outside
    ? <a href={to} className={cls}>{body}</a>
    : <Link to={to} reloadDocument={reload} className={cls}>{body}</Link>;
  if (!about) return main;
  // 見える字は「使い方」だけ。読み上げと、最初に届く本文の写しには、どの道具の使い方かが分かるよう、道具の名前を付けた「◯◯の使い方」を別に渡す（見える字に続けて足すと、間に空きが入って読まれるため）。「使い方」も名前に入れるのは、声で操作する人が見えた字で呼べるようにするため
  return (
    <div className="sitemap-line">
      {main}
      <Link to={about} className="sitemap-about"><span className="sr-only">{`${label}の使い方`}</span><span aria-hidden="true">使い方</span></Link>
    </div>
  );
}

export default function SitemapPage() {
  return (
    <div style={{ background: "#f8f9fa", minHeight: "100vh" }}><main style={s.wrap}>
      <style>{CSS}</style>
      <Link to="/" style={back}>← ホームに戻る</Link>
      <h1 style={s.header}>サイトマップ</h1>

      {SECTIONS.map(({ title, items }) => (
        <section key={title}>
          <h2 style={label}>{title}</h2>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {items.map((i) => <li key={i.to}><Row {...i} align={items.some((x) => x.about)} /></li>)}
          </ul>
        </section>
      ))}
    </main></div>
  );
}
