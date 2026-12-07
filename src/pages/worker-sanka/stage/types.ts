/**
 * 土台（ゲーム盤とコマ）と遊び方（ルールブック）の継ぎ目。
 *
 * 土台が持つもの: 合言葉の部屋・参加者の色・お題・動画の再生位置・コールの秒・
 *   「曲の前／曲の最中／曲の後」の区切り・点数の集計と表示・部屋の回覧板。
 * 遊び方が持つもの: 画面のどこで何を答えさせるか・点数の付け方。
 *
 * 遊び方を差し替えても、土台はそのまま使える。遊び方は ModeContext だけを通して土台に触る。
 */
import type { ComponentType } from "react";
import type { Call } from "./song";
import type { Topic } from "./topics";

/** 曲の前・曲の最中・曲の後。端末ごとの動画の秒で決まる（人によって数秒ずれてよい） */
export type Phase = "before" | "during" | "after";

export type Member = {
  /** 部屋の中での印。タブを開くたびに変わり、どこにも残さない */
  key: string;
  /** 色のアイコン */
  color: string;
  isMe: boolean;
  /** 部屋を作った人（いちばん先に入った人）。お題を決める */
  isHost: boolean;
  phase: Phase;
};

/** 回覧板で届いた知らせ */
export type RoomMessage = {
  /** どの知らせか（遊び方が自由に決める） */
  type: string;
  /** 送った人の印 */
  from: string;
  /** 特定の人にだけ渡した知らせなら true */
  direct: boolean;
  body: unknown;
};

export type ModeContext = {
  /** 自分の印 */
  me: string;
  /** 部屋にいる人（1人遊びなら自分だけ） */
  members: Member[];
  /** 1人遊びか */
  solo: boolean;
  /** この回のお題（曲が始まったら、その回の終わりまで変わらない） */
  topic: Topic;
  phase: Phase;
  /** コール11か所の秒 */
  calls: Call[];
  /** 今の動画の秒。読めない時は null。判定は必ずこれを使う（壁の時計は使わない） */
  getVideoSec: () => number | null;
  /** もう一度遊ぶたびに増える番号。遊び方は番号が変わったら答えを消す */
  playId: number;
  /** 点数を土台に渡す。「誰に何点」だけ。付け方は遊び方が決める */
  reportScores: (scores: Record<string, number>) => void;
  /** 回覧板: 部屋の全員に回す */
  sendAll: (type: string, body: unknown) => void;
  /** 回覧板: 特定の人にだけ渡す */
  sendTo: (to: string, type: string, body: unknown) => void;
  /** 回覧板の知らせを受け取る。戻り値を呼ぶと受け取りをやめる */
  onMessage: (handler: (m: RoomMessage) => void) => () => void;
};

export type PlayMode = {
  id: string;
  /** 遊び方の画面。曲の前・最中・後のどれでも、ctx.phase を見て自分で出し分ける */
  Component: ComponentType<{ ctx: ModeContext }>;
};
