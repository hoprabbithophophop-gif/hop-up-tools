// 親指で動かす縦のつまみ(0〜1)。押した所へ動き、なぞると付いてくる。キーボードの上下でも動く。
import { useRef } from "react";

interface Props {
  value: number;
  onChange: (v: number) => void;
  label: string;
  valueText: string;
  /** 下から何割までを色分けするか(膝を曲げる所)、上から何割を色分けするか(上げすぎ) */
  lowZone?: number;
  highZone?: number;
  lowLabel?: string;
  highLabel?: string;
  side: "left" | "right";
  /** つまみの横に出す印(0〜1 の位置と言葉) */
  marks?: { v: number; label: string }[];
}

export default function VSlider({ value, onChange, label, valueText, lowZone = 0, highZone = 0, lowLabel, highLabel, side, marks = [] }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const active = useRef(-1);
  const set = (clientY: number) => {
    const r = ref.current!.getBoundingClientRect();
    onChange(Math.min(1, Math.max(0, 1 - (clientY - r.top) / r.height)));
  };
  return (
    <div className="absolute flex flex-col items-center select-none" style={{ [side]: 0, top: "18%", bottom: "14%", width: 56, touchAction: "none" }}>
      <div className="text-white font-bold" style={{ fontSize: 11, background: "rgba(0,0,0,0.6)", padding: "2px 4px", whiteSpace: "nowrap", textAlign: "center" }}>{label}<br />{valueText}</div>
      <div
        ref={ref}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
        aria-valuetext={valueText}
        aria-orientation="vertical"
        className="relative flex-1 my-1"
        style={{ width: 56, touchAction: "none", cursor: "pointer" }}
        onPointerDown={(e) => {
          e.stopPropagation();
          active.current = e.pointerId;
          set(e.clientY);
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* つかめなくても、指がつまみの上にある間は動く */ }
        }}
        onPointerMove={(e) => { if (active.current === e.pointerId) set(e.clientY); }}
        onPointerUp={(e) => { if (active.current === e.pointerId) active.current = -1; }}
        onPointerCancel={(e) => { if (active.current === e.pointerId) active.current = -1; }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") { e.preventDefault(); onChange(Math.min(1, value + 0.05)); }
          if (e.key === "ArrowDown") { e.preventDefault(); onChange(Math.max(0, value - 0.05)); }
        }}
      >
        <div className="absolute" style={{ left: 24, width: 8, top: 0, bottom: 0, background: "rgba(255,255,255,0.35)" }} />
        {highZone > 0 && <div className="absolute" style={{ left: 24, width: 8, top: 0, height: `${highZone * 100}%`, background: "rgba(255,255,255,0.85)" }} />}
        {lowZone > 0 && <div className="absolute" style={{ left: 24, width: 8, bottom: 0, height: `${lowZone * 100}%`, background: "rgba(255,255,255,0.85)" }} />}
        {highLabel && <div className="absolute text-white" style={{ [side === "left" ? "left" : "right"]: 40, top: 0, fontSize: 10, whiteSpace: "nowrap", background: "rgba(0,0,0,0.6)", padding: "1px 3px" }}>{highLabel}</div>}
        {lowLabel && <div className="absolute text-white" style={{ [side === "left" ? "left" : "right"]: 40, bottom: 0, fontSize: 10, whiteSpace: "nowrap", background: "rgba(0,0,0,0.6)", padding: "1px 3px" }}>{lowLabel}</div>}
        {marks.map((m) => (
          <div key={m.label} className="absolute pointer-events-none" style={{ [side === "left" ? "left" : "right"]: 0, bottom: `calc(${m.v * 100}% - 1px)`, height: 2, width: 56, background: "rgba(255,255,255,0.9)" }}>
            <span className="absolute text-white" style={{ [side === "left" ? "left" : "right"]: 58, top: -8, fontSize: 10, whiteSpace: "nowrap", background: "rgba(0,0,0,0.6)", padding: "1px 3px" }}>{m.label}</span>
          </div>
        ))}
        <div className="absolute" style={{ left: 8, width: 40, height: 16, bottom: `calc(${value * 100}% - 8px)`, background: "#fff", boxShadow: "0 0 0 1px #000" }} />
      </div>
    </div>
  );
}
