/**
 * 参加者の色のアイコン。名前の代わりに使う（名前は入れさせない）。
 * 赤はサイトの決まりで「危ない・締め切り」専用なので使わない。部屋の上限【仮】8人と同じ数だけ用意する。
 */
export const MEMBER_COLORS = [
  "#2f6fde",
  "#1f9d55",
  "#e08a00",
  "#8a4fd8",
  "#e0579b",
  "#0a9fa5",
  "#5f6670",
  "#b38f00",
] as const;

export const ROOM_CAPACITY = MEMBER_COLORS.length;

export function isMemberColor(c: unknown): c is string {
  return typeof c === "string" && (MEMBER_COLORS as readonly string[]).includes(c);
}
