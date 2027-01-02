// 駅の3D舞台：背景1枚＋各置き場（data-3d）への描き込みを、1つの描画機で行う
import * as THREE from "three";
import { createBackdrop, type Backdrop } from "./backdrop";
import { Bag, PAL, makeEnvMap, type ElementInstance, type ElementType, type Shared, type WarpSpec } from "./common";
import { createTextureKit, createTextureKitSliced, type TextureKit } from "./textures";
import { createGatesType } from "./gates";
import { createRabbitType } from "./rabbit";
import { createKioskType } from "./kiosk";
import { createTrainType } from "./train";
import { createBarrierType } from "./barrier";
import { createShopType } from "./shop";
import { createHeroBackType, createHeroFrontType } from "./hero";
import { createMiseBackType } from "./mise";
import { SOFTWARE_RENDERER } from "./probe";

export type Side = "front" | "back";

export type Quality = "high" | "low";

export interface StageApi {
  setSide(side: Side, opts: { animate: boolean; dir: "left" | "right" }): void;
  setReduced(r: boolean): void;
  // 画質の段：low は画素を1倍にし、塵・スクロールの回り込みを止め、背景は変化した時だけ描き直す
  setQuality(q: Quality): void;
  // true の間だけ、札（HTML）の置き場所をこの舞台が書く。平面の絵を出している間は false（札は平面の絵が置く）
  setPresent(on: boolean): void;
  // release=true で描画の文脈も手放す（キャンバスを捨てる時。同じキャンバスで作り直す時は false）
  dispose(release?: boolean): void;
}

export interface StageOptions {
  reduced: boolean;
  side: Side;
  quality?: Quality;
  antialias?: boolean;
  // 文脈が失われて3秒以内に戻らなかった時
  onUnavailable?: () => void;
  // true: すぐには描かず、描き方の部品（シェーダー）と模様の準備を、画面を止めない小分けで先に済ませる。
  // 済んで2コマ描いたら onReady を呼ぶ（それまでは平面の絵が上に出ている。札も平面の絵が置く）
  deferred?: boolean;
  onReady?: () => void;
  // 先に作って確かめた描画の文脈（probe.ts）。あればそれを使う
  context?: WebGL2RenderingContext;
}

const TYPE_FACTORIES: Record<string, (s: Shared) => ElementType> = {
  gates: createGatesType,
  rabbit: createRabbitType,
  kiosk: createKioskType,
  train: createTrainType,
  barrier: createBarrierType,
  shop: createShopType,
  "hero-front": createHeroFrontType,
  "hero-back": createHeroBackType,
  "mise-back": createMiseBackType,
};

interface Entry {
  el: HTMLElement;
  kind: string;
  inst: ElementInstance;
  lastX: number | null;
  // 軽い段で、画面いっぱいの場面を写し取って使い回す
  snap?: { tex: THREE.FramebufferTexture | null; key: string; stable: number; valid: boolean };
  // ?an=4: 曲げる前の絵を描く別の紙
  warpRT?: THREE.WebGLRenderTarget;
}

// ?an=4 の曲げの描き方: 画面の点ごとに、別の紙の上の拾う点を src/pages/station/miage.ts の invWarp と同じ式で求める。
// 別の紙には色の変換（トーンマッピングと sRGB）が掛からないので、貼る時にここで掛ける
const WARP_FRAG = `
uniform sampler2D map;
uniform float A;
uniform vec2 fs;
uniform vec2 fo;
uniform float mag;
uniform float floorE;
varying vec2 vUv;
float toEdge(vec2 p, vec2 d) {
  float tx = d.x > 1e-6 ? (A - p.x) / d.x : (d.x < -1e-6 ? (-A - p.x) / d.x : 1e9);
  float ty = d.y > 1e-6 ? (1.0 - p.y) / d.y : (d.y < -1e-6 ? (-1.0 - p.y) / d.y : 1e9);
  return max(1e-6, min(tx, ty));
}
void main() {
  vec2 q = vec2((vUv.x * 2.0 - 1.0) * A, vUv.y * 2.0 - 1.0);
  vec2 e = q - fo;
  float rr = length(e);
  vec2 s = fs;
  if (rr > 1e-6) {
    vec2 d = e / rr;
    float ds = toEdge(fs, d);
    float dd = toEdge(fo, d);
    // ../miage.ts の curveOf と invCurve と同じ式
    float g0 = mag * ds / dd;
    float ee = min(floorE, 0.9 * g0);
    float kp1 = max(1e-3, (g0 - ee) / (1.0 - ee));
    float k = kp1 - 1.0;
    float g = rr / dd;
    float x;
    if (g > 1.0) x = 1.0 + (g - 1.0) / (ee + (1.0 - ee) / kp1);
    else {
      float a = ee * k;
      float b = ee + (1.0 - ee) * kp1 - g * k;
      x = 2.0 * g / (b + sqrt(max(0.0, b * b + 4.0 * a * g)));
    }
    s = fs + d * x * ds;
  }
  gl_FragColor = vec4(texture2D(map, vec2((s.x / A + 1.0) * 0.5, (s.y + 1.0) * 0.5)).rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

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
  return SOFTWARE_RENDERER.test(name);
}

export function createStationStage(
  canvas: HTMLCanvasElement,
  root: HTMLElement,
  opts: StageOptions,
): StageApi | null {
  let renderer: THREE.WebGLRenderer;
  try {
    // alpha: 軽い段で描画面を写し取る時、写し先（RGBA）と形式をそろえるため。消す色は不透明なので見た目は変わらない
    renderer = new THREE.WebGLRenderer({ canvas, context: opts.context, antialias: opts.antialias ?? true, alpha: true, powerPreference: "high-performance" });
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
  renderer.setPixelRatio(opts.quality === "low" ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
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
  // 模様・映り込み・背景は、deferred の時は描く前の準備の中で小分けに作る（作るのに画面が止まるほど時間がかかるため）
  let kit: TextureKit | null = null;
  let env: THREE.Texture = null as unknown as THREE.Texture;
  let shared: Shared = null as unknown as Shared;
  let backdrop: Backdrop = null as unknown as Backdrop;
  const setupBase = (k: TextureKit) => {
    kit = k;
    env = makeEnvMap(renderer, bag);
    shared = { kit: k, env, getType: (t) => getType(t) };
  };
  if (!opts.deferred) {
    setupBase(createTextureKit());
    backdrop = createBackdrop(kit!, env);
  }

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
  let quality: Quality = opts.quality ?? "high";
  let lost = false;
  // 最初の1画面の場面は、前側を描いた後の手の空いた時に、まだ映っていない物（振り向いた先の店など）の描き方も先に用意しておく。
  // 用意していないと、初めて振り向いた瞬間に準備が重なって画面が止まる（パソコンの幅で 0.5 秒止まったのを測った）
  let warmed = new WeakSet<THREE.Object3D>();
  // 下ごしらえの予約（止める時・文脈を失った時に取り消す）
  const warmJobs: { id: number; idle: boolean }[] = [];
  const cancelWarm = () => {
    for (const j of warmJobs.splice(0)) {
      if (j.idle && "cancelIdleCallback" in window) cancelIdleCallback(j.id);
      else window.clearTimeout(j.id);
    }
  };
  let lostTimer = 0;
  // 描く前の準備の段（deferred の時だけ "prep" から始まる）。"prep" の間は描かない
  let phase: "prep" | "live" = opts.deferred ? "prep" : "live";
  let present = !opts.deferred;
  let liveFrames = 0;
  let readySent = false;
  let lateWarmQueued = false;
  const maxRatio =() => (quality === "low" ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));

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
    e.snap?.tex?.dispose();
    e.warpRT?.dispose();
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
      if (inst.under) inst.under.scene.environment = env;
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

  const _rects: { e: Entry; r: DOMRect; clip: DOMRect | null; ds: string }[] = [];

  // 軽い段の背景：描いた絵を写し取っておき、スクロール・向き・大きさが変わった時だけ描き直す（毎コマは1枚貼るだけ）
  let backTex: THREE.FramebufferTexture | null = null;
  let backSig = ""; // 直近のコマの背景の条件
  let backValid = false; // 写した絵が今の条件のものか
  let backStable = 0; // 条件が変わらず続いたコマ数（スクロール中は写さず普通に描く）
  const _buf = new THREE.Vector2();
  const _pos = new THREE.Vector2();
  // 写した絵は色の変換済みなので、そのまま貼る（変換を2度かけない）
  const blitMat = bag.add(
    new THREE.ShaderMaterial({
      uniforms: { map: { value: null } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: "uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb, 1.0); }",
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const blitScene = new THREE.Scene();
  blitScene.add(new THREE.Mesh(bag.add(new THREE.PlaneGeometry(2, 2)), blitMat));
  const blitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // ?an=4 の曲げて貼る描き方（ElementInstance.warp がある時だけ使う）
  const warpMat = bag.add(
    new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, A: { value: 1 }, fs: { value: new THREE.Vector2() }, fo: { value: new THREE.Vector2() }, mag: { value: 1 }, floorE: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: WARP_FRAG,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const warpScene = new THREE.Scene();
  warpScene.add(new THREE.Mesh(bag.add(new THREE.PlaneGeometry(2, 2)), warpMat));
  /** 場面を別の紙に描いてから、曲げて描画域に貼る。描画域とはさみは呼ぶ側と同じ値を受け取って戻す */
  function renderWarped(e: Entry, ws: WarpSpec, vp: [number, number, number, number], sc: [number, number, number, number]) {
    const pr = renderer.getPixelRatio();
    const tw = Math.max(1, Math.round(vp[2] * pr * ws.scale));
    const th = Math.max(1, Math.round(vp[3] * pr * ws.scale));
    let rt = e.warpRT;
    if (!rt) {
      // 明るい灯の色を、色の変換の前の幅のまま持つ（半精度の小数）
      rt = e.warpRT = new THREE.WebGLRenderTarget(tw, th, { type: THREE.HalfFloatType, depthBuffer: true });
    } else if (rt.width !== tw || rt.height !== th) rt.setSize(tw, th);
    renderer.setScissorTest(false);
    renderer.setRenderTarget(rt);
    renderer.clear(true, true, true);
    renderer.render(e.inst.scene, e.inst.camera);
    renderer.setRenderTarget(null);
    renderer.setViewport(vp[0], vp[1], vp[2], vp[3]);
    renderer.setScissor(sc[0], sc[1], sc[2], sc[3]);
    renderer.setScissorTest(true);
    const u = warpMat.uniforms;
    u.map.value = rt.texture;
    u.A.value = ws.A;
    (u.fs.value as THREE.Vector2).set(ws.fs[0], ws.fs[1]);
    (u.fo.value as THREE.Vector2).set(ws.fo[0], ws.fo[1]);
    u.mag.value = ws.mag;
    u.floorE.value = ws.floorE;
    renderer.render(warpScene, blitCam);
  }
  function dropBackTex(contextGone = false) {
    // 文脈が失われた後は、もう無い文脈の物を消そうとしないよう参照だけ外す
    if (!contextGone) backTex?.dispose();
    backTex = null;
    backSig = "";
    backValid = false;
    for (const e of live) {
      if (!contextGone) e.warpRT?.dispose();
      e.warpRT = undefined;
      if (!e.snap) continue;
      if (!contextGone) e.snap.tex?.dispose();
      e.snap = undefined;
    }
  }

  // 今の画面で描く置き場所（data-3d）を並べる。場面はまだ作らない
  function targets(rootRect: DOMRect) {
    const out: { el: HTMLElement; kind: string; r: DOMRect; clip: DOMRect | null; offR: boolean }[] = [];
    const off = (q: DOMRect) => q.bottom < 0 || q.top > height || q.right < rootRect.left || q.left > rootRect.left + width;
    for (const el of root.querySelectorAll<HTMLElement>("[data-3d]")) {
      const kind = el.dataset["3d"] ?? "";
      // 隠れている面の物・振り向きの間だけ消す物（文字の層の中の案内端末とうさぎ）は描かない
      if (el.closest("[hidden], [data-3d-off]")) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const clipEl = el.parentElement?.closest<HTMLElement>("[data-3d-clip]") ?? null;
      const clip = clipEl ? clipEl.getBoundingClientRect() : null;
      // 線路のように親の枠いっぱいに描く物は、本体が画面の外でも親が見えていれば描く
      if (off(r) && (!clip || off(clip) || kind !== "train")) continue;
      out.push({ el, kind, r, clip, offR: off(r) });
    }
    return out;
  }

  // dry: 描かずに、場面を動かす（札の位置・カメラ）だけ。描く前の準備で使う
  function frame(now: number, dry = false) {
    raf = 0;
    if (disposed) return;
    if (phase === "prep" && !dry) return;
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    elapsed += dt;
    const resized = resize();

    // ---- 読む（レイアウトを1回だけ確定させる） ----
    const rootRect = root.getBoundingClientRect();
    const scrollY = window.scrollY;
    _rects.length = 0;
    let sig = `${width}x${height}|${scrollY}|${yaw}`;
    for (const { el, kind, r, clip, offR } of targets(rootRect)) {
      const e = entryFor(el, kind);
      if (!e) continue;
      if (e.inst.viewport !== "clip" && offR) continue;
      let ds = "";
      for (const k in el.dataset) ds += `${k}=${el.dataset[k]};`;
      _rects.push({ e, r, clip, ds });
      sig += `|${kind}${r.left.toFixed(1)},${r.top.toFixed(1)},${r.width.toFixed(1)},${r.height.toFixed(1)}${ds}`;
    }
    // 玄関の場面を先に描く（うさぎや案内端末をその上に描くため）
    _rects.sort((a, b) => (a.e.inst.layer === "hero" ? 0 : 1) - (b.e.inst.layer === "hero" ? 0 : 1));
    // 玄関の場面が画面を覆っている間は、背景を描かない
    const heroCovers = _rects.some(
      ({ e, r }) =>
        e.inst.layer === "hero" && r.top <= 0.5 && r.bottom >= height - 0.5 && r.left <= rootRect.left + 0.5 && r.right >= rootRect.left + width - 0.5,
    );
    // 前と後ろの玄関の場面が両方置かれている時（振り向きの途中・その前後の1コマ）は、今向いている側の1枚だけを描く。
    // 振り向きの途中はどちらの面も同じ1つのカメラ（表と裏の間）で描くので、どちらを描いても同じ絵になる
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

    const heroSides = new Set(_rects.filter(({ e }) => e.inst.heroSide).map(({ e }) => e.inst.heroSide));
    const drawSide: Side = Math.cos(yaw) < 0 ? "back" : "front";
    const pickHero = heroSides.size > 1;
    const turnInfo = tween ? { yaw } : null;

    // 動きを減らす設定では、変化があった時だけ描き直す
    const animating = !reduced || tween !== null;
    // （準備の後に知らせるまでは、変化が無くても描く。描いたコマを数えて知らせるため）
    if (!dry && !animating && !resized && sig === lastSig && (readySent || !opts.deferred)) {
      schedule();
      return;
    }
    lastSig = sig;

    // ---- 背景 ----
    if (dry) {
      // 描く前の準備：札の位置とカメラだけ動かす（描かない）
      for (const { e, r, clip } of _rects) {
        const full = e.inst.viewport === "clip" && clip ? clip : null;
        e.inst.update({
          dt: 0,
          t: elapsed,
          el: e.el,
          w: r.width,
          h: r.height,
          x: r.left,
          reduced,
          orbitYaw: 0,
          orbitPitch: 0,
          ext: full ? { l: r.left - full.left, r: full.right - r.right, t: r.top - full.top, b: full.bottom - r.bottom } : null,
          lite: quality === "low",
          turn: e.inst.layer === "hero" ? turnInfo : null,
          place: false,
        });
      }
      lastSig = "";
      return;
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    renderer.clear(true, true, true);
    if (heroCovers) {
      backSig = "";
      backValid = false;
    } else if (quality === "low") {
      const bsig = `${width}x${height}|${scrollY}|${yaw}`;
      renderer.getDrawingBufferSize(_buf);
      if (backTex && (backTex.image.width !== _buf.x || backTex.image.height !== _buf.y)) dropBackTex();
      if (bsig !== backSig) {
        backSig = bsig;
        backValid = false;
        backStable = 0;
      } else {
        backStable++;
      }
      if (backValid && backTex) {
        renderer.render(blitScene, blitCam);
      } else {
        backdrop.update({ dt, t: elapsed, scrollY, yaw, aspect: width / height, reduced, lite: true });
        renderer.render(backdrop.scene, backdrop.camera);
        // 止まって2コマ続いたら写し取る（動いている間は写す手間をかけない）
        if (backStable >= 2) {
          if (!backTex) {
            backTex = new THREE.FramebufferTexture(_buf.x, _buf.y);
            // 描画面（RGBA・色変換済み）と同じ形式で写す。色の変換はかけない
            blitMat.uniforms.map.value = backTex;
          }
          renderer.copyFramebufferToTexture(backTex);
          backValid = true;
        }
      }
    } else {
      backdrop.update({ dt, t: elapsed, scrollY, yaw, aspect: width / height, reduced, lite: false });
      renderer.render(backdrop.scene, backdrop.camera);
    }

    // ---- 各要素 ----
    renderer.setScissorTest(true);
    for (const { e, r, clip, ds } of _rects) {
      // 親の枠いっぱいに描く種類は、描画域を親の枠にし、要素の位置は投影のずらしで合わせる
      const full = e.inst.viewport === "clip" && clip ? clip : null;
      const vr = full ?? r;
      const x = vr.left - rootRect.left;
      const y = height - vr.bottom;
      // はさみ（切り抜き）は要素の枠と親の枠の重なり。描画域は要素の枠のまま（滑り込みを潰さない）
      let sx0 = x;
      let sy0 = vr.top;
      let sx1 = x + vr.width;
      let sy1 = vr.bottom;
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
      // 描かない側の玄関の場面も、世界の置き方と札の位置のために動かしておく
      const skipHero = pickHero && !!e.inst.heroSide && e.inst.heroSide !== drawSide;
      // 軽い段の玄関の場面：止まっている間は写した絵を貼るだけ（振り向きの途中は毎コマ描く）
      const snapping = quality === "low" && e.inst.layer === "hero" && !tween && !skipHero;
      let px0 = 0;
      let py0 = 0;
      let pw = 0;
      let ph = 0;
      if (snapping) {
        px0 = Math.round(sx0);
        py0 = Math.round(height - sy1);
        pw = Math.round(sx1 - sx0);
        ph = Math.round(sy1 - sy0);
        const key = `${r.left},${r.top},${r.width},${r.height}|${px0},${py0},${pw},${ph}|${ds}`;
        const sn = (e.snap ??= { tex: null, key: "", stable: 0, valid: false });
        if (sn.key !== key) {
          sn.key = key;
          sn.valid = false;
          sn.stable = 0;
        } else sn.stable++;
        if (sn.valid && sn.tex) {
          // 軽い段は画素1倍なので、CSS の px と描画面の px が一致する
          renderer.setViewport(px0, py0, pw, ph);
          renderer.setScissor(px0, py0, pw, ph);
          blitMat.uniforms.map.value = sn.tex;
          renderer.render(blitScene, blitCam);
          blitMat.uniforms.map.value = backTex;
          e.lastX = r.left;
          continue;
        }
      }
      // スクロールで少し回り込む：要素が画面の下→上へ動くにつれて
      const cy = (r.top + r.height / 2) / height; // 0=上 1=下
      const k = quality === "low" ? 0 : Math.min(1, Math.max(-1, (cy - 0.5) * 2));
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
        ext: full ? { l: r.left - full.left, r: full.right - r.right, t: r.top - full.top, b: full.bottom - r.bottom } : null,
        lite: quality === "low",
        turn: e.inst.layer === "hero" ? turnInfo : null,
        place: present,
      });
      e.lastX = r.left;
      if (skipHero) continue;
      renderer.setViewport(x, y, vr.width, vr.height);
      renderer.setScissor(sx0, height - sy1, sx1 - sx0, sy1 - sy0);
      renderer.clearDepth();
      const under = e.inst.under;
      if (under) {
        renderer.render(under.scene, under.camera);
        renderer.clearDepth();
      }
      const ws = e.inst.warp?.() ?? null;
      if (ws) renderWarped(e, ws, [x, y, vr.width, vr.height], [sx0, height - sy1, sx1 - sx0, sy1 - sy0]);
      else renderer.render(e.inst.scene, e.inst.camera);
      if (snapping && e.snap && e.snap.stable >= 2 && pw > 0 && ph > 0) {
        const sn = e.snap;
        if (sn.tex && (sn.tex.image.width !== pw || sn.tex.image.height !== ph)) {
          sn.tex.dispose();
          sn.tex = null;
        }
        sn.tex ??= new THREE.FramebufferTexture(pw, ph);
        _pos.set(px0, py0);
        renderer.copyFramebufferToTexture(sn.tex, _pos);
        sn.valid = true;
      }
    }
    renderer.setScissorTest(false);
    liveFrames++;
    // 最初の1画面を描いた後の手の空いた時に、まだ用意していない場面（下へ送った時の背景・後から出た物）の描き方も先に用意しておく。
    // 用意していないと、初めて描く瞬間に準備が重なって画面が止まる（パソコンの幅で 0.5 秒止まったのを測った）
    if (!lateWarmQueued && liveFrames >= 2) {
      lateWarmQueued = true;
      const go = () => {
        const jobs: [THREE.Object3D, THREE.Camera][] = [];
        for (const e of live) {
          if (!warmed.has(e.inst.scene)) jobs.push([e.inst.scene, e.inst.camera]);
          if (e.inst.under && !warmed.has(e.inst.under.scene)) jobs.push([e.inst.under.scene, e.inst.under.camera]);
        }
        if (!warmed.has(backdrop.scene)) jobs.push([backdrop.scene, backdrop.camera]);
        void warmScenes(jobs).then(warmHidden);
      };
      if ("requestIdleCallback" in window) warmJobs.push({ id: requestIdleCallback(go, { timeout: 2000 }), idle: true });
      else warmJobs.push({ id: globalThis.setTimeout(go, 600) as unknown as number, idle: false });
    }
    // 準備を済ませた後、2コマ描いて画面に出てから知らせる（平面の絵を外すと、もう描いてある立体が見える）
    if (!readySent && opts.deferred && liveFrames >= 3) {
      readySent = true;
      opts.onReady?.();
    }
    schedule();
  }

  function schedule() {
    if (!raf && !disposed && !lost && !document.hidden && phase === "live") raf = requestAnimationFrame(frame);
  }

  // ---- 描く前の準備（描き方の部品と模様を、画面を止めない小分けで用意する） ----
  // 1回にこれだけの時間を使ったら、いったん手を空けて、押す・送るなどの操作を先に通す
  const SLICE_MS = 8;
  const yieldTask = () =>
    new Promise<void>((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => resolve();
      ch.port2.postMessage(0);
    });
  const alive = () => !disposed && !lost;
  // 最後に画面へ触った時。隠れている面の下ごしらえは、触っている間と、触ってから CALM_MS の間は手を止める
  // （止めないと、電車を払い始めた所に重なって、払いの方が 0.4〜0.5 秒止まる。手元の遅い端末のまね、2027-01-02）
  const CALM_MS = 1000;
  const TOUCHES = ["pointerdown", "pointerup", "click", "wheel", "keydown", "touchmove"] as const;
  let touched = performance.now();
  const onTouch = () => {
    touched = performance.now();
  };
  for (const k of TOUCHES) window.addEventListener(k, onTouch, { capture: true, passive: true });
  const calm = async () => {
    while (alive() && performance.now() - touched < CALM_MS) await new Promise((r) => window.setTimeout(r, 150));
    return alive();
  };
  type ProgramLike = { isReady(): boolean; getUniforms(): unknown };

  /** 場面の中の描く物を、描き方が同じになる物は1つにまとめて並べる（材質・物の種類・形の持つ値の組で分かれる） */
  function drawables(sc: THREE.Object3D): THREE.Object3D[] {
    const seen = new Set<string>();
    const out: THREE.Object3D[] = [];
    sc.traverse((o) => {
      const any = o as THREE.Mesh & { isPoints?: boolean; isLine?: boolean; isSprite?: boolean; instanceColor?: unknown; morphTexture?: unknown };
      if (!(any.isMesh || any.isPoints || any.isLine || any.isSprite) || !any.material) return;
      const mats = Array.isArray(any.material) ? any.material : [any.material];
      const g = any.geometry as THREE.BufferGeometry | undefined;
      let attrs = "";
      if (g) {
        for (const k in g.attributes) attrs += `${k}${g.attributes[k].itemSize},`;
        attrs += "|" + Object.keys(g.morphAttributes).join(",");
      }
      const key = `${mats.map((m) => m.id).join(",")}|${o.type}|${any.instanceColor ? 1 : 0}${any.morphTexture ? 1 : 0}|${attrs}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(o);
    });
    return out;
  }

  /** 場面の描き方の部品を小分けで用意し、模様も先に送っておく。KHR_parallel_shader_compile がある所では、出来上がりを待つ間も手を止めない */
  async function warmScenes(jobs: [THREE.Object3D, THREE.Camera, THREE.Scene?][], more: THREE.Texture[] = [], quietly = false): Promise<boolean> {
    let t0 = performance.now();
    const breathe = async () => {
      if (quietly && performance.now() - touched < CALM_MS) {
        if (!(await calm())) return false;
        t0 = performance.now();
      }
      if (performance.now() - t0 < SLICE_MS) return alive();
      await yieldTask();
      t0 = performance.now();
      return alive();
    };
    const textures = new Set<THREE.Texture>(more);
    for (const [sc, cam, home] of jobs) {
      if (warmed.has(sc)) continue;
      warmed.add(sc);
      const target = home ?? (sc as THREE.Scene);
      for (const o of drawables(sc)) {
        if (!(await breathe())) return false;
        // 1つずつ用意する（光の数は元の場面のものを使う）
        const one = { traverse: (cb: (x: THREE.Object3D) => void) => cb(o), traverseVisible: () => {} } as unknown as THREE.Object3D;
        try {
          renderer.compile(one, cam, target);
        } catch {
          /* 準備は初めて描く時にもう一度走るので、ここで失敗しても見た目は変わらない */
        }
        const m = (o as THREE.Mesh).material;
        for (const mat of Array.isArray(m) ? m : [m]) {
          for (const v of Object.values(mat)) if (v instanceof THREE.Texture) textures.add(v);
          const u = (mat as THREE.ShaderMaterial).uniforms;
          if (u) for (const k in u) if (u[k]?.value instanceof THREE.Texture) textures.add(u[k].value);
        }
      }
      if (target.environment) textures.add(target.environment);
    }
    // 模様を描く部品へ送る（1枚ずつ）
    for (const t of textures) {
      if (!(await breathe())) return false;
      try {
        renderer.initTexture(t);
      } catch {
        /* 同上 */
      }
    }
    // 出来上がりを待つ。拡張がある所では、出来上がるまで待ってから中身を読む（止まらない）。
    // 拡張が無い所では、読むと出来上がるまで止まるので、1つ読むごとに手を空ける
    const parallel = renderer.extensions.has("KHR_parallel_shader_compile");
    const progs = (renderer.info.programs ?? []) as unknown as ProgramLike[];
    for (const p of [...progs]) {
      if (parallel) {
        while (!p.isReady()) {
          await new Promise((r) => window.setTimeout(r, 16));
          if (!alive()) return false;
          t0 = performance.now();
        }
      }
      try {
        p.getUniforms();
      } catch {
        /* 同上 */
      }
      if (!parallel) {
        await yieldTask();
        t0 = performance.now();
        if (!alive()) return false;
      } else if (!(await breathe())) return false;
    }
    return alive();
  }

  /** まだ見えていない面（振り向いた先のお店側）の場面を、手の空いた時に作って用意しておく。
   *  前は初めて振り向いた途中に作っていて、iPhone で 0.6 秒止まっていた（2027-01-02）。最初の1画面の後にだけ動く */
  async function warmHidden(ok: boolean) {
    if (!ok) return;
    // 平らな絵から立体へ替わる間（約 0.5 秒）は重ねない
    await new Promise((r) => window.setTimeout(r, 700));
    for (const el of root.querySelectorAll<HTMLElement>("[hidden] [data-3d]")) {
      if (!(await calm())) return;
      // 駅の世界を借りる面だけ（うさぎや案内端末は、見えた時に作っても止まらない）
      if (el.dataset["3d"] !== "mise-back" || byEl.has(el)) continue;
      const e = entryFor(el, "mise-back");
      await yieldTask();
      const got = alive() && live.has(e!) ? await e!.inst.ahead?.() : undefined;
      if (!got || !alive() || !live.has(e!)) continue;
      await warmScenes(got.objects.map((o) => [o, e!.inst.camera, e!.inst.scene]), got.textures, true);
    }
  }

  async function prepare() {
    // 1. 描く場面を1つずつ作る（間で手を空ける。作った直後の手の空いた時から始める）
    await yieldTask();
    if (!alive()) return;
    // 0. 模様・映り込み・背景を作る（模様は1枚ずつ、間で手を空ける）
    if (!kit) {
      const k = await createTextureKitSliced(async () => {
        await yieldTask();
        return alive();
      });
      if (!k) return;
      if (!alive()) {
        k.dispose();
        return;
      }
      setupBase(k);
      await yieldTask();
      if (!alive()) return;
    }
    if (!backdrop) {
      backdrop = createBackdrop(kit!, env);
      await yieldTask();
      if (!alive()) return;
    }
    resize();
    for (const t of targets(root.getBoundingClientRect())) {
      if (!alive()) return;
      entryFor(t.el, t.kind);
      await yieldTask();
    }
    if (!alive()) return;
    // 1b. お店側から開いた時（data-3d-ahead の印がある時だけ）は、隠れている電車側（景色・案内端末・うさぎ）も先に組み立てる。
    // 後から組み立てると灯りの数が増え、初めて前を向いた瞬間に全部の描き方を作り直して2〜3秒止まる
    const ahead = root.querySelector("[hidden] [data-3d-ahead]")?.closest("[hidden]");
    for (const el of ahead?.querySelectorAll<HTMLElement>("[data-3d]") ?? []) {
      const e = entryFor(el, el.dataset["3d"] ?? "");
      if (e?.inst.layer === "hero") e.inst.update({ dt: 0, t: elapsed, el, w: width, h: height, x: 0, reduced, orbitYaw: 0, orbitPitch: 0, ext: null, lite: quality === "low", turn: null, place: false });
      await yieldTask();
      if (!alive()) return;
    }
    // 2. 描かずに1コマ動かして、カメラと場面の中身を最初の1コマと同じ状態にする
    frame(performance.now(), true);
    await yieldTask();
    // 3. 描き方の部品と模様を用意する
    const jobs: [THREE.Object3D, THREE.Camera][] = [];
    for (const e of live) {
      jobs.push([e.inst.scene, e.inst.camera]);
      if (e.inst.under) jobs.push([e.inst.under.scene, e.inst.under.camera]);
    }
    if (!(await warmScenes(jobs))) return;
    // 4. 描き始める
    phase = "live";
    last = performance.now();
    lastSig = "";
    schedule();
  }

  function onVis() {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      // 隠れている間は戻るのを待つ時計を止める（別のアプリにいる間に失って、戻った時に戻る端末があるため）
      window.clearTimeout(lostTimer);
    } else {
      last = performance.now();
      if (lost) startLostTimer();
      schedule();
    }
  }
  function startLostTimer() {
    window.clearTimeout(lostTimer);
    lostTimer = window.setTimeout(() => {
      if (lost && !disposed) opts.onUnavailable?.();
    }, 3000);
  }
  document.addEventListener("visibilitychange", onVis);

  // 文脈の喪失（端末のメモリ不足など）：3秒以内に戻らなければ立体をやめる。
  // 戻ったら、中身が消える物（映り込みの下地）だけ作り直す。形・模様・材質は three.js が次の描画で積み直す
  // （古い物を捨てると、もう無い文脈の番号を消そうとして警告が出るので、背景は作り直さない）
  function onLost(ev: Event) {
    ev.preventDefault();
    lost = true;
    cancelWarm();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    window.clearTimeout(lostTimer);
    if (!document.hidden) startLostTimer();
  }
  function onRestored() {
    warmed = new WeakSet();
    // 準備の途中で失った時は、準備からやり直す
    const restartPrep = phase === "prep";
    lateWarmQueued = false;
    window.clearTimeout(lostTimer);
    lost = false;
    if (kit) {
      env = makeEnvMap(renderer, bag);
      shared.env = env;
    }
    if (backdrop) backdrop.scene.environment = env;
    dropBackTex(true);
    for (const e of live) {
      e.inst.scene.environment = env;
      if (e.inst.under) e.inst.under.scene.environment = env;
    }
    resetPixelStore();
    width = 0; // 大きさを設定し直す
    lastSig = "";
    last = performance.now();
    if (restartPrep) void prepare();
    schedule();
  }
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  resize();
  if (phase === "prep") void prepare();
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
    setQuality(q) {
      if (q === quality) return;
      quality = q;
      dropBackTex();
      renderer.setPixelRatio(maxRatio());
      width = 0;
      lastSig = "";
      schedule();
    },
    setPresent(on) {
      if (on === present) return;
      present = on;
      if (!on) return;
      // 平面の絵を外したのと同じコマで、札をこちらの置き場所へ移す（1コマでも平面の絵の位置のまま残らないように）
      for (const e of live) e.inst.place?.();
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
    dispose(release = false) {
      if (disposed) return;
      disposed = true;
      cancelWarm();
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(lostTimer);
      for (const k of TOUCHES) window.removeEventListener(k, onTouch, { capture: true });
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      for (const e of [...live]) dropEntry(e);
      for (const t of types.values()) t.dispose();
      types.clear();
      backdrop?.dispose();
      dropBackTex();
      kit?.dispose();
      bag.dispose();
      renderer.dispose();
      if (release && !lost) renderer.forceContextLoss();
      else resetPixelStore();
    },
  };
  debugRenderers.set(api, renderer);
  return api;
}

// ---- 画質の段 ----
// 落ち着いてから frames コマの間隔を測り、真ん中の値を返す（画面が隠れている間は待つ）
export function measureMedianFrame(frames = 40, isCancelled: () => boolean = () => false): Promise<number> {
  return new Promise((resolve) => {
    const gaps: number[] = [];
    let prev = 0;
    const tick = (t: number) => {
      if (isCancelled()) return resolve(0);
      if (prev) gaps.push(t - prev);
      prev = t;
      if (gaps.length < frames) {
        requestAnimationFrame(tick);
        return;
      }
      gaps.sort((a, b) => a - b);
      resolve(gaps[Math.floor(frames / 2)]);
    };
    requestAnimationFrame(tick);
  });
}

const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

export interface LadderHost {
  stage(): StageApi | null;
  reduced(): boolean;
  cancelled(): boolean;
  // 段2：滑らかにする処理（antialias）を外して、新しいキャンバスで作り直す。作れなければ null
  recreateWithoutAntialias(): Promise<StageApi | null>;
  // 最後の段：平面の絵へ
  fail(): void;
  log?(tier: number, medianMs: number): void;
}

/** 段0（そのまま）→ 段1（画素1倍・塵と回り込みなし）→ 段2（段1＋antialiasなし）→ 平面。
 *  各段で40コマの真ん中の値を測り、limit を超えた時だけ次へ進む。動きを減らす設定の時は測らない */
export async function runQualityLadder(h: LadderHost, o = { settle: 2000, frames: 40, limit: 50 }): Promise<number> {
  await wait(o.settle);
  for (let tier = 0; ; tier++) {
    if (h.cancelled() || !h.stage() || h.reduced()) return tier;
    const med = await measureMedianFrame(o.frames, h.cancelled);
    if (h.cancelled()) return tier;
    h.log?.(tier, med);
    if (med <= o.limit || h.reduced()) return tier;
    if (tier === 0) {
      h.stage()?.setQuality("low");
      await wait(800);
    } else if (tier === 1) {
      const s = await h.recreateWithoutAntialias();
      if (!s) {
        h.fail();
        return 3;
      }
      await wait(1200);
    } else {
      h.fail();
      return 3;
    }
  }
}
