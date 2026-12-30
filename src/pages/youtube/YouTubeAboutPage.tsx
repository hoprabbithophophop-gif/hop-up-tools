import { Link } from "react-router-dom";
import AboutPage from "../../components/AboutPage";
import { PlayCountHere } from "../../components/PlayCount";
import { N, Shot, type ShotData } from "../../components/Shot";
import shotData from "../../data/about-shots/youtube.json";
import { s } from "../news/style";
import RulesVideo from "../rules/RulesVideo";

// HELLO! VIDEO の説明のページ（/youtube/about）。
// AdSense の「有用性の低いコンテンツ」への手当ての2枚目。形は The Ballad の説明のページ（/the-ballad/about）と同じ。
// このページには広告が出るので、YouTube から取った物（動画の本数・題名・サムネイル・埋め込み）は載せない。
// 道具の働きと使い方だけを書く（decisions.md 2026-12-11）。
// 見た目はお知らせ・プライバシーポリシーと同じ定義（src/pages/news/style.ts）。

const shots: Record<string, ShotData> = shotData;

// マウスを乗せた画面はパソコンの写しだけなので、スマートフォンでは小さく縮む。札の字が読めなくならないように、囲みの左隣に右端をそろえて、10px より小さくしない
const [hoverBox] = shotData.hover.d.marks.map((m) => m.box);
const HOVER = `.yt-hover .sh-tag { font-size: max(10px, var(--f)); left: auto !important; right: ${100.2 - hoverBox[0]}%; top: ${hoverBox[1] + hoverBox[3] / 2}% !important; transform: translateY(-50%); }`;

export default function YouTubeAboutPage() {
  return (
    <AboutPage tool="hello-video" name="HELLO! VIDEO" path="/youtube" reload>
      <RulesVideo src="/howto-video/youtube.mp4" poster="/howto-video/youtube.jpg" label="使い方の動画。動画を開いて見たい曲を＋でため、PLAYLIST の「すべて再生」で続けて流す" auto={false} />
      <p style={s.p}>
        HELLO! VIDEO は、ハロプロのグループの公式チャンネルをはじめ、YouTube のチャンネルに上がったハロプロの動画を探して、見たい所だけをつないで見るための道具です。MV もライブもバラエティも同じ画面から探せます。説明欄にチャプターが書かれた動画なら、見たい曲だけを選んで、別の動画の曲と続けて流せます。
      </p>

      <h2 style={s.h2}>動画を探す</h2>
      <p style={s.p}>
        最初に開く HOME の画面には、動画が新しい順に並びます。画面の上の帯で、虫めがねの左にある<N n={1} />ボタンを押すたびに、すべて→通常の動画だけ→ショートだけの順に表示が切り替わります。
      </p>
      <p style={s.p}>
        <N n={2} />虫めがねを押すと検索の画面が開き、曲名やメンバー名で探せます。空白で区切って語を並べると、どの語も題名か説明欄に入っている動画だけが出ます。
      </p>
      <Shot tool="youtube" id="home" data={shots["home"]} cap="HOME の画面" alt="上の帯の右に、図の1の表示を切り替えるボタンと、図の2の虫めがねが並ぶ。その下に動画のカードが並ぶ。" />
      <p style={s.p}>
        検索の画面の<N n={3} />GROUP・TYPE・CHANNEL・YEAR の4つのタブで、さらに絞り込めます。GROUP では、グループのほかに、「ハロプロ研修生」と「ハロー！プロジェクト」を選べます。「ハロー！プロジェクト」を選んでも、各グループの動画は出ません。グループを選ぶと、メンバーの名前でも絞れます。TYPE は MV・LIVE・VARIETY などの種類、CHANNEL は動画が上がったチャンネル、YEAR は公開された年で絞れます。
      </p>
      <Shot tool="youtube" id="search" data={shots["search"]} cap="検索の画面" alt="検索の欄の下に、図の3のGROUP・TYPE・CHANNEL・YEARのタブが横に並ぶ。その下の左に図の4のDISCOVER、右に図の5のSHUFFLEがあり、さらに下に動画のカードが3つずつ並ぶ。" />
      <p style={s.p}>
        検索の画面を開くと、<N n={4} />DISCOVER が出ます。DISCOVER には、グループの公式チャンネル以外に上がった、ここ数年の動画がランダムに並び、<N n={5} />「SHUFFLE」で引き直せます。再生した動画がある時は HISTORY も出て、最近再生した3件が並びます。
      </p>

      <h2 style={s.h2}>見たい所を選ぶ</h2>
      <p style={s.p}>
        動画のカードを押すと、その動画のチャプターの一覧が開きます。ここでのチャプターは、動画の説明欄に「0:00 曲名」の形で書かれていた区切りです。一覧の先頭はいつも<N n={6} />「全編再生」で、区切りが書かれていない動画では「チャプター情報がありません」と出ます。その場合も「全編再生」から見られます。
      </p>
      <Shot tool="youtube" id="chapters" data={shots["chapters"]} cap="動画のカードを押すと開く、チャプターの一覧" alt="一番上の行が図の6の全編再生で、その下に図の7のチャプターの名前が並ぶ。どの行も、右に図の8の＋と共有のアイコンがある。一覧の下に、図の9の「すべてをキューに追加」のボタンがある。" />
      <p style={s.p}>
        <N n={7} />チャプターの名前を押すと、その場の小さな画面で試しに見られます。PLAYLIST の動画が画面の上に出ている間は、一時停止していても開けません。ページを読み込み直すと開けます。キューは残ります。行の右の<N n={8} />＋を押すとキュー（再生待ちの一覧）に入り、もう一度押すと外れます。その動画のチャプターをまとめて入れたい時は、一覧の下の<N n={9} />「すべてをキューに追加」を使います。一部をもう入れてある時は、このボタンが「残り ○ 件を追加」に変わります。
      </p>
      <PlayCountHere tool="hello-video" ids={["preview"]} lead="この小さな画面の動画は、" more />

      <h2 style={s.h2}>続けて再生する</h2>
      <p style={s.p}>
        画面の下の<N n={10} />PLAYLIST を開くと、キューに入れたチャプターが並んでいます。<N n={11} />「すべて再生」を押すと、上から順に続けて再生します。行を押すと、そのチャプターから再生します。
      </p>
      <Shot tool="youtube" id="playlist" data={shots["playlist"]} cap="PLAYLIST の画面" alt="一番上に図の11の「すべて再生」、その下にキューに入れたチャプターが縦に並ぶ。さらに下に「共有」のボタンがある。画面の下の右に、図の10のPLAYLISTがある。" />
      <p style={s.p}>
        並び順は入れ替えられます。パソコンでは、行にマウスを乗せると右端に<N n={12} />上下の矢印と×が出ます。矢印で1つずつ動かし、×でキューから外します。
      </p>
      <style>{HOVER}</style>
      <div className="yt-hover"><Shot tool="youtube" id="hover" data={shots["hover"]} cap="PLAYLIST の行にマウスを乗せた画面" alt="「すべて再生」の下に、チャプターの行が縦に並ぶ。マウスを乗せた行の右端に、図の12の上向きの矢印・下向きの矢印・×が出ている。" /></div>
      <p style={s.p}>
        スマートフォンでは、<N n={13} />行を右へスワイプすると、上下の矢印が出ます。
      </p>
      <Shot tool="youtube" id="swipe-right" data={shots["swipe-right"]} cap="PLAYLIST の行を右へスワイプした画面" alt="「すべて再生」の下に、チャプターの行が縦に並ぶ。一番下の行が右へずれて、空いた左側に図の13の上向きの矢印と下向きの矢印が出ている。一番下の行なので、下向きの矢印は薄い。" />
      <p style={s.p}>
        <N n={14} />行を左へスワイプすると、「削除」が出ます。
      </p>
      <Shot tool="youtube" id="swipe-left" data={shots["swipe-left"]} cap="PLAYLIST の行を左へスワイプした画面" alt="「すべて再生」の下に、チャプターの行が縦に並ぶ。2つ目の行が左へずれて、空いた右側に図の14の「削除」が出ている。" />
      <PlayCountHere tool="hello-video" ids={["play-all", "continue", "controls"]} lead="PLAYLIST の動画は、「すべて再生」の1本目も、続けて流れる2本目以降も、行を押した時も、再生・前・次のボタンを押した時も、" />
      <p style={s.p}>
        再生中は、再生の操作の下の<N n={15} />「開始」<N n={16} />「終了」の欄で、始まりと終わりの時刻を直せます。始めたい所で<N n={17} />「開始をここに」、終えたい所で<N n={18} />「終了をここに」を押すと、その位置が入ります。横長の画面で横長の動画を再生すると、動画が画面を埋めて、この欄や再生の操作、キューの一覧、「共有」が隠れます。パソコンでは窓の幅を高さと同じくらいに狭めると、スマートフォンでは縦の画面にすると出ます。
      </p>
      <Shot tool="youtube" id="trim" data={shots["trim"]} cap="PLAYLIST を再生している時の画面" alt="上に動画、その下に、リピート・前・一時停止・次・シャッフルの操作のボタンが並ぶ。その下の左に図の15の「開始」の欄と図の17の「開始をここに」、右に図の16の「終了」の欄と図の18の「終了をここに」がある。" />

      <h2 style={s.h2}>共有する</h2>
      <p style={s.p}>
        キューは、PLAYLIST の一覧の下の<N n={19} />「共有」から URL にして送れます。入るのは先頭から30件までです。
      </p>
      <Shot tool="youtube" id="share" data={shots["share"]} cap="PLAYLIST の一覧の下の画面" alt="キューに入れたチャプターの下に、図の19の「共有」と「全消去」のボタンが縦に並ぶ。" />
      <p style={s.p}>
        「共有」を押すと開く画面では、<N n={20} />「タイトル（省略可）」の欄に50字までの題名を付けられます。URL は7日間有効で、開かれるたびに期限が延びます。共有したキューの中身はサーバーに保存します。URL を知っている人は、誰でも中身を見られます。
      </p>
      <Shot tool="youtube" id="share-title" data={shots["share-title"]} cap="「共有」を押すと開く画面" alt="「プレイリストを共有」の見出しの下に、図の20の「タイトル（省略可）」の欄があり、その下に「キャンセル」「次へ」のボタンが並ぶ。" />
      <p style={s.p}>
        受け取った人が URL を開いただけでは、動画は始まりません。自分のキューが空なら、届いたキューがそのまま入ります。もう何か入っている時は、<N n={21} />「置き換えて再生」<N n={22} />「あとで聴く（末尾に追加）」<N n={23} />「キャンセル」から選べます。
      </p>
      <Shot tool="youtube" id="receive" data={shots["receive"]} cap="キューに何か入っている時に、届いた URL を開いた画面" alt="「共有プレイリストを受信しました」の下に、上から図の21の「置き換えて再生」、図の22の「あとで聴く（末尾に追加）」、図の23の「キャンセル」が並ぶ。" />
      <PlayCountHere tool="hello-video" ids={["shared-queue"]} lead="届いたキューの動画も、" />
      <p style={s.p}>
        チャプターの行の右にある<N n={24} />共有のアイコンからは、チャプター1つだけを送れます。
      </p>
      <Shot tool="youtube" id="chapter-row" data={shots["chapter-row"]} cap="チャプターの一覧の画面" alt="チャプターの行の右端に、図の24の共有のアイコンがある。" />
      <p style={s.p}>
        押すと開く画面では、<N n={25} />「開始タイムスタンプ」の欄で始まりの時刻を直すこともでき、<N n={26} />「URLをコピー」<N n={27} />「YouTubeで開く」<N n={28} />「𝕏」から選べます。端末によっては、ほかのアプリへ送る「その他...」も出ます。送られるのは、YouTube の動画をその時刻から開く URL です。サーバーには何も残りません。
      </p>
      <Shot tool="youtube" id="chapter-share" data={shots["chapter-share"]} cap="共有のアイコンを押すと開く画面" alt={{ p: "チャプターの名前の下に、図の25の「開始タイムスタンプ」の欄、図の26の「URLをコピー」、図の27の「YouTubeで開く」、図の28の「𝕏」が縦に並ぶ。「𝕏」の右に「その他...」がある。", l: "チャプターの名前の下に、図の25の「開始タイムスタンプ」の欄、図の26の「URLをコピー」、図の27の「YouTubeで開く」、図の28の「𝕏」が縦に並ぶ。「𝕏」の右に「その他...」がある。", d: "チャプターの名前の下に、図の25の「開始タイムスタンプ」の欄、図の26の「URLをコピー」、図の27の「YouTubeで開く」、図の28の「𝕏」が縦に並ぶ。" }} />

      <h2 style={s.h2}>記録とログイン</h2>
      <p style={s.p}>
        キューと再生の記録は、共有したものを除いて、使っている端末の中にだけ残ります。ログインは要りません。
      </p>

      <h2 style={s.h2}>映像の出どころ</h2>
      <p style={s.p}>
        HELLO! VIDEO で流れる映像は、YouTube の再生画面をそのまま埋め込んだものです。
      </p>
    </AboutPage>
  );
}
