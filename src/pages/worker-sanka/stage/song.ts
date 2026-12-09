/**
 * 曲と動画の決まりごと（土台が持つ）。
 *
 * コールの秒は、集約センターの棚に入れる採譜の結果と同じ中身の写し。
 * 集約センターが公開されていなくても、このゲームはこの写しだけで動く。
 */

/** 遊ぶ動画: ハロ！ステ#556 */
export const VIDEO = {
  videoId: "dg0bDqJJANo",
} as const;

/** 動画のどこからどこまでを流すか。頭を合わせる所＝曲の始まり（この秒を過ぎて流れたら「曲の最中」） */
export type SongRange = { startSec: number; endSec: number };

/**
 * ショート（最初から選んである）: 14:38〜15:07。フル: 12:10〜16:17。
 * Hop の言葉（2026-12-09）「始まるまでが長いので14:38ぐらいから15:07ぐらいまでにしてほしい」
 * 「フルバージョンを見る場合は12:10〜16:17までをトグルスイッチで切り替えられるように」
 */
export const RANGES = {
  short: { startSec: 878, endSec: 907 },
  full: { startSec: 730, endSec: 977 },
} as const satisfies Record<string, SongRange>;

export type Call = {
  /** 原曲のコールの文字 */
  text: string;
  /**
   * そのコールの1音目を声に出す瞬間（動画の秒）。ここで3択が開く。
   * Hop の採譜（2026-12-09 00:04 に送られた3回目。集約センターの直し後の版で41音そろった物）の、各コールの1音目の秒。
   */
  sec: number;
  /**
   * そのコールの最後の1音を声に出す瞬間（動画の秒）。同じ採譜の、各コールの最後の文字の秒。
   * 判定の締め切り（言い終える前。Hop 決定・2026-12-09）。
   */
  endSec: number;
};

/** 締め切りの秒が採譜の結果か、仮の置き値か。仮の間は画面の動きは試せるが、本番の判定には使えない */
export const CALL_SECS_PROVISIONAL = false;

// コールは 892〜905秒の約12秒に詰まっていて、コールどうしの間は約1秒
const CALL_SECS = [892.11, 893.19, 894.11, 895.1, 896.04, 896.97, 897.84, 898.78, 900.04, 900.7, 902.52];
const CALL_END_SECS = [892.59, 893.83, 894.58, 895.62, 896.7, 897.4, 898.34, 899.56, 900.29, 901.37, 904.44];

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
export const CALLS: Call[] = CALL_TEXTS.map((text, i) => ({ text, sec: CALL_SECS[i], endSec: CALL_END_SECS[i] }));

/** 問題になるか所の数（最後の1か所を除く） */
export const QUESTION_COUNT = CALLS.length - 1;

/** 最後の、全お題で共通のコール */
export const FINAL_CALL = CALLS[CALLS.length - 1];
