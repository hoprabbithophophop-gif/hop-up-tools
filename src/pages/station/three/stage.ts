// 駅の3D舞台：背景1枚＋各置き場（data-3d）への描き込みを、1つの描画機で行う
import * as THREE from "three";
import { createBackdrop, type Backdrop } from "./backdrop";
import { Bag, PAL, makeEnvMap, type ElementInstance, type ElementType, type Shared } from "./common";
import { createTextureKit } from "./textures";
import { createGatesType } from "./gates";
import { createRabbitType } from "./rabbit";
import { createKioskType } from "./kiosk";
import { createTrainType } from "./train";
import { createBarrierType } from "./barrier";
import { createShopType } from "./shop";

export type Side = "front" | "back";

export interface StageApi {
  setSide(side: Side, opts: { animate: boolean; dir: "left" | "right" }): void;
  setReduced(r: boolean): void;
  dispose(): void;
}

const TYPE_FACTORIES: Record<string, (s: Shared) => ElementType> = {
  gates: createGatesType,
  rabbit: createRabbitType,
  kiosk: createKioskType,
  train: createTrainType,
  barrier: createBarrierType,
  shop: createShopType,
};

interface Entry {
  el: HTMLElement;
  kind: string;
  inst: ElementInstance;
  lastX: number | null;
}

const TURN_SEC = 0.64;

// 試験用：舞台ごとの描画機の使用量（ジオメトリ・テクスチャ数）を読む
const debugRenderers = new WeakMap<StageApi, THREE.WebGLRenderer>();
export function stageMemory(api: StageApi): { geometries: number; textures: number; programs: number } | null {
  const r = debugRenderers.get(api);
  if (!r) return null;
  return { geometries: r.info.memory.geometries, textures: r.info.memory.textures, programs: r.info.programs?.length ?? 0 };
}

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** 計算だけで描く仕組み（SwiftShader など）かどうか */
function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

export function createStationStage(
  canvas: HTMLCanvasElement,
  root: HTMLElement,
  opts: { reduced: boolean; side: Side },
): StageApi | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    if (!renderer.getContext()) return null;
  } catch {
    return null;
  }
  // 描く部品（GPU）を使わず計算だけで描く端末は、1コマに0.4秒ほどかかり画面が固まる。その時は立体をやめる
  if (isSoftwareRenderer(renderer.getContext())) {
    renderer.forceContextLoss();
    renderer.dispose();
    return null;
  }
  // 同じキャンバスで作り直した時に、前の描画機の上下反転設定が残らないように
  const resetPixelStore = () => {
    const gl = renderer.getContext();
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  };
  resetPixelStore();
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.autoClear = false;
  renderer.setClearColor(PAL.night, 1);

  // キャンバスは root の中で絶対配置し、毎フレーム画面の上端へずらす（スクロールと同じフレームで揃える）
  const cs = canvas.style;
  cs.position = "absolute";
  cs.top = "0";
  cs.left = "0";
  cs.zIndex = "0";
  cs.pointerEvents = "none";
  cs.display = "block";
  canvas.setAttribute("aria-hidden", "true");

  const bag = new Bag();
  const kit = createTextureKit();
  const env = makeEnvMap(renderer, bag);
  const shared: Shared = { kit, env };
  let backdrop: Backdrop = createBackdrop(kit, env);

  const types = new Map<string, ElementType>();
  const byEl = new WeakMap<HTMLElement, Entry>();
  const live = new Set<Entry>();

  let reduced = opts.reduced;
  let yaw = opts.side === "back" ? Math.PI : 0;
  let targetYaw = yaw; // 回し終えた時の向き（回すたびに ±π 足していく）
  let tween: { from: number; to: number; start: number } | null = null;

  let width = 0;
  let height = 0;
  let raf = 0;
  let last = performance.now();
  let elapsed = 0;
  let disposed = false;
  let lastSig = "";

  function getType(kind: string): ElementType | null {
    let t = types.get(kind);
    if (!t) {
      const f = TYPE_FACTORIES[kind];
      if (!f) return null;
      t = f(shared);
      types.set(kind, t);
    }
    return t;
  }

  function dropEntry(e: Entry) {
    e.inst.dispose();
    live.delete(e);
    byEl.delete(e.el);
  }

  function entryFor(el: HTMLElement, kind: string): Entry | null {
    let e = byEl.get(el);
    if (e && e.kind !== kind) {
      dropEntry(e);
      e = undefined;
    }
    if (!e) {
      const t = getType(kind);
      if (!t) return null;
      const inst = t.create(el);
      inst.scene.environment = env;
      e = { el, kind, inst, lastX: null };
      byEl.set(el, e);
      live.add(e);
    }
    return e;
  }

  function resize(): boolean {
    const w = Math.max(1, root.clientWidth);
    const h = Math.max(1, window.innerHeight);
    if (w === width && h === height) return false;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    cs.width = `${w}px`;
    cs.height = `${h}px`;
    return true;
  }

  const _rects: { e: Entry; r: DOMRect; clip: DOMRect | null }[] = [];

  function frame(now: number) {
    raf = 0;
    if (disposed) return;
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    elapsed += dt;
    const resized = resize();

    // ---- 読む（レイアウトを1回だけ確定させる） ----
    const rootRect = root.getBoundingClientRect();
    const scrollY = window.scrollY;
    _rects.length = 0;
    const els = root.querySelectorAll<HTMLElement>("[data-3d]");
    let sig = `${width}x${height}|${scrollY}|${yaw}`;
    for (const el of els) {
      const kind = el.dataset["3d"] ?? "";
      if (el.closest("[hidden]")) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.bottom < 0 || r.top > height || r.right < rootRect.left || r.left > rootRect.left + width) continue;
      const clipEl = el.parentElement?.closest<HTMLElement>("[data-3d-clip]") ?? null;
      const clip = clipEl ? clipEl.getBoundingClientRect() : null;
      const e = entryFor(el, kind);
      if (!e) continue;
      _rects.push({ e, r, clip });
      sig += `|${kind}${r.left.toFixed(1)},${r.top.toFixed(1)},${r.width.toFixed(1)},${r.height.toFixed(1)}`;
      sig += `${el.dataset.facing ?? ""}${el.dataset.walking ?? ""}${el.dataset.glow ?? ""}${el.dataset.hover ?? ""}${el.dataset.color ?? ""}`;
    }
    // 外れた要素の後片付け
    for (const e of live) if (!e.el.isConnected) dropEntry(e);

    // ---- 書く：キャンバスを画面の上端に合わせる ----
    cs.transform = `translate3d(0, ${-rootRect.top}px, 0)`;

    // 向きの切り替え
    if (tween) {
      const k = Math.min(1, (now - tween.start) / (TURN_SEC * 1000));
      yaw = tween.from + (tween.to - tween.from) * easeInOutCubic(k);
      if (k >= 1) {
        // 回し終えたら 0 か π に揃える
        targetYaw = yaw = Math.cos(tween.to) < 0 ? Math.PI : 0;
        tween = null;
      }
    }

    // 動きを減らす設定では、変化があった時だけ描き直す
    const animating = !reduced || tween !== null;
    if (!animating && !resized && sig === lastSig) {
      schedule();
      return;
    }
    lastSig = sig;

    // ---- 背景 ----
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    renderer.clear(true, true, true);
    backdrop.update({ dt, t: elapsed, scrollY, yaw, aspect: width / height, reduced });
    renderer.render(backdrop.scene, backdrop.camera);

    // ---- 各要素 ----
    renderer.setScissorTest(true);
    for (const { e, r, clip } of _rects) {
      const x = r.left - rootRect.left;
      const y = height - r.bottom;
      // はさみ（切り抜き）は要素の枠と親の枠の重なり。描画域は要素の枠のまま（滑り込みを潰さない）
      let sx0 = x;
      let sy0 = r.top;
      let sx1 = x + r.width;
      let sy1 = r.bottom;
      if (clip) {
        sx0 = Math.max(sx0, clip.left - rootRect.left);
        sx1 = Math.min(sx1, clip.right - rootRect.left);
        sy0 = Math.max(sy0, clip.top);
        sy1 = Math.min(sy1, clip.bottom);
      }
      sx0 = Math.max(0, sx0);
      sy0 = Math.max(0, sy0);
      sx1 = Math.min(width, sx1);
      sy1 = Math.min(height, sy1);
      if (sx1 - sx0 < 1 || sy1 - sy0 < 1) {
        e.lastX = r.left;
        continue;
      }
      // スクロールで少し回り込む：要素が画面の下→上へ動くにつれて
      const cy = (r.top + r.height / 2) / height; // 0=上 1=下
      const k = Math.min(1, Math.max(-1, (cy - 0.5) * 2));
      e.inst.update({
        dt,
        t: elapsed,
        el: e.el,
        w: r.width,
        h: r.height,
        x: r.left,
        reduced,
        orbitYaw: THREE.MathUtils.degToRad(8) * k,
        orbitPitch: THREE.MathUtils.degToRad(-3) * k,
      });
      e.lastX = r.left;
      renderer.setViewport(x, y, r.width, r.height);
      renderer.setScissor(sx0, height - sy1, sx1 - sx0, sy1 - sy0);
      renderer.clearDepth();
      renderer.render(e.inst.scene, e.inst.camera);
    }
    renderer.setScissorTest(false);
    schedule();
  }

  function schedule() {
    if (!raf && !disposed && !document.hidden) raf = requestAnimationFrame(frame);
  }

  function onVis() {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    } else {
      last = performance.now();
      schedule();
    }
  }
  document.addEventListener("visibilitychange", onVis);

  // 文脈の喪失（端末のメモリ不足など）：戻ったら背景を作り直す
  function onLost(ev: Event) {
    ev.preventDefault();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  function onRestored() {
    backdrop.dispose();
    backdrop = createBackdrop(kit, env);
    lastSig = "";
    schedule();
  }
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  resize();
  schedule();

  const api: StageApi = {
    setSide(side, o) {
      const cur: Side = Math.cos(targetYaw) < 0 ? "back" : "front";
      if (!o.animate || reduced) {
        tween = null;
        targetYaw = yaw = side === "back" ? Math.PI : 0;
        lastSig = "";
        schedule();
        return;
      }
      if (cur === side) return;
      // 左へスワイプ＝景色が左へ流れる＝カメラは右へ回る（yaw を減らす）
      const to = targetYaw + (o.dir === "left" ? -Math.PI : Math.PI);
      tween = { from: yaw, to, start: performance.now() };
      targetYaw = to;
      schedule();
    },
    setReduced(r) {
      reduced = r;
      if (r && tween) {
        targetYaw = yaw = Math.cos(tween.to) < 0 ? Math.PI : 0;
        tween = null;
      }
      lastSig = "";
      schedule();
    },
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      for (const e of [...live]) dropEntry(e);
      for (const t of types.values()) t.dispose();
      types.clear();
      backdrop.dispose();
      kit.dispose();
      bag.dispose();
      renderer.dispose();
      resetPixelStore();
    },
  };
  debugRenderers.set(api, renderer);
  return api;
}
