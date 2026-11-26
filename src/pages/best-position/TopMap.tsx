// 上から見た会場図。入場の様子・立ち位置選び・答え合わせの色地図で同じ図を使う。
import type { Spot, Venue } from "./sim/model";
import { MEMBER_HOME_X, WOMEN_COLS, WOMEN_ROWS } from "./sim/model";

interface Props {
  venue: Venue;
  /** 人がいる場所 */
  occupied: Set<number>;
  /** 自分が立てる空き場所(選ぶ時だけ) */
  selectable?: Set<number>;
  /** 自分の場所 */
  selected?: number;
  onPick?: (spotId: number) => void;
  /** 色地図(場所ごとの 0〜1) */
  heat?: Float32Array | null;
  /** 最良の場所 */
  bestSpot?: number;
  /** 場所ごとの塗り色(入場の図で、その人の推しの衣装の色を出す) */
  tint?: Map<number, string>;
  /** 人形の衣装の色(ステージの上に、基準の立ち位置の順で印を置く) */
  memberColors?: string[];
  /** 自分の推し(印を太枠にする) */
  oshi?: number;
  label: string;
}

const S = 22; // 1メートルあたりの図の大きさ
const HALF_W = 7.4;
const TOP = -4.6;

/** 色地図の色(見えない=薄い、よく見える=濃い) */
export function heatColor(v: number): string {
  const t = Math.min(1, Math.max(0, v));
  const a = [233, 238, 240], b = [15, 105, 98];
  return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(",")})`;
}

export default function TopMap({ venue, occupied, selectable, selected, onPick, heat, bestSpot, tint, memberColors, oshi, label }: Props) {
  const mall = venue.kind === "mall";
  const bottom = mall ? 12.6 : 8.4;
  const W = HALF_W * 2 * S, H = (bottom - TOP) * S;
  const px = (x: number) => (x + HALF_W) * S;
  const pz = (z: number) => (z - TOP) * S;
  const size = 0.4 * S;
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!onPick || !selectable || selectable.size === 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W / S - HALF_W;
    const z = ((e.clientY - r.top) / r.height) * H / S + TOP;
    let best: Spot | null = null, bd = Infinity;
    for (const s of venue.spots) {
      if (!selectable.has(s.id)) continue;
      const d = (s.x - x) ** 2 + (s.z - z) ** 2;
      if (d < bd) { bd = d; best = s; }
    }
    if (best) onPick(best.id);
  };
  const wx0 = px(venue.spots[0].x) - size / 2 - 2, wz0 = pz(venue.firstRowZ) - size / 2 - 2;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={label}
      onPointerDown={pick}
      style={{ width: "100%", height: "auto", display: "block", background: "#ffffff", touchAction: "manipulation", cursor: onPick ? "pointer" : "default" }}
    >
      {venue.boxes.map((b, i) => (
        <rect key={i} x={px(b.x0)} y={pz(b.z0)} width={(b.x1 - b.x0) * S} height={(b.z1 - b.z0) * S} fill={b.kind === "stage" ? "#191c1d" : b.kind === "speaker" ? "#585f6c" : "#c6c6c6"} />
      ))}
      <text x={px(0)} y={pz(-2.6)} fill="#ffffff" fontSize="11" fontWeight="700" textAnchor="middle" dominantBaseline="middle">ステージ</text>
      {memberColors?.map((c, m) => (
        <rect key={c} x={px(MEMBER_HOME_X[m]) - 6} y={pz(-1.2) - 6} width={12} height={12} fill={c} stroke="#ffffff" strokeWidth={m === oshi ? 2.5 : 0} />
      ))}
      <rect x={wx0} y={wz0} width={WOMEN_COLS * venue.pitch * S + 4 + venue.pitch * S / 2} height={WOMEN_ROWS * venue.pitch * S + 4} fill="#edeeef" />
      <text x={wx0 + 26} y={wz0 - 3} fill="#585f6c" fontSize="9">女性限定エリア</text>
      {mall && <text x={px(-HALF_W) + 2} y={pz(0.95)} fill="#585f6c" fontSize="9">ステージ横</text>}
      {mall && <text x={px(HALF_W) - 2} y={pz(0.95)} fill="#585f6c" fontSize="9" textAnchor="end">ステージ横</text>}
      {mall && <rect x={px(-4.6)} y={pz(11)} width={9.2 * S} height={1.1 * S} fill="#f3f4f5" />}
      {mall && <text x={px(-4.6)} y={pz(10.8)} fill="#585f6c" fontSize="9">上の階</text>}
      {venue.spots.map((s) => {
        const x = px(s.x) - size / 2, y = pz(s.z) - size / 2;
        const isMe = s.id === selected;
        const occ = occupied.has(s.id);
        const can = selectable?.has(s.id);
        let fill = "none";
        if (heat) fill = heatColor(heat[s.id]);
        else if (occ) fill = tint?.get(s.id) ?? "#777777";
        else if (can) fill = "#ffffff";
        return (
          <g key={s.id}>
            {(heat || occ || can) && <rect x={x} y={y} width={size} height={size} fill={fill} stroke={can && !heat ? "#191c1d" : "none"} strokeWidth={can ? 1 : 0} />}
            {heat && occ && !isMe && <rect x={x + size / 2 - 1} y={y + size / 2 - 1} width={2} height={2} fill="#ffffff" />}
            {s.id === bestSpot && <rect x={x - 3} y={y - 3} width={size + 6} height={size + 6} fill="none" stroke="#191c1d" strokeWidth={1.5} strokeDasharray="3 2" />}
            {isMe && <rect x={x - 2} y={y - 2} width={size + 4} height={size + 4} fill={heat ? "none" : "#000000"} stroke="#000000" strokeWidth={2.5} />}
          </g>
        );
      })}
    </svg>
  );
}

/** 場所の呼び名(やり直しの記録に出す) */
export function spotLabel(venue: Venue, s: Spot): string {
  if (s.zone === "upper") return "上の階";
  if (s.zone === "side") return s.x < 0 ? "ステージ横(左)" : "ステージ横(右)";
  const side = Math.abs(s.x) < 1.2 ? "中央" : s.x < 0 ? "左" : "右";
  return `前から${s.row + 1}列目・${side}${s.women ? "(女性限定エリア)" : ""}`;
}
