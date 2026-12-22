import { useId, useLayoutEffect, useMemo, useRef, useState, type JSX, type RefObject } from "react";
import { HERO_VB_H, NO_ANCHORS, heroVbWidth, useHeroAnchors, useHeroSize, type HeroAnchors } from "./HeroFront";
import { aspectK, backInputs, shopFeetFrac, shopPlateStack, writeBackBoard, writePlateFold } from "../plateLayout";
import "./hero.css";

/* 立体が使えない時の、振り向いた画面の平面の絵（同じ上の階で振り向くと、手前に改札、その向こうに店が横一列に6軒並ぶ）。
   店の看板は暗く落ち着かせ、店の名前は HTML の札が店の下に出る。
   店の足元の高さは立体の舞台と同じ決まり（名札の束が吹き出しの上に収まる高さ。plateLayout.ts の shopFeetFrac） */

const H = HERO_VB_H;

/** at: どの置き方（data-mise）で測った値か */
type Feet = { feet: number; ceil: number; slots: number; an3: boolean; rowL: number; rowR: number; at: number };
/** 店の足元の高さ（画面の上から 0〜1）を、吹き出しと名札の大きさから測る。?an=3 の掲示板の置き方（店の上の端・区画の数・店の横の時の並びの左右の端）も一緒に読む。
 *  mise: ?an=3 のお店側の置き方（変わった時に読み直す） */
function useShopFeet(ref: RefObject<SVGSVGElement | null>, size: { w: number; h: number }, mise: number): Feet {
  const [f, setF] = useState<Feet>({ feet: 0.6, ceil: -Infinity, slots: 6, an3: false, rowL: NaN, rowR: NaN, at: -1 });
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const read = () => {
      const bi = backInputs(parent);
      if (!Number.isFinite(bi.bubbleTop)) return;
      const v = Math.round(shopFeetFrac(size.h, bi.bubbleTop, shopPlateStack(parent), bi.feetMin) * 400) / 400;
      const ceil = Number.isFinite(bi.ceil) ? Math.round(bi.ceil) : -Infinity;
      const an3 = bi.mise !== 0;
      const rowL = bi.row ? Math.round(bi.row.l) : NaN;
      const rowR = bi.row ? Math.round(bi.row.r) : NaN;
      const same = (a: number, b: number) => a === b || (Number.isNaN(a) && Number.isNaN(b));
      setF((o) => (o.feet === v && o.ceil === ceil && o.slots === bi.slots && o.an3 === an3 && same(o.rowL, rowL) && same(o.rowR, rowR) && o.at === bi.mise ? o : { feet: v, ceil, slots: bi.slots, an3, rowL, rowR, at: bi.mise }));
    };
    read();
    const ro = new ResizeObserver(read);
    const b = parent.querySelector(".st-bubble-wrap");
    if (b) ro.observe(b);
    const bb = parent.querySelector("[data-back-board]");
    if (bb) ro.observe(bb);
    for (const p of parent.querySelectorAll(".st-plate.is-shop")) ro.observe(p);
    return () => ro.disconnect();
  }, [ref, size, mise]);
  return f;
}

/** 手前の改札（4台を正面から。表示灯のある面がこちら向き）。足元は画面の下の端の近く */
function gatesFront(W: number, k: number): JSX.Element {
  const total = W * (0.66 + (0.34 - 0.66) * k);
  const cabW = total * (0.24 / 3.42);
  const lane = total * (0.82 / 3.42);
  const base = H * (0.985 + (0.97 - 0.985) * k);
  const cabH = Math.min(H * 0.17, cabW * 4);
  const x0 = W / 2 - total / 2;
  const els: JSX.Element[] = [];
  els.push(<ellipse key="gsh" cx={W / 2} cy={base} rx={total * 0.62} ry={H * 0.03} fill="#000" opacity={0.4} />);
  els.push(<ellipse key="gpool" cx={W / 2} cy={base - H * 0.04} rx={total * 0.5} ry={H * 0.05} fill="#ffc983" opacity={0.07} />);
  for (let i = 0; i < 4; i++) {
    const x = x0 + i * (cabW + lane);
    const top = base - cabH;
    els.push(
      <g key={`gc${i}`}>
        {/* 通路の扉（短いガラスと真鍮） */}
        {i < 3 &&
          [x + cabW, x + cabW + lane - lane * 0.36].map((fx, j) => (
            <rect key={j} x={fx} y={top + cabH * 0.36} width={lane * 0.36} height={cabH * 0.3} fill="#6a5434" opacity={0.55} stroke="#c9a45c" strokeWidth={1} />
          ))}
        <rect x={x} y={top + cabH * 0.05} width={cabW} height={cabH * 0.95} fill="#232a3a" stroke="#05080f" strokeWidth={1} />
        <rect x={x - cabW * 0.08} y={top} width={cabW * 1.16} height={cabH * 0.06} fill="#9c7d45" />
        <rect x={x + cabW * 0.12} y={top + cabH * 0.86} width={cabW * 0.76} height={cabH * 0.04} fill="#c9a45c" opacity={0.7} />
        <circle cx={x + cabW / 2} cy={top + cabH * 0.2} r={Math.max(1.6, cabW * 0.12)} fill="#ffb060" />
        <circle cx={x + cabW / 2} cy={top + cabH * 0.2} r={cabW * 0.6} fill="#ffcf8a" opacity={0.08} />
      </g>,
    );
  }
  return <g key="gates">{els}</g>;
}

type Ids = Record<string, string>;

export function shopFront(x: number, w: number, paint: string, i: number, id: Ids, SHOP_TOP: number, SHOP_BASE: number, shot?: string): JSX.Element {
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
        {/* 道具を遊んでいる時の画面（振り向いた後で読む）。夜の店先らしく少し暗く、ガラスの照り返しを重ねる */}
        {shot && <image href={shot} x={win0} y={winTop} width={ww} height={riserTop - 3 - winTop} preserveAspectRatio="xMidYMid slice" opacity={0.82} />}
        {!shot && shelves.map((sy, k) => (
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
      {ww > 40 && !shot && <rect x={(win0 + win1) / 2 - 1} y={winTop + arcR * 0.3} width={2} height={riserTop - winTop - arcR * 0.3} style={{ fill: paint }} />}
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

/** row: 店の横（?an=3 の mise 4）の時の、店の並びの左右の端（絵の単位）。無い時は真ん中に並べる */
function buildBack(W: number, colors: string[], id: Ids, feet: number, shots: string[] | null, ceilVb = -Infinity, slots = 6, an3 = false, row: { l: number; r: number } | null = null) {
  // 店の足元と上の端・床の始まり
  // 名札の点（足元の 8 下）が、立体と同じ足元の高さに来るようにする
  const SHOP_BASE = feet * H - 8;
  const total = row ? row.r - row.l : Math.min(W - 24, 1120);
  // ?an=3 の「店の並びの端に掲示板」（7区画目）の時は、7区画に割る
  const bay = total / slots;
  const gap = Math.max(4, bay * 0.07);
  // ?an=3: 店の上の端を ceilVb より下に収める（掲示板を上に置く時）。店の高さは立体と同じ決め方（店の幅 × 縦長の度合い）にして、
  // 平面の絵から立体へ替わる時に店と掲示板の位置が跳ねないようにする
  const k3 = aspectK(W / H);
  const SHOP_TOP = an3
    ? Math.min(SHOP_BASE - 20, Math.max(ceilVb, SHOP_BASE - (bay - gap * 2) * (2.5 + (1.05 - 2.5) * k3)))
    : Math.min(SHOP_BASE - 20, Math.max(0.1 * H, ceilVb, SHOP_BASE - 0.36 * H));
  const FLOOR_Y = SHOP_BASE + 0.02 * H;
  const cx = W / 2;
  const yV = SHOP_BASE - 0.21 * H;
  const ceilH = SHOP_TOP - 0.08 * H;
  const anchors: HeroAnchors = {};
  const els: JSX.Element[] = [];

  /* 天井（ガラスの屋根と鉄骨。奥から手前へ広がる） */
  els.push(<rect key="ceil" x={0} y={0} width={W} height={ceilH} fill={`url(#${id.ceil})`} />);
  for (let k = -16; k <= 16; k++) {
    const x = cx + k * (W / 7);
    els.push(<line key={`cb${k}`} x1={cx + (x - cx) * 0.62} y1={ceilH} x2={x} y2={-10} stroke="#1c2436" strokeWidth={1.5} />);
  }
  [0.21, 0.5, 0.75, 0.94].forEach((t, k) => els.push(<rect key={`ch${k}`} x={0} y={t * ceilH} width={W} height={2 + (3 - k)} fill="#232b3e" />));

  /* 壁（店の並ぶアーケード。灯りで温かく照らされている） */
  const wallTop = ceilH;
  els.push(<rect key="wall" x={0} y={wallTop} width={W} height={FLOOR_Y - wallTop} fill={`url(#${id.wall})`} />);
  els.push(<rect key="frieze" x={0} y={wallTop} width={W} height={10} fill="#262c3b" />);
  els.push(<rect key="frieze-l" x={0} y={wallTop + 10} width={W} height={2} fill="#c9a45c" opacity={0.55} />);

  const bx0 = row ? row.l : cx - total / 2;
  // 外側にも同じ柱と灯りを続けて、壁が途中で切れて見えないようにする（店の横の時は、右の端まで続ける）
  const kMax = row ? Math.max(9, Math.ceil((W - bx0) / bay) + 1) : 9;
  for (let k = -3; k <= kMax; k++) {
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
    els.push(shopFront(x, w, colors[i] ?? "#2a3566", i, id, SHOP_TOP, SHOP_BASE, shots?.[i]));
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
  // 手前の改札（振り向いた所のすぐ先。表のカメラの後ろにある）
  els.push(gatesFront(W, aspectK(W / H)));
  // 7区画目（掲示板の場所）の箱（絵の単位）
  const board = slots === 7 ? { l: bx0 + 6 * bay + gap, r: bx0 + 7 * bay - gap, t: SHOP_TOP, b: SHOP_BASE } : null;
  const shopBoxes = Array.from({ length: 6 }, (_, i) => [bx0 + i * bay + gap, SHOP_TOP, bx0 + (i + 1) * bay - gap, SHOP_BASE]);
  return { els, anchors, board, shopBoxes };
}

/** shots: 店ごとの遊ぶ画面の写真。振り向いた後で渡す（最初の1画面の読み込みに載せない） */
export function HeroBackArt({ colors, shots = null, mise = 0 }: { colors: string[]; shots?: string[] | null; mise?: number }) {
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
  const { feet, ceil, slots, an3, rowL, rowR, at } = useShopFeet(ref, size, mise);
  const shotKey = shots ? shots.join("|") : "";
  const ceilVb = Number.isFinite(ceil) && size.h > 0 ? (ceil / size.h) * H : -Infinity;
  // 店の横の時の並びの左右の端（px）を絵の単位に直す（置き方が変わった直後は前の置き方の値が残っているので、店の横の時だけ使う）
  const sc = Math.max(size.w / vbW, size.h / H);
  const rowVbL = mise === 4 && Number.isFinite(rowL) && sc > 0 ? (rowL - (size.w - vbW * sc) / 2) / sc : NaN;
  const rowVbR = mise === 4 && Number.isFinite(rowR) && sc > 0 ? (rowR - (size.w - vbW * sc) / 2) / sc : NaN;
  const g = useMemo(
    () => (size.ok ? buildBack(vbW, key.split("|"), id, feet, shotKey ? shotKey.split("|") : null, ceilVb, slots, an3, Number.isFinite(rowVbL) && Number.isFinite(rowVbR) ? { l: rowVbL, r: rowVbR } : null) : null),
    [size.ok, vbW, key, id, feet, shotKey, ceilVb, slots, an3, rowVbL, rowVbR],
  );
  useHeroAnchors(ref, size, vbW, g?.anchors ?? NO_ANCHORS);
  // ?an=3 の「店の並びの端」の掲示板は、7区画目の箱に置く
  const gb = g?.board;
  const gs = g?.shopBoxes;
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent || !gs || !parent.dataset.mise) return;
    const scale = Math.max(size.w / vbW, size.h / H);
    const ox = (size.w - vbW * scale) / 2;
    const oy = (size.h - H * scale) / 2;
    // 確かめ用: 店の体の範囲（画面には出ない。?an=3 の時だけ）
    parent.dataset.shopBoxes = JSON.stringify(gs.map(([l, t, r, b]) => [ox + l * scale, oy + t * scale, ox + r * scale, oy + b * scale].map(Math.round)));
    // 広い画面で名札が隣とぶつかる時は折る（置き方が変わった直後で、まだ前の置き方で測った区画のまま描いている時は折り方を決めない）
    if (at === mise) writePlateFold(parent, gs.map(([l, , r]) => ox + ((l + r) / 2) * scale));
    if (gb) writeBackBoard(parent, { l: ox + gb.l * scale, r: ox + gb.r * scale, t: oy + gb.t * scale, b: oy + gb.b * scale });
  }, [gb, gs, size, vbW, mise, at]);
  // 測る前（最初の描画）は空の絵だけ置く。測った直後の描き直しで組み立てる（画面に出る前に済む）
  if (!g) return <svg ref={ref} className="st-hero-svg" viewBox={`0 0 ${vbW} ${HERO_VB_H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" />;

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
