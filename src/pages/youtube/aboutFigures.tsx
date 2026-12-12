// HELLO! VIDEO の説明のページの図。並びは BrowseView・SearchView・VideoChapterSheet・PlayView の画面と同じ
import { Box, Btn, Col, Field, Fig, Ico, Row, Txt, Video } from "../../components/Fig";

const Card = () => <Col c="grow"><Box><Txt c="dim">画像</Txt></Box><Txt c="dim">題名</Txt></Col>;
const Nav = ({ n }: { n?: number }) => (
  <Row c="line center"><Col c="grow"><span><Ico i="home" /></span><Txt c="nw">HOME</Txt></Col><Col c="grow"><Ico i="list" n={n} /><Txt c="nw">PLAYLIST</Txt></Col></Row>
);

export const SearchFig = () => (
  <Fig cap="検索の画面" alt="検索の画面の図。上の帯の右に、図の1の表示を切り替えるボタンと、図の2の虫めがねが並ぶ。その下に検索の欄、図の3のGROUP・TYPE・CHANNEL・YEARのタブがある。さらに下は、左に図の4のDISCOVER、右に図の5のSHUFFLEがあり、動画のカードが3つずつ並ぶ。">
    <Row c="between"><Txt c="big">HELLO! VIDEO</Txt><Row><Ico i="wideTall" n={1} /><Ico i="search" n={2} /></Row></Row>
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
  <Fig cap="動画のカードを押すと開く、チャプターの一覧" alt="チャプターの一覧の図。一番上の行が図の6の全編再生で、その下に図の7のチャプターの名前が並ぶ。どの行も、右に図の8の＋と共有のアイコンがある。一覧の下に、図の9の「すべてをキューに追加」のボタンがある。">
    <Row c="between"><Txt c="dim">動画の題名</Txt><Ico i="close" /></Row>
    <Line name="全編再生" n={6} />
    <Line name="チャプターの名前" time="00:00 — 01:20" n={7} plus={8} />
    <Line name="チャプターの名前" time="01:20 — 05:15" />
    <Btn n={9}>すべてをキューに追加</Btn>
  </Fig>
);

export const PlaylistFig = () => (
  <Fig cap="PLAYLIST の画面（2行目は、パソコンでマウスを乗せた時）" alt="PLAYLISTの画面の図。一番上に図の11の「すべて再生」、その下にキューに入れたチャプターが縦に並ぶ。2つ目の行の右端には、図の12の上向きの矢印・下向きの矢印・×が出ている。その下に「共有」と「全消去」のボタンがある。画面の一番下の右に、図の10のPLAYLISTがある。">
    <Row c="center"><Btn n={11}><Ico i="play" /> すべて再生</Btn></Row>
    <Txt>チャプターの名前</Txt>
    <Row c="between line"><Txt>チャプターの名前</Txt><Txt n={12} c="nw"><Ico i="up" /><Ico i="down" /><Ico i="close" /></Txt></Row>
    <Row c="line"><Txt>チャプターの名前</Txt></Row>
    <Row c="center"><Btn>共有</Btn></Row>
    <Row c="center"><Btn>全消去</Btn></Row>
    <Nav n={10} />
  </Fig>
);

export const TrimFig = () => (
  <Fig cap="PLAYLIST を再生している時の画面" alt="再生している時の画面の図。上に動画、その下にリピート・前・一時停止・次・シャッフルの操作のボタンが並ぶ。さらに下の左に図の13の「開始」の欄と図の15の「開始をここに」、右に図の14の「終了」の欄と図の16の「終了をここに」がある。">
    <Video />
    <Row c="center"><Ico i="repeat" /><Ico i="prev" /><Ico i="pause" /><Ico i="next" /><Ico i="shuffle" /></Row>
    <Row c="between top">
      <Col c="grow"><Txt n={13}>開始</Txt><Field>01:00.0</Field><Txt n={15}>開始をここに</Txt></Col>
      <Txt c="dim">→</Txt>
      <Col c="grow"><Txt n={14}>終了</Txt><Field>01:50.0</Field><Txt n={16}>終了をここに</Txt></Col>
    </Row>
  </Fig>
);

export const ShareFig = () => (
  <Fig cap="PLAYLIST の「共有」と、押すと開く窓" alt="キューの共有の図。PLAYLISTの一覧の下に図の17の「共有」がある。押すと「プレイリストを共有」の窓が開き、図の18の「タイトル（省略可）」の欄と、「キャンセル」「次へ」のボタンが並ぶ。">
    <Row c="center"><Btn n={17}>共有</Btn></Row>
    <Box>
      <Row c="between"><Txt>プレイリストを共有</Txt><Ico i="close" /></Row>
      <Txt n={18}>タイトル（省略可）</Txt>
      <Field>チャプターの名前</Field>
      <Row><Btn c="grow">キャンセル</Btn><Btn c="grow">次へ</Btn></Row>
    </Box>
  </Fig>
);

export const ReceiveFig = () => (
  <Fig cap="キューに何か入っている時に、届いた URL を開いた画面" alt="届いたキューの扱いを選ぶ窓の図。「共有プレイリストを受信しました」の下に、上から図の19の「置き換えて再生」、図の20の「あとで聴く（末尾に追加）」、図の21の「キャンセル」が並ぶ。">
    <Txt>共有プレイリストを受信しました</Txt>
    <Btn n={19}>置き換えて再生</Btn>
    <Btn n={20}>あとで聴く（末尾に追加）</Btn>
    <Row c="center"><Txt n={21}>キャンセル</Txt></Row>
  </Fig>
);

export const ChapterShareFig = () => (
  <Fig cap="チャプターの行と、共有のアイコンを押すと開く窓" alt="チャプター1つの共有の図。チャプターの行の右端に図の22の共有のアイコンがある。押すと窓が開き、図の23の「開始タイムスタンプ」の欄の下に、図の24の「URLをコピー」、図の25の「YouTubeで開く」、図の26の「𝕏」のボタンが縦に並ぶ。">
    <Row c="between"><Txt>チャプターの名前</Txt><Row><Ico i="plus" /><Ico i="share" n={22} /></Row></Row>
    <Box>
      <Txt>チャプターの名前</Txt>
      <Txt n={23}>開始タイムスタンプ</Txt>
      <Row><Field>0:00</Field></Row>
      <Btn n={24}>URLをコピー</Btn>
      <Btn n={25}>YouTubeで開く</Btn>
      <Btn n={26}>𝕏</Btn>
    </Box>
  </Fig>
);
