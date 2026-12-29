// ありがとビートの説明のページの図。並びは ArigatoBeatQuizPage の画面と同じ。コールの文字は書かず「コール」とする
import { Box, Btn, Col, Fig, Mark, Row, Txt, Video } from "../../components/Fig";

export const LevelFig = () => (
  <Fig cap="最初の画面" alt="上に動画、その下に図の1の「レベル1 コールを見ながら」と、図の2の「レベル2 答えなしで思い出す」のボタンが縦に並ぶ。一番下に「ありがとビートについて」のリンクがある。">
    <Video />
    <Box><Txt n={1}>▶ レベル1</Txt><Txt c="dim">コールを見ながら</Txt></Box>
    <Box><Txt n={2}>▶ レベル2</Txt><Txt c="dim">答えなしで思い出す</Txt></Box>
    <Row c="center"><Txt c="dim"><u>ありがとビートについて</u> →</Txt></Row>
  </Fig>
);

export const CallFig = () => (
  <Fig cap="練習中の画面" alt="右上に図の6の「やめる」、その下に動画がある。動画の下の横長の帯に、図の3のコールのバーが右にあり、真ん中に図の4の縦線が立つ。帯の下に、図の5の選択肢のボタンが3つ横に並ぶ。">
    <Row c="between"><Txt>コール練習クイズ</Txt><Btn n={6}>やめる</Btn></Row>
    <Video />
    <div className="fg-box"><Row><Txt c="grow right"><Mark n={4} /></Txt><span className="fg-vline" /><Txt c="grow right">← <Mark n={3} /><Btn c="nw">コール</Btn></Txt></Row></div>
    <Row><Btn n={5} c="grow">コール</Btn><Btn c="grow">コール</Btn><Btn c="grow">コール</Btn></Row>
  </Fig>
);

export const ResultFig = () => (
  <Fig cap="結果の画面" alt="動画の下に、図の10の「レベル1」「レベル2」の切り替え、図の7の「正解タイミング」の数が並ぶ。その下に、図の8の曲の場面ごとのコールの一覧があり、1つずつに「見返す」のボタンが付く。一番下に、図の9の「もう一回」、「レベル選択へ戻る」、図の11の「𝕏 でシェアする」が縦に並ぶ。">
    <Video />
    <Row c="center"><Btn n={10}>レベル1</Btn><Btn>レベル2</Btn></Row>
    <Row c="center"><Txt n={7}>正解タイミング</Txt></Row>
    <Row c="center"><Txt c="big">○ / ○</Txt></Row>
    <Txt n={8}>イントロ（○）</Txt>
    <Box><Row c="between"><Txt>0:00 コール</Txt><Txt c="dim">押せてない</Txt></Row><Btn>▶ 見返す（動画＋5,6,7,8カウントイン）</Btn></Box>
    <Col><Btn n={9}>もう一回（レベル1）</Btn><Btn>レベル選択へ戻る</Btn><Btn n={11}>𝕏 でシェアする</Btn></Col>
  </Fig>
);

export const ReviewFig = () => (
  <Fig cap="結果の画面の「見返す」と、押した時の画面" alt="一番上が、結果の画面に並ぶコールの、図の12の「見返す」のボタン。押すと開く画面では、動画の下に、曲の場面とコールの文字と「閉じる」が並び、その下に図の13の5・6・7・8の数字が出る欄がある。">
    <Btn n={12}>▶ 見返す（動画＋5,6,7,8カウントイン）</Btn>
    <Video />
    <Box><Row c="between"><Txt>イントロ コール</Txt><Btn>閉じる</Btn></Row><Row c="center"><Txt n={13}>▶ 再生中… 5・6・7・8 →</Txt></Row></Box>
  </Fig>
);
