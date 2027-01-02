// 共通の色・素材・光・型
import * as THREE from "three";
import type { TextureKit } from "./textures";

export const PAL = {
  night: 0x0b1222,
  night2: 0x121a2e,
  iron: 0x1c2230,
  brass: 0xc9a45c,
  brassLight: 0xe4c88a,
  lamp: 0xffcf8a,
  cream: 0xefe6d2,
};

// 後片付け用の袋（共有のジオメトリ・素材をまとめて捨てる）
export class Bag {
  private items = new Set<{ dispose(): void }>();
  add<T extends { dispose(): void }>(x: T): T {
    this.items.add(x);
    return x;
  }
  dispose(): void {
    for (const x of this.items) x.dispose();
    this.items.clear();
  }
}

// 要素1つ分の場面
export interface ElementInstance {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  // "clip" なら描画域を data-3d-clip の親の枠に広げる（線路のように親いっぱいに続く物）
  viewport?: "clip";
  // 本体より先に、同じ描画域へ描く下敷き（線路など。本体とは奥行きを分ける）
  under?: { scene: THREE.Scene; camera: THREE.Camera } | null;
  // "hero" は画面いっぱいの玄関の場面：ほかの物より先に描き、画面を覆う間は背景を描かない
  layer?: "hero";
  // 玄関の場面の向き。前と後ろの2枚が同時に置かれている時（振り向きの途中）は、1枚だけを描く
  heroSide?: "front" | "back";
  // 毎フレーム。属性を読んで動かす
  update(f: FrameInfo): void;
  // 札（HTML）の置き場所を、今のカメラで書く（平面の絵から立体へ入れ替えたコマで使う）
  place?(): void;
  // ?an=4: 描いた絵を一度別の紙に描いてから曲げて貼る時の決まり（null の時は今の描き方。式は src/pages/station/miage.ts）
  warp?(): WarpSpec | null;
  // 初めて見える前に、描く物と写真を用意しておく（stage.ts が手の空いた時に呼ぶ）。用意した物と、先に送る模様を返す
  ahead?(): Promise<{ objects: THREE.Object3D[]; textures: THREE.Texture[] }>;
  dispose(): void;
}

export interface WarpSpec {
  /** 画面の横÷縦、曲げの中心（素の写しの点と画面の点。u = x·A, v = y の単位）、中央の拡大率 */
  A: number;
  fs: [number, number];
  fo: [number, number];
  mag: number;
  /** 端の傾きの下限（0 で Sarkar–Brown の魚眼のまま） */
  floorE: number;
  /** 別の紙の細かさ（描く範囲の画素の何倍か） */
  scale: number;
}

export interface FrameInfo {
  dt: number; // 秒
  t: number; // 経過秒
  el: HTMLElement;
  w: number; // 要素の幅（CSS px）
  h: number;
  x: number; // 要素の左端（動き検出用）
  reduced: boolean;
  orbitYaw: number; // スクロールで回り込む角度（ラジアン）
  orbitPitch: number;
  // 描画域が親の枠に広がっている時の、要素の枠から親の枠までの距離（CSS px。左・右・上・下）
  ext: { l: number; r: number; t: number; b: number } | null;
  lite: boolean; // 軽い段（塵などを止める）
  // 振り向きの途中だけ：今の向き（0=前、±π=後ろ。回る向きで符号が変わる）
  turn?: { yaw: number } | null;
  // false の間は、札（HTML）の置き場所を書かない（平面の絵が置いている）
  place?: boolean;
}

// 種類ごとの工場（共有資源を持つ）
export interface ElementType {
  create(el: HTMLElement): ElementInstance;
  dispose(): void;
}

export interface Shared {
  kit: TextureKit;
  env: THREE.Texture; // 金属の映り込み
  // ほかの種類の工場を借りる（玄関の場面が改札・列車・柵・店の形を使う）
  getType?: (kind: string) => ElementType | null;
}

// 共通の素材（種類ごとに作る：光の構成が違う場面で使い回すと切り替えが重くなるため）
export function makeMaterials(bag: Bag, kit: TextureKit) {
  const iron = bag.add(
    new THREE.MeshStandardMaterial({ color: 0x2c3446, metalness: 0.7, roughness: 0.4, map: kit.grime }),
  );
  const ironDark = bag.add(new THREE.MeshStandardMaterial({ color: 0x12161f, metalness: 0.6, roughness: 0.5 }));
  const brass = bag.add(
    new THREE.MeshStandardMaterial({ color: 0xc9a45c, metalness: 1, roughness: 0.36, envMapIntensity: 1.2, emissive: 0x3a2608 }),
  );
  const brassLight = bag.add(new THREE.MeshStandardMaterial({ color: 0xe4c88a, metalness: 1, roughness: 0.3, envMapIntensity: 1.2, emissive: 0x4a3410 }));
  const lampGlass = bag.add(
    new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffb45c, emissiveIntensity: 1.5, roughness: 0.3 }),
  );
  return { iron, ironDark, brass, brassLight, lampGlass };
}

// 背景と要素で共通の光の向き・色（左上のガス灯から暖色、紺の補助光）
export const KEY_DIR = new THREE.Vector3(-2.2, 3, 2.6).normalize();
export const KEY_COLOR = 0xffcf8a;
export const FILL_SKY = 0x2c3c66;
export const FILL_GROUND = 0x07090f;
export const RIM_COLOR = 0x7f9ce0;

// 要素用の光（暖色の主光＋紺の環境光＋縁取り）。向きはカメラに対する向きで、毎フレーム合わせる
export function addElementRig(scene: THREE.Scene, opts?: { key?: number; rim?: number; hemi?: number }) {
  const hemi = new THREE.HemisphereLight(FILL_SKY, FILL_GROUND, opts?.hemi ?? 1.2);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(KEY_COLOR, opts?.key ?? 3.2);
  scene.add(key);
  scene.add(key.target);
  const rim = new THREE.DirectionalLight(RIM_COLOR, opts?.rim ?? 1.8);
  scene.add(rim);
  scene.add(rim.target);
  const _m = new THREE.Matrix4();
  const _v = new THREE.Vector3();
  // カメラから見て左上手前に主光、右奥に縁取り光
  const align = (cam: THREE.Camera, target: THREE.Vector3) => {
    _m.extractRotation(cam.matrixWorld);
    key.target.position.copy(target);
    rim.target.position.copy(target);
    _v.copy(KEY_DIR).applyMatrix4(_m).multiplyScalar(10);
    key.position.copy(target).add(_v);
    _v.set(1.6, 1.2, -2.4).normalize().applyMatrix4(_m).multiplyScalar(10);
    rim.position.copy(target).add(_v);
  };
  return { hemi, key, rim, align };
}

// 足元の柔らかい影（放射グラデーションの板）
export function makeContactShadow(kit: TextureKit, bag: Bag, w: number, d: number, opacity = 0.75): THREE.Mesh {
  const geo = bag.add(new THREE.PlaneGeometry(1, 1));
  const mat = bag.add(
    new THREE.MeshBasicMaterial({ color: 0x000000, map: kit.glow, transparent: true, opacity, depthWrite: false }),
  );
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.scale.set(w, d, 1);
  m.renderOrder = -1;
  return m;
}

// スクロール位置に応じて少し回り込むカメラ方向
const _e = new THREE.Euler();
export function orbitDir(base: THREE.Vector3, yaw: number, pitch: number, out: THREE.Vector3): THREE.Vector3 {
  _e.set(pitch, yaw, 0, "YXZ");
  return out.copy(base).applyEuler(_e).normalize();
}

// 光の輪（加算合成のスプライト）
export function makeHalo(kit: TextureKit, bag: Bag, color: number, size: number, opacity = 1): THREE.Sprite {
  const m = bag.add(new THREE.SpriteMaterial({
    map: kit.glow,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  return s;
}

// 決めた枠（world の幅×高さ）が、要素の比率で必ず収まるようにカメラを置く。
// 建築写真の「あおり」方式：カメラは水平のまま高い位置に置き、写す範囲だけ下へずらす。
// 見下ろしていても縦の線がまっすぐ平行に立つ（傾いて見えない）
const _look = new THREE.Vector3();
export function fitCamera(
  cam: THREE.PerspectiveCamera,
  aspect: number,
  frameW: number,
  frameH: number,
  target: THREE.Vector3,
  dir: THREE.Vector3, // 対象から見たカメラ方向（正規化済み）。y が見下ろしの度合い
  ext?: { l: number; r: number; t: number; b: number; w: number } | null, // 描画域を要素の外へ広げる時（px）
) {
  const t = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
  // 枠は対象を通る垂直面で測る
  const dh = Math.max(frameH / 2 / t, frameW / 2 / (t * aspect));
  const hx = dir.x;
  const hz = dir.z;
  const hl = Math.hypot(hx, hz) || 1;
  const elev = Math.asin(Math.min(0.95, Math.max(-0.95, dir.y)));
  const rise = Math.tan(elev);
  cam.position.set(target.x + (hx / hl) * dh, target.y + dh * rise, target.z + (hz / hl) * dh);
  _look.set(target.x, cam.position.y, target.z);
  cam.lookAt(_look);
  cam.aspect = aspect;
  const n = cam.near;
  const top = n * (t - rise);
  const bottom = n * (-t - rise);
  const half = n * t * aspect;
  // 要素の枠の外まで同じ縮尺で広げる（要素の中の見え方は変えない）
  const k = ext ? (2 * half) / Math.max(1, ext.w) : 0;
  const L = -half - (ext ? ext.l * k : 0);
  const R = half + (ext ? ext.r * k : 0);
  const T = top + (ext ? ext.t * k : 0);
  const B = bottom - (ext ? ext.b * k : 0);
  cam.projectionMatrix.makePerspective(L, R, T, B, n, cam.far);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
}

// 足元の床（石の模様が外側へ溶けて背景になじむ）
export function makeFloorPatch(kit: TextureKit, bag: Bag, w: number, d: number, tile = 0.8, fade?: THREE.Texture): THREE.Mesh {
  const geo = bag.add(new THREE.PlaneGeometry(w, d));
  const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
  const uv2 = new Float32Array(uv.count * 2);
  for (let i = 0; i < uv.count; i++) {
    uv2[i * 2] = uv.getX(i);
    uv2[i * 2 + 1] = uv.getY(i);
    uv.setXY(i, (uv.getX(i) * w) / (tile * 4), (uv.getY(i) * d) / (tile * 4));
  }
  geo.setAttribute("fadeUv", new THREE.BufferAttribute(uv2, 2));
  const mat = bag.add(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: kit.stone,
      // 灯に照らされた床として、模様ごと少し明るく暖かく持ち上げる
      emissive: 0x8a7458,
      emissiveMap: kit.stone,
      roughnessMap: kit.stoneRough,
      roughness: 0.55,
      metalness: 0.05,
      alphaMap: fade ?? kit.fade,
      transparent: true,
      depthWrite: false,
    }),
  );
  // 溶かし方は板全体で1回（模様の繰り返しとは別の座標）
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <alphamap_fragment>", "diffuseColor.a *= texture2D( alphaMap, vFadeUv ).g;");
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 fadeUv;\nvarying vec2 vFadeUv;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvFadeUv = fadeUv;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vFadeUv;");
  };
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = -2;
  return m;
}

// 寸法の決まった環境マップ（真鍮の映り込み用）。暗い紺と暖色の帯
export function makeEnvMap(renderer: THREE.WebGLRenderer, bag: Bag): THREE.Texture {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0f1c);
  const geo = new THREE.SphereGeometry(1, 16, 8);
  const warm = new THREE.MeshBasicMaterial({ color: 0xffc070, side: THREE.BackSide });
  const cool = new THREE.MeshBasicMaterial({ color: 0x23345c });
  const add = (m: THREE.Material, x: number, y: number, z: number, s: number) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(s);
    scene.add(mesh);
  };
  // 暖かいランプ光の塊をいくつか
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffd08a });
  add(lamp, -3, 3, 3, 0.9);
  add(lamp, 4, 2.5, -2, 0.6);
  add(lamp, 0, 5, -4, 0.7);
  // 主光と同じ向き（左上手前）に大きな暖色の面、手前下にも淡い反射
  const soft = new THREE.MeshBasicMaterial({ color: 0x8a6a40 });
  add(soft, KEY_DIR.x * 5, KEY_DIR.y * 5, KEY_DIR.z * 5, 2.2);
  add(soft, 2, 0.5, 5, 1.6);
  add(cool, 0, -6, 0, 4);
  void warm;
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0.04);
  pm.dispose();
  geo.dispose();
  lamp.dispose();
  soft.dispose();
  cool.dispose();
  warm.dispose();
  bag.add(rt);
  return rt.texture;
}

// 旋盤形（[半径, 高さ] の並びから）
export function lathe(pts: number[][], segs = 24): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    pts.map(([x, y]) => new THREE.Vector2(x, y)),
    segs,
  );
}

// 色文字列を安全に読む
export function setColorSafe(c: THREE.Color, s: string | undefined, fallback: number) {
  try {
    if (s && /^#[0-9a-fA-F]{6}$/.test(s)) c.set(s);
    else c.set(fallback);
  } catch {
    c.set(fallback);
  }
}

// 左右の端で溶かす（世界座標の x の絶対値が half を超える手前から）。透明の材質に使う
export function fadeX(mat: THREE.Material, half: number, start = 0.75) {
  mat.transparent = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFadeH = { value: half };
    sh.uniforms.uFadeS = { value: start };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vFadeX;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFadeX = (modelMatrix * vec4(transformed, 1.0)).x;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vFadeX;\nuniform float uFadeH;\nuniform float uFadeS;")
      .replace("#include <alphatest_fragment>", "diffuseColor.a *= 1.0 - smoothstep(uFadeH * uFadeS, uFadeH, abs(vFadeX));\n#include <alphatest_fragment>");
  };
  return mat;
}

// 磨いた石の床にする（改札とうさぎで同じ見た目にそろえる）
export function polishFloor(floor: THREE.Mesh, opacity = 1): THREE.Mesh {
  const fm = floor.material as THREE.MeshStandardMaterial;
  fm.color.setHex(0xb8b2a8);
  fm.roughness = 0.26;
  fm.metalness = 0.12;
  fm.envMapIntensity = 0.9;
  fm.emissive.setHex(0x86704f);
  fm.opacity = opacity;
  return floor;
}

// デッキ：磨いた石の床と、奥の縁のガラスの手すり（真鍮の笠木）。左右の端で溶けて背景になじむ
export function makeDeck(
  kit: TextureKit,
  bag: Bag,
  o: { w: number; near: number; edge: number; railH: number; tile?: number; floorOnly?: boolean; opacity?: number },
): THREE.Group {
  const g = new THREE.Group();
  const d = o.near - o.edge;
  const floor = polishFloor(makeFloorPatch(kit, bag, o.w, d, o.tile ?? 0.7, kit.deckFade), o.opacity ?? 1);
  floor.position.set(0, 0, (o.near + o.edge) / 2);
  g.add(floor);
  if (o.floorOnly) return g;

  const half = o.w / 2;
  const brass = bag.add(
    fadeX(new THREE.MeshStandardMaterial({ color: 0xc9a45c, metalness: 1, roughness: 0.32, envMapIntensity: 1.2, emissive: 0x3a2608 }), half, 0.72),
  );
  const iron = bag.add(fadeX(new THREE.MeshStandardMaterial({ color: 0x1f2533, metalness: 0.6, roughness: 0.4 }), half, 0.72));
  const glass = bag.add(
    fadeX(
      new THREE.MeshPhysicalMaterial({
        color: 0x8ea4c8,
        metalness: 0,
        roughness: 0.08,
        transparent: true,
        opacity: 0.16,
        clearcoat: 1,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      half,
      0.72,
    ),
  );
  const box = bag.add(new THREE.BoxGeometry(1, 1, 1));
  const z = o.edge;
  // 縁の鉄の帯と真鍮の線
  const kerb = new THREE.Mesh(box, iron);
  kerb.scale.set(o.w, 0.05, 0.12);
  kerb.position.set(0, 0.025, z);
  g.add(kerb);
  const inlay = new THREE.Mesh(box, brass);
  inlay.scale.set(o.w, 0.012, 0.02);
  inlay.position.set(0, 0.052, z + 0.07);
  g.add(inlay);
  // ガラスの板
  const pane = new THREE.Mesh(box, glass);
  pane.scale.set(o.w, o.railH - 0.08, 0.012);
  pane.position.set(0, 0.05 + (o.railH - 0.08) / 2, z);
  pane.renderOrder = 1;
  g.add(pane);
  // 真鍮の笠木と柱
  const capGeo = bag.add(new THREE.CylinderGeometry(0.022, 0.022, o.w, 12).rotateZ(Math.PI / 2));
  const cap = new THREE.Mesh(capGeo, brass);
  cap.position.set(0, o.railH, z);
  g.add(cap);
  const postGeo = bag.add(new THREE.CylinderGeometry(0.012, 0.012, o.railH - 0.05, 8));
  const n = Math.max(2, Math.round(o.w / 0.6));
  for (let i = 0; i <= n; i++) {
    const p = new THREE.Mesh(postGeo, brass);
    p.position.set(-half + (i * o.w) / n, 0.05 + (o.railH - 0.05) / 2, z);
    g.add(p);
  }
  return g;
}
