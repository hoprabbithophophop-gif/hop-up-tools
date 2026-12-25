// お店側（形3）の店1軒の平面の絵: 石の柱と電照の広告。寸法は立体と同じ ../pillarShape.ts。足元の真ん中が原点、100 = 寸法の1
import { PANEL_H, PANEL_W, PILLAR } from "../pillarShape";

const U = 100;
/** 写真の濃さ（下に店の色が少し透ける） */
export const SHOT_ALPHA = 0.92;
const { W, TALL, FOOT, OUT, JOINT, PW, PH, MAT } = PILLAR;

/** 広告だけは、高さに合わせて縮める（MiseArt が data-ad に書く） */
export function PillarArt({ paint, stone, shot }: { paint: string; stone: string; shot?: string }) {
  const rect = (w: number, h: number) => ({ x: (-w / 2) * U, y: (-h / 2) * U, width: w * U, height: h * U });
  return (
    <>
      <rect x={(-W / 2) * U} y={-TALL * U} width={W * U} height={TALL * U} fill={`url(#${stone})`} />
      {Array.from({ length: Math.floor((TALL - FOOT) / JOINT) }, (_, i) => (
        <rect key={i} x={(-W / 2) * U} y={-(FOOT + (i + 1) * JOINT) * U} width={W * U} height={1.6} fill="#2b2823" />
      ))}
      <rect x={(-W / 2 - OUT) * U} y={-FOOT * U} width={(W + OUT * 2) * U} height={FOOT * U} fill="#37332e" />
      <rect x={(-W / 2 - OUT) * U} y={-FOOT * U} width={(W + OUT * 2) * U} height={1.6} fill="#6b6455" />
      <g data-ad>
        <rect {...rect(PANEL_W, PANEL_H)} fill="#1b1f29" stroke="#c9a45c" strokeWidth={1.4} />
        <rect {...rect(PW + MAT * 2, PH + MAT * 2)} style={{ fill: paint }} />
        {shot && <image href={shot} {...rect(PW, PH)} preserveAspectRatio="xMidYMid meet" opacity={SHOT_ALPHA} />}
      </g>
    </>
  );
}
