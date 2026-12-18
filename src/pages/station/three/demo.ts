// 試験ページ：React なしで舞台を載せる
import { createStationStage, stageMemory, type StageApi } from "./stage";

const root = document.getElementById("root") as HTMLElement;
const canvas = document.getElementById("stage3d") as HTMLCanvasElement;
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
let stage: StageApi | null = createStationStage(canvas, root, { reduced, side });
if (!stage) document.body.insertAdjacentHTML("afterbegin", "<p>WebGL が使えません</p>");

declare global {
  interface Window {
    __stage: StageApi | null;
    __perf?: { avgMs: number; frames: number; renderer: string };
    __toggleSide: () => void;
    __mem: () => ReturnType<typeof stageMemory>;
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
  stage = createStationStage(canvas, root, { reduced, side });
  window.__stage = stage;
});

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
