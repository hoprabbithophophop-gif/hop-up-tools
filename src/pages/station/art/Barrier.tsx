import { useId } from "react";
import "./art.css";

/** 工事中の柵。しまのバー2段と脚、小さな三角コーン1つ */
export function Barrier() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const stripe = `st-bs-${uid}`;
  const cone = `st-bc-${uid}`;
  const CONE = "M181 26 Q183 26 184 29 L192 70 H170 L178 29 Q179 26 181 26 Z";

  return (
    <svg className="st-svg st-barrier" width="100%" viewBox="0 0 200 80" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={stripe} patternUnits="userSpaceOnUse" width="14" height="14" patternTransform="rotate(45)">
          <rect className="st-f-white" x="0" y="0" width="14" height="14" />
          <rect className="st-f-lemon-d" x="0" y="0" width="7" height="14" />
        </pattern>
        <clipPath id={cone}><path d={CONE} /></clipPath>
      </defs>
      <ellipse className="st-shadow" cx="86" cy="76.6" rx="80" ry="2.4" />
      <ellipse className="st-shadow" cx="181" cy="76.6" rx="16" ry="2" />

      <rect className="st-line st-f-cream" x="22" y="10" width="7" height="62" rx="3" />
      <rect className="st-line st-f-cream" x="135" y="10" width="7" height="62" rx="3" />
      <rect className="st-line st-f-lav-d" x="14" y="69" width="23" height="6" rx="3" />
      <rect className="st-line st-f-lav-d" x="127" y="69" width="23" height="6" rx="3" />

      <rect className="st-line" fill={`url(#${stripe})`} x="8" y="16" width="156" height="13" rx="6.5" />
      <rect className="st-line" fill={`url(#${stripe})`} x="8" y="40" width="156" height="13" rx="6.5" />

      <path className="st-f-peach" d={CONE} />
      <g clipPath={`url(#${cone})`}>
        <rect className="st-f-white" x="160" y="39" width="40" height="7" />
        <rect className="st-f-white" x="160" y="53" width="40" height="7" />
      </g>
      <path className="st-line st-f-none" d={CONE} />
      <rect className="st-line st-f-peach-d" x="165" y="69" width="32" height="6" rx="2" />
    </svg>
  );
}
