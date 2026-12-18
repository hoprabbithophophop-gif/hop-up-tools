import { useId } from "react";
import "./art.css";

type Props = { facing: "left" | "right"; walking: boolean; waving?: boolean };

// 立体のうさぎ（three/rabbit.ts）と同じ装い: 濃紺の長いコート・真鍮の2列ボタン・制帽・提げたランタン
const COAT = "#233364";
const COAT_D = "#151d36";
const FUR = "#ece6da";
const FUR_D = "#c9c1b2";
const BRASS = "#c9a45c";
const BRASS_L = "#e4c88a";
const EAR_IN = "#a88a84";
const EYE = "#1a0f10";
const THIN = { strokeWidth: 1.5 };

/** 駅員のうさぎ。横への移動は呼ぶ側の箱で行う */
export function Rabbit({ facing, walking, waving = false }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const fur = `st-furd-${uid}`;
  const coat = `st-coatd-${uid}`;
  const lamp = `st-lampd-${uid}`;
  const cls = ["st-svg", "st-rabbit", walking && "st-rabbit--walking", waving && "st-rabbit--waving"].filter(Boolean).join(" ");

  return (
    <svg className={cls} width="100%" viewBox="0 0 80 110" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={fur} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.3" stopColor={FUR} />
          <stop offset="1" stopColor={FUR_D} />
        </linearGradient>
        <linearGradient id={coat} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={COAT_D} />
          <stop offset="0.55" stopColor={COAT} />
          <stop offset="1" stopColor={COAT_D} />
        </linearGradient>
        <radialGradient id={lamp}>
          <stop offset="0" stopColor="#ffd89a" stopOpacity="0.6" />
          <stop offset="1" stopColor="#ffc27a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse className="st-shadow st-r-shadow-pulse" cx="40" cy="107.6" rx="17" ry="2.2" />
      <g transform={facing === "left" ? "translate(80 0) scale(-1 1)" : undefined}>
        <g className="st-r-leg-a">
          <rect className="st-line" style={THIN} fill={COAT_D} x="31.5" y="82" width="6.5" height="20" rx="3" />
          <ellipse className="st-line" style={THIN} fill={FUR} cx="37" cy="104.8" rx="7" ry="2.6" />
        </g>
        <g className="st-r-leg-b">
          <rect className="st-line" style={THIN} fill={COAT_D} x="42.5" y="82" width="6.5" height="20" rx="3" />
          <ellipse className="st-line" style={THIN} fill={FUR} cx="48" cy="104.8" rx="7" ry="2.6" />
        </g>

        <g className="st-r-bob">
          {/* 奥の腕と、提げたランタン */}
          <g className="st-r-arm-back" style={{ transformOrigin: "30px 52px" }}>
            <g transform="rotate(16 30 52)">
              <rect className="st-line" style={THIN} fill={COAT_D} x="26.5" y="50" width="7" height="25" rx="3.5" />
              <circle className="st-line" style={THIN} fill={FUR_D} cx="30" cy="76.5" r="2.6" />
              <circle cx="30" cy="86" r="9" fill={`url(#${lamp})`} />
              <path d="M30 78.5 V80.5" stroke={BRASS} strokeWidth="0.9" />
              <path d="M27 81.5 L30 79.8 L33 81.5 Z" fill={BRASS} />
              <rect x="27.3" y="81.5" width="5.4" height="7" rx="0.8" fill="#ffd89a" stroke={BRASS} strokeWidth="0.9" />
              <path d="M30 81.5 V88.5" stroke={BRASS} strokeWidth="0.6" opacity="0.8" />
              <rect x="26.8" y="88.4" width="6.4" height="1.4" fill={BRASS} />
            </g>
          </g>

          {/* 長いコート */}
          <path className="st-line" style={THIN} fill={`url(#${coat})`} d="M30 50 Q40 46 50 50 L52.5 68 Q55.5 80 57 88.5 Q40 91.5 23 88.5 Q24.5 80 27.5 68 Z" />
          <path d="M40 54 L40 90" stroke={COAT_D} strokeWidth="1" />
          <path d="M33 50.5 L40 60 L37 51 Z M47 50.5 L40 60 L43 51 Z" fill={COAT_D} />
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <circle fill={BRASS_L} cx="36.6" cy={62 + i * 6} r="1.15" />
              <circle fill={BRASS_L} cx="43.4" cy={62 + i * 6} r="1.15" />
            </g>
          ))}
          <ellipse fill="#efe6d2" cx="40" cy="51" rx="3" ry="2.2" />

          {/* 頭（耳は帽子の後ろから） */}
          <g>
            <g>
              <ellipse className="st-line" style={THIN} fill={FUR} cx="36" cy="13.5" rx="3.6" ry="11" transform="rotate(-8 36 24)" />
              <ellipse fill={EAR_IN} cx="36" cy="14" rx="1.6" ry="7.5" transform="rotate(-8 36 24)" />
            </g>
            <g className="st-r-ear-tw">
              <ellipse className="st-line" style={THIN} fill={FUR} cx="46" cy="13" rx="3.8" ry="11.5" transform="rotate(10 46 24)" />
              <ellipse fill={EAR_IN} cx="46" cy="13.5" rx="1.7" ry="7.8" transform="rotate(10 46 24)" />
            </g>
            <ellipse className="st-line" style={THIN} fill={`url(#${fur})`} cx="41" cy="37" rx="10.5" ry="11" />
            <ellipse fill={FUR_D} opacity="0.55" cx="45.5" cy="43" rx="5.2" ry="3.4" />
            <g className="st-r-eyes">
              <ellipse fill={EYE} cx="37" cy="36" rx="1.1" ry="1.5" />
              <ellipse fill={EYE} cx="45.2" cy="36" rx="1.3" ry="1.7" />
              <circle fill="#f4efe6" cx="45.6" cy="35.4" r="0.35" />
            </g>
            <ellipse fill="#8c6662" cx="48.6" cy="41.2" rx="1.2" ry="0.8" />
            <path className="st-line-thin" style={{ strokeWidth: 1 }} d="M48.4 42 V43.3 M46.6 44 Q47.6 44.8 48.4 43.5" />

            {/* 制帽 */}
            <path className="st-line" style={THIN} fill={COAT} d="M30.5 30 L31.6 22.5 Q41 18.8 50.4 22.5 L51.5 30 Z" />
            <path fill={COAT_D} d="M31 27 L51 27 L51.5 30 L30.5 30 Z" />
            <path d="M31 27 L51 27" stroke={BRASS} strokeWidth="0.9" />
            <circle className="st-line-thin" style={{ strokeWidth: 0.8 }} fill={BRASS_L} cx="41" cy="24.2" r="1.7" />
            <path className="st-line" style={THIN} fill="#07080c" d="M31 30 Q41 32 51 30 Q57 30 59.5 32.4 Q52.5 34 42 33.4 Q34 33 31 30 Z" />
          </g>

          {/* 手前の腕 */}
          <g className="st-r-arm-front" style={{ transformOrigin: "50px 52px" }}>
            <g transform="rotate(-10 50 52)">
              <rect className="st-line" style={THIN} fill={COAT} x="46.5" y="50" width="7" height="25" rx="3.5" />
              <path d="M46.8 71.5 H53.2" stroke={BRASS} strokeWidth="0.9" />
              <circle className="st-line" style={THIN} fill={FUR} cx="50" cy="76.5" r="2.6" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}
