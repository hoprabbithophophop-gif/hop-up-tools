import { Link } from "react-router-dom";
import AboutPage from "../../components/AboutPage";
import { PlayCountHere } from "../../components/PlayCount";
import { N, Shot } from "../../components/Shot";
import shots from "../../data/about-shots/hai-to-diamond.json";
import { s } from "../news/style";

// 灰toダイヤモンドの説明のページ（/hai-to-diamond/about）。
// 広告が出るページなので、YouTube から取った動画の題名は書かない（HELLO! VIDEO の説明のページと同じ決まり）。
// 図は本番の画面の写し。撮り方は scripts/figures/tools/hai-to-diamond.mjs
export default function HaiToDiamondAboutPage() {
  return (
    <AboutPage tool="hai-to-diamond" name="灰toダイヤモンド" path="/hai-to-diamond">
      <p style={s.p}>
        灰toダイヤモンドは、ハロプロのグループ BEYOOOOONDS の曲「灰toダイヤモンド」のライブ映像を見ながら、メンバーカラーの💎を押して、動画の裏のミラーボールへ飛ばす道具です。前に遊んだ人の💎も、その人が押したのと同じ、曲の中の時刻に飛んできます。
      </p>

      <h2 style={s.h2}>遊び方</h2>
      <p style={s.p}>
        <N n={1} />動画の再生ボタンを押すと始まります。再生が始まると、画面の下にメンバーカラーの💎が並びます。
      </p>
      <Shot tool="hai-to-diamond" id="entry" data={shots.entry} cap="最初の画面" alt="一番上に題名、右上に設定の歯車がある。その下の動画の真ん中に、図の1の再生ボタンがある。動画の下に「動画の再生ボタンを押すと はじまります」の文字と、歴代累計の数が続く。" />
      <PlayCountHere tool="hai-to-diamond" ids={["entry"]} lead="最初の画面からの再生は、" more />
      <p style={s.p}>
        <N n={2} />💎を押すと、その色の💎が1つ飛びます。<N n={3} />左右に動かすとほかの色が出てきて、色は曲の途中で何度でも替えられます。動画の上の<N n={4} />「あなたの💎」は、その回に飛ばした数です。一時停止している間は、押しても飛びません。
      </p>
      <Shot tool="hai-to-diamond" id="play" data={shots.play} cap="再生中の画面" alt="一番上に、図の4の「あなたの💎」の数がある。その下に動画があり、動画の裏にミラーボールが見えている。画面の一番下に色ちがいの💎が横に並ぶ。図の2は選んでいる色の💎、図の3は左右に動かせる💎の並びを指す。" />
      <p style={s.p}>
        スマートフォンでは縦の画面で使います。横にすると動画が止まり、<N n={5} />縦に戻すよう案内が出ます。
      </p>
      {/* 縦の画面で見ると横長の写しが小さくなるので、番号と札の字だけ、ほかの図と同じくらいにする */}
      <style>{`@media (orientation: portrait) and (max-width: 600px) { .hai-wide .sh-l { --f: max(3.8cqw, 11px); } }`}</style>
      <div className="hai-wide"><Shot tool="hai-to-diamond" id="landscape" data={shots.landscape} cap="スマートフォンを横にした時の画面" alt="動画や💎は消え、画面の真ん中に図の5の「現状、横画面での再生には対応しておりません。縦画面にしてお楽しみください。」の文字だけが出る。" /></div>

      <h2 style={s.h2}>ミラーボール</h2>
      <p style={s.p}>
        飛んだ💎は、ミラーボールに貼られた、その色の鏡になります。ミラーボールは曲が進むにつれて大きくなり、動画の上と下にはみ出して見えるようになります。💎は、曲の終わりまで押せます。
      </p>

      <h2 style={s.h2}>流れるコメント</h2>
      <p style={s.p}>
        再生中は、その動画に付いた YouTube のコメントの一部が、動画の下を右から左へ流れます。本文に「2:31」のような時刻が書かれたコメントは、動画がその時刻に来た時に流れます。<N n={6} />コメントを押すと全文が開きます。
      </p>
      <Shot tool="hai-to-diamond" id="comments" data={shots.comments} cap="コメントが流れている画面" alt="動画のすぐ下にチャンネル名と動画の題名があり、その下を、図の6のコメントが3行に分かれて流れている。" />
      <p style={s.p}>
        全文の上の<N n={7} />「YouTube で見る」から、元のコメントへ行けます。
      </p>
      <Shot tool="hai-to-diamond" id="comment-open" data={shots["comment-open"]} cap="コメントを押した時の画面" alt="動画の下に枠が開く。枠の上の行に、投稿した人の名前、図の7の「YouTube で見る」、「閉じる」が並び、その下にコメントの全文が出る。" />

      <h2 style={s.h2}>曲が終わった後</h2>
      <p style={s.p}>
        曲が終わると、<N n={8} />自分が飛ばした数と、<N n={9} />「歴代累計」が出ます。「歴代累計」は、この動画でこれまでに記録された💎の数に、今回の分を足した数です。
      </p>
      <Shot tool="hai-to-diamond" id="end" data={shots.end} cap="曲が終わった後の画面" alt="一番上に図の8の飛ばした数がある。その下の左に図の9の「歴代累計」、真ん中に図の11の色を替える矢印と💎、右に「一番輝いた瞬間」と図の10の時刻がある。その下に動画、一番下に「最初に戻る」と図の12の「𝕏 でシェア」が並ぶ。" />
      <p style={s.p}>
        <N n={10} />「一番輝いた瞬間」は、自分が飛ばした💎と、その回の画面に飛んできたほかの人の💎を合わせて、選んだ色が特に集中した時刻です。時刻を押すと、その前後だけを見返せます。<N n={11} />左右の矢印（‹ ›）で色を替えると、色ごとの時刻が出ます。一度も飛ばなかった色には、時刻は出ません。
      </p>
      <PlayCountHere tool="hai-to-diamond" ids={["highlight"]} lead="時刻を押して見返す動画は、" />
      <p style={s.p}>
        <N n={12} />「𝕏 でシェア」を押すと、X の投稿画面が開きます。1個でも飛ばしていれば、飛ばした数が入ります。
      </p>

      <h2 style={s.h2}>表示を変える</h2>
      <p style={s.p}>
        最初の画面の<N n={13} />歯車のマーク（⚙）を押すと、設定が開きます。<N n={14} />「みんなの💎」では、ほかの人の💎の量を「全部」「控えめ」「自分だけ」から選べます。「全部」でも、💎が一度に集中した所では、画面に出す数を減らしています。
      </p>
      <p style={s.p}>
        <N n={15} />「動き」を「減らす」にすると、ミラーボールと飛んでいる💎が回らなくなり、鏡の瞬きも減ります。流れるコメントは、その場に止まって出て、6秒ごとに入れ替わります。動作が重い時は<N n={16} />「かるくする」を押すと、「みんなの💎」が「控えめ」に、「動き」が「減らす」に変わります。「標準」を押すと、「全部」と「通常」に戻ります。
      </p>
      <Shot tool="hai-to-diamond" id="settings" data={shots.settings} cap="最初の画面の歯車のマークと、押すと開く設定" alt="最初の画面の右上に、図の13の歯車のマークがある。押すと動画の下に設定が開き、上から、図の16の「かるくする」と「標準」、図の14の「みんなの💎」の全部・控えめ・自分だけ、図の15の「動き」の通常・減らすが並ぶ。" />
      <p style={s.p}>
        設定の下の方に、<N n={17} />「色の並び」があります。💎の並べ方の設定です。「ユニットごと」では、💎が4つの列に分かれ、見えている列のどの色もすぐ押せます。「一列」では全部の色が1列につながり、真ん中に来た💎を押すと飛びます。
      </p>
      <Shot tool="hai-to-diamond" id="settings-color" data={shots["settings-color"]} cap="設定を下へスクロールした画面" alt="設定の一番下のほうに、図の17の「色の並び」のユニットごと・一列と、「閉じる」「お問い合わせ」がある。" />

      <h2 style={s.h2}>記録とログイン</h2>
      <p style={s.p}>
        ログインは要りません。曲が終わると、💎を押した時刻・色のメンバー・動画を、個人と結びつかない識別番号と一緒にサーバーへ送って保存します。途中でやめた回と、一度も押さなかった回は送りません。詳しくは<Link to="/privacy" style={s.link}>プライバシーポリシー</Link>に書いています。
      </p>
      <p style={s.p}>
        最後に使った色・設定・識別番号は、使っている端末の中に残ります。
      </p>

      <h2 style={s.h2}>映像の出どころ</h2>
      <p style={s.p}>
        映像は、<a href="https://www.youtube.com/channel/UCE5GP4BHm2EJx4xyxBVSLlg" target="_blank" rel="noopener noreferrer" style={s.link}>BEYOOOOONDS の公式 YouTube チャンネル</a>にあるライブ映像を、YouTube の再生画面のまま埋め込んだものです。
      </p>
    </AboutPage>
  );
}
