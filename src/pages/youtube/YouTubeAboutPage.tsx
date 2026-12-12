import { Link } from "react-router-dom";
import AboutPage from "../../components/AboutPage";
import { PlayCountHere } from "../../components/PlayCount";
import { N } from "../../components/Fig";
import { ChapterFig, ChapterShareFig, PlaylistFig, ReceiveFig, SearchFig, ShareFig, SortFig, TrimFig } from "./aboutFigures";
import { s } from "../news/style";

// HELLO! VIDEO の説明のページ（/youtube/about）。
// AdSense の「有用性の低いコンテンツ」への手当ての2枚目。形は The Ballad の説明のページ（/the-ballad/about）と同じ。
// このページには広告が出るので、YouTube から取った物（動画の本数・題名・サムネイル・埋め込み）は載せない。
// 道具の働きと使い方だけを書く（decisions.md 2026-12-11）。
// 見た目はお知らせ・プライバシーポリシーと同じ定義（src/pages/news/style.ts）。

export default function YouTubeAboutPage() {
  return (
    <AboutPage tool="hello-video" name="HELLO! VIDEO" path="/youtube" reload>
      <p style={s.p}>
        HELLO! VIDEO は、ハロプロのグループの公式チャンネルをはじめ、決まった YouTube のチャンネルに上がったハロプロの動画を探して、見たい所だけをつないで見るための道具です。MV もライブもバラエティも同じ画面から探せます。説明欄にチャプターが書かれた動画なら、見たい曲だけを選んで、別の動画の曲と続けて流せます。
      </p>

      <h2 style={s.h2}>動画を探す</h2>
      <p style={s.p}>
        HOME には動画が新しい順に並びます。新しく上がった動画は1日に何回か自動で入り、削除・非公開・限定公開になった動画は、自動の点検で見つかり次第、一覧から外れます。画面の上の帯で、虫めがねの左にある<N n={1} />ボタンを押すたびに、すべて→通常の動画だけ→ショートだけの順に表示が切り替わります。
      </p>
      <p style={s.p}>
        <N n={2} />虫めがねを押すと検索の画面が開き、曲名やメンバー名で探せます。空白で区切って語を並べると、どの語も題名か説明欄に入っている動画だけが出ます。
      </p>
      <SearchFig />
      <p style={s.p}>
        検索の画面の <N n={3} />GROUP・TYPE・CHANNEL・YEAR の4つのタブで、さらに絞り込めます。GROUP では、現役のグループのほかに、デビュー前の「ハロプロ研修生」と、合同のイベントの動画が入る「ハロー！プロジェクト」を選べます。現役のグループを選ぶと、メンバーの名前でも絞れます。TYPE は MV・LIVE・VARIETY などの種類、CHANNEL は動画が上がったチャンネル、YEAR は公開された年で絞れます。
      </p>
      <p style={s.p}>
        検索の画面で何も入力していない時は、<N n={4} />DISCOVER が出ます。DISCOVER には、グループの公式チャンネル以外に上がった、ここ数年の動画がランダムに並び、<N n={5} />「SHUFFLE」で引き直せます。再生した動画がある時は HISTORY も出て、最近再生した3件が並びます。
      </p>

      <h2 style={s.h2}>見たい所を選ぶ</h2>
      <p style={s.p}>
        動画のカードを押すと、その動画のチャプターの一覧が開きます。ここでのチャプターは、このサイトが動画を取り込んだ時の説明欄に「0:00 曲名」の形で書かれていた区切りです。一覧の先頭はいつも<N n={6} />「全編再生」で、区切りが書かれていない動画では「チャプター情報がありません」と出ます。その場合も「全編再生」から見られます。
      </p>
      <ChapterFig />
      <p style={s.p}>
        <N n={7} />チャプターの名前を押すと、その場の小さな画面で試しに見られます。行の右の<N n={8} />＋を押すとキュー（再生待ちの一覧）に入り、もう一度押すと外れます。その動画のチャプターをまとめて入れたい時は、一覧の下の<N n={9} />「すべてをキューに追加」を使います。一部をもう入れてある時は、このボタンが「残り ○ 件を追加」に変わります。
      </p>
      <PlayCountHere tool="hello-video" ids={["preview"]} lead="この小さな画面の動画は、" more />

      <h2 style={s.h2}>続けて再生する</h2>
      <p style={s.p}>
        画面の下の <N n={10} />PLAYLIST を開くと、キューに入れたチャプターが並んでいます。<N n={11} />「すべて再生」を押すと、上から順に続けて再生します。行を押すと、そのチャプターから再生します。
      </p>
      <PlaylistFig />
      <p style={s.p}>
        並び順は入れ替えられます。パソコンでは、行にマウスを乗せると右端に<N n={12} />上下の矢印と×が出ます。矢印で1つずつ動かし、×でキューから外します。スマートフォンでは、<N n={13} />行を右へ払うと上下の矢印が、<N n={14} />左へ払うと「削除」が出ます。
      </p>
      <SortFig />
      <PlayCountHere tool="hello-video" ids={["play-all", "continue", "controls"]} lead="PLAYLIST の動画は、「すべて再生」の1本目も、続けて流れる2本目以降も、行を押した時も、再生・前・次のボタンを押した時も、" />
      <p style={s.p}>
        再生中は、再生の操作の下の<N n={15} />「開始」<N n={16} />「終了」の欄で、始まりと終わりの時刻を直せます。始めたい所で<N n={17} />「開始をここに」、終えたい所で<N n={18} />「終了をここに」を押すと、その位置が入ります。
      </p>
      <TrimFig />

      <h2 style={s.h2}>共有する</h2>
      <p style={s.p}>
        キューは、PLAYLIST の一覧の下の<N n={19} />「共有」から URL にして送れます。入るのは先頭から30件までで、<N n={20} />「タイトル（省略可）」の欄に50字までの題名を付けられます。URL は7日間有効で、開かれるたびに期限が延びます。共有したキューの中身はサーバーに保存し、期限が切れたものは消えます。URL を知っている人は、誰でも中身を見られます。
      </p>
      <ShareFig />
      <p style={s.p}>
        受け取った人が URL を開いただけでは、動画は始まりません。自分のキューが空なら、届いたキューがそのまま入ります。もう何か入っている時は、<N n={21} />「置き換えて再生」<N n={22} />「あとで聴く（末尾に追加）」<N n={23} />「キャンセル」から選べます。
      </p>
      <ReceiveFig />
      <PlayCountHere tool="hello-video" ids={["shared-queue"]} lead="届いたキューの動画も、" />
      <p style={s.p}>
        チャプターの行の右にある<N n={24} />共有のアイコンからは、チャプター1つだけを送れます。<N n={25} />始まりの時刻を直すこともでき、<N n={26} />「URLをコピー」<N n={27} />「YouTubeで開く」<N n={28} />「𝕏」から選べます。端末によっては「その他...」も出ます。送られるのは、YouTube の動画をその時刻から開く URL です。サーバーには何も残りません。
      </p>
      <ChapterShareFig />

      <h2 style={s.h2}>記録とログイン</h2>
      <p style={s.p}>
        キューと再生の記録は、共有したものを除いて、使っている端末の中にだけ残ります。ログインは要りません。
      </p>

      <h2 style={s.h2}>映像の出どころ</h2>
      <p style={s.p}>
        HELLO! VIDEO で流れる映像は、YouTube の再生画面をそのまま埋め込んだものです。このサイトは映像を持っていません。
      </p>
    </AboutPage>
  );
}
