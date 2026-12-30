// サイトマップ（/sitemap）。今あるページへのリンクだけを並べる。
// 見た目は、器と題・戻るリンクがお知らせのページの定義（src/pages/news/style.ts）、見出しと札がトップの道具の並び（TopPage.tsx の ToolRow）に合わせてある。
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { s } from "./news/style";

/** reload は、ページごと読み直して開く物。/youtube は広告を読み込まない写しを返すので、ほかの画面の読み込みを持ち込まない（functions/_shared/stripAds.ts。張り方は AboutPage.tsx と同じ）。
 *  outside は、React の外の静的なページ（推し転） */
type Item = { to: string; label: string; reload?: boolean; outside?: boolean };

// 並びはトップと同じ順
const SECTIONS: { title: string; items: Item[] }[] = [
  {
    title: "Tools",
    items: [
      { to: "/fc-ticket", label: "FC 締切リマインダー" },
      { to: "/youtube", label: "HELLO! VIDEO", reload: true },
      { to: "/the-ballad", label: "The Balladデータベース" },
      { to: "/hi-tension", label: "ハイ！テンション" },
      { to: "/arigato-beat", label: "ありがとビート" },
      { to: "/hai-to-diamond", label: "灰toダイヤモンド" },
      { to: "/crossword", label: "クロスワード" },
      { to: "/oshiten/", label: "推し転", outside: true },
    ],
  },
  {
    // 字は各説明ページの見出し（h1）と同じ
    title: "About",
    items: [
      { to: "/youtube/about", label: "HELLO! VIDEO について" },
      { to: "/the-ballad/about", label: "The Balladデータベースについて" },
      { to: "/hi-tension/about", label: "ハイ！テンションについて" },
      { to: "/arigato-beat/about", label: "ありがとビートについて" },
      { to: "/hai-to-diamond/about", label: "灰toダイヤモンドについて" },
      { to: "/crossword/about", label: "クロスワードについて" },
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

// 押せる高さを 44px 以上にする（字の見た目は変えず、上下の余白だけ広げる）
const back: CSSProperties = { ...s.back, padding: "0.8rem 0", margin: "-0.8rem 0 0.8rem" };

const label: CSSProperties = {
  fontSize: "0.6875rem",
  fontWeight: 700,
  textTransform: "uppercase",
  letterSpacing: "0.1em",
  color: "#777",
  margin: "2.4rem 0 0.8rem",
};

const CSS = `
.sitemap-row { display: flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 44px; padding: 0.8rem 1rem; box-sizing: border-box; background: #ffffff; margin-bottom: 2px; text-decoration: none; color: #000; font-size: 1rem; font-weight: 700; letter-spacing: -0.02em; line-height: 1.4; transition: background 0.12s; }
.sitemap-row:hover { background: #f3f4f5; }
.sitemap-arrow { color: #c6c6c6; font-size: 0.875rem; font-weight: 400; }
`;

function Row({ to, label, reload, outside }: Item) {
  const body = <>{label}<span className="sitemap-arrow" aria-hidden="true">→</span></>;
  return outside
    ? <a href={to} className="sitemap-row">{body}</a>
    : <Link to={to} reloadDocument={reload} className="sitemap-row">{body}</Link>;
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
            {items.map((i) => <li key={i.to}><Row {...i} /></li>)}
          </ul>
        </section>
      ))}
    </main></div>
  );
}
