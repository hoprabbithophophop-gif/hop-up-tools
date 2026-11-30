// 入場の画面。自分の目線で列に並び、前の番号の人が入っていくのを見て待つ。自分の番が来たら入口から入り、
// 床を押して歩いて立ち位置を探す。「ここに立つ」を押すと、そのまま撮影が始まる。
import { useEffect, useRef, useState } from "react";
import type { Placed, Spot, Venue } from "./sim/model";
import type { EntryResult } from "./sim/crowd";
import { ASPECT, TAN_V, aimAt, rayDir } from "./sim/view";
import { ENTER_GAP, QUEUE_SHOW, WALK_SPEED, along, entrantPath, nearestStandable, pathLen, phoneDown, queuePos, walkPath } from "./sim/walk";
import type { P2 } from "./sim/walk";
import { StageView } from "./stage3d";
import { tiltToYawPitch, wrapAngle } from "./orientation";
import type { TiltPermission } from "./orientation";
import { spotLabel } from "./TopMap";

interface Props {
  venue: Venue;
  no: number;
  pre: EntryResult;
  /** 自分が立てる場所 */
  selectable: Set<number>;
  h: number;
  oshi: number;
  /** 女性限定エリアを選んだか */
  women: boolean;
  tilt: TiltPermission;
  /** 列に並ぶ所をとばして、入口から始める(同じ並びでやり直す時) */
  skipQueue: boolean;
  onDecide: (spotId: number) => void;
  onCancel: () => void;
}

/** 指を置いてから離すまでに、これより動かなければ「押した」とみなす(CSS の画素) */
const TAP_MOVE = 10;
const TAP_TIME = 450;
/** 入場の最初の一人が入口を通るまでの間(秒) */
const FIRST_DELAY = 0.6;
/** 歩いている時の見下ろし具合(指でなぞる時の最初の向き) */
const BASE_PITCH = -0.18;

interface Mover { i: number; no: number; person: Placed; start: number; path: P2[]; len: number; x: number; z: number; done: boolean }

export default function EntryView({ venue, no, pre, selectable, h, oshi, women, tilt, skipQueue, onDecide, onCancel }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState<"queue" | "walk">(skipQueue || pre.order.length === 0 ? "walk" : "queue");
  const [entered, setEntered] = useState(0);
  const [standing, setStanding] = useState<Spot | null>(null);
  const [walking, setWalking] = useState(false);
  const [message, setMessage] = useState("");
  const [zone, setZone] = useState<Spot["zone"]>("floor");
  const [touchMode, setTouchMode] = useState(tilt !== "granted");
  const [noDraw, setNoDraw] = useState(false);
  // 描く係の外から触る物(ボタン・指)
  const api = useRef<{ skip: () => void; tap: (px: number, py: number, w: number, h: number) => void; jump: (s: Spot) => void; dragYaw: number; dragPitch: number }>({
    skip: () => {}, tap: () => {}, jump: () => {}, dragYaw: 0, dragPitch: 0,
  });
  const decideRef = useRef(onDecide);
  decideRef.current = onDecide;

  useEffect(() => {
    const canvas = canvasRef.current!, box = boxRef.current!;
    const order = pre.order;
    const preCount = order.length;
    const startIdx = skipQueue ? preCount : Math.max(0, preCount - QUEUE_SHOW);
    const byNo = new Map(pre.placed.map((p) => [p.no, p]));
    const eye = h * 0.93;
    const taken = new Set(pre.placed.map((p) => p.spotId));

    // 入ってくる人(番号順)。入口を通る時刻と、自分の場所までの道
    const movers: Mover[] = [];
    for (let i = startIdx; i < preCount; i++) {
      const p = byNo.get(order[i].no)!;
      const path = entrantPath(venue, venue.spots[order[i].spotId]);
      path[path.length - 1] = { x: p.x, z: p.z };
      movers.push({ i, no: order[i].no, person: phoneDown(p), start: FIRST_DELAY + (i - startIdx) * ENTER_GAP, path, len: pathLen(path), x: 0, z: 0, done: false });
    }
    const myStart = FIRST_DELAY + (preCount - startIdx) * ENTER_GAP;
    const still = (all: boolean) => pre.placed.filter((p) => all || p.no === 0 || order.findIndex((o) => o.no === p.no) < startIdx).map(phoneDown);

    let view: StageView | null = null;
    let drawOk = true;
    try {
      view = new StageView(canvas);
      view.setScene(venue, still(movers.length === 0), oshi);
    } catch (e) {
      console.error(e);
      drawOk = false;
      setNoDraw(true);
    }
    let allIn = movers.length === 0;
    const size = { w: 1, h: 1 };
    const fit = () => {
      size.w = box.clientWidth; size.h = box.clientHeight;
      try { view?.resize(size.w, size.h); } catch (e) { console.error(e); }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);

    // 傾き(撮影の画面と同じ)
    const sensor = { on: false, yaw: 0, pitch: 0, yaw0: 0 };
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.alpha == null || e.beta == null || e.gamma == null) return;
      const ang = (screen.orientation && screen.orientation.angle) || 0;
      const yp = tiltToYawPitch(e.alpha, e.beta, e.gamma, ang);
      if (!sensor.on) { sensor.on = true; sensor.yaw0 = yp.yaw; setTouchMode(false); }
      sensor.yaw = yp.yaw; sensor.pitch = yp.pitch;
    };
    let tiltTimer = 0;
    if (tilt === "granted") {
      window.addEventListener("deviceorientation", onTilt);
      tiltTimer = window.setTimeout(() => { if (!sensor.on) setTouchMode(true); }, 1200);
    }

    // 自分
    const me = { x: 0, z: 0, floorY: 0, zone: "floor" as Spot["zone"], path: null as P2[] | null, len: 0, d: 0, target: null as Spot | null };
    let t = 0, stood = -1, phase: "queue" | "walk" = movers.length === 0 || skipQueue ? "walk" : "queue";
    const k = api.current;
    k.dragYaw = 0; k.dragPitch = 0;
    const gate = { x: venue.gateX, z: venue.gateZ };
    const toWalk = () => {
      phase = "walk";
      me.x = gate.x; me.z = gate.z; me.floorY = 0; me.zone = "floor";
      me.path = null; me.target = null;
      setStage("walk");
    };
    if (phase === "walk") toWalk();
    else { const q = queuePos(venue, preCount - startIdx); me.x = q.x; me.z = q.z; }

    const lookYaw = () => (sensor.on ? wrapAngle(sensor.yaw - sensor.yaw0) : 0) + k.dragYaw;
    const lookPitch = () => Math.max(-1.4, Math.min(1.4, (sensor.on ? sensor.pitch : phase === "walk" ? BASE_PITCH : -0.04) + k.dragPitch));
    const pose = () => ({ x: me.x, y: me.floorY + eye, z: me.z, yaw: lookYaw(), pitch: lookPitch(), zoom: 1 });

    const arriveAll = () => {
      if (allIn) return;
      allIn = true;
      for (const m of movers) m.done = true;
      try { view?.setMovers([]); view?.setCrowd(still(true)); } catch (e) { console.error(e); }
    };
    k.skip = () => {
      if (phase !== "queue") return;
      t = Math.max(t, myStart);
      arriveAll();
      setEntered(preCount);
      toWalk();
    };
    const standAt = (s: Spot) => {
      me.x = s.x; me.z = s.z; me.floorY = s.floorY; me.zone = s.zone;
      me.path = null; me.target = null;
      view?.setMarker(null);
      stood = s.id;
      setWalking(false);
      setMessage("");
      setStanding(s);
      setZone(s.zone);
    };
    // ステージ横・上の階など、優先エリアの外へ移る(歩く道は描かずに、着いた所から始める)
    k.jump = (s: Spot) => {
      if (phase !== "walk") return;
      standAt(s);
      setMessage("");
      // ステージのまん中を向き直す
      const a = aimAt({ x: s.x, y: s.floorY + eye, z: s.z }, { x: 0, y: venue.stageH + 1.2, z: -1.5 });
      k.dragYaw = a.yaw - (sensor.on ? wrapAngle(sensor.yaw - sensor.yaw0) : 0);
      k.dragPitch = sensor.on ? 0 : a.pitch - BASE_PITCH;
    };
    k.tap = (px, py, w, hh) => {
      if (phase !== "walk") return;
      const ps = pose();
      const d = rayDir(ps, (px / w) * 2 - 1, 1 - (py / hh) * 2);
      if (d.y > -0.02) { setMessage("床を押すと、そこまで歩く"); return; }
      const dist = (me.floorY - ps.y) / d.y;
      const fx = ps.x + d.x * dist, fz = ps.z + d.z * dist;
      // 押した所に人がいたら、そこからいちばん近い空きへ歩く(空きが少ない時でも、押した向きへは必ず動く)
      const s = nearestStandable(venue, selectable, fx, fz, [me.zone], Infinity);
      if (!s) { setMessage("このあたりには、もう立てる場所がない"); return; }
      const far = Math.hypot(s.x - fx, s.z - fz) > 0.9;
      // 押した所の近くが空いているのに立てない時は、選んだエリアの外
      const freeNear = venue.spots.some((x) => x.zone === me.zone && !taken.has(x.id) && !selectable.has(x.id) && Math.hypot(x.x - fx, x.z - fz) < 0.4);
      if (s.id === stood && !me.path) { setMessage(""); setStanding(s); return; }
      setMessage(!far ? "" : freeNear ? (women ? "そこは女性限定エリアの外なので、エリアの中の近くの空きへ歩く" : "そこには立てないので、近くの空きへ歩く") : "押した所は人がいるので、近くの空きへ歩く");
      stood = -1;
      setStanding(null);
      setWalking(true);
      me.path = walkPath(venue, taken, { x: me.x, z: me.z }, s);
      me.len = pathLen(me.path);
      me.d = 0;
      me.target = s;
      view?.setMarker({ x: s.x, y: s.floorY, z: s.z });
    };

    let last = performance.now(), raf = 0, lostShown = false, shownEntered = -1, drawErrors = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) { last = now; return; }
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const speed = (import.meta.env.DEV && window.__bpAuto?.speed) || 1;
      t += dt * speed;
      // 前の人たち
      if (!allIn) {
        const list: { key: number; person: Placed; x: number; y0: number; z: number }[] = [];
        let n = startIdx, done = 0;
        for (const m of movers) {
          if (t >= m.start) {
            n = m.i + 1;
            const p = along(m.path, (t - m.start) * WALK_SPEED);
            m.x = p.x; m.z = p.z;
            if ((t - m.start) * WALK_SPEED >= m.len) done++;
          } else {
            // 列の中の位置(前の人が入るにつれて、少しずつ前へ詰める)
            const q = queuePos(venue, (m.start - t) / ENTER_GAP);
            m.x = venue.gateX + (m.i % 2 ? 0.06 : -0.05); m.z = q.z;
          }
          list.push({ key: m.no, person: m.person, x: m.x, y0: 0, z: m.z });
        }
        if (n !== shownEntered) { shownEntered = n; setEntered(n); }
        if (done === movers.length) arriveAll();
        else { try { view?.setMovers(list); } catch (e) { console.error(e); } }
      }
      if (phase === "queue") {
        const q = queuePos(venue, Math.max(0, (myStart - t) / ENTER_GAP));
        me.x = q.x; me.z = q.z;
        if (t >= myStart) toWalk();
      } else if (me.path && me.target) {
        me.d += dt * speed * WALK_SPEED;
        const p = along(me.path, me.d);
        me.x = p.x; me.z = p.z;
        if (me.d >= me.len) standAt(me.target);
      }
      if (view && view.lost !== lostShown) { lostShown = view.lost; setNoDraw(view.lost); }
      if (drawOk && view && !view.lost) {
        try {
          view.render(0, pose(), { focusNear: 0, grain: 0 }, { x: 0, y: 0, w: size.w, h: size.h });
          drawErrors = 0;
        } catch (e) {
          console.error(e);
          if (++drawErrors > 20) { drawOk = false; setNoDraw(true); }
        }
      }
    };
    raf = requestAnimationFrame(loop);

    if (import.meta.env.DEV) {
      window.__bp = {
        ...(window.__bp || {}),
        entry: {
          state: () => ({ phase, t, me: { ...me, path: undefined, target: me.target?.id ?? -1 }, allIn, touch: !sensor.on }),
          pose,
          skip: () => k.skip(),
          // 確認用: その場所へすぐ立つ(歩く道は通らない)
          standAt: (id: number) => { if (phase === "walk") standAt(venue.spots[id]); },
          tap: (px: number, py: number) => k.tap(px, py, size.w, size.h),
        },
      };
    }
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(tiltTimer);
      window.removeEventListener("deviceorientation", onTilt);
      ro.disconnect();
      view?.dispose();
    };
    // 入場の画面は開いた時の条件で1回だけ組み立てる(条件を変える時は、この画面ごと閉じる)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 指: なぞると見回す。動かさずに離すと「押した」
  const drag = useRef<{ id: number; x: number; y: number; x0: number; y0: number; t0: number; moved: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (drag.current) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* つかめなくても動く */ }
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < TAP_MOVE) return;
    d.moved = true;
    const box = boxRef.current!;
    const k = api.current;
    k.dragYaw -= ((e.clientX - d.x) / box.clientWidth) * 2 * Math.atan(TAN_V * ASPECT);
    k.dragPitch += ((e.clientY - d.y) / box.clientHeight) * 2 * Math.atan(TAN_V);
    k.dragPitch = Math.max(-1.4, Math.min(1.4, k.dragPitch));
    d.x = e.clientX; d.y = e.clientY;
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moved && performance.now() - d.t0 < TAP_TIME) {
      const r = boxRef.current!.getBoundingClientRect();
      api.current.tap(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
    }
  };
  const onCancelPtr = (e: React.PointerEvent) => { if (drag.current?.id === e.pointerId) drag.current = null; };

  // 優先エリアの外(商業施設型のステージ横・上の階)へ移るボタン
  const outside = (z: "side" | "upper") => {
    const list = Array.from(selectable).map((id) => venue.spots[id]).filter((s) => s.zone === z);
    return list.sort((a, b) => Math.abs(a.x) + Math.abs(a.z + 0.5) - Math.abs(b.x) - Math.abs(b.z + 0.5))[0] ?? null;
  };
  const sideSpot = stage === "walk" ? outside("side") : null;
  const upperSpot = stage === "walk" ? outside("upper") : null;
  const floorBack = () => {
    const list = Array.from(selectable).map((id) => venue.spots[id]).filter((s) => s.zone === "floor");
    return list.sort((a, b) => (b.row - a.row) * 2 + Math.abs(a.x) - Math.abs(b.x))[0] ?? null;
  };
  const backSpot = stage === "walk" && zone !== "floor" ? floorBack() : null;

  const pill = { fontSize: 14, background: "rgba(0,0,0,0.6)", padding: "6px 10px", borderRadius: 999 } as const;
  const big = { height: 56, fontSize: 17, fontWeight: 700, background: "#fff", color: "#000", borderRadius: 14, touchAction: "manipulation" as const };
  const sub = { height: 56, fontSize: 15, fontWeight: 700, background: "rgba(0,0,0,0.6)", color: "#fff", border: "1px solid rgba(255,255,255,0.6)", borderRadius: 14, touchAction: "manipulation" as const };
  const small = { height: 44, padding: "0 12px", fontSize: 14, fontWeight: 700, background: "rgba(0,0,0,0.6)", color: "#fff", borderRadius: 999, touchAction: "manipulation" as const };
  const lastNo = entered > 0 ? pre.order[Math.min(entered, pre.order.length) - 1]?.no ?? 0 : 0;
  // 女性限定エリアを選んでも、エリアが満員なら一般の空きに立つので、エリアの案内は出さない
  const womenOpen = women && Array.from(selectable).some((id) => venue.spots[id].women);
  const hint = noDraw ? "この端末では会場の絵を出せません" : message || (stage === "queue" ? "前の人が入るのを見ながら、番を待つ" : walking ? "歩いている" : standing ? "" : womenOpen ? "床を押すと、そこまで歩く(女性限定エリアは左前の床の色が違う所)" : "床を押すと、そこまで歩く");

  return (
    <div className="fixed inset-0 flex items-center justify-center" style={{ background: "#000", zIndex: 50, touchAction: "none", overscrollBehavior: "none" }}>
      <div ref={boxRef} className="relative overflow-hidden" style={{ width: "min(100vw, calc(100dvh * 9 / 16))", aspectRatio: "9 / 16", background: "#111" }}>
        <canvas
          ref={canvasRef}
          aria-label={stage === "queue" ? "入口の前の列" : "会場の中。床を押すとそこまで歩く"}
          style={{ width: "100%", height: "100%", display: "block", touchAction: "none" }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancelPtr}
        />
        {/* 上の札とボタンは縦に積む(背の低い画面で札が折り返しても重ならないように) */}
        <div className="absolute flex flex-col" style={{ left: 8, top: 8, right: 8, gap: 8 }}>
          <div className="flex text-white font-bold pointer-events-none" style={{ gap: 6, flexWrap: "wrap", paddingRight: 52, minHeight: 32 }}>
            <span style={pill}>{stage === "queue" ? `あなたは ${no}番` : `あなたの番(${no}番)`}</span>
            {stage === "queue" && <span style={pill} role="status">いま {lastNo}番まで入場</span>}
          </div>
          <div className="flex justify-center pointer-events-none">
            <span className="text-white" style={{ ...pill, fontSize: 13 }}>{touchMode ? "見回す: 指でなぞる" : "見回す: スマホを傾ける／指でなぞる"}</span>
          </div>
          {stage === "walk" && (sideSpot || upperSpot || backSpot) && (
            <div className="flex justify-center" style={{ gap: 6, flexWrap: "wrap" }}>
              {backSpot && <button type="button" style={small} onClick={() => api.current.jump(backSpot)}>優先エリアに戻る</button>}
              {zone !== "side" && sideSpot && <button type="button" style={small} onClick={() => api.current.jump(sideSpot)}>ステージ横へ</button>}
              {zone !== "upper" && upperSpot && <button type="button" style={small} onClick={() => api.current.jump(upperSpot)}>上の階へ</button>}
            </div>
          )}
        </div>
        <button type="button" className="absolute text-white" style={{ right: 4, top: 4, width: 48, height: 48, fontSize: 18, background: "rgba(0,0,0,0.4)" }} aria-label="入場をやめて条件を変える" onClick={onCancel}>✕</button>
        <div className="absolute left-0 right-0" style={{ bottom: 16, padding: "0 16px" }}>
          {hint && (
            <div className="flex justify-center pointer-events-none" style={{ marginBottom: 10 }} role="status">
              <span className="text-white" style={{ ...pill, fontSize: 15 }}>{hint}</span>
            </div>
          )}
          {stage === "queue" && (
            <button type="button" style={{ ...big, width: "100%" }} onClick={() => api.current.skip()}>自分の番まで早送り</button>
          )}
          {stage === "walk" && standing && (
            <>
              <div className="flex justify-center pointer-events-none" style={{ marginBottom: 10 }}>
                <span className="text-white font-bold" style={{ ...pill, textAlign: "center" }}>{spotLabel(venue, standing)}<br />ここで撮る？ 決めると撮影が始まる</span>
              </div>
              <div className="flex" style={{ gap: 10 }}>
                <button type="button" style={{ ...sub, flex: 1 }} onClick={() => { setStanding(null); setMessage("床を押すと、そこまで歩く"); }}>もう少し歩く</button>
                <button type="button" style={{ ...big, flex: 1.4 }} onClick={() => decideRef.current(standing.id)}>ここに立つ</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
