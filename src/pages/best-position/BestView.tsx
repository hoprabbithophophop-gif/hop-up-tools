// 答え合わせの見比べ。自分の場所と、その番号・その身長でいちばん見やすかった場所から、同じ時刻に推しへ向けた止め絵を並べる。
import { useEffect, useState } from "react";
import { DEFAULT_RAISE, HIGH_ZONE } from "./sim/run";
import { simulateEntry } from "./sim/crowd";
import type { Crowd } from "./sim/crowd";
import { bestMoment, poseAt } from "./sim/analyze";
import type { BestResult } from "./sim/analyze";
import type { Placed, Spot, Venue } from "./sim/model";
import { StageView } from "./stage3d";
import { spotLabel } from "./TopMap";

interface Props { venue: Venue; crowd: Crowd; no: number; mine: Spot; minePlaced: Placed[]; best: BestResult; h: number; oshi: number }

const W = 180, H = 320;

export default function BestView({ venue, crowd, no, mine, minePlaced, best, h, oshi }: Props) {
  const [pics, setPics] = useState<{ mine: string; best: string; t: number } | null>(null);
  const [fail, setFail] = useState(false);
  const same = best.spotId === mine.id;
  useEffect(() => {
    let cancelled = false;
    const id = window.setTimeout(() => {
      try {
        const bs = venue.spots[best.spotId];
        const bestPlaced = simulateEntry(venue, crowd, no, best.spotId).placed;
        const m = bestMoment(venue, bestPlaced, bs, h, oshi, best.raise, best.step);
        const canvas = document.createElement("canvas");
        const view = new StageView(canvas);
        view.resize(W, H);
        // 描いた直後に、絵の土台から色を読み出して、ふつうの絵(2D)へ写してから画像にする。
        // (iPhone の Safari では、WebGL の絵をそのまま画像にすると空になることがあるため)
        const gl = view.renderer.getContext();
        const pw = canvas.width, ph = canvas.height;
        const px = new Uint8Array(pw * ph * 4);
        const flat = document.createElement("canvas");
        flat.width = pw; flat.height = ph;
        const g = flat.getContext("2d");
        if (!g) throw new Error("2d");
        const shot = (placed: Placed[], pose: typeof m.pose) => {
          view.setScene(venue, placed, oshi);
          view.clearAll();
          view.render(m.t, pose, { focusNear: 0, grain: 0 }, { x: 0, y: 0, w: W, h: H });
          if (gl.isContextLost()) throw new Error("lost");
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.readPixels(0, 0, pw, ph, gl.RGBA, gl.UNSIGNED_BYTE, px);
          // 読み出した色は下から上の順なので、上下を入れ替えて置く。全部同じ色なら描けていない
          const img = g.createImageData(pw, ph);
          let diff = 0;
          for (let y = 0; y < ph; y++) {
            const src = (ph - 1 - y) * pw * 4;
            img.data.set(px.subarray(src, src + pw * 4), y * pw * 4);
          }
          for (let i = 4; i < px.length; i += 4 * 97) if (px[i] !== px[0] || px[i + 1] !== px[1] || px[i + 2] !== px[2]) { diff++; if (diff > 20) break; }
          for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
          if (diff <= 20) throw new Error("blank");
          g.putImageData(img, 0, 0);
          return flat.toDataURL("image/jpeg", 0.85);
        };
        const b = shot(bestPlaced, m.pose);
        const a = same ? b : shot(minePlaced, poseAt(venue, mine, h, oshi, DEFAULT_RAISE, 0, m.t));
        view.dispose();
        if (!cancelled) setPics({ mine: a, best: b, t: m.t });
      } catch (e) {
        console.error(e);
        if (!cancelled) setFail(true);
      }
    }, 50);
    return () => { cancelled = true; window.clearTimeout(id); };
  }, [venue, crowd, no, mine, minePlaced, best, h, oshi, same]);

  if (fail) return <p className="text-sm">この端末では見比べの絵を出せません。</p>;
  if (!pics) return <p className="text-sm text-secondary" role="status">見比べの絵を描いています</p>;
  const arm = best.raise >= HIGH_ZONE ? "腕を高め" : best.raise < DEFAULT_RAISE ? "腕を低め" : "腕はふつう";
  const stepTxt = best.step < 0 ? "・半歩左" : best.step > 0 ? "・半歩右" : "";
  const fig = (src: string, cap: string, sub: string) => (
    <figure style={{ margin: 0 }}>
      <img src={src} alt={cap} style={{ width: "100%", aspectRatio: "9 / 16", display: "block", background: "#edeeef" }} />
      <figcaption className="text-xs" style={{ marginTop: 4 }}><b>{cap}</b><br />{sub}</figcaption>
    </figure>
  );
  return (
    <div>
      <p className="text-xs text-secondary">{Math.floor(pics.t)}秒の時に、3倍に寄って推しへ向けた見え方</p>
      {same
        ? <div style={{ maxWidth: 200, marginTop: 6 }}>{fig(pics.best, "あなたの場所がいちばん見やすかった", `${spotLabel(venue, mine)}・${arm}${stepTxt}`)}</div>
        : (
          <div className="grid grid-cols-2" style={{ gap: 6, marginTop: 6 }}>
            {fig(pics.mine, "あなたの場所", `${spotLabel(venue, mine)}・腕はふつう`)}
            {fig(pics.best, "いちばん見やすかった場所", `${spotLabel(venue, venue.spots[best.spotId])}・${arm}${stepTxt}`)}
          </div>
        )}
    </div>
  );
}
