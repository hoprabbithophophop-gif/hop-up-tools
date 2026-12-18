// 駅の3D舞台を root の先頭に置く React 部品（three.js は初回描画のあとに読み込む）
import { useEffect, useRef, useState } from "react";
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
  // 画質の段2で antialias を外す時は、キャンバスごと取り替える（文脈の設定は後から変えられないため）
  const [gen, setGen] = useState(0);
  const lowPending = useRef<null | ((s: StageApi | null) => void)>(null);
  // 画面にいる間だけ見張りを続ける（キャンバスの取り替えでは止めない）
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let stage: StageApi | null = null;
    const giveUp = () => {
      stage?.dispose(true);
      stage = null;
      stageRef.current = null;
      latest.current.onUnavailable?.();
    };
    void import("./stage")
      .then(({ createStationStage, runQualityLadder }) => {
        const canvas = canvasRef.current;
        const root = rootRef.current;
        if (cancelled || !canvas || !root) return;
        const cur = latest.current;
        const target = cur.turning ? cur.turning.to : cur.side;
        const second = gen > 0;
        stage = createStationStage(canvas, root, {
          reduced: cur.reduced,
          side: target,
          quality: second ? "low" : "high",
          antialias: !second,
          onUnavailable: () => {
            if (!cancelled) giveUp();
          },
        });
        if (!stage) {
          // 段2の作り直しに失敗した時は、見張りが平面へ切り替える
          const pending = lowPending.current;
          lowPending.current = null;
          if (pending) pending(null);
          else cur.onUnavailable?.();
          return;
        }
        sentSide.current = target;
        stageRef.current = stage;
        if (second) {
          lowPending.current?.(stage);
          lowPending.current = null;
          return;
        }
        // 遅い端末の見張り（段0 → 段1 → 段2 → 平面）
        void runQualityLadder({
          stage: () => stageRef.current,
          reduced: () => latest.current.reduced,
          cancelled: () => !alive.current,
          recreateWithoutAntialias: () =>
            new Promise((resolve) => {
              lowPending.current = resolve;
              setGen((g) => g + 1);
            }),
          fail: () => {
            stageRef.current?.dispose(true);
            stageRef.current = null;
            latest.current.onUnavailable?.();
          },
        });
      })
      .catch(() => {
        if (!cancelled) latest.current.onUnavailable?.();
      });
    return () => {
      cancelled = true;
      // 作り直しの時は古い文脈を手放す（新しいキャンバスに移る）
      stage?.dispose(true);
      if (stageRef.current === stage) stageRef.current = null;
    };
  }, [rootRef, gen]);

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
      key={gen}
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
