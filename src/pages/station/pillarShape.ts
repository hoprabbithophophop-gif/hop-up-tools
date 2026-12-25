// お店側（形3）の1軒の形: 駅の太い柱と、その面に付いた電照の広告（2026-12-26 Hop の決定「柱に見えるから柱の広告みたいにしたら？」）。
// 立体（three/pillar.ts）と平面の絵（art/PillarArt.tsx）で同じ寸法を使う。単位は柱の幅 = 1.6
export const PILLAR = {
  W: 1.6,
  /** 柱は天井の方まで続く（画面の上で切れて見える長さ） */
  TALL: 10,
  DEPTH: 1,
  /** 足元の台石の高さ・張り出し */
  FOOT: 0.17,
  OUT: 0.05,
  /** 石の継ぎ目の間隔 */
  JOINT: 0.62,
  /** 広告と、台石・箱の上の端との一番狭い空き */
  GAP: 0.12,
  /** 広告の絵（280×400 の写真を切らずに出す）と、店の色の余白・枠の太さ */
  PW: 1.17,
  PH: (1.17 * 400) / 280,
  MAT: 0.055,
  FRAME: 0.04,
};
const RIM = (PILLAR.MAT + PILLAR.FRAME) * 2;
export const PANEL_W = PILLAR.PW + RIM;
export const PANEL_H = PILLAR.PH + RIM;
/** 箱の高さ h（柱の幅 1.6 に対して）に収まる、広告の大きさの倍率 */
export const panelScale = (h: number) => Math.min(1, Math.max(0.2, (h - PILLAR.FOOT - PILLAR.GAP * 2) / PANEL_H));
/** 広告の真ん中の高さ: 台石の上から箱の上の端までの真ん中 */
export const panelMid = (h: number) => (PILLAR.FOOT + h) / 2;
