// HELLO! VIDEO の説明のページの図。並びは BrowseView・SearchView・VideoChapterSheet・PlayView の画面と同じ
import { Box, Btn, Col, Field, Fig, Ico, Row, Txt, Video } from "../../components/Fig";

const Card = () => <Col c="grow"><Box><Txt c="dim">画像</Txt></Box><Txt c="dim">題名</Txt></Col>;
const Nav = ({ n }: { n?: number }) => (
  <Row c="line center"><Col c="grow"><span><Ico i="home" /></span><Txt c="nw">HOME</Txt></Col><Col c="grow"><Ico i="list" n={n} /><Txt c="nw">PLAYLIST</Txt></Col></Row>
);

export const SearchFig = () => (
  <Fig cap="検索の画面" alt="上の帯の右に、「HELLO! VIDEO について」を開く「i」のマーク、図の1の表示を切り替えるボタン、図の2の虫めがねが並ぶ。その下に検索の欄、図の3のGROUP・TYPE・CHANNEL・YEARのタブがある。さらに下は、左に図の4のDISCOVER、右に図の5のSHUFFLEがあり、動画のカードが3つずつ並ぶ。">
    <Row c="between"><Txt c="big">HELLO! VIDEO</Txt><Row><Txt>ⓘ</Txt><Ico i="wideTall" n={1} /><Ico i="search" n={2} /></Row></Row>
    <Field>曲名・メンバー名で検索</Field>
    <Row><Txt n={3}>GROUP</Txt><Txt>TYPE</Txt><Txt>CHANNEL</Txt><Txt>YEAR</Txt></Row>
    <Row c="between"><Btn n={4}>DISCOVER</Btn><Btn n={5}><Ico i="refresh" /> SHUFFLE</Btn></Row>
    <Row c="top"><Card /><Card /><Card /></Row>
  </Fig>
);

const Line = ({ name, time, n, plus }: { name: string; time?: string; n?: number; plus?: number }) => (
  <Row c="between line"><Col><Txt n={n}>{name}</Txt>{time && <Txt c="dim">{time}</Txt>}</Col><Row><Ico i="plus" n={plus} /><Ico i="share" /></Row></Row>
);
export const ChapterFig = () => (
  <Fig cap="動画のカードを押すと開く、チャプターの一覧" alt="一番上の行が図の6の全編再生で、その下に図の7のチャプターの名前が並ぶ。どの行も、右に図の8の＋と共有のアイコンがある。一覧の下に、図の9の「すべてをキューに追加」のボタンがある。">
    <Row c="between"><Txt c="dim">動画の題名</Txt><Ico i="close" /></Row>
    <Line name="全編再生" n={6} />
    <Line name="チャプターの名前" time="00:00 — 01:20" n={7} plus={8} />
    <Line name="チャプターの名前" time="01:20 — 05:15" />
    <Btn n={9}>すべてをキューに追加</Btn>
  </Fig>
);

export const PlaylistFig = () => (
  <Fig cap="PLAYLIST の画面" alt="一番上に図の11の「すべて再生」、その下にキューに入れたチャプターが縦に並ぶ。さらに下に「共有」と「全消去」のボタンがある。画面の一番下の右に、図の10のPLAYLISTがある。">
    <Row c="center"><Btn n={11}><Ico i="play" /> すべて再生</Btn></Row>
    <Txt>チャプターの名前</Txt>
    <Row c="line"><Txt>チャプターの名前</Txt></Row>
    <Row c="center"><Btn>共有</Btn></Row>
    <Row c="center"><Btn>全消去</Btn></Row>
    <Nav n={10} />
  </Fig>
);

export const SortFig = () => (
  <Fig cap="PLAYLIST の行を動かす時・外す時" alt="3つの行が並ぶ。1つ目はパソコンでマウスを乗せた時で、行の右端に、図の12の上向きの矢印・下向きの矢印・×が出る。2つ目はスマートフォンで図の13の右へスワイプした時で、行の左に上向きと下向きの矢印が出る。3つ目は図の14の左へスワイプした時で、行の右に「削除」が出る。">
    <Txt c="dim">パソコンでマウスを乗せた時</Txt>
    <Row c="between"><Txt>チャプターの名前</Txt><Txt n={12} c="nw"><Ico i="up" /><Ico i="down" /><Ico i="close" /></Txt></Row>
    <Row c="line"><Txt n={13} c="dim">スマートフォンで右へスワイプした時</Txt></Row>
    <Row><Btn><Ico i="up" /><Ico i="down" /></Btn><Txt>チャプターの名前</Txt></Row>
    <Row c="line"><Txt n={14} c="dim">スマートフォンで左へスワイプした時</Txt></Row>
    <Row c="between"><Txt>チャプターの名前</Txt><Btn>削除</Btn></Row>
  </Fig>
);

export const TrimFig = () => (
  <Fig cap="PLAYLIST を再生している時の画面" alt="上に動画、その下にリピート・前・一時停止・次・シャッフルの操作のボタンが並ぶ。さらに下の左に図の15の「開始」の欄と図の17の「開始をここに」、右に図の16の「終了」の欄と図の18の「終了をここに」がある。">
    <Video />
    <Row c="center"><Ico i="repeat" /><Ico i="prev" /><Ico i="pause" /><Ico i="next" /><Ico i="shuffle" /></Row>
    <div className="fg-pair">
      <Txt n={15}>開始</Txt><span /><Txt n={16}>終了</Txt>
      <Field>01:00.0</Field><Txt c="dim">→</Txt><Field>01:50.0</Field>
      <Txt n={17}>開始をここに</Txt><span /><Txt n={18}>終了をここに</Txt>
    </div>
  </Fig>
);

export const ShareFig = () => (
  <Fig cap="PLAYLIST の「共有」と、押すと開く画面" alt="PLAYLISTの一覧の下に図の19の「共有」がある。押すと「プレイリストを共有」の画面が開き、図の20の「タイトル（省略可）」の欄と、「キャンセル」「次へ」のボタンが並ぶ。">
    <Row c="center"><Btn n={19}>共有</Btn></Row>
    <Box>
      <Row c="between"><Txt>プレイリストを共有</Txt><Ico i="close" /></Row>
      <Txt n={20}>タイトル（省略可）</Txt>
      <Field>チャプターの名前</Field>
      <Row><Btn c="grow">キャンセル</Btn><Btn c="grow">次へ</Btn></Row>
    </Box>
  </Fig>
);

export const ReceiveFig = () => (
  <Fig cap="キューに何か入っている時に、届いた URL を開いた画面" alt="「共有プレイリストを受信しました」の下に、上から図の21の「置き換えて再生」、図の22の「あとで聴く（末尾に追加）」、図の23の「キャンセル」が並ぶ。">
    <Txt>共有プレイリストを受信しました</Txt>
    <Btn n={21}>置き換えて再生</Btn>
    <Btn n={22}>あとで聴く（末尾に追加）</Btn>
    <Row c="center"><Txt n={23}>キャンセル</Txt></Row>
  </Fig>
);

export const ChapterShareFig = () => (
  <Fig cap="チャプターの行と、共有のアイコンを押すと開く画面" alt="チャプターの行の右端に図の24の共有のアイコンがある。押すと小さな画面が開き、図の25の「開始タイムスタンプ」の欄の下に、図の26の「URLをコピー」、図の27の「YouTubeで開く」、図の28の「𝕏」のボタンが縦に並ぶ。">
    <Row c="between"><Txt>チャプターの名前</Txt><Row><Ico i="plus" /><Ico i="share" n={24} /></Row></Row>
    <Box>
      <Txt>チャプターの名前</Txt>
      <Txt n={25}>開始タイムスタンプ</Txt>
      <Row><Field>0:00</Field></Row>
      <Btn n={26}>URLをコピー</Btn>
      <Btn n={27}>YouTubeで開く</Btn>
      <Btn n={28}>𝕏</Btn>
    </Box>
  </Fig>
);
