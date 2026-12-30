import { useRef, useState, type CSSProperties } from "react";

// 「守らないとこうなる」の動画と、説明のページの使い方の動画（public/howto-video/）。音は無い。元は C:/iroiro/project/hop-up-tools-doga/（構成表と録る台本）。
// 開いたら1回だけ流し、最後の「決まり」の絵で止める。動きを減らす設定の人には、押すまで流さない。
const btn: CSSProperties = { display: "block", width: "100%", minHeight: 44, border: 0, borderRadius: 0, background: "#191c1d", color: "#fff", font: "inherit", fontWeight: 700, cursor: "pointer" };
const still = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

export default function RulesVideo({ src, poster, label, auto }: { src: string; poster: string; label: string; auto: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"before" | "playing" | "paused" | "ended">("before");
  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused || v.ended) v.play().catch(() => {});
    else v.pause();
  };
  return (
    <div style={{ maxWidth: 400, margin: "0 0 1rem" }}>
      <video
        ref={ref} src={src} poster={poster} aria-label={label} muted playsInline autoPlay={auto && !still()} preload="metadata"
        onPlay={() => setState("playing")} onPause={(e) => !e.currentTarget.ended && setState("paused")} onEnded={() => setState("ended")} onClick={toggle}
        style={{ display: "block", width: "100%", aspectRatio: "4 / 5", background: "#fff", cursor: "pointer" }}
      />
      <button type="button" onClick={toggle} style={btn}>
        {{ before: "動画を見る", playing: "止める", paused: "続きを見る", ended: "もう一度見る" }[state]}
      </button>
    </div>
  );
}
