/**
 * 遊び方の一覧（ルールブックの棚）。
 * 今は「選択肢から選ぶ」の1つだけ。1つしかない間は、遊び方を選ぶ画面も入口も出さない。
 * 遊び方を足す時は、PlayMode を作ってここに並べる（土台は変えない）。
 */
import type { PlayMode } from "../stage/types";
import { choiceMode } from "./choice/ChoiceMode";

export const MODES: PlayMode[] = [choiceMode];
export const DEFAULT_MODE: PlayMode = choiceMode;
