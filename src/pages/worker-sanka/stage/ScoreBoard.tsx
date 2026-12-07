/**
 * 点数の表示（土台が持つ）。遊び方から受け取った「誰に何点」を並べるだけ。
 * 点の付け方は知らない。途中で部屋を抜けた人も、この画面を閉じるまでは並べておく（端末の中だけ。どこにも残さない）。
 */
import type { Member } from "./types";

export type ScoreRow = { key: string; color: string; score: number | null; isMe: boolean; left: boolean };

export default function ScoreBoard({ rows, outOf, solo }: { rows: ScoreRow[]; outOf: number; solo: boolean }) {
  const sorted = [...rows].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {sorted.map((r) => (
        <div
          key={r.key}
          style={{ display: "flex", alignItems: "center", gap: 10, background: "#ffffff", padding: "10px 12px", opacity: r.left ? 0.55 : 1 }}
        >
          {!solo && <ColorChip color={r.color} me={r.isMe} />}
          <span style={{ fontSize: 13, color: "#585f6c" }}>{solo ? "" : r.isMe ? "自分" : r.left ? "抜けた人" : ""}</span>
          <span style={{ marginLeft: "auto", fontSize: 28, fontWeight: 900, letterSpacing: "-0.02em", color: "#000" }}>
            {r.score ?? "—"}
            <span style={{ fontSize: 13, fontWeight: 700, color: "#585f6c" }}> ／{outOf}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

export function ColorChip({ color, me, size = 22 }: { color: string; me?: boolean; size?: number }) {
  return (
    <span
      aria-hidden
      style={{
        display: "inline-block",
        width: size,
        height: size,
        background: color,
        boxShadow: me ? "0 0 0 2px #ffffff, 0 0 0 4px #000000" : undefined,
        flex: "0 0 auto",
      }}
    />
  );
}

export type { Member };
