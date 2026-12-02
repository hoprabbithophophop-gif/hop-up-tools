// 1曲撮る画面。スマホを傾けて(または指でなぞって)見回し、親指で寄り・腕の高さ・半歩を操作する。
import { useEffect, useRef, useState } from "react";
import { SONG_LEN } from "./sim/model";
import { ASPECT, TAN_V, aimAt, oshiPoints } from "./sim/view";
import {
  DEFAULT_LENS, DEFAULT_RAISE, HIGH_ZONE, KNEE_ZONE, TICK, ZOOM_MIN,
  behindSkipSpot, camPos, finished, newRun, someoneBehind, stepRun,
} from "./sim/run";
import type { Frame, Input, RunSetup, RunState } from "./sim/run";
import { StageView } from "./stage3d";
import { tiltToYawPitch, wrapAngle } from "./orientation";
import type { TiltPermission } from "./orientation";
import VSlider from "./VSlider";

/** 見返し用の記録。1刻みごとに x,y,z,yaw,pitch,zoom,ピント,荒れ,腕,半歩,点数に入った量 */
export const REC = 11;
/** 半歩ずれるのにかかる秒【仮】 */
const STEP_SEC = 0.6;
export interface RunRecord { state: RunState; frames: Float32Array; ticks: number }

/** 確認用の自動操作(開発時だけ)。遊ぶ人の画面には関係しない */
export interface BpAuto { aim?: boolean; raise?: number; zoom?: number; step?: number; speed?: number; yawOff?: number; pitchOff?: number }
declare global {
  interface Window { __bpAuto?: BpAuto; __bp?: Record<string, unknown> }
}

const LEAD_IN = 3; // 曲が始まるまでの構える時間(秒)

interface Props {
  setup: RunSetup;
  tilt: TiltPermission;
  onDone: (rec: RunRecord) => void;
  onCancel: () => void;
}

export default function ShootView({ setup, tilt, onDone, onCancel }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctl = useRef({ raise: DEFAULT_RAISE, zoom: 1, step: 0, dragYaw: 0, dragPitch: 0 });
  const [raise, setRaise] = useState(DEFAULT_RAISE);
  const [zoom, setZoom] = useState(1);
  const [step, setStep] = useState(0);
  const [remain, setRemain] = useState(SONG_LEN);
  const [lead, setLead] = useState(LEAD_IN);
  const [note, setNote] = useState("");
  const [touchMode, setTouchMode] = useState(tilt !== "granted");
  const [noDraw, setNoDraw] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const canvas = canvasRef.current!, box = boxRef.current!;
    let view: StageView | null = null;
    let drawOk = true;
    try {
      view = new StageView(canvas);
      view.setScene(setup.venue, setup.placed, setup.oshi);
    } catch (e) {
      console.error(e);
      drawOk = false;
      setNoDraw(true);
    }
    const size = { w: 1, h: 1 };
    const fit = () => {
      size.w = box.clientWidth; size.h = box.clientHeight;
      try { view?.resize(size.w, size.h); } catch (e) { console.error(e); }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);

    // 最初の向き(ステージのまん中)
    const c0 = camPos(setup, DEFAULT_RAISE, 0);
    const base = aimAt(c0, { x: 0, y: setup.venue.stageH + 1.2, z: -1.5 });

    // 傾き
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
      // 値が来ない端末(パソコンなど)は、指でなぞる操作に切り替える
      tiltTimer = window.setTimeout(() => { if (!sensor.on) setTouchMode(true); }, 1200);
    }

    // 画面が勝手に消えないようにする(1曲のあいだ触らない時間が続くため)
    let lock: { release: () => Promise<void> } | null = null;
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    const keepAwake = () => { wl?.request("screen").then((l) => { lock = l; }).catch(() => {}); };
    keepAwake();
    let last = performance.now();
    const onVis = () => { if (!document.hidden) { last = performance.now(); keepAwake(); } };
    document.addEventListener("visibilitychange", onVis);

    const st = newRun();
    const total = Math.round(SONG_LEN / TICK);
    const frames = new Float32Array(total * REC);
    let ticks = 0;
    const behind = someoneBehind(setup);
    const behindSkip = behindSkipSpot(setup);
    let acc = 0, leadLeft = LEAD_IN, sent = false, raf = 0, drawErrors = 0;
    let frame: Frame | null = null;
    let shownRemain = -1, shownLead = -1, shownNote = "", lostShown = false;
    // 半歩は押した瞬間に飛ばず、STEP_SEC 秒かけて横へずれる(真後ろの人の画面でも、自分の体がすっと動いて見える)
    let stepNow = 0;
    const stepTarget = () => (import.meta.env.DEV ? window.__bpAuto?.step : undefined) ?? ctl.current.step;

    const readInput = (t: number): Input => {
      const k = ctl.current;
      const auto = import.meta.env.DEV ? window.__bpAuto : undefined;
      const r = auto?.raise ?? k.raise, zm = auto?.zoom ?? k.zoom, sp = stepNow;
      if (auto?.aim) {
        const a = aimAt(camPos(setup, r, sp), oshiPoints(setup.venue, setup.oshi, t).body[2]);
        return { yaw: a.yaw + (auto.yawOff ?? 0), pitch: a.pitch + (auto.pitchOff ?? 0), zoom: zm, raise: r, step: sp };
      }
      const yaw = base.yaw + (sensor.on ? wrapAngle(sensor.yaw - sensor.yaw0) : 0) + k.dragYaw + (auto?.yawOff ?? 0);
      const pitch = Math.max(-1.4, Math.min(1.4, (sensor.on ? sensor.pitch : base.pitch) + k.dragPitch + (auto?.pitchOff ?? 0)));
      return { yaw, pitch, zoom: zm, raise: r, step: sp };
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) { last = now; return; }
      const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
      last = now;
      const speed = (import.meta.env.DEV && window.__bpAuto?.speed) || 1;
      acc += dt * speed;
      let n = 0;
      while (acc >= TICK && n < 600) {
        acc -= TICK; n++;
        { const d = stepTarget() - stepNow, m = TICK / STEP_SEC; stepNow += Math.max(-m, Math.min(m, d)); }
        if (leadLeft > 0) { leadLeft -= TICK; continue; }
        if (finished(st) || ticks >= total) break;
        try {
          const inp = readInput(st.t);
          frame = stepRun(setup, st, inp, behind, behindSkip);
          const o = ticks * REC, p = frame.pose;
          frames[o] = p.x; frames[o + 1] = p.y; frames[o + 2] = p.z; frames[o + 3] = p.yaw; frames[o + 4] = p.pitch; frames[o + 5] = p.zoom;
          frames[o + 6] = frame.focusNear; frames[o + 7] = frame.grain; frames[o + 8] = inp.raise; frames[o + 9] = inp.step; frames[o + 10] = frame.gain;
          ticks++;
        } catch (e) {
          // 計算でつまずいても曲は止めない(その刻みは点数なしで進める)
          console.error(e);
          st.t += TICK;
          ticks = Math.min(total, ticks + 1);
        }
      }
      if ((finished(st) || ticks >= total) && !sent) {
        sent = true;
        doneRef.current({ state: st, frames, ticks });
        return;
      }
      if (view && view.lost !== lostShown) { lostShown = view.lost; setNoDraw(view.lost); }
      if (drawOk && view && !view.lost) {
        try {
          const rect = { x: 0, y: 0, w: size.w, h: size.h };
          if (leadLeft > 0 || !frame) {
            const inp = readInput(0);
            view.render(0, { ...camPos(setup, inp.raise, inp.step), yaw: inp.yaw, pitch: inp.pitch, zoom: inp.zoom }, { focusNear: 0, grain: 0 }, rect);
          } else {
            view.render(st.t, frame.pose, { focusNear: frame.focusNear, grain: frame.grain }, rect);
          }
          drawErrors = 0;
        } catch (e) {
          console.error(e);
          if (++drawErrors > 20) { drawOk = false; setNoDraw(true); }
        }
      }
      const rm = Math.ceil(SONG_LEN - st.t), ld = Math.ceil(leadLeft);
      if (rm !== shownRemain) { shownRemain = rm; setRemain(rm); }
      if (ld !== shownLead) { shownLead = ld; setLead(ld); }
      let nt = "";
      if (frame && leadLeft <= 0) {
        if (frame.angry) nt = "腕が高くてブレている";
        else if (frame.knee) nt = "膝を曲げている";
        else if (frame.focusNear > 0.5) nt = "ピントが手前の頭に合っている";
        else if (frame.grain > 0.6) nt = "寄りすぎて画質が荒れている";
      }
      if (nt !== shownNote) { shownNote = nt; setNote(nt); }
    };
    raf = requestAnimationFrame(loop);

    if (import.meta.env.DEV) {
      window.__bp = {
        ...(window.__bp || {}),
        shoot: {
          state: () => ({ ...st, ticks, leadLeft, touch: !sensor.on }),
          frame: () => frame,
          probe: () => (frame && view ? view.probe(st.t, frame.pose) : null),
          probeAt: (t: number, pose: Frame["pose"]) => view?.probe(t, pose),
          ctl: ctl.current,
        },
      };
    }
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(tiltTimer);
      window.removeEventListener("deviceorientation", onTilt);
      document.removeEventListener("visibilitychange", onVis);
      ro.disconnect();
      lock?.release().catch(() => {});
      view?.dispose();
    };
  }, [setup, tilt]);

  // 指でなぞって見回す(傾きが使える時も、足し引きとして効く)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (drag.current) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* つかめなくても、指が画面の上にある間は動く */ }
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const box = boxRef.current!;
    const z = ctl.current.zoom;
    ctl.current.dragYaw -= ((e.clientX - d.x) / box.clientWidth) * 2 * Math.atan((TAN_V * ASPECT) / z);
    ctl.current.dragPitch += ((e.clientY - d.y) / box.clientHeight) * 2 * Math.atan(TAN_V / z);
    ctl.current.dragPitch = Math.max(-1.4, Math.min(1.4, ctl.current.dragPitch));
    d.x = e.clientX; d.y = e.clientY;
  };
  const onUp = (e: React.PointerEvent) => { if (drag.current?.id === e.pointerId) drag.current = null; };

  const changeRaise = (v: number) => { ctl.current.raise = v; setRaise(v); };
  // 寄るつまみは倍率の比で並べる(寄れる最大が大きい機種でも、1〜2倍のあたりを細かく動かせる)
  const lens = setup.lens ?? DEFAULT_LENS;
  const zMax = lens.max, lz = Math.log(zMax / ZOOM_MIN);
  const toV = (z: number) => Math.log(z / ZOOM_MIN) / lz;
  const changeZoom = (v: number) => { const z = ZOOM_MIN * Math.exp(lz * v); ctl.current.zoom = z; setZoom(z); };
  const zoomMarks = lens.stops.filter((s) => s > ZOOM_MIN).map((s) => ({ v: toV(s), label: `${s}倍◎` }));
  const move = (d: number) => { const s = Math.max(-1, Math.min(1, ctl.current.step + d)); ctl.current.step = s; setStep(s); };
  const statusText = noDraw ? "この端末では会場の絵を出せません。曲はそのまま進み、点数まで出ます。" : note || (lead > 0 ? (touchMode ? "指でなぞって見回す" : "スマホを傾けて見回す") : "");
  const btn = "text-white font-bold";
  const btnStyle = { minWidth: 96, height: 48, background: "rgba(0,0,0,0.55)", fontSize: 14, touchAction: "manipulation" as const };

  return (
    <div className="fixed inset-0 flex items-center justify-center" style={{ background: "#000", zIndex: 50, touchAction: "none", overscrollBehavior: "none" }}>
      <div ref={boxRef} className="relative overflow-hidden" style={{ width: "min(100vw, calc(100dvh * 9 / 16))", aspectRatio: "9 / 16", background: "#111" }}>
        <canvas
          ref={canvasRef}
          aria-label="会場の覗き窓"
          style={{ width: "100%", height: "100%", display: "block", touchAction: "none", imageRendering: "pixelated" }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        />
        <div className="absolute left-0 right-0 top-0" style={{ height: 4, background: "rgba(255,255,255,0.3)" }}>
          <div style={{ height: 4, width: `${Math.max(0, 100 - (remain / SONG_LEN) * 100)}%`, background: "#fff" }} />
        </div>
        <div className="absolute text-white font-bold" style={{ left: 8, top: 12, fontSize: 14, background: "rgba(0,0,0,0.6)", padding: "4px 8px" }} aria-live="off">
          {lead > 0 ? "まもなく曲が始まります" : `のこり ${remain}秒`}
        </div>
        <button type="button" className="absolute text-white" style={{ right: 4, top: 4, width: 48, height: 48, fontSize: 18, background: "rgba(0,0,0,0.4)" }} aria-label="撮影をやめる" onClick={onCancel}>✕</button>
        {lead > 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-white font-black" style={{ fontSize: 72, textShadow: "0 0 8px #000" }}>{lead}</div>
        )}
        <div className="absolute left-0 right-0 flex justify-center pointer-events-none" style={{ top: 56, padding: "0 56px" }} role="status">
          {statusText && <span className="text-white font-bold" style={{ fontSize: 14, background: "rgba(0,0,0,0.6)", padding: "4px 8px" }}>{statusText}</span>}
        </div>
        <VSlider side="left" label="寄る" value={toV(zoom)} onChange={changeZoom} valueText={`${zoom.toFixed(1)}倍`} marks={zoomMarks} />
        <VSlider side="right" label="腕" value={raise} onChange={changeRaise} lowZone={KNEE_ZONE} highZone={1 - HIGH_ZONE} lowLabel="膝を曲げる" highLabel="上げすぎ"
          valueText={raise < KNEE_ZONE ? "膝" : raise > HIGH_ZONE ? "上げすぎ" : "ふつう"} />
        <div className="absolute left-0 right-0 flex items-center justify-center" style={{ bottom: 12, gap: 8 }}>
          <button type="button" className={btn} style={{ ...btnStyle, opacity: step <= -1 ? 0.4 : 1 }} disabled={step <= -1} onClick={() => move(-1)}>← 半歩</button>
          <span className="text-white" style={{ fontSize: 12, background: "rgba(0,0,0,0.6)", padding: "4px 6px", minWidth: 40, textAlign: "center" }} aria-label="立っている位置">{step < 0 ? "左" : step > 0 ? "右" : "元の位置"}</span>
          <button type="button" className={btn} style={{ ...btnStyle, opacity: step >= 1 ? 0.4 : 1 }} disabled={step >= 1} onClick={() => move(1)}>半歩 →</button>
        </div>
      </div>
    </div>
  );
}
