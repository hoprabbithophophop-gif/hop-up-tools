/**
 * お題（土台が持つ）。お題ごとに、問題になる10か所の正解の動詞を順に持つ。
 * 先頭は「原曲」で、正解は原曲のコールそのもの。
 * お題と正解の一覧は【仮】の初版（Hop の依頼文 2026-12-07 のとおり）。
 */
import { CALLS, QUESTION_COUNT } from "./song";

export type Topic = {
  id: string;
  /** 画面に出すお題の名前 */
  label: string;
  /** 問題になる10か所の正解。並びはコールの順 */
  answers: string[];
};

export const TOPICS: Topic[] = [
  { id: "original", label: "原曲", answers: CALLS.slice(0, QUESTION_COUNT).map((c) => c.text) },
  { id: "lawyer", label: "弁護士", answers: ["聞く", "調べる", "まもる", "弁護する", "うったえる", "まとめる", "あらそう", "勝訴する", "ただす", "かばう"] },
  { id: "patissier", label: "パティシエ", answers: ["練る", "あわだてる", "まぜる", "かざりつける", "ふくらます", "のばす", "しぼる", "焼き上げる", "きざむ", "はかる"] },
  { id: "fisher", label: "漁師", answers: ["こぐ", "つりあげる", "もぐる", "水揚げする", "ひきよせる", "さばく", "むすぶ", "仕掛ける", "ほす", "すくう"] },
  { id: "nursery", label: "保育士", answers: ["だく", "よみきかせる", "あやす", "寝かしつける", "みまもる", "うたう", "あそぶ", "着替えさせる", "ほめる", "なだめる"] },
  { id: "carpenter", label: "大工", answers: ["うつ", "きりそろえる", "けずる", "棟上げする", "うちつける", "みがく", "たてる", "組み上げる", "はめる", "かつぐ"] },
];

export function findTopic(id: string | null | undefined): Topic | null {
  return TOPICS.find((t) => t.id === id) ?? null;
}
