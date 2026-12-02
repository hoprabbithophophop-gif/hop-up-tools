// 見返し。撮った時の操作の記録から同じ場面を描き直す(録画ではない)。
// 左が自分の画面、右が「自分の真後ろにいる150cmの人の画面」。右には自分の頭や上げた腕も写る。
import { useEffect, useMemo, useRef, useState } from "react";
import { SONG_LEN } from "./sim/model";
import { TICK, behindPose, behindSkipSpot, playerOcc } from "./sim/run";
import { calcMask, crowdOccs } from "./sim/view";
import type { RunSetup } from "./sim/run";
import { StageView } from "./stage3d";
import { REC } from "./ShootView";
import { clipsLen, pickClips } from "./sim/clips";
import type { Clip } from "./sim/clips";

/** 保存する動画の大きさ(画素)。見返しの2画面(左=自分、右=真後ろの150cmの人)をそのまま写す。録り始める前に決めておく */
const OUT_W = 728, OUT_H = 640;
import type { RunRecord } from "./ShootView";

interface Props { setup: RunSetup; rec: RunRecord }

export default function ReplayView({ setup, rec }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tRef = useRef(SONG_LEN / 2);
  const playRef = useRef(false);
  const [t, setT] = useState(SONG_LEN / 2);
  const [playing, setPlaying] = useState(false);
  const [noDraw, setNoDraw] = useState(false);
  // 端末への保存【仮】。録画の仕組みがある端末でだけボタンを出す。
  // カメラを触った瞬間の前後を数秒ずつ(少なければ推しがよく見えていた数秒も)つないで、自分の画面と真後ろの人の画面を並べた動画にする
  const clips = useMemo(() => pickClips(rec.frames, rec.ticks, REC, TICK, SONG_LEN, { zoom: 5, raise: 8, step: 9, gain: 10 }), [rec]);
  const clipsRef = useRef<Clip[]>(clips);
  clipsRef.current = clips;
  const clipAt = useRef(0);
  const outRef = useRef<HTMLCanvasElement>(null);
  const [recDone, setRecDone] = useState(0);
  const [save, setSave] = useState<"idle" | "rec" | "ready" | "fail">("idle");
  const [saveUrl, setSaveUrl] = useState("");
  const [saveExt, setSaveExt] = useState("mp4");
  const recRef = useRef(false);
  const recEnd = useRef<() => void>(() => {});
  const canSave = typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;
  useEffect(() => () => { if (saveUrl) URL.revokeObjectURL(saveUrl); }, [saveUrl]);
  const startSave = () => {
    const out = outRef.current;
    if (!out || recRef.current || !clips.length) return;
    try {
      const mime = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m));
      if (!mime) { setSave("fail"); return; }
      // 大きさは録り始める前に決める(途中で変えると、端末によっては最初の大きさのまま縦横が崩れる)
      out.width = OUT_W; out.height = OUT_H;
      const g = out.getContext("2d");
      if (!g) { setSave("fail"); return; }
      g.fillStyle = "#f8f9fa"; g.fillRect(0, 0, OUT_W, OUT_H);
      const stream = out.captureStream(30);
      const mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_500_000 });
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      mr.onerror = () => { recRef.current = false; setSave("fail"); };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: mime.split(";")[0] });
        // 空の動画は渡さない
        if (blob.size < 1000 || !recRef.current) { recRef.current = false; setSave((v) => (v === "rec" ? "fail" : v)); return; }
        recRef.current = false;
        setSaveExt(mime.includes("mp4") ? "mp4" : "webm");
        setSaveUrl(URL.createObjectURL(blob));
        setSave("ready");
      };
      recEnd.current = () => { try { mr.stop(); } catch { recRef.current = false; setSave("fail"); } playRef.current = false; setPlaying(false); };
      recRef.current = true;
      clipAt.current = 0;
      tRef.current = clips[0].from; setT(clips[0].from);
      setRecDone(0);
      playRef.current = true; setPlaying(true);
      setSave("rec");
      mr.start();
    } catch (e) {
      console.error(e);
      recRef.current = false;
      setSave("fail");
    }
  };
  const cancelSave = () => { recRef.current = false; playRef.current = false; setPlaying(false); recEnd.current(); setSave("idle"); };

  useEffect(() => {
    const canvas = canvasRef.current!, box = boxRef.current!;
    let view: StageView;
    try {
      view = new StageView(canvas);
      view.setScene(setup.venue, setup.placed, setup.oshi);
    } catch (e) {
      console.error(e);
      setNoDraw(true);
      return;
    }
    const skip = behindSkipSpot(setup);
    let raf = 0, last = performance.now(), drawn = -1, w = 0, h = 0, errors = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (document.hidden) return;
      if (playRef.current) {
        tRef.current += dt;
        if (recRef.current) {
          // 見どころの終わりまで来たら、次の見どころの始まりへ。全部流したら録り終える
          const cs = clipsRef.current, c = cs[clipAt.current];
          if (c && tRef.current >= c.to) {
            clipAt.current++;
            const n = cs[clipAt.current];
            if (n) tRef.current = n.from;
            else { tRef.current = c.to - TICK; recEnd.current(); }
          }
          setRecDone(cs.slice(0, clipAt.current).reduce((a, x) => a + x.to - x.from, 0) + (cs[clipAt.current] ? Math.max(0, tRef.current - cs[clipAt.current].from) : 0));
        } else if (tRef.current >= SONG_LEN) { tRef.current = SONG_LEN - TICK; playRef.current = false; setPlaying(false); }
        setT(tRef.current);
      }
      const bw = box.clientWidth, bh = box.clientHeight;
      const resized = bw !== w || bh !== h;
      if (resized) { w = bw; h = bh; view.resize(w, h); }
      const i = Math.min(rec.ticks - 1, Math.max(0, Math.floor(tRef.current / TICK)));
      if (i === drawn && !resized) return;
      if (view.lost || rec.ticks === 0) return;
      try {
        const o = i * REC, f = rec.frames, tt = i * TICK;
        const gap = 4, half = Math.floor((w - gap) / 2);
        const own = { x: f[o], y: f[o + 1], z: f[o + 2], yaw: f[o + 3], pitch: f[o + 4], zoom: f[o + 5] };
        view.clearAll(0xf8f9fa);
        view.render(tt, own, { focusNear: f[o + 6], grain: f[o + 7] }, { x: 0, y: 0, w: half, h });
        view.render(tt, behindPose(setup, tt), { focusNear: 0, grain: 0 }, { x: half + gap, y: 0, w: w - half - gap, h }, playerOcc(setup, f[o + 8], f[o + 9]), skip);
        const out = outRef.current;
        if (recRef.current && out) {
          // 保存用: 描いたばかりの2画面を、大きさの決まった絵へ写して、見出しと時刻を重ねる
          const g = out.getContext("2d")!;
          g.drawImage(canvas, 0, 0, OUT_W, OUT_H);
          const half2 = OUT_W * (half / w);
          g.font = "bold 22px system-ui, sans-serif";
          g.textBaseline = "top";
          const tag = (text: string, x: number) => { const tw = g.measureText(text).width; g.fillStyle = "rgba(0,0,0,0.6)"; g.fillRect(x, 10, tw + 16, 34); g.fillStyle = "#fff"; g.fillText(text, x + 8, 16); };
          tag("自分の画面", 10);
          tag("真後ろの150cmの人", half2 + 12);
          const sec = Math.floor(tt), mm = Math.floor(sec / 60), ss = String(sec % 60).padStart(2, "0");
          g.font = "bold 20px system-ui, sans-serif";
          const tm = `${mm}:${ss}`, tw = g.measureText(tm).width;
          g.fillStyle = "rgba(0,0,0,0.6)"; g.fillRect(10, OUT_H - 44, tw + 16, 34);
          g.fillStyle = "#fff"; g.fillText(tm, 18, OUT_H - 38);
        }
        drawn = i;
        errors = 0;
      } catch (e) {
        console.error(e);
        if (++errors > 20) { cancelAnimationFrame(raf); setNoDraw(true); }
      }
    };
    raf = requestAnimationFrame(loop);
    if (import.meta.env.DEV) {
      window.__bp = {
        ...(window.__bp || {}),
        replay: {
          seek: (x: number) => { tRef.current = x; setT(x); },
          stepAt: (x: number) => rec.frames[Math.min(rec.ticks - 1, Math.max(0, Math.floor(x / TICK))) * REC + 9],
          probeBehind: (x: number) => {
            const i = Math.min(rec.ticks - 1, Math.max(0, Math.floor(x / TICK))), o = i * REC;
            drawn = -1;
            return view.probe(i * TICK, behindPose(setup, i * TICK), playerOcc(setup, rec.frames[o + 8], rec.frames[o + 9]), skip);
          },
          // 絵と計算の突き合わせ(観客と自分の体が、同じ画素にあるか)
          mismatch: (x: number, which: "mine" | "behind", zoom = 0) => {
            const i = Math.min(rec.ticks - 1, Math.max(0, Math.floor(x / TICK))), o = i * REC, f = rec.frames, tt = i * TICK;
            drawn = -1;
            const W = 180, H = 320;
            const me = which === "behind" ? playerOcc(setup, f[o + 8], f[o + 9]) : null;
            const pose = which === "behind" ? behindPose(setup, tt) : { x: f[o], y: f[o + 1], z: f[o + 2], yaw: f[o + 3], pitch: f[o + 4], zoom: Math.abs(zoom) || f[o + 5] };
            const hide = which === "behind" ? skip : -1;
            const a = view.crowdMask(tt, pose, me, hide, W, H);
            const occs = crowdOccs(setup.placed, tt, hide);
            if (me) occs.push(me);
            const b = calcMask(pose, occs, W, H);
            let both = 0, onlyDrawn = 0, onlyCalc = 0;
            for (let k = 0; k < W * H; k++) { if (a[k] && b[k]) both++; else if (a[k]) onlyDrawn++; else if (b[k]) onlyCalc++; }
            const n = W * H;
            return { drawn: (both + onlyDrawn) / n, calc: (both + onlyCalc) / n, onlyDrawn: onlyDrawn / n, onlyCalc: onlyCalc / n, triangles: view.crowdTriangles, masks: zoom < 0 || which === "behind" ? [Array.from(a), Array.from(b)] : null };
          },
          probeMine: (x: number) => {
            const i = Math.min(rec.ticks - 1, Math.max(0, Math.floor(x / TICK))), o = i * REC, f = rec.frames;
            drawn = -1;
            return view.probe(i * TICK, { x: f[o], y: f[o + 1], z: f[o + 2], yaw: f[o + 3], pitch: f[o + 4], zoom: f[o + 5] });
          },
        },
      };
    }
    return () => { cancelAnimationFrame(raf); view.dispose(); };
  }, [setup, rec]);

  const toggle = () => {
    if (!playRef.current && tRef.current >= SONG_LEN - 0.2) { tRef.current = 0; setT(0); }
    playRef.current = !playRef.current;
    setPlaying(playRef.current);
  };
  const seek = (v: number) => { tRef.current = v; setT(v); };

  return (
    <div>
      {save === "rec"
        ? <p className="text-xs font-bold" role="status">保存用に書き出し中 {Math.min(100, Math.round((recDone / Math.max(0.1, clipsLen(clips))) * 100))}%(このまま待つ)</p>
        : (
          <div className="grid grid-cols-2" style={{ gap: 4 }}>
            <p className="text-xs font-bold">自分の画面</p>
            <p className="text-xs font-bold">真後ろの150cmの人の画面</p>
          </div>
        )}
      <div ref={boxRef} className="relative" style={{ width: "100%", aspectRatio: "18.2 / 16", marginTop: 4, background: "#edeeef" }}>
        {noDraw
          ? <p className="text-sm p-4">この端末では見返しの絵を出せません。</p>
          : <canvas ref={canvasRef} aria-label="見返し。左が自分の画面、右が真後ろの150cmの人の画面" style={{ width: "100%", height: "100%", display: "block", imageRendering: "pixelated" }} />}
        {/* 保存用の絵(書き出しの間だけ、見返しの上に重ねて見せる) */}
        <canvas ref={outRef} aria-hidden="true" className="absolute" style={{ inset: 0, width: "100%", height: "100%", display: save === "rec" ? "block" : "none" }} />
      </div>
      <div className="flex items-center" style={{ gap: 12, marginTop: 8 }}>
        <button type="button" onClick={toggle} disabled={save === "rec"} className="bg-primary text-on-primary-fixed font-bold" style={{ minWidth: 88, height: 48, fontSize: 14 }}>{playing ? "❚❚ 止める" : "▶ 再生"}</button>
        <input type="range" min={0} max={SONG_LEN - TICK} step={0.1} value={t} onChange={(e) => seek(Number(e.target.value))} disabled={save === "rec"} aria-label="見返す位置" style={{ flex: 1, height: 48, accentColor: "#000" }} />
        <span className="text-xs" style={{ minWidth: 44, textAlign: "right" }}>{Math.floor(t)}秒</span>
      </div>
      {canSave && !noDraw && (
        <div className="flex flex-wrap items-center" style={{ gap: 8, marginTop: 8 }}>
          {save === "idle" && clips.length > 0 && <button type="button" onClick={startSave} style={{ minHeight: 48, padding: "0 1rem", fontSize: 14, fontWeight: 700, background: "#fff" }}>見どころを動画にして保存(約{Math.ceil(clipsLen(clips))}秒かかる)</button>}
          {save === "rec" && <button type="button" onClick={cancelSave} style={{ minHeight: 48, padding: "0 1rem", fontSize: 14, fontWeight: 700, background: "#fff" }}>書き出しをやめる</button>}
          {save === "ready" && <a href={saveUrl} download={`best-position.${saveExt}`} className="font-bold" style={{ minHeight: 48, padding: "0 1rem", fontSize: 14, background: "#000", color: "#fff", display: "inline-flex", alignItems: "center" }}>動画を保存する</a>}
          {save === "fail" && <p className="text-sm" role="status">この端末では動画にできませんでした。見返しはそのまま使えます。</p>}
        </div>
      )}
    </div>
  );
}
