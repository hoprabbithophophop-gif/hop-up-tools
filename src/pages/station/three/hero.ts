// 玄関（最初の1画面）：上のデッキの改札の手前に立ち、手すり越しに下のホームを見下ろす（表）。
// 振り返ると、デッキの上に店が横1列に並ぶ（裏）。表と裏は同じ1つの世界を、別のカメラで見る。
// 列車の行き先札・柵の札・店の名札は HTML で、ここでは置き場所（data-3d-anchor）の座標だけ書く
import * as THREE from "three";
import { avoidPlateOverlaps, bubbleFloor } from "../plateLayout";
import { createBackdrop, HERO, type Backdrop } from "./backdrop";
import { Bag, KEY_COLOR, makeHalo, setColorSafe, type ElementInstance, type ElementType, type FrameInfo, type Shared } from "./common";
import { GATES_DEPTH, GATES_TOTAL_W, type GatesType } from "./gates";
import type { TrainType } from "./train";
import type { BarrierType } from "./barrier";
import { SHOP_H, SHOP_W, type ShopType } from "./shop";

const DECK_Y = HERO.DECK_Y;
const GATE_FRONT_Z = 1.95; // 改札の手前の面（手すりは z=0）
const TRAIN_SCALE = HERO.TRAIN_SCALE;
const TRAIN_NOSE_Z = -10.5; // 列車の先頭（デッキの縁に隠れない所）
const SHOP_ROW_Z = HERO.SHOP_Z - 6; // 店の並び（2階建ての前のデッキの上）
const SHOP_GAP = 0.12; // 店と店の間（店の幅に対して）

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
// 縦長 375×700（0.54）から横長 1280×800（1.6）までを 0〜1 に
const aspectK = (aspect: number) => clamp01((aspect - 0.55) / (1.6 - 0.55));

interface Puff {
  s: THREE.Sprite;
  ph: number;
}
interface HeroTrain {
  key: string;
  newKey: string;
  colorKey: string;
  fallback: number;
  paint: THREE.MeshPhysicalMaterial;
  paintDark: THREE.MeshPhysicalMaterial;
  headMat: THREE.MeshStandardMaterial;
  headHalo: THREE.Sprite;
  glow: THREE.Sprite;
  lamp: THREE.PointLight;
  puffs: Puff[];
  chimney: THREE.Vector3;
  anchor: THREE.Vector3;
  isNew: boolean | null;
  color: string;
}
interface HeroWorld {
  scene: THREE.Scene;
  backdrop: Backdrop;
  gates: THREE.Group;
  gateLights: THREE.Sprite[];
  trains: HeroTrain[];
  barriers: { key: string; animate(t: number): void; anchor: THREE.Vector3; place(k: number): void }[];
  shops: { root: THREE.Object3D; applyColor(c: string): void; animate(t: number): void; anchor: THREE.Vector3 }[];
  bag: Bag;
  lastT: number;
}

const worlds = new WeakMap<Shared, { w: HeroWorld; refs: number }>();

function buildWorld(shared: Shared): HeroWorld {
  const { kit } = shared;
  const bag = new Bag();
  const get = <T extends ElementType>(k: string) => {
    const t = shared.getType?.(k);
    if (!t) throw new Error(`hero: type ${k} missing`);
    return t as T;
  };
  const backdrop = createBackdrop(kit, shared.env, { hero: true });
  const scene = backdrop.scene;

  // ---- 改札（手前） ----
  const gm = get<GatesType>("gates").buildModel(bag);
  scene.add(gm.group);
  const gateLight = new THREE.PointLight(KEY_COLOR, 6, 9, 1.6);
  gm.group.add(gateLight);
  gateLight.position.set(-0.8, 2.6, 2.2);

  // ---- 列車（中央の2本。先頭がこちら向き） ----
  const trainT = get<TrainType>("train");
  const steamMat = bag.add(new THREE.SpriteMaterial({ map: kit.smoke, color: 0xe6e2da, transparent: true, opacity: 0, depthWrite: false }));
  const trainDefs = [
    { key: "train-fc", x: HERO.TRACK_X[2], newKey: "fcNew", colorKey: "fcColor", fallback: 0x1f4d3a },
    { key: "train-youtube", x: HERO.TRACK_X[3], newKey: "youtubeNew", colorKey: "youtubeColor", fallback: 0x6b1f2a },
  ];
  const trains: HeroTrain[] = trainDefs.map((d) => {
    const paint = bag.add(
      new THREE.MeshPhysicalMaterial({ color: d.fallback, roughness: 0.42, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.25 }),
    );
    const paintDark = bag.add(paint.clone());
    const m = trainT.buildModel(bag, paint, paintDark, 3);
    // 模型は前が -x。y 軸で 90° 回すと前が +z（こちら向き）
    m.train.rotation.y = Math.PI / 2;
    m.train.scale.setScalar(TRAIN_SCALE);
    m.train.position.set(d.x, HERO.RAIL_TOP, TRAIN_NOSE_Z - 3.2 * TRAIN_SCALE);
    scene.add(m.train);
    const front = (lx: number, ly: number) =>
      new THREE.Vector3(d.x, HERO.RAIL_TOP + ly * TRAIN_SCALE, TRAIN_NOSE_Z - (3.2 + lx) * TRAIN_SCALE);
    // 新着の時だけ灯る前照灯の広がり
    const glow = makeHalo(kit, bag, 0xffcf8a, 6, 0);
    glow.position.copy(front(-3.4, 1.9));
    scene.add(glow);
    // 前照灯が線路とホームの端を照らす（新着の時だけ）
    const lamp = new THREE.PointLight(0xffc27a, 0, 9, 1.6);
    lamp.position.copy(front(-4.2, 1.5));
    scene.add(lamp);
    const puffs: Puff[] = [];
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Sprite(bag.add(steamMat.clone()));
      s.visible = false;
      scene.add(s);
      puffs.push({ s, ph: i / 10 });
    }
    return {
      key: d.key,
      newKey: d.newKey,
      colorKey: d.colorKey,
      fallback: d.fallback,
      paint,
      paintDark,
      headMat: m.headMat,
      headHalo: m.headHalo,
      glow,
      lamp,
      puffs,
      chimney: front(-2.35, 2.75),
      // 行き先札は煙突の少し上（先頭の屋根の上）
      anchor: front(-2.1, 3.55),
      isNew: null,
      color: "",
    };
  });
  // 列車の顔を照らす灯（手すりの下から前へ）
  const trainLight = new THREE.PointLight(KEY_COLOR, 60, 30, 1.3);
  trainLight.position.set(0, 6.5, TRAIN_NOSE_Z + 5);
  scene.add(trainLight);

  // ---- 工事中の柵（外側の4本。外の2本は少し奥） ----
  const barrierT = get<BarrierType>("barrier");
  const barrierDefs = [
    // z は縦長の画面での奥行き（札が画面の端で切れない所）。横長の画面では手前へ寄せる（fitFront）
    { key: "cons-tv", x: HERO.TRACK_X[0], z: -38, zWide: -22 },
    { key: "cons-radio", x: HERO.TRACK_X[1], z: -25, zWide: -13 },
    { key: "cons-magazine", x: HERO.TRACK_X[4], z: -25, zWide: -13 },
    { key: "cons-ameblo", x: HERO.TRACK_X[5], z: -38, zWide: -22 },
  ];
  const BS = 2.1;
  const barriers = barrierDefs.map((d) => {
    const b = barrierT.buildModel(bag, false);
    b.group.scale.setScalar(BS);
    b.group.position.set(d.x, 0.06, d.z);
    scene.add(b.group);
    const anchor = new THREE.Vector3(d.x, 0.06 + 1.0 * BS + 0.35, d.z);
    const place = (k: number) => {
      const z = lerp(d.z, d.zWide, k);
      b.group.position.z = z;
      anchor.z = z;
    };
    return { key: d.key, animate: b.animate, anchor, place };
  });

  // ---- 店（裏。デッキの上に横1列） ----
  const shopT = get<ShopType>("shop");
  const shops = Array.from({ length: 6 }, () => {
    const sm = shopT.buildModel(bag, false);
    const root = new THREE.Group();
    root.add(sm.group);
    root.rotation.y = Math.PI; // 正面をこちら（-z）へ
    scene.add(root);
    return { root, applyColor: sm.applyColor, animate: sm.animate, anchor: new THREE.Vector3() };
  });
  // 店の正面を照らす灯（店の模型は自分の灯を持たない）
  const shopLight = new THREE.PointLight(KEY_COLOR, 14, 14, 1.4);
  shopLight.position.set(0, DECK_Y + 4.5, SHOP_ROW_Z - 4);
  scene.add(shopLight);

  return { scene, backdrop, gates: gm.group, gateLights: gm.lights, trains, barriers, shops, bag, lastT: -1 };
}

// 表と裏が同じコマに両方見えても（振り向きの途中）、世界の時計は1回だけ進める
function stepWorld(w: HeroWorld, f: FrameInfo, fov: number) {
  if (w.lastT === f.t) return;
  w.lastT = f.t;
  w.backdrop.animate({ dt: f.dt, reduced: f.reduced, lite: f.lite, fov });
}

function acquire(shared: Shared): HeroWorld {
  let e = worlds.get(shared);
  if (!e) {
    e = { w: buildWorld(shared), refs: 0 };
    worlds.set(shared, e);
  }
  e.refs++;
  return e.w;
}
function release(shared: Shared) {
  const e = worlds.get(shared);
  if (!e) return;
  if (--e.refs > 0) return;
  e.w.backdrop.dispose();
  e.w.bag.dispose();
  worlds.delete(shared);
}

// ---- 札の置き場所（HTML）を書く ----
const lastPos = new WeakMap<HTMLElement, string>();
const _v = new THREE.Vector3();
// 札は横の真ん中を点に合わせるが、画面の端からは EDGE px 離す（端に貼り付いて切れて見えないように）
export const ANCHOR_EDGE = 12;
export function clampAnchorX(x: number, half: number, w: number) {
  if (half * 2 + ANCHOR_EDGE * 2 >= w) return w / 2;
  return Math.min(Math.max(x, half + ANCHOR_EDGE), w - half - ANCHOR_EDGE);
}
function writeAnchors(root: HTMLElement, cam: THREE.Camera, w: number, h: number, points: Map<string, THREE.Vector3>) {
  // 先に全部の大きさを読んでから書く（読む・書くを交互にすると、札の数だけ組み直しが走る）
  const all: { a: HTMLElement; x: number; y: number; vis: boolean; w: number; h: number; key: string }[] = [];
  for (const a of root.querySelectorAll<HTMLElement>("[data-3d-anchor]")) {
    const key = a.dataset["3dAnchor"] ?? "";
    const p = points.get(key);
    if (!p) continue;
    _v.copy(p).project(cam);
    const x = Math.round(((_v.x + 1) / 2) * w * 2) / 2;
    const y = Math.round(((1 - _v.y) / 2) * h * 2) / 2;
    const vis = _v.z < 1 && x >= 0 && x <= w && y >= 0 && y <= h;
    const pw = a.offsetWidth;
    all.push({ a, x: clampAnchorX(x, pw / 2, w), y, vis, w: pw, h: a.offsetHeight, key });
  }
  // 低い画面で札どうし・吹き出しのしっぽと重なる時は、少しずらして避ける
  const moved = avoidPlateOverlaps(all, bubbleFloor(root));
  for (const e of all) {
    const y = moved.get(e.key) ?? e.y;
    const k = `${e.x}|${y}|${e.vis}`;
    if (lastPos.get(e.a) === k) continue;
    lastPos.set(e.a, k);
    e.a.style.left = `${e.x}px`;
    e.a.style.top = `${y}px`;
    e.a.dataset.visible = e.vis ? "true" : "false";
  }
}
function clearAnchors(root: HTMLElement) {
  for (const a of root.querySelectorAll<HTMLElement>("[data-3d-anchor]")) {
    a.style.removeProperty("left");
    a.style.removeProperty("top");
    delete a.dataset.visible;
    lastPos.delete(a);
  }
}

// ---- カメラ ----
const _ray = new THREE.Raycaster();
const _deck = new THREE.Plane(new THREE.Vector3(0, 1, 0), -DECK_Y);
const _hit = new THREE.Vector3();
const _ndc = new THREE.Vector2();

/** 表：改札の後ろから少し高く、下のホームを見下ろす。改札の手前の足元が画面の下 94% に来るように置く */
function fitFront(cam: THREE.PerspectiveCamera, aspect: number, w: HeroWorld) {
  const gates = w.gates;
  const k = aspectK(aspect);
  for (const b of w.barriers) b.place(k);
  const V = lerp(78, 56, k);
  const h = lerp(4.2, 5.0, k); // デッキからの目の高さ
  const p = THREE.MathUtils.degToRad(lerp(27, 31, k)); // 見下ろす角度
  const t = Math.tan(THREE.MathUtils.degToRad(V / 2));
  const base = p + Math.atan((0.94 - 0.5) * 2 * t);
  const g = h / Math.tan(base);
  cam.fov = V;
  cam.aspect = aspect;
  cam.near = 0.1;
  cam.far = 400;
  cam.updateProjectionMatrix();
  cam.position.set(0, DECK_Y + h, GATE_FRONT_Z + g);
  cam.rotation.set(-p, 0, 0, "YXZ");
  cam.updateMatrixWorld();
  // 改札は画面の右寄り（左の 28% は案内端末のボタン）。手前の足元を下 94% に置き、
  // 横幅（縦長の画面）か高さ（横長の画面）が決めた割合に収まる大きさにする
  const cx = lerp(0.635, 0.6, k);
  const wantW = lerp(0.64, 0.4, k);
  const wantH = 0.2;
  let sc = 1;
  for (let i = 0; i < 3; i++) {
    _ndc.set(2 * cx - 1, -(2 * 0.94 - 1));
    _ray.setFromCamera(_ndc, cam);
    if (!_ray.ray.intersectPlane(_deck, _hit)) return;
    gates.scale.setScalar(sc);
    gates.position.set(_hit.x, DECK_Y, _hit.z - (GATES_DEPTH * sc) / 2);
    gates.updateMatrixWorld(true);
    // 箱の8隅を画面へ写して、今の大きさを測る
    let x0 = 1;
    let x1 = 0;
    let y0 = 1;
    for (const bx of [-0.5, 0.5])
      for (const by of [0, 1.15])
        for (const bz of [-0.5, 0.5]) {
          _v.set(bx * GATES_TOTAL_W, by, bz * GATES_DEPTH).applyMatrix4(gates.matrixWorld).project(cam);
          x0 = Math.min(x0, (_v.x + 1) / 2);
          x1 = Math.max(x1, (_v.x + 1) / 2);
          y0 = Math.min(y0, (1 - _v.y) / 2);
        }
    const f = Math.min(wantW / (x1 - x0), wantH / (0.94 - y0));
    if (Math.abs(f - 1) < 0.01) break;
    sc *= f;
  }
}

/** 裏：店の並びが画面の幅の 92% に収まり、店の足元が上から 68% に来るように、水平のまま枠を合わせる */
function fitBack(cam: THREE.PerspectiveCamera, aspect: number, w: HeroWorld) {
  const k = aspectK(aspect);
  const D = lerp(14, 17, k); // 店の並びまでの距離
  const zc = SHOP_ROW_Z - D;
  const S = lerp(1.4, 0.95, k); // 縦の見込み（tan の幅）
  const Fh = D * S;
  const Fw = Fh * aspect;
  const rowW = Fw * 0.92;
  const sw = rowW / (6 + 5 * SHOP_GAP);
  const sh = sw * lerp(2.5, 1.05, k); // 縦長の画面では細長い店先にする
  const yc = DECK_Y + 1.8;
  const top = DECK_Y + 0.68 * Fh;
  const bot = DECK_Y - 0.32 * Fh;
  cam.aspect = aspect;
  cam.position.set(0, yc, zc);
  cam.rotation.set(0, Math.PI, 0, "YXZ");
  cam.updateMatrixWorld();
  const n = 0.1;
  cam.near = n;
  cam.far = 400;
  cam.projectionMatrix.makePerspective((-Fw / 2 / D) * n, (Fw / 2 / D) * n, ((top - yc) / D) * n, ((bot - yc) / D) * n, n, cam.far);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  // 店を並べる（画面の左＝world の +x）
  const sx = sw / SHOP_W;
  const sy = sh / SHOP_H;
  w.shops.forEach((s, i) => {
    const x = rowW / 2 - sw / 2 - i * sw * (1 + SHOP_GAP);
    s.root.position.set(x, DECK_Y, SHOP_ROW_Z);
    s.root.scale.set(sx, sy, sx);
    s.anchor.set(x, DECK_Y, SHOP_ROW_Z - 0.12 * sx);
  });
}

export function createHeroFrontType(shared: Shared): ElementType {
  function create(el: HTMLElement): ElementInstance {
    const w = acquire(shared);
    const camera = new THREE.PerspectiveCamera(70, 0.5, 0.1, 400);
    const points = new Map<string, THREE.Vector3>();
    for (const t of w.trains) points.set(t.key, t.anchor);
    for (const b of w.barriers) points.set(b.key, b.anchor);
    let time = 0;
    return {
      scene: w.scene,
      camera,
      layer: "hero",
      update(f: FrameInfo) {
        // 振り向きの途中は面が傾いて見える。カメラと札は、傾く前の大きさ（レイアウトの大きさ）で合わせる
        const lw = el.clientWidth || f.w;
        const lh = el.clientHeight || f.h;
        fitFront(camera, lw / lh, w);
        stepWorld(w, f, camera.fov);
        if (!f.reduced) time += f.dt;
        // 改札の表示灯とランタンのちらつき
        if (!f.reduced) {
          w.gateLights.forEach((s, i) => ((s.material as THREE.SpriteMaterial).opacity = 0.65 + 0.12 * Math.sin(time * 1.3 + i * 1.7)));
          for (const b of w.barriers) b.animate(time);
        }
        const steamOn = !f.reduced && !f.lite;
        for (const tr of w.trains) {
          const c = el.dataset[tr.colorKey] ?? "";
          if (c !== tr.color) {
            tr.color = c;
            setColorSafe(tr.paint.color, c, tr.fallback);
            tr.paintDark.color.copy(tr.paint.color).multiplyScalar(0.55);
          }
          const isNew = el.dataset[tr.newKey] === "true";
          if (isNew !== tr.isNew) {
            tr.isNew = isNew;
            // 新着は前照灯を灯し、ほのかに広がる光。無い時も灯は消しきらず、そこに居るのが分かるように
            tr.headMat.emissiveIntensity = isNew ? 2.8 : 0.35;
            (tr.headHalo.material as THREE.SpriteMaterial).opacity = isNew ? 0.95 : 0.15;
            tr.headHalo.scale.setScalar(isNew ? 1.6 : 0.7);
          }
          const pulse = isNew && !f.reduced && !f.lite ? 0.85 + 0.15 * Math.sin(time * 1.6) : 1;
          (tr.glow.material as THREE.SpriteMaterial).opacity = isNew ? 0.5 * pulse : 0;
          tr.lamp.intensity = isNew ? 9 * pulse : 0;
          // 新着の列車だけ、煙突からゆっくり湯気
          for (const p of tr.puffs) {
            p.s.visible = isNew && steamOn;
            if (!p.s.visible) continue;
            const ph = (p.ph + time * 0.22) % 1;
            // 札の後ろに隠れきらないよう、高く上げて奥へ流す
            p.s.position.set(tr.chimney.x + Math.sin(ph * 5 + p.ph * 9) * 0.5 + ph * 0.8, tr.chimney.y + ph * 5.5, tr.chimney.z - ph * 4);
            const sc = 0.8 + ph * 3.6;
            p.s.scale.set(sc, sc, 1);
            (p.s.material as THREE.SpriteMaterial).opacity = 0.7 * Math.sin(Math.PI * Math.min(1, ph * 1.3)) * (1 - ph);
          }
        }
        writeAnchors(el, camera, lw, lh, points);
      },
      dispose() {
        clearAnchors(el);
        release(shared);
      },
    };
  }
  return { create, dispose() {} };
}

export function createHeroBackType(shared: Shared): ElementType {
  function create(el: HTMLElement): ElementInstance {
    const w = acquire(shared);
    const camera = new THREE.PerspectiveCamera(60, 0.5, 0.1, 400);
    const points = new Map<string, THREE.Vector3>();
    w.shops.forEach((s, i) => points.set(`shop-${i}`, s.anchor));
    let colors = "-";
    let time = 0;
    return {
      scene: w.scene,
      camera,
      layer: "hero",
      update(f: FrameInfo) {
        const lw = el.clientWidth || f.w;
        const lh = el.clientHeight || f.h;
        fitBack(camera, lw / lh, w);
        stepWorld(w, f, 60);
        const c = el.dataset.shopColors ?? "";
        if (c !== colors) {
          colors = c;
          const list = c.split(",").map((x) => x.trim());
          w.shops.forEach((s, i) => s.applyColor(list[i] ?? ""));
        }
        if (!f.reduced) {
          time += f.dt;
          for (const s of w.shops) s.animate(time);
        }
        writeAnchors(el, camera, lw, lh, points);
      },
      dispose() {
        clearAnchors(el);
        release(shared);
      },
    };
  }
  return { create, dispose() {} };
}
