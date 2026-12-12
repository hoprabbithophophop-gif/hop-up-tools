import AboutPage from "../../components/AboutPage";
import { PlayCountHere } from "../../components/PlayCount";
import { N } from "../../components/Fig";
import { CallFig, LevelFig, ResultFig, ReviewFig } from "./arigatoAboutFigures";
import { s } from "../news/style";

// ありがとビートの説明のページ（/arigato-beat/about）。書いた事は ArigatoBeatQuizPage.tsx の動きと同じ
export default function ArigatoBeatAboutPage() {
  return (
    <AboutPage tool="arigato-beat" name="ありがとビート" path="/arigato-beat">
      <p style={s.p}>
        ありがとビートは、ハロプロのグループ BEYOOOOONDS の曲「ありがとビート」のコール（曲の決まった所で入れる掛け声）を、YouTube の動画を見ながら練習する道具です。流れてくるコールに合わせてボタンを押すと、コールの中身とタイミングが合っていたかが1つずつ判定されます。声やマイクは使いません。
      </p>

      <h2 style={s.h2}>レベルを選ぶ</h2>
      <p style={s.p}>
        最初の画面で<N n={1} />「レベル1」か<N n={2} />「レベル2」を押すと、動画が始まります。
      </p>
      <p style={s.p}>
        「レベル1」は「コールを見ながら」の練習です。コールの入れ方を教えるレクチャー動画が流れ、画面を流れるバーにもコールの文字が出ます。
      </p>
      <p style={s.p}>
        「レベル2」は「答えなしで思い出す」練習です。コールの答えが映らない動画が流れ、バーの中身は判定が済むまで「？」で隠れます。
      </p>
      <LevelFig />
      <PlayCountHere tool="arigato-beat" ids={["play"]} lead="どちらのレベルの動画も、結果の画面の「もう一回」で始まる時を含めて、" more />

      <h2 style={s.h2}>コールを押す</h2>
      <p style={s.p}>
        動画の下では、<N n={3} />コールを表すバーが右から左へ流れます。バーが<N n={4} />中央の縦線に近づくと、バーの下に<N n={5} />選択肢のボタンが出ます。「オイ！」と「Fu」が答えになる所ではこの2つから、ほかのコールでは3つから、正しいものを選びます。
      </p>
      <p style={s.p}>
        押すのは、コールの1文字目を言うタイミングです。ボタンはその少し前から出ます。早く押しすぎた時は判定されないので、もう一度押せます。途中で終わる時は<N n={6} />「やめる」を押すと、レベルを選ぶ画面に戻ります。
      </p>
      <CallFig />
      <p style={s.p}>
        判定は、コールもタイミングも合えば「PERFECT」か「GOOD」です。「GOOD」の横には、ずれた時間がミリ秒で出ます。違うコールを押すと「ちがうコール」、押さないまま過ぎると「押せてない」になります。「（かわいく）」のようにかっこの付いたバーは、押さなくてよい所で、判定にも入りません。
      </p>

      <h2 style={s.h2}>結果を見る</h2>
      <p style={s.p}>
        最後のコールまで進むと、結果の画面に変わります。<N n={7} />「正解タイミング」の下の数字は、「PERFECT」と「GOOD」を合わせた数です。その下に、「PERFECT」にならなかったコールが、イントロ・1番サビなど、<N n={8} />曲の場面ごとに並びます。
      </p>
      <p style={s.p}>
        コールの一覧の下の<N n={9} />「もう一回」を押すと、同じレベルを最初からやり直します。両方のレベルを終えると、<N n={10} />「レベル1」「レベル2」で成績を切り替えて見られます。<N n={11} />「𝕏 でシェアする」を押すと、結果の数字と、流れていた動画とこの道具の URL が入った X の投稿画面が開きます。
      </p>
      <ResultFig />

      <h2 style={s.h2}>できなかった所を見返す</h2>
      <p style={s.p}>
        結果の画面に並んだコールの<N n={12} />「見返す」を押すと、レクチャー動画がそのコールの2小節前から流れます。動画の下には、拍を数える<N n={13} />「5」「6」「7」「8」の数字が順に出て、続けてコールの文字が出ます。
      </p>
      <ReviewFig />
      <PlayCountHere tool="arigato-beat" ids={["review"]} lead="見返しの動画も、" />

      <h2 style={s.h2}>記録とログイン</h2>
      <p style={s.p}>
        ログインは要りません。結果はサーバーに送らず、端末にも保存しないので、ページを閉じるか読み込み直すと消えます。
      </p>

      <h2 style={s.h2}>映像とコールの出どころ</h2>
      <p style={s.p}>
        流れる映像は、YouTube の再生画面をそのまま埋め込んだものです。このサイトは映像を持っていません。コールの文字とタイミングは、このサイトの運営者が動画に合わせて書き起こしたものです。
      </p>
    </AboutPage>
  );
}
