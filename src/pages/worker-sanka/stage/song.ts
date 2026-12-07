/**
 * 曲と動画の決まりごと（土台が持つ）。
 *
 * コールの秒は、集約センターの棚に入れる採譜の結果と同じ中身の写し。
 * 集約センターが公開されていなくても、このゲームはこの写しだけで動く。
 */

/** 遊ぶ動画: ハロ！ステ#556。曲は 731秒から（目視: 曲名の字幕）、977秒で止める（975.5秒は拍手、978秒はスタジオ） */
export const VIDEO = {
  videoId: "dg0bDqJJANo",
  songStartSec: 731,
  songEndSec: 977,
  /** 動画を読み込んだ時に頭を合わせておく所。曲の少し前から見せる【仮】5秒前 */
  cueFromSec: 726,
} as const;

export type Call = {
  /** 原曲のコールの文字 */
  text: string;
  /**
   * 判定の締め切り（動画の秒）。そのコールの1音目を声に出す瞬間。
   * 【仮】Hop の採譜がまだなので、曲の中に等間隔で置いた見込みの値。採譜の結果が出たら差し替える。
   */
  sec: number;
};

/** 締め切りの秒が採譜の結果か、仮の置き値か。仮の間は画面の動きは試せるが、本番の判定には使えない */
export const CALL_SECS_PROVISIONAL = true;

const PROVISIONAL_SECS = [760, 778, 796, 814, 832, 850, 868, 886, 904, 922, 950];

const CALL_TEXTS = [
  "あせ",
  "スポーツ",
  "まもる",
  "楽しませる",
  "みちびく",
  "運ぶ",
  "つくる",
  "組み立てる",
  "こわす",
  "さがす",
  "応援してる",
];

/** コール11か所。最後の「応援してる」は全お題で共通の決まったコール（問題にしない） */
export const CALLS: Call[] = CALL_TEXTS.map((text, i) => ({ text, sec: PROVISIONAL_SECS[i] }));

/** 問題になるか所の数（最後の1か所を除く） */
export const QUESTION_COUNT = CALLS.length - 1;

/** 最後の、全お題で共通のコール */
export const FINAL_CALL = CALLS[CALLS.length - 1];
