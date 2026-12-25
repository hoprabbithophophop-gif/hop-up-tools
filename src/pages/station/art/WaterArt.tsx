// お店側（形3）の水面の、平面の絵。立体の無い端末と、立体の準備が済むまでの間に、手前の広告の写真を波の傾きのとおりにゆがめて描く
import { useEffect, useRef } from "react";
import { SHOPS } from "../copy";
import { SHOT_ALPHA } from "./PillarArt";
import { onMise, readMise, type MiseLayout } from "../miseLayout";
import { PILLAR, panelMid, panelScale } from "../pillarShape";
import { SHOP_SHOTS } from "../shopShots";
import { CH, GH, GW, LOOK, onWater, readWater, seenPower } from "../water";

export function WaterArt() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const hero = cv?.parentElement;
    const g = cv?.getContext("2d");
    if (!cv || !hero || !g) return;
    const shots = new Map<number, HTMLImageElement>();
    let src: { key: string; px: Uint8ClampedArray } | null = null;
    const imageOf = (i: number) => {
      let im = shots.get(i);
      const url = SHOP_SHOTS[SHOPS[i]?.key ?? ""];
      if (!im && url) {
        im = new Image();
        im.src = url;
        im.onload = draw;
        shots.set(i, im);
      }
      return im?.complete && im.naturalWidth ? im : null;
    };
    /** 置き場所と大きさ。動く間も画面の大きさが替わった時も、柱の絵（MiseArt）と同じ知らせで動かす */
    const place = (b: MiseLayout["items"][number]) => {
      const u = b.w / PILLAR.W;
      const k = panelScale(b.h / u) * u;
      const cw = PILLAR.PW * k;
      const ch = PILLAR.PH * k;
      cv.style.transform = `translate(${(b.cx - cw / 2).toFixed(1)}px, ${(b.feet - panelMid(b.h / u) * u - ch / 2).toFixed(1)}px)`;
      cv.style.width = `${cw.toFixed(1)}px`;
      cv.style.height = `${ch.toFixed(1)}px`;
      return cw;
    };
    const follow = () => {
      const b = readMise(hero)?.items[readWater(hero)?.i ?? -1];
      if (b && !cv.hidden) place(b);
    };
    const draw = () => {
      const w = readWater(hero);
      const L = readMise(hero);
      const b = w && L?.items[w.i];
      // 手前から離れた店の絵は、隣の柱の後ろへ回るので出さない
      const P = w && L ? seenPower(w, L.f) : 0;
      const im = w && P > 0 && b ? imageOf(w.i) : null;
      cv.hidden = !im;
      if (!im || !w || !b) return;
      const cw = place(b);
      const z = Math.min(1.5, window.devicePixelRatio || 1);
      const W = Math.max(8, Math.round((cw * z) / 8) * 8);
      const H = Math.round((W * PILLAR.PH) / PILLAR.PW);
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
      const key = `${w.i}|${W}`;
      if (src?.key !== key) {
        // 柱の絵（PillarArt）と同じく、店の色の上に同じ濃さで重ねる。波の始まりと終わりに明るさが跳ばないように
        const paper = hero.querySelector(`.ms-art [data-shop="${w.i}"] [data-ad] rect:nth-of-type(2)`);
        g.fillStyle = paper ? getComputedStyle(paper).fill : "#000";
        g.fillRect(0, 0, W, H);
        g.globalAlpha = SHOT_ALPHA;
        g.drawImage(im, 0, 0, W, H);
        g.globalAlpha = 1;
        src = { key, px: g.getImageData(0, 0, W, H).data };
      }
      const out = g.createImageData(W, H);
      const o = out.data;
      const s = src.px;
      const F = w.field;
      for (let y = 0, q = 0; y < H; y++) {
        const fy = Math.min(GH - 1.001, Math.max(0, ((y + 0.5) / H) * GH - 0.5));
        const y0 = fy | 0;
        const ty = fy - y0;
        for (let x = 0; x < W; x++, q += 4) {
          const fx = Math.min(GW - 1.001, Math.max(0, ((x + 0.5) / W) * GW - 0.5));
          const x0 = fx | 0;
          const tx = fx - x0;
          const c = (y0 * GW + x0) * CH;
          const d = c + GW * CH;
          const mix = (n: number) => (F[c + n] * (1 - tx) + F[c + CH + n] * tx) * (1 - ty) + (F[d + n] * (1 - tx) + F[d + CH + n] * tx) * ty;
          const gx = mix(0) * P;
          const gy = mix(1) * P;
          const sx = Math.min(W - 1.001, Math.max(0, x - gx * LOOK.bend * W));
          const sy = Math.min(H - 1.001, Math.max(0, y - gy * LOOK.bend * W));
          const ux = sx | 0;
          const uy = sy | 0;
          const vx = sx - ux;
          const vy = sy - uy;
          const at = (uy * W + ux) * 4;
          const pick = (n: number) => (s[at + n] * (1 - vx) + s[at + 4 + n] * vx) * (1 - vy) + (s[at + W * 4 + n] * (1 - vx) + s[at + W * 4 + 4 + n] * vx) * vy;
          const lit = Math.min(1.7, Math.max(0.45, 1 + mix(2) * P * LOOK.gather));
          // 左上の灯りの照り返し
          const nx = -gx * LOOK.slope;
          const ny = -gy * LOOK.slope;
          const n = 1 / Math.sqrt(nx * nx + ny * ny + 1);
          const shine = Math.max(0, (nx * -0.34 + ny * -0.42 + 0.84) * n);
          const e = shine ** 48 * Math.min(1, (nx * nx + ny * ny) * 6) * 190;
          o[q] = pick(0) * lit + e;
          o[q + 1] = pick(1) * lit + e * 0.97;
          o[q + 2] = pick(2) * lit + e * 0.92;
          o[q + 3] = 255;
        }
      }
      g.putImageData(out, 0, 0);
    };
    draw();
    const off = [onWater(hero, draw), onMise(hero, follow)];
    return () => off.forEach((f) => f());
  }, []);
  return <canvas ref={ref} className="ms-water" aria-hidden="true" hidden />;
}
