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
import { createHeroBackType, createHeroFrontType } from "./hero";

export type Side = "front" | "back";

export type Quality = "high" | "low";

export interface StageApi {
  setSide(side: Side, opts: { animate: boolean; dir: "left" | "right" }): void;
  setReduced(r: boolean): void;
  // 画質の段：low は画素を1倍にし、塵・湯気・スクロールの回り込みを止め、背景は変化した時だけ描き直す
  setQuality(q: Quality): void;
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
};

interface Entry {
  el: HTMLElement;
  kind: string;
  inst: ElementInstance;
  lastX: number | null;
  // 軽い段で、画面いっぱいの場面を写し取って使い回す
  snap?: { tex: THREE.FramebufferTexture | null; key: string; stable: number; valid: boolean };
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
  opts: StageOptions,
): StageApi | null {
  let renderer: THREE.WebGLRenderer;
  try {
    // alpha: 軽い段で描画面を写し取る時、写し先（RGBA）と形式をそろえるため。消す色は不透明なので見た目は変わらない
    renderer = new THREE.WebGLRenderer({ canvas, antialias: opts.antialias ?? true, alpha: true, powerPreference: "high-performance" });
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
  const kit = createTextureKit();
  let env = makeEnvMap(renderer, bag);
  const shared: Shared = { kit, env, getType: (k) => getType(k) };
  const backdrop: Backdrop = createBackdrop(kit, env);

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
  const maxRatio = () => (quality === "low" ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));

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
  function dropBackTex(contextGone = false) {
    // 文脈が失われた後は、もう無い文脈の物を消そうとしないよう参照だけ外す
    if (!contextGone) backTex?.dispose();
    backTex = null;
    backSig = "";
    backValid = false;
    for (const e of live) {
      if (!e.snap) continue;
      if (!contextGone) e.snap.tex?.dispose();
      e.snap = undefined;
    }
  }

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
      // 隠れている面の物・振り向きの間だけ消す物（文字の層の中の案内端末とうさぎ）は描かない
      if (el.closest("[hidden], [data-3d-off]")) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const clipEl = el.parentElement?.closest<HTMLElement>("[data-3d-clip]") ?? null;
      const clip = clipEl ? clipEl.getBoundingClientRect() : null;
      const off = (q: DOMRect) => q.bottom < 0 || q.top > height || q.right < rootRect.left || q.left > rootRect.left + width;
      // 線路のように親の枠いっぱいに描く物は、本体が画面の外でも親が見えていれば描く
      if (off(r) && (!clip || off(clip) || kind !== "train")) continue;
      const e = entryFor(el, kind);
      if (!e) continue;
      if (e.inst.viewport !== "clip" && off(r)) continue;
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
    if (!animating && !resized && sig === lastSig) {
      schedule();
      return;
    }
    lastSig = sig;

    // ---- 背景 ----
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
      renderer.render(e.inst.scene, e.inst.camera);
      if (e.inst.layer === "hero" && !warmed.has(e.inst.scene)) {
        warmed.add(e.inst.scene);
        // 振り向く途中や下へ送った時は、最初の1画面の後ろの背景も描く。どちらも初めての時に止まらないよう、先に用意する
        const jobs: [THREE.Object3D, THREE.Camera][] = [[e.inst.scene, e.inst.camera]];
        if (!warmed.has(backdrop.scene)) {
          warmed.add(backdrop.scene);
          jobs.push([backdrop.scene, backdrop.camera]);
        }
        const go = () => {
          if (disposed || lost) return;
          for (const [sc, cam] of jobs) {
            // compileAsync は中で同期の準備も走るので、投げられた時も残りを続けられるよう包む
            try {
              renderer.compileAsync(sc, cam).catch(() => {});
            } catch {
              /* 準備は初めて描く時にもう一度走るので、ここで失敗しても見た目は変わらない */
            }
            // 模様（テクスチャ）も先に描く部品へ送っておく（自作の材質の uniforms の中も見る）
            const seen = new Set<THREE.Texture>();
            sc.traverse((o) => {
              const m = (o as THREE.Mesh).material;
              if (!m) return;
              for (const mat of Array.isArray(m) ? m : [m]) {
                for (const v of Object.values(mat)) if (v instanceof THREE.Texture) seen.add(v);
                const u = (mat as THREE.ShaderMaterial).uniforms;
                if (u) for (const k in u) if (u[k]?.value instanceof THREE.Texture) seen.add(u[k].value);
              }
            });
            for (const t of seen) {
              try {
                renderer.initTexture(t);
              } catch {
                /* 同上 */
              }
            }
          }
        };
        if ("requestIdleCallback" in window) warmJobs.push({ id: requestIdleCallback(go, { timeout: 2000 }), idle: true });
        else warmJobs.push({ id: globalThis.setTimeout(go, 600) as unknown as number, idle: false });
      }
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
    schedule();
  }

  function schedule() {
    if (!raf && !disposed && !lost && !document.hidden) raf = requestAnimationFrame(frame);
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
    window.clearTimeout(lostTimer);
    lost = false;
    env = makeEnvMap(renderer, bag);
    shared.env = env;
    backdrop.scene.environment = env;
    dropBackTex(true);
    for (const e of live) {
      e.inst.scene.environment = env;
      if (e.inst.under) e.inst.under.scene.environment = env;
    }
    resetPixelStore();
    width = 0; // 大きさを設定し直す
    lastSig = "";
    last = performance.now();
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
    setQuality(q) {
      if (q === quality) return;
      quality = q;
      dropBackTex();
      renderer.setPixelRatio(maxRatio());
      width = 0;
      lastSig = "";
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
    dispose(release = false) {
      if (disposed) return;
      disposed = true;
      cancelWarm();
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(lostTimer);
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      for (const e of [...live]) dropEntry(e);
      for (const t of types.values()) t.dispose();
      types.clear();
      backdrop.dispose();
      dropBackTex();
      kit.dispose();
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

/** 段0（そのまま）→ 段1（画素1倍・塵と湯気と回り込みなし）→ 段2（段1＋antialiasなし）→ 平面。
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
