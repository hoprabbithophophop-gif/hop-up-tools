import { useId, type CSSProperties } from "react";
import "./art.css";

type Props = { color: string; colorDark: string; arrived: boolean };

const BODY = "M24 8 H258 C292 8 308 30 312 56 C314 70 310 84 294 84 H24 C14 84 8 78 8 68 V24 C8 14 14 8 24 8 Z";
const WINDSHIELD = "M252 18 H272 C288 18 298 28 302 40 C303 44 301 46 297 46 H252 C249 46 248 44 248 41 V23 C248 20 249 18 252 18 Z";
const SIDE_WINDOWS = [26, 80, 196];
const DOOR_WINDOWS = [145, 161];
const WHEELS = [52, 74, 236, 258];

/** 横から見た1両の電車。入線の横移動は呼ぶ側の箱で行う */
export function Train({ color, colorDark, arrived }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const bodyClip = `st-tb-${uid}`;
  const glassClip = `st-tg-${uid}`;
  const gloss = `st-tl-${uid}`;
  const glass = `st-tw-${uid}`;
  const style = { "--st-train": color, "--st-train-d": colorDark } as CSSProperties;
  const cls = arrived ? "st-svg st-train st-train--arrived" : "st-svg st-train";

  const windowRects = (cn: string, fill?: string) => (
    <>
      {SIDE_WINDOWS.map((x) => <rect key={`s${x}`} className={cn} fill={fill} x={x} y="18" width="44" height="28" rx="7" />)}
      {DOOR_WINDOWS.map((x) => <rect key={`d${x}`} className={cn} fill={fill} x={x} y="20" width="12" height="24" rx="4" />)}
      <path className={cn} fill={fill} d={WINDSHIELD} />
    </>
  );

  return (
    <svg className={cls} style={style} width="100%" viewBox="0 0 320 96" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={bodyClip}><path d={BODY} /></clipPath>
        <clipPath id={glassClip}>{windowRects("")}</clipPath>
        <linearGradient id={gloss} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="st-stop-white" stopOpacity="0.5" />
          <stop offset="0.55" className="st-stop-white" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={glass} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" className="st-stop-sky" />
          <stop offset="1" className="st-stop-white" />
        </linearGradient>
      </defs>

      <ellipse className="st-shadow" cx="160" cy="93.6" rx="148" ry="2.4" />

      <rect className="st-line st-f-cream" x="100" y="1.6" width="40" height="8" rx="3" />
      <rect className="st-line st-f-lav" x="206" y="3" width="26" height="7" rx="3" />

      <rect className="st-line st-f-lav-d" x="40" y="78" width="46" height="7" rx="3" />
      <rect className="st-line st-f-lav-d" x="224" y="78" width="46" height="7" rx="3" />
      {WHEELS.map((cx) => (
        <g key={cx} className="st-t-wheel">
          <circle className="st-line st-f-cream" cx={cx} cy="86.5" r="7" />
          <path className="st-line-thin" d={`M${cx - 4.5} 86.5 H${cx + 4.5} M${cx} 82 V91`} />
          <circle className="st-f-ink" cx={cx} cy="86.5" r="1.6" />
        </g>
      ))}

      <path className="st-f-train" d={BODY} />
      <g clipPath={`url(#${bodyClip})`}>
        <rect className="st-f-train-d" x="0" y="52" width="320" height="9" />
        <rect className="st-f-train-d" x="0" y="76" width="320" height="8" opacity="0.35" />
        <rect fill={`url(#${gloss})`} x="0" y="0" width="320" height="96" />
      </g>
      <path className="st-line st-f-none" d={BODY} />

      <rect className="st-line st-f-train" x="140" y="14" width="38" height="68" rx="5" />
      <path className="st-line-thin" d="M159 15 V81" />

      {windowRects("st-line", `url(#${glass})`)}
      <g clipPath={`url(#${glassClip})`}>
        <g className="st-t-glint">
          <polygon className="st-f-white" opacity="0.85" points="-40,10 -24,10 -54,60 -70,60" />
          <polygon className="st-f-white" opacity="0.6" points="-18,10 -12,10 -42,60 -48,60" />
        </g>
      </g>

      <circle className="st-line st-f-lemon" cx="305" cy="67" r="3.2" />
      <rect className="st-line st-f-peach-d" x="10" y="64" width="4" height="8" rx="2" />
    </svg>
  );
}
