// スマートフォンを横にした時に道具の画面を隠す仕組み（components/PortraitOnly.tsx）の、今の状態。
// 合図は横にした瞬間の1回だけなので、後から始まる物（動画の再生・クロスワードのタイム）は、始める時にここを見る
/** 横にされて画面を隠した時の合図 */
export const SIDEWAYS_EVENT = "portrait-only:sideways";
/** 縦に戻って画面が見えた時の合図 */
export const UPRIGHT_EVENT = "portrait-only:upright";

let hidden = false;
/** 今、横にされて道具の画面が隠れているか。隠れている間は動画を始めない（見えないプレーヤーで再生しない。YouTube API 規約） */
export const isHiddenSideways = () => hidden;
export const setHiddenSideways = (v: boolean) => { hidden = v; };
