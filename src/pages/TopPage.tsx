import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import HandIcon from "./hi-tension/components/HandIcon";
import FaIcon from "./hi-tension/components/FaIcon";
import { faBullhorn, faGem } from "@fortawesome/free-solid-svg-icons";
import ContactModal from "@/components/ContactModal";
import NewsNoticeLink from "@/components/NewsNoticeLink";
import IconCredit from "@/components/IconCredit";

const TOOLS: { to: string; num: string; section: string; title: string; desc: string; wip?: boolean }[] = [
  {
    to:      "/fc-ticket",
    num:     "01",
    section: "FC TICKET",
    title:   "FC 締切リマインダー",
    desc:    "申込・入金締切をカレンダーに追加",
  },
  {
    to:      "/youtube",
    num:     "02",
    section: "YOUTUBE",
    title:   "HELLO! VIDEO",
    desc:    "公式 MV・ライブ・バラエティを検索",
  },
  {
    to:      "/the-ballad",
    num:     "03",
    section: "THE BALLAD",
    title:   "The Balladデータベース",
    desc:    "2020 The Ballad 公演の歌唱曲・歌唱者・公式映像を検索",
  },
];

// 説明のページへの入口。文は、説明のページの見出し（src/components/AboutPage.tsx）と同じ表記にする。
const ABOUTS: { to: string; label: string }[] = [
  { to: "/youtube/about",         label: "HELLO! VIDEO について" },
  { to: "/the-ballad/about",      label: "The Balladデータベースについて" },
  { to: "/hi-tension/about",      label: "ハイ！テンションについて" },
  { to: "/arigato-beat/about",    label: "ありがとビートについて" },
  { to: "/hai-to-diamond/about",  label: "灰toダイヤモンドについて" },
  { to: "/crossword/about",       label: "クロスワードについて" },
];

// クロスワードの中で使っているパズル（extension）と、お見送り会で一番する手を振る形（waving_hand）。
// どちらも Material Symbols。上の段の Font Awesome と同じ塗りの重さに見えるよう、塗りつぶしの形で出す
// Material Symbols は形の周りに余白があるので、上の段と同じ大きさに見えるよう一回り大きくし、はみ出した分を外の余白で戻す
const symbolStyle = { fontSize: 43, margin: "-3.5px", color: "#191c1d", fontVariationSettings: "'FILL' 1, 'wght' 400, 'GRAD' 0, 'opsz' 24" } as const;

const CONTACT_HASH = "#contact";

export default function TopPage() {
  const [contactOpen, setContactOpen] = useState(false);
  useEffect(() => { document.title = "hop-up-tools"; }, []);
  // 規約・プライバシーポリシー・道具の画面の案内の「お問い合わせ」は /#contact へ来る。その印があれば、お問い合わせの小窓を開いておく
  const { hash } = useLocation();
  useEffect(() => { if (hash === CONTACT_HASH) setContactOpen(true); }, [hash]);
  // 閉じたら住所の印も消す（読み込み直した時に、また開かないようにする）
  const closeContact = () => {
    setContactOpen(false);
    if (window.location.hash === CONTACT_HASH) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  };

  return (
    <div style={{ background: "#f8f9fa", minHeight: "100vh", fontFamily: "Inter, 'Noto Sans JP', sans-serif", color: "#191c1d" }}>

      {/* ヘッダー */}
      <header style={{ padding: "3rem 2rem 2.4rem" }}>
        <p style={{ fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "#777", margin: "0 0 0.5rem" }}>
          Fan Tools
        </p>
        <h1 style={{ fontSize: "3.5rem", fontWeight: 700, letterSpacing: "-0.04em", lineHeight: 1, color: "#000", margin: 0 }}>
          HOP-UP<br />TOOLS
        </h1>
        <p style={{ fontSize: "0.875rem", color: "#585f6c", margin: "1rem 0 0", lineHeight: 1.4 }}>
          Hello! Project ファン向けツール集
        </p>
        {/* お知らせ。下の並びの「お知らせ」は小さくて見落とされるので、
            出したい記事がある間はここにも出す */}
        <NewsNoticeLink />
      </header>

      {/* ツールリスト */}
      <main style={{ maxWidth: 640 }}>
        <p style={{ padding: "0 2rem", fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "#777", margin: "0 0 0.8rem" }}>
          Tools
        </p>

        {TOOLS.map((t) =>
          t.wip ? (
            <div key={t.to} style={{ opacity: 0.4, cursor: "not-allowed" }}>
              <ToolRow {...t} wip />
            </div>
          ) : (
            <Link key={t.to} to={t.to} style={{ display: "block", textDecoration: "none", color: "inherit" }}>
              <ToolRow {...t} />
            </Link>
          )
        )}
      </main>

      {/* 遊ぶ物のアイコン。5つを横一列にすると390pxで左右の余白が無くなるので、クロスワードから2行目にする（Hop 決定 2026-11-27） */}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: "1.5rem", rowGap: "0.4rem", padding: "1.6rem 0 0.4rem" }}>
        <Link
          to="/hi-tension"
          aria-label="ハイ！テンション Practice"
          style={{ display: "inline-flex", padding: "0.8rem", textDecoration: "none" }}
        >
          <HandIcon size={36} color="#191c1d" />
        </Link>
        <Link
          to="/arigato-beat"
          aria-label="ありがとビート"
          style={{ display: "inline-flex", padding: "0.8rem", textDecoration: "none" }}
        >
          <FaIcon icon={faBullhorn} size={36} color="#191c1d" />
        </Link>
        <Link
          to="/hai-to-diamond"
          aria-label="灰toダイヤモンド"
          style={{ display: "inline-flex", padding: "0.8rem", textDecoration: "none" }}
        >
          <FaIcon icon={faGem} size={36} color="#191c1d" />
        </Link>
        <div style={{ flexBasis: "100%", height: 0 }} aria-hidden="true" />
        <Link
          to="/crossword"
          aria-label="クロスワード"
          style={{ display: "inline-flex", padding: "0.8rem", textDecoration: "none" }}
        >
          <span aria-hidden="true" className="material-symbols-outlined leading-none" style={symbolStyle}>extension</span>
        </Link>
        {/* 推し転は React の外の静的なページなので、Link でなく a で開く */}
        <a
          href="/oshiten/"
          aria-label="推しに転生（一時的）したので、ヲタク知識でお見送り会300枚を乗り切る"
          style={{ display: "inline-flex", padding: "0.8rem", textDecoration: "none" }}
        >
          <span aria-hidden="true" className="material-symbols-outlined leading-none" style={symbolStyle}>waving_hand</span>
        </a>
      </div>

      {/* 説明のページへの入口。押せる高さは1行 44px */}
      <section style={{ padding: "1.6rem 2rem 0" }}>
        <p style={{ fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "#777", margin: "0 0 0.3rem" }}>
          About
        </p>
        {ABOUTS.map((a) => (
          <div key={a.to}>
            <Link to={a.to} style={{ display: "inline-flex", alignItems: "center", minHeight: 44, fontSize: "0.8125rem", color: "#585f6c", textDecoration: "underline", textUnderlineOffset: "0.2rem" }}>
              {a.label}
            </Link>
          </div>
        ))}
      </section>

      {/* フッター */}
      <footer style={{ padding: "3rem 2rem", marginTop: "3rem", borderTop: "1px solid rgba(198,198,198,0.2)" }}>
        <p style={{ fontSize: "0.625rem", color: "#c6c6c6", margin: "0 0 1rem" }}>
          非公式のファンツールです。株式会社アップフロントグループとは関係がありません。
        </p>
        {/* 「お知らせ」が増えて4つになり、390pxでは横一列に収まらなくなった。
            間隔を詰めた上で、入らない時は折り返して次の行へ回す */}
        <div style={{ display: "flex", flexWrap: "wrap", columnGap: "1.1rem", rowGap: "0.5rem" }}>
          <Link to="/news"        style={{ color: "#777", textDecoration: "none", fontSize: "0.6875rem" }}>お知らせ</Link>
          <Link to="/privacy"     style={{ color: "#777", textDecoration: "none", fontSize: "0.6875rem" }}>プライバシーポリシー</Link>
          <Link to="/terms"       style={{ color: "#777", textDecoration: "none", fontSize: "0.6875rem" }}>利用規約</Link>
          <button onClick={() => setContactOpen(true)}
             style={{ background: "transparent", border: "none", padding: 0, fontFamily: "inherit", cursor: "pointer", color: "#777", fontSize: "0.6875rem" }}>お問い合わせ</button>
        </div>
        <p style={{ fontSize: "0.625rem", color: "#c6c6c6", margin: "1.2rem 0 0" }}>
          <IconCredit label="Icons" material />
        </p>
      </footer>

      {contactOpen && <ContactModal onClose={closeContact} />}
    </div>
  );
}

function ToolRow({ num, section, title, desc, wip }: { num: string; section: string; title: string; desc: string; wip?: boolean }) {
  return (
    <div
      className="group"
      style={{
        display: "grid",
        gridTemplateColumns: "2.8rem 1fr 1.5rem",
        gap: "0 1rem",
        padding: "1.4rem 2rem",
        background: "#ffffff",
        marginBottom: 2,
        cursor: "pointer",
        transition: "background 0.12s",
      }}
      // Tailwind group-hover は Link 親に付けられないので CSS-in-JS で代替
      onMouseEnter={(e) => { if (!wip) e.currentTarget.style.background = "#f3f4f5"; }}
      onMouseLeave={(e) => { if (!wip) e.currentTarget.style.background = "#ffffff"; }}
    >
      {/* インデックス番号 */}
      <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#c6c6c6", paddingTop: "0.15rem", letterSpacing: "0.05em" }}>
        {num}
      </div>

      {/* テキスト */}
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <p style={{ fontSize: "0.6875rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "#777", margin: 0 }}>
            {section}
          </p>
          {wip && (
            <span style={{ fontSize: "0.5625rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "#777", border: "1px solid #c6c6c6", padding: "0 0.3rem", lineHeight: "1.6" }}>
              準備中
            </span>
          )}
        </div>
        <p style={{ fontSize: "1rem", fontWeight: 700, letterSpacing: "-0.02em", margin: "0.2rem 0 0.3rem", color: "#000" }}>
          {title}
        </p>
        <p style={{ fontSize: "0.75rem", color: "#585f6c", margin: 0, lineHeight: 1.4 }}>
          {desc}
        </p>
      </div>

      {/* 矢印 */}
      <div style={{ display: "flex", alignItems: "center", color: "#c6c6c6", fontSize: "0.875rem" }}>
        →
      </div>
    </div>
  );
}
