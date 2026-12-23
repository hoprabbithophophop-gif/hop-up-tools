// 玄関（最初の1画面）：上のデッキの改札を通った先（改札の中）に立ち、手すり越しに下のホームを見下ろす（表）。
// 振り返ると、手前に改札、その向こうのデッキの上に店が横1列に並ぶ（裏）。表と裏は同じ1つの世界で、
// 振り向きの途中は1つのカメラがその場で向き・画角をなめらかに変えて、表の構図から裏の構図へつなぐ。
// 列車の行き先札・柵の札・店の名札は HTML で、ここでは置き場所（data-3d-anchor）の座標だけ書く
import * as THREE from "three";
import { aspectK, avoidPlateOverlaps, spreadTrainPlates, bubbleBox, plateBand, frontFracsFor, frontView, shopFeetFrac, shopPlateStack, hangBottom, HANG_CLEAR, planBoards, writeBoards, boardHeights, pickAuto, writeAutoPick, boardEdge, backInputs, writeBackBoard, writePlateFold, foldKey, type FrontFracs, type BoardLine, type V3 } from "../plateLayout";
import { createBackdrop, HERO, type Backdrop } from "./backdrop";
import { Bag, KEY_COLOR, PAL, makeHalo, setColorSafe, type ElementInstance, type ElementType, type FrameInfo, type Shared } from "./common";
import { GATES_DEPTH, GATES_TOTAL_W, type GatesType } from "./gates";
import type { TrainType } from "./train";
import type { BarrierType } from "./barrier";
import { SHOP_H, SHOP_W, type ShopType } from "./shop";
import { BODY, BODY_LEN, CAM_Z, GAP, groundFor, postThin, type Layout, type Narabe } from "../narabe";
import { readLayout } from "../narabeBus";
import { MIAGE, MIAGE_TUNE, hangX, miageView, type MiageView } from "../miage";

const DECK_Y = HERO.DECK_Y;
const TRAIN_SCALE = HERO.TRAIN_SCALE;
const TRAIN_NOSE_Z = -10.5; // 列車の先頭（デッキの縁に隠れない所。plateLayout の VIEW.NOSE_Z と同じ）
const SHOP_GAP = 0.12; // 店と店の間（店の幅に対して）

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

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
  /** 外側の2本（メディア・SNS）。電車4本の形（data-layout="four"）の時だけ出し、少し奥に停める */
  outer: boolean;
  model: THREE.Object3D;
  /** 奥へずらす（外側の2本だけ）。先頭・灯・湯気・札の点を一緒に動かす。?an=5 は横（dx）にも動かす */
  shift(dz: number, dx?: number): void;
  /** 元の横の位置（自分の線路） */
  x0: number;
}
interface HeroWorld {
  scene: THREE.Scene;
  backdrop: Backdrop;
  gates: THREE.Group;
  gateLights: THREE.Sprite[];
  trains: HeroTrain[];
  barriers: { key: string; x: number; z0: number; zWide: number; animate(t: number): void; anchor: THREE.Vector3; place(z: number): void; group: THREE.Object3D }[];
  /** 電車4本の形か（null は まだ決めていない）。試作 ?an=1・2（docs/station-top/decisions.md 12-20） */
  four: boolean | null;
  /** ?an=4: 1階のホームから見上げる形（前側のカメラを ../miage.ts の決まりに替え、外側の2本も奥へずらさない） */
  miage: boolean;
  /** ?an=5: 見上げる形・ゆがめない版の並べ方（0 = 使わない）と、そのための足し物（灯・横へ送る台） */
  nara: 0 | Narabe;
  naraRig: NaraRig | null;
  /** ?an=4 の見比べ: お店側への行き方（1 = その場で振り向く・2 = 階段を上がってから振り向く・3 = 横へ歩いてから振り向く） */
  iki: 1 | 2 | 3;
  /** 外側の2本を組み立てる（電車4本の形の画面が初めて来た時に1回だけ） */
  addOuterTrains(): HeroTrain[];
  shops: { root: THREE.Object3D; applyColor(c: string): void; animate(t: number): void; anchor: THREE.Vector3 }[];
  shopLight: THREE.PointLight;
  bag: Bag;
  lastT: number;
  // 表と裏の構図を決めるために測った、最後の画面の置き方（隠れている側は、前に測った値を使う）
  lay: { front: { top: number; bottom: number } | null; backBubble: number; backStack: number; hang: number; backCeil: number; backSlots: number; backBoard?: { x: number; w: number; h: number; z: number } | null; shopRow?: { xs: number[]; w: number; h: number; z: number }; backFeetMin?: number; backRow?: { l: number; r: number } };
  /** 試作 ?an=3 の電光掲示板の置き方（"" は掲示板なし）と、最後に置いた時の鍵 */
  boards: string;
  boardKey: string;
  // 表と裏の構図のカメラ（振り向きの途中は、この2つの間をつなぐ）
  camF: THREE.PerspectiveCamera;
  camB: THREE.PerspectiveCamera;
  poseKey: string;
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

  // ---- 改札（裏の手前。表のカメラの後ろにある） ----
  const gm = get<GatesType>("gates").buildModel(bag);
  scene.add(gm.group);
  // 表示灯のある面をこちら（店の並びを見る側）へ向ける
  gm.group.rotation.y = Math.PI;
  const gateLight = new THREE.PointLight(KEY_COLOR, 6, 9, 1.6);
  gm.group.add(gateLight);
  gm.group.name = "kaisatsu"; // お店側（mise.ts）が、隠す相手を探す時の名前
  gateLight.position.set(-0.8, 2.6, 2.2);

  // ---- 列車（中央の2本。先頭がこちら向き。電車4本の形では、その外側の2本も少し奥に停める） ----
  const trainT = get<TrainType>("train");
  const steamMat = bag.add(new THREE.SpriteMaterial({ map: kit.smoke, color: 0xe6e2da, transparent: true, opacity: 0, depthWrite: false }));
  type TrainDef = { key: string; x: number; newKey: string; colorKey: string; fallback: number; outer?: boolean };
  const trainDefs: TrainDef[] = [
    { key: "train-fc", x: HERO.TRACK_X[2], newKey: "fcNew", colorKey: "fcColor", fallback: 0x1f4d3a },
    { key: "train-youtube", x: HERO.TRACK_X[3], newKey: "youtubeNew", colorKey: "youtubeColor", fallback: 0x6b1f2a },
  ];
  // 外側の2本は、電車4本の形の画面が初めて来た時にだけ組み立てる（今の形では作らない）
  const outerDefs: TrainDef[] = [
    { key: "train-media", x: HERO.TRACK_X[1], newKey: "mediaNew", colorKey: "mediaColor", fallback: 0x3d2a5c, outer: true },
    { key: "train-sns", x: HERO.TRACK_X[4], newKey: "snsNew", colorKey: "snsColor", fallback: 0x2a3566, outer: true },
  ];
  const makeTrain = (d: TrainDef): HeroTrain => {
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
    const chimney = front(-2.35, 2.75);
    const anchor = front(-2.1, 3.55);
    const base = { train: m.train.position.z, glow: glow.position.z, lamp: lamp.position.z, chimney: chimney.z, anchor: anchor.z };
    const baseX = { train: m.train.position.x, glow: glow.position.x, lamp: lamp.position.x, chimney: chimney.x, anchor: anchor.x };
    const outer = !!d.outer;
    if (outer) {
      m.train.visible = false;
      glow.visible = false;
      lamp.visible = false;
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
      chimney,
      // 行き先札は煙突の少し上（先頭の屋根の上）
      anchor,
      isNew: null,
      color: "",
      outer,
      model: m.train,
      x0: d.x,
      shift(dz: number, dx = 0) {
        m.train.position.x = baseX.train + dx;
        glow.position.x = baseX.glow + dx;
        lamp.position.x = baseX.lamp + dx;
        chimney.x = baseX.chimney + dx;
        anchor.x = baseX.anchor + dx;
        m.train.position.z = base.train + dz;
        glow.position.z = base.glow + dz;
        lamp.position.z = base.lamp + dz;
        chimney.z = base.chimney + dz;
        anchor.z = base.anchor + dz;
      },
    };
  };
  const trains: HeroTrain[] = trainDefs.map(makeTrain);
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
    const place = (z: number) => {
      b.group.position.z = z;
      anchor.z = z;
    };
    return { key: d.key, x: d.x, z0: d.z, zWide: d.zWide, animate: b.animate, anchor, place, group: b.group };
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
  shopLight.position.set(0, DECK_Y + 4.5, 16);
  scene.add(shopLight);

  return {
    scene,
    backdrop,
    gates: gm.group,
    gateLights: gm.lights,
    trains,
    barriers,
    shops,
    shopLight,
    bag,
    lastT: -1,
    lay: { front: null, backBubble: NaN, backStack: 60, hang: NaN, backCeil: -Infinity, backSlots: 6 },
    boards: "",
    boardKey: "",
    four: null,
    miage: false,
    nara: 0,
    naraRig: null,
    iki: 1,
    addOuterTrains: () => outerDefs.map(makeTrain),
    camF: new THREE.PerspectiveCamera(60, 0.5, 0.1, 400),
    camB: new THREE.PerspectiveCamera(60, 0.5, 0.1, 400),
    poseKey: "",
  };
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
  e.w.naraRig?.bag.dispose();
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
  const four = root.dataset.layout === "four";
  for (const a of root.querySelectorAll<HTMLElement>("[data-3d-anchor]")) {
    const key = a.dataset["3dAnchor"] ?? "";
    const p = points.get(key);
    if (!p) continue;
    _v.copy(p).project(cam);
    const x = Math.round(((_v.x + 1) / 2) * w * 2) / 2;
    const y = Math.round(((1 - _v.y) / 2) * h * 2) / 2;
    // 電車4本の形の行き先表示は、点が横に画面の外でも端へ寄せて残す（狭い画面で札が消えないように）
    const vis = _v.z < 1 && (x >= 0 && x <= w || (four && key.startsWith("train-"))) && y >= 0 && y <= h;
    const pw = a.offsetWidth;
    all.push({ a, x: clampAnchorX(x, pw / 2, w), y, vis, w: pw, h: a.offsetHeight, key });
  }
  // 低い画面で札どうしが重なる時・札が吹き出しにかかる時は、少しずらして避ける
  const moved = avoidPlateOverlaps(all, plateBand(root), four);
  const spread = four ? spreadTrainPlates(all, moved, w) : new Map<string, number>();
  for (const e of all) {
    const y = moved.get(e.key) ?? e.y;
    const x = spread.get(e.key) ?? e.x;
    const k = `${x}|${y}|${e.vis}`;
    if (lastPos.get(e.a) === k) continue;
    lastPos.set(e.a, k);
    e.a.style.left = `${x}px`;
    e.a.style.top = `${y}px`;
    e.a.dataset.visible = e.vis ? "true" : "false";
  }
}
// 札の位置は消さない（舞台を手放した後は平面の絵が上書きする。消すと、その間だけ札が決まりの位置へ跳ぶ）。
// 覚えていた位置だけ忘れて、次にこの舞台が書く時は必ず書き直す
function forgetAnchors(root: HTMLElement) {
  for (const a of root.querySelectorAll<HTMLElement>("[data-3d-anchor]")) lastPos.delete(a);
}

// ---- カメラ ----
const _pm = new THREE.Matrix4();

/** 表：改札の中、手すりの手前から下のホームを見下ろす。電車の先頭の足元が吹き出しのすぐ上に来る位置まで前へ出る */
function fitFront(cam: THREE.PerspectiveCamera, aspect: number, w: HeroWorld, lh: number) {
  const fr: FrontFracs = frontFracsFor(w.lay.front, lh);
  const v = frontView(aspect, fr);
  cam.fov = v.fov;
  cam.aspect = aspect;
  cam.near = 0.1;
  cam.far = 400;
  cam.updateProjectionMatrix();
  cam.position.set(0, DECK_Y + v.h, v.z);
  cam.rotation.set(THREE.MathUtils.degToRad(-v.pitch), 0, 0, "YXZ");
  cam.updateMatrixWorld();
  placeBarriers(cam, w, lh * aspect, lh, v.k);
  return v;
}

/** 工事中の柵（外側の4本）。横長の画面では手前へ寄せる。細い画面・高い画面では、柵が画面の端で切れず、
 *  札（本番の札の大きさの見込み）が電車の札・隣の柵の札に重ならない深さまで奥へずらす（平面の絵の HeroFront.tsx と同じ決まり） */
const _p = new THREE.Vector3();
function placeBarriers(cam: THREE.PerspectiveCamera, w: HeroWorld, lw: number, lh: number, k: number) {
  const wide = lw >= 700;
  const px = (p: THREE.Vector3) => {
    _p.copy(p).project(cam);
    return [((_p.x + 1) / 2) * lw, ((1 - _p.y) / 2) * lh] as const;
  };
  type Box = [number, number, number, number];
  const plateBox = (p: THREE.Vector3, train: boolean): Box => {
    const [x, y] = px(p);
    const hw = train ? (wide ? 64 : 43) : 31;
    const h = train ? 48 : 39;
    return [x - hw, y - h, x + hw, y];
  };
  const hits = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const trainBoxes = w.trains.filter((t) => !t.outer).map((t) => plateBox(t.anchor, true));
  // ?an=3 の電光掲示板の形: 停める深さは掲示板の置き方が決める（planBoards）。?an=4 は4本とも同じ深さに停める
  if (w.four && (w.boards || w.miage || w.nara)) return;
  if (w.four) {
    // 電車4本の形: 外側の2本は、車体が画面の端で切れず、札が中央の2本の札に重ならない所まで奥に停める（柵は出さない）。
    // ?an=2 は、吊った発車案内の陰に隠れる深さまでは奥へ行かない。初めから隠れる時は手前へ寄せる
    const hang = w.lay.hang;
    for (const t of w.trains.filter((x) => x.outer)) {
      const x = t.model.position.x;
      const below = () => !Number.isFinite(hang) || px(t.anchor)[1] >= hang + HANG_CLEAR;
      let dz = -lerp(12, 3, k);
      t.shift(dz);
      if (!below()) {
        while (dz < 0 && !below()) t.shift((dz = Math.min(0, dz + 0.5)));
        continue;
      }
      let last = dz;
      for (let i = 0; i < 80; i++) {
        t.shift(dz);
        if (!below()) {
          t.shift(last);
          break;
        }
        last = dz;
        const [ex] = px(_p.set(x + Math.sign(x) * 1.6, 1, t.anchor.z));
        const inView = Math.abs(ex - lw / 2) <= 0.47 * lw;
        if (inView && !trainBoxes.some((a) => hits(plateBox(t.anchor, true), a))) break;
        dz -= 0.5;
      }
    }
    return;
  }
  const fit = (b: HeroWorld["barriers"][number], avoid: Box[]) => {
    let z = lerp(b.z0, b.zWide, k);
    for (let i = 0; i < 80; i++) {
      b.place(z);
      const [cx] = px(_p.set(b.x, 1, z));
      const [ex] = px(_p.set(b.x + Math.sign(b.x) * 1.5, 1, z));
      const inView = Math.abs(cx - lw / 2) <= 0.36 * lw && Math.abs(ex - lw / 2) <= 0.48 * lw;
      if (inView && !avoid.some((a) => hits(plateBox(b.anchor, false), a))) break;
      z -= 0.5;
    }
    return plateBox(b.anchor, false);
  };
  const byKey = new Map(w.barriers.map((b) => [b.key, b]));
  const inner = ["cons-radio", "cons-magazine"].map((key) => fit(byKey.get(key)!, trainBoxes));
  for (const key of ["cons-tv", "cons-ameblo"]) fit(byKey.get(key)!, [...trainBoxes, ...inner]);
}

/** 裏：表と同じ場所・同じ目の高さで振り向き、水平のまま枠を合わせる。
 *  店の並びが画面の幅の 92% に収まり、店の足元が「名札の束が吹き出しの上に収まる高さ」に来る。改札は店の手前、画面の下の端に立つ */
function fitBack(cam: THREE.PerspectiveCamera, aspect: number, w: HeroWorld, lh: number, zc: number, hB: number) {
  const k = aspectK(aspect);
  const feet = shopFeetFrac(lh, w.lay.backBubble, w.lay.backStack, w.lay.backFeetMin ?? 0.36);
  const D = lerp(14, 17, k); // 店の並びまでの距離
  const S = lerp(1.4, 0.95, k); // 縦の見込み（tan の幅）
  const Sw = S * aspect; // 横の見込み
  const T = feet * S - hB / D; // 上の端の tan（店の足元が feet に来る）
  const B = T - S;
  const yc = DECK_Y + hB;
  cam.aspect = aspect;
  cam.position.set(0, yc, zc);
  cam.rotation.set(0, Math.PI, 0, "YXZ");
  cam.updateMatrixWorld();
  const n = 0.1;
  cam.near = n;
  cam.far = 400;
  cam.projectionMatrix.makePerspective((-Sw / 2) * n, (Sw / 2) * n, T * n, B * n, n, cam.far);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  // 店を並べる（画面の左＝world の +x）
  const shopZ = zc + D;
  // ?an=3 の「店の横」の時は、店の並びを画面の左右の割合 backRow（0〜1）の中に寄せる（画面の左＝world の +x）
  const row = w.lay.backRow;
  const rowW = row ? (row.r - row.l) * Sw * D : Sw * D * 0.92;
  const off = row ? -((row.l + row.r) / 2 - 0.5) * Sw * D : 0;
  // ?an=3 の「店の並びの端に掲示板」（7区画目）の時は、7区画に割る
  const slots = w.lay.backSlots;
  const sw = rowW / (slots + (slots - 1) * SHOP_GAP);
  let sh = sw * lerp(2.5, 1.05, k); // 縦長の画面では細長い店先にする
  // ?an=3: 店の上の端を ceil より下に収める（掲示板を上に置く時・低い画面で店が画面の上で切れないように）
  if (Number.isFinite(w.lay.backCeil) && lh > 0) sh = Math.min(sh, Math.max(0.5, (feet - w.lay.backCeil / lh) * D * S));
  const sx = sw / SHOP_W;
  const sy = sh / SHOP_H;
  w.lay.backBoard = slots === 7 ? { x: off + rowW / 2 - sw / 2 - 6 * sw * (1 + SHOP_GAP), w: sw, h: sh, z: shopZ } : null;
  w.lay.shopRow = { xs: w.shops.map((_, i) => off + rowW / 2 - sw / 2 - i * sw * (1 + SHOP_GAP)), w: sw, h: sh, z: shopZ };
  w.shops.forEach((s, i) => {
    const x = off + rowW / 2 - sw / 2 - i * sw * (1 + SHOP_GAP);
    s.root.position.set(x, DECK_Y, shopZ);
    s.root.scale.set(sx, sy, sx);
    s.anchor.set(x, DECK_Y, shopZ - 0.12 * sx);
  });
  w.shopLight.position.set(0, DECK_Y + 4.5, shopZ - 4);
  // 改札：手前の足元を画面の下 gateBase に置き、横幅が決めた割合に収まる大きさにする
  const gateBase = lerp(0.985, 0.97, k);
  const dg = Math.max(2.6, hB / Math.max(0.05, gateBase * S - T));
  const sc = (lerp(0.66, 0.34, k) * Sw * dg) / GATES_TOTAL_W;
  w.gates.scale.setScalar(sc);
  w.gates.position.set(0, DECK_Y, zc + dg + (GATES_DEPTH * sc) / 2);
  w.gates.updateMatrixWorld(true);
}

/** 表と裏の構図を、今の画面の大きさで決める（どちらの面が呼んでも同じ結果。同じコマで2回は計算しない） */
function computePoses(w: HeroWorld, lw: number, lh: number) {
  const key = `${lw}x${lh}|${w.lay.front?.top}|${w.lay.front?.bottom}|${w.lay.backBubble}|${w.lay.backStack}|${w.four}|${w.lay.hang}|${w.boards}|${w.lay.backCeil}|${w.lay.backSlots}|${w.lay.backFeetMin}|${w.lay.backRow?.l}|${w.lay.backRow?.r}`;
  if (key === w.poseKey) return;
  w.poseKey = key;
  const aspect = lw / lh;
  const v = fitFront(w.camF, aspect, w, lh);
  fitBack(w.camB, aspect, w, lh, v.z, v.h);
}

/** 振り向きの途中：表のカメラから裏のカメラへ、位置・向き・画角をつなぐ（回る向きは yaw の符号のまま） */
function blendCamera(out: THREE.PerspectiveCamera, a: THREE.PerspectiveCamera, b: THREE.PerspectiveCamera, yaw: number, iki: 1 | 2 | 3 = 1) {
  const yN = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  const u = Math.abs(yN) / Math.PI;
  if (iki === 1) {
    out.position.lerpVectors(a.position, b.position, u);
    out.rotation.set(a.rotation.x * (1 - u) + b.rotation.x * u, yN, 0, "YXZ");
  } else {
    // 2・3: 前半で動いて（上がる／横へ歩く）、後半で振り向く。回る向きは yaw の符号のまま
    const m = Math.min(1, u / 0.55);
    const r = Math.max(0, (u - 0.45) / 0.55);
    const sm = (t: number) => t * t * (3 - 2 * t);
    const yawE = Math.sign(yN || 1) * Math.PI * sm(r);
    if (iki === 2) {
      // 上がる: 高さと奥行きは前半で着く側へ。上がる間は少し上を向き、振り向く間に戻す
      out.position.set(a.position.x + (b.position.x - a.position.x) * sm(r), a.position.y + (b.position.y - a.position.y) * sm(m), a.position.z + (b.position.z - a.position.z) * sm(m));
      const lift = Math.sin(Math.PI * m) * 0.35 * (1 - r);
      out.rotation.set(a.rotation.x * (1 - sm(r)) + b.rotation.x * sm(r) + lift, yawE, 0, "YXZ");
    } else {
      // 横へ歩く: 前半で横（右）へ 5m 歩き、後半で振り向きながら着く側の位置へ
      const side = 5 * Math.sin(Math.PI * Math.min(1, u)) ;
      out.position.set(a.position.x + (b.position.x - a.position.x) * sm(r) + side, a.position.y + (b.position.y - a.position.y) * sm(r), a.position.z + (b.position.z - a.position.z) * sm(r));
      out.rotation.set(a.rotation.x * (1 - sm(r)) + b.rotation.x * sm(r), yawE + Math.sin(Math.PI * m) * 0.25 * (1 - r), 0, "YXZ");
    }
  }
  out.updateMatrixWorld();
  const pa = a.projectionMatrix.elements;
  const pb = b.projectionMatrix.elements;
  const po = _pm.elements;
  for (let i = 0; i < 16; i++) po[i] = pa[i] + (pb[i] - pa[i]) * u;
  out.projectionMatrix.copy(_pm);
  out.projectionMatrixInverse.copy(_pm).invert();
}

/** この面のカメラ：振り向きの途中は2つの間、そうでなければ自分の側の構図 */
function applyCamera(out: THREE.PerspectiveCamera, w: HeroWorld, side: "front" | "back", f: FrameInfo) {
  if (f.turn && w.nara) {
    blendNara(out, w, f.turn.yaw);
    return;
  }
  if (f.turn) {
    blendCamera(out, w.camF, w.camB, f.turn.yaw, w.miage || w.iki !== 1 ? w.iki : 1);
    return;
  }
  const src = side === "front" ? w.camF : w.camB;
  out.position.copy(src.position);
  out.rotation.copy(src.rotation);
  out.fov = src.fov;
  out.aspect = src.aspect;
  out.near = src.near;
  out.far = src.far;
  out.projectionMatrix.copy(src.projectionMatrix);
  out.projectionMatrixInverse.copy(src.projectionMatrixInverse);
  out.updateMatrixWorld();
}

/** ?an=4: 前側のカメラを、1階のホームの目の高さに立って先頭を正面に見る素の写しにする（曲げは stage.ts が貼る時に掛ける） */
function setMiageCamera(cam: THREE.PerspectiveCamera, v: MiageView) {
  const n = 0.1;
  cam.position.set(v.cam.x, v.cam.y, v.cam.z);
  cam.rotation.set(0, 0, 0, "YXZ");
  cam.updateMatrixWorld();
  cam.near = n;
  cam.far = 400;
  cam.aspect = v.A;
  cam.fov = THREE.MathUtils.radToDeg(Math.atan(v.cam.t) - Math.atan(v.cam.b));
  cam.projectionMatrix.makePerspective(v.cam.l * n, v.cam.r * n, v.cam.t * n, v.cam.b * n, n, cam.far);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
}

/** ?an=5 の足し物: 中央の電車を照らす灯・奥の電車を照らす灯と、2・3 で電車を載せて横へ送る台（床の横向きのレールの上を走る） */
interface NaraRig {
  key: number;
  bag: Bag;
  root: THREE.Group;
  lights: THREE.PointLight[];
  /** 振り向きの途中だけ全体を明るくする光 */
  fill: THREE.HemisphereLight;
  tables: THREE.Group[];
  /** 今の床の線路の間隔（m）。無ければ元の間隔 */
  gap?: number;
}
/** 電車を照らす灯がホームの床で白く飛び、中央の電車より明るくなるので、床の材料だけ反射を落とす */
function dimFloor(w: HeroWorld, bag: Bag) {
  const done = new Map<THREE.Material, THREE.Material>();
  for (const o of w.backdrop.platforms)
    o.traverse((c) => {
      const m = (c as THREE.Mesh).material;
      const pool = m instanceof THREE.MeshBasicMaterial && m.blending === THREE.AdditiveBlending;
      if (!pool && (!(m instanceof THREE.MeshStandardMaterial) || m.emissiveIntensity > 1 || m.metalness > 0.5)) return;
      let d = done.get(m);
      if (!d) {
        const k = bag.add(m.clone());
        k.color.multiplyScalar(pool ? 0.5 : 0.24);
        // 鏡のような照り返しが白く飛ぶので、つやも消す
        if (k instanceof THREE.MeshStandardMaterial) {
          k.roughnessMap = null;
          k.roughness = 0.95;
        }
        done.set(m, (d = k));
      }
      (c as THREE.Mesh).material = d;
    });
}
function ensureNaraRig(w: HeroWorld, n: Narabe): NaraRig {
  if (w.naraRig?.key === n) return w.naraRig;
  if (w.naraRig) {
    w.scene.remove(w.naraRig.root);
    w.naraRig.bag.dispose();
  }
  const bag = new Bag();
  const root = new THREE.Group();
  root.name = "nara-rig";
  // 電車1本に灯1つ（顔の斜め前の上。横へ動いても奥へ下がっても付いていく）
  const lights = w.trains.map(() => {
    const l = new THREE.PointLight(KEY_COLOR, 12, 18, 1.2);
    root.add(l);
    return l;
  });
  const fill = new THREE.HemisphereLight(0xb9c6ee, 0x8a6a48, 0);
  root.add(fill);
  const tables: THREE.Group[] = [];
  if (n === 1) dimFloor(w, bag);
  // 1 は電車が線路の上だけを動くので、床はそのまま。2・3 はホームを外し、台と横向きのレールにする
  for (const o of w.backdrop.platforms) o.visible = n === 1;
  if (n === 1) w.backdrop.hideNearPosts(true);
  for (const t of w.trains)
    for (const c of t.model.children) if (c.position.x > 8.4) c.visible = n === 1; // 2・3 の客車は1両だけ
  if (n !== 1) {
    const steel = bag.add(new THREE.MeshStandardMaterial({ color: 0x3a4154, roughness: 0.6, metalness: 0.4 }));
    const rail = bag.add(new THREE.MeshStandardMaterial({ color: 0x9aa1b0, roughness: 0.3, metalness: 0.9 }));
    const brass = bag.add(new THREE.MeshStandardMaterial({ color: 0xc9a45c, roughness: 0.4, metalness: 0.7 }));
    const floor = bag.add(new THREE.MeshStandardMaterial({ color: 0x5a6172, roughness: 0.7, metalness: 0.5 }));
    const box = bag.add(new THREE.BoxGeometry(1, 1, 1));
    const add = (g: THREE.Group, m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const o = new THREE.Mesh(box, m);
      o.position.set(x, y, z);
      o.scale.set(sx, sy, sz);
      g.add(o);
    };
    const len = BODY_LEN[n] + 1.4;
    for (let i = 0; i < w.trains.length; i++) {
      const g = new THREE.Group();
      add(g, steel, 0, 0.06, -len / 2 + 1.4, 2.3, 0.08, len);
      for (const x of [-0.82, 0.82]) add(g, rail, x, 0.13, -len / 2 + 1.4, 0.09, 0.08, len);
      add(g, brass, 0, 0.07, 1.42, 2.3, 0.12, 0.06);
      root.add(g);
      tables.push(g);
    }
    for (let z = -5; z > -60; z -= 6) for (const o of [0, 0.7]) add(root, floor, 0, 0.012, z - o, 78, 0.02, 0.12);
  }
  w.scene.add(root);
  w.naraRig = { key: n, bag, root, lights, fill, tables };
  return w.naraRig;
}

/** 振り向きの途中の空の色 */
const TURN_SKY = new THREE.Color(0x3d5492);

/** ?an=5: 文字の層が決めた値のとおりに、電車を置き、カメラの枠をずらす（目の向きは正面のまま。景色はゆがまない） */
function placeNara(el: HTMLElement, w: HeroWorld, L: Layout, n: Narabe, lw: number, lh: number, yaw: number) {
  const rig = ensureNaraRig(w, n);
  // 振り向きの途中ほど大きい山（始めと終わりは 0。明るさが跳ねない）
  const mid = Math.sin(Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw))));
  rig.fill.intensity = mid * 14;
  // 何もない所が画面の大半になるので、空の色も途中だけ持ち上げる
  if (w.scene.background instanceof THREE.Color) w.scene.background.set(PAL.night).lerp(TURN_SKY, mid);
  w.scene.fog?.color.set(PAL.night).lerp(TURN_SKY, mid);
  L.trains.forEach((t, i) => {
    const line = ["train-media", "train-fc", "train-youtube", "train-sns"][i];
    const tr = w.trains.find((x) => x.key === line);
    if (!tr) return;
    const z = CAM_Z - t.d;
    tr.shift(z - TRAIN_NOSE_Z, t.X - tr.x0);
    rig.tables[i]?.position.set(t.X, 0, z);
    const lamp = rig.lights[i];
    // 横に離れた電車は、こちらから見える側の横の面にも当てる
    const side = Math.abs(L.cam.x - t.X) < 3 ? 1.6 : Math.max(-5, Math.min(5, (L.cam.x - t.X) * 0.5));
    lamp?.position.set(t.X + side, 4.2, z + 3.4 - Math.abs(side) * 0.4);
    // 奥の電車ほど強く（小さく見える分、色が分かるように）
    if (lamp) lamp.intensity = 12 + Math.min(34, Math.max(0, t.d - 5.6) * 3);
  });
  if (n === 1 && Math.abs((rig.gap ?? GAP) - L.gap) > 1e-4) {
    rig.gap = L.gap;
    w.backdrop.layGround(groundFor(L.gap));
  }
  if (n === 1)
    w.backdrop.thinPosts((x, z) => postThin(L, x, CAM_Z - z));
  const cam = w.camF;
  const k = 0.1;
  cam.position.set(L.cam.x, L.cam.y, CAM_Z);
  cam.rotation.set(0, 0, 0, "YXZ");
  cam.updateMatrixWorld();
  cam.near = k;
  cam.far = 400;
  cam.aspect = lw / lh;
  cam.fov = THREE.MathUtils.radToDeg(Math.atan(L.yh / L.F) + Math.atan((lh - L.yh) / L.F));
  cam.projectionMatrix.makePerspective((-L.p / L.F) * k, ((lw - L.p) / L.F) * k, (L.yh / L.F) * k, (-(lh - L.yh) / L.F) * k, k, cam.far);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  if (!import.meta.env.DEV) return;
  // 確かめ用（手元だけ。画面には出ない）: 立体の先頭の角を写した所と、文字の層の箱のずれ（px）
  let err = 0;
  L.trains.forEach((t, i) => {
    const tr = w.trains.find((x) => x.key === ["train-media", "train-fc", "train-youtube", "train-sns"][i]);
    if (!tr) return;
    const x = tr.model.position.x;
    const z = tr.model.position.z + 3.2 * TRAIN_SCALE;
    for (const [sx, y, ex, ey] of [
      [-1, BODY.TOP, t.nose.l, t.nose.t],
      [1, BODY.BOTTOM, t.nose.r, t.nose.b],
    ]) {
      _p.set(x + sx * BODY.HALF, y, z).project(cam);
      err = Math.max(err, Math.abs(((_p.x + 1) / 2) * lw - ex), Math.abs(((1 - _p.y) / 2) * lh - ey));
    }
  });
  el.dataset.naraErr = err.toFixed(2);
}

/** ?an=5 の振り向き: 先に上の階の高さまで上がり（上の階の床の手前なので突き抜けない）、上がりながら後ろを向き、最後に奥へ入る */
function blendNara(out: THREE.PerspectiveCamera, w: HeroWorld, yaw: number) {
  const a = w.camF;
  const b = w.camB;
  const yN = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  const u = Math.abs(yN) / Math.PI;
  const sm = (t: number) => {
    const c = Math.min(1, Math.max(0, t));
    return c * c * (3 - 2 * c);
  };
  const up = sm(u / 0.6);
  const go = sm((u - 0.55) / 0.45);
  const mix = sm((u - 0.1) / 0.8);
  out.position.set(lerp(a.position.x, b.position.x, mix), lerp(a.position.y, b.position.y, up), lerp(a.position.z, b.position.z, go));
  out.rotation.set(lerp(a.rotation.x, b.rotation.x, mix), Math.sign(yN || 1) * Math.PI * sm((u - 0.06) / 0.94), 0, "YXZ");
  out.updateMatrixWorld();
  const pa = a.projectionMatrix.elements;
  const pb = b.projectionMatrix.elements;
  const po = _pm.elements;
  for (let i = 0; i < 16; i++) po[i] = pa[i] + (pb[i] - pa[i]) * mix;
  out.projectionMatrix.copy(_pm);
  out.projectionMatrixInverse.copy(_pm).invert();
}

/** ?an=3: 電光掲示板を置き、電車を停める深さを合わせる（大きさや吹き出しが変わった時だけ計算し直す） */
function placeBoards(el: HTMLElement, w: HeroWorld, lw: number, lh: number) {
  const heights = boardHeights(el);
  if (!heights) return;
  const band = plateBand(el);
  const e0 = boardEdge(el, lw);
  const key = `${w.poseKey}|${heights.media},${heights.fc},${heights.youtube},${heights.sns}|${band.top}|${band.bottom}|${e0?.l},${e0?.r}`;
  if (key === w.boardKey) return;
  w.boardKey = key;
  const project = (p: V3): [number, number] => {
    _p.set(p[0], p[1], p[2]).project(w.camF);
    return [((_p.x + 1) / 2) * lw, ((1 - _p.y) / 2) * lh];
  };
  // 印なしの既定: 成り立つ置き方を選んで画面へ知らせる（平面の絵と同じ pickAuto）
  const edge = boardEdge(el, lw);
  if (el.dataset.auto === "1") writeAutoPick(el, pickAuto(el, { W: lw, band, project, edge }));
  const plan = planBoards({ variant: w.boards === "2" ? 2 : w.boards === "1" ? 1 : 3, W: lw, band, heights, project, edge });
  for (const t of w.trains) {
    const l = t.key.replace("train-", "") as BoardLine;
    if (l in plan.dz) t.shift(plan.dz[l]);
  }
  writeBoards(el, plan);
}

export function createHeroFrontType(shared: Shared): ElementType {
  function create(el: HTMLElement): ElementInstance {
    const w = acquire(shared);
    const camera = new THREE.PerspectiveCamera(70, 0.5, 0.1, 400);
    const points = new Map<string, THREE.Vector3>();
    for (const t of w.trains) points.set(t.key, t.anchor);
    for (const b of w.barriers) points.set(b.key, b.anchor);
    let time = 0;
    let placing = false;
    let lw = 0;
    let lh = 0;
    // ?an=4 の曲げ（振り向きの途中は曲げない）
    let warpOn: MiageView | null = null;
    // ?an=4 の、ホームの上に吊った発車案内の板（枠と吊り金具）。字は文字の層が平らなまま重ねる。吊り方（data-tsuri）が替わったら作り直す
    let hang: { group: THREE.Group; key: string; bag: Bag } | null = null;
    const dropHang = () => {
      if (!hang) return;
      w.scene.remove(hang.group);
      hang.bag.dispose();
      hang = null;
    };
    const ensureHang = (tsuri: 1 | 2) => {
      const key = `${tsuri}|${MIAGE_TUNE.hangY}`;
      if (hang?.key === key) return hang;
      dropHang();
      const bag = new Bag();
      const group = new THREE.Group();
      const frame = bag.add(new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.6, metalness: 0.2 }));
      const brass = bag.add(new THREE.MeshStandardMaterial({ color: 0xc9a45c, roughness: 0.35, metalness: 0.8 }));
      // 板の大きさ: 1台に1本は 2.4×0.7m、ホーム1つに1台は 3.4×1.1m。吊り金具は板の上から屋根の方へ 2.5m
      const bw = tsuri === 2 ? 3.4 : 2.4;
      const bh = tsuri === 2 ? 1.1 : 0.7;
      const board = bag.add(new THREE.BoxGeometry(bw, bh, 0.12));
      const edge = bag.add(new THREE.BoxGeometry(bw + 0.12, bh + 0.12, 0.08));
      const rod = bag.add(new THREE.CylinderGeometry(0.025, 0.025, 2.5, 6));
      for (const h of hangX(tsuri)) {
        const g = new THREE.Group();
        const y = MIAGE_TUNE.hangY + bh / 2;
        const back = new THREE.Mesh(edge, brass);
        back.position.set(0, 0, -0.03);
        g.add(back, new THREE.Mesh(board, frame));
        for (const sx of [-1, 1]) {
          const r = new THREE.Mesh(rod, brass);
          r.position.set((sx * bw) / 2 - sx * 0.2, bh / 2 + 1.25, 0);
          g.add(r);
        }
        g.position.set(h.x, y, MIAGE.HANG_Z);
        group.add(g);
      }
      w.scene.add(group);
      hang = { group, key, bag };
      return hang;
    };
    const place = () => {
      if (!lw || !lh) return;
      if (!placing) forgetAnchors(el);
      placing = true;
      writeAnchors(el, w.camF, lw, lh, points);
    };
    return {
      scene: w.scene,
      camera,
      layer: "hero",
      heroSide: "front",
      place,
      warp: () => (warpOn ? { A: warpOn.A, fs: warpOn.fs, fo: warpOn.fo, mag: warpOn.mag, floorE: warpOn.floorE, scale: Math.min(1.6, warpOn.mag) } : null),
      update(f: FrameInfo) {
        // カメラと札は、レイアウトの大きさで合わせる
        const nv = el.dataset.nara ? readLayout(el) : null;
        if (nv) {
          // ?an=5 の大きさは文字の層が測った値を使う（払っている間に毎コマ画面を測らない）
          if (lw !== nv.L.W || lh !== nv.L.H) {
            const bb = bubbleBox(el);
            if (bb) w.lay.front = bb;
          }
          lw = nv.L.W;
          lh = nv.L.H;
          w.lay.hang = 0;
        } else {
          lw = el.clientWidth || f.w;
          lh = el.clientHeight || f.h;
          const bb = bubbleBox(el);
          if (bb) w.lay.front = bb;
          w.lay.hang = Math.round(hangBottom(el));
        }
        w.boards = el.dataset.boards ?? "";
        const four = el.dataset.layout === "four";
        if (four !== w.four) {
          w.four = four;
          if (four && !w.trains.some((t) => t.outer)) {
            const added = w.addOuterTrains();
            w.trains.push(...added);
            for (const t of added) points.set(t.key, t.anchor);
          }
          for (const tr of w.trains) if (tr.outer) tr.model.visible = tr.glow.visible = tr.lamp.visible = four;
          for (const b of w.barriers) b.group.visible = !four;
        }
        w.miage = el.dataset.miage === "1";
        w.iki = el.dataset.iki === "2" ? 2 : el.dataset.iki === "3" ? 3 : 1;
        w.nara = nv ? nv.narabe : 0;
        computePoses(w, lw, lh);
        // 隠れている間に先に組み立てる時（stage.ts の data-3d-ahead）は、並びの値がまだ無い。灯りの数だけ先にそろえる
        if (!nv && el.dataset.nara && "3dAhead" in el.dataset) ensureNaraRig(w, Number(el.dataset.nara) as Narabe);
        if (nv) placeNara(el, w, nv.L, nv.narabe, lw, lh, f.turn ? f.turn.yaw : 0);
        if (four && w.boards) placeBoards(el, w, lw, lh);
        warpOn = null;
        if (w.miage) ensureHang(el.dataset.tsuri === "2" ? 2 : 1).group.visible = true;
        else if (hang) hang.group.visible = false;
        if (w.miage) {
          for (const t of w.trains) t.shift(0);
          // 中央の電車と上下の位置は、文字の層（../miageLayer.tsx）が決めて書いた値を読む（同じ写し方にするため）
          const fy = Number(el.dataset.focusY);
          const v = miageView(lw, lh, Number(el.dataset.focus ?? "1"), { ...MIAGE_TUNE, focusY: Number.isFinite(fy) ? fy : MIAGE_TUNE.focusY });
          setMiageCamera(w.camF, v);
          if (!f.turn) warpOn = v;
        }
        applyCamera(camera, w, "front", f);
        stepWorld(w, f, w.camF.fov);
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
            p.s.visible = isNew && steamOn && tr.model.visible;
            if (!p.s.visible) continue;
            const ph = (p.ph + time * 0.22) % 1;
            // 札の後ろに隠れきらないよう、高く上げて奥へ流す
            p.s.position.set(tr.chimney.x + Math.sin(ph * 5 + p.ph * 9) * 0.5 + ph * 0.8, tr.chimney.y + ph * 5.5, tr.chimney.z - ph * 4);
            const sc = 0.8 + ph * 3.6;
            p.s.scale.set(sc, sc, 1);
            (p.s.material as THREE.SpriteMaterial).opacity = 0.7 * Math.sin(Math.PI * Math.min(1, ph * 1.3)) * (1 - ph);
          }
        }
        // 札は、振り向きの途中でも着いた時の位置に置く（文字の層は振り向きの間は薄く消えている）
        if (f.place !== false) place();
        else placing = false;
      },
      dispose() {
        dropHang();
        forgetAnchors(el);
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
    let placing = false;
    let lw = 0;
    let lh = 0;
    const place = () => {
      if (!lw || !lh) return;
      if (!placing) forgetAnchors(el);
      placing = true;
      writeAnchors(el, w.camB, lw, lh, points);
    };
    return {
      scene: w.scene,
      camera,
      layer: "hero",
      heroSide: "back",
      place,
      update(f: FrameInfo) {
        lw = el.clientWidth || f.w;
        lh = el.clientHeight || f.h;
        const bi = backInputs(el);
        if (Number.isFinite(bi.bubbleTop)) {
          w.lay.backBubble = bi.bubbleTop;
          w.lay.backStack = shopPlateStack(el);
        }
        w.lay.backCeil = bi.ceil;
        w.lay.backSlots = bi.slots;
        w.lay.backFeetMin = bi.feetMin;
        w.lay.backRow = bi.row && lw > 0 ? { l: Math.round(bi.row.l) / lw, r: Math.round(bi.row.r) / lw } : undefined;
        computePoses(w, lw, lh);
        // ?an=3 の「店の並びの端」の掲示板は、7区画目の店と同じ大きさの箱に置く
        const bb = w.lay.backBoard;
        const toPx = (x: number, y: number, z: number) => {
          _p.set(x, y, z).project(w.camB);
          return [((_p.x + 1) / 2) * lw, ((1 - _p.y) / 2) * lh] as const;
        };
        // 確かめ用: 店の体の範囲（画面には出ない。?an=3 の時だけ）
        const row = w.lay.shopRow;
        if (bi.mise && row) {
          const v = JSON.stringify(row.xs.map((x) => [toPx(x + row.w / 2, DECK_Y + row.h, row.z), toPx(x - row.w / 2, DECK_Y, row.z)].flat().map(Math.round)));
          if (el.dataset.shopBoxes !== v || el.dataset.foldFor !== foldKey(el)) {
            el.dataset.shopBoxes = v;
            // 広い画面で名札が隣とぶつかる時は折る
            writePlateFold(el, row.xs.map((x) => toPx(x, DECK_Y, row.z)[0]));
          }
        }
        if (bi.mise === 2 && bb) {
          const a = toPx(bb.x + bb.w / 2, DECK_Y + bb.h, bb.z);
          const b = toPx(bb.x - bb.w / 2, DECK_Y, bb.z);
          writeBackBoard(el, { l: Math.min(a[0], b[0]), r: Math.max(a[0], b[0]), t: Math.min(a[1], b[1]), b: Math.max(a[1], b[1]) });
        }
        applyCamera(camera, w, "back", f);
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
        if (f.place !== false) place();
        else placing = false;
      },
      dispose() {
        forgetAnchors(el);
        release(shared);
      },
    };
  }
  return { create, dispose() {} };
}
