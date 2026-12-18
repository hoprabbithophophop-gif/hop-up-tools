import { useId, useMemo, useRef, type JSX } from "react";
import { HERO_VB_H, heroVbWidth, pts, useHeroAnchors, useHeroSize, type HeroAnchors } from "./HeroFront";
import "./hero.css";

/* 立体が使えない時の、振り向いた画面の平面の絵（同じ上の階で振り向くと、店が横一列に6軒並ぶ）。
   店の看板は暗く落ち着かせ、店の名前は HTML の札が店の下に出る */

const SHOP_TOP = 0.32 * HERO_VB_H;
const SHOP_BASE = 0.68 * HERO_VB_H;
const FLOOR_Y = 0.7 * HERO_VB_H;

type Ids = Record<string, string>;

function shopFront(x: number, w: number, paint: string, i: number, id: Ids): JSX.Element {
  const y0 = SHOP_TOP;
  const h = SHOP_BASE - SHOP_TOP;
  const pil = Math.max(4, w * 0.085);
  const fasciaH = h * 0.11;
  const corniceH = Math.max(4, h * 0.025);
  const winTop = y0 + corniceH + fasciaH + h * 0.03;
  const riserTop = y0 + h * 0.8;
  const inner0 = x + pil;
  const inner1 = x + w - pil;
  const hasDoor = w >= 110;
  const doorW = hasDoor ? (inner1 - inner0) * 0.3 : 0;
  const win0 = inner0 + 3;
  const win1 = inner1 - 3 - (hasDoor ? doorW + 4 : 0);
  const ww = win1 - win0;
  const arcR = Math.min(ww / 2, h * 0.12);
  const winPath = `M${win0} ${riserTop - 3} V${winTop + arcR} A${arcR} ${arcR} 0 0 1 ${win0 + arcR} ${winTop} H${win1 - arcR} A${arcR} ${arcR} 0 0 1 ${win1} ${winTop + arcR} V${riserTop - 3} Z`;
  const shelves = [0.42, 0.62, 0.8].map((t) => winTop + (riserTop - winTop) * t);
  const clipId = `${id.base}-w${i}`;
  return (
    <g key={`shop${i}`}>
      <defs>
        <clipPath id={clipId}>
          <path d={winPath} />
        </clipPath>
      </defs>
      {/* 店の木枠（店ごとの色）と陰 */}
      <rect x={x} y={y0} width={w} height={h} style={{ fill: paint }} />
      <rect x={x} y={y0} width={w} height={h} fill={`url(#${id.woodShade})`} />
      {/* 看板（暗く落ち着かせる。字は置かない） */}
      <rect x={x - 2} y={y0} width={w + 4} height={corniceH} fill={`url(#${id.brass})`} />
      <rect x={inner0} y={y0 + corniceH + 2} width={inner1 - inner0} height={fasciaH - 4} fill="#0c1018" />
      <rect x={inner0 + 2} y={y0 + corniceH + 4} width={inner1 - inner0 - 4} height={fasciaH - 8} fill="none" stroke="#c9a45c" strokeOpacity={0.45} strokeWidth={0.8} />
      {/* 柱頭 */}
      {[x, x + w - pil].map((px, k) => (
        <rect key={k} x={px} y={y0 + corniceH} width={pil} height={fasciaH * 0.5} fill={`url(#${id.brass})`} opacity={0.8} />
      ))}
      {/* 灯った飾り窓 */}
      <path d={winPath} fill={`url(#${id.shopGlass})`} />
      <g clipPath={`url(#${clipId})`}>
        {shelves.map((sy, k) => (
          <g key={k}>
            <rect x={win0} y={sy} width={ww} height={2} fill="#3a2a1a" opacity={0.75} />
            {Array.from({ length: Math.max(2, Math.floor(ww / 14)) }, (_, j) => {
              const bw = 4 + ((i * 7 + j * 5 + k * 3) % 6);
              const bh = 6 + ((i * 3 + j * 11 + k * 5) % 12);
              const bx = win0 + 3 + j * (ww / Math.max(2, Math.floor(ww / 14)));
              return <rect key={j} x={bx} y={sy - bh} width={bw} height={bh} rx={1} fill="#2a1d12" opacity={0.55} />;
            })}
          </g>
        ))}
        <rect x={win0} y={winTop} width={ww} height={(riserTop - winTop) * 0.5} fill={`url(#${id.glassSheen})`} />
      </g>
      {/* 窓の桟 */}
      <path d={winPath} fill="none" style={{ stroke: paint }} strokeWidth={2.5} />
      <path d={winPath} fill="none" stroke="#c9a45c" strokeOpacity={0.5} strokeWidth={0.8} />
      {ww > 40 && <rect x={(win0 + win1) / 2 - 1} y={winTop + arcR * 0.3} width={2} height={riserTop - winTop - arcR * 0.3} style={{ fill: paint }} />}
      {/* 扉 */}
      {hasDoor && (
        <g>
          <rect x={inner1 - doorW - 2} y={winTop} width={doorW} height={SHOP_BASE - winTop - 2} fill="#0e1119" />
          <rect x={inner1 - doorW + 2} y={winTop + 4} width={doorW - 8} height={(SHOP_BASE - winTop) * 0.45} fill={`url(#${id.shopGlass})`} opacity={0.85} />
          <circle cx={inner1 - doorW + 4} cy={winTop + (SHOP_BASE - winTop) * 0.62} r={1.8} fill="#e4c88a" />
        </g>
      )}
      {/* 腰板 */}
      <rect x={inner0} y={riserTop} width={(hasDoor ? win1 + 3 : inner1) - inner0} height={SHOP_BASE - riserTop - 2} fill="#000" opacity={0.25} />
      <rect x={inner0 + 4} y={riserTop + 4} width={(hasDoor ? win1 + 3 : inner1) - inner0 - 8} height={SHOP_BASE - riserTop - 10} fill="none" stroke="#c9a45c" strokeOpacity={0.4} strokeWidth={0.8} />
      <rect x={x - 2} y={SHOP_BASE - 3} width={w + 4} height={4} fill="#14171f" />
    </g>
  );
}

function buildBack(W: number, colors: string[], id: Ids) {
  const H = HERO_VB_H;
  const cx = W / 2;
  const yV = 0.47 * H;
  const anchors: HeroAnchors = {};
  const els: JSX.Element[] = [];

  /* 天井（ガラスの屋根と鉄骨。奥から手前へ広がる） */
  els.push(<rect key="ceil" x={0} y={0} width={W} height={0.24 * H} fill={`url(#${id.ceil})`} />);
  for (let k = -16; k <= 16; k++) {
    const x = cx + k * (W / 7);
    els.push(<line key={`cb${k}`} x1={cx + (x - cx) * 0.62} y1={0.24 * H} x2={x} y2={-10} stroke="#1c2436" strokeWidth={1.5} />);
  }
  [0.05, 0.12, 0.18, 0.225].forEach((t, k) => els.push(<rect key={`ch${k}`} x={0} y={t * H} width={W} height={2 + (3 - k)} fill="#232b3e" />));

  /* 壁（店の並ぶアーケード。灯りで温かく照らされている） */
  const wallTop = 0.24 * H;
  els.push(<rect key="wall" x={0} y={wallTop} width={W} height={FLOOR_Y - wallTop} fill={`url(#${id.wall})`} />);
  els.push(<rect key="frieze" x={0} y={wallTop} width={W} height={10} fill="#262c3b" />);
  els.push(<rect key="frieze-l" x={0} y={wallTop + 10} width={W} height={2} fill="#c9a45c" opacity={0.55} />);

  const total = Math.min(W - 24, 1120);
  const bay = total / 6;
  const bx0 = cx - total / 2;
  const gap = Math.max(4, bay * 0.07);
  // 外側にも同じ柱と灯りを続けて、壁が途中で切れて見えないようにする
  for (let k = -3; k <= 9; k++) {
    const bxk = bx0 + k * bay;
    const archTop = SHOP_TOP - Math.min(bay * 0.36, 46);
    const ax0 = bxk + gap * 0.5;
    const ax1 = bxk + bay - gap * 0.5;
    const r = (ax1 - ax0) / 2;
    els.push(<path key={`arch${k}`} d={`M${ax0} ${SHOP_BASE} V${archTop + r * 0.6} A${r} ${r * 0.6} 0 0 1 ${ax1} ${archTop + r * 0.6} V${SHOP_BASE} Z`} fill="#0f131d" />);
    els.push(<path key={`archl${k}`} d={`M${ax0} ${SHOP_BASE} V${archTop + r * 0.6} A${r} ${r * 0.6} 0 0 1 ${ax1} ${archTop + r * 0.6} V${SHOP_BASE}`} fill="none" stroke="#c9a45c" strokeOpacity={0.3} strokeWidth={1} />);
    // 柱の灯り（腕木のランプ）
    const lx = bxk;
    const ly = SHOP_TOP - 6;
    els.push(<circle key={`wg${k}`} cx={lx} cy={ly} r={bay * 0.75} fill={`url(#${id.wash})`} />);
    els.push(<rect key={`lp${k}`} x={lx - 2.5} y={ly - 7} width={5} height={9} rx={1} fill="#ffd89a" stroke="#6b5530" strokeWidth={0.6} />);
    els.push(<rect key={`la${k}`} x={lx - 0.6} y={ly + 2} width={1.2} height={10} fill="#3a3324" />);
    if (k < 0 || k > 5) {
      // 外の区画は店でなく、暗い壁の羽目板
      const px0 = bxk + gap;
      els.push(<rect key={`panel${k}`} x={px0} y={SHOP_TOP + 20} width={bay - gap * 2} height={SHOP_BASE - SHOP_TOP - 20} fill="#141925" stroke="#2c3446" strokeWidth={1} />);
    }
  }
  // 6軒の店
  for (let i = 0; i < 6; i++) {
    const x = bx0 + i * bay + gap;
    const w = bay - gap * 2;
    els.push(shopFront(x, w, colors[i] ?? "#2a3566", i, id));
    // 1軒おきに一段下げるのは名札の見た目の側（station.css の .is-low）で行う。立体と同じ基準点にそろえる
    anchors[`shop-${i}`] = [x + w / 2, SHOP_BASE + 8];
  }
  // 壁の足元
  els.push(<rect key="plinth" x={0} y={SHOP_BASE} width={W} height={FLOOR_Y - SHOP_BASE} fill="#141822" />);

  /* 床（石の目地は消える点へ集まる。窓の光が床に映る） */
  els.push(<rect key="floor" x={0} y={FLOOR_Y} width={W} height={H - FLOOR_Y} fill={`url(#${id.floor})`} />);
  els.push(<rect key="floor-edge" x={0} y={FLOOR_Y} width={W} height={2} fill="#c9a45c" opacity={0.4} />);
  for (let i = 0; i < 6; i++) {
    const x = bx0 + i * bay + gap;
    const w = bay - gap * 2;
    els.push(<rect key={`refl${i}`} x={x + w * 0.12} y={FLOOR_Y + 2} width={w * 0.76} height={(H - FLOOR_Y) * 0.7} fill={`url(#${id.refl})`} />);
  }
  for (let k = -20; k <= 20; k++) {
    const x = cx + k * (W / 10);
    const t0 = (FLOOR_Y - yV) / (H + 60 - yV);
    els.push(<line key={`fl${k}`} x1={cx + (x * 1.0 - cx) * t0} y1={FLOOR_Y} x2={x} y2={H + 60} stroke="#0b0f17" strokeWidth={1} opacity={0.7} />);
  }
  for (let k = 1; k < 7; k++) {
    const y = FLOOR_Y + (H - FLOOR_Y) * Math.pow(k / 7, 1.5);
    els.push(<line key={`fh${k}`} x1={0} y1={y} x2={W} y2={y} stroke="#0b0f17" strokeWidth={1} opacity={0.6} />);
  }
  return { els, anchors };
}

export function HeroBackArt({ colors }: { colors: string[] }) {
  const ref = useRef<SVGSVGElement>(null);
  const size = useHeroSize(ref);
  const vbW = heroVbWidth(size.w, size.h);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = useMemo(() => {
    const names = ["ceil", "wall", "wash", "woodShade", "brass", "shopGlass", "glassSheen", "floor", "refl", "vignette"];
    const o: Ids = { base: `stb${uid}` };
    names.forEach((n) => (o[n] = `stb${uid}-${n}`));
    return o;
  }, [uid]);
  const key = colors.join("|");
  const g = useMemo(() => buildBack(vbW, key.split("|"), id), [vbW, key, id]);
  useHeroAnchors(ref, size, vbW, g.anchors);

  return (
    <svg ref={ref} className="st-hero-svg" viewBox={`0 0 ${vbW} ${HERO_VB_H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id.ceil} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#070b16" />
          <stop offset="1" stopColor="#131d33" />
        </linearGradient>
        <linearGradient id={id.wall} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a2132" />
          <stop offset="1" stopColor="#202634" />
        </linearGradient>
        <radialGradient id={id.wash}>
          <stop offset="0" stopColor="#ffcf8a" stopOpacity="0.38" />
          <stop offset="0.4" stopColor="#ffcf8a" stopOpacity="0.1" />
          <stop offset="1" stopColor="#ffcf8a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id.woodShade} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.35" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.06" />
          <stop offset="1" stopColor="#000" stopOpacity="0.4" />
        </linearGradient>
        <linearGradient id={id.brass} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e4c88a" />
          <stop offset="1" stopColor="#8a6a34" />
        </linearGradient>
        <linearGradient id={id.shopGlass} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe2a8" />
          <stop offset="0.6" stopColor="#f0b56a" />
          <stop offset="1" stopColor="#b8702e" />
        </linearGradient>
        <linearGradient id={id.glassSheen} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id.floor} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1c2232" />
          <stop offset="1" stopColor="#272d3b" />
        </linearGradient>
        <linearGradient id={id.refl} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffcf8a" stopOpacity="0.14" />
          <stop offset="0.6" stopColor="#ffcf8a" stopOpacity="0.03" />
          <stop offset="1" stopColor="#ffcf8a" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={id.vignette} cx="0.5" cy="0.5" r="0.75">
          <stop offset="0.6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.55" />
        </radialGradient>
      </defs>
      {g.els}
      <rect x={0} y={0} width={vbW} height={HERO_VB_H} fill={`url(#${id.vignette})`} pointerEvents="none" />
    </svg>
  );
}
