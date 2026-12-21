import { useId, useLayoutEffect, useMemo, useRef, useState, type JSX, type RefObject } from "react";
import "./hero.css";
import { avoidPlateOverlaps, spreadTrainPlates, bubbleBox, plateBand, frontFracsFor, frontView, hangBottom, HANG_CLEAR, planBoards, writeBoards, boardHeights, pickAuto, writeAutoPick, boardEdge, type FrontFracs, type BoardLine } from "../plateLayout";

/* 立体が使えない時の、開いた画面いっぱいの平面の絵（前側: 改札を通った先の上の階から、手すり越しに下のホームを見下ろす）。
   立体の舞台と同じ寸法・同じカメラ（高さ・見下ろす角度・画角）で、平面の図形を透視図に描く。
   絵の横幅は親の縦横比に合わせて作り直す（高さは 800 で固定） */

export const HERO_VB_H = 800;
export type HeroPoint = [number, number];
export type HeroAnchors = Record<string, HeroPoint>;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const r1 = (v: number) => Math.round(v * 10) / 10;
export const pts = (list: HeroPoint[]) => list.map(([x, y]) => `${r1(x)},${r1(y)}`).join(" ");

/** 親（開いた画面の枠）の大きさを見張る。ok は一度でも測れたか（測る前は絵を組み立てない。組み立ててすぐ捨てる手間を省く） */
export function useHeroSize(ref: RefObject<SVGSVGElement | null>) {
  const [size, setSize] = useState({ w: 375, h: 700, ok: false });
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const read = () => {
      // 振り向きの回転中でも狂わないよう、変形の影響を受けない大きさで測る
      const r = { width: parent.clientWidth, height: parent.clientHeight };
      // 隠れている面（振り向いた先）は大きさが0になるので、駅の幅と画面の高さで見込んでおく（見えた時に測り直す）
      if (r.width < 1 || r.height < 1) {
        r.width = parent.closest<HTMLElement>(".station")?.clientWidth ?? 0;
        r.height = Math.max(520, window.innerHeight);
      }
      if (r.width < 1 || r.height < 1) return;
      setSize((s) => (s.ok && Math.abs(s.w - r.width) < 0.5 && Math.abs(s.h - r.height) < 0.5 ? s : { w: r.width, h: r.height, ok: true }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(parent);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/** 吹き出しの位置から、電車の先頭と床の縁を置く高さ（絵の高さに対する割合）を測る。絵は高さで合わせて切り取るので、画面の割合がそのまま使える */
function useFrontFracs(ref: RefObject<SVGSVGElement | null>, size: { w: number; h: number }) {
  const [f, setF] = useState<FrontFracs>({ nose: 0.68, edge: 0.81 });
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const read = () => {
      const bb = bubbleBox(parent);
      if (!bb) return;
      const v = frontFracsFor(bb, size.h);
      const r = (x: number) => Math.round(x * 400) / 400;
      const n = { nose: r(v.nose), edge: r(v.edge) };
      setF((o) => (o.nose === n.nose && o.edge === n.edge ? o : n));
    };
    read();
    // 吹き出しの大きさのほか、下の段（吹き出しと案内端末の並び）の大きさが変わって吹き出しが動いた時も測り直す
    const ro = new ResizeObserver(read);
    for (const b of parent.querySelectorAll(".st-bubble-wrap, .st-lane, .ly-aside")) ro.observe(b);
    return () => ro.disconnect();
  }, [ref, size]);
  return f;
}

/** 試作 ?an=2 の吊った発車案内の下の端（親の左上からの px）を見張る。吊っていなければ NaN */
function useHangBottom(ref: RefObject<SVGSVGElement | null>, size: { w: number; h: number }, on: boolean) {
  const [b, setB] = useState(NaN);
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent || !on) return;
    const read = () => {
      const v = Math.round(hangBottom(parent));
      setB((o) => (o === v || (Number.isNaN(o) && Number.isNaN(v)) ? o : v));
    };
    read();
    const ro = new ResizeObserver(read);
    const hang = parent.querySelector(".ly-hang");
    if (hang) ro.observe(hang);
    const mo = new MutationObserver(() => {
      const h = parent.querySelector(".ly-hang");
      if (h) ro.observe(h);
      read();
    });
    mo.observe(parent, { childList: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [ref, size, on]);
  return b;
}

/** 絵の横幅（高さ 800 に対して）。極端に細い・広い画面は切り取りに任せる */
export const heroVbWidth = (w: number, h: number) => Math.round(HERO_VB_H * clamp(w / h, 0.42, 2.4));

const NO_ANCHORS: HeroAnchors = {};
export { NO_ANCHORS };

/** 札（data-3d-anchor）を、絵の中の点の上に置く。立体の舞台と同じ決まり（親の左上から px） */
export function useHeroAnchors(ref: RefObject<SVGSVGElement | null>, size: { w: number; h: number }, vbW: number, anchors: HeroAnchors) {
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const place = () => {
      const scale = Math.max(size.w / vbW, size.h / HERO_VB_H);
      const ox = (size.w - vbW * scale) / 2;
      const oy = (size.h - HERO_VB_H * scale) / 2;
      // 先に幅を全部読んでから書く。札は画面の端から12px離す（立体の舞台と同じ決まり）
      const four = parent.dataset.layout === "four";
      const all: { el: HTMLElement; key: string; x: number; y: number; w: number; h: number; vis: boolean }[] = [];
      for (const el of parent.querySelectorAll<HTMLElement>("[data-3d-anchor]")) {
        const key = el.getAttribute("data-3d-anchor") ?? "";
        const p = anchors[key];
        if (!p) continue;
        const x = ox + p[0] * scale;
        const y = oy + p[1] * scale;
        const pw = el.offsetWidth;
        const half = pw / 2;
        const edge = 12;
        const cx = half * 2 + edge * 2 >= size.w ? size.w / 2 : Math.min(Math.max(x, half + edge), size.w - half - edge);
        // 電車4本の形の行き先表示は、点が横に画面の外でも端へ寄せて残す（立体の舞台と同じ決まり）
        const inX = (x >= 0 && x <= size.w) || (four && key.startsWith("train-"));
        all.push({ el, key, x: Math.round(cx), y: Math.round(y), w: pw, h: el.offsetHeight, vis: inX && y >= 0 && y <= size.h });
      }
      // 低い画面で札どうしが重なる時・札が吹き出しにかかる時は、少しずらして避ける（立体の舞台と同じ決まり）
      const moved = avoidPlateOverlaps(all, plateBand(parent), four);
      const spread = four ? spreadTrainPlates(all, moved, size.w) : new Map<string, number>();
      for (const e of all) {
        e.el.style.left = `${Math.round(spread.get(e.key) ?? e.x)}px`;
        e.el.style.top = `${Math.round(moved.get(e.key) ?? e.y)}px`;
        e.el.dataset.visible = e.vis ? "true" : "false";
      }
    };
    place();
    // 札が後から出てきた時にも置く
    const mo = new MutationObserver(place);
    mo.observe(parent, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [ref, size, vbW, anchors]);
}

/** ?an=3: 電光掲示板を置き、電車を停める深さを返す（立体の舞台と同じ planBoards）。掲示板の無い形では null */
function useBoardPlan(ref: RefObject<SVGSVGElement | null>, size: { w: number; h: number }, vbW: number, cam: Cam, boards: 1 | 2 | 3 | undefined) {
  const [dz, setDz] = useState<Record<BoardLine, number> | null>(null);
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent || !boards) return;
    const run = () => {
      const heights = boardHeights(parent);
      if (!heights) return;
      const scale = Math.max(size.w / vbW, size.h / HERO_VB_H);
      const ox = (size.w - vbW * scale) / 2;
      const oy = (size.h - HERO_VB_H * scale) / 2;
      const band = plateBand(parent);
      const project = (p: V3): [number, number] => {
        const q = prj(cam, p);
        return [ox + q[0] * scale, oy + q[1] * scale];
      };
      // 印なしの既定: 成り立つ置き方を選んで画面へ知らせる（立体の舞台と同じ pickAuto）
      const edge = boardEdge(parent, size.w);
      if (parent.dataset.auto === "1") writeAutoPick(parent, pickAuto(parent, { W: size.w, band, project, edge }));
      const plan = planBoards({ variant: boards, W: size.w, band, heights, project, edge });
      writeBoards(parent, plan);
      setDz((o) => (o && o.media === plan.dz.media && o.fc === plan.dz.fc && o.youtube === plan.dz.youtube && o.sns === plan.dz.sns ? o : plan.dz));
    };
    run();
    // 見張りから呼ばれた時は、次のコマで置き直す。見張っている掲示板の幅を同じコマの中で書き換えると、
    // ブラウザが「ResizeObserver loop」の知らせを出し、サイトの異常の記録に送られるため
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(run);
    });
    for (const b of parent.querySelectorAll("[data-board], .st-bubble-wrap, .st-tagline, .st-lane, .st-head, .ly-aside")) ro.observe(b);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [ref, size, vbW, cam, boards]);
  return boards ? dz : null;
}

/* ─── 立体の舞台と同じ寸法（メートル。three/backdrop.ts・three/hero.ts と揃える） ─── */

type V3 = [number, number, number];
const DECK_Y = 9;
const TRACK_X = [-13.4, -10.2, -3.4, 3.4, 10.2, 13.4];
const PLAT_X = [-17, -6.8, 0, 6.8, 17];
const PLAT_W = [3, 3, 3.6, 3, 3];
const PLAT_H = 1;
const TS = 1.3; // 列車の倍率
const RAIL_TOP = 0.15;
const NOSE_Z_BASE = -10.5;
const TRAIN_Z0_BASE = NOSE_Z_BASE - 3.2 * TS;
const GAUGE = 0.63 * TS;
const HALF_W = 40;
const ARC_R = 66;
const ARC_CY = -34;
const TH0 = Math.asin(HALF_W / ARC_R);
const SPRING_Y = ARC_CY + ARC_R * Math.cos(TH0);
const Z_END = -200;

const IRON = "#1b1f28";
const IRON_D = "#101319";
const BRASS = "#c9a45c";
const BRASS_L = "#e4c88a";
const ROOF = "#1d2029";

const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mean3 = (l: V3[]): V3 => {
  const s: V3 = [0, 0, 0];
  for (const p of l) for (let i = 0; i < 3; i++) s[i] += p[i] / l.length;
  return s;
};
const norm3 = (a: V3): V3 | null => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l < 1e-9 ? null : [a[0] / l, a[1] / l, a[2] / l];
};
const LIGHT = norm3([0.3, 1, 0.8]) as V3;

function parseHex(s: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((ch) => ch + ch).join("");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
/** 色を k 倍の明るさに（読めない色なら null） */
function tint(col: string, k: number): string | null {
  const c = parseHex(col);
  if (!c) return null;
  const f = (v: number) => Math.round(clamp(v * k, 0, 255));
  return `rgb(${f(c[0])},${f(c[1])},${f(c[2])})`;
}

/* ─── カメラ（three/hero.ts の fitFront と同じ置き方） ─── */

type Cam = { W: number; k: number; t: number; aspect: number; pos: V3; sp: number; cp: number; F: number };

function camFor(W: number, fr: FrontFracs): Cam {
  const aspect = W / HERO_VB_H;
  const v = frontView(aspect, fr);
  const V = (v.fov * Math.PI) / 180;
  const p = (v.pitch * Math.PI) / 180;
  const t = Math.tan(V / 2);
  return { W, k: v.k, t, aspect, pos: [0, DECK_Y + v.h, v.z], sp: Math.sin(p), cp: Math.cos(p), F: HERO_VB_H / 2 / t };
}
const depthOf = (c: Cam, p: V3) => -(p[1] - c.pos[1]) * c.sp - (p[2] - c.pos[2]) * c.cp;
function prj(c: Cam, p: V3): HeroPoint {
  const dy = p[1] - c.pos[1];
  const dz = p[2] - c.pos[2];
  const d = Math.max(0.05, -dy * c.sp - dz * c.cp);
  const up = dy * c.cp - dz * c.sp;
  return [c.W / 2 + ((p[0] - c.pos[0]) * c.F) / d, HERO_VB_H / 2 - (up * c.F) / d];
}
const ringZ = (x: number, y: number, z: number, r: number, n: number): V3[] =>
  Array.from({ length: n }, (_, i) => [x + Math.cos((2 * Math.PI * i) / n) * r, y + Math.sin((2 * Math.PI * i) / n) * r, z] as V3);
const ringY = (x: number, y: number, z: number, r: number, n: number, rz = r): V3[] =>
  Array.from({ length: n }, (_, i) => [x + Math.cos((2 * Math.PI * i) / n) * r, y, z + Math.sin((2 * Math.PI * i) / n) * rz] as V3);

type FaceOpt = { flat?: boolean; noCaps?: boolean; top?: string; stroke?: string; sw?: number; className?: string; opacity?: number };

/** 図形をためる道具（1つの物＝1つの g） */
class Draw {
  els: JSX.Element[] = [];
  private n = 0;
  constructor(readonly c: Cam) {}
  k() {
    return `e${this.n++}`;
  }
  P(p: V3) {
    return prj(this.c, p);
  }
  px(world: number, at: V3, min = 0.5) {
    return Math.max(min, (world * this.c.F) / Math.max(0.05, depthOf(this.c, at)));
  }
  poly(p: V3[], fill: string, o: FaceOpt = {}) {
    this.els.push(
      <polygon key={this.k()} points={pts(p.map((q) => this.P(q)))} style={{ fill }} stroke={o.stroke} strokeWidth={o.sw} opacity={o.opacity} className={o.className} />,
    );
  }
  line(a: V3, b: V3, stroke: string, sw: number, opacity?: number) {
    const A = this.P(a);
    const B = this.P(b);
    this.els.push(<line key={this.k()} x1={r1(A[0])} y1={r1(A[1])} x2={r1(B[0])} y2={r1(B[1])} stroke={stroke} strokeWidth={r1(sw)} opacity={opacity} />);
  }
  glow(at: V3, rWorld: number, fill: string, className?: string, opacity?: number) {
    const p = this.P(at);
    this.els.push(<circle key={this.k()} cx={r1(p[0])} cy={r1(p[1])} r={r1(this.px(rWorld, at))} fill={fill} className={className} opacity={opacity} />);
  }
  face(f: V3[], col: string, n: V3 | null, o: FaceOpt) {
    const lit = n ? 0.26 + 0.74 * Math.max(0, dot3(n, LIGHT)) : 1;
    const t = n ? tint(col, lit) : col;
    if (t) this.poly(f, t, o);
    else {
      this.poly(f, col, o);
      if (n) this.poly(f, "#000", { opacity: 1 - lit });
    }
  }
  /** 凸の底面を ext だけ押し出した柱。こちらを向いた面だけ、光の向きで陰をつけて描く */
  prism(base: V3[], ext: V3, col: string, o: FaceOpt = {}) {
    const top = base.map((p) => add3(p, ext));
    const C = mean3([...base, ...top]);
    const faces: V3[][] = o.noCaps ? [] : [base, top];
    for (let i = 0; i < base.length; i++) {
      const j = (i + 1) % base.length;
      faces.push([base[i], base[j], top[j], top[i]]);
    }
    for (const f of faces) {
      const fc = mean3(f);
      let n = norm3(cross3(sub3(f[1], f[0]), sub3(f[2], f[0])));
      if (!n) continue;
      if (dot3(n, sub3(fc, C)) < 0) n = [-n[0], -n[1], -n[2]];
      if (dot3(n, sub3(this.c.pos, fc)) <= 0) continue;
      this.face(f, f === top && o.top ? o.top : col, o.flat ? null : n, o);
    }
  }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, col: string, o?: FaceOpt) {
    this.prism([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, y1 - y0, 0], col, o);
  }
  cylZ(x: number, y: number, r: number, z0: number, z1: number, col: string, n = 14, o?: FaceOpt) {
    this.prism(ringZ(x, y, z0, r, n), [0, 0, z1 - z0], col, o);
  }
  cylY(x: number, z: number, r: number, y0: number, y1: number, col: string, n = 10, o?: FaceOpt) {
    this.prism(ringY(x, y0, z, r, n), [0, y1 - y0, 0], col, o);
  }
  g(key: string) {
    return <g key={key}>{this.els}</g>;
  }
}

type Ids = Record<string, string>;
type Obj = { key: string; d: number; el: JSX.Element };

/* ─── 止まっている電車（先頭がこちら向き。three/train.ts の寸法を写す） ─── */
function buildTrain(c: Cam, key: string, tx: number, paint: string, lit: boolean, id: Ids, dz = 0) {
  // dz: 奥へずらす量（電車4本の形の外側の2本だけ。立体の舞台と同じ置き方）
  const TRAIN_Z0 = TRAIN_Z0_BASE + dz;
  const NOSE_Z = NOSE_Z_BASE + dz;
  const d = new Draw(c);
  const W = (mx: number, my: number, mz: number): V3 => [tx + mz * TS, RAIL_TOP + my * TS, TRAIN_Z0 - mx * TS];
  const mbox = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, col: string, o?: FaceOpt) =>
    d.box(tx + (cz - sz / 2) * TS, tx + (cz + sz / 2) * TS, RAIL_TOP + (cy - sy / 2) * TS, RAIL_TOP + (cy + sy / 2) * TS, TRAIN_Z0 - (cx + sx / 2) * TS, TRAIN_Z0 - (cx - sx / 2) * TS, col, o);
  const mcylX = (x0: number, x1: number, my: number, mz: number, r: number, col: string, n = 16, o?: FaceOpt) =>
    d.cylZ(tx + mz * TS, RAIL_TOP + my * TS, r * TS, TRAIN_Z0 - x0 * TS, TRAIN_Z0 - x1 * TS, col, n, o);
  const mcylY = (mx: number, mz: number, r: number, y0: number, y1: number, col: string, n = 10, o?: FaceOpt) =>
    d.cylY(tx + mz * TS, TRAIN_Z0 - mx * TS, r * TS, RAIL_TOP + y0 * TS, RAIL_TOP + y1 * TS, col, n, o);
  const disc = (mx: number, my: number, mz: number, r: number, fill: string, o?: FaceOpt, n = 18) => d.poly(ringZ(tx + mz * TS, RAIL_TOP + my * TS, TRAIN_Z0 - mx * TS, r * TS, n), fill, o);
  // 町の中心（x=0）を向いた横腹
  const vis = tx < 0 ? 1 : -1;
  const paintD = tint(paint, 0.6) ?? paint;
  const win = `url(#${id.window})`;
  const sideQuad = (sx: number, mx0: number, mx1: number, my0: number, my1: number, fill: string) =>
    d.poly([[sx, RAIL_TOP + my0 * TS, TRAIN_Z0 - mx0 * TS], [sx, RAIL_TOP + my0 * TS, TRAIN_Z0 - mx1 * TS], [sx, RAIL_TOP + my1 * TS, TRAIN_Z0 - mx1 * TS], [sx, RAIL_TOP + my1 * TS, TRAIN_Z0 - mx0 * TS]], fill);

  if (lit) {
    // 灯った時は、先頭の前の線路に光がこぼれる
    d.poly(ringY(tx, RAIL_TOP + 0.02, NOSE_Z + 0.6, 2.6, 18, 2.2), `url(#${id.headGlow})`, { opacity: 0.85, className: "st-hero-glow" });
  }

  // 客車（奥から）
  for (let ci = 2; ci >= 0; ci--) {
    const cx = 5.6 + ci * 5.95;
    mbox(cx, 0.58, 0, 5.6, 0.26, 1.3, IRON_D);
    mbox(cx, 1.55, 0, 5.6, 1.6, 1.9, paint);
    mbox(cx, 0.92, 0, 5.62, 0.34, 1.92, paintD);
    const zN = TRAIN_Z0 - (cx - 2.95) * TS;
    const zF = TRAIN_Z0 - (cx + 2.95) * TS;
    const sec = [[-1.02, 0], [-0.9, 0.13], [-0.5, 0.24], [0, 0.28], [0.5, 0.24], [0.9, 0.13], [1.02, 0]].map(([u, v]) => [tx + u * TS, RAIL_TOP + (2.35 + v) * TS, zN] as V3);
    d.prism(sec, [0, 0, zF - zN], ROOF);
    // 屋根の上の明かり取り（細い暖色の線）
    d.line(W(cx - 2.4, 2.64, 0), W(cx + 2.4, 2.64, 0), "#e6b56e", d.px(0.06, W(cx, 2.64, 0)), 0.35);
    const sx = tx + vis * (0.962 * TS + 0.006);
    for (const wx of [-2.1, -1.26, -0.42, 0.42, 1.26, 2.1]) sideQuad(sx, cx + wx - 0.28, cx + wx + 0.28, 1.41, 2.03, win);
    for (const ly of [1.12, 2.3]) d.line([sx, RAIL_TOP + ly * TS, TRAIN_Z0 - (cx - 2.8) * TS], [sx, RAIL_TOP + ly * TS, TRAIN_Z0 - (cx + 2.8) * TS], BRASS, 0.8, 0.6);
  }

  // 機関車
  mbox(-0.1, 0.62, 0, 5.4, 0.3, 1.25, IRON_D);
  mbox(1.45, 1.55, 0, 1.5, 1.5, 1.5, paint);
  mbox(1.45, 0.92, 0, 1.52, 0.24, 1.52, paintD);
  {
    // 運転室の前窓・横窓
    const zf = TRAIN_Z0 - 0.695 * TS;
    for (const wz of [-0.35, 0.35])
      d.poly([[tx + (wz - 0.17) * TS, RAIL_TOP + 1.72 * TS, zf], [tx + (wz + 0.17) * TS, RAIL_TOP + 1.72 * TS, zf], [tx + (wz + 0.17) * TS, RAIL_TOP + 2.08 * TS, zf], [tx + (wz - 0.17) * TS, RAIL_TOP + 2.08 * TS, zf]], win, { stroke: BRASS, sw: 0.7 });
    sideQuad(tx + vis * (0.755 * TS + 0.006), 1.14, 1.76, 1.6, 2.1, win);
  }
  mbox(1.4, 2.34, 0, 1.75, 0.08, 1.8, ROOF);
  mbox(-0.95, 0.86, 0, 4.0, 0.05, 1.45, IRON_D);
  d.line(W(-2.95, 0.89, vis * 0.73), W(1.05, 0.89, vis * 0.73), BRASS, 0.9, 0.7);
  // ボイラーと真鍮の帯
  mcylX(-2.5, 0.6, 1.36, 0, 0.56, paint);
  for (const bx of [-2.0, -0.95, 0.1]) mcylX(bx - 0.035, bx + 0.035, 1.36, 0, 0.575, BRASS, 16, { noCaps: true });
  mcylY(0.25, 0, 0.14, 1.85, 2.02, BRASS, 8, { top: BRASS_L });
  mcylY(-0.95, 0, 0.27, 1.8, 2.1, BRASS, 10, { top: BRASS_L });
  // 煙室と扉
  mcylX(-2.75, -2.13, 1.36, 0, 0.6, IRON);
  disc(-2.76, 1.36, 0, 0.5, IRON_D);
  disc(-2.765, 1.36, 0, 0.55, "none", { stroke: BRASS, sw: d.px(0.035, W(-2.76, 1.36, 0), 0.7) });
  {
    const cC = W(-2.77, 1.36, 0);
    const h = 0.18 * TS;
    const sw = d.px(0.03, cC, 0.6);
    d.line([cC[0] - h, cC[1], cC[2]], [cC[0] + h, cC[1], cC[2]], "#8a7448", sw);
    d.line([cC[0], cC[1] - h, cC[2]], [cC[0], cC[1] + h, cC[2]], "#8a7448", sw);
    const py = cC[1] + 0.32 * TS;
    d.poly([[cC[0] - 0.18 * TS, py - 0.05 * TS, cC[2]], [cC[0] + 0.18 * TS, py - 0.05 * TS, cC[2]], [cC[0] + 0.18 * TS, py + 0.05 * TS, cC[2]], [cC[0] - 0.18 * TS, py + 0.05 * TS, cC[2]]], BRASS);
  }
  // 煙突
  mcylY(-2.35, 0, 0.17, 1.85, 2.55, IRON);
  mcylY(-2.35, 0, 0.23, 2.55, 2.66, BRASS, 10, { top: BRASS });
  d.poly(ringY(tx, RAIL_TOP + 2.665 * TS, TRAIN_Z0 + 2.35 * TS, 0.15 * TS, 10), "#06080c");
  // 緩衝梁と緩衝器
  mbox(-2.85, 0.62, 0, 0.12, 0.5, 1.5, paintD);
  d.line(W(-2.915, 0.85, -0.72), W(-2.915, 0.85, 0.72), BRASS, d.px(0.02, W(-2.9, 0.85, 0), 0.6), 0.6);
  for (const bz of [-0.5, 0.5]) {
    mcylX(-3.2, -2.91, 0.66, bz, 0.09, IRON, 8);
    disc(-3.22, 0.66, bz, 0.14, "#8a6a34", { stroke: BRASS, sw: 0.6 }, 12);
  }
  // 前照灯（新しい情報がある時は灯る）
  const lamps: [number, number, number, number][] = [
    [-2.95, 2.0, 0, 0.09],
    [-2.92, 0.99, -0.5, 0.065],
    [-2.92, 0.99, 0.5, 0.065],
  ];
  for (const [lx, ly, lz, lr] of lamps) {
    mbox(lx, ly, lz, 0.2, lr * 2.4, lr * 2.4, IRON_D);
    disc(lx - 0.105, ly, lz, lr, lit ? "#fff0c8" : "#4a4030", { className: lit ? "st-hero-lamp" : undefined }, 12);
  }
  if (lit) {
    // 灯った時は、先頭全体が暖かい光に包まれ、前照灯の光の輪が大きく広がる
    d.glow(W(-3.4, 1.3, 0), 2.1, `url(#${id.headGlow})`, "st-hero-glow", 0.5);
    for (const [lx, ly, lz, lr] of lamps) d.glow(W(lx - 0.2, ly, lz), lr * 14, `url(#${id.headGlow})`, "st-hero-glow");
  }
  // 蒸気（煙突から上と奥へ）
  const ch = W(-2.35, 2.75, 0);
  for (let i = 0; i < 6; i++) d.glow([ch[0] + 0.12 * i * -vis, ch[1] + 0.3 + 0.62 * i, ch[2] - 0.5 * i], 0.32 + 0.24 * i, `url(#${id.steam})`, undefined, 0.5 - 0.06 * i);

  return { el: d.g(key), anchor: prj(c, W(-2.1, 3.55, 0)), d: depthOf(c, W(-3.2, 1, 0)) };
}

/* ─── 前側の組み立て ─── */
/** 電車4本の形（試作 ?an=1・2）の外側の2本。無い時は今の形（中央の2本と工事中の柵4つ） */
export type HeroOuter = { mediaNew: boolean; snsNew: boolean; mediaColor: string; snsColor: string; hangY?: number; boardDz?: Record<BoardLine, number> | null };

function buildFront(c: Cam, fcNew: boolean, ytNew: boolean, fcColor: string, ytColor: string, id: Ids, pxPerVb: number, outer?: HeroOuter) {
  const W = c.W;
  const anchors: HeroAnchors = {};
  const yH = HERO_VB_H / 2 - (c.F * c.sp) / c.cp; // 地平線
  const yEdge = prj(c, [0, DECK_Y, -0.25])[1]; // 上の階の床の縁

  /* 奥（夜の空・屋根の鉄骨・横の石の壁） */
  const back = new Draw(c);
  back.els.push(<rect key="bg" x={0} y={0} width={W} height={HERO_VB_H} fill={`url(#${id.night})`} />);
  const arcAt = (th: number, z: number, r = ARC_R): V3 => [r * Math.sin(th), ARC_CY + r * Math.cos(th), z];
  const arcPts = (z: number, r = ARC_R, n = 16) => Array.from({ length: n + 1 }, (_, i) => arcAt(-TH0 + (2 * TH0 * i) / n, z, r));
  {
    // 奥の妻面: 下は夜の外へ開き、上は扇形のガラスの衝立
    const end = [[-HALF_W, 0, Z_END] as V3, ...arcPts(Z_END), [HALF_W, 0, Z_END] as V3];
    back.poly(end, `url(#${id.sky})`);
    const glowC = prj(c, [0, 1, Z_END]);
    back.els.push(<ellipse key="cityglow" cx={r1(glowC[0])} cy={r1(glowC[1])} rx={r1(back.px(34, [0, 1, Z_END]))} ry={r1(back.px(9, [0, 1, Z_END]))} fill={`url(#${id.cityGlow})`} />);
    [[-24, 22], [-12, 27], [6, 29], [18, 24], [-3, 25], [28, 18], [-30, 16], [12, 20]].forEach(([sx, sy], i) => back.glow([sx, sy, Z_END], i % 3 === 0 ? 0.28 : 0.18, "#e9e1cc", undefined, 0.5));
    const sw = back.px(0.35, [0, 10, Z_END], 0.8);
    back.line([-HALF_W, 9, Z_END], [HALF_W, 9, Z_END], IRON, back.px(0.6, [0, 9, Z_END], 1));
    for (let i = 1; i < 12; i++) back.line([0, 9, Z_END], arcAt(-TH0 + (2 * TH0 * i) / 12, Z_END), IRON, sw);
    for (const mx of [-26, -13, 13, 26]) back.line([mx, 0, Z_END], [mx, 9, Z_END], IRON, sw);
  }
  // 横の壁（アーチの窓に灯り）
  for (const s of [-1, 1]) {
    const X = s * HALF_W;
    back.poly([[X, 0, -2], [X, SPRING_Y, -2], [X, SPRING_Y, Z_END], [X, 0, Z_END]], `url(#${id.wall})`);
    for (let zc = -28; zc > Z_END + 6; zc -= 12) {
      const sh: V3[] = [[X, 2.5, zc + 3.2], [X, 11, zc + 3.2]];
      for (let i = 1; i < 8; i++) {
        const a = (Math.PI * i) / 8;
        sh.push([X, 11 + Math.sin(a) * 3.2, zc + Math.cos(a) * 3.2]);
      }
      sh.push([X, 11, zc - 3.2], [X, 2.5, zc - 3.2]);
      back.poly(sh, `url(#${id.winGlow})`, { stroke: "#2d2a24", sw: 0.8 });
    }
  }
  // 屋根の鉄骨（奥へ並ぶアーチ・柱・母屋）
  const trussZ: number[] = [];
  for (let z = -10; z > Z_END; z -= 12) trussZ.push(z);
  for (let i = 0; i <= 8; i++) {
    const th = -TH0 + (2 * TH0 * i) / 8;
    back.line(arcAt(th, trussZ[0], ARC_R - 0.2), arcAt(th, Z_END, ARC_R - 0.2), "#141821", 1.2, 0.9);
  }
  for (const z of trussZ) {
    const a = arcPts(z).map((p) => prj(c, p));
    const b = arcPts(z, ARC_R - 1.8, 12).map((p) => prj(c, p));
    const sw = back.px(0.55, [0, 20, z], 0.7);
    back.els.push(<polyline key={`tr${z}`} points={pts(a)} fill="none" stroke="#1a1f2b" strokeWidth={r1(sw)} />);
    back.els.push(<polyline key={`tb${z}`} points={pts(b)} fill="none" stroke="#2a3040" strokeWidth={r1(sw * 0.4)} />);
    for (const s of [-1, 1]) back.line([s * (HALF_W - 0.4), 0, z], [s * (HALF_W - 0.4), SPRING_Y, z], "#151922", back.px(0.9, [s * 39.6, 8, z], 0.8));
  }
  // 吊り灯（屋根の鉄骨から下がる）
  for (const z of trussZ.slice(0, 10))
    for (const x of [-27, -15, 15, 27]) {
      const p: V3 = [x, DECK_Y + 8.5, z];
      back.line(p, [x, DECK_Y + 11, z], "#151922", 0.8);
      back.glow(p, 1.6, `url(#${id.lampGlow})`);
      back.glow(p, 0.22, "#ffd89a");
    }

  /* 下の階の床（砂利・線路・乗り場） */
  const ground = new Draw(c);
  ground.poly([[-HALF_W, 0, -1], [HALF_W, 0, -1], [HALF_W, 0, Z_END], [-HALF_W, 0, Z_END]], `url(#${id.ballast})`);
  // 前の電車の顔を照らす灯の明るみ
  ground.poly(ringY(0, 0.02, -15, 11, 20, 9), `url(#${id.pool})`, { opacity: 0.8 });
  TRACK_X.forEach((tx, i) => {
    let dPath = "";
    for (let z = -2; z > -110; z -= 1.2) {
      const q = [prj(c, [tx - 1.3, 0.06, z + 0.13]), prj(c, [tx + 1.3, 0.06, z + 0.13]), prj(c, [tx + 1.3, 0.06, z - 0.13]), prj(c, [tx - 1.3, 0.06, z - 0.13])];
      if (Math.abs(q[0][1] - q[3][1]) < 0.4) break;
      dPath += `M${q.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L")}Z`;
    }
    ground.els.push(<path key={`sl${i}`} d={dPath} fill="#1b1611" />);
    for (const g of [-GAUGE, GAUGE]) ground.poly([[tx + g - 0.045, RAIL_TOP, -1], [tx + g + 0.045, RAIL_TOP, -1], [tx + g + 0.045, RAIL_TOP, Z_END], [tx + g - 0.045, RAIL_TOP, Z_END]], `url(#${id.rail})`);
  });
  PLAT_X.forEach((px, i) => {
    const hw = PLAT_W[i] / 2;
    ground.box(px - hw, px + hw, 0, PLAT_H, Z_END, -1, "#4a4740", { top: "#3b3832" });
    // 石の目地
    let jd = "";
    for (let z = -3; z > -70; z -= 2.4) {
      const a = prj(c, [px - hw, PLAT_H, z]);
      const b = prj(c, [px + hw, PLAT_H, z]);
      jd += `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`;
    }
    ground.els.push(<path key={`pj${i}`} d={jd} stroke="#201e1a" strokeWidth={0.8} fill="none" opacity={0.7} />);
    // 乗り場の縁の線（古い真鍮色）
    for (const s of [-1, 1]) {
      const e = px + s * (hw - 0.25);
      ground.poly([[e - 0.07, PLAT_H + 0.01, -1], [e + 0.07, PLAT_H + 0.01, -1], [e + 0.07, PLAT_H + 0.01, Z_END], [e - 0.07, PLAT_H + 0.01, Z_END]], "#a8935f", { opacity: 0.65 });
    }
  });

  /* 物（乗り場の灯柱・工事中の柵・電車）。遠い物から描く */
  const objects: Obj[] = [];
  const glows = new Draw(c);
  PLAT_X.forEach((px, i) => {
    for (let z = -9; z > -95; z -= 10) {
      const d = new Draw(c);
      const head: V3 = [px, 4.4, z];
      d.poly(ringY(px, PLAT_H + 0.01, z, 1.8, 14, 2.6), `url(#${id.pool})`);
      const w = 0.07;
      d.poly([[px - w, PLAT_H, z], [px + w, PLAT_H, z], [px + w, 4.4, z], [px - w, 4.4, z]], "#11141b");
      if (depthOf(c, head) < 45) {
        d.cylY(px, z, 0.17, 4.4, 4.85, "#ffd89a", 6, { flat: true, stroke: "#5c4a2a", sw: 0.5 });
        d.cylY(px, z, 0.24, 4.85, 4.97, "#1a1f2a", 6, { top: "#8a6a34" });
      } else d.glow([px, 4.6, z], 0.18, "#ffd89a");
      objects.push({ key: `lamp${i}${z}`, d: depthOf(c, head), el: d.g(`lamp${i}${z}`) });
      glows.glow([px, 4.6, z], 1.5, `url(#${id.lampGlow})`);
    }
  });

  // 止まっている2本の電車（?an=3 の電光掲示板の形では、停める深さを掲示板の置き方が決める）
  const bdz = outer?.boardDz ?? null;
  for (const [key, tx, paint, lit] of [
    ["train-fc", TRACK_X[2], fcColor, fcNew],
    ["train-youtube", TRACK_X[3], ytColor, ytNew],
  ] as [string, number, string, boolean][]) {
    const t = buildTrain(c, key, tx, paint, lit, id, bdz ? bdz[key.replace("train-", "") as BoardLine] : 0);
    objects.push({ key, d: t.d, el: t.el });
    anchors[key] = t.anchor;
  }

  if (outer) {
    // 電車4本の形: 外側の2本は、車体が画面の端で切れず、札が中央の2本の札に重ならない所まで奥に停める（柵は出さない。立体の舞台と同じ決まり）
    const wide4 = W * pxPerVb >= 700;
    const box4 = (p: HeroPoint): [number, number, number, number] => {
      const hw = (wide4 ? 64 : 43) / pxPerVb;
      const h = 48 / pxPerVb;
      return [p[0] - hw, p[1] - h, p[0] + hw, p[1]];
    };
    const hit4 = (a: [number, number, number, number], b: [number, number, number, number]) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const center = ["train-fc", "train-youtube"].map((k) => box4(anchors[k]));
    for (const [key, tx, paint, lit] of [
      ["train-media", TRACK_X[1], outer.mediaColor, outer.mediaNew],
      ["train-sns", TRACK_X[4], outer.snsColor, outer.snsNew],
    ] as [string, number, string, boolean][]) {
      // ?an=2 は、吊った発車案内の陰に隠れる深さまでは奥へ行かない。初めから隠れる時は手前へ寄せる（立体の舞台と同じ決まり）
      const anchorAt = (z: number) => prj(c, [tx, RAIL_TOP + 3.55 * TS, TRAIN_Z0_BASE + z + 2.1 * TS]);
      const below = (z: number) => outer.hangY === undefined || anchorAt(z)[1] >= outer.hangY;
      let dz = -lerp(12, 3, c.k);
      if (bdz) dz = bdz[key.replace("train-", "") as BoardLine];
      else if (!below(dz)) {
        while (dz < 0 && !below(dz)) dz = Math.min(0, dz + 0.5);
      } else {
        let last = dz;
        for (let i = 0; i < 80; i++) {
          if (!below(dz)) {
            dz = last;
            break;
          }
          last = dz;
          const nose = TRAIN_Z0_BASE + dz;
          const ex = prj(c, [tx + Math.sign(tx) * 1.6, 1, nose + 2.1 * TS])[0];
          if (Math.abs(ex - W / 2) <= 0.47 * W && !center.some((b) => hit4(box4(anchorAt(dz)), b))) break;
          dz -= 0.5;
        }
      }
      const t = buildTrain(c, key, tx, paint, lit, id, dz);
      objects.push({ key, d: t.d, el: t.el });
      anchors[key] = t.anchor;
    }
  }

  // 工事中の柵（外側の4本。外の2本は少し奥。横長の画面では手前へ寄せる＝立体の舞台と同じ）。
  // 細い画面・低い画面では、柵が画面の端で切れず、札（本番の札の大きさの見込み）が電車の札・隣の柵の札に重ならない深さまで奥へずらす
  const wide = W * pxPerVb >= 700;
  const plateBox = (p: HeroPoint, train: boolean): [number, number, number, number] => {
    const hw = (train ? (wide ? 64 : 43) : 31) / pxPerVb;
    const h = (train ? 48 : 39) / pxPerVb;
    return [p[0] - hw, p[1] - h, p[0] + hw, p[1]];
  };
  const hits = (a: [number, number, number, number], b: [number, number, number, number]) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const zFor = (bx: number, z0: number, avoid: [number, number, number, number][]) => {
    const need = Math.max((Math.abs(bx) * c.F) / (0.36 * W), ((Math.abs(bx) + 1.5) * c.F) / (0.48 * W));
    let z = Math.min(z0, c.pos[2] - (need + (1 - c.pos[1]) * c.sp) / c.cp);
    for (let i = 0; i < 60 && avoid.some((b) => hits(plateBox(prj(c, [bx, 2.51, z]), false), b)); i++) z -= 0.5;
    return z;
  };
  const trainBoxes = ["train-fc", "train-youtube"].map((k) => plateBox(anchors[k], true));
  const zRadio = zFor(TRACK_X[1], lerp(-25, -13, c.k), trainBoxes);
  const zMag = zFor(TRACK_X[4], lerp(-25, -13, c.k), trainBoxes);
  const innerBoxes = [plateBox(prj(c, [TRACK_X[1], 2.51, zRadio]), false), plateBox(prj(c, [TRACK_X[4], 2.51, zMag]), false)];
  const cons: [string, number, number][] = [
    ["cons-tv", TRACK_X[0], zFor(TRACK_X[0], lerp(-38, -22, c.k), [...trainBoxes, ...innerBoxes])],
    ["cons-radio", TRACK_X[1], zRadio],
    ["cons-magazine", TRACK_X[4], zMag],
    ["cons-ameblo", TRACK_X[5], zFor(TRACK_X[5], lerp(-38, -22, c.k), [...trainBoxes, ...innerBoxes])],
  ];
  if (!outer) cons.forEach(([key, bx, z]) => {
    const d = new Draw(c);
    const clipId = `${id.base}-c${key}`;
    const planks: [number, number, number][] = [
      [1.4, 1.52, 1.96],
      [1.15, 0.92, 1.22],
    ];
    const pq = (hw: number, y0: number, y1: number): V3[] => [[bx - hw, y0, z], [bx + hw, y0, z], [bx + hw, y1, z], [bx - hw, y1, z]];
    d.poly(ringY(bx, 0.05, z + 0.4, 1.9, 12, 1.2), "#000", { opacity: 0.35 });
    for (const lx of [-1.05, 1.05]) d.poly([[bx + lx - 0.07, 0.05, z - 0.04], [bx + lx + 0.07, 0.05, z - 0.04], [bx + lx + 0.07, 2.05, z - 0.04], [bx + lx - 0.07, 2.05, z - 0.04]], "#2a241c");
    d.els.push(
      <defs key="defs">
        <clipPath id={clipId}>
          {planks.map(([hw, y0, y1], i) => (
            <polygon key={i} points={pts(pq(hw, y0, y1).map((p) => prj(c, p)))} />
          ))}
        </clipPath>
      </defs>,
    );
    const stripes: JSX.Element[] = [<polygon key="base" points={pts(pq(1.5, 0.9, 2.0).map((p) => prj(c, p)))} fill="#7a2c22" />];
    for (let s = -2.4; s < 1.6; s += 0.5) stripes.push(<polygon key={s} points={pts(([[bx + s, 0.9, z], [bx + s + 0.25, 0.9, z], [bx + s + 1.35, 2.0, z], [bx + s + 1.1, 2.0, z]] as V3[]).map((p) => prj(c, p)))} fill="#c4b48e" />);
    d.els.push(
      <g key="stripes" clipPath={`url(#${clipId})`}>
        {stripes}
      </g>,
    );
    planks.forEach(([hw, y0, y1]) => d.poly(pq(hw, y0, y1), "none", { stroke: "#e4c88a", sw: 0.6, opacity: 0.35 }));
    d.glow([bx, 2.16, z], 0.11, "#d0503a");
    d.glow([bx, 2.16, z], 0.55, `url(#${id.redGlow})`);
    objects.push({ key, d: depthOf(c, [bx, 1, z]), el: d.g(key) });
    anchors[key] = prj(c, [bx, 2.51, z]);
  });
  objects.sort((a, b) => b.d - a.d);

  /* 手前: 上の階の床・手すり（改札はこちらの後ろ。振り向くと見える） */
  const deck = new Draw(c);
  deck.els.push(<rect key="deck" x={0} y={r1(yEdge)} width={W} height={r1(HERO_VB_H - yEdge + 2)} fill={`url(#${id.deck})`} />);
  {
    const zN = c.pos[2] - 0.4;
    let jd = "";
    for (let x = -30; x <= 30; x += 1.5) {
      const a = prj(c, [x, DECK_Y, -0.25]);
      const b = prj(c, [x, DECK_Y, zN]);
      jd += `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`;
    }
    for (let z = 1.25; z < zN; z += 1.5) {
      const a = prj(c, [-30, DECK_Y, z]);
      const b = prj(c, [30, DECK_Y, z]);
      jd += `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`;
    }
    deck.els.push(<path key="joints" d={jd} stroke="#07090d" strokeWidth={1} fill="none" opacity={0.75} />);
  }
  // 手すり（鉄の柱・ガラス・真鍮の笠木）
  deck.poly([[-HALF_W, DECK_Y, -0.27], [HALF_W, DECK_Y, -0.27], [HALF_W, DECK_Y, -0.2], [-HALF_W, DECK_Y, -0.2]], BRASS, { opacity: 0.5 });
  deck.poly([[-HALF_W, DECK_Y + 0.1, 0.05], [HALF_W, DECK_Y + 0.1, 0.05], [HALF_W, DECK_Y + 1.09, 0.05], [-HALF_W, DECK_Y + 1.09, 0.05]], `url(#${id.glass})`);
  deck.box(-HALF_W, HALF_W, DECK_Y, DECK_Y + 0.1, 0.02, 0.08, IRON);
  for (let x = -HALF_W + 1; x <= HALF_W - 1; x += 2.4) {
    const sx = prj(c, [x, DECK_Y + 0.5, 0.05])[0];
    if (sx < -20 || sx > W + 20) continue;
    deck.box(x - 0.03, x + 0.03, DECK_Y, DECK_Y + 1.1, 0.02, 0.08, IRON);
  }
  deck.box(-HALF_W, HALF_W, DECK_Y + 1.09, DECK_Y + 1.15, 0.02, 0.08, "#8a6a34", { top: "#b8924f" });

  return { back: back.els, ground: ground.els, objects: objects.map((o) => o.el), glows: glows.els, deck: deck.els, anchors, yH, yEdge, haze: prj(c, [0, 0, -50])[1] };
}

export function HeroFrontArt({ fcNew, ytNew, fcColor, ytColor, outer, boards }: { fcNew: boolean; ytNew: boolean; fcColor: string; ytColor: string; outer?: HeroOuter; boards?: 1 | 2 | 3 }) {
  const ref = useRef<SVGSVGElement>(null);
  const size = useHeroSize(ref);
  const vbW = heroVbWidth(size.w, size.h);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = useMemo(() => {
    const names = ["night", "sky", "cityGlow", "wall", "winGlow", "ballast", "rail", "pool", "lampGlow", "redGlow", "headGlow", "window", "steam", "glass", "deck", "haze", "vignette"];
    const o: Ids = { base: `sthd${uid}` };
    names.forEach((n) => (o[n] = `sthd${uid}-${n}`));
    return o;
  }, [uid]);
  // 電車の先頭の足元を吹き出しの上の端のすぐ上、上の階の床の縁を吹き出しの下の端に置く（立体の舞台と同じ置き方）
  const fracs = useFrontFracs(ref, size);
  const cam = useMemo(() => camFor(vbW, fracs), [vbW, fracs]);
  // 絵の 1 単位が画面の何 px か（札の大きさの見込みに使う）
  const pxPerVb = Math.round(Math.max(size.w / vbW, size.h / HERO_VB_H) * 100) / 100;
  const oM = outer?.mediaNew, oS = outer?.snsNew, oMc = outer?.mediaColor, oSc = outer?.snsColor;
  // ?an=2: 外側の2本の札の点を置いてよい一番上（吊った発車案内の下の端＋札1枚。絵の単位）
  const hangPx = useHangBottom(ref, size, oMc !== undefined);
  const hangY = Number.isFinite(hangPx) ? Math.round(((hangPx + HANG_CLEAR - (size.h - HERO_VB_H * Math.max(size.w / vbW, size.h / HERO_VB_H)) / 2) / Math.max(size.w / vbW, size.h / HERO_VB_H)) * 10) / 10 : undefined;
  // ?an=3: 電光掲示板の置き方と、電車を停める深さ（立体の舞台と同じ planBoards）
  const boardDz = useBoardPlan(ref, size, vbW, cam, boards);
  const bdzKey = boardDz ? `${boardDz.media},${boardDz.fc},${boardDz.youtube},${boardDz.sns}` : "";
  const g = useMemo(
    () => (size.ok ? buildFront(cam, fcNew, ytNew, fcColor, ytColor, id, pxPerVb, oMc === undefined ? undefined : { mediaNew: !!oM, snsNew: !!oS, mediaColor: oMc, snsColor: oSc ?? "", hangY, boardDz: bdzKey ? (Object.fromEntries(["media", "fc", "youtube", "sns"].map((l, i) => [l, Number(bdzKey.split(",")[i])])) as Record<BoardLine, number>) : null }) : null),
    [size.ok, cam, fcNew, ytNew, fcColor, ytColor, id, pxPerVb, oM, oS, oMc, oSc, hangY, bdzKey],
  );
  useHeroAnchors(ref, size, vbW, g?.anchors ?? NO_ANCHORS);
  // 測る前（最初の描画）は空の絵だけ置く。測った直後の描き直しで組み立てる（画面に出る前に済む）
  if (!g) return <svg ref={ref} className="st-hero-svg" viewBox={`0 0 ${vbW} ${HERO_VB_H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" />;
  const hz = (v: number) => clamp(v, 0, 1);
  const hazeTop = g.yH - 80;
  const hazeSpan = Math.max(1, g.yEdge - hazeTop);

  return (
    <svg ref={ref} className="st-hero-svg" viewBox={`0 0 ${vbW} ${HERO_VB_H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id.night} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#05070b" />
          <stop offset="1" stopColor="#0a0d14" />
        </linearGradient>
        <linearGradient id={id.sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0c1426" />
          <stop offset="0.75" stopColor="#18213a" />
          <stop offset="1" stopColor="#3a3124" />
        </linearGradient>
        <radialGradient id={id.cityGlow}>
          <stop offset="0" stopColor="#ffcf8a" stopOpacity="0.4" />
          <stop offset="1" stopColor="#ffcf8a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id.wall} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0d1017" />
          <stop offset="1" stopColor="#1a1915" />
        </linearGradient>
        <linearGradient id={id.winGlow} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#4a3a22" />
          <stop offset="1" stopColor="#15130f" />
        </linearGradient>
        <linearGradient id={id.ballast} gradientUnits="userSpaceOnUse" x1="0" y1={r1(g.yH)} x2="0" y2={r1(g.yEdge)}>
          <stop offset="0" stopColor="#0a0c10" />
          <stop offset="1" stopColor="#17181b" />
        </linearGradient>
        <linearGradient id={id.rail} gradientUnits="userSpaceOnUse" x1="0" y1={r1(g.yEdge)} x2="0" y2={r1(g.yH)}>
          <stop offset="0" stopColor="#a3a7b0" />
          <stop offset="1" stopColor="#353a45" />
        </linearGradient>
        <radialGradient id={id.pool}>
          <stop offset="0" stopColor="#ffc983" stopOpacity="0.34" />
          <stop offset="1" stopColor="#ffc983" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id.lampGlow}>
          <stop offset="0" stopColor="#ffd89a" stopOpacity="0.55" />
          <stop offset="0.35" stopColor="#ffcf8a" stopOpacity="0.16" />
          <stop offset="1" stopColor="#ffcf8a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id.redGlow}>
          <stop offset="0" stopColor="#e0604a" stopOpacity="0.4" />
          <stop offset="1" stopColor="#e0604a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id.headGlow}>
          <stop offset="0" stopColor="#fff0c8" stopOpacity="0.9" />
          <stop offset="0.25" stopColor="#ffcf8a" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffcf8a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id.window} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe2a8" />
          <stop offset="1" stopColor="#c97a34" />
        </linearGradient>
        <radialGradient id={id.steam}>
          <stop offset="0" stopColor="#ddd8ce" stopOpacity="0.7" />
          <stop offset="0.6" stopColor="#bfb9ae" stopOpacity="0.24" />
          <stop offset="1" stopColor="#bfb9ae" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id.glass} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c9d6e2" stopOpacity="0.1" />
          <stop offset="0.15" stopColor="#0a0d12" stopOpacity="0.12" />
          <stop offset="1" stopColor="#05070b" stopOpacity="0.4" />
        </linearGradient>
        <linearGradient id={id.deck} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#121419" />
          <stop offset="1" stopColor="#1e2027" />
        </linearGradient>
        <linearGradient id={id.haze} gradientUnits="userSpaceOnUse" x1="0" y1={r1(hazeTop)} x2="0" y2={r1(g.yEdge)}>
          <stop offset="0" stopColor="#06080c" stopOpacity="0" />
          <stop offset={hz((g.yH - hazeTop) / hazeSpan)} stopColor="#06080c" stopOpacity="0.85" />
          <stop offset={hz((g.haze - hazeTop) / hazeSpan)} stopColor="#06080c" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={id.vignette} cx="0.5" cy="0.5" r="0.75">
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.6" />
        </radialGradient>
      </defs>
      {g.back}
      {g.ground}
      {g.objects}
      <rect x={0} y={r1(hazeTop)} width={vbW} height={r1(hazeSpan)} fill={`url(#${id.haze})`} />
      <g className="st-hero-glows">{g.glows}</g>
      {g.deck}
      <rect x={0} y={0} width={vbW} height={HERO_VB_H} fill={`url(#${id.vignette})`} pointerEvents="none" />
    </svg>
  );
}
