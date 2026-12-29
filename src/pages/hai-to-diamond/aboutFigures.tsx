// 灰toダイヤモンドの説明のページの図。並びは DiamondEntry・HaiToDiamondPage・設定・終わりの画面と同じ。
// 流れるコメントの中身・動画の題名・歴代累計の本当の数は書かない
import { Box, Btn, Col, Fig, Ico, Row, Txt, Video } from "../../components/Fig";

const Title = ({ n }: { n?: number }) => <Row c="between"><Txt c="grow" /><Txt c="big">題名</Txt><Row c="grow"><Txt c="grow" /><Ico i="gear" n={n} /></Row></Row>;

export const EntryFig = () => (
  <Fig cap="最初の画面" alt="一番上に題名、右上に設定の歯車がある。その下に図の1の動画、「動画の再生ボタンを押すと はじまります」の文字、歴代累計の数が続く。一番下に「灰toダイヤモンドについて」のリンクがある。">
    <Title />
    <Video n={1}>動画の再生ボタン ▶</Video>
    <Row c="center"><Txt>動画の再生ボタンを押すと はじまります</Txt></Row>
    <Row c="center"><Ico i="gem" /><Col><Txt c="dim">歴代累計</Txt><Txt c="big">3456</Txt></Col></Row>
    <Row c="center"><Txt c="dim"><u>灰toダイヤモンドについて</u> →</Txt></Row>
  </Fig>
);

export const PlayFig = () => (
  <Fig cap="再生中の画面" alt="一番上に図の4の「あなたの💎」の数、その下に動画がある。画面の一番下に図の2の色ちがいの💎が横に並び、図の3のように左右に動かすとほかの色が出てくる。">
    <Row c="center"><Col><Txt n={4}>あなたの💎</Txt><Txt c="big">12</Txt></Col></Row>
    <Video />
    <Row c="center"><Txt n={3} c="nw">←</Txt><Txt n={2} c="nw"><Ico i="gem" /></Txt><Ico i="gem" /><Ico i="gem" /><Txt>→</Txt></Row>
  </Fig>
);

export const CommentFig = () => (
  <Fig cap="流れるコメントと、押した時の画面" alt="動画の下を、図の5のコメントが右から左へ流れる。押すと全文の枠が開き、上の行に投稿した人の名前、図の6の「YouTube で見る」、「閉じる」が並び、その下に全文が出る。">
    <Video />
    <Row><Txt c="grow" /><Txt>←</Txt><Txt n={5}>コメント</Txt></Row>
    <Box><Row c="between"><Txt c="dim">投稿した人</Txt><Row><Txt n={6}><u>YouTube で見る</u></Txt><Btn>閉じる</Btn></Row></Row><Txt>コメントの全文</Txt></Box>
  </Fig>
);

export const EndFig = () => (
  <Fig cap="曲が終わった後の画面" alt="一番上に図の7の飛ばした数、その下の左に図の8の「歴代累計」、中央に図の10の色を替える矢印と💎、右に図の9の「一番輝いた瞬間」の時刻がある。その下に動画、一番下に「最初に戻る」と図の11の「𝕏 でシェア」が並ぶ。">
    <Row c="center"><Txt n={7}>12 個 降らせました</Txt></Row>
    <Row c="between top snug">
      <Col><Txt n={8} c="nw">歴代累計</Txt><Txt c="big">3456</Txt></Col>
      <Txt n={10} c="nw">‹ <Ico i="gem" /> ›</Txt>
      <Col><Txt n={9} c="nw">一番輝いた瞬間</Txt><Txt c="big"><u>1:23</u></Txt></Col>
    </Row>
    <Video />
    <Row c="center"><Btn>最初に戻る</Btn><Btn n={11}>𝕏 でシェア</Btn></Row>
  </Fig>
);

const Opt = ({ a }: { a: string[] }) => <Row>{a.map((x) => <Btn key={x} c="grow">{x}</Btn>)}</Row>;
export const SettingsFig = () => (
  <Fig cap="最初の画面の歯車のマークと、押すと開く設定" alt="最初の画面の右上に図の12の歯車のマークがある。押すと設定が開き、上から、図の14の「かるくする」と「標準」、図の13の「みんなの💎」に全部・控えめ・自分だけ、「動き」に通常・減らす、図の15の「色の並び」にユニットごと・一列のボタンが並ぶ。">
    <Title n={12} />
    <Box>
      <Row c="between"><Txt>設定</Txt><Ico i="close" /></Row>
      <Row><Btn n={14} c="grow">かるくする</Btn><Btn c="grow">標準</Btn></Row>
      <Txt n={13}>みんなの💎</Txt><Opt a={["全部", "控えめ", "自分だけ"]} />
      <Txt>動き</Txt><Opt a={["通常", "減らす"]} />
      <Txt n={15}>色の並び</Txt><Opt a={["ユニットごと", "一列"]} />
    </Box>
  </Fig>
);
