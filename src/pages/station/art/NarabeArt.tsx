// ?an=5 の平面の絵: 立体が出るまでの間と、立体が使えない端末で出す、1階のホームから見上げた簡単な絵。
// 位置と大きさは文字の層が決めた値（../narabeBus.ts）をそのまま使うので、立体に替わっても電車の先頭は動かない
import { useLayoutEffect, useRef } from "react";
import { BODY, BODY_LEN, postThin, type Layout, type Narabe } from "../narabe";
import { onLayout, readLayout } from "../narabeBus";

interface Paint {
  /** 並び（メディア・チケット・YouTube・SNS）の車体の色と、新着の灯 */
  colors: string[];
  lit: boolean[];
}
const PLATS: [number, number][] = [
  [-17, 3],
  [-6.8, 3],
  [0, 3.6],
  [6.8, 3],
  [17, 3],
];
const RAILS = [-13.4, -10.2, -3.4, 3.4, 10.2, 13.4];

const shade = (hex: string, k: number) => {
  const n = parseInt(hex.replace("#", ""), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)));
  return `rgb(${c.join(",")})`;
};

function draw(g: CanvasRenderingContext2D, W: number, H: number, L: Layout, narabe: Narabe, paint: Paint) {
  const { p, yh, F, cam } = L;
  const X = (x: number, d: number) => p + ((x - cam.x) * F) / d;
  const Y = (y: number, d: number) => yh + ((cam.y - y) * F) / d;
  const quad = (pts: [number, number, number][], fill: string) => {
    g.beginPath();
    pts.forEach(([x, y, d], i) => (i ? g.lineTo(X(x, d), Y(y, d)) : g.moveTo(X(x, d), Y(y, d))));
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  // 夜の吹き抜け
  const sky = g.createLinearGradient(0, 0, 0, yh);
  sky.addColorStop(0, "#0b1122");
  sky.addColorStop(1, "#2a3350");
  g.fillStyle = sky;
  g.fillRect(0, 0, W, yh + 1);
  const floor = g.createLinearGradient(0, yh, 0, H);
  floor.addColorStop(0, "#1b1f2c");
  floor.addColorStop(1, "#0b0e16");
  g.fillStyle = floor;
  g.fillRect(0, yh, W, H - yh);
  // アーチの屋根の骨
  for (const d of [150, 100, 68, 48, 34, 24]) {
    g.beginPath();
    for (let i = 0; i <= 24; i++) {
      const th = -0.65 + (1.3 * i) / 24;
      const x = 66 * Math.sin(th);
      const y = -34 + 66 * Math.cos(th);
      if (i) g.lineTo(X(x, d), Y(y, d));
      else g.moveTo(X(x, d), Y(y, d));
    }
    g.lineWidth = Math.max(0.8, (0.5 * F) / d);
    g.strokeStyle = `rgba(92, 108, 150, ${(0.18 + 6 / d).toFixed(2)})`;
    g.stroke();
  }
  // 奥の明かり
  const glow = g.createRadialGradient(p, yh, 0, p, yh, Math.max(60, W * 0.3));
  glow.addColorStop(0, "rgba(255, 205, 140, 0.5)");
  glow.addColorStop(1, "rgba(255, 205, 140, 0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  // ホームと線路の手前の端は、必ず画面の下より下に出す（途中で四角く途切れて見えないように）
  const NEAR = Math.min(1.6, Math.max(0.1, ((cam.y - 1) * F * 0.95) / Math.max(1, H - yh)));
  const FAR = 160;
  if (narabe === 1) {
    for (const x of RAILS) for (const r of [-0.82, 0.82]) quad([[x + r - 0.05, 0.15, NEAR], [x + r + 0.05, 0.15, NEAR], [x + r + 0.05, 0.15, FAR], [x + r - 0.05, 0.15, FAR]], "#7d8494");
    for (const [x, w] of PLATS) {
      const a = x - w / 2;
      const b = x + w / 2;
      if (a > cam.x) quad([[a, 0, NEAR], [a, 1, NEAR], [a, 1, FAR], [a, 0, FAR]], "#4a4f60");
      if (b < cam.x) quad([[b, 0, NEAR], [b, 1, NEAR], [b, 1, FAR], [b, 0, FAR]], "#4a4f60");
      quad([[a, 1, NEAR], [b, 1, NEAR], [b, 1, FAR], [a, 1, FAR]], "#7c7a80");
      quad([[a + 0.18, 1.01, NEAR], [a + 0.33, 1.01, NEAR], [a + 0.33, 1.01, FAR], [a + 0.18, 1.01, FAR]], "#b9a878");
      quad([[b - 0.33, 1.01, NEAR], [b - 0.18, 1.01, NEAR], [b - 0.18, 1.01, FAR], [b - 0.33, 1.01, FAR]], "#b9a878");
    }
  } else {
    // 横へ送る台が走る、床の横向きのレール
    for (const d of [5, 9, 14, 20, 28, 40, 60]) for (const o of [0, 0.5]) quad([[-60, 0.03, d + o], [60, 0.03, d + o], [60, 0.03, d + o + 0.1], [-60, 0.03, d + o + 0.1]], "#4d5468");
  }
  // 灯柱と電車を、奥から順に描く。線路に載ったままの並び（1）は、横に遠い物から描く
  // （同じ側では、横に近い線路の車体が必ず手前に来る。先頭の奥行きで並べると、脇の先頭が隣の客車に塗りつぶされる）
  const things: { x: number; d: number; f: () => void }[] = [];
  if (narabe === 1)
    for (const [x] of PLATS)
      for (let z = 14; z < 100; z += 10)
        things.push({
          x,
          d: z,
          f: () => {
            const thin = postThin(L, x, z);
            if (thin <= 0) return;
            g.globalAlpha = thin;
            g.strokeStyle = "#1c2232";
            g.lineWidth = Math.max(1, (0.14 * F) / z);
            g.beginPath();
            g.moveTo(X(x, z), Y(1, z));
            g.lineTo(X(x, z), Y(4.5, z));
            g.stroke();
            const r = Math.max(1.4, (0.2 * F) / z);
            const h = g.createRadialGradient(X(x, z), Y(4.4, z), 0, X(x, z), Y(4.4, z), r * 4);
            h.addColorStop(0, "rgba(255, 214, 150, 0.95)");
            h.addColorStop(0.3, "rgba(255, 194, 122, 0.45)");
            h.addColorStop(1, "rgba(255, 194, 122, 0)");
            g.fillStyle = h;
            g.fillRect(X(x, z) - r * 4, Y(4.4, z) - r * 4, r * 8, r * 8);
            g.globalAlpha = 1;
          },
        });
  L.trains.forEach((t, i) => things.push({ x: t.X, d: t.d, f: () => train(t.X, t.d, paint.colors[i], paint.lit[i]) }));
  things.sort((a, b) => (narabe === 1 && Math.abs(b.x - cam.x) - Math.abs(a.x - cam.x)) || b.d - a.d).forEach((x) => x.f());

  function train(x: number, d: number, color: string, lit: boolean) {
    const s = F / d;
    const len = BODY_LEN[narabe];
    if (narabe !== 1) {
      quad([[x - 1.15, 0.08, d - 1.2], [x + 1.15, 0.08, d - 1.2], [x + 1.15, 0.08, d + len], [x - 1.15, 0.08, d + len]], "#2c3244");
      quad([[x - 1.15, 0.08, d - 1.2], [x + 1.15, 0.08, d - 1.2], [x + 1.15, -0.02, d - 1.2], [x - 1.15, -0.02, d - 1.2]], "#c9a45c");
      for (const r of [-0.82, 0.82]) quad([[x + r - 0.06, 0.14, d - 1.2], [x + r + 0.06, 0.14, d - 1.2], [x + r + 0.06, 0.14, d + len], [x + r - 0.06, 0.14, d + len]], "#9aa1b0");
    }
    // 客車（先頭の後ろの箱。横の面と屋根）
    const c0 = d + 5.8;
    const c1 = d + len;
    const hw = BODY.COACH_HALF;
    const side = cam.x > x ? hw : -hw;
    quad([[x + side, 0.7, c0], [x + side, 3.1, c0], [x + side, 3.1, c1], [x + side, 0.7, c1]], shade(color, 0.62));
    quad([[x + side, 2.0, c0 + 0.6], [x + side, 2.6, c0 + 0.6], [x + side, 2.6, c1], [x + side, 2.0, c1]], "#ffd9a0");
    quad([[x - hw, 0.7, c0], [x + hw, 0.7, c0], [x + hw, 3.1, c0], [x - hw, 3.1, c0]], shade(color, 0.72));
    // 客車の下の黒い帯（床下の機械と車輪）。前の面は、線路との間が空いて見えないように下まで黒く
    quad([[x + side, 0.18, c0], [x + side, 0.7, c0], [x + side, 0.7, c1], [x + side, 0.18, c1]], "#0c0f16");
    quad([[x - hw, 0.18, c0], [x + hw, 0.18, c0], [x + hw, 0.7, c0], [x - hw, 0.7, c0]], "#0c0f16");
    // 機関車の胴: 先頭の丸から客車まで続く筒（横の面・上の面・下の黒い台車・運転台）
    const bw = 0.78;
    const bs = cam.x > x ? bw : -bw;
    quad([[x + bs, 0.18, d], [x + bs, 1.15, d], [x + bs, 1.15, c0], [x + bs, 0.18, c0]], "#0c0f16");
    quad([[x - bw, 0.18, d], [x + bw, 0.18, d], [x + bw, 1.15, d], [x - bw, 1.15, d]], "#0c0f16");
    quad([[x + bs, 1.15, d], [x + bs, 2.45, d], [x + bs, 2.45, c0], [x + bs, 1.15, c0]], shade(color, 0.55));
    quad([[x + bs * 0.55, 2.68, d], [x + bs, 2.35, d], [x + bs, 2.35, c0], [x + bs * 0.55, 2.68, c0]], shade(color, 0.8));
    quad([[x + side, 1.1, c0 - 1.7], [x + side, 3.05, c0 - 1.7], [x + side, 3.05, c0 - 0.2], [x + side, 1.1, c0 - 0.2]], shade(color, 0.66));
    quad([[x - hw, 1.1, c0 - 1.7], [x + hw, 1.1, c0 - 1.7], [x + hw, 3.05, c0 - 1.7], [x - hw, 3.05, c0 - 1.7]], shade(color, 0.76));
    // 先頭（正面から）
    const cx = X(x, d);
    const y = (m: number) => Y(m, d);
    const R = 0.78 * s;
    const cy = y(1.92);
    g.fillStyle = "#12151d";
    g.fillRect(cx - 0.85 * s, y(1.25), 1.7 * s, 1.0 * s);
    g.fillStyle = "#1a1e29";
    g.beginPath();
    g.moveTo(cx - 0.24 * s, y(2.6));
    g.lineTo(cx - 0.3 * s, y(BODY.TOP));
    g.lineTo(cx + 0.3 * s, y(BODY.TOP));
    g.lineTo(cx + 0.24 * s, y(2.6));
    g.fill();
    g.fillStyle = "#c9a45c";
    g.fillRect(cx - 0.33 * s, y(BODY.TOP), 0.66 * s, Math.max(1, 0.08 * s));
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.fillStyle = shade(color, 1.12);
    g.fill();
    g.lineWidth = Math.max(1, 0.07 * s);
    g.strokeStyle = "#c9a45c";
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, R * 0.74, 0, Math.PI * 2);
    g.fillStyle = "#1d2230";
    g.fill();
    g.fillStyle = shade(color, 1);
    g.fillRect(cx - s, y(1.28), 2 * s, 0.62 * s);
    g.fillStyle = "#c9a45c";
    for (const o of [-0.68, 0.68]) {
      g.beginPath();
      g.arc(cx + o * s, y(1.0), 0.17 * s, 0, Math.PI * 2);
      g.fill();
    }
    // 前照灯
    const hy = y(2.75);
    if (lit) {
      const h = g.createRadialGradient(cx, hy, 0, cx, hy, 1.5 * s);
      h.addColorStop(0, "rgba(255, 226, 170, 0.9)");
      h.addColorStop(1, "rgba(255, 207, 138, 0)");
      g.fillStyle = h;
      g.fillRect(cx - 1.5 * s, hy - 1.5 * s, 3 * s, 3 * s);
    }
    g.beginPath();
    g.arc(cx, hy, 0.15 * s, 0, Math.PI * 2);
    g.fillStyle = lit ? "#fff2d2" : "#8a6f45";
    g.fill();
  }
}

export function NarabeArt({ colors, lit }: { colors: string[]; lit: boolean[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const paint = useRef<Paint>({ colors, lit });
  paint.current = { colors, lit };
  const redraw = useRef(() => {});
  useLayoutEffect(() => {
    const cv = ref.current;
    // 親の ref は子の処理より後に付くので、自分の位置から親を探す（最初の1コマから描く）
    const hero = cv?.closest<HTMLElement>(".st-hero");
    if (!hero || !cv) return;
    redraw.current = () => {
      const v = readLayout(hero);
      const W = hero.clientWidth;
      const H = hero.clientHeight;
      if (!v || !W || !H) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
      }
      const g = cv.getContext("2d");
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(g, W, H, v.L, v.narabe, paint.current);
    };
    redraw.current();
    return onLayout(hero, () => redraw.current());
  }, []);
  // 灯と色が替わった時も描き直す
  useLayoutEffect(() => redraw.current());
  return <canvas ref={ref} className="nb-art" aria-hidden="true" />;
}
