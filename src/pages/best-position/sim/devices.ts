// 使っているスマホのカメラの倍率。寄った時の画質と、寄るつまみの範囲に使う。
// 出どころ: Apple の各機種の技術仕様のページ(support.apple.com/en-us/<番号>。2026-12-01 に読んだ。番号は docs/decisions.md)。
// stops = 画質が落ちない倍率(光学の段と、Apple が「光学品質」と書いている段。0.5倍の広角は入れない)。
// max = 写真のデジタルズームの最大。
import type { Lens } from "./run.ts";

export interface Device { id: string; name: string; lens: Lens }

/** わからない時・iPhone 以外の時の目安(今までと同じ。1倍のカメラで、5倍まで寄れる) */
export const UNKNOWN_DEVICE: Device = { id: "unknown", name: "わからない・iPhone 以外", lens: { stops: [1], max: 5 } };

const d = (id: string, name: string, stops: number[], max: number): Device => ({ id, name, lens: { stops, max } });

/** 新しい順 */
export const DEVICES: Device[] = [
  d("18promax", "iPhone 18 Pro Max", [1, 2, 4, 8], 40),
  d("18pro", "iPhone 18 Pro", [1, 2, 4, 8], 40),
  d("duo", "iPhone Duo", [1, 2], 10),
  d("17e", "iPhone 17e", [1, 2], 10),
  d("17promax", "iPhone 17 Pro Max", [1, 2, 4, 8], 40),
  d("17pro", "iPhone 17 Pro", [1, 2, 4, 8], 40),
  d("air", "iPhone Air", [1, 2], 10),
  d("17", "iPhone 17", [1, 2], 10),
  d("16e", "iPhone 16e", [1, 2], 10),
  d("16promax", "iPhone 16 Pro Max", [1, 2, 5], 25),
  d("16pro", "iPhone 16 Pro", [1, 2, 5], 25),
  d("16plus", "iPhone 16 Plus", [1, 2], 10),
  d("16", "iPhone 16", [1, 2], 10),
  d("15promax", "iPhone 15 Pro Max", [1, 2, 5], 25),
  d("15pro", "iPhone 15 Pro", [1, 2, 3], 15),
  d("15plus", "iPhone 15 Plus", [1, 2], 10),
  d("15", "iPhone 15", [1, 2], 10),
  d("14promax", "iPhone 14 Pro Max", [1, 2, 3], 15),
  d("14pro", "iPhone 14 Pro", [1, 2, 3], 15),
  d("14plus", "iPhone 14 Plus", [1], 5),
  d("14", "iPhone 14", [1], 5),
  d("se3", "iPhone SE(第3世代)", [1], 5),
  d("13promax", "iPhone 13 Pro Max", [1, 3], 15),
  d("13pro", "iPhone 13 Pro", [1, 3], 15),
  d("13", "iPhone 13", [1], 5),
  d("13mini", "iPhone 13 mini", [1], 5),
  d("12promax", "iPhone 12 Pro Max", [1, 2.5], 12),
  d("12pro", "iPhone 12 Pro", [1, 2], 10),
  d("12", "iPhone 12", [1], 5),
  d("12mini", "iPhone 12 mini", [1], 5),
  d("se2", "iPhone SE(第2世代)", [1], 5),
  d("11promax", "iPhone 11 Pro Max", [1, 2], 10),
  d("11pro", "iPhone 11 Pro", [1, 2], 10),
  d("11", "iPhone 11", [1], 5),
];

export function deviceById(id: string): Device {
  return DEVICES.find((x) => x.id === id) ?? UNKNOWN_DEVICE;
}

/** 「きれいに撮れる倍率」の言い方(例: 1倍・2倍・5倍) */
export function stopsText(lens: Lens): string {
  return lens.stops.map((s) => `${s}倍`).join("・");
}
