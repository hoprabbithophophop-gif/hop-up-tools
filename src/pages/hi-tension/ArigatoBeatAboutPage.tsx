import AboutPage from "../../components/AboutPage";
import { PlayCountHere } from "../../components/PlayCount";
import { N, Shot } from "../../components/Shot";
import shots from "../../data/about-shots/arigato-beat.json";
import { s } from "../news/style";

// 番号だけが行の終わりに取り残されないように、番号と次の2文字をつなぐ
const together: React.CSSProperties = { whiteSpace: "nowrap" };

// ありがとビートの説明のページ（/arigato-beat/about）。書いた事は ArigatoBeatQuizPage.tsx の動きと同じ
export default function ArigatoBeatAboutPage() {
  return (
    <AboutPage tool="arigato-beat" name="ありがとビート" path="/arigato-beat">
      <p style={s.p}>
        ありがとビートは、ハロプロのグループ BEYOOOOONDS の曲「ありがとビート」のコール（曲の決まった所で入れる掛け声）を、YouTube の動画を見ながら練習する道具です。流れてくるコールに合わせてボタンを押すと、コールの中身とタイミングが合っていたかが1つずつ判定されます。声やマイクは使いません。
      </p>

      <h2 style={s.h2}>レベルを選ぶ</h2>
      <p style={s.p}>
        最初の画面で<span style={together}><N n={1} />「レ</span>ベル1」か<span style={together}><N n={2} />「レ</span>ベル2」を押すと、動画が始まります。
      </p>
      <p style={s.p}>
        「レベル1」は「コールを見ながら」の練習です。コールの入れ方を教えるレクチャー動画が流れ、画面を流れるバーにコールの文字が出ます。
      </p>
      <p style={s.p}>
        「レベル2」は「答えなしで思い出す」練習です。押すコールのバーの中身は、判定が済むまで「？」で隠れます。
      </p>
      <Shot tool="arigato-beat" id="level" data={shots["level"]} cap="最初の画面" alt="上に動画があり、その下に使い方の短い説明と、図の1の「レベル1 コールを見ながら」、図の2の「レベル2 答えなしで思い出す」のボタンが縦に並ぶ。一番下に「ありがとビートについて」のリンクがある。" />
      <PlayCountHere tool="arigato-beat" ids={["play"]} lead="どちらのレベルの動画も、結果の画面の「もう一回」で始まる時を含めて、" more />
      <p style={s.p}>
        スマートフォンでは縦の画面で使います。横にすると動画が止まり、<N n={3} />「スマホを縦に持つと遊べます」と出ます。縦に戻すと、動画の再生ボタンで続きから再生できます。
      </p>
      <div className="sh-note"><Shot tool="arigato-beat" id="landscape" data={shots.landscape} cap="スマートフォンを横にした時の画面" alt="道具の画面は消え、真ん中に図の3の「スマホを縦に持つと遊べます」の文字だけが出る。" /></div>

      <h2 style={s.h2}>コールを押す</h2>
      <p style={s.p}>
        動画の下では、<span style={together}><N n={4} />コー</span>ルを表すバーが右から左へ流れます。バーが<span style={together}><N n={5} />中央</span>の縦線に近づくと、バーの下に<span style={together}><N n={6} />選択</span>肢のボタンが出ます。「オイ！」と「Fu」が答えになる所ではこの2つから、ほかのコールでは3つから、正しいものを選びます。
      </p>
      <p style={s.p}>
        押すのは、コールの1文字目を言うタイミングで、バーの左の端が縦線に来た時です。ボタンはその少し前から出ます。早く押しすぎた時は判定されないので、もう一度押せます。途中でやめたい時は<span style={together}><N n={7} />「や</span>める」を押すと、レベルを選ぶ画面に戻ります。
      </p>
      <Shot tool="arigato-beat" id="play" data={shots["play"]} cap="レベル2の練習中の画面" alt="右上に図の7の「やめる」、その下に動画がある。動画の下の横長の帯を、図の4の「？」のバーが流れ、帯の真ん中に図の5の縦線が立つ。帯の下に、図の6の選択肢のボタンが3つ横に並ぶ。" />
      <p style={s.p}>
        判定は、コールもタイミングも合えば「PERFECT」か「GOOD」です。「GOOD」の横には、ずれた時間がミリ秒で出ます。違うコールを押すと「ちがうコール」、押さないまま過ぎると「押せてない」になります。「（かわいく）」のようにかっこの付いたバーは、押さなくてよい所で、判定にも入りません。
      </p>

      <h2 style={s.h2}>結果を見る</h2>
      <p style={s.p}>
        最後のコールまで進むと、結果の画面に変わります。<span style={together}><N n={8} />「正</span>解タイミング」の下の数字は、「PERFECT」と「GOOD」を合わせた数です。その下に、「PERFECT」にならなかったコールが、イントロ・1番サビなど、<span style={together}><N n={9} />曲の</span>場面ごとに並びます。
      </p>
      <p style={s.p}>
        両方のレベルを終えると、<span style={together}><N n={10} />「レ</span>ベル1」「レベル2」で成績を切り替えて見られます。
      </p>
      <Shot tool="arigato-beat" id="result" data={shots["result"]} cap="結果の画面" alt="動画の下に、図の10の「レベル1」「レベル2」の切り替え、図の8の「正解タイミング」の数、判定ごとの数が並ぶ。その下に、図の9の曲の場面の名前と、その場面のコールの一覧が続く。" />
      <p style={s.p}>
        コールの一覧の下の<span style={together}><N n={11} />「も</span>う一回」を押すと、同じレベルを最初からやり直します。<span style={together}><N n={12} />「𝕏</span> でシェアする」を押すと、結果の数字と、流れていた動画とこの道具の URL が入った X の投稿画面が開きます。
      </p>
      <Shot tool="arigato-beat" id="result-end" data={shots["result-end"]} cap="結果の画面の一番下" alt="コールの一覧の下に、図の11の「もう一回」、「レベル選択へ戻る」、図の12の「𝕏 でシェアする」のボタンが縦に並ぶ。" />

      <h2 style={s.h2}>できなかった所を見返す</h2>
      <p style={s.p}>
        結果の画面に並んだコールの<span style={together}><N n={13} />「見</span>返す」を押すと、レクチャー動画がそのコールの2小節前から流れます。動画の下には、拍を数える<span style={together}><N n={14} />「5</span>」「6」「7」「8」の数字が順に出て、続けてコールの文字が出ます。コールの文字の出る時刻が動画とずれている時は、ボタンで直せます。文字が動画より早く出る時は「+½」「+1拍」、遅く出る時は「−½」「−1拍」を押します。
      </p>
      <Shot tool="arigato-beat" id="review" data={shots["review"]} cap="「見返す」を押した後の画面" alt="動画の下に、曲の場面とコールの文字と「閉じる」が並び、その下の欄に図の14の数字「7」が出ている。さらに下に、結果のコールの一覧が続き、コールごとに図の13の「見返す」のボタンが付く。" />
      <PlayCountHere tool="arigato-beat" ids={["review"]} lead="見返しの動画も、" />

      <h2 style={s.h2}>記録とログイン</h2>
      <p style={s.p}>
        ログインは要りません。結果はサーバーに送らず、端末にも保存しないので、ページを閉じるか読み込み直すと消えます。「見返す」の画面で直したコールの時刻は、端末に残ります。
      </p>

      <h2 style={s.h2}>映像の出どころ</h2>
      <p style={s.p}>
        映像は、<a href="https://www.youtube.com/channel/UCE5GP4BHm2EJx4xyxBVSLlg" target="_blank" rel="noopener noreferrer" style={s.link}>BEYOOOOONDS の公式 YouTube チャンネル</a>の動画を、YouTube の再生画面のまま埋め込んだものです。
      </p>
    </AboutPage>
  );
}
