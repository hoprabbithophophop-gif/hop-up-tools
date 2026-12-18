// 試験ページ：React なしで舞台を載せる
import { createStationStage, runQualityLadder, stageMemory, type StageApi, type StageOptions } from "./stage";

const root = document.getElementById("root") as HTMLElement;
let canvas = document.getElementById("stage3d") as HTMLCanvasElement;
const params = new URLSearchParams(location.search);
if (params.get("outline") === "1") root.classList.add("outline");
// ?bare=1 で背景だけ（中身の文字と置き場を外す）
if (params.get("bare") === "1") (document.querySelector(".page") as HTMLElement).style.visibility = "hidden";

// お店6軒
const shops: [string, string][] = [
  ["#6b1f2a", "動画の<br>待合室"],
  ["#1f4d3a", "切符の<br>窓口"],
  ["#2a3566", "時刻表"],
  ["#6b4a1f", "歌の<br>記録庫"],
  ["#3d2a5c", "遊びの<br>部屋"],
  ["#1f4f5c", "お知らせ"],
];
const shopsEl = document.getElementById("shops") as HTMLElement;
for (const [c, name] of shops) {
  const d = document.createElement("div");
  d.className = "shop";
  d.innerHTML = `<span class="shopArt" data-3d="shop" data-color="${c}"></span><span class="shopName">${name}</span>`;
  const art = d.querySelector(".shopArt") as HTMLElement;
  d.addEventListener("pointerenter", () => (art.dataset.hover = "true"));
  d.addEventListener("pointerleave", () => (art.dataset.hover = "false"));
  shopsEl.appendChild(d);
}

let reduced = params.get("reduced") === "1" || matchMedia("(prefers-reduced-motion: reduce)").matches;
let side: "front" | "back" = params.get("side") === "back" ? "back" : "front";
// 立体をやめた時（文脈が戻らない・段を下りきった）
const unavailable = () => {
  window.__unavailable = true;
  stage?.dispose(true);
  stage = null;
  window.__stage = null;
  canvas.style.display = "none";
  console.info("stage unavailable");
};
const make = (o: Partial<StageOptions> = {}) =>
  createStationStage(canvas, root, { reduced, side, onUnavailable: unavailable, ...o });
let stage: StageApi | null = make();
if (!stage) document.body.insertAdjacentHTML("afterbegin", "<p>WebGL が使えません</p>");

declare global {
  interface Window {
    __stage: StageApi | null;
    __perf?: { avgMs: number; frames: number; renderer: string };
    __toggleSide: () => void;
    __mem: () => ReturnType<typeof stageMemory>;
    __unavailable?: boolean;
    __ladder?: { tier: number; ms: number }[];
    __ladderEnd?: number;
    __loseContext: (restoreAfterMs: number | null) => boolean;
    __events: string[];
  }
}
window.__stage = stage;
window.__mem = () => (stage ? stageMemory(stage) : null);

const sideBtn = document.getElementById("side") as HTMLButtonElement;
window.__toggleSide = () => {
  const next = side === "front" ? "back" : "front";
  stage?.setSide(next, { animate: true, dir: next === "back" ? "left" : "right" });
  side = next;
  sideBtn.textContent = side === "front" ? "裏へ（出口側）" : "表へ（ホーム側）";
};
sideBtn.addEventListener("click", () => window.__toggleSide());
const redBtn = document.getElementById("reduce") as HTMLButtonElement;
redBtn.addEventListener("click", () => {
  reduced = !reduced;
  stage?.setReduced(reduced);
  redBtn.textContent = `動きを減らす: ${reduced ? "入" : "切"}`;
});
// 置き場を外して戻す（作り直しと後片付けの確認）
document.getElementById("readd")?.addEventListener("click", () => {
  const box = document.getElementById("barriers") as HTMLElement;
  const kids = [...box.children];
  kids.forEach((k) => k.remove());
  setTimeout(() => kids.forEach((k) => box.appendChild(k)), 300);
});
document.getElementById("recreate")?.addEventListener("click", () => {
  stage?.dispose();
  stage = make();
  window.__stage = stage;
});

// 文脈の喪失を起こす（restoreAfterMs が null なら戻さない）
window.__events = [];
const watchCanvas = (c: HTMLCanvasElement) => {
  c.addEventListener("webglcontextlost", () => window.__events.push(`lost ${Math.round(performance.now())}`));
  c.addEventListener("webglcontextrestored", () => window.__events.push(`restored ${Math.round(performance.now())}`));
};
watchCanvas(canvas);
window.__loseContext = (restoreAfterMs) => {
  const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGLRenderingContext | null;
  const ext = gl?.getExtension("WEBGL_lose_context");
  if (!ext) return false;
  ext.loseContext();
  if (restoreAfterMs !== null) setTimeout(() => ext.restoreContext(), restoreAfterMs);
  return true;
};

// ?ladder=1 で画質の段を試す（段2はキャンバスを取り替えて antialias を外す）
if (params.get("ladder") === "1" && stage) {
  window.__ladder = [];
  void runQualityLadder({
    stage: () => stage,
    reduced: () => reduced,
    cancelled: () => false,
    recreateWithoutAntialias: async () => {
      stage?.dispose(true);
      const fresh = canvas.cloneNode(false) as HTMLCanvasElement;
      fresh.removeAttribute("style");
      fresh.setAttribute("style", canvas.getAttribute("style") ?? "");
      canvas.replaceWith(fresh);
      canvas = fresh;
      watchCanvas(canvas);
      stage = make({ quality: "low", antialias: false });
      window.__stage = stage;
      return stage;
    },
    fail: unavailable,
    log: (tier, ms) => {
      window.__ladder?.push({ tier, ms });
      console.info(`ladder tier ${tier}: median ${ms.toFixed(1)}ms`);
    },
    // ?limit=25 のように境目を下げて、段の移り変わりを試せる（本番は 50）
  }, { settle: 2000, frames: 40, limit: Number(params.get("limit") ?? 50) }).then((end) => {
    window.__ladderEnd = end;
    console.info(`ladder ended on tier ${end}`);
  });
}

// 駅長うさぎを左右に歩かせる
const rabbit = document.getElementById("rabbit") as HTMLElement;
let rx = 0;
function walk() {
  const lane = rabbit.parentElement as HTMLElement;
  const maxX = lane.clientWidth - rabbit.clientWidth;
  const to = rx === 0 ? maxX : 0;
  rabbit.dataset.facing = to > rx ? "right" : "left";
  rabbit.dataset.walking = "true";
  rabbit.style.transform = `translateX(${to}px)`;
  rx = to;
  setTimeout(() => {
    rabbit.dataset.walking = "false";
    setTimeout(walk, 2200);
  }, 2400);
}
setTimeout(walk, 1200);

// 2番線の列車を出し入れ
const t2 = document.getElementById("train2") as HTMLElement;
setTimeout(function loop() {
  t2.classList.toggle("out");
  setTimeout(loop, 4200);
}, 800);

// 1フレームの時間を3秒測る
function measure() {
  const times: number[] = [];
  const start = performance.now();
  const tick = (t: number) => {
    times.push(t);
    if (t - start < 3000) requestAnimationFrame(tick);
    else {
      const d = times.slice(1).map((v, i) => v - times[i]);
      const avg = d.reduce((a, b) => a + b, 0) / Math.max(1, d.length);
      const gl = canvas.getContext("webgl2") as WebGL2RenderingContext | null;
      const ext = gl?.getExtension("WEBGL_debug_renderer_info");
      const renderer = gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "unknown";
      window.__perf = { avgMs: avg, frames: d.length, renderer };
      console.log(`frame avg ${avg.toFixed(2)}ms over ${d.length} frames (${renderer})`);
    }
  };
  requestAnimationFrame(tick);
}
setTimeout(measure, 1500);

// ---- 玄関（最初の1画面） ----
const heroFront = document.getElementById("heroFront") as HTMLElement;
const heroBack = document.getElementById("heroBack") as HTMLElement;
const setFlag = (k: "fcNew" | "youtubeNew", on: boolean) => {
  heroFront.dataset[k] = on ? "true" : "false";
};
if (params.get("fcnew") === "0") setFlag("fcNew", false);
if (params.get("ytnew") === "1") setFlag("youtubeNew", true);
const showBack = (back: boolean) => {
  heroFront.hidden = back;
  heroBack.hidden = !back;
};
if (params.get("back") === "1") showBack(true);
document.getElementById("flip")?.addEventListener("click", () => showBack(!heroBack.hidden ? false : true));
const fcBtn = document.getElementById("fcnew") as HTMLButtonElement;
fcBtn.addEventListener("click", () => {
  const on = heroFront.dataset.fcNew !== "true";
  setFlag("fcNew", on);
  fcBtn.textContent = `FC 新着: ${on ? "入" : "切"}`;
});
const ytBtn = document.getElementById("ytnew") as HTMLButtonElement;
ytBtn.addEventListener("click", () => {
  const on = heroFront.dataset.youtubeNew !== "true";
  setFlag("youtubeNew", on);
  ytBtn.textContent = `YouTube 新着: ${on ? "入" : "切"}`;
});
// 札の置き場所を点で見せる（確かめ用）
let debugOn = params.get("debug") === "1";
const dots = new Map<HTMLElement, HTMLElement>();
function drawDots() {
  for (const a of document.querySelectorAll<HTMLElement>("[data-3d-anchor]")) {
    let d = dots.get(a);
    if (!d) {
      d = document.createElement("span");
      d.className = "dot";
      a.parentElement?.appendChild(d);
      dots.set(a, d);
    }
    d.style.display = debugOn && a.style.left && a.dataset.visible === "true" ? "block" : "none";
    d.style.left = a.style.left;
    d.style.top = a.style.top;
  }
  requestAnimationFrame(drawDots);
}
requestAnimationFrame(drawDots);
const dbgBtn = document.getElementById("debug") as HTMLButtonElement;
dbgBtn.addEventListener("click", () => {
  debugOn = !debugOn;
  dbgBtn.textContent = `札の点: ${debugOn ? "入" : "切"}`;
});
declare global {
  interface Window {
    __hero: { showBack(b: boolean): void; setFlag(k: "fcNew" | "youtubeNew", on: boolean): void; debug(on: boolean): void };
  }
}
window.__hero = { showBack, setFlag, debug: (on) => (debugOn = on) };
