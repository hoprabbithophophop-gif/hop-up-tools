// The Balladデータベースの説明のページの図。並びは SongView・CompareView・VideoModal・Omake・Mine の画面と同じ。
// 曲名・人の名前・公演の日は書かず、一般の言葉に置き換える
import { Box, Btn, Col, Field, Fig, Ico, Row, Txt, Video } from "../../components/Fig";

export const SongFig = () => (
  <Fig cap="Songs で曲を開いた画面" alt="Songsの画面の図。図の1の曲の行を押すと下に開き、「聴き比べ」のボタンと、図の2の歌ったメンバーの行が出る。メンバーの行を開くと公演の日と会場が並び、映像のある公演には図の3の「公式映像」のボタンが付いている。">
    <Row c="between"><Col><Txt n={1}>曲名</Txt><Txt c="dim">原曲のアーティスト</Txt></Col><Txt>▶ ○回 −</Txt></Row>
    <Btn>聴き比べ（○）</Btn>
    <Row c="between line"><Txt n={2}>メンバーの名前 ×○</Txt><Txt c="nw">▶ −</Txt></Row>
    <Txt c="dim">公演の日 会場</Txt>
    <Row><Txt c="grow" /><Btn n={3}>▶ 公式映像</Btn><Btn>URL</Btn></Row>
  </Fig>
);

export const TabsFig = () => (
  <Fig cap="画面の上のタブ" alt="画面の上のタブの図。検索の欄の下に、左から図の4のSONGS、図の5のMEMBERS、図の6のSHOWS、図の7のMINE、図の8のOMAKEのタブが並ぶ。">
    <Field>曲名・アーティスト・メンバーで検索</Field>
    <Row><Txt n={4} c="nw">SONGS</Txt><Txt n={5} c="nw">MEMBERS</Txt><Txt n={6} c="nw">SHOWS</Txt><Txt n={7} c="nw">MINE</Txt><Txt n={8} c="nw">OMAKE</Txt></Row>
  </Fig>
);

const Take = ({ now, n }: { now?: boolean; n?: number }) => <Row c="between line"><Txt n={n}>メンバーの名前</Txt><Txt c="dim">{now ? "再生中　" : ""}公演の日</Txt></Row>;
export const CompareFig = () => (
  <Fig cap="「聴き比べ」のボタンと、押すと開く画面" alt="聴き比べの図。曲を開いた所に図の9の「聴き比べ」のボタンがある。押すと映像の画面が開き、映像の下の「タップで再生 / 切り替え」に歌唱の一覧が並ぶ。図の10の別の行を押すと、その公演の歌唱に切り替わる。">
    <Btn n={9}>聴き比べ（○）</Btn>
    <Box>
      <Row c="between"><Txt>曲名</Txt><Ico i="close" /></Row>
      <Video>映像</Video>
      <Txt c="dim">タップで再生 / 切り替え</Txt>
      <Take now />
      <Take n={10} />
      <Take />
    </Box>
  </Fig>
);

export const MineFig = () => (
  <Fig cap="Mine の画面" alt="Mineの画面の図。「参戦した公演を選ぶ」の下に、公演の日と会場が縦に並ぶ。それぞれの行の左に、図の11の印を付ける四角がある。">
    <Row c="between"><Txt>参戦した公演を選ぶ</Txt><Txt c="dim">○公演 選択中</Txt></Row>
    <Row c="line"><Ico i="check" n={11} /><Txt>公演の日・会場</Txt></Row>
    <Row c="line"><Ico i="check" /><Txt>公演の日・会場</Txt></Row>
  </Fig>
);

export const QuizFig = () => (
  <Fig cap="Omake の一番下のクイズの入口と、クイズの画面" alt="クイズの図。Omakeの一覧の下に図の12の「どの公演のふるさと？」がある。クイズの画面では、上に映像、その下に「Q 1 / 10」と、図の13の答えの候補の公演が3つ並ぶ。">
    <Row c="between"><Txt n={12}>どの公演のふるさと？</Txt><Txt>▶</Txt></Row>
    <Box>
      <Video>映像</Video>
      <Txt>Q 1 / 10</Txt>
      <Row><Txt n={13}>公演の日・会場</Txt></Row>
      <Row c="line"><Txt>公演の日・会場</Txt></Row>
      <Row c="line"><Txt>公演の日・会場</Txt></Row>
    </Box>
  </Fig>
);

export const ReportFig = () => (
  <Fig cap="「公式映像」を押した時の画面" alt="映像の画面の図。上にメンバーの名前・曲名・公演の日と会場、右上に閉じる×、その下に映像がある。映像の右下に、図の14の「再生がおかしい」のボタンがある。">
    <Row c="between"><Col><Txt c="dim">メンバーの名前</Txt><Txt>曲名</Txt><Txt c="dim">公演の日 会場</Txt></Col><Ico i="close" /></Row>
    <Video>映像</Video>
    <Row><Txt c="grow" /><Btn n={14}>⚠ 再生がおかしい</Btn></Row>
  </Fig>
);
