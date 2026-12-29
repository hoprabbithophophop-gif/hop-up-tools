// ハイ！テンションの説明のページの図。縦の画面と横の画面で並びが違うので、両方を描く（切り替わる条件は道具の画面と同じ、縦長か横長か）。
// 並びは HiTensionEntry・HiTensionPage・EndCard・SettingsSheet・振り練習の画面と同じ
import { Box, Btn, Col, Fig, Ico, Mark, Row, Txt, Video } from "../../components/Fig";

const Dot = ({ big }: { big?: boolean }) => <svg viewBox="0 0 24 24" width={big ? "2.8em" : "2em"} height={big ? "2.8em" : "2em"} fill="none" stroke="currentColor" strokeWidth={big ? 2 : 1.5} style={{ flex: "none" }}><circle cx="12" cy="12" r="10" /></svg>;
const Colors = () => <Row c="center"><Mark n={1} /><Dot /><Dot /><Dot big /><Dot /><Dot /></Row>;
const Logo = () => <Row><Ico i="hand" /><Txt c="big">Practice ver.</Txt></Row>;
const Links = () => <><Txt>公式動画</Txt><Txt c="nw">▶ LIVE映像</Txt><Txt c="nw">▶ MV</Txt><Txt c="nw">▶ Stage Practice</Txt></>;
const About = () => <Txt c="dim"><u>ハイ！テンションについて</u> →</Txt>;
const Wave = () => <svg className="fg-chart" viewBox="0 0 200 30" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M0 26l8-3 7 2 8-12 6 11 9-2 8 2 8-18 7 17 9-3 8 3 9-9 7 8 8-2 8 2 8-20 7 19 9-2 8 2 8-11 7 10 8-2 8 2 9-14 7 13 12 1" /></svg>;

export const EntryFig = () => (
  <Fig cap="最初の画面（縦の画面）" alt="一番上に図の2の動画があり、そのすぐ下に「↑ 動画再生でスタート」の文字、題名と設定の歯車、「好きな色は？」の文字、図の1の横に並んだ色の丸がある。真ん中の丸だけが大きい。一番下に「ハイ！テンションについて」のリンクがある。"
    land={{ cap: "最初の画面（横の画面）", alt: "中央に図の2の動画、左上に題名、右上に設定の歯車がある。右の下の方に「ハイ！テンションについて」のリンクがある。動画の下に「好きな色は？」の文字と、図の1の横に並んだ色の丸がある。真ん中の丸だけが大きい。", children: (
      <>
        <Row c="top"><Logo /><Col c="grow"><Video n={2}>動画の再生ボタン ▶</Video></Col><Col><Ico i="gear" /><About /></Col></Row>
        <Row c="center"><Txt>好きな色は？</Txt></Row>
        <Colors />
      </>
    ) }}>
    <Video n={2}>動画の再生ボタン ▶</Video>
    <Row c="center"><Txt>↑ 動画再生でスタート</Txt></Row>
    <Row c="between"><Logo /><Ico i="gear" /></Row>
    <Row c="center"><Txt>好きな色は？</Txt></Row>
    <Colors />
    <Row c="center"><About /></Row>
  </Fig>
);

const HandBtn = () => <Col><Row c="center"><Txt n={4} c="big">12</Txt></Row><Row c="center"><Mark n={3} /><span className="fg-round"><Ico i="hand" /></span></Row></Col>;
const Graph = () => <Row><Mark n={5} /><Live /></Row>;
const Live = () => <svg className="fg-chart" viewBox="0 0 200 34" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M0 30l12-2 10 2 14-3 12 2 12-1 10 2 14-3 10 2 12-22 10 22 14-2 12 2 10-24 10 24 14-2 12 2 22-1" /><path d="M100 1v32" strokeWidth="2" /></svg>;
export const PlayFig = () => (
  <Fig cap="再生中の画面（縦の画面）" alt="上から、動画、図の5のグラフ、図の4の手を挙げた数、図の3の手のマークの丸いボタンの順に並ぶ。グラフの真ん中の縦の線が今の位置を表す。左下に「中断して戻る」がある。"
    land={{ cap: "再生中の画面（横の画面）", alt: "中央に動画、そのすぐ下に図の5のグラフがある。グラフの真ん中の縦の線が今の位置を表す。右下に図の4の手を挙げた数と図の3の手のマークの丸いボタン、左下に「中断して戻る」がある。", children: (
      <>
        <Video />
        <Graph />
        <Row c="between"><Btn>← 中断して戻る</Btn><HandBtn /></Row>
      </>
    ) }}>
    <Video />
    <Graph />
    <HandBtn />
    <Row><Btn>← 中断して戻る</Btn></Row>
  </Fig>
);

const Opt = ({ a }: { a: string[] }) => <Row>{a.map((x) => <Btn key={x} c="grow">{x}</Btn>)}</Row>;
const Panel = () => (
  <Box>
    <Row c="between"><Txt>設定</Txt><Ico i="close" /></Row>
    <Txt n={7}>映像</Txt><Opt a={["LIVE映像", "MV", "Stage Practice"]} />
    <Row><Btn n={9} c="grow">かるくする</Btn><Btn c="grow">標準</Btn></Row>
    <Txt n={8}>群衆の✋</Txt><Opt a={["満員", "控えめ", "自分だけ"]} />
  </Box>
);
const panelAlt = "押すと設定が開く。上から、図の7の「映像」にLIVE映像・MV・Stage Practice、その下に図の9の「かるくする」と「標準」、図の8の「群衆の✋」に満員・控えめ・自分だけのボタンが並ぶ。";
export const SettingsFig = () => (
  <Fig cap="最初の画面の歯車のマークと、押すと開く設定" alt={`最初の画面の題名の右に図の6の歯車のマークがある。${panelAlt}`}
    land={{ cap: "最初の画面の歯車のマークと、押すと開く設定", alt: `最初の画面の右上に図の6の歯車のマークがある。${panelAlt}`, children: <><Row c="between"><Logo /><Ico i="gear" n={6} /></Row><Panel /></> }}>
    <Row c="between"><Logo /><Ico i="gear" n={6} /></Row>
    <Panel />
  </Fig>
);

const Mine = () => <Col><Row c="center"><Txt n={10}>あなたのハイ！</Txt></Row><Row c="center"><Txt c="big">12</Txt></Row><Row c="center"><Txt n={11}>歴代累計</Txt></Row><Row c="center"><Txt c="big">3456</Txt></Row></Col>;
const Rhythm = () => <svg className="fg-chart" style={{ height: "1.5em" }} viewBox="22 0 56 20" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M50 1v18" /><circle cx="28" cy="10" r="2" /><circle cx="44" cy="10" r="2" /><circle cx="70" cy="10" r="2" /></svg>;
const Charts = () => (
  <Col>
    <Row c="center"><Txt n={12}>みんなの盛り上がり</Txt></Row><Wave />
    <Row c="center"><Txt n={13}>リズム</Txt></Row>
    <div className="fg-box"><Row c="keep"><Txt c="nw">はやい</Txt><Rhythm /><Txt c="nw">おそい</Txt></Row></div>
  </Col>
);
export const EndFig = () => (
  <Fig cap="曲が終わった後の画面（縦の画面）" alt="上から、動画、図の10の「あなたのハイ！」の数、図の11の「歴代累計」の数、図の12の「みんなの盛り上がり」のグラフ、図の13の「リズム」の欄、「最初に戻る」、図の14の「𝕏 でシェアする」の順に並ぶ。"
    land={{ cap: "曲が終わった後の画面（横の画面）", alt: "左に図の10の「あなたのハイ！」と図の11の「歴代累計」の数、中央に動画と図の12の「みんなの盛り上がり」のグラフと図の13の「リズム」の欄、右に「最初に戻る」と図の14の「𝕏 でシェアする」が並ぶ。", children: (
      <Row c="snug"><Mine /><Col c="grow"><Video /><Charts /></Col><Col><Btn>最初に戻る</Btn><Btn n={14}>𝕏 でシェアする</Btn></Col></Row>
    ) }}>
    <Video />
    <Mine />
    <Charts />
    <Btn>最初に戻る</Btn>
    <Btn n={14}>𝕏 でシェアする</Btn>
  </Fig>
);

const Practice = () => (
  <Box>
    <Row c="between"><Txt c="nw">振り練習</Txt><Row c="tight"><Btn>LIVE映像</Btn><Btn>MV</Btn><Btn>Stage Practice</Btn></Row></Row>
    <div className="fg-video"><Txt n={16}>▶ 練習スタート</Txt></div>
    <div className="fg-cells" style={{ gridTemplateColumns: "repeat(3, 1fr)", gridAutoRows: "3em" }}>
      <span><Mark n={18} /></span><span className="fg-dim">頭の上</span><span />
      <span className="fg-dim">左</span><span /><span className="fg-dim">右</span>
      <span /><span className="fg-dim">前/下</span><span />
    </div>
    <Row c="between"><Row><Txt n={19}>速さ</Txt><Btn>0.5x</Btn><Btn>0.75x</Btn><Btn>1x</Btn></Row><Btn n={17}>最初から</Btn></Row>
    <Row><Txt>タイミング微調整</Txt><Btn>-50ms</Btn><Btn>+50ms</Btn></Row>
  </Box>
);
const pracAlt = "押すと「振り練習」の画面が開く。上に映像を選ぶボタン、その下の動画の所に図の16の「練習スタート」、さらに下に図の18の9つに区切ったマス目がある。その下に、図の19の「速さ」の0.5x・0.75x・1xと、図の17の「最初から」が並び、一番下に「タイミング微調整」の-50msと+50msがある。";
export const PracticeFig = () => (
  <Fig cap="最初の画面の下の指のマークと、押すと開く「振り練習」の画面" alt={`最初の画面の下の方に公式動画のリンクが横に並び、その右に図の15の指のマークがある。その下に「ハイ！テンションについて」のリンクがある。${pracAlt}`}
    land={{ cap: "最初の画面の右の指のマークと、押すと開く「振り練習」の画面", alt: `最初の画面の右に公式動画のリンクが縦に並び、その下に図の15の指のマークがある。さらに下に「ハイ！テンションについて」のリンクがある。${pracAlt}`, children: (
      <Row c="top"><Col c="grow"><Practice /></Col><Col><Links /><Ico i="finger" n={15} /><About /></Col></Row>
    ) }}>
    <Row c="one"><Row><Links /></Row><Ico i="finger" n={15} /></Row>
    <Row c="center"><About /></Row>
    <Practice />
  </Fig>
);
