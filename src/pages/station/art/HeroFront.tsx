import { useId, useLayoutEffect, useMemo, useRef, useState, type JSX, type RefObject } from "react";
import "./hero.css";

/* 立体が使えない時の、開いた画面いっぱいの平面の絵（前側: 改札の前の上の階から、下のホームを見下ろす）。
   絵の横幅は親の縦横比に合わせて作り直す（高さは 800 で固定）。大事な物は真ん中に寄せる */

export const HERO_VB_H = 800;
export type HeroPoint = [number, number];
export type HeroAnchors = Record<string, HeroPoint>;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const r1 = (v: number) => Math.round(v * 10) / 10;
export const pts = (list: HeroPoint[]) => list.map(([x, y]) => `${r1(x)},${r1(y)}`).join(" ");

/** 親（開いた画面の枠）の大きさを見張る */
export function useHeroSize(ref: RefObject<SVGSVGElement | null>) {
  const [size, setSize] = useState({ w: 375, h: 700 });
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const read = () => {
      // 振り向きの回転中でも狂わないよう、変形の影響を受けない大きさで測る
      const r = { width: parent.clientWidth, height: parent.clientHeight };
      if (r.width < 1 || r.height < 1) return;
      setSize((s) => (Math.abs(s.w - r.width) < 0.5 && Math.abs(s.h - r.height) < 0.5 ? s : { w: r.width, h: r.height }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(parent);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/** 絵の横幅（高さ 800 に対して）。極端に細い・広い画面は切り取りに任せる */
export const heroVbWidth = (w: number, h: number) => Math.round(HERO_VB_H * clamp(w / h, 0.42, 2.4));

/** 札（data-3d-anchor）を、絵の中の点の上に置く。立体の舞台と同じ決まり（親の左上から px） */
export function useHeroAnchors(ref: RefObject<SVGSVGElement | null>, size: { w: number; h: number }, vbW: number, anchors: HeroAnchors) {
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const place = () => {
      const scale = Math.max(size.w / vbW, size.h / HERO_VB_H);
      const ox = (size.w - vbW * scale) / 2;
      const oy = (size.h - HERO_VB_H * scale) / 2;
      parent.querySelectorAll<HTMLElement>("[data-3d-anchor]").forEach((el) => {
        const p = anchors[el.getAttribute("data-3d-anchor") ?? ""];
        if (!p) return;
        const x = ox + p[0] * scale;
        const y = oy + p[1] * scale;
        el.style.left = `${Math.round(x)}px`;
        el.style.top = `${Math.round(y)}px`;
        el.dataset.visible = x >= 0 && x <= size.w && y >= 0 && y <= size.h ? "true" : "false";
      });
    };
    place();
    // 札が後から出てきた時にも置く
    const mo = new MutationObserver(place);
    mo.observe(parent, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [ref, size, vbW, anchors]);
}

/* ─── 前側の組み立て ─── */

type Cam = { W: number; H: number; cx: number; yV: number; f: number; Hc: number; zt: number; unit: number; yRail: number };
type Shape = { key: string; z: number; el: JSX.Element };

// 線路と乗り場の並び（左から 乗り場・線路・乗り場…。線路の幅 1、乗り場の幅 0.8）
const TRACK_X = [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5];
const PLAT_X = [-5.4, -3.6, -1.8, 0, 1.8, 3.6, 5.4];
const Z_FAR = 16;
const SHED_X = 7;
const SPRING = 5;
const CROWN = 8;

function camFor(W: number): Cam {
  const t = clamp((W - 400) / 880, 0, 1);
  const unit = 91 + 45 * t; // 電車の鼻先での 1 の大きさ（px）
  const zt = 1.5;
  const yV = 288 - 24 * t;
  const yRail = 560;
  return { W, H: HERO_VB_H, cx: W / 2, yV, f: unit * zt, Hc: (yRail - yV) / unit, zt, unit, yRail };
}

const proj = (c: Cam, X: number, Y: number, z: number): HeroPoint => [c.cx + (X * c.f) / z, c.yV + ((c.Hc - Y) * c.f) / z];

/** 箱を描く（手前の面・上の面・内側の面） */
function box(c: Cam, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, fills: { front?: string; top?: string; side?: string }, key: string, extra?: JSX.Element) {
  const P = (X: number, Y: number, z: number) => proj(c, X, Y, z);
  const sideX = x1 < 0 ? x1 : x0 > 0 ? x0 : null;
  return (
    <g key={key}>
      {fills.top && <polygon points={pts([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)])} style={{ fill: fills.top }} />}
      {fills.side && sideX !== null && <polygon points={pts([P(sideX, y0, z0), P(sideX, y1, z0), P(sideX, y1, z1), P(sideX, y0, z1)])} style={{ fill: fills.side }} />}
      {fills.front && <polygon points={pts([P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0)])} style={{ fill: fills.front }} />}
      {extra}
    </g>
  );
}

function ellipseArc(c: Cam, X0: number, X1: number, Ys: number, rise: number, z: number) {
  const a = proj(c, X0, Ys, z);
  const b = proj(c, X1, Ys, z);
  const rx = (((X1 - X0) / 2) * c.f) / z;
  const ry = (rise * c.f) / z;
  return `M${r1(a[0])} ${r1(a[1])} A${r1(rx)} ${r1(ry)} 0 0 1 ${r1(b[0])} ${r1(b[1])}`;
}

type Ids = Record<string, string>;

function buildFront(c: Cam, fcNew: boolean, ytNew: boolean, fcColor: string, ytColor: string, id: Ids) {
  const P = (X: number, Y: number, z: number) => proj(c, X, Y, z);
  const { W, H, cx, yV, f, zt } = c;
  const anchors: HeroAnchors = {};
  const back: JSX.Element[] = [];
  const objects: Shape[] = [];

  /* 奥の妻面（大きな扇形の窓の向こうに夜空） */
  const endTop = P(0, CROWN, Z_FAR);
  const endL = P(-SHED_X, 0, Z_FAR);
  const endR = P(SHED_X, 0, Z_FAR);
  const endSpringL = P(-SHED_X, SPRING, Z_FAR);
  const endPath = `M${r1(endL[0])} ${r1(endL[1])} L${r1(endSpringL[0])} ${r1(endSpringL[1])} ${ellipseArc(c, -SHED_X, SHED_X, SPRING, CROWN - SPRING, Z_FAR).replace(/^M[^A]+/, "")} L${r1(endR[0])} ${r1(endR[1])} Z`;
  back.push(<path key="end-sky" d={endPath} fill={`url(#${id.sky})`} />);
  const hub = P(0, 0.6, Z_FAR);
  back.push(<ellipse key="end-glow" cx={hub[0]} cy={hub[1]} rx={(9 * f) / Z_FAR} ry={(4 * f) / Z_FAR} fill={`url(#${id.cityGlow})`} />);
  // 星（決まった位置）
  [[-4.6, 6.1], [-2.2, 7.3], [1.4, 7.6], [3.9, 6.6], [-0.6, 6.8], [5.2, 5.6], [-5.6, 5.3], [2.6, 5.9]].forEach(([sx, sy], i) =>
    back.push(<circle key={`star${i}`} cx={P(sx, sy, Z_FAR)[0]} cy={P(sx, sy, Z_FAR)[1]} r={i % 3 === 0 ? 1.1 : 0.7} fill="#e9e1cc" opacity={0.55} />),
  );
  // 扇形の窓の桟
  const fanC = P(0, SPRING - 1.2, Z_FAR);
  for (let k = 0; k <= 8; k++) {
    const a = Math.PI * (k / 8);
    const e = P(-Math.cos(a) * SHED_X, SPRING + Math.sin(a) * (CROWN - SPRING), Z_FAR);
    back.push(<line key={`fan${k}`} x1={fanC[0]} y1={fanC[1]} x2={e[0]} y2={e[1]} stroke="#2a3348" strokeWidth={1.2} />);
  }
  [-4.6, -2.3, 2.3, 4.6].forEach((mx, i) => {
    const a = P(mx, 0, Z_FAR);
    const b = P(mx, SPRING + 0.6, Z_FAR);
    back.push(<line key={`mul${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#2a3348" strokeWidth={1.2} />);
  });
  back.push(<path key="end-frame" d={endPath} fill="none" stroke="#3a4560" strokeWidth={2} />);

  /* 屋根（ガラスの面と、奥へ並ぶ鉄のアーチ） */
  const zRoofNear = 1.05;
  // 縦の桁（奥の妻面へ集まる）
  for (let k = 1; k < 12; k++) {
    const a = Math.PI * (k / 12);
    const X = -Math.cos(a) * SHED_X;
    const Y = SPRING + Math.sin(a) * (CROWN - SPRING);
    const p0 = P(X, Y, zRoofNear);
    const p1 = P(X, Y, Z_FAR);
    back.push(<line key={`purlin${k}`} x1={p0[0]} y1={p0[1]} x2={p1[0]} y2={p1[1]} stroke="#1a2234" strokeWidth={1.4} opacity={0.9} />);
  }
  for (let z = 1.2; z < Z_FAR; z *= 1.24) {
    const w = clamp((5.2 * f) / z / 40, 0.8, 7);
    back.push(<path key={`rib${z.toFixed(2)}`} d={ellipseArc(c, -SHED_X, SHED_X, SPRING, CROWN - SPRING, z)} fill="none" stroke="#252e42" strokeWidth={w} />);
    back.push(<path key={`ribh${z.toFixed(2)}`} d={ellipseArc(c, -SHED_X + 0.25, SHED_X - 0.25, SPRING, CROWN - SPRING - 0.25, z)} fill="none" stroke="#3b4357" strokeWidth={Math.max(0.5, w * 0.18)} opacity={0.7} />);
  }
  back.unshift(<rect key="bg" x={0} y={0} width={W} height={H} fill={`url(#${id.roof})`} />);

  /* 横の壁（アーチの窓が奥へ並ぶ） */
  for (const s of [-1, 1]) {
    const X = s * SHED_X;
    const wall = [P(X, 0, 1.1), P(X, SPRING, 1.1), P(X, SPRING, Z_FAR), P(X, 0, Z_FAR)];
    back.push(<polygon key={`wall${s}`} points={pts(wall)} fill={`url(#${id.wall})`} />);
    for (let z = 2; z < Z_FAR - 0.5; z *= 1.32) {
      const z1 = z * 1.12;
      const a = P(X, 1.1, z);
      const b = P(X, 1.1, z1);
      const tA = P(X, 3.6, z);
      const tB = P(X, 3.6, z1);
      const top = P(X, 4.3, (z + z1) / 2);
      back.push(
        <path key={`win${s}${z.toFixed(2)}`} d={`M${r1(a[0])} ${r1(a[1])} L${r1(tA[0])} ${r1(tA[1])} Q${r1(top[0])} ${r1(top[1] - 4)} ${r1(tB[0])} ${r1(tB[1])} L${r1(b[0])} ${r1(b[1])} Z`} fill="#1e2029" stroke="#323a4e" strokeWidth={0.8} opacity={0.95} />,
      );
      back.push(<path key={`winl${s}${z.toFixed(2)}`} d={`M${r1(a[0])} ${r1(a[1])} L${r1(tA[0])} ${r1(tA[1])} Q${r1(top[0])} ${r1(top[1] - 4)} ${r1(tB[0])} ${r1(tB[1])} L${r1(b[0])} ${r1(b[1])} Z`} fill={`url(#${id.winGlow})`} />);
    }
  }

  /* 下の階の床（砂利・乗り場・線路） */
  const zNear = 1.08;
  back.push(<polygon key="ballast" points={pts([P(-SHED_X, 0, zNear), P(SHED_X, 0, zNear), P(SHED_X, 0, Z_FAR), P(-SHED_X, 0, Z_FAR)])} fill={`url(#${id.ballast})`} />);
  PLAT_X.forEach((px, i) => {
    const hw = 0.4;
    back.push(<polygon key={`plat${i}`} points={pts([P(px - hw, 0, zNear), P(px + hw, 0, zNear), P(px + hw, 0, Z_FAR), P(px - hw, 0, Z_FAR)])} fill={`url(#${id.plat})`} />);
    // 乗り場の縁の白線（石の縁）
    for (const e of [px - hw, px + hw]) {
      const a = P(e, 0, zNear);
      const b = P(e, 0, Z_FAR);
      back.push(<line key={`pe${i}${e}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#8c7a55" strokeWidth={1.3} opacity={0.75} />);
    }
  });
  TRACK_X.forEach((tx, i) => {
    // 枕木（手前ほど間が広い）
    for (let z = zNear; z < Z_FAR; z += 0.34) {
      const a = P(tx - 0.46, 0, z);
      const b = P(tx + 0.46, 0, z);
      back.push(<line key={`sl${i}${z.toFixed(2)}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#1b1712" strokeWidth={clamp((0.09 * f * c.Hc) / (z * z), 0.4, 6)} opacity={0.9} />);
    }
    for (const g of [-0.3, 0.3]) {
      const a = P(tx + g, 0, zNear);
      const b = P(tx + g, 0, Z_FAR);
      back.push(<line key={`rail${i}${g}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={`url(#${id.rail})`} strokeWidth={1.6} />);
    }
  });

  /* 乗り場の灯り（柱・ランプ・床に落ちる光） */
  const lampZ = [2.7, 4.3, 6.6, 10.2, 14.5];
  PLAT_X.forEach((px, i) => {
    lampZ.forEach((z, j) => {
      if ((i === 0 || i === 6) && j < 1) return;
      const foot = P(px, 0, z);
      const head = P(px, 2.45, z);
      const s = f / z;
      objects.push({
        key: `lamp${i}-${j}`,
        z,
        el: (
          <g key={`lamp${i}-${j}`}>
            <ellipse cx={foot[0]} cy={foot[1]} rx={1.1 * s} ry={(1.1 * s * c.Hc) / z} fill={`url(#${id.pool})`} />
            <line x1={foot[0]} y1={foot[1]} x2={head[0]} y2={head[1]} stroke="#141924" strokeWidth={Math.max(0.8, 0.07 * s)} />
            <rect x={head[0] - 0.09 * s} y={head[1] - 0.12 * s} width={0.18 * s} height={0.24 * s} fill="#ffd89a" stroke="#6b5530" strokeWidth={Math.max(0.4, 0.02 * s)} />
            <path d={`M${r1(head[0] - 0.12 * s)} ${r1(head[1] - 0.12 * s)} L${r1(head[0])} ${r1(head[1] - 0.24 * s)} L${r1(head[0] + 0.12 * s)} ${r1(head[1] - 0.12 * s)} Z`} fill="#1a1f2a" />
          </g>
        ),
      });
      objects.push({ key: `glow${i}-${j}`, z: -1, el: <circle key={`glow${i}-${j}`} cx={head[0]} cy={head[1]} r={0.9 * s} fill={`url(#${id.lampGlow})`} /> });
    });
  });

  /* 工事中の柵（外側の4本の線路）。狭い画面では奥へずらして画面に入れる */
  const half = W / 2;
  const fitsRow = (5.05 * f) / (0.94 * half) <= zt + 0.4;
  // 横一列に入らない幅では、内側の柵を手前の端に、外側の柵を奥に置き、札どうしと電車の札が重ならないようにする
  const zInner = fitsRow ? zt + 0.4 : (2.7 * f) / (half - 0.093 * W);
  const zOuter = fitsRow ? zInner : (4.5 * f) / (half - 0.155 * W);
  const cons: [string, number, number][] = [
    ["cons-tv", TRACK_X[0], zOuter],
    ["cons-radio", TRACK_X[1], zInner],
    ["cons-magazine", TRACK_X[4], zInner],
    ["cons-ameblo", TRACK_X[5], zOuter],
  ];
  cons.forEach(([key, tx, z]) => {
    const s = f / z;
    const L = P(tx - 0.52, 0, z);
    const R = P(tx + 0.52, 0, z);
    const bars = [
      [0.52, 0.72],
      [0.18, 0.38],
    ];
    const clipId = `${id.base}-c${key}`;
    objects.push({
      key,
      z,
      el: (
        <g key={key}>
          <defs>
            <clipPath id={clipId}>
              {bars.map(([b0, b1], i) => {
                const a = P(tx - 0.56, b1, z);
                return <rect key={i} x={a[0]} y={a[1]} width={1.12 * s} height={(b1 - b0) * s} rx={0.04 * s} />;
              })}
            </clipPath>
          </defs>
          {[L, R].map((p, i) => (
            <rect key={i} x={p[0] - 0.045 * s} y={p[1] - 0.86 * s} width={0.09 * s} height={0.86 * s} fill="#2c3446" />
          ))}
          <g clipPath={`url(#${clipId})`}>
            <rect x={L[0] - 0.1 * s} y={L[1] - 0.8 * s} width={1.3 * s} height={0.8 * s} fill="#1a1f2b" />
            {Array.from({ length: 9 }, (_, k) => {
              const x = L[0] - 0.2 * s + k * 0.16 * s;
              return <polygon key={k} points={pts([[x, L[1]], [x + 0.08 * s, L[1]], [x + 0.08 * s + 0.8 * s, L[1] - 0.8 * s], [x + 0.8 * s, L[1] - 0.8 * s]])} fill="#b8924f" />;
            })}
          </g>
          {bars.map(([b0, b1], i) => {
            const a = P(tx - 0.56, b1, z);
            return <rect key={`o${i}`} x={a[0]} y={a[1]} width={1.12 * s} height={(b1 - b0) * s} rx={0.04 * s} fill="none" stroke="#e4c88a" strokeOpacity={0.35} strokeWidth={Math.max(0.4, 0.015 * s)} />;
          })}
          <circle cx={P(tx, 0.96, z)[0]} cy={P(tx, 0.96, z)[1]} r={0.07 * s} fill="#c2503c" />
          <circle cx={P(tx, 0.96, z)[0]} cy={P(tx, 0.96, z)[1]} r={0.32 * s} fill={`url(#${id.redGlow})`} />
        </g>
      ),
    });
    anchors[key] = P(tx, 1.2, z);
  });

  /* 止まっている2本の電車（鼻先がこちら向き） */
  const trains: [string, number, string, boolean][] = [
    ["train-fc", TRACK_X[2], fcColor, fcNew],
    ["train-youtube", TRACK_X[3], ytColor, ytNew],
  ];
  const trainEls: JSX.Element[] = [];
  trains.forEach(([key, tc, paint, lit]) => {
    const parts: JSX.Element[] = [];
    const sideX = tc < 0 ? tc + 0.55 : tc - 0.55;
    // 客車（奥から）
    for (let k = 2; k >= 0; k--) {
      const z0 = zt + 2.85 + k * 4.25;
      const z1 = z0 + 4;
      parts.push(box(c, tc - 0.55, tc + 0.55, 0.22, 1.42, z0, z1, { front: "#141822", top: "#1d2230", side: paint }, `car${k}`));
      // 屋根の明かり取りと、横の金の線・窓
      const ls = [P(tc - 0.18, 1.5, z0 + 0.2), P(tc + 0.18, 1.5, z0 + 0.2), P(tc + 0.18, 1.5, z1 - 0.2), P(tc - 0.18, 1.5, z1 - 0.2)];
      parts.push(<polygon key={`lan${k}`} points={pts(ls)} fill="#262c3b" />);
      parts.push(<polygon key={`shade${k}`} points={pts([P(sideX, 0.22, z0), P(sideX, 1.42, z0), P(sideX, 1.42, z1), P(sideX, 0.22, z1)])} fill={`url(#${id.sideShade})`} />);
      for (const ly of [0.7, 1.3]) {
        const a = P(sideX, ly, z0);
        const b = P(sideX, ly, z1);
        parts.push(<line key={`lin${k}${ly}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#c9a45c" strokeOpacity={0.55} strokeWidth={0.8} />);
      }
      for (let j = 0; j < 6; j++) {
        const wz0 = z0 + 0.32 + j * 0.62;
        const wz1 = wz0 + 0.4;
        parts.push(<polygon key={`w${k}${j}`} points={pts([P(sideX, 0.82, wz0), P(sideX, 1.22, wz0), P(sideX, 1.22, wz1), P(sideX, 0.82, wz1)])} fill={`url(#${id.window})`} />);
      }
    }
    // 運転台
    const cab0 = zt + 2.0;
    const cab1 = zt + 2.75;
    parts.push(box(c, tc - 0.56, tc + 0.56, 0.3, 1.62, cab0, cab1, { front: paint, top: "#1a1f2b", side: paint }, "cab"));
    parts.push(<polygon key="cabshade" points={pts([P(tc - 0.56, 0.3, cab0), P(tc + 0.56, 0.3, cab0), P(tc + 0.56, 1.62, cab0), P(tc - 0.56, 1.62, cab0)])} fill="#000" opacity={0.22} />);
    for (const wx of [-0.3, 0.3]) {
      const p = P(tc + wx, 1.3, cab0);
      parts.push(<circle key={`spec${wx}`} cx={p[0]} cy={p[1]} r={(0.12 * f) / cab0} fill={`url(#${id.window})`} stroke="#c9a45c" strokeOpacity={0.6} strokeWidth={0.8} />);
    }
    parts.push(box(c, tc - 0.62, tc + 0.62, 1.62, 1.68, cab0 - 0.08, cab1 + 0.05, { front: "#2a3042", top: "#232838" }, "cabroof"));
    // 歩み板と下回り
    parts.push(box(c, tc - 0.56, tc + 0.56, 0.2, 0.52, zt + 0.06, cab0, { top: "#1f2433", side: "#10131b" }, "frame"));
    parts.push(box(c, tc - 0.24, tc + 0.24, 0.52, 0.78, zt + 0.22, zt + 0.9, { front: "#0f121a", top: "#151923" }, "saddle"));
    // ボイラー（円筒）
    const bz0 = zt + 0.2;
    const bz1 = cab0;
    const R = 0.42;
    const Yc = 1.0;
    const arc = (z: number) => Array.from({ length: 13 }, (_, i) => P(tc - Math.cos((Math.PI * i) / 12) * R, Yc + Math.sin((Math.PI * i) / 12) * R, z));
    parts.push(<polygon key="boiler" points={pts([...arc(bz0), ...arc(bz1).reverse()])} style={{ fill: paint }} />);
    parts.push(<polygon key="boilershade" points={pts([...arc(bz0), ...arc(bz1).reverse()])} fill={`url(#${id.boilerShade})`} />);
    for (const bz of [zt + 0.75, zt + 1.35]) parts.push(<polyline key={`band${bz}`} points={pts(arc(bz))} fill="none" stroke="#c9a45c" strokeOpacity={0.8} strokeWidth={(0.035 * f) / bz} />);
    // 蒸気溜め（真鍮）と煙突
    const dome = P(tc, Yc + R + 0.1, zt + 1.25);
    parts.push(<ellipse key="dome" cx={dome[0]} cy={dome[1]} rx={(0.17 * f) / (zt + 1.25)} ry={(0.2 * f) / (zt + 1.25)} fill={`url(#${id.brass})`} />);
    const chz = zt + 0.48;
    const chB = P(tc, Yc + R - 0.04, chz);
    const chT = P(tc, 1.86, chz);
    const chw = (0.11 * f) / chz;
    parts.push(<rect key="chimney" x={chB[0] - chw} y={chT[1]} width={chw * 2} height={chB[1] - chT[1]} fill="#12161f" />);
    parts.push(<ellipse key="chimcap" cx={chT[0]} cy={chT[1]} rx={chw * 1.35} ry={chw * 0.45} fill="#c9a45c" />);
    parts.push(<ellipse key="chimhole" cx={chT[0]} cy={chT[1]} rx={chw * 0.9} ry={chw * 0.28} fill="#06080c" />);
    // 煙室の扉（正面の丸）
    const sb = P(tc, Yc, bz0);
    const sr = (R * f) / bz0;
    parts.push(<circle key="smokebox" cx={sb[0]} cy={sb[1]} r={sr} fill="#131720" stroke="#6b5a3a" strokeWidth={Math.max(0.8, sr * 0.06)} />);
    parts.push(<circle key="door" cx={sb[0]} cy={sb[1]} r={sr * 0.74} fill="#1b202b" />);
    parts.push(<path key="handle" d={`M${r1(sb[0] - sr * 0.3)} ${r1(sb[1])} H${r1(sb[0] + sr * 0.3)} M${r1(sb[0])} ${r1(sb[1] - sr * 0.3)} V${r1(sb[1] + sr * 0.3)}`} stroke="#8a7448" strokeWidth={Math.max(0.8, sr * 0.06)} />);
    parts.push(<rect key="numplate" x={sb[0] - sr * 0.32} y={sb[1] - sr * 0.62} width={sr * 0.64} height={sr * 0.2} rx={sr * 0.04} fill="#b8924f" />);
    // 緩衝梁と緩衝器
    parts.push(box(c, tc - 0.6, tc + 0.6, 0.2, 0.5, zt, zt + 0.08, { front: "#5a1d1a", top: "#3e1513" }, "beam"));
    const beamTL = P(tc - 0.56, 0.46, zt);
    const beamBR = P(tc + 0.56, 0.24, zt);
    parts.push(<rect key="beamline" x={beamTL[0]} y={beamTL[1]} width={beamBR[0] - beamTL[0]} height={beamBR[1] - beamTL[1]} fill="none" stroke="#c9a45c" strokeOpacity={0.55} strokeWidth={0.8} />);
    for (const bx of [-0.42, 0.42]) {
      const p = P(tc + bx, 0.33, zt - 0.16);
      const rr = (0.1 * f) / (zt - 0.16);
      parts.push(<circle key={`buf${bx}`} cx={p[0]} cy={p[1]} r={rr} fill="#1a1e28" stroke="#5d5a52" strokeWidth={Math.max(0.6, rr * 0.18)} />);
    }
    // 前照灯（新しい情報がある時は灯る）
    const lamps: [number, number, number][] = [
      [tc, Yc + R + 0.08, bz0 + 0.02],
      [tc - 0.3, 0.6, zt - 0.02],
      [tc + 0.3, 0.6, zt - 0.02],
    ];
    lamps.forEach(([lx, ly, lz], i) => {
      const p = P(lx, ly, lz);
      const s = f / lz;
      parts.push(<rect key={`lb${i}`} x={p[0] - 0.09 * s} y={p[1] - 0.1 * s} width={0.18 * s} height={0.2 * s} rx={0.03 * s} fill="#161a23" />);
      parts.push(<circle key={`ll${i}`} cx={p[0]} cy={p[1]} r={0.065 * s} fill={lit ? "#fff0c8" : "#4a4030"} className={lit ? "st-hero-lamp" : undefined} />);
      if (lit) parts.push(<circle key={`lg${i}`} cx={p[0]} cy={p[1]} r={0.75 * s} fill={`url(#${id.headGlow})`} className="st-hero-glow" />);
    });
    if (lit) {
      // 灯った時は、線路の上に光がこぼれる
      const g = P(tc, 0, zt + 0.02);
      parts.push(<ellipse key="spill" cx={g[0]} cy={g[1]} rx={(1.2 * f) / zt} ry={(0.35 * f) / zt} fill={`url(#${id.headGlow})`} opacity={0.6} className="st-hero-glow" />);
    }
    trainEls.push(<g key={key}>{parts}</g>);
    anchors[key] = P(tc, 2.12, zt + 0.48);
  });

  objects.sort((a, b) => b.z - a.z);
  const farObjects = objects.filter((o) => o.z >= 0).map((o) => o.el);
  const glows = objects.filter((o) => o.z < 0).map((o) => o.el);

  /* 手前: 手すり・上の階の床・改札 */
  const front: JSX.Element[] = [];
  const yR = c.yRail;
  front.push(<rect key="void" x={0} y={yR} width={W} height={50} fill={`url(#${id.void})`} />);
  front.push(<rect key="rail-low" x={0} y={yR + 44} width={W} height={6} fill="#6e5a34" />);
  for (let x = 6; x < W; x += 22) front.push(<rect key={`bal${x}`} x={x} y={yR + 3} width={3} height={42} fill="#1c2230" />);
  for (let x = 6; x < W; x += 22) front.push(<rect key={`balh${x}`} x={x} y={yR + 3} width={1} height={42} fill="#c9a45c" opacity={0.45} />);
  front.push(<rect key="rail-top" x={0} y={yR - 4} width={W} height={8} fill={`url(#${id.brassBar})`} />);
  // 上の階の床（石の目地が消える点へ集まる）
  const yF = yR + 50;
  front.push(<rect key="deck" x={0} y={yF} width={W} height={H - yF} fill={`url(#${id.deck})`} />);
  front.push(<rect key="deck-edge" x={0} y={yF} width={W} height={2} fill="#c9a45c" opacity={0.55} />);
  for (let k = -14; k <= 14; k++) {
    const bx = cx + k * (W / 9);
    const t0 = (yF - yV) / (H + 40 - yV);
    front.push(<line key={`fl${k}`} x1={cx + (bx - cx) * t0} y1={yF} x2={bx} y2={H + 40} stroke="#0c1019" strokeWidth={1} opacity={0.7} />);
  }
  for (let k = 1; k < 7; k++) {
    const y = yF + (H - yF) * Math.pow(k / 7, 1.5);
    front.push(<line key={`fh${k}`} x1={0} y1={y} x2={W} y2={y} stroke="#0c1019" strokeWidth={1} opacity={0.6} />);
  }
  // 改札（4台・右寄り。左の下は案内端末のボタンのために空ける）
  const span = Math.min(0.66 * W, 620);
  const gx0 = Math.max(0.3 * W, cx - span * 0.42);
  const pitch = span / 4;
  const gw = Math.max(22, pitch * 0.36);
  const gy0 = 0.74 * H;
  const gy1 = 0.94 * H;
  const toward = (p: HeroPoint, k: number): HeroPoint => [cx + (p[0] - cx) * k, yV + (p[1] - yV) * k];
  const K = 0.9;
  for (let i = 0; i <= 4; i++) {
    // 通路の低い扉（真鍮の横木）
    if (i < 4) {
      const ax0 = gx0 + i * pitch + (pitch + gw) / 2;
      const ax1 = gx0 + (i + 1) * pitch + (pitch - gw) / 2;
      if (ax1 > ax0 && i < 3) {
        const yb = gy0 + (gy1 - gy0) * 0.34;
        const lw = (ax1 - ax0) * 0.44;
        const lh = (gy1 - gy0) * 0.2;
        for (const lx of [ax0, ax1 - lw]) {
          front.push(<rect key={`flap${i}${lx}`} x={lx} y={yb} width={lw} height={lh} rx={2} fill="#121722" fillOpacity={0.85} stroke="#c9a45c" strokeOpacity={0.75} strokeWidth={1.4} />);
          front.push(<line key={`flapb${i}${lx}`} x1={lx + 3} y1={yb + lh / 2} x2={lx + lw - 3} y2={yb + lh / 2} stroke="#c9a45c" strokeOpacity={0.4} strokeWidth={1} />);
        }
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    const x0 = gx0 + i * pitch + (pitch - gw) / 2;
    const x1 = x0 + gw;
    const ftl: HeroPoint = [x0, gy0];
    const ftr: HeroPoint = [x1, gy0];
    const btl = toward(ftl, K);
    const btr = toward(ftr, K);
    const fbl: HeroPoint = [x0, gy1];
    const fbr: HeroPoint = [x1, gy1];
    const sideLeft = (x0 + x1) / 2 > cx;
    const side = sideLeft ? [ftl, btl, toward(fbl, K), fbl] : [ftr, btr, toward(fbr, K), fbr];
    const lamp = toward([(x0 + x1) / 2, gy0 - 0.12 * gw], 0.95);
    front.push(
      <g key={`gate${i}`}>
        <ellipse cx={(x0 + x1) / 2} cy={gy1 + 3} rx={gw * 0.9} ry={4} fill="#000" opacity={0.45} />
        <polygon points={pts(side)} fill="#0f131c" />
        <rect x={x0} y={gy0} width={gw} height={gy1 - gy0} fill={`url(#${id.gateFace})`} />
        <rect x={x0 + gw * 0.16} y={gy0 + (gy1 - gy0) * 0.16} width={gw * 0.68} height={(gy1 - gy0) * 0.62} fill="none" stroke="#c9a45c" strokeOpacity={0.5} strokeWidth={1} />
        <rect x={x0 + gw * 0.3} y={gy0 + (gy1 - gy0) * 0.22} width={gw * 0.4} height={(gy1 - gy0) * 0.12} fill="#0a0d14" stroke="#6b5a3a" strokeWidth={0.8} />
        <polygon points={pts([ftl, ftr, btr, btl])} fill={`url(#${id.brass})`} />
        <rect x={x0} y={gy1 - (gy1 - gy0) * 0.08} width={gw} height={(gy1 - gy0) * 0.08} fill="#6e5a34" />
        <rect x={lamp[0] - gw * 0.1} y={lamp[1] - gw * 0.28} width={gw * 0.2} height={gw * 0.28} rx={gw * 0.04} fill="#ffd89a" stroke="#6b5530" strokeWidth={0.8} />
        <circle cx={lamp[0]} cy={lamp[1] - gw * 0.14} r={gw * 0.9} fill={`url(#${id.lampGlow})`} />
      </g>,
    );
  }

  return { back, farObjects, trainEls, glows, front, anchors };
}

export function HeroFrontArt({ fcNew, ytNew, fcColor, ytColor }: { fcNew: boolean; ytNew: boolean; fcColor: string; ytColor: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const size = useHeroSize(ref);
  const vbW = heroVbWidth(size.w, size.h);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = useMemo(() => {
    const names = ["night", "sky", "cityGlow", "roof", "wall", "winGlow", "ballast", "plat", "rail", "pool", "lampGlow", "redGlow", "headGlow", "window", "sideShade", "boilerShade", "brass", "brassBar", "void", "deck", "gateFace", "vignette"];
    const o: Ids = { base: `sth${uid}` };
    names.forEach((n) => (o[n] = `sth${uid}-${n}`));
    return o;
  }, [uid]);
  const cam = useMemo(() => camFor(vbW), [vbW]);
  const g = useMemo(() => buildFront(cam, fcNew, ytNew, fcColor, ytColor, id), [cam, fcNew, ytNew, fcColor, ytColor, id]);
  useHeroAnchors(ref, size, vbW, g.anchors);

  return (
    <svg ref={ref} className="st-hero-svg" viewBox={`0 0 ${vbW} ${HERO_VB_H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id.night} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#070b16" />
          <stop offset="0.45" stopColor="#0e1628" />
          <stop offset="1" stopColor="#0b1222" />
        </linearGradient>
        <linearGradient id={id.sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#101c3a" />
          <stop offset="0.7" stopColor="#1d2b4c" />
          <stop offset="1" stopColor="#4a3c2c" />
        </linearGradient>
        <radialGradient id={id.cityGlow}>
          <stop offset="0" stopColor="#ffcf8a" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffcf8a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id.roof} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a1020" />
          <stop offset="0.6" stopColor="#142038" />
          <stop offset="1" stopColor="#1a2640" />
        </linearGradient>
        <linearGradient id={id.wall} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#111827" />
          <stop offset="1" stopColor="#1a1e28" />
        </linearGradient>
        <linearGradient id={id.winGlow} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ffcf8a" stopOpacity="0.2" />
          <stop offset="1" stopColor="#ffcf8a" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id={id.ballast} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#141820" />
          <stop offset="1" stopColor="#0d111a" />
        </linearGradient>
        <linearGradient id={id.plat} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#3a3a3e" />
          <stop offset="0.5" stopColor="#2c2d33" />
          <stop offset="1" stopColor="#1d2029" />
        </linearGradient>
        <linearGradient id={id.rail} gradientUnits="userSpaceOnUse" x1="0" y1={c2(cam.yRail + 80)} x2="0" y2={c2(cam.yV)}>
          <stop offset="0" stopColor="#9aa0ad" />
          <stop offset="1" stopColor="#3d4352" />
        </linearGradient>
        <radialGradient id={id.pool}>
          <stop offset="0" stopColor="#ffcf8a" stopOpacity="0.32" />
          <stop offset="1" stopColor="#ffcf8a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id.lampGlow}>
          <stop offset="0" stopColor="#ffd89a" stopOpacity="0.55" />
          <stop offset="0.35" stopColor="#ffcf8a" stopOpacity="0.18" />
          <stop offset="1" stopColor="#ffcf8a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id.redGlow}>
          <stop offset="0" stopColor="#e0604a" stopOpacity="0.35" />
          <stop offset="1" stopColor="#e0604a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id.headGlow}>
          <stop offset="0" stopColor="#fff0c8" stopOpacity="0.85" />
          <stop offset="0.25" stopColor="#ffcf8a" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffcf8a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id.window} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe2a8" />
          <stop offset="1" stopColor="#d9893e" />
        </linearGradient>
        <linearGradient id={id.sideShade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="0.5" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.45" />
        </linearGradient>
        <linearGradient id={id.boilerShade} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.45" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0.14" />
          <stop offset="1" stopColor="#000" stopOpacity="0.5" />
        </linearGradient>
        <linearGradient id={id.brass} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e4c88a" />
          <stop offset="1" stopColor="#8a6a34" />
        </linearGradient>
        <linearGradient id={id.brassBar} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f0d9a2" />
          <stop offset="0.45" stopColor="#c9a45c" />
          <stop offset="1" stopColor="#6e5a34" />
        </linearGradient>
        <linearGradient id={id.void} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#05070c" stopOpacity="0.55" />
          <stop offset="1" stopColor="#05070c" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id={id.deck} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b2131" />
          <stop offset="1" stopColor="#262c3a" />
        </linearGradient>
        <linearGradient id={id.gateFace} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#262d3e" />
          <stop offset="0.5" stopColor="#1c2230" />
          <stop offset="1" stopColor="#141924" />
        </linearGradient>
        <radialGradient id={id.vignette} cx="0.5" cy="0.45" r="0.75">
          <stop offset="0.6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.55" />
        </radialGradient>
      </defs>
      {g.back}
      {g.farObjects}
      {g.trainEls}
      <g className="st-hero-glows">{g.glows}</g>
      {g.front}
      <rect x={0} y={0} width={vbW} height={HERO_VB_H} fill={`url(#${id.vignette})`} pointerEvents="none" />
    </svg>
  );
}

const c2 = (v: number) => r1(v);
