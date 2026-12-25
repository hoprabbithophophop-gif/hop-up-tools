// ?an=5 の平面の絵: 立体が出るまでの間と、立体が使えない端末で出す、1階のホームから見上げた簡単な絵。
// 位置と大きさは文字の層が決めた値（../narabeBus.ts）をそのまま使うので、立体に替わっても電車の先頭は動かない
import { useLayoutEffect, useRef } from "react";
import { BODY, BODY_LEN, groundFor, postThin, type Layout, type Narabe } from "../narabe";
import { onLayout, readLayout } from "../narabeBus";

interface Paint {
  /** 並び（メディア・チケット・YouTube・SNS）の車体の色と、新着の灯 */
  colors: string[];
  lit: boolean[];
}
/** 1両の長さと、次の車両までの間隔（m。three/train.ts の模型 × 1.3） */
const CAR = 7.28;
const CAR_STEP = 7.735;
const shade = (hex: string, k: number) => {
  const n = parseInt(hex.replace("#", ""), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)));
  return `rgb(${c.join(",")})`;
};

function draw(g: CanvasRenderingContext2D, W: number, H: number, L: Layout, narabe: Narabe, paint: Paint) {
  const { p, yh, F, cam } = L;
  const ground = groundFor(L.gap);
  const PLATS = ground.plats.map((x, i): [number, number] => [x, ground.widths[i]]);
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
    for (const x of ground.tracks) for (const r of [-0.82, 0.82]) quad([[x + r - 0.05, 0.15, NEAR], [x + r + 0.05, 0.15, NEAR], [x + r + 0.05, 0.15, FAR], [x + r - 0.05, 0.15, FAR]], "#7d8494");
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
  // （同じ側では、横に近い線路の車体が必ず手前に来る。先頭の奥行きで並べると、脇の先頭が隣の後ろの車両に塗りつぶされる）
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
    const hw = BODY.HALF;
    const side = cam.x > x ? hw : -hw;
    const wall = (y0: number, y1: number, d0: number, d1: number, fill: string) => quad([[x + side, y0, d0], [x + side, y1, d0], [x + side, y1, d1], [x + side, y0, d1]], fill);
    // 車両を奥から1両ずつ（横の面・屋根の縁・床下・扉・窓・帯）。長さと間は立体の模型と同じ
    for (let i = Math.round((len - CAR) / CAR_STEP); i >= 0; i--) {
      const a = d + (i ? CAR_STEP * i + 0.065 : 0);
      const b = a + CAR;
      if (i) {
        // 車両と車両のつなぎと、手前の車両の陰から見える前の面
        quad([[x - hw, 0.8, a], [x + hw, 0.8, a], [x + hw, 2.36, a], [x + hw * 0.88, 2.6, a], [x - hw * 0.88, 2.6, a], [x - hw, 2.36, a]], shade(color, 0.4));
        quad([[x + side * 0.6, 0.5, a - 0.5], [x + side * 0.6, 2.4, a - 0.5], [x + side * 0.6, 2.4, a], [x + side * 0.6, 0.5, a]], "#0c0f16");
      }
      const slope = (u0: number, y0: number, u1: number, y1: number, fill: string) => quad([[x + side * u0, y0, a], [x + side * u1, y1, a], [x + side * u1, y1, b], [x + side * u0, y0, b]], fill);
      slope(0.8, BODY.BOTTOM, 0.92, 0.85, "#0c0f16");
      wall(0.8, 2.36, a, b, shade(color, 0.62));
      slope(1, 2.36, 0.88, 2.6, shade(color, 0.75));
      slope(0.88, 2.6, 0.74, 2.68, "#1d2029");
      const at = (m: number, half: number, y0: number, y1: number, fill: string) => wall(y0, y1, a + CAR / 2 + (m - half) * 1.3, a + CAR / 2 + (m + half) * 1.3, fill);
      for (const m of [-1.4, 1.4]) at(m, 0.38, 0.96, 2.36, shade(color, 0.4));
      for (const m of [-0.48, 0.48]) at(m, 0.39, 1.71, 2.31, "#ffd9a0");
      for (const m of [-2.25, 2.25]) at(m, 0.33, 1.71, 2.31, "#ffd9a0");
      for (const m of [-1.57, -1.23, 1.23, 1.57]) at(m, 0.12, 1.71, 2.26, "#ffd9a0");
      wall(1.53, 1.58, a, b, "#c9a45c");
    }
    // 先頭（正面から）
    const px = (m: number) => X(x + m, d);
    const y = (m: number) => Y(m, d);
    const shape = (pts: [number, number][], fill: string) => {
      g.beginPath();
      pts.forEach(([u, v], i) => (i ? g.lineTo(px(u), y(v)) : g.moveTo(px(u), y(v))));
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    };
    const both = (half: [number, number][]) => [...half, ...half.map(([u, v]): [number, number] => [-u, v]).reverse()];
    // 下の覆いと連結器
    shape(both([[0.8, BODY.BOTTOM], [0.92, 0.85]]), "#0c0f16");
    shape(both([[0.14, 0.54], [0.14, 0.75]]), "#3a3f4a");
    // 車体の面と屋根の縁
    shape(both([[0.92, 0.8], [0.98, 0.84], [1, 0.92], [1, 2.36], [0.96, 2.49], [0.88, 2.6]]), shade(color, 1.08));
    shape(both([[0.88, 2.6], [0.74, 2.68], [0.53, 2.74], [0.22, 2.78]]), "#1d2029");
    // 前の窓（真ん中の柱で2枚）と、窓の下の真鍮の帯
    for (const m of [-1, 1]) shape([[0.04, 1.71], [0.75, 1.71], [0.81, 1.77], [0.81, 2.28], [0.75, 2.34], [0.04, 2.34]].map(([u, v]): [number, number] => [u * m, v]), "#0b1018");
    shape(both([[1, 1.53], [1, 1.58]]), "#c9a45c");
    // 前照灯（新着の時だけ灯る。無い時はガラスが暗い灰色）
    const hy = y(1.24);
    const halo = (cx: number, r: number, a: number) => {
      const h = g.createRadialGradient(cx, hy, 0, cx, hy, r);
      h.addColorStop(0, `rgba(255, 226, 170, ${a})`);
      h.addColorStop(0.35, `rgba(255, 207, 138, ${a * 0.35})`);
      h.addColorStop(1, "rgba(255, 207, 138, 0)");
      g.fillStyle = h;
      g.fillRect(cx - r, hy - r, r * 2, r * 2);
    };
    if (lit) halo(px(0), 2.2 * s, 0.45);
    for (const m of [-0.6, 0.6]) {
      for (const [r, fill] of [[0.195, "#c9a45c"], [0.156, lit ? "#fff2d2" : "#343942"]] as [number, string][]) {
        g.beginPath();
        g.arc(px(m), hy, r * s, 0, Math.PI * 2);
        g.fillStyle = fill;
        g.fill();
      }
      if (lit) halo(px(m), 0.75 * s, 0.9);
    }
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
