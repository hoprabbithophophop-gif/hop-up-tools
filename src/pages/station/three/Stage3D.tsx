// 駅の3D舞台を root の先頭に置く React 部品。
// 最初は平面の絵を出しておき、立体は裏で準備する。準備が済んで描けたら onReady で知らせ、呼ぶ側が平面の絵を外す（shown）。
// three.js は start が true になってから読む（情報の取り寄せを先に出すため）。立体を描けない端末では読まない
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createStageContext } from "./probe";
import type { StageApi } from "./stage";

type Side = "front" | "back";

export default function Stage3D({
  rootRef,
  side,
  turning,
  reduced,
  start,
  shown,
  onReady,
  onRewarm,
  onUnavailable,
}: {
  rootRef: React.RefObject<HTMLElement | null>;
  side: Side;
  turning: null | { to: Side; dir: "left" | "right" };
  reduced: boolean;
  // true になったら three.js を読んで準備を始める
  start: boolean;
  // 平面の絵を外して、立体を見せている間 true
  shown: boolean;
  // 準備が済んで、平面の絵の下に立体を描いた
  onReady?: () => void;
  // 画質の段2でキャンバスを作り直すので、準備が済むまで平面の絵に戻してほしい
  onRewarm?: () => void;
  onUnavailable?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<StageApi | null>(null);
  // 最新の値（読み込みが終わった時に反映する）
  const latest = useRef({ side, turning, reduced, onUnavailable, onReady, onRewarm, shown });
  latest.current = { side, turning, reduced, onUnavailable, onReady, onRewarm, shown };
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
    if (!start) return;
    const second = gen > 0;
    // 立体を描けない端末（WebGL2 が無い・計算だけで描く）では、three.js を読まずに平面の絵のままにする
    const canvas0 = canvasRef.current;
    const gl = canvas0 ? createStageContext(canvas0, !second) : null;
    if (!gl) {
      const pending = lowPending.current;
      lowPending.current = null;
      if (pending) pending(null);
      else latest.current.onUnavailable?.();
      return;
    }
    let cancelled = false;
    let stage: StageApi | null = null;
    const giveUp = () => {
      stage?.dispose(true);
      stage = null;
      stageRef.current = null;
      latest.current.onUnavailable?.();
    };
    void import("./stage")
      .then(({ createStationStage }) => {
        const canvas = canvasRef.current;
        const root = rootRef.current;
        if (cancelled || !canvas || canvas !== canvas0 || !root) return;
        const cur = latest.current;
        const target = cur.turning ? cur.turning.to : cur.side;
        const created: StageApi | null = createStationStage(canvas, root, {
          context: gl,
          reduced: cur.reduced,
          side: target,
          quality: second ? "low" : "high",
          antialias: !second,
          deferred: true,
          onReady: () => {
            if (cancelled) return;
            if (second) {
              // 段2の作り直しは、描けてから見張りに渡す（準備中のコマを測らないように）
              lowPending.current?.(created);
              lowPending.current = null;
            }
            latest.current.onReady?.();
          },
          onUnavailable: () => {
            if (!cancelled) giveUp();
          },
        });
        stage = created;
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
        stage.setPresent(cur.shown);
      })
      .catch(() => {
        if (!cancelled) latest.current.onUnavailable?.();
      });
    return () => {
      cancelled = true;
      // 作り直しの時は古い文脈を手放す（新しいキャンバスに移る）。舞台を作る前に止めた時は、文脈はキャンバスに残しておき、次に同じキャンバスで使う
      stage?.dispose(true);
      if (stageRef.current === stage) stageRef.current = null;
    };
  }, [rootRef, gen, start]);

  // 平面の絵を外したのと同じ描き直しで、札をこちらが置く（画面に出る前に済ませる）
  useLayoutEffect(() => {
    stageRef.current?.setPresent(shown);
  }, [shown]);

  // 遅い端末の見張り（段0 → 段1 → 段2 → 平面）。立体を見せ始めてから測る（準備中や平面の絵の間は測らない）
  const ladderStarted = useRef(false);
  useEffect(() => {
    if (!shown || ladderStarted.current) return;
    ladderStarted.current = true;
    void import("./stage").then(({ runQualityLadder }) =>
      runQualityLadder({
        stage: () => stageRef.current,
        reduced: () => latest.current.reduced,
        cancelled: () => !alive.current,
        recreateWithoutAntialias: () =>
          new Promise((resolve) => {
            lowPending.current = resolve;
            // 新しいキャンバスの準備が済むまでは、平面の絵を上に出しておく（空のキャンバスを見せない）
            latest.current.onRewarm?.();
            setGen((g) => g + 1);
          }),
        fail: () => {
          stageRef.current?.dispose(true);
          stageRef.current = null;
          latest.current.onUnavailable?.();
        },
      }),
    );
  }, [shown]);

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
