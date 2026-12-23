// ?an=5（見上げる形・ゆがめない版）の文字の層: 電車の脇か間に吊る発車案内・電車の見えない押せる所・中央を替える札・今何本目かの点。
// 置き場所と大きさは ./narabe.ts の1つの計算から取り、同じ値を立体と平面の絵へ渡す（./narabeBus.ts）。立体が出る前も後も同じ部品のまま
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type KeyboardEvent, type Ref } from "react";
import { CopyText } from "./parts";
import { LAYER, UI } from "./copy";
import { Count, LINES4, LINE_DOT, LINE_NAME, allNearFirst, hangRowList, stateLabel, stateWord, type FilterMark, type Items4, type Line4, type LineState, type Zentai } from "./layers";
import { LOCO_LEN, PULL, SWIPE, boardDims, findPlan, layoutAt, mod, stripPlan, tailA, tailOf, warmPlan, type Layout, type Narabe, type Plan, type PlanInput, type Rect } from "./narabe";
import { writeLayout } from "./narabeBus";
import { plateBand } from "./plateLayout";
import "./narabe.css";

const N = LINES4.length;
const SETTLE_MS = 280;
/** 離した時に1本進める、払いの速さ（px/ms）と、進んだ量 */
const FLICK = 0.2;
const NEAR_HALF = 0.4;
/** 景色が落ち着いて少しした後に、次の電車が1回だけ寄って戻る動き（待つ時間・景色が落ち着かない時に待つ上限・長さ・寄る量）。並べ方ごとに、タブで1回 */
const HINT = { wait: 2600, late: 15000, ms: 1200, by: 0.2, key: "hut-station-narahint" };

export interface NaraHandle {
  /** 横の払いと認めた所。今見えている位置から数え始める */
  grab(): void;
  /** 認めた所からの横の動き（px）。指についてくる */
  drag(dx: number): void;
  /** 指を離した。dx は触った所からの動き（px）、v は離す直前の速さ（px/ms） */
  release(dx: number, v: number): void;
  /** 払いをやめて、止まる先へ戻す */
  cancel(): void;
  /** うさぎの「横に払うか…」を押した時。端では逆へ動く（お店側の形3だけ。無ければ step を使う） */
  guide?(): void;
  /** 1本ぶん替える（札・キーボード・トラックパッド） */
  step(d: 1 | -1): void;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** 発車案内1枚の中の部品と、その幅（描いた後に1回測り、払っている間は測らない） */
interface Parts {
  el: HTMLElement;
  name: HTMLElement;
  mark: HTMLElement | null;
  count: HTMLElement | null;
  rows: HTMLElement;
  row: HTMLElement[];
  wire: HTMLElement;
  tail: SVGSVGElement;
  nameW: number;
  markW: number;
  /** 数や「全体」まで入れた印の幅 */
  markFull: number;
  countW: number;
}

/** 画面の大きさが変わり終わってから、並びを探し始めるまで（ms） */
const RESIZE_WAIT = 150;
interface Ask {
  key: string;
  W: number;
  H: number;
  top: number;
  siteTop: number;
  bottom: number;
  labelW: number[];
}
interface Found {
  P: Plan;
  low: boolean;
}
interface Fit {
  k: number;
  ox: number;
  oy: number;
  W: number;
  H: number;
}
/** 文字の層と同じだけ、立体と平面の絵へ渡す値も広げ縮めする */
function fitLayout(L: Layout, { k, ox, oy, W, H }: Fit): Layout {
  const r = (q: Rect): Rect => ({ l: ox + q.l * k, r: ox + q.r * k, t: oy + q.t * k, b: oy + q.b * k });
  return { ...L, W, H, p: ox + L.p * k, yh: oy + L.yh * k, F: L.F * k, trains: L.trains.map((t) => ({ ...t, x: ox + t.x * k, s: t.s * k, nose: r(t.nose) })), boards: L.boards.map((b) => ({ ...b, ...r(b) })) };
}

export function NarabeLayer({
  ref,
  narabe,
  center,
  onCenter,
  reduced,
  quiet,
  settled,
  onHintDone,
  states,
  cur,
  now,
  newSinceOf,
  filter,
  zentai,
  onOpen,
}: {
  ref: Ref<NaraHandle>;
  narabe: Narabe;
  center: number;
  onCenter: (i: number) => void;
  reduced: boolean;
  /** 窓が開いている・振り向いている間（寄って戻る動きを出さない） */
  quiet: boolean;
  /** 平面の絵から立体へ替わり終わった（立体の出ない端末では、出ないと分かった時から） */
  settled: boolean;
  /** 払えると教える最初の動きが終わった（または、出さないと決まった）時 */
  onHintDone?: () => void;
  states: Record<Line4, LineState>;
  cur: Items4;
  now: number;
  newSinceOf: (l: Line4) => number;
  filter: FilterMark | null;
  zentai: Zentai;
  onOpen: (l: Line4) => void;
}) {
  const ring = narabe !== 1;
  const rootRef = useRef<HTMLDivElement>(null);
  /** 止まる先（2・3 は輪なので 0〜3 を越えて増減する）と、今の位置 */
  const pos = useRef(center);
  const f = useRef(center);
  const anim = useRef(0);
  const plan = useRef<{ key: string; P: Plan } | null>(null);
  const parts = useRef<Parts[]>([]);
  const warmRef = useRef(() => {});

  /** 親の景色の箱（親の ref は子の処理より後に付くので、自分の位置から探す） */
  const heroOf = () => rootRef.current?.closest<HTMLElement>(".st-hero") ?? null;

  /** 発車案内の中の部品を集めて幅を測る */
  const measure = () => {
    const root = rootRef.current;
    if (!root) return;
    parts.current = LINES4.map((l) => {
      const el = root.querySelector<HTMLElement>(`[data-board="${l}"]`)!;
      const q = (s: string) => el.querySelector<HTMLElement>(s);
      const mark = q(".nb-mark");
      const count = q(".nb-count");
      const name = q(".nb-name")!;
      let markW = 0;
      let markFull = 0;
      if (mark) {
        mark.classList.remove("is-full");
        markW = Math.ceil(mark.offsetWidth);
        mark.classList.add("is-full");
        markFull = Math.ceil(mark.offsetWidth);
      }
      return { el, name, mark, count, rows: q(".nb-rows")!, row: [...el.querySelectorAll<HTMLElement>(".nb-rows > *")], wire: root.querySelector<HTMLElement>(`[data-wire="${l}"]`)!, tail: root.querySelector<SVGSVGElement>(`[data-tail="${l}"]`)!, nameW: Math.ceil(name.offsetWidth), markW, markFull, countW: Math.ceil(count?.offsetWidth ?? 0) };
    });
  };

  /** 大きさが変わっている間、今の並びを広げ縮めして当てはめる倍率とずらす量（変わっていない時は null） */
  const fit = useRef<Fit | null>(null);
  const search = useRef({ key: "", timer: 0, keep: false });
  /** 一度探した大きさの答え（持ち替えて戻した時に、探し直さない） */
  const known = useRef(new Map<string, Found>());

  /** 今の画面の大きさ・帯・見出しの幅 */
  const askPlan = () => {
    const hero = heroOf();
    const root = rootRef.current;
    if (!hero || !root) return null;
    const W = hero.clientWidth;
    const H = hero.clientHeight;
    if (W < 1 || H < 1) return null;
    const band = plateBand(hero);
    const bottom = Math.floor(Number.isFinite(band.bottom) ? band.bottom : H - 8);
    const top = Math.ceil(Number.isFinite(band.top) ? band.top : 8);
    const site = hero.querySelector(".st-site")?.getBoundingClientRect();
    const siteTop = site ? Math.min(top, Math.ceil(site.bottom - hero.getBoundingClientRect().top) + 1) : top;
    // 幅は一番広い印（「読込中」）が入る広さで決めておき、中身が届いた時に箱が動かないようにする
    const wide = W >= 900;
    const labelW = parts.current.map((p) => Math.max(p.nameW, wide ? 60 : 40) + (wide ? 16 : 8));
    return { key: `${W}x${H}|${top}|${siteTop}|${bottom}|${labelW}`, W, H, top, siteTop, bottom, labelW };
  };
  /** 並べ方の決まりを、少しずつ探す */
  const seek = function* ({ W, H, top, siteTop, bottom, labelW }: Ask): Generator<void, Found> {
    const d = boardDims(W);
    const planFrom = function* (from: number): Generator<void, Plan> {
      const inp: PlanInput = { narabe, W, H, top: from, bottom, labelW, labelH: d.label, centerW: d.centerW, centerMinW: d.minW, ownMinW: d.ownMinW, centerH: d.center };
      try {
        return yield* findPlan(inp);
      } catch {
        return stripPlan(inp);
      }
    };
    // 中央の3行が入らない高さの画面では、サイトの一言の場所まで発車案内に使う（一言は読み上げには残る）
    let low = bottom - top < 130;
    let P = yield* planFrom(low ? siteTop : top);
    if (!low && P.level >= 3 && siteTop < top) {
      const Q = yield* planFrom(siteTop);
      if (Q.level < P.level) {
        P = Q;
        low = true;
      }
    }
    return { P, low };
  };
  const setPlan = (key: string, got: Found) => {
    const hero = heroOf();
    window.clearTimeout(search.current.timer);
    search.current.key = "";
    fit.current = null;
    known.current.delete(key);
    known.current.set(key, got);
    if (known.current.size > 6) known.current.delete(known.current.keys().next().value!);
    plan.current = { key, P: got.P };
    hero?.toggleAttribute("data-low", got.low);
    if (hero) hero.dataset.naraLevel = String(got.P.level);
  };

  /** 画面の大きさ・帯・見出しの幅が替わった時だけ、並べ方の決まりを作り直す。
   *  大きさが変わっている間は探さず、今の並びを広げ縮めして当てはめておき、止まってから1回だけ、画面を止めないように少しずつ探す */
  const ensurePlan = () => {
    const q = askPlan();
    if (!q) return;
    const now = plan.current?.P;
    const old = plan.current?.key === q.key && now ? { P: now, low: !!heroOf()?.hasAttribute("data-low") } : known.current.get(q.key);
    if (old) {
      if (plan.current?.key !== q.key || fit.current) setPlan(q.key, old);
      return;
    }
    if (!now || (now.in.W === q.W && now.in.H === q.H)) {
      const run = seek(q);
      for (;;) {
        const r = run.next();
        if (r.done) return setPlan(q.key, r.value);
      }
    }
    const k = Math.min(1.5, Math.max(0.2, Math.min(q.W / now.in.W, (q.bottom - q.top) / Math.max(1, now.in.bottom - now.in.top))));
    fit.current = { k, ox: (q.W - now.in.W * k) / 2, oy: q.bottom - now.in.bottom * k, W: q.W, H: q.H };
    if (search.current.key === q.key || (search.current.key && search.current.keep)) return;
    window.clearTimeout(search.current.timer);
    // 幅900を越えると字の大きさが替わり、今の箱に入らなくなるので、止まるのを待たずに一度探し切る
    const keep = now.in.W >= 900 !== q.W >= 900;
    const run = seek(q);
    const slice = () => {
      const t0 = performance.now();
      while (performance.now() - t0 < 12) {
        const r = run.next();
        if (!r.done) continue;
        setPlan(q.key, r.value);
        ensurePlan();
        paint();
        warmRef.current();
        return;
      }
      search.current.timer = window.setTimeout(slice, 0);
    };
    search.current = { key: q.key, timer: window.setTimeout(slice, keep ? 0 : RESIZE_WAIT), keep };
  };

  /** 発車案内1枚の中: 名前と印の場所、件数と行の濃さを、箱の大きさから決める */
  const paintBoard = (P: Plan, q: Parts, w: number, h: number, side: number) => {
    const wide = P.in.W >= 900;
    const pad = wide ? 10 : P.in.W < 360 ? 4 : 6;
    const row = wide ? 20 : 16;
    const nameH = wide ? 24 : 18;
    const iw = w - 4;
    const ih = h - 4;
    const headY = Math.min(wide ? 5 : 3, (ih - nameH) / 2);
    const e = clamp01((w - side) / 36);
    const m = q.mark ? clamp01((iw - (pad * 2 + q.nameW + 8 + q.markW)) / 12) : 1;
    const oneRow = P.mark === "right";
    const showSide = P.mark !== "none";
    const markH = wide ? 20 : 16;
    const sideW = oneRow && q.mark ? q.nameW + 4 + q.markW : q.nameW;
    const sideY = P.mark === "under" && q.mark ? (ih - nameH - 1 - markH) / 2 : (ih - nameH) / 2;
    const fit = Math.min(1, (iw - 2) / q.nameW);
    const nx = lerp((iw - sideW * fit) / 2, pad, e);
    q.name.style.transform = `translate(${nx.toFixed(1)}px, ${lerp(sideY, headY, e).toFixed(1)}px)${fit < 1 ? ` scale(${fit.toFixed(3)})` : ""}`;
    let noCount = false;
    if (q.mark) {
      const x0 = oneRow ? nx + q.nameW + 4 : (iw - q.markW) / 2;
      const y0 = oneRow ? (ih - markH) / 2 : sideY + nameH + 1;
      // 「全体 新着」は、入り切らない時に件数の方を先に外す（「全体」が落ちて「0 新着」と読めないように）
      noCount = q.mark.classList.contains("is-all") && iw < pad * 2 + q.nameW + 14 + q.countW + q.markFull && iw >= pad * 2 + q.nameW + 8 + q.markFull;
      const full = noCount || iw >= pad * 2 + q.nameW + 14 + q.countW + q.markFull;
      q.mark.classList.toggle("is-full", full);
      const mw = full ? q.markFull : q.markW;
      // 先に横へ寄せ、名前の右に出てから上げる（名前の字にかからない）
      const mx = clamp01(m * 2);
      const my = clamp01(m * 2 - 1);
      q.mark.style.transform = `translate(${lerp(x0, iw - pad - mw, mx).toFixed(1)}px, ${lerp(y0, headY + (nameH - 2 - markH) / 2, my).toFixed(1)}px)`;
      q.mark.style.opacity = showSide ? "1" : m.toFixed(2);
    }
    if (q.count) {
      q.count.style.transform = `translate(${(pad + q.nameW + 6).toFixed(1)}px, ${(headY + (nameH - 2 - markH) / 2).toFixed(1)}px)`;
      q.count.style.opacity = noCount ? "0" : (e * clamp01((iw - (pad * 2 + q.nameW + 6 + q.countW + 6 + q.markW)) / 10)).toFixed(2);
    }
    const y = headY + nameH + 1;
    q.rows.style.transform = `translate(${pad}px, ${y.toFixed(1)}px)`;
    // 印が右へ寄ったら、その左に1行目を出し、印が上がったら行を右端まで広げる（途中の箱を空にしない）。狭い間は行の印を外し、題名に幅を回す
    const beside = q.mark ? (q.markW + 4) * (1 - clamp01((m - 0.92) / 0.08)) : 0;
    q.rows.style.width = `${Math.max(0, iw - pad * 2 - beside).toFixed(1)}px`;
    const wOk = q.mark ? clamp01((m - 0.5) / 0.15) : clamp01((iw - (pad * 2 + q.nameW + 44)) / 3);
    q.rows.classList.toggle("is-tight", iw < Math.min(170, P.centerW - 20));
    // 1行ずつ、箱に全部入ってから出す。読めない時などの文も、入った行だけ見せる
    q.row.forEach((r, i) => {
      r.style.opacity = (wOk * clamp01((ih - y - (i + 1) * row) / 2)).toFixed(2);
      if (r.classList.contains("nb-msg")) r.style.maxHeight = `${Math.max(0, Math.floor((ih - y + 0.5) / row)) * row}px`;
    });
  };

  const paint = () => {
    const hero = heroOf();
    const root = rootRef.current;
    if (!hero || !root || !plan.current) return;
    let L: Layout;
    try {
      L = layoutAt(plan.current.P, f.current);
    } catch {
      // 途中の道筋が作れない時も、駅を消さずに一番下の段の形を出す
      plan.current = { ...plan.current, P: stripPlan(plan.current.P.in) };
      L = layoutAt(plan.current.P, f.current);
    }
    const P = plan.current.P;
    // 止まった所では画素の境目にそろえる（字がにじまない）
    const rest = Math.abs(f.current - Math.round(f.current)) < 1e-4;
    const px = (v: number) => (rest ? Math.round(v) : v);
    const order = [0, 1, 2, 3].sort((a, b) => L.trains[b].d - L.trains[a].d);
    parts.current.forEach((q, i) => {
      const b = L.boards[i];
      const l = px(b.l);
      const t = px(b.t);
      const w = px(b.r - b.l);
      const h = px(b.b - b.t);
      q.el.style.transform = `translate(${l.toFixed(2)}px, ${t.toFixed(2)}px)`;
      q.el.style.width = `${w.toFixed(2)}px`;
      q.el.style.height = `${h.toFixed(2)}px`;
      // 見えないほど薄い間も、選んでいる所を失わないように visibility では消さない
      q.el.style.opacity = b.a.toFixed(2);
      q.el.style.pointerEvents = b.a < 0.3 ? "none" : "";
      // 途中で重なる時は小さい案内を上に置く（名前と印だけなので、隠れるとどの電車か分からなくなる）
      q.el.style.zIndex = String(12 + Math.round((1 - b.k) * 10));
      paintBoard(P, q, w, h, P.labelW[i]);
      // 梁から下りる吊り線（案内より後ろの層なので、手前の案内の上にも続いて見える）
      // 中央の案内から自分の電車を指す三角。入れ替わる途中は、大きい方だけに出す
      const box = { l, t, r: l + w, b: t + h };
      const tip = P.level < 4 && b.k > 0.5 ? tailOf(box, L.trains[i].nose) : null;
      q.tail.style.opacity = (tip ? clamp01((b.k - 0.5) / 0.2) * tailA(tip, box, L.boards.filter((o, j) => j !== i && o.a > 0.02)) : 0).toFixed(2);
      if (tip) {
        q.tail.style.zIndex = q.el.style.zIndex;
        const [p1, p2, p3] = tip.map((v) => v.map((x) => x.toFixed(1)).join(" "));
        q.tail.firstElementChild!.setAttribute("d", `M${p1}L${p3}L${p2}`);
      }
      const on = P.beam !== null && t - P.beam > 6;
      q.wire.style.display = on ? "" : "none";
      if (on) {
        q.wire.style.transform = `translate(${(l + 8).toFixed(1)}px, ${P.beam! + 3}px)`;
        q.wire.style.width = `${Math.max(4, w - 16).toFixed(1)}px`;
        q.wire.style.height = `${(t - P.beam! - 2).toFixed(1)}px`;
        q.wire.style.opacity = b.a.toFixed(2);
      }
    });
    const beam = root.querySelector<HTMLElement>(".nb-beam");
    if (beam) {
      beam.style.display = P.beam === null ? "none" : "";
      const v = fit.current;
      if (P.beam !== null) beam.style.transform = `translate(${v ? -v.ox / v.k : 0}px, ${P.beam}px)`;
      beam.style.width = v ? `${v.W / v.k}px` : "";
    }
    LINES4.forEach((l, i) => {
      const T = L.trains[i];
      const n = T.nose;
      const z = order.indexOf(i);
      const place = (el: HTMLElement | null, x0: number, y0: number, x1: number, y1: number, zi: number) => {
        if (!el) return;
        el.style.transform = `translate(${x0.toFixed(1)}px, ${y0.toFixed(1)}px)`;
        el.style.width = `${Math.max(0, x1 - x0).toFixed(1)}px`;
        el.style.height = `${Math.max(0, y1 - y0).toFixed(1)}px`;
        el.style.zIndex = String(zi);
      };
      const cut = (v: number) => Math.min(P.in.W, Math.max(0, v));
      place(root.querySelector<HTMLElement>(`[data-loco="${l}"]`), cut(n.l), n.t, cut(n.r), n.b, 4 + z);
      // 見えている機関車の胴: 先頭の箱と、機関車の後ろの端の箱を結んだ形。ほかの電車の先頭と案内はこの上
      const k = T.d / (T.d + LOCO_LEN);
      const far = { l: L.p + (n.l - L.p) * k, r: L.p + (n.r - L.p) * k, t: L.yh + (n.t - L.yh) * k, b: L.yh + (n.b - L.yh) * k };
      const x0 = cut(Math.min(n.l, far.l));
      const x1 = cut(Math.max(n.r, far.r));
      const y0 = Math.min(n.t, far.t);
      const y1 = Math.max(n.b, far.b);
      const body = root.querySelector<HTMLElement>(`[data-body="${l}"]`);
      place(body, x0, y0, x1, y1, z);
      if (body) {
        const right = far.r > n.r;
        const pts = right ? [[n.l, n.t], [n.r, n.t], [far.r, far.t], [far.r, far.b], [n.r, n.b], [n.l, n.b]] : far.l < n.l ? [[n.r, n.t], [n.l, n.t], [far.l, far.t], [far.l, far.b], [n.l, n.b], [n.r, n.b]] : [[n.l, n.t], [n.r, n.t], [n.r, n.b], [n.l, n.b]];
        body.style.clipPath = `polygon(${pts.map(([x, y]) => `${(x - x0).toFixed(1)}px ${(y - y0).toFixed(1)}px`).join(", ")})`;
      }
    });
    for (const k of ["prev", "next"] as const) {
      const a = root.querySelector<HTMLElement>(`[data-center="${k}"]`);
      const r = P[k];
      if (!a) continue;
      a.style.transform = `translate(${r.l.toFixed(1)}px, ${r.t.toFixed(1)}px)`;
      a.style.width = `${r.r - r.l}px`;
      a.style.height = `${r.b - r.t}px`;
    }
    if (rest) spreadPress(root, L, P);
    const dots = root.querySelector<HTMLElement>(".nb-dots");
    if (dots) {
      dots.style.transform = `translate(${P.dots.l.toFixed(1)}px, ${P.dots.t.toFixed(1)}px)`;
      const c = mod(Math.round(f.current), N);
      dots.querySelectorAll<HTMLElement>("i").forEach((d, i) => d.classList.toggle("is-on", i === c));
    }
    const v = fit.current;
    root.style.transformOrigin = "0 0";
    root.style.transform = v ? `translate(${v.ox}px, ${v.oy}px) scale(${v.k})` : "";
    writeLayout(hero, v ? fitLayout(L, v) : L, narabe);
  };

  const animateTo = (to: number) => {
    cancelAnimationFrame(anim.current);
    const from = f.current;
    if (reduced || Math.abs(from - to) < 1e-4) {
      f.current = to;
      paint();
      return;
    }
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / SETTLE_MS));
      f.current = from + (to - from) * (1 - Math.pow(1 - k, 3));
      paint();
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  };
  /** 指で動かしていないのに止まる先からずれていたら、止まる先へ戻す */
  const settle = () => {
    if (!dragging.current && f.current !== pos.current) animateTo(pos.current);
  };
  /** 止まる先を決めて動かす */
  const goTo = (to: number) => {
    const t = ring ? to : Math.max(0, Math.min(N - 1, to));
    pos.current = t;
    animateTo(t);
    if (mod(t, N) !== center) onCenter(mod(t, N));
  };
  /** 払っている向きの隣の電車が、止まっていた電車より大きくなったか */
  const grown = (P: Plan, from: number, d: number) => {
    const to = from + d;
    if (!d || to < 0 || to >= N) return false;
    const { trains } = layoutAt(P, f.current);
    return trains[to].s > trains[from].s;
  };
  const dragging = useRef(false);
  /** 払いを数え始めた時の位置（前の払いが止まる前なら、その途中の位置） */
  const base = useRef(center);
  const widthOf = () => plan.current?.P.in.W ?? window.innerWidth;
  const api = useRef<NaraHandle>(null!);
  api.current = {
    grab() {
      if (reduced) return;
      dragging.current = true;
      cancelAnimationFrame(anim.current);
      base.current = f.current;
    },
    drag(dx) {
      if (reduced || !dragging.current) return;
      let v = Math.max(pos.current - 1, Math.min(pos.current + 1, base.current - dx / (widthOf() * SWIPE)));
      // 端の先は、少しだけ引っ張れる
      if (!ring && (v < 0 || v > N - 1)) {
        const over = v < 0 ? -v : v - (N - 1);
        const soft = PULL * (1 - Math.exp(-over / PULL));
        v = v < 0 ? -soft : N - 1 + soft;
      }
      f.current = v;
      cancelAnimationFrame(anim.current);
      anim.current = requestAnimationFrame(paint);
    },
    release(dx, v) {
      // 払いの途中にキーや札で替えた・やめた後の指離しは、もう数えない
      if (!reduced && !dragging.current) return settle();
      dragging.current = false;
      const flick = Math.abs(v) >= FLICK && Math.abs(dx) > 24 ? -Math.sign(v) : 0;
      const d = f.current - pos.current;
      // 払った向きへ十分に速いか、半分近くまで来ていたら1本進める。途中で戻す向きに払ったら戻す。
      // narabe=1 は大小の入れ替わりが真ん中とは限らないので、先に大きい方が替わっていても進める
      const P = plan.current?.P;
      const near = Math.abs(d) >= NEAR_HALF || (!ring && !!P && grown(P, pos.current, Math.sign(d)));
      let go = near ? Math.sign(d) : 0;
      if (flick) go = d * flick < 0 && base.current === pos.current ? 0 : flick;
      if (reduced) go = Math.abs(dx) > 60 ? -Math.sign(dx) : 0;
      goTo(pos.current + go);
    },
    cancel() {
      if (!dragging.current) return;
      dragging.current = false;
      animateTo(pos.current);
    },
    step(d) {
      dragging.current = false;
      goTo(pos.current + d);
    },
  };
  useImperativeHandle(ref, () => ({ grab: () => api.current.grab(), drag: (dx) => api.current.drag(dx), release: (dx, v) => api.current.release(dx, v), cancel: () => api.current.cancel(), step: (d) => api.current.step(d) }), []);

  // 中身と画面の大きさに合わせて置き直す。外から中央が替わった時（一覧の窓で電車を替えた時）は、動かさずに合わせる
  useLayoutEffect(() => {
    if (mod(pos.current, N) !== center) {
      cancelAnimationFrame(anim.current);
      const c = mod(pos.current, N);
      const d = ring ? ((center - c + 6) % N) - 2 : center - c;
      pos.current += d;
      f.current = pos.current;
    }
    measure();
    ensurePlan();
    paint();
  });
  useEffect(() => {
    const hero = heroOf();
    if (!hero) return;
    let raf = 0;
    let idle = 0;
    const warm = () => {
      window.clearTimeout(idle);
      idle = window.setTimeout(() => {
        const P = plan.current?.P;
        try {
          // 払っている間は計算せず、番だけ取り直す（予約を切ると、残りの下ごしらえが二度と始まらない）
          if (P && (dragging.current || warmPlan(P))) warm();
        } catch {
          /* 作れなければ、描く時に下の段へ替わる */
        }
      }, 60);
    };
    warmRef.current = warm;
    const redo = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        measure();
        ensurePlan();
        paint();
        warm();
      });
    };
    const ro = new ResizeObserver(redo);
    ro.observe(hero);
    // 一言と吹き出しの高さ・名前の幅が替わった時（字の形が届いた時など）も、置き直す
    hero.querySelectorAll(".st-head, .st-concourse, .nb-name").forEach((x) => ro.observe(x));
    warm();
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      cancelAnimationFrame(anim.current);
      window.clearTimeout(idle);
      window.clearTimeout(search.current.timer);
      search.current.key = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 景色が落ち着いて少しした後に1回だけ、次の電車が寄って戻る（払えると分かるように）。先に触った人・動きを減らす設定の人には出さない
  const quietRef = useRef(quiet);
  quietRef.current = quiet;
  const hintDone = useRef(onHintDone);
  hintDone.current = onHintDone;
  useEffect(() => {
    if (reduced) return hintDone.current?.();
    const key = `${HINT.key}-${narabe}`;
    try {
      if (window.sessionStorage.getItem(key)) return hintDone.current?.();
    } catch {
      return hintDone.current?.();
    }
    let timer = 0;
    let done = false;
    const finish = () => {
      // 途中で触られた時も、必ず止まる所へなめらかに戻す（払いが始まったら、払いが今の位置から引き継ぐ）
      if (!done) settle();
      done = true;
      hintDone.current?.();
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", finish, true);
      window.removeEventListener("keydown", finish, true);
      window.removeEventListener("wheel", finish, true);
      try {
        window.sessionStorage.setItem(key, "1");
      } catch {
        /* 覚えられない端末では、開くたびに1回出る */
      }
    };
    const start = () => {
      if (done) return;
      if (quietRef.current || document.visibilityState !== "visible") {
        timer = window.setTimeout(start, 800);
        return;
      }
      const from = pos.current;
      const dir = ring || from < N - 1 ? 1 : -1;
      const t0 = performance.now();
      const step = (t: number) => {
        if (done || dragging.current || pos.current !== from) return;
        const k = clamp01((t - t0) / HINT.ms);
        f.current = k < 1 ? from + dir * HINT.by * Math.sin(Math.PI * k) ** 2 : from;
        paint();
        if (k < 1) anim.current = requestAnimationFrame(step);
        else finish();
      };
      cancelAnimationFrame(anim.current);
      anim.current = requestAnimationFrame(step);
      // 動いている途中に、触った合図の無い押し方（読み上げなど）で電車が替わると step が止められる。その時も「終わった」を必ず知らせる
      timer = window.setTimeout(() => {
        if (done) return;
        if (dragging.current || pos.current !== from) done = true;
        finish();
      }, HINT.ms + 400);
    };
    timer = window.setTimeout(start, settled ? HINT.wait : HINT.late);
    window.addEventListener("pointerdown", finish, true);
    window.addEventListener("keydown", finish, true);
    window.addEventListener("wheel", finish, { capture: true, passive: true });
    return () => {
      done = true;
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", finish, true);
      window.removeEventListener("keydown", finish, true);
      window.removeEventListener("wheel", finish, true);
      if (f.current !== pos.current && !dragging.current) {
        cancelAnimationFrame(anim.current);
        f.current = pos.current;
        paint();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced, settled]);

  const canGo = (d: 1 | -1) => ring || (center + d >= 0 && center + d < N);
  const onKey = (e: KeyboardEvent) => {
    const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    if (!canGo(d)) return;
    // 発車案内を選んでいる時は、選んでいる所も新しい中央の発車案内へ移る（札を選んでいる時は札のまま）
    if ((e.target as HTMLElement).closest("[data-board]")) rootRef.current?.querySelector<HTMLElement>(`[data-board="${LINES4[mod(center + d, N)]}"]`)?.focus({ preventScroll: true });
    api.current.step(d);
  };
  const arrow = (k: "prev" | "next") => {
    const d = k === "prev" ? -1 : 1;
    const ok = canGo(d);
    return (
      <button type="button" className="nb-arrow" data-center={k} aria-disabled={ok ? undefined : true} onClick={() => ok && api.current.step(d)} aria-label={ok ? LAYER.naraToAria(LINE_NAME[LINES4[mod(center + d, N)]]) : LAYER.naraEndAria(k)}>
        <span aria-hidden="true">{k === "prev" ? LAYER.centerPrev : LAYER.centerNext}</span>
      </button>
    );
  };
  return (
    <div ref={rootRef} className="st-plates nb-layer" onKeyDown={onKey}>
      <h2 className="st-visually-hidden">{LAYER.linesLabel}</h2>
      {/* 電車の先頭と機関車の胴の、見えない押せる所（キーボードと読み上げは発車案内で同じ働き） */}
      {LINES4.map((l) => (
        <button key={`body-${l}`} type="button" className="ly-loco nb-loco" data-body={l} tabIndex={-1} aria-hidden="true" onClick={() => onOpen(l)} />
      ))}
      {LINES4.map((l) => (
        <button key={`loco-${l}`} type="button" className="ly-loco nb-loco" data-loco={l} tabIndex={-1} aria-hidden="true" onClick={() => onOpen(l)} />
      ))}
      {/* 天井の梁と、そこから下りる吊り線 */}
      <span className="nb-beam" aria-hidden="true" />
      {LINES4.map((l) => (
        <span key={`wire-${l}`} className="nb-wire" data-wire={l} aria-hidden="true" />
      ))}
      {LINES4.map((l) => (
        <NaraBoard key={l} line={l} s={states[l]} cur={cur} now={now} newSince={newSinceOf(l)} filter={filter} zentai={zentai} narrow={!ring} onOpen={() => onOpen(l)} />
      ))}
      {LINES4.map((l) => (
        <svg key={`tail-${l}`} className={`nb-tail${states[l].status === "ok" && (states[l].fresh > 0 || states[l].near > 0) ? " is-lit" : ""}`} data-tail={l} aria-hidden="true">
          <path />
        </svg>
      ))}
      {arrow("prev")}
      <span className="nb-dots" aria-hidden="true">
        {LINES4.map((l) => (
          <i key={l} />
        ))}
      </span>
      {arrow("next")}
      <p className="st-visually-hidden" aria-live="polite">
        {LAYER.naraNowAria(LINE_NAME[LINES4[center]], center + 1, N)}
      </p>
    </div>
  );
}

/** 印1つ。間近 → 新着 → グループ全体の新着（縁だけ）の順。数と「全体」は、全部入る幅の時だけ出す（.is-full） */
const TAP = 44;
/** 押せる所を44pxまで広げる。隣の見えている物の手前で止め、足りない分は反対側へ回す */
function spreadPress(root: HTMLElement, L: Layout, P: Plan) {
  const items = [
    ...LINES4.map((l, i) => ({ el: root.querySelector<HTMLElement>(`[data-board="${l}"]`), r: L.boards[i] as Rect, arrow: false })),
    ...(["prev", "next"] as const).map((k) => ({ el: root.querySelector<HTMLElement>(`[data-center="${k}"]`), r: P[k] as Rect, arrow: true })),
  ];
  for (const { el, r, arrow } of items) {
    if (!el) continue;
    const others = items.filter((o) => o.el !== el).map((o) => o.r);
    const share = (need: number, first: number, a: number, b: number) => {
      const x = Math.max(0, Math.min(first, a));
      const y = Math.max(0, Math.min(need - x, b));
      return [Math.max(0, Math.min(need - y, a)), y];
    };
    let pl = 0;
    let pr = 0;
    if (arrow) {
      const side = others.filter((o) => o.t < r.b && o.b > r.t);
      const need = Math.max(0, TAP - (r.r - r.l));
      [pl, pr] = share(need, need / 2, Math.min(99, ...side.filter((o) => o.l + o.r < r.l + r.r).map((o) => r.l - o.r)), Math.min(99, ...side.filter((o) => o.l + o.r >= r.l + r.r).map((o) => o.l - r.r)));
    }
    const col = others.filter((o) => o.l < r.r + pr && o.r > r.l - pl);
    const need = Math.max(0, TAP - (r.b - r.t));
    // 「‹ ›」の下はすぐ一言なので、下へは2pxまで
    const [pt, pb] = share(need, arrow ? need : need / 2, Math.min(99, ...col.filter((o) => o.t + o.b < r.t + r.b).map((o) => r.t - o.b)), Math.min(arrow ? 2 : 99, ...col.filter((o) => o.t + o.b >= r.t + r.b).map((o) => o.t - r.b)));
    for (const [k, v] of [["--pt", pt], ["--pb", pb], ["--pl", pl], ["--pr", pr]] as const) el.style.setProperty(k, `${v.toFixed(1)}px`);
  }
}

function NaraMark({ s, zentai }: { s: LineState; zentai: Zentai }) {
  if (s.status === "error") return <span className="nb-mark nb-stat is-error">{LAYER.sideError}</span>;
  if (s.status === "loading") return <span className="nb-mark nb-stat">{LAYER.sideLoading}</span>;
  if (s.near > 0)
    return (
      <span className="nb-mark ly-mark is-near">
        {LAYER.near}
        <span className="nb-more">{s.near}</span>
      </span>
    );
  if (s.fresh > 0)
    return (
      <span className="nb-mark ly-mark is-new">
        {UI.newMark}
        <span className="nb-more">{s.fresh}</span>
      </span>
    );
  if (!s.more || zentai === 2) return null;
  const near = zentai === 1 && s.all && allNearFirst(s);
  return (
    <span className="nb-mark ly-mark is-all">
      <span className="nb-more is-word">{LAYER.allMark} </span>
      {near ? LAYER.near : UI.newMark}
      {zentai === 1 && s.all && <span className="nb-more">{near ? s.all.near : s.all.fresh}</span>}
    </span>
  );
}

/** 発車案内1枚。名前と印は1つずつだけ持ち、脇の形から中央の見出しへ場所を動かす。行と件数は、全部入る大きさの時だけ濃くする（narabeLayer の paintBoard） */
function NaraBoard({ line, s, cur, now, newSince, filter, zentai, narrow, onOpen }: { narrow: boolean; line: Line4; s: LineState; cur: Items4; now: number; newSince: number; filter: FilterMark | null; zentai: Zentai; onOpen: () => void }) {
  const name = LINE_NAME[line];
  const sample = line === "media" || line === "sns";
  const lit = s.status === "ok" && (s.fresh > 0 || s.near > 0);
  const ready = s.status === "ok" && s.count > 0;
  return (
    <button
      type="button"
      className={`nb-board${lit ? " is-lit" : ""}`}
      data-board={line}
      style={{ ["--line" as string]: LINE_DOT[line] }}
      onClick={onOpen}
      aria-label={`${stateLabel(sample ? `${name} ${LAYER.sampleTag}` : name, s, filter, zentai, true)}${stateWord(s)} ${LAYER.openList}`}
      aria-describedby={s.status === "ok" ? `nb-rows-${line}` : undefined}
    >
      <span className="nb-face">
        <span className="nb-name" aria-hidden="true">
          {name}
        </span>
        {s.status === "ok" && (
          <span className="nb-count" aria-hidden="true">
            {sample ? <span className="ly-sample">{LAYER.sampleTag}</span> : <Count s={s} filter={filter} zentai={zentai} />}
          </span>
        )}
        <span aria-hidden="true">
          <NaraMark s={s} zentai={zentai} />
        </span>
        <span className="nb-rows" id={`nb-rows-${line}`}>
          {ready ? (
            hangRowList(line, cur, now, newSince, true).slice(0, 3)
          ) : s.status === "ok" ? (
            <span className="nb-msg">
              <CopyText c={LAYER.boardEmptyShort} />
            </span>
          ) : (
            <span className={`nb-msg${s.status === "error" ? " is-error" : ""}`}>{s.status === "loading" ? LAYER.sideLoading : (narrow ? LAYER.boardErrorWords : LAYER.boardErrorParts).map((w) => <span key={w} className="nb-word">{w}</span>)}</span>
          )}
        </span>
      </span>
    </button>
  );
}
