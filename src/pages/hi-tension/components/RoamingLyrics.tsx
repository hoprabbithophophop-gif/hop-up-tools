import { useEffect, useRef } from "react";

/**
 * スペシャル回の歌詞の一言を、塊ごとに画面じゅうへ泳がせる（Hop 指示 2026-12-10
 * 「テキストも固定せず、なんかふわふわさせてやりたい」「ただ同じ位置にふわふわさせるだけって何の面白みもない」→ 案1）。
 *
 * YouTube の決まり（Required Minimum Functionality「Overlays and frames」: 埋め込みプレーヤーの
 * どの部分の前にも物を出してはいけない）を守るため、二重に守る:
 *  1. 塊は動画の器（#hi-tension-player の親）から GAP px 以上離れた所で跳ね返り、動画の上へ入らない。
 *  2. この部品は入口の帯（z-index:1）の中に置くので、仮に重なっても動画の器（z-index:2）の後ろに回る。
 * 押す操作は一切受けない（pointer-events:none）ので、下のボタンやリンクはそのまま押せる。
 * 入口の画面にいる間だけ出る（再生が始まると入口ごと外れる）。
 */

/** 動画の器から空ける間（px）。塊は少し傾くので、傾いた角でも 8px 以上離れるよう多めに取る */
const GAP = 12;
/** 画面の端から空ける間（px）。傾いた角が画面の外で切れないように */
const EDGE = 6;
/** 泳ぐ速さ（px/秒）。塊ごとに少しずつ変える */
const SPEEDS = [56, 64, 50];
/** 泳ぎ出す向き（度）。塊ごとにばらばらの方へ */
const ANGLES = [-58, 205, 128];

type Rect = { left: number; top: number; right: number; bottom: number };

/** 動画の器の範囲（GAP 込み）。無ければ null */
function playerRect(): Rect | null {
  const player = document.getElementById("hi-tension-player")?.parentElement;
  if (!player) return null;
  const r = player.getBoundingClientRect();
  return { left: r.left - GAP, top: r.top - GAP, right: r.right + GAP, bottom: r.bottom + GAP };
}

/**
 * 塊を動画の器の外へ出す。上下左右のうち、画面からはみ出さずに済む向きの中で一番近い所へ動かす。
 * 動画の横のすき間が塊より狭い時は、上か下へ出る（横に押し込まない）。
 */
function pushOutOfPlayer(s: { x: number; y: number; w: number; h: number }, p: Rect, W: number, H: number) {
  if (s.x + s.w <= p.left || s.x >= p.right || s.y + s.h <= p.top || s.y >= p.bottom) return false;
  const cands = [
    { x: s.x, y: p.bottom },
    { x: s.x, y: p.top - s.h },
    { x: p.left - s.w, y: s.y },
    { x: p.right, y: s.y },
  ].filter((c) => c.x >= EDGE && c.y >= EDGE && c.x + s.w <= W - EDGE && c.y + s.h <= H - EDGE);
  if (cands.length === 0) return false;
  cands.sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y));
  s.x = cands[0].x;
  s.y = cands[0].y;
  return true;
}

function obstacles(root: HTMLElement): Rect[] {
  const list: Rect[] = [];
  const player = document.getElementById("hi-tension-player")?.parentElement;
  if (player) {
    const r = player.getBoundingClientRect();
    list.push({ left: r.left - GAP, top: r.top - GAP, right: r.right + GAP, bottom: r.bottom + GAP });
  }
  void root;
  const add = (r: DOMRect, pad: number) => {
    if (r.width === 0 || r.height === 0) return;
    list.push({ left: r.left - pad, top: r.top - pad, right: r.right + pad, bottom: r.bottom + pad });
  };
  // 読みやすさのため、リンクと小さなボタンの上も避ける。色の丸（ダイヤル）は避けない：
  // 細い画面では丸の左右のすき間が歌詞より狭く、避けると丸の下に閉じ込められるため。
  // 歌詞は押す操作を受けないので、上を通っても丸はそのまま押せる。題や問いかけの文字の上も通り過ぎてよい。
  document.body.querySelectorAll("a, button").forEach((el) => {
    if (el.querySelector(".hi-color-circle") || el.classList.contains("hi-color-circle")) return;
    if ((el as HTMLElement).getAttribute("aria-label") === "主役の色") return;
    add((el as HTMLElement).getBoundingClientRect(), 4);
  });
  return list;
}

export default function RoamingLyrics({ chunks }: { chunks: string[] }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const els = itemRefs.current.filter((e): e is HTMLSpanElement => e != null);
    // 出発点は、入口の決まった場所に置いた（見えない）塊の位置。見つからなければ画面の下の方から。
    const state = els.map((el, i) => {
      const anchor = [...document.querySelectorAll<HTMLElement>(`[data-hi-lyric-chunk="${i}"]`)].find(
        (a) => a.offsetParent !== null,
      );
      const ar = anchor?.getBoundingClientRect();
      const rad = (ANGLES[i % ANGLES.length] * Math.PI) / 180;
      const sp = SPEEDS[i % SPEEDS.length];
      return {
        el,
        x: ar ? ar.left : window.innerWidth / 2 - el.offsetWidth / 2,
        y: ar ? ar.top : window.innerHeight * 0.7,
        vx: Math.cos(rad) * sp,
        vy: Math.sin(rad) * sp,
        w: el.offsetWidth,
        h: el.offsetHeight,
        phase: i * 1.7,
      };
    });

    let obs = obstacles(root);
    let pr = playerRect();
    let lastObs = 0;
    let last = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (now - lastObs > 400) { obs = obstacles(root); pr = playerRect(); lastObs = now; }
      const W = window.innerWidth;
      const H = window.innerHeight;
      for (const s of state) {
        s.w = s.el.offsetWidth;
        s.h = s.el.offsetHeight;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        // 画面の端で跳ね返る
        if (s.x < EDGE) { s.x = EDGE; s.vx = Math.abs(s.vx); }
        if (s.x + s.w > W - EDGE) { s.x = Math.max(EDGE, W - EDGE - s.w); s.vx = -Math.abs(s.vx); }
        if (s.y < EDGE) { s.y = EDGE; s.vy = Math.abs(s.vy); }
        if (s.y + s.h > H - EDGE) { s.y = Math.max(EDGE, H - EDGE - s.h); s.vy = -Math.abs(s.vy); }
        // 動画の器・リンク・ボタンに入ったら、浅い方の向きへ押し出して跳ね返る
        for (const o of obs) {
          const ox = Math.min(s.x + s.w - o.left, o.right - s.x);
          const oy = Math.min(s.y + s.h - o.top, o.bottom - s.y);
          if (ox <= 0 || oy <= 0) continue;
          if (ox < oy) {
            if (s.x + s.w / 2 < (o.left + o.right) / 2) { s.x -= ox; s.vx = -Math.abs(s.vx); }
            else { s.x += ox; s.vx = Math.abs(s.vx); }
          } else {
            if (s.y + s.h / 2 < (o.top + o.bottom) / 2) { s.y -= oy; s.vy = -Math.abs(s.vy); }
            else { s.y += oy; s.vy = Math.abs(s.vy); }
          }
        }
        // ほかの塊とぶつかったら、浅い方の向きに押し離して速さを入れ替える（重なって読めなくならないように）
        for (const t of state) {
          if (t === s) continue;
          const ox = Math.min(s.x + s.w - t.x, t.x + t.w - s.x);
          const oy = Math.min(s.y + s.h - t.y, t.y + t.h - s.y);
          if (ox <= 0 || oy <= 0) continue;
          if (ox < oy) {
            const dir = s.x < t.x ? -1 : 1;
            s.x += (dir * ox) / 2; t.x -= (dir * ox) / 2;
            const v = s.vx; s.vx = t.vx; t.vx = v;
            if (Math.sign(s.vx) !== dir) s.vx = dir * Math.abs(s.vx);
          } else {
            const dir = s.y < t.y ? -1 : 1;
            s.y += (dir * oy) / 2; t.y -= (dir * oy) / 2;
            const v = s.vy; s.vy = t.vy; t.vy = v;
            if (Math.sign(s.vy) !== dir) s.vy = dir * Math.abs(s.vy);
          }
        }
      }
      // 塊どうしで押し合った結果、画面の端から出た物を内側へ戻してから描く
      for (const s of state) {
        s.x = Math.min(Math.max(s.x, EDGE), Math.max(EDGE, W - EDGE - s.w));
        s.y = Math.min(Math.max(s.y, EDGE), Math.max(EDGE, H - EDGE - s.h));
        // 最後に必ず動画の器の外へ（決まり: 埋め込みプレーヤーの前に物を出さない）。押し出したら向きも外向きにする
        if (pr && pushOutOfPlayer(s, pr, W, H)) {
          if (s.y >= pr.bottom) s.vy = Math.abs(s.vy);
          else if (s.y + s.h <= pr.top) s.vy = -Math.abs(s.vy);
          else if (s.x + s.w <= pr.left) s.vx = -Math.abs(s.vx);
          else s.vx = Math.abs(s.vx);
        }
        const tilt = Math.sin(now / 900 + s.phase) * 4;
        s.el.style.transform = `translate(${s.x}px, ${s.y}px) rotate(${tilt}deg)`;
        s.el.style.visibility = "visible";
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [chunks.join("\n")]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      // zIndex は入口の帯の中だけで効く（手の絵より前・動画の器より後ろ）
      style={{ position: "fixed", left: 0, top: 0, width: 0, height: 0, pointerEvents: "none", zIndex: 3 }}
    >
      {chunks.map((c, i) => (
        <span
          key={i}
          ref={(el) => { itemRefs.current[i] = el; }}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            whiteSpace: "nowrap",
            fontSize: "1.1rem",
            fontWeight: 800,
            color: "#f5f7fa",
            textShadow: "0 1px 6px rgba(0,0,0,0.55)",
            visibility: "hidden", // 最初の位置が決まるまで隠す
            willChange: "transform",
          }}
        >
          {c}
        </span>
      ))}
    </div>
  );
}
