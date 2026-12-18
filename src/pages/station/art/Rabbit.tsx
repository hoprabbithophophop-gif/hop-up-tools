import { useId } from "react";
import "./art.css";

type Props = { facing: "left" | "right"; walking: boolean; waving?: boolean };

/** 駅員のうさぎ。横への移動は呼ぶ側の箱で行う */
export function Rabbit({ facing, walking, waving = false }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const fur = `st-fur-${uid}`;
  const cls = ["st-svg", "st-rabbit", walking && "st-rabbit--walking", waving && "st-rabbit--waving"].filter(Boolean).join(" ");

  return (
    <svg className={cls} width="100%" viewBox="0 0 80 110" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={fur} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.35" className="st-stop-white" />
          <stop offset="1" className="st-stop-cream" />
        </linearGradient>
      </defs>
      <ellipse className="st-shadow st-r-shadow-pulse" cx="40" cy="107.6" rx="19" ry="2.4" />
      <g transform={facing === "left" ? "translate(80 0) scale(-1 1)" : undefined}>
        <g className="st-r-leg-a">
          <rect className="st-line st-f-white" x="30" y="83" width="9" height="20" rx="4.5" />
          <ellipse className="st-line st-f-cream" cx="36" cy="105.6" rx="7" ry="3.2" />
        </g>
        <g className="st-r-leg-b">
          <rect className="st-line st-f-white" x="42" y="83" width="9" height="20" rx="4.5" />
          <ellipse className="st-line st-f-cream" cx="48" cy="105.6" rx="7" ry="3.2" />
        </g>

        <g className="st-r-bob">
          <circle className="st-line st-f-cream" cx="23.5" cy="86" r="4.2" />
          <g className="st-r-arm-back">
            <rect className="st-line" fill={`url(#${fur})`} x="22" y="62" width="8" height="19" rx="4" transform="rotate(14 26 64)" />
          </g>

          <path className="st-line" fill={`url(#${fur})`} d="M26 60 Q24 76 25 88 Q26 95 40 95 Q54 95 55 88 Q56 76 54 60 Q47 56 40 56 Q33 56 26 60 Z" />
          <path className="st-line st-f-sky" d="M27 67 Q26 80 27 88 Q28 94 40 94 Q52 94 53 88 Q54 80 53 67 L46 70 L40 80 L34 70 Z" />
          <circle className="st-f-sky-d" cx="40" cy="84.5" r="1.4" />
          <circle className="st-f-sky-d" cx="40" cy="89.5" r="1.4" />

          <g>
            <g>
              <ellipse className="st-line st-f-white" cx="32" cy="18" rx="6" ry="13" transform="rotate(-10 32 30)" />
              <ellipse className="st-f-rose" cx="32" cy="18.5" rx="3" ry="9" transform="rotate(-10 32 30)" />
            </g>
            <g className="st-r-ear-tw">
              <ellipse className="st-line st-f-white" cx="48" cy="18" rx="6.2" ry="13" transform="rotate(12 48 30)" />
              <ellipse className="st-f-rose" cx="48" cy="18.5" rx="3.1" ry="9" transform="rotate(12 48 30)" />
            </g>
            <ellipse className="st-line" fill={`url(#${fur})`} cx="40" cy="41" rx="18.5" ry="16" />
            <ellipse className="st-f-cream" cx="44" cy="49" rx="6.5" ry="4.4" />
            <ellipse className="st-f-peach" cx="29.5" cy="48" rx="3.2" ry="2" />
            <ellipse className="st-f-peach" cx="54.5" cy="48" rx="2.6" ry="1.8" />
            <g className="st-r-eyes">
              <ellipse className="st-f-ink" cx="35.5" cy="42" rx="2.3" ry="2.9" />
              <ellipse className="st-f-ink" cx="49" cy="42" rx="2.3" ry="2.9" />
              <circle className="st-f-white" cx="36.3" cy="41" r="0.9" />
              <circle className="st-f-white" cx="49.8" cy="41" r="0.9" />
            </g>
            <ellipse className="st-f-ink" cx="44" cy="47.4" rx="1.7" ry="1.2" />
            <path className="st-line-thin" d="M44 48.4 V50 M41.6 50.6 Q42.8 51.9 44 50.2 Q45.2 51.9 46.4 50.6" />

            <path className="st-line st-f-sky-d" d="M28.5 28 L30.5 17 Q40 13 49.5 17 L51.5 28 Z" />
            <path className="st-f-lemon" d="M29.7 22.5 L50.3 22.5 L51 26.2 L29 26.2 Z" />
            <circle className="st-line-thin st-f-lemon-d" cx="40" cy="19" r="1.9" />
            <path className="st-line st-f-sky-d" d="M29.5 28 Q40 30.5 50 28 Q58 27.4 61 30.4 Q55 33 44 32.4 Q33.5 32 29.5 28 Z" />
          </g>

          <path className="st-line st-f-lemon-d" d="M40 62.5 L33.5 59 L33.5 66 Z M40 62.5 L46.5 59 L46.5 66 Z" />
          <circle className="st-line st-f-lemon-d" cx="40" cy="62.5" r="1.8" />

          <g className="st-r-arm-front">
            <rect className="st-line" fill={`url(#${fur})`} x="50" y="62" width="8" height="19" rx="4" transform="rotate(-14 54 64)" />
          </g>
        </g>
      </g>
    </svg>
  );
}
