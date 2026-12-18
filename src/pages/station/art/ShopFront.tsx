import { useId, type CSSProperties } from "react";
import "./art.css";

type Props = { color: string; colorDark: string };

const STRIPE_W = 19;
const STRIPES = Array.from({ length: 8 }, (_, i) => 4 + i * STRIPE_W);
const R = STRIPE_W / 2;
const OUTLINE =
  `M4 12 H156 V32 ` +
  STRIPES.slice().reverse().map((x) => `A${R} ${R} 0 0 1 ${x} 32`).join(" ") +
  " Z";

/**
 * 小さなお店の正面の外枠。中は透明で、呼ぶ側が HTML を重ねる。
 * 縦横比は 160:150 のまま使う。重ねてよい空き場所は 上29% 左右11% 下30% の内側
 */
export function ShopFront({ color, colorDark }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gloss = `st-sg-${uid}`;
  const style = { "--st-shop": color, "--st-shop-d": colorDark } as CSSProperties;

  return (
    <svg className="st-svg st-shop" style={style} width="100%" viewBox="0 0 160 150" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gloss} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="st-stop-white" stopOpacity="0.45" />
          <stop offset="0.6" className="st-stop-white" stopOpacity="0" />
        </linearGradient>
      </defs>
      <ellipse className="st-shadow" cx="80" cy="147.6" rx="76" ry="2.2" />

      <rect className="st-line st-f-cream" x="9" y="30" width="8" height="82" rx="2" />
      <rect className="st-line st-f-cream" x="143" y="30" width="8" height="82" rx="2" />

      {STRIPES.map((x, i) => (
        <path
          key={x}
          className={i % 2 === 0 ? "st-f-shop" : "st-f-white"}
          d={`M${x} 12 H${x + STRIPE_W} V32 A${R} ${R} 0 0 1 ${x} 32 Z`}
        />
      ))}
      <path fill={`url(#${gloss})`} d={OUTLINE} />
      <path className="st-line st-f-none" d={OUTLINE} />
      <rect className="st-line st-f-shop-d" x="2" y="4" width="156" height="9" rx="4.5" />

      <rect className="st-line st-f-shop" x="6" y="114" width="148" height="31" rx="4" />
      <rect fill={`url(#${gloss})`} x="6" y="114" width="148" height="31" rx="4" />
      <rect className="st-f-white" opacity="0.35" x="14" y="121" width="132" height="18" rx="3" />
      <rect className="st-line st-f-shop-d" x="3" y="107" width="154" height="8" rx="3" />
    </svg>
  );
}
