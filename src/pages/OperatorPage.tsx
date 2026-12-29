import { useEffect, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import ContactModal from "@/components/ContactModal";
import { s } from "./news/style";

// 運営者とお問い合わせのページ（/operator）【仮】。住所・題・文は、確認用ページで Hop が見て決める。
// 住所を /about にしないのは、写しを撮る台本（scripts/prerender/snapshot.mjs）が /about で終わる住所を図入りの説明ページとして扱い、図の置き場（public/about/）とも名前が重なるため。
// 書いてある事の元はプライバシーポリシー・利用規約・お問い合わせの小窓。そちらを変えたら、ここも合わせる。
// 見た目はお知らせ・プライバシーポリシーと同じ定義（src/pages/news/style.ts）を使う。

const SITE_TITLE = "hop-up-tools | ハロプロファン向けツール集";

// 戻るリンクの色と押せる高さは、道具の説明のページ（src/components/AboutPage.tsx）と同じ
const back: CSSProperties = { ...s.back, color: "#585f6c", padding: "11px 0", margin: "-11px 0 calc(1.5rem - 11px)" };
const footLink: CSSProperties = { ...s.link, display: "inline-block", padding: "10px 0" };
// お問い合わせの小窓の中のボタンと同じ形
const button: CSSProperties = {
  display: "block", width: "100%", minHeight: 44, margin: "1.25rem 0 0", padding: "0.8rem",
  background: "#191c1d", color: "#fff", border: "none", borderRadius: 0,
  fontFamily: "inherit", fontSize: "0.875rem", fontWeight: 700, cursor: "pointer",
};

export default function OperatorPage() {
  const [contactOpen, setContactOpen] = useState(false);
  useEffect(() => {
    document.title = "運営者とお問い合わせ | hop-up-tools";
    return () => { document.title = SITE_TITLE; };   // 題名を持たない画面へ移った時に、このページの題名が残らないように
  }, []);

  return (
    <div style={{ background: "#f8f9fa", minHeight: "100vh" }}><main style={{ ...s.wrap, overflowWrap: "anywhere" }}>
      <Link to="/" style={back}>← ホームに戻る</Link>
      <h1 style={{ ...s.header, marginBottom: "1.5rem" }}>運営者とお問い合わせ</h1>

      <p style={s.p}>
        hop-up-tools は、Hello! Project のファンに向けた、無料で使える Web ツール集です。ファンクラブのチケットの申込と入金の締切をカレンダーに追加するツール、公式の MV やライブの動画を検索するツール、曲のコールを練習するツール、クロスワードを作ったり解いたりするツールなどがあります。
      </p>

      <h2 style={s.h2}>運営者</h2>
      <p style={s.p}>運営者は hop_rabbit です。</p>
      <p style={s.p}>
        hop-up-tools は、Hello! Project のファンが作った非公式のツールです。株式会社アップフロントグループ、ハロー！プロジェクト、Hello! Projectオフィシャルファンクラブ（UPFC、株式会社アップフロントインターナショナル）、e-LineUP!Mallとは一切関係ありません。
      </p>

      <h2 style={s.h2}>お問い合わせ</h2>
      <p style={s.p}>
        不具合の報告、ご要望、ご質問は、下のボタンから開くフォームで送れます。うまく動かない時の連絡には、使っている端末と起きた日時も書いてください。
      </p>
      <p style={s.p}>
        返信が必要な場合は、返信先も書いてください。すべてのお問い合わせに返信するとは限りません。
      </p>
      <p style={s.p}>
        送られた内容と、選んだ種類・対象ツールは、サーバーに保存します。返信先はサーバーに保存しません。運営者への通知（Discordを使用）にのみ含まれ、返信の目的にのみ使用します。
      </p>
      <button type="button" onClick={() => setContactOpen(true)} style={button}>お問い合わせを開く</button>

      <h2 style={s.h2}>権利者の方へ</h2>
      <p style={s.p}>
        楽曲・映像の権利者の方からのお申し出も、お問い合わせのフォームで受け付けます。お申し出があった場合は、該当するツールの公開を直ちに停止します。
      </p>

      <h2 style={s.h2}>関連するページ</h2>
      <ul style={{ listStyle: "disc", paddingLeft: "1.25rem", margin: 0 }}>
        <li><Link to="/privacy" style={footLink}>プライバシーポリシー</Link></li>
        <li><Link to="/terms" style={footLink}>利用規約</Link></li>
      </ul>

      {contactOpen && <ContactModal onClose={() => setContactOpen(false)} />}
    </main></div>
  );
}
