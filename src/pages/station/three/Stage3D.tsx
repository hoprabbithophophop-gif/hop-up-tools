// 駅の3D舞台を root の先頭に置く React 部品（three.js は初回描画のあとに読み込む）
import { useEffect, useRef } from "react";
import type { StageApi } from "./stage";

type Side = "front" | "back";

export default function Stage3D({
  rootRef,
  side,
  turning,
  reduced,
  onUnavailable,
}: {
  rootRef: React.RefObject<HTMLElement | null>;
  side: Side;
  turning: null | { to: Side; dir: "left" | "right" };
  reduced: boolean;
  onUnavailable?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<StageApi | null>(null);
  // 最新の値（読み込みが終わった時に反映する）
  const latest = useRef({ side, turning, reduced, onUnavailable });
  latest.current = { side, turning, reduced, onUnavailable };
  const sentSide = useRef<Side>(side);

  useEffect(() => {
    let cancelled = false;
    let stage: StageApi | null = null;
    let slowTimer = 0;
    let raf = 0;
    void import("./stage")
      .then(({ createStationStage }) => {
        const canvas = canvasRef.current;
        const root = rootRef.current;
        if (cancelled || !canvas || !root) return;
        const cur = latest.current;
        const target = cur.turning ? cur.turning.to : cur.side;
        stage = createStationStage(canvas, root, { reduced: cur.reduced, side: target });
        if (!stage) {
          cur.onUnavailable?.();
          return;
        }
        sentSide.current = target;
        stageRef.current = stage;
        // 遅い端末の見張り: 最初の読み込みが落ち着いてから40コマを測り、1コマの真ん中の値が50ミリ秒を超えたら立体をやめる
        slowTimer = window.setTimeout(() => {
          const gaps: number[] = [];
          let prev = 0;
          const tick = (t: number) => {
            if (cancelled) return;
            if (prev) gaps.push(t - prev);
            prev = t;
            if (gaps.length < 40) {
              raf = requestAnimationFrame(tick);
              return;
            }
            gaps.sort((x, y) => x - y);
            if (gaps[20] > 50 && !latest.current.reduced) {
              stage?.dispose();
              stage = null;
              stageRef.current = null;
              latest.current.onUnavailable?.();
            }
          };
          raf = requestAnimationFrame(tick);
        }, 2000);
      })
      .catch(() => {
        if (!cancelled) latest.current.onUnavailable?.();
      });
    return () => {
      cancelled = true;
      window.clearTimeout(slowTimer);
      cancelAnimationFrame(raf);
      stage?.dispose();
      stageRef.current = null;
    };
  }, [rootRef]);

  // 振り向き開始：回して見せる
  useEffect(() => {
    if (!turning) return;
    sentSide.current = turning.to;
    stageRef.current?.setSide(turning.to, { animate: true, dir: turning.dir });
  }, [turning]);

  // 振り向き以外で面が変わった時：その場で切り替える（振り向き中は触らない）
  useEffect(() => {
    if (turning) return;
    if (sentSide.current === side) return;
    sentSide.current = side;
    stageRef.current?.setSide(side, { animate: false, dir: "left" });
  }, [side, turning]);

  useEffect(() => {
    stageRef.current?.setReduced(reduced);
  }, [reduced]);

  return (
    <canvas
      ref={canvasRef}
      className="st-stage3d"
      aria-hidden="true"
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        height: "100vh",
        zIndex: 0,
        pointerEvents: "none",
      }}
    />
  );
}
