import { useId } from "react";
import "./art.css";

/** 壁際に立つ案内端末。glow の間は画面がふわっと明るくなる */
export function Kiosk({ glow = false }: { glow?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const screen = `st-ks-${uid}`;
  const post = `st-kp-${uid}`;
  const cls = glow ? "st-svg st-kiosk st-kiosk--glow" : "st-svg st-kiosk";

  return (
    <svg className={cls} width="100%" viewBox="0 0 70 120" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={screen} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" className="st-stop-lamp" />
          <stop offset="1" className="st-stop-lamp-d" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id={post} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" className="st-stop-iron-l" />
          <stop offset="1" className="st-stop-iron" />
        </linearGradient>
      </defs>
      <ellipse className="st-shadow" cx="35" cy="116" rx="22" ry="3" />
      <rect className="st-f-lamp st-k-halo" x="2" y="1" width="66" height="72" rx="15" />
      <rect className="st-line" fill={`url(#${post})`} x="29" y="62" width="12" height="46" />
      <rect className="st-line st-f-brass" x="17" y="106" width="36" height="8" rx="4" />
      <rect className="st-line st-f-iron-l" x="7" y="6" width="56" height="62" rx="10" />
      <rect className="st-line" fill={`url(#${screen})`} x="13" y="12" width="44" height="44" rx="6" />
      <circle className="st-f-iron" cx="35" cy="27" r="7" />
      <path className="st-f-iron" d="M21.5 52 Q21.5 38.5 35 38.5 Q48.5 38.5 48.5 52 Q48.5 54 46.5 54 H23.5 Q21.5 54 21.5 52 Z" />
      <rect className="st-f-lamp st-k-flash" x="13" y="12" width="44" height="44" rx="6" />
      <rect className="st-f-brass" x="27" y="60" width="16" height="3" rx="1.5" />
    </svg>
  );
}
