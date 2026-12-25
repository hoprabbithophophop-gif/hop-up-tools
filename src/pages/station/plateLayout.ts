// 最初の1画面の置き方の決まり（立体の舞台と平面の絵の両方が使う）。
// - 吹き出しは、うさぎの床のすぐ上（画面の下のほう）に出る。札は吹き出しより上に置き、吹き出しに重ねない。
// - 札（行き先表示・建設中の札）が低い画面で互いや吹き出しに重なった時に、少しだけずらして避ける。
//   札は「横の真ん中・下の端」を点に合わせる形（translate(-50%,-100%)）。
export type PlateBox = { key: string; x: number; y: number; w: number; h: number };

const GAP = 4;
const MAX_SHIFT = 24;
// 吹き出しの上の端より上へ札を上げる時の上限（電車の上の札が電車から離れすぎないように）
const MAX_LIFT = 48;

function overlapY(a: PlateBox, b: PlateBox) {
  const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const oy = Math.min(a.y, b.y) - Math.max(a.y - a.h, b.y - b.h);
  return ox > -GAP && oy > -GAP ? oy + GAP : 0;
}

/**
 * band.top: これより上に札の上の端を出さない（サイトの名前と一言の下の端）。band.bottom: これより下に札の下の端を出さない（吹き出しの上の端）。
 * 1. 吹き出しにかかる札は、吹き出しの上へ上げる（最大 48px）
 * 2. サイトの一言にかかる建設中の札は、その下へ下げる（最大 48px）。下げた札が下の建設中の札にかかれば、その札も下げる
 * 3. 行き先表示と建設中の札が重なる時は、建設中の札を上へ（一言にかからない所まで、最大 24px）。それでも重なれば行き先表示を下へ（吹き出しにかからない所まで）
 * 広い画面ではそもそも重ならない
 */
export function avoidPlateOverlaps(items: PlateBox[], band: { top: number; bottom: number }, four = false): Map<string, number> {
  const out = new Map<string, number>();
  const lo = Number.isFinite(band.bottom) ? band.bottom - GAP : Infinity;
  const hi = Number.isFinite(band.top) ? band.top + GAP : -Infinity;
  const cons = items.filter((p) => p.key.startsWith("cons-")).map((p) => ({ ...p, y0: p.y }));
  const trains = items.filter((p) => p.key.startsWith("train-")).map((p) => ({ ...p, y0: p.y }));
  for (const p of [...cons, ...trains]) if (p.y > lo) p.y = Math.max(p.y0 - MAX_LIFT, lo);
  // 行き先表示が上の範囲（サイトの一言、または ?an=2 の吊った発車案内の下の端）にかかる時は、その下へ下げる
  // （電車4本の試作の時だけ。今の形の置き方は変えない）
  if (four) for (const t of trains) if (t.y - t.h < hi) t.y = Math.min(hi + t.h, lo);
  cons.sort((a, b) => a.y - a.h - (b.y - b.h));
  for (const c of cons) if (c.y - c.h < hi) c.y = Math.min(c.y0 + MAX_LIFT, hi + c.h);
  for (let i = 0; i < cons.length; i++)
    for (let j = i + 1; j < cons.length; j++) {
      const o = overlapY(cons[i], cons[j]);
      if (o > 0) cons[j].y = Math.min(cons[j].y0 + MAX_LIFT, cons[j].y + o);
    }
  for (const t of trains) {
    for (const c of cons) {
      let o = overlapY(t, c);
      if (o <= 0 || c.y > t.y) continue;
      const room = Math.min(c.y - (c.y0 - MAX_SHIFT), c.y - c.h - hi);
      c.y -= Math.max(0, Math.min(o, room));
      o = overlapY(t, c);
      if (o > 0) t.y = Math.min(t.y + o, lo);
    }
  }
  for (const p of [...cons, ...trains]) if (p.y !== p.y0) out.set(p.key, Math.round(p.y * 2) / 2);
  return out;
}

/**
 * 行き先表示どうしが、縦にずらした後もまだ重なる時（?an=2 の低い画面で、吊った発車案内の下に4枚が並ぶ時）は、横に押し広げる。
 * ys: avoidPlateOverlaps で決めた縦の位置。返すのは横の位置を変えた札だけ。重ならない時は何もしない（今の形は変わらない）
 */
export function spreadTrainPlates(items: PlateBox[], ys: Map<string, number>, width: number): Map<string, number> {
  const out = new Map<string, number>();
  const t = items.filter((p) => p.key.startsWith("train-")).map((p) => ({ ...p, y: ys.get(p.key) ?? p.y, x0: p.x })).sort((a, b) => a.x - b.x);
  const yHit = (a: PlateBox, b: PlateBox) => Math.min(a.y, b.y) - Math.max(a.y - a.h, b.y - b.h) > -GAP;
  let any = false;
  for (let i = 1; i < t.length; i++)
    for (let j = 0; j < i; j++) {
      if (!yHit(t[i], t[j])) continue;
      const need = t[j].x + t[j].w / 2 + GAP + t[i].w / 2;
      if (t[i].x < need) {
        t[i].x = need;
        any = true;
      }
    }
  if (!any) return out;
  // 右の端からはみ出した分は、右から順に詰め戻す（重なる相手との間だけ詰める）。最後に左の端からも押し戻す
  const EDGE = 12;
  for (let i = t.length - 1; i >= 0; i--) {
    let lim = width - EDGE - t[i].w / 2;
    for (let j = i + 1; j < t.length; j++) if (yHit(t[i], t[j])) lim = Math.min(lim, t[j].x - t[j].w / 2 - GAP - t[i].w / 2);
    if (t[i].x > lim) t[i].x = lim;
  }
  for (let i = 0; i < t.length; i++) {
    let lim = EDGE + t[i].w / 2;
    for (let j = 0; j < i; j++) if (yHit(t[i], t[j])) lim = Math.max(lim, t[j].x + t[j].w / 2 + GAP + t[i].w / 2);
    if (t[i].x < lim) t[i].x = lim;
  }
  for (const p of t) if (Math.abs(p.x - p.x0) > 0.5) out.set(p.key, Math.round(p.x * 2) / 2);
  return out;
}

/** 札を置いてよい縦の範囲（札を載せる面の左上からの px）。上はサイトの一言の下の端、下は吹き出しの上の端 */
export function plateBand(root: HTMLElement): { top: number; bottom: number } {
  // 試作 ?an=2 は、吊った発車案内の下の端を上の範囲にする
  const hang = root.querySelector<HTMLElement>(".ly-hang");
  if (hang && hang.offsetHeight > 0) {
    const ht = topIn(root, hang);
    if (ht !== null) return { top: ht + hang.offsetHeight, bottom: bubbleCeil(root) };
  }
  // サイトの名前と一言の、見えている方の下の端（?an=3 の逃げ道で一言を隠した時は名前の下の端）
  let top = -Infinity;
  for (const t of root.querySelectorAll<HTMLElement>(".st-site, .st-tagline")) {
    const tt = t.offsetHeight > 0 ? topIn(root, t) : null;
    if (tt !== null) top = Math.max(top, tt + t.offsetHeight);
  }
  return { top, bottom: bubbleCeil(root) };
}

/** 試作 ?an=2 の吊った発車案内の下の端（札を載せる面の左上からの px）。吊っていなければ NaN */
export function hangBottom(root: HTMLElement): number {
  const hang = root.querySelector<HTMLElement>(".ly-hang");
  if (!hang || hang.offsetHeight < 1) return NaN;
  const ht = topIn(root, hang);
  return ht === null ? NaN : ht + hang.offsetHeight;
}
/** 外側の2本の電車の屋根（札の点）を、吊った発車案内の下の端からこれだけ下に置く（電車が案内の陰に隠れないように） */
export const HANG_CLEAR = 8;

/** 組んだ位置（offsetTop）で、子の上の端を root の左上からの px で測る。振り向きの途中でも変形に左右されない。見つからなければ null */
function topIn(root: HTMLElement, el: HTMLElement): number | null {
  let top = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== root) {
    top += cur.offsetTop;
    cur = cur.offsetParent as HTMLElement | null;
  }
  return cur === root ? top : null;
}

/** 吹き出しの上の端と下の端（札を載せる面の左上からの px）。見つからなければ null */
export function bubbleBox(root: HTMLElement): { top: number; bottom: number } | null {
  const b = root.querySelector<HTMLElement>(".st-bubble-wrap");
  if (!b || b.offsetHeight < 1) return null;
  const top = topIn(root, b);
  return top === null ? null : { top, bottom: top + b.offsetHeight };
}
/** 吹き出しの上の端。見つからなければ +Infinity */
export function bubbleCeil(root: HTMLElement): number {
  return bubbleBox(root)?.top ?? Infinity;
}

// ─── 前側のカメラ（立体の three/hero.ts と平面の絵の art/HeroFront.tsx で同じ置き方にする） ───
// 改札を通った先、上の階の床の手すりの手前に立ち、下のホームの電車を見下ろす。
// 電車の先頭の足元が吹き出しの上の端のすぐ上（noseFrac）に、上の階の床の縁が吹き出しの下の端（edgeFrac）に来るように、
// 立つ位置（手すりからの距離）と見下ろす角度を決める。うさぎと案内端末は、いつも上の階の床の上に立つ
export const VIEW = {
  DECK_Y: 9,
  RAIL_TOP: 0.15,
  NOSE_Z: -10.5,
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const RAD = Math.PI / 180;
/** 縦長 375×700（0.55）から横長 1280×800（1.6）までを 0〜1 に */
export const aspectK = (aspect: number) => clamp01((aspect - 0.55) / (1.6 - 0.55));

export type FrontView = { fov: number; h: number; pitch: number; z: number; k: number };
export type FrontFracs = { nose: number; edge: number };
/** aspect: 画面の横÷縦。fr: 電車の先頭の足元と、上の階の床の縁を置く高さ（画面の上から 0〜1） */
export function frontView(aspect: number, fr: FrontFracs): FrontView {
  const k = aspectK(aspect);
  const fov = lerp(62, 48, k);
  const h = lerp(4.2, 5.0, k); // 上の階の床からの目の高さ
  const t = Math.tan((fov / 2) * RAD);
  const fN = Math.min(0.86, Math.max(0.5, fr.nose));
  const fE = Math.min(0.97, Math.max(fN + 0.04, fr.edge));
  const aN = Math.atan((fN - 0.5) * 2 * t);
  const aE = Math.atan((fE - 0.5) * 2 * t);
  const dropN = VIEW.DECK_Y + h - VIEW.RAIL_TOP;
  // 床の縁と電車の先頭の、見下ろす角度の差が、画面の上の差（aE - aN）と同じになる距離を探す（遠いほど差が小さい）
  const diff = (z: number) => Math.atan(h / z) - Math.atan(dropN / (z - VIEW.NOSE_Z));
  let lo = 0.8;
  let hi = 30;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (diff(mid) > aE - aN) lo = mid;
    else hi = mid;
  }
  const z = (lo + hi) / 2;
  const pitch = Math.min(45, Math.max(18, (Math.atan(dropN / (z - VIEW.NOSE_Z)) - aN) / RAD));
  return { fov, h, pitch, z, k };
}
/** 吹き出しの位置から、電車の先頭と床の縁を置く高さを決める（吹き出しが見つからない時は、よくある大きさの値） */
export function frontFracsFor(bubble: { top: number; bottom: number } | null, height: number): FrontFracs {
  if (!bubble || !(height > 0)) return { nose: 0.68, edge: 0.81 };
  return { nose: (bubble.top - 10) / height, edge: bubble.bottom / height };
}

// ─── 後ろ側の置き方（立体と平面の絵で同じ割合にする） ───
/** 店の足元の高さ（画面の上から 0〜1）。店の名札（狭い画面は2段）の下の端が吹き出しの上 8px に収まる所 */
export function shopFeetFrac(height: number, bubbleTop: number, plateStack: number, minFrac = 0.36): number {
  if (!(height > 0) || !Number.isFinite(bubbleTop)) return 0.6;
  return Math.min(0.66, Math.max(minFrac, (bubbleTop - 8 - plateStack) / height));
}
/** 店の名札の束の高さ（店の足元から一番下の名札の下の端まで、px） */
export function shopPlateStack(root: HTMLElement): number {
  let m = 0;
  for (const p of root.querySelectorAll<HTMLElement>(".st-plate.is-shop")) {
    // 名札は店の足元の 6px 下から始まり、狭い画面の1軒おきはさらに 52px 下がる（station.css。?an=3 の広い画面は data-plate-fold="2" の時。writePlateFold）
    const low = p.classList.contains("is-low") && (root.clientWidth < 700 || root.dataset.plateFold === "2") ? 52 : 0;
    m = Math.max(m, 6 + low + p.offsetHeight);
  }
  return m || 60;
}

// ─── 試作 ?an=3: 電車ごとの隣に立つ電光掲示板（立体の three/hero.ts と平面の絵の art/HeroFront.tsx で同じ置き方にする） ───
// 電車は止める深さ（dz。奥へ負）だけを変え、線路（TRACK_X）とカメラは変えない。
// 置き方は2つ（住所の &tonari=）。1 頭上: 掲示板は自分の電車の先頭の車両の真上。2 脇: 掲示板は自分の電車の先頭の車両の横（停める深さを段にずらす）
export type Box = { l: number; t: number; r: number; b: number };
export type V3 = [number, number, number];
export const TRAIN_WORLD = { TS: 1.3, RAIL_TOP: 0.15, Z0: -10.5 - 3.2 * 1.3 };
/** 先頭の1両と、後ろの車両まで含めた全体の、模型の範囲（模型の単位。mx は長さの向きで先頭が負、my は高さ、mz は幅） */
const LOCO = { mx: [-3.3, 2.8], my: [0, 2.95], mz: [-1.0, 1.0] } as const;
const WHOLE = { mx: [-3.3, 20.4], my: [0, 2.95], mz: [-1.0, 1.0] } as const;
function trainCorners(tx: number, dz: number, part: typeof LOCO | typeof WHOLE): V3[] {
  const { TS, RAIL_TOP, Z0 } = TRAIN_WORLD;
  const out: V3[] = [];
  for (const mx of part.mx) for (const my of part.my) for (const mz of part.mz) out.push([tx + mz * TS, RAIL_TOP + my * TS, Z0 + dz - mx * TS]);
  return out;
}
const boxOf = (pts: [number, number][]): Box => ({
  l: Math.min(...pts.map((p) => p[0])),
  r: Math.max(...pts.map((p) => p[0])),
  t: Math.min(...pts.map((p) => p[1])),
  b: Math.max(...pts.map((p) => p[1])),
});
/** 電車の体が画面に映る範囲（px。端で丸めない生の数字） */
export function trainBodyBoxes(project: (p: V3) => [number, number], tx: number, dz: number): { loco: Box; whole: Box } {
  return { loco: boxOf(trainCorners(tx, dz, LOCO).map(project)), whole: boxOf(trainCorners(tx, dz, WHOLE).map(project)) };
}
export const boxHit = (a: Box, b: Box, gap = 0) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > -gap && Math.min(a.b, b.b) - Math.max(a.t, b.t) > -gap;
export const boxOverlapArea = (a: Box, b: Box) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));

export type BoardLine = "media" | "fc" | "youtube" | "sns";
export const BOARD_TRACK: Record<BoardLine, number> = { media: -10.2, fc: -3.4, youtube: 3.4, sns: 10.2 };
export type BoardPlan = {
  dz: Record<BoardLine, number>;
  boards: Record<BoardLine, Box>;
  loco: Record<BoardLine, Box>;
  whole: Record<BoardLine, Box>;
  /** 掲示板が上の範囲（サイトの一言の下の端）より上にはみ出した px（0 なら収まった） */
  over: number;
};
const BGAP = 4;
/** 掲示板どうし・掲示板と他の電車のあいだの隙間（1枚の塊や、他の電車の物に見えないように） */
const BGAP16 = 16;
/** 掲示板の並びと、上（サイトの名前と一言）・下（吹き出し）との最低の隙間 */
const VGAP = 8;
const EDGE12 = 12;
/** 脇の置き方で、掲示板を先頭の車両の横に立てるのに要る幅（短い日時と題名の頭4文字と新着の札が入る幅） */
const BOARD_MINW = 160;
/** 脇の置き方で、広い画面でも掲示板をこれより広げない（3行の題名が画面の端から端まで伸びないように） */
const BOARD_MAXW = 360;
/**
 * 掲示板の置き方を決める。下（吹き出しの上）から段を積む。
 * 1 頭上: 下の段にチケット・YouTube、上の段にメディア・SNS。掲示板は先頭の車両の真上（横は2台で画面の幅を分ける）
 * 2 脇:   下の段にチケット（掲示板は右）、その上に YouTube（掲示板は左）、一番上にメディアと SNS（掲示板は先頭の車両の横の広い方）
 * 3 足元: 4本を同じ深さに横一列に停め、掲示板は電車の手前（画面では下）に並べる
 * 上の段の電車は、先頭の車両の下の端が下の段の上の端より上に来るまで奥に停める
 */
type PlanIn = { variant: 1 | 2 | 3; W: number; band: { top: number; bottom: number }; heights: Record<BoardLine, number>; project: (p: V3) => [number, number]; edge?: { l: number; r: number } };
export function planBoards(o: PlanIn): BoardPlan {
  // 下の段の電車を奥に停めるほど、電車は小さくなり、上に空きができる。収まる一番手前の深さを探す（収まらなければ、はみ出しが一番少ない深さ）
  let best: BoardPlan | null = null;
  for (let base = 0; base >= -40; base -= 1) {
    const p = planBoardsAt(o, base);
    if (!best || p.over < best.over) best = p;
    if (p.over === 0) break;
  }
  return best!;
}
function planBoardsAt(o: PlanIn, base: number): BoardPlan {
  const { W, band, heights, project } = o;
  // 掲示板の左右の端（広い画面では吹き出しの左右の端にそろえる）
  const EL = o.edge?.l ?? EDGE12;
  const ER = o.edge?.r ?? W - EDGE12;
  const dz = { media: 0, fc: 0, youtube: 0, sns: 0 } as Record<BoardLine, number>;
  const boards = {} as Record<BoardLine, Box>;
  const loco = {} as Record<BoardLine, Box>;
  const whole = {} as Record<BoardLine, Box>;
  const bodies = (l: BoardLine, z: number) => trainBodyBoxes(project, BOARD_TRACK[l], z);
  // 先頭の車両の下の端が floor より上に来る、一番手前の深さ（start より手前には停めない）
  const seat = (l: BoardLine, floor: number, start = base) => {
    let z = start;
    // 先頭の車両が画面の横の外に出ない深さまで奥へ
    for (let i = 0; i < 240; i++) {
      const lb = bodies(l, z).loco;
      if (lb.l >= 0 && lb.r <= W) break;
      z -= 0.25;
    }
    for (let i = 0; i < 240 && bodies(l, z).loco.b > floor; i++) z -= 0.25;
    dz[l] = z;
    const bb = bodies(l, z);
    loco[l] = bb.loco;
    whole[l] = bb.whole;
    return bb.loco;
  };
  const bottom = Number.isFinite(band.bottom) ? band.bottom - VGAP : 10000;
  const top = Number.isFinite(band.top) ? band.top + VGAP : 0;
  const half = (ER - EL - BGAP16) / 2;
  const clampX = (l: number, w: number) => Math.min(Math.max(l, EL), ER - w);
  let floor = bottom;
  if (o.variant === 3) {
    // 足元: 4本の電車を同じ深さに横一列に停め、掲示板はその手前（画面では下）に並べる。
    // 狭い画面は2列×2段（上の段にチケット・YouTube、下の段にメディア・SNS）、広い画面（700px以上）は4台を電車と同じ並びで1段
    const cols = W >= 700 ? 4 : 2;
    const order: BoardLine[][] = cols === 4 ? [["media", "fc", "youtube", "sns"]] : [["fc", "youtube"], ["media", "sns"]];
    const cw = (ER - EL - BGAP16 * (cols - 1)) / cols;
    let rowBottom = bottom;
    for (let r = order.length - 1; r >= 0; r--) {
      const h = Math.max(...order[r].map((l) => heights[l]));
      order[r].forEach((l, i) => {
        const x = EL + i * (cw + BGAP16);
        boards[l] = { l: x, r: x + cw, t: rowBottom - heights[l], b: rowBottom };
      });
      rowBottom -= h + BGAP16;
    }
    // 電車は、先頭の車両の下の端が一番上の段の掲示板より上に来る深さ。外側の2本は画面の端で切れない深さまで奥へ
    const z0 = (() => {
      let z = base;
      for (let i = 0; i < 240 && bodies("fc", z).loco.b > rowBottom + BGAP16 - BGAP; i++) z -= 0.25;
      return z;
    })();
    for (const l of ["media", "fc", "youtube", "sns"] as BoardLine[]) {
      let z = z0;
      for (let i = 0; i < 240; i++) {
        const lb = bodies(l, z).loco;
        if (lb.l >= 0 && lb.r <= W) break;
        z -= 0.25;
      }
      seat(l, Infinity, z);
    }
  } else if (o.variant === 1) {
    for (const tier of [["fc", "youtube"], ["media", "sns"]] as BoardLine[][]) {
      let tierTop = Infinity;
      const placed: BoardLine[] = [];
      for (const l of tier) {
        const lb = seat(l, floor);
        const w = Math.min(230, half);
        const h = heights[l];
        const x = clampX((lb.l + lb.r) / 2 - w / 2, w);
        boards[l] = { l: x, r: x + w, t: lb.t - BGAP - h, b: lb.t - BGAP };
        placed.push(l);
      }
      // 同じ段の2台は、真ん中で分ける（重なる時だけ）
      const [a, b] = placed;
      if (boards[a].r + BGAP16 > boards[b].l) {
        const mid = (EL + ER) / 2;
        const wa = boards[a].r - boards[a].l;
        const wb = boards[b].r - boards[b].l;
        boards[a] = { ...boards[a], r: mid - BGAP16 / 2, l: mid - BGAP16 / 2 - wa };
        boards[b] = { ...boards[b], l: mid + BGAP16 / 2, r: mid + BGAP16 / 2 + wb };
      }
      // 同じ段の掲示板の上の端はそろえる（高い方に合わせる）
      const t = Math.min(...placed.map((l) => boards[l].t));
      for (const l of placed) {
        const h = boards[l].b - boards[l].t;
        boards[l] = { ...boards[l], t, b: t + h };
        tierTop = Math.min(tierTop, t);
      }
      floor = tierTop - BGAP16;
    }
  } else {
    // 下の段: チケット（掲示板は先頭の車両の右）。その上: YouTube（掲示板は先頭の車両の左）。
    // YouTube の掲示板の下の端は、チケットの電車の屋根より BGAP16 上（チケットの電車の物に見えないように）。
    // 本物の2台の掲示板の幅はそろえる（2台のうち狭い方に合わせる）
    const lf = seat("fc", floor);
    const ly = seat("youtube", Math.min(lf.t, lf.b - heights.fc) - BGAP16);
    const wReal = Math.max(60, Math.min(BOARD_MAXW, ER - (lf.r + BGAP), ly.l - BGAP - EL));
    boards.fc = { l: lf.r + BGAP, r: lf.r + BGAP + wReal, t: lf.b - heights.fc, b: lf.b };
    boards.youtube = { l: ly.l - BGAP - wReal, r: ly.l - BGAP, t: ly.b - heights.youtube, b: ly.b };
    floor = Math.min(ly.t, boards.youtube.t) - BGAP16;
    // 一番上: メディアと SNS。掲示板は、先頭の車両の内側と外側のうち広い方（奥の電車は真ん中へ寄って見えるため）。2台の幅はそろえる。
    // 横に BOARD_MINW の幅が取れない時は、先頭の車両の真上に立てる（頭上と同じ。2台で画面の幅を分ける）
    {
      const lm = seat("media", floor);
      const ls = seat("sns", floor);
      const mid = (EL + ER) / 2;
      const mIn = Math.min(BOARD_MAXW, mid - BGAP16 / 2 - (lm.r + BGAP));
      const mOut = Math.min(BOARD_MAXW, lm.l - BGAP - EL);
      const sIn = Math.min(BOARD_MAXW, ls.l - BGAP - (mid + BGAP16 / 2));
      const sOut = Math.min(BOARD_MAXW, ER - (ls.r + BGAP));
      const wS = Math.min(Math.max(mIn, mOut), Math.max(sIn, sOut));
      if (wS >= BOARD_MINW) {
        boards.media = mIn >= mOut ? { l: lm.r + BGAP, r: lm.r + BGAP + wS, t: lm.b - heights.media, b: lm.b } : { l: lm.l - BGAP - wS, r: lm.l - BGAP, t: lm.b - heights.media, b: lm.b };
        boards.sns = sIn >= sOut ? { l: ls.l - BGAP - wS, r: ls.l - BGAP, t: ls.b - heights.sns, b: ls.b } : { l: ls.r + BGAP, r: ls.r + BGAP + wS, t: ls.b - heights.sns, b: ls.b };
      } else {
        const w = Math.min(230, half);
        const t = Math.min(lm.t - BGAP - heights.media, ls.t - BGAP - heights.sns);
        const xm = Math.min(clampX((lm.l + lm.r) / 2 - w / 2, w), mid - BGAP16 / 2 - w);
        const xs = Math.max(clampX((ls.l + ls.r) / 2 - w / 2, w), mid + BGAP16 / 2);
        boards.media = { l: xm, r: xm + w, t, b: t + heights.media };
        boards.sns = { l: xs, r: xs + w, t, b: t + heights.sns };
      }
    }
  }
  const minTop = Math.min(...(Object.keys(boards) as BoardLine[]).map((l) => boards[l].t), ...(Object.keys(loco) as BoardLine[]).map((l) => loco[l].t));
  return { dz, boards, loco, whole, over: Math.max(0, Math.ceil(top - minTop)) };
}

/** 掲示板の箱を書く（左上と幅）。高さは中身で決まる */
export function writeBoards(root: HTMLElement, plan: BoardPlan) {
  for (const el of root.querySelectorAll<HTMLElement>("[data-board]")) {
    const l = el.dataset.board as BoardLine;
    const b = plan.boards[l];
    if (!b) continue;
    el.style.left = `${Math.round(b.l)}px`;
    el.style.top = `${Math.round(b.t)}px`;
    el.style.width = `${Math.round(b.r - b.l)}px`;
    el.dataset.visible = "true";
  }
  // 先頭の車両の範囲の、見えない押せる所（画面の外へ出る分は切る）
  const W = root.clientWidth;
  for (const el of root.querySelectorAll<HTMLElement>("[data-loco]")) {
    const b = plan.loco[el.dataset.loco as BoardLine];
    if (!b) continue;
    const l = Math.max(0, Math.round(b.l));
    const r = Math.min(W, Math.round(b.r));
    el.style.left = `${l}px`;
    el.style.top = `${Math.round(b.t)}px`;
    el.style.width = `${Math.max(0, r - l)}px`;
    el.style.height = `${Math.max(0, Math.round(b.b - b.t))}px`;
  }
  // 確かめ用: 電車の体の範囲と、上にはみ出した px（画面には出ない）
  const r = (x: Box) => [Math.round(x.l), Math.round(x.t), Math.round(x.r), Math.round(x.b)];
  const out: Record<string, unknown> = { over: plan.over, dz: plan.dz };
  for (const l of Object.keys(plan.loco) as BoardLine[]) out[l] = { loco: r(plan.loco[l]), whole: r(plan.whole[l]) };
  root.dataset.bodies = JSON.stringify(out);
}
/** ?an=3 の印なしの既定: その画面で成り立つ置き方を、次の順に選ぶ。
 *  2 脇で3行 → 2s 脇で本物の2台は3行・見本の2台は1行 → 3 足元で3行 → h2・h3 見出しだけ（脇・足元。行を出さず、電車を隠さない）
 *  成り立つ = 一番奥の掲示板と電車が、サイトの名前と一言の下から VGAP の所より上へ出ない。高さは今の行数によらず、行の数から計算する。
 *  前側が隠れている間（振り向いている間）は選び直さない */
export type AutoPick = "2" | "2s" | "3" | "h2" | "h3";
export const isAutoPick = (p: unknown): p is AutoPick => p === "2" || p === "2s" || p === "3" || p === "h2" || p === "h3";
const ROW_H = 16;
/** 行の箱と見出しのあいだの隙間（.ly-board の gap） */
const ROWS_GAP = 1;
export function pickAuto(root: HTMLElement, o: { W: number; band: { top: number; bottom: number }; project: (p: V3) => [number, number]; edge?: { l: number; r: number } }): AutoPick | null {
  const base = {} as Record<BoardLine, number>;
  for (const l of ["media", "fc", "youtube", "sns"] as BoardLine[]) {
    const el = root.querySelector<HTMLElement>(`[data-board="${l}"]`);
    if (!el || el.offsetHeight === 0) return null;
    const cur = Number(el.dataset.rows ?? 3);
    base[l] = el.offsetHeight - (cur > 0 ? ROWS_GAP + cur * ROW_H : 0);
  }
  const hOf = (real: number, sample: number) => {
    const out = {} as Record<BoardLine, number>;
    for (const l of ["media", "fc", "youtube", "sns"] as BoardLine[]) {
      const n = l === "media" || l === "sns" ? sample : real;
      out[l] = base[l] + (n > 0 ? ROWS_GAP + n * ROW_H : 0);
    }
    return out;
  };
  const overOf = (variant: 2 | 3, h: Record<BoardLine, number>) => planBoards({ variant, heights: h, ...o }).over;
  const tries: [AutoPick, number][] = [];
  const pick = (): AutoPick => {
    for (const [p, v, h] of [["2", 2, hOf(3, 3)], ["2s", 2, hOf(3, 1)], ["3", 3, hOf(3, 3)], ["h2", 2, hOf(0, 0)], ["h3", 3, hOf(0, 0)]] as [AutoPick, 2 | 3, Record<BoardLine, number>][]) {
      const over = overOf(v, h);
      tries.push([p, over]);
      if (over === 0) return p;
    }
    // どれも入らない時は、見出しだけの2つのうち、上へのはみ出しが少ない方
    return tries[3][1] <= tries[4][1] ? "h2" : "h3";
  };
  const p = pick();
  // 確かめ用: 試した順と、上へはみ出した px（画面には出ない）
  root.dataset.autoTries = tries.map(([k, v]) => `${k}:${v}`).join(" ");
  return p;
}
/** 広い画面（700px 以上）の掲示板の左右の端: 吹き出しの左右の端にそろえる。狭い画面は画面の端から 12px（undefined） */
export function boardEdge(root: HTMLElement, W: number): { l: number; r: number } | undefined {
  if (W < 700) return undefined;
  const lane = root.querySelector<HTMLElement>(".st-bubble-wrap");
  if (!lane || lane.offsetWidth === 0) return undefined;
  const a = lane.getBoundingClientRect();
  const b = root.getBoundingClientRect();
  return { l: Math.round(a.left - b.left), r: Math.round(a.right - b.left) };
}
/** 選んだ既定を書き、画面（StationPage）へ知らせる。同じなら何もしない */
export function writeAutoPick(root: HTMLElement, pick: AutoPick | null) {
  if (!pick || root.dataset.auto !== "1" || root.dataset.autoPick === pick) return;
  root.dataset.autoPick = pick;
  root.dispatchEvent(new CustomEvent("st-autopick", { detail: pick }));
}
/** 掲示板の高さ（中身で決まる） */
export function boardHeights(root: HTMLElement): Record<BoardLine, number> | null {
  const out = {} as Record<BoardLine, number>;
  for (const l of ["media", "fc", "youtube", "sns"] as BoardLine[]) {
    const el = root.querySelector<HTMLElement>(`[data-board="${l}"]`);
    if (!el) return null;
    out[l] = el.offsetHeight;
  }
  return out;
}

// ─── 試作 ?an=3: お店側の掲示板（立体の three/hero.ts と平面の絵の art/HeroBack.tsx で同じ置き方にする） ───
/** mise: 0 今の形 ／ 1 店の上の壁（掲示板は画面の上、店はその下まで） ／ 2 店の並びの端（7区画目） ／ 3 店の手前の床（吹き出しのすぐ上。名札はその上まで）
 *  ／ 4 店の横（掲示板は右の壁、店は左に寄せて並べる。横長で背の低い画面）
 *  ceil: 店の上の端をこれより下にする（px）。bubbleTop: 名札の束をこれより上に収める（px）。slots: 並びの区画の数。row: 店の並びの左右の端（px。4 の時だけ） */
type BackIn = { mise: 0 | 1 | 2 | 3 | 4; ceil: number; bubbleTop: number; slots: number; row?: { l: number; r: number } };
export function backInputs(root: HTMLElement): BackIn & { feetMin: number } {
  const r = backInputs0(root);
  // ?an=3 は、店の足元を今の形より上まで上げてよい（掲示板の分を空けるため）
  return { ...r, feetMin: r.mise ? 0.12 : 0.36 };
}
/** 店の横（mise 4）の、店の並びと画面の端・掲示板とのあいだ（px） */
const ROW_EDGE = 12;
function backInputs0(root: HTMLElement): BackIn {
  const m = Number(root.dataset.mise ?? 0);
  const mise = (m === 1 || m === 2 || m === 3 || m === 4 ? m : 0) as 0 | 1 | 2 | 3 | 4;
  const board = root.querySelector<HTMLElement>("[data-back-board]");
  if (!mise || !board) return { mise: 0, ceil: -Infinity, bubbleTop: bubbleCeil(root), slots: 6 };
  // ?an=3 の狭い画面では吹き出しがうさぎの横に並ぶので、吹き出しとうさぎの床の高い方を、名札を収める下の端にする
  const floor = root.querySelector<HTMLElement>(".st-floor");
  const ft = floor && floor.offsetHeight > 0 ? topIn(root, floor) : null;
  const bubble = Math.min(bubbleCeil(root), ft ?? Infinity);
  if (mise === 1) return { mise, ceil: board.offsetTop + board.offsetHeight + 8, bubbleTop: bubble, slots: 6 };
  if (mise === 4) return { mise, ceil: 10, bubbleTop: bubble, slots: 6, row: { l: ROW_EDGE, r: board.offsetLeft - ROW_EDGE } };
  if (mise === 3) {
    if (!Number.isFinite(bubble)) return { mise, ceil: 10, bubbleTop: bubble, slots: 6 };
    const top = Math.round(bubble - 8 - board.offsetHeight);
    if (board.style.top !== `${top}px`) board.style.top = `${top}px`;
    board.dataset.placed = "true";
    return { mise, ceil: 10, bubbleTop: top, slots: 6 };
  }
  return { mise, ceil: 10, bubbleTop: bubble, slots: 7 };
}
/** 並びの端の掲示板（mise 2）の箱を書く（px） */
export function writeBackBoard(root: HTMLElement, b: Box) {
  const el = root.querySelector<HTMLElement>('[data-back-board="2"]');
  if (!el) return;
  const k = `${Math.round(b.l)}|${Math.round(b.t)}|${Math.round(b.r - b.l)}|${Math.round(b.b - b.t)}`;
  if (el.dataset.box === k) return;
  el.dataset.box = k;
  el.style.left = `${Math.round(b.l)}px`;
  el.style.top = `${Math.round(b.t)}px`;
  el.style.width = `${Math.round(b.r - b.l)}px`;
  el.style.height = `${Math.round(b.b - b.t)}px`;
  el.dataset.placed = "true";
}

/** 店の名札の幅の上限（station.css の .st-plate.is-shop の max-width） */
const PLATE_MAXW = 112;
/** 店の名札どうしが横にぶつかるか（rects は左から順。stagger: 1軒おきに一段下げている時は、同じ段の隣どうしだけを見る） */
function platesCollide(rects: { l: number; r: number }[], stagger: boolean): boolean {
  const step = stagger ? 2 : 1;
  for (let i = step; i < rects.length; i++) if (rects[i].l < rects[i - step].r + GAP) return true;
  return false;
}
/** ?an=3 の広い画面（700px 以上）で、店の名札が隣とぶつかる時は、決めた折れ目で折る（data-plate-fold="1"）。
 *  折ってもぶつかる時は、狭い画面と同じく1軒おきに一段下げる（"2"）。centers: 店の真ん中の横の位置（px。左から順。名札はその下に並ぶ）。
 *  狭い画面は station.css でいつも折って下げているので、何も書かない */
export function writePlateFold(root: HTMLElement, centers: number[]) {
  let v = "";
  if (root.dataset.mise && root.clientWidth >= 700 && centers.length > 1 && Math.abs(centers[1] - centers[0]) < PLATE_MAXW + GAP) {
    // 折った幅で測る（一段下げても幅は変わらない）
    if (!root.dataset.plateFold) root.dataset.plateFold = "1";
    const plates = [...root.querySelectorAll<HTMLElement>(".st-plate.is-shop")];
    const rs = plates.map((p, i) => ({ l: (centers[i] ?? 0) - p.offsetWidth / 2, r: (centers[i] ?? 0) + p.offsetWidth / 2 }));
    v = platesCollide(rs, false) ? "2" : "1";
  }
  if (v) {
    if (root.dataset.plateFold !== v) root.dataset.plateFold = v;
  } else if (root.dataset.plateFold) delete root.dataset.plateFold;
  // どの置き方と大きさで折り方を決めたか（自動で選ぶ側は、これが今の物になってから backFits で測る）
  const f = foldKey(root);
  if (root.dataset.foldFor !== f) root.dataset.foldFor = f;
}
/** 名札の折り方を決めた時の置き方と大きさの印 */
export const foldKey = (root: HTMLElement) => `${root.dataset.mise ?? ""}|${root.clientWidth}x${root.clientHeight}`;

/** 店の扉の絵の高さの下限（px）。押せる大きさの最低限（WCAG 2.5.8 の 24px）にそろえた */
export const MIN_SHOP_PX = 24;
/** ?an=3 の印なしのお店側: 今の置き方（data-mise の 1 店の上の壁・4 店の横）で、店6軒と掲示板と名札を互いに隠さずに置けるか。
 *  絵でなく掲示板・吹き出し・名札の大きさから決める（広い画面の名札の折り方だけは絵が決める。writePlateFold）。2 と 3 はいつも true。
 *  slack: 店の下の端をさらに上げて測る分（px。名札の折り方がまだ決まっていない時に、どう折っても収まるかを見る） */
export function backFits(root: HTMLElement, slack = 0): boolean {
  const bi = backInputs(root);
  const h = root.clientHeight;
  if (!(h > 0) || !Number.isFinite(bi.bubbleTop)) return true;
  // 店の下の端（平面の絵の SHOP_BASE と同じ。名札の点の 8 上）
  const base = shopFeetFrac(h, bi.bubbleTop, shopPlateStack(root), bi.feetMin) * h - 8 * (h / 800) - slack;
  if (bi.mise === 1) return base - bi.ceil >= MIN_SHOP_PX;
  if (bi.mise !== 4 || !bi.row) return true;
  const board = root.querySelector<HTMLElement>("[data-back-board]");
  if (!board) return true;
  // 掲示板が吹き出しにかからない
  if (board.offsetTop + board.offsetHeight + 8 > bi.bubbleTop) return false;
  // 名札が、隣どうしでも掲示板とも、ぶつからない（名札は店の真ん中の下に並ぶ）
  const bay = (bi.row.r - bi.row.l) / 6;
  const plates = [...root.querySelectorAll<HTMLElement>(".st-plate.is-shop")];
  const rs = plates.map((p, i) => {
    const c = bi.row!.l + bay * (i + 0.5);
    return { l: c - p.offsetWidth / 2, r: c + p.offsetWidth / 2 };
  });
  const stagger = root.clientWidth < 700 || root.dataset.plateFold === "2";
  if (platesCollide(rs, stagger)) return false;
  if (Math.max(...rs.map((r) => r.r)) + GAP > board.offsetLeft) return false;
  return base - bi.ceil >= MIN_SHOP_PX;
}
