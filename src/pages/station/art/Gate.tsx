import { useId } from "react";
import "./art.css";

const CENTERS = [52, 160, 268];

/** 自動改札の機械3台。通路の扉は開いた状態 */
export function Gate() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const face = `st-gf-${uid}`;

  return (
    <svg className="st-svg st-gate" width="100%" viewBox="0 0 320 110" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={face} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="st-stop-white" />
          <stop offset="1" className="st-stop-cream" />
        </linearGradient>
      </defs>
      {CENTERS.map((c, i) => (
        <g key={c}>
          <ellipse className="st-shadow" cx={c} cy="102" rx="32" ry="3" />
          <rect className="st-line st-f-peach-d" x={c - 31} y="60" width="8" height="13" rx="3" />
          <rect className="st-line st-f-peach-d" x={c + 23} y="60" width="8" height="13" rx="3" />
          <path className="st-line" fill={`url(#${face})`} d={`M${c - 25} 36 H${c + 25} V96 Q${c + 25} 100 ${c + 21} 100 H${c - 21} Q${c - 25} 100 ${c - 25} 96 Z`} />
          <rect className="st-f-mint" x={c - 24} y="45" width="48" height="6" />
          <rect className="st-f-lav" x={c - 24} y="88" width="48" height="11" />
          <path className="st-line-thin" d={`M${c - 25} 88 H${c + 25}`} />
          <rect className="st-line st-f-ink" x={c - 9} y="58" width="18" height="13" rx="3" />
          <path className="st-line-thin" style={{ stroke: "var(--st-mint-d, #7fcfb0)" }} d={`M${c - 4} 66.5 L${c} 62.5 L${c + 4} 66.5`} />
          <path className="st-line st-f-white" d={`M${c - 25} 36 L${c - 21} 24 H${c + 21} L${c + 25} 36 Z`} />
          <path className="st-line-thin st-f-lav" d={`M${c - 14} 33.5 L${c - 12} 27 H${c + 3} L${c + 4} 33.5 Z`} />
          <circle className="st-f-mint-d st-g-halo" style={{ animationDelay: `${-i * 0.9}s` }} cx={c + 13} cy="29.5" r="5" />
          <circle className="st-line-thin st-f-mint-d" cx={c + 13} cy="29.5" r="2.2" />
        </g>
      ))}
    </svg>
  );
}
