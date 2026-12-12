// クロスワードの説明のページの図。並びは GalleryPage・CrosswordPage・NameEntryModal・RankingPage・CreatePage・MyPuzzlesPage の画面と同じ。
// 公開されている問題の題名・作った人の名前・カギの文は書かない
import { Box, Btn, Col, Field, Fig, Ico, Mark, Row, Txt, Video } from "../../components/Fig";

export const GalleryFig = () => (
  <Fig cap="パズルギャラリー（スマートフォンの画面）" alt="パズルギャラリーの図。上から、図の2の作った人の名前で検索する欄、図の1の並び順、図の3のグループ、図の4のタグで絞る欄、図の5の「初めての人向け」が並ぶ。その下に図の6の問題のカードがあり、カードの右下に「ランキング」と「遊ぶ」がある。">
    <Row c="between"><Txt c="big">パズルギャラリー</Txt><Txt c="nw">作る →</Txt></Row>
    <Row><Field n={2} c="grow">作った人の名前で検索...</Field><Btn>検索</Btn></Row>
    <Row><Ico i="sort" /><Field n={1}>新着順 ▾</Field></Row>
    <Row><Txt n={3}>グループ</Txt><Field>すべて ▾</Field></Row>
    <Row><Field n={4} c="grow">タグで絞る</Field><Btn>絞る</Btn></Row>
    <Row><Ico i="check" n={5} /><Txt>初めての人向け</Txt></Row>
    <Box><Txt n={6}>問題の題名</Txt><Txt c="dim">作った人</Txt><Row c="between line"><Txt c="dim">○回遊ばれた</Txt><Txt>ランキング →　遊ぶ →</Txt></Row></Box>
  </Fig>
);

const Cells = ({ rows, cols, size = "2em", n }: { rows: string[]; cols: number; size?: string; n?: number }) => (
  <div className="fg-cells" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, ${size}))`, gridAutoRows: size, justifyContent: "center" }}>
    {rows.flatMap((r, y) => [...r].map((ch, x) => <span key={`${y}-${x}`} className={ch === "_" ? "fg-none" : undefined}>{ch === "◎" && n !== undefined ? <Mark n={n} /> : ch === "_" || ch === "□" ? "" : ch}</span>))}
  </div>
);
export const BoardFig = () => (
  <Fig cap="解く画面" alt="解く画面の図。上に図の7のマスが十字に交わったマス目があり、その下に図の8の「ヨコのカギ」と「タテのカギ」の文が並ぶ。">
    <Cells cols={6} n={7} rows={["__□___", "◎□□□□□", "__□___"]} />
    <Box><Txt n={8}>→ ヨコのカギ</Txt><Txt c="dim">2. カギの文</Txt><Txt>↓ タテのカギ</Txt><Txt c="dim">1. カギの文</Txt></Box>
  </Fig>
);

export const KeypadFig = () => (
  <Fig cap="マスかカギを押すと出る文字盤" alt="文字盤の図。一番上に選んだカギの文、その下に図の10の「ヒント」と図の11の「1文字見る」が並ぶ。さらに下に答えの字が入る枠と、図の9のカタカナの文字盤があり、一番下に左右の矢印・濁点・半濁点・「消す」「決定」がある。">
    <Row c="between top"><Txt>1 ↓ カギの文</Txt><Ico i="close" /></Row>
    <Row><Btn n={10}>ヒント</Btn><Btn n={11}>1文字見る</Btn></Row>
    <Cells cols={4} rows={["・・・・"]} />
    <Row><Mark n={9} /></Row>
    <Cells cols={10} size="2.2em" rows={["ワラヤマハナタサカア", "ヲリ_ミヒニチシキイ", "ンルユムフヌツスクウ", "ーレ_メヘネテセケエ", "_ロヨモホノトソコオ"]} />
    <Row c="center"><Btn>←</Btn><Btn>→</Btn><Btn>゛</Btn><Btn>゜</Btn><Btn>消す</Btn><Btn>決定</Btn></Row>
  </Fig>
);

export const NameFig = () => (
  <Fig cap="解き終えた時の窓" alt="解き終えた時の窓の図。「解けた！」とタイムの下に、図の12の名前を入れる欄がある。その下の左に図の14の「載せない」、右に図の13の「載せる」が並ぶ。">
    <Txt c="big">解けた！</Txt>
    <Txt>タイム：1:23</Txt>
    <Txt n={12}>ランキングに載せる名前を入力：</Txt>
    <Field>ニックネーム</Field>
    <Row><Btn n={14} c="grow">載せない</Btn><Btn n={13} c="grow">載せる</Btn></Row>
  </Fig>
);

export const RankingFig = () => (
  <Fig cap="ギャラリーのカードの下と、ランキングの画面" alt="ランキングの図。ギャラリーのカードの下の段に図の16の「ランキング」がある。押すとランキングの画面が開き、順位・名前・タイムが縦に並ぶ。名前の下に、図の15の「ノーミス・ノーアシスト」の印が付く。">
    <Row c="between"><Txt c="dim">○回遊ばれた</Txt><Row><Txt n={16}>ランキング →</Txt><Txt>遊ぶ →</Txt></Row></Row>
    <Box>
      <Txt c="big">ランキング</Txt>
      <Row c="between line"><Row><Txt>1</Txt><Col><Txt>名前</Txt><Txt n={15}>ノーミス・ノーアシスト</Txt></Col></Row><Txt>1:23</Txt></Row>
      <Row c="between line"><Row><Txt>2</Txt><Col><Txt>名前</Txt><Txt c="dim">ノーミス・2文字見た</Txt></Col></Row><Txt>2:34</Txt></Row>
    </Box>
  </Fig>
);

export const CreateFig = () => (
  <Fig cap="パズルギャラリーの「作る」と、問題を作る画面" alt="問題を作る画面の図。パズルギャラリーの右上に図の17の「作る」がある。押すと作る画面が開き、右上に「作る」と図の20の「試す」の切り替え、その下に組まれたマス目と図の19の「マス目をいじる」、図の18の【 】で答えを囲んで書く欄、答えの一覧が並ぶ。画面の一番下に図の21の「公開の準備」がある。">
    <Row c="between"><Txt>パズルギャラリー</Txt><Txt n={17}>作る →</Txt></Row>
    <Box>
      <Row c="between"><Txt>クロスワードパズル作成</Txt><Row><Btn>作る</Btn><Btn n={20}>試す</Btn></Row></Row>
      <Row c="between line"><Cells cols={4} size="1.2em" rows={["_□__", "□□□□", "_□__"]} /><Txt n={19}>マス目をいじる</Txt></Row>
      <Field n={18}>カギの文【答え】カギの文</Field>
      <Row><Btn>【 】</Btn><Btn>｜</Btn><Btn>→</Btn></Row>
      <Field>答え</Field>
      <Field>答え</Field>
      <Btn n={21}>公開の準備</Btn>
    </Box>
  </Fig>
);

export const HintFig = () => (
  <Fig cap="答えを押すと開く、カギとヒントの画面" alt="カギとヒントの画面の図。上に答えの名前と「閉じる」がある。その下に図の22の「カギ」の文を書く欄、図の23の「ヒント」の動画の住所と開始時刻の欄、動画が続く。">
    <Row c="between"><Txt>「答え」のカギとヒント</Txt><Btn>閉じる</Btn></Row>
    <Txt n={22}>カギ</Txt><Field>カギの文</Field>
    <Txt n={23}>ヒント</Txt><Field>YouTube 動画の住所</Field>
    <Row><Txt>開始時刻</Txt><Field>0:00</Field><Btn>今の位置にする</Btn></Row>
    <Video />
  </Fig>
);

export const PublishFig = () => (
  <Fig cap="「公開の準備」を押すと開く窓" alt="公開する窓の図。上から、図の24の「題名」の欄、「作った人の名前（任意）」の欄、「タグ（任意・10個まで）」の欄、「初めての人向け」の印があり、一番下に図の25の「公開する」のボタンがある。">
    <Row c="between"><Txt c="big">公開する</Txt><Btn>閉じる</Btn></Row>
    <Txt n={24}>題名</Txt><Field>問題の題名</Field>
    <Txt>作った人の名前（任意）</Txt><Field>空欄なら「名無し」</Field>
    <Txt>タグ（任意・10個まで）</Txt><Row><Field c="grow">入力して「追加」</Field><Btn>追加</Btn></Row>
    <Row><Ico i="check" /><Txt>初めての人向け</Txt></Row>
    <Btn n={25}>公開する</Btn>
  </Fig>
);

export const MineFig = () => (
  <Fig cap="「自分が作った問題」の画面" alt="自分が作った問題の図。遊ばれた回数が1回以上の問題には「開く」、図の27の「ヒントを直す」、「消す」が並ぶ。遊ばれた回数が0の問題には「開く」、図の26の「組み直す」、図の28の「消す」が並ぶ。">
    <Col><Txt>問題の題名</Txt><Txt c="dim">遊ばれた回数 3</Txt><Row><Btn>開く</Btn><Btn n={27}>ヒントを直す</Btn><Btn>消す</Btn></Row></Col>
    <Col c="line"><Txt>問題の題名</Txt><Txt c="dim">遊ばれた回数 0</Txt><Row><Btn>開く</Btn><Btn n={26}>組み直す</Btn><Btn n={28}>消す</Btn></Row></Col>
  </Fig>
);

export const TransferFig = () => (
  <Fig cap="「自分が作った問題」の下の、別の端末へ引き継ぐ欄" alt="別の端末へ引き継ぐ欄の図。図の29の「合言葉を出す」のボタンがあり、その下に図の30の「別の端末で出した合言葉」を入れる欄と「引き継ぐ」のボタンが並ぶ。">
    <Txt>別の端末へ引き継ぐ</Txt>
    <Row><Btn n={29}>合言葉を出す</Btn></Row>
    <Txt n={30}>別の端末で出した合言葉</Txt>
    <Row><Field c="grow">　</Field><Btn>引き継ぐ</Btn></Row>
  </Fig>
);
