import { Link } from "react-router-dom";
import AboutPage from "../../components/AboutPage";
import { PlayCountHere } from "../../components/PlayCount";
import { N } from "../../components/Fig";
import { CommentFig, EndFig, EntryFig, PlayFig, SettingsFig } from "./aboutFigures";
import { s } from "../news/style";

// 灰toダイヤモンドの説明のページ（/hai-to-diamond/about）。
// 広告が出るページなので、YouTube から取った動画の題名は書かない（HELLO! VIDEO の説明のページと同じ決まり）
export default function HaiToDiamondAboutPage() {
  return (
    <AboutPage tool="hai-to-diamond" name="灰toダイヤモンド" path="/hai-to-diamond">
      <p style={s.p}>
        灰toダイヤモンドは、ハロプロのグループ BEYOOOOONDS の曲「灰toダイヤモンド」のライブ映像を見ながら、メンバーカラー（メンバーごとに決まっている色）の💎を押して、動画の裏のミラーボールへ飛ばす道具です。前に遊んだ人の💎も、その人が押したのと同じ所で飛んできます。
      </p>

      <h2 style={s.h2}>遊び方</h2>
      <p style={s.p}>
        <N n={1} />動画の再生ボタンを押すと始まります。再生が始まると、画面の下にメンバーカラーの💎が並びます。卒業したメンバーの色もあります。
      </p>
      <EntryFig />
      <PlayCountHere tool="hai-to-diamond" ids={["entry"]} lead="最初の画面からの再生は、" more />
      <p style={s.p}>
        <N n={2} />💎を押すと、その色の💎が1つ飛びます。<N n={3} />左右に動かすとほかの色が出てきて、色は曲の途中で何度でも替えられます。動画の上の<N n={4} />「あなたの💎」は、その回に飛ばした数です。一時停止している間は、押しても飛びません。
      </p>
      <PlayFig />
      <p style={s.p}>
        スマートフォンでは縦の画面で使います。横にすると動画が止まり、縦に戻すよう案内が出ます。
      </p>

      <h2 style={s.h2}>ミラーボール</h2>
      <p style={s.p}>
        飛んだ💎は、ミラーボールに貼られた、その色の鏡になります。ミラーボールは曲が進むにつれて大きくなり、動画の上と下にはみ出して見えるようになります。💎は、曲の終わりまで押せます。
      </p>

      <h2 style={s.h2}>流れるコメント</h2>
      <p style={s.p}>
        再生中は、その動画に付いた YouTube のコメントの一部が、動画の下を右から左へ流れます。本文に「2:31」のような時刻が書かれたコメントは、動画がその時刻に来た時に流れます。<N n={5} />コメントを押すと全文が開き、<N n={6} />「YouTube で見る」から元のコメントへ行けます。
      </p>
      <CommentFig />

      <h2 style={s.h2}>曲が終わった後</h2>
      <p style={s.p}>
        曲が終わると、<N n={7} />自分が飛ばした数と、<N n={8} />「歴代累計」が出ます。「歴代累計」は、この動画でこれまでに飛んだ💎の数に、今回の分を足した数です。
      </p>
      <EndFig />
      <p style={s.p}>
        <N n={9} />「一番輝いた瞬間」は、その回の画面で、選んだ色の💎が特に集中した時刻です。時刻を押すと、その前後だけを見返せます。<N n={10} />左右の矢印（‹ ›）で色を替えると、色ごとの時刻が出ます。一度も飛ばなかった色には、時刻は出ません。
      </p>
      <PlayCountHere tool="hai-to-diamond" ids={["highlight"]} lead="時刻を押して見返す動画は、" />
      <p style={s.p}>
        <N n={11} />「𝕏 でシェア」を押すと、飛ばした数の入った投稿の下書きが開きます。
      </p>

      <h2 style={s.h2}>表示を変える</h2>
      <p style={s.p}>
        最初の画面の<N n={12} />歯車のマーク（⚙）を押すと、設定が開きます。<N n={13} />「みんなの💎」では、ほかの人の💎の量を「全部」「控えめ」「自分だけ」から選べます。「全部」でも、💎が一度に集中した所では、画面に出す数を減らしています。動作が重い時は<N n={14} />「かるくする」を押すと、ほかの人の💎と動きが減ります。
      </p>
      <SettingsFig />
      <p style={s.p}>
        <N n={15} />「色の並び」は、💎の並べ方の設定です。「ユニットごと」では、グループの中のユニット（数人の組）で分かれ、見えている列のどの色もすぐ押せます。「一列」では全部の色が1列につながり、真ん中に来た💎を押すと飛びます。
      </p>

      <h2 style={s.h2}>記録とログイン</h2>
      <p style={s.p}>
        ログインは要りません。曲が終わると、💎を押した時刻・色のメンバー・動画を、個人と結びつかない識別番号と一緒にサーバーへ送って保存します。この記録が、次に遊ぶ人の画面に飛んでくる💎と「歴代累計」になります。途中でやめた回と、一度も押さなかった回は送りません。このほか、連続した送信を防ぐために短い時間だけ残す記録があり、<Link to="/privacy" style={s.link}>プライバシーポリシー</Link>に書いています。
      </p>
      <p style={s.p}>
        最後に使った色・設定・識別番号は、使っている端末の中に残ります。
      </p>

      <h2 style={s.h2}>映像の出どころ</h2>
      <p style={s.p}>
        映像は、<a href="https://www.youtube.com/channel/UCE5GP4BHm2EJx4xyxBVSLlg" target="_blank" rel="noopener noreferrer" style={s.link}>BEYOOOOONDS の公式 YouTube チャンネル</a>にあるライブ映像を、YouTube の再生画面のまま埋め込んだものです。流れるコメントも YouTube から読み込んで表示していて、データベースには保存しません。このサイトは映像を持っていません。
      </p>
    </AboutPage>
  );
}
