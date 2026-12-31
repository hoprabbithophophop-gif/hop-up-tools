import { Link } from "react-router-dom";
import { s as base } from "./news/style";

// 見た目はお知らせのページ（src/pages/news/style.ts）と同じ定義を使う。
// 以前の桃色から紫への渡しは作り替える前の配色なのでやめた（DESIGN.md に揃える・Hop 2026-09-28）
const s = {
  ...base,
  updated: { ...base.meta, marginBottom: "2rem" } as React.CSSProperties,
  ul: {
    paddingLeft: "1.25rem",
    marginBottom: "0.75rem",
  } as React.CSSProperties,
  // 線は引かず、地の灰色の上に白い面を置くだけで区切る（DESIGN.md の線を使わない決まり）
  warning: {
    background: "#ffffff",
    padding: "0.75rem 0.9rem",
    margin: "0 0 1.5rem",
    fontSize: "0.85rem",
    lineHeight: 1.7,
    color: "#191c1d",
    overflowWrap: "anywhere",
  } as React.CSSProperties,
};

export default function TermsPage() {
  return (
    <div style={{ background: "#f8f9fa", minHeight: "100vh" }}><div style={s.wrap}>
      <Link to="/" style={s.back}>← ホームに戻る</Link>
      <div style={s.header}>利用規約</div>
      <div style={s.updated}>最終更新日: 2026年12月31日</div>

      <div style={s.warning}>
        本サービスは<strong>非公式のファンツール</strong>です。株式会社アップフロントグループ、ハロー！プロジェクト、Hello! Projectオフィシャルファンクラブ（UPFC、株式会社アップフロントインターナショナル）、e-LineUP!Mallとは一切関係ありません。
      </div>

      <p style={s.p}>
        hop-up-tools（以下「本サービス」）をご利用になる前に、以下の利用規約をよくお読みください。
        本サービスをご利用になった場合、本規約およびプライバシーポリシーに同意したものとみなします。また、本サービスは YouTube API サービスを利用しているため、本サービスをご利用になった場合、YouTube 利用規約（<a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" style={s.link}>https://www.youtube.com/t/terms</a>）に従うことにも同意したものとみなします。
      </p>

      <h2 style={s.h2}>1. サービスの性質</h2>
      <p style={s.p}>
        本サービスは、Hello! Project のファンが個人利用を目的として作成した非公式のツールです。
        アーティスト・グループ名、公演名等の情報は事実情報として引用しており、各権利者への帰属を主張するものではありません。
      </p>

      <h2 style={s.h2}>2. 情報の正確性・最新性について</h2>
      <p style={s.p}>
        本サービスに表示される公演・締切・放送・発売・ブログの更新等の情報は、UPFC（<a href="https://www.upfc.jp/helloproject/" target="_blank" rel="noopener noreferrer" style={s.link}>https://www.upfc.jp/helloproject/</a>）、ハロー！プロジェクトの公式サイト（<a href="https://helloproject.com/" target="_blank" rel="noopener noreferrer" style={s.link}>https://helloproject.com/</a>）、アメーバブログの公開ページおよび更新通知から自動取得したものです。動画情報は YouTube（YouTube API サービス）から自動取得しています。動画をグループ別に分類するためのメンバー名は、運営者が登録しています。
      </p>
      <ul style={s.ul}>
        <li>情報の正確性・完全性・最新性を保証しません。</li>
        <li>データ取得のタイミングにより、実際の締切と差異が生じる場合があります。</li>
        <li>チケット申込・入金の期限は、必ず公式サービスでご確認ください。</li>
      </ul>

      <h2 style={s.h2}>3. 免責事項</h2>
      <p style={s.p}>
        本サービスは、利用者ご自身の責任においてご利用ください。本サービスの利用によって生じたいかなる損害（チケット申込の機会損失・入金遅延等を含む）についても、運営者は一切の責任を負いません。
      </p>

      <h2 style={s.h2}>4. 禁止事項</h2>
      <ul style={s.ul}>
        <li>本サービスを通じて取得した情報の商業利用（9.に定める推し転の配信・動画を除きます）</li>
        <li>本サービスへの不正アクセス・過度な負荷をかける行為</li>
        <li>ランキングの記録を不正な手段で操作する行為</li>
        <li>法令または公序良俗に反する利用</li>
        <li>その他、運営者が不適切と判断する行為</li>
      </ul>
      <p style={s.p}>
        プレイリスト名、クロスワードの問題（題名・カギ・ヒント等）、ランキングの名前、不具合報告およびお問い合わせの内容など、利用者が入力・共有した内容に、差別・性的・暴力的な表現、誹謗中傷、違法行為の示唆、他者の権利を侵害する内容が含まれる場合、運営者はその内容の削除や共有の停止を行うことがあります。
        クロスワードの問題とランキングの名前は、通報が一定数に達すると自動的に非表示になります。
        利用者が作成・投稿した内容に関する責任は、当該内容を作成した利用者が負うものとします。
        ランキングの名前は公開されます。本名や連絡先は入力しないでください。
        作成者は、合言葉を使用して問題を削除できます。まだ遊ばれていない問題は、組み直すことができます。遊ばれた後の問題については、ヒントのみ差し替えることができます。合言葉を紛失した場合は、<Link to="/#contact" style={s.link}>お問い合わせ</Link>フォームからご連絡ください。
      </p>

      <h2 style={s.h2}>5. サービスの変更・終了</h2>
      <p style={s.p}>
        運営者は、予告なく本サービスの内容を変更し、または本サービスを停止・終了する場合があります。
        第三者サービス（UPFC等）の仕様変更により、機能が正常に動作しなくなる可能性があります。
      </p>

      <h2 style={s.h2}>6. 著作権・知的財産権</h2>
      <p style={s.p}>
        本サービスのコード・デザインの著作権は運営者に帰属します。
        ハロー！プロジェクトおよび各アーティストに関する権利は、それぞれの権利者に帰属します。
        本サービスは公式の許諾を受けておらず、公式コンテンツ（画像・文章等）の無断転載は行っていません。
        楽曲・映像の権利者からお申し出があった場合は、該当するツールの公開を直ちに停止します。掲載している情報の権利者からお申し出があった場合は、確認のうえ、該当する情報の表示を速やかに停止します。お申し出は<Link to="/#contact" style={s.link}>「お問い合わせ」</Link>からご連絡ください。
        作成された問題の著作権は作成者に帰属します。作成者は運営者に対し、本サービスでの保存・表示・一覧への掲載・シェア画像の作成と、表示のための形式の調整（ひらがなをカタカナに、小さい文字を大きい文字に統一する等）を無償で行うことを許諾するものとします。
      </p>

      <h2 style={s.h2}>7. 準拠法・管轄</h2>
      <p style={s.p}>
        本規約は日本法に準拠します。本サービスに関する紛争は、東京地方裁判所を第一審の専属的合意管轄裁判所とします。
      </p>

      <h2 style={s.h2}>8. 支援について</h2>
      <p style={s.p}>
        本サービスは無料でご利用いただけます。外部サービス（OFUSE等）を通じた任意の支援を受け付けていますが、支援は完全に任意であり、支援の有無によって機能や内容に差は生じません。お受けした支援に対する返金・特典の提供は行いません。
      </p>

      <h2 style={s.h2}>9. 推し転の配信や動画での紹介</h2>
      <ul style={s.ul}>
        <li>推し転のゲーム配信・実況は、自由に行っていただけます。事前のご連絡は不要です。</li>
        <li>推し転の配信の録画や、切り抜き動画の投稿も可能です。</li>
        <li>広告や投げ銭などで収益化している配信・動画も対象に含みます。</li>
        <li>配信や動画をお知らせいただいた場合は、拝見します。ご連絡は<Link to="/#contact" style={s.link}>「お問い合わせ」</Link>からお願いします。</li>
        <li>ゲーム本体を別の場所に再掲載すること、および再配布することはご遠慮ください。</li>
      </ul>

      <h2 style={s.h2}>10. お問い合わせ</h2>
      <p style={s.p}>
        本規約に関するお問い合わせは、トップページの<Link to="/#contact" style={s.link}>「お問い合わせ」</Link>フォームからお願いします。
      </p>
    </div></div>
  );
}
