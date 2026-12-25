// 電車：先頭の1両＋後ろの車両（車体色は data-color）
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  Bag,
  addElementRig,
  fitCamera,
  makeContactShadow,
  makeHalo,
  makeMaterials,
  orbitDir,
  type ElementInstance,
  type ElementType,
  type FrameInfo,
  type Shared,
} from "./common";

const FRAME_W = 13.0;
const FRAME_H = FRAME_W / (320 / 96);
const TARGET = new THREE.Vector3(2.75, 1.45, 0);
// 真横から少し見下ろす。線路が画面で水平に見えるよう x の向きは付けない（電車が滑っても車輪がレールから外れない）
const BASE_DIR = new THREE.Vector3(0, 0.22, 1).normalize();
const GAUGE = 0.63; // レールの中心（車輪は ±0.6〜0.66）
const TRACK_L = 90;
const SLEEPER_GAP = 0.62;

const HALF_L = 2.8; // 1両の長さの半分
const HALF_W = 0.77; // 車体の幅の半分
const LEAD_X = -0.4; // 先頭の1両の真ん中（先頭の面は x = -3.2）
export const LAMP_Y = 0.84; // 前照灯の高さ（模型の単位）
const LAMP_Z = 0.46; // 前照灯の左右の位置

/** 丸い角の四角を、高さごとに少しずつ縮めて積んだ形（steps は [高さ, 内側へ縮める量]）。車体・屋根・帯・前の覆いに使う */
function hull(x0: number, x1: number, w: number, r: number, steps: [number, number][], cap = false): THREE.BufferGeometry {
  const SEG = 5;
  const n = (SEG + 1) * 4;
  const pos: number[] = [];
  for (const [y, d] of steps)
    for (let q = 0; q < 4; q++)
      for (let i = 0; i <= SEG; i++) {
        const a = ((q + i / SEG) * Math.PI) / 2;
        const cx = q === 0 || q === 3 ? x1 - d - r : x0 + d + r;
        const cz = q < 2 ? w - d - r : -(w - d - r);
        pos.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r);
      }
  const idx: number[] = [];
  for (let k = 0; k + 1 < steps.length; k++)
    for (let i = 0; i < n; i++) {
      const a = k * n + i;
      const b = k * n + ((i + 1) % n);
      idx.push(a, a + n, b, b, a + n, b + n);
    }
  if (cap) {
    const t = (steps.length - 1) * n;
    for (let i = 1; i + 1 < n; i++) idx.push(t, t + i + 1, t + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const out = toCreasedNormals(g, 0.6);
  g.dispose();
  return out;
}
const boxAt = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z);
/** 同じ材料の部品を1つにまとめる（uv は模様を貼る窓だけ残す） */
function join(list: THREE.BufferGeometry[], uv = false): THREE.BufferGeometry {
  const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
  if (!uv) for (const g of flat) g.deleteAttribute("uv");
  const out = mergeGeometries(flat);
  for (const g of [...list, ...flat]) g.dispose();
  return out;
}

export interface TrainType extends ElementType {
  buildModel(
    ibag: Bag,
    paint: THREE.Material,
    paintDark: THREE.Material,
    coaches?: number,
  ): {
    train: THREE.Group;
    /** 前照灯のガラス（左右で1つ）と、左右の光の輪。作った時は消えている */
    headMat: THREE.MeshStandardMaterial;
    headHalos: THREE.Sprite[];
  };
}

export function createTrainType(shared: Shared): TrainType {
  const { kit } = shared;
  const bag = new Bag();
  const M = makeMaterials(bag, kit);
  const windowMat = bag.add(
    new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: kit.window, emissiveIntensity: 1.5 }),
  );
  const roofMat = bag.add(new THREE.MeshStandardMaterial({ color: 0x343b4a, roughness: 0.6, metalness: 0.2 }));
  // 前の窓：模様の絵は貼らない（平らな面に細かい模様を貼ると、端末によって粒が見えるため）
  const glassMat = bag.add(new THREE.MeshStandardMaterial({ color: 0x0b1018, roughness: 0.22, metalness: 0.1, envMapIntensity: 0.6 }));

  // ---- 1両ぶんの形（真ん中が x = 0。4両で同じ物を使う） ----
  const wheel = (x: number, z: number) => new THREE.CylinderGeometry(0.3, 0.3, 0.1, 20).rotateX(Math.PI / 2).translate(x, 0.3, z);
  const pane = (z0: number, z1: number, y0: number, y1: number, r: number) => {
    const p = new THREE.Shape();
    p.moveTo(z0 + r, y0);
    p.lineTo(z1 - r, y0);
    p.quadraticCurveTo(z1, y0, z1, y0 + r);
    p.lineTo(z1, y1 - r);
    p.quadraticCurveTo(z1, y1, z1 - r, y1);
    p.lineTo(z0 + r, y1);
    p.quadraticCurveTo(z0, y1, z0, y1 - r);
    p.lineTo(z0, y0 + r);
    p.quadraticCurveTo(z0, y0, z0 + r, y0);
    return new THREE.ShapeGeometry(p, 4).rotateY(-Math.PI / 2);
  };
  const lamps = (r: number, x: number) =>
    join([-LAMP_Z, LAMP_Z].map((z) => new THREE.CylinderGeometry(r, r, 0.04, 28).rotateZ(Math.PI / 2).translate(x, LAMP_Y, z)));
  const DOORS = [-1.4, 1.4];
  const G = {
    body: bag.add(hull(-HALF_L, HALF_L, HALF_W, 0.16, [[0.5, 0.05], [0.58, 0], [1.7, 0], [1.8, 0.035], [1.88, 0.1]])),
    // 屋根と、その上の室外機2つ
    roof: bag.add(
      join([
        hull(-HALF_L, HALF_L, HALF_W, 0.16, [[1.88, 0.1], [1.94, 0.2], [1.99, 0.36], [2.02, 0.6]], true),
        ...[-1.3, 1.3].map((x) => boxAt(x, 2.03, 0, 1.1, 0.14, 0.8)),
      ]),
    ),
    // 扉・窓・帯は車体を貫く形にして、左右の両側に同時に出す
    doors: bag.add(join(DOORS.map((x) => boxAt(x, 1.16, 0, 0.76, 1.08, HALF_W * 2 + 0.012)))),
    windows: bag.add(
      join(
        [
          ...[-0.48, 0.48].map((x) => boxAt(x, 1.43, 0, 0.78, 0.46, HALF_W * 2 + 0.024)),
          ...[-2.25, 2.25].map((x) => boxAt(x, 1.43, 0, 0.66, 0.46, HALF_W * 2 + 0.024)),
          ...DOORS.flatMap((x) => [-0.17, 0.17].map((o) => boxAt(x + o, 1.41, 0, 0.24, 0.42, HALF_W * 2 + 0.024))),
        ],
        true,
      ),
    ),
    band: bag.add(hull(-HALF_L - 0.015, HALF_L + 0.015, HALF_W + 0.015, 0.17, [[1.06, 0], [1.1, 0]])),
    // 床下：台枠・機械の箱・台車・小さい車輪
    under: bag.add(
      join([
        boxAt(0, 0.5, 0, 5.3, 0.2, 1.36),
        boxAt(0, 0.34, 0, 1.7, 0.3, 1.24),
        ...[-1.9, 1.9].flatMap((x) => [
          ...[-0.68, 0.68].map((z) => boxAt(x, 0.34, z, 1.3, 0.14, 0.06)),
          ...[-0.42, 0.42].flatMap((o) => [-0.6, 0.6].map((z) => wheel(x + o, z))),
        ]),
      ]),
    ),
    // 後ろの車両の前に付く、車両と車両のつなぎ
    joint: bag.add(boxAt(-HALF_L - 0.18, 1.15, 0, 0.44, 1.2, 0.9)),
    // 先頭の下の覆いと連結器
    skirt: bag.add(
      join([
        hull(-HALF_L + 0.05, -1.9, 0.71, 0.14, [[0.1, 0.07], [0.52, 0]]),
        boxAt(-HALF_L + 0.12, 0.38, 0, 0.24, 0.16, 0.22),
      ]),
    ),
    // 先頭の面に付く物（x = 0 が先頭の面。前は -x）
    glass: bag.add(join([pane(-0.62, -0.03, 1.2, 1.68, 0.06), pane(0.03, 0.62, 1.2, 1.68, 0.06)])),
    lampRim: bag.add(lamps(0.15, 0)),
    lampGlass: bag.add(lamps(0.12, -0.012)),
  };
  const shadowProto = { w: 12.5, d: 1.7 };

  // ---- 線路（ホームの枠いっぱいに伸び、電車と一緒には動かない） ----
  const ballastMat = bag.add(
    new THREE.MeshStandardMaterial({ color: 0x9a948c, map: kit.gravel, emissive: 0x2a2219, emissiveMap: kit.gravel, roughness: 0.95, metalness: 0 }),
  );
  const sleeperMat = bag.add(new THREE.MeshStandardMaterial({ color: 0x5a4230, map: kit.wood, emissive: 0x140d08, roughness: 0.85, metalness: 0 }));
  const railMat = bag.add(new THREE.MeshStandardMaterial({ color: 0x3a3f4a, metalness: 0.85, roughness: 0.45, envMapIntensity: 0.8 }));
  const railHeadMat = bag.add(
    new THREE.MeshStandardMaterial({ color: 0xb8bcc6, metalness: 1, roughness: 0.22, envMapIntensity: 1.4, emissive: 0x5a4a32 }),
  );
  const ballastShape = new THREE.Shape();
  ballastShape.moveTo(-1.7, -0.4);
  ballastShape.lineTo(1.7, -0.4);
  ballastShape.lineTo(1.2, -0.17);
  ballastShape.lineTo(-1.2, -0.17);
  ballastShape.closePath();
  const ballastGeo = bag.add(
    new THREE.ExtrudeGeometry(ballastShape, { depth: TRACK_L, bevelEnabled: false, UVGenerator: undefined })
      .rotateY(Math.PI / 2)
      .translate(-TRACK_L / 2, 0, 0),
  );
  // 砂利の模様は 1.2 単位ごとに繰り返す
  {
    const pos = ballastGeo.getAttribute("position") as THREE.BufferAttribute;
    const uv = ballastGeo.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 1.2, (pos.getZ(i) + pos.getY(i) * 0.6) / 1.2);
    uv.needsUpdate = true;
  }
  const sleeperGeo = bag.add(new THREE.BoxGeometry(0.24, 0.08, 1.95));
  const railWebGeo = bag.add(new THREE.BoxGeometry(TRACK_L, 0.1, 0.035));
  const railFootGeo = bag.add(new THREE.BoxGeometry(TRACK_L, 0.02, 0.13));
  const railHeadGeo = bag.add(new THREE.BoxGeometry(TRACK_L, 0.04, 0.075));
  const plateGeo = bag.add(new THREE.BoxGeometry(0.2, 0.015, 0.2));
  const nSleepers = Math.floor(TRACK_L / SLEEPER_GAP);

  // 電車の形だけを作る（線路・影は含まない）。前は -x。部品は車両ごとに1つの物にし、位置の x を車両の真ん中にする
  function buildModel(ibag: Bag, paint: THREE.Material, paintDark: THREE.Material, coaches = 1) {
    const train = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.x = x;
      train.add(m);
    };
    const car = (x: number) => {
      add(G.body, paint, x);
      add(G.roof, roofMat, x);
      add(G.doors, paintDark, x);
      add(G.windows, windowMat, x);
      add(G.band, M.brass, x);
      add(G.under, M.ironDark, x);
    };

    // ---- 先頭の1両 ----
    car(LEAD_X);
    add(G.skirt, M.ironDark, LEAD_X);
    const face = LEAD_X - HALF_L;
    add(G.glass, glassMat, face - 0.012);
    add(G.lampRim, M.brass, face);
    // 前照灯：消えている時はガラスが暗い灰色に見える（光らせるのは使う側）
    const headMat = ibag.add(M.lampGlass.clone());
    headMat.color.set(0x39455a);
    headMat.emissiveIntensity = 0;
    add(G.lampGlass, headMat, face);
    const headHalos = [-LAMP_Z, LAMP_Z].map((z) => {
      const h = makeHalo(kit, ibag, 0xffcf8a, 1.3, 0.95);
      h.position.set(face - 0.1, LAMP_Y, z);
      h.visible = false;
      train.add(h);
      return h;
    });

    // ---- 後ろの車両（coaches 両） ----
    for (let ci = 0; ci < coaches; ci++) {
      const cx = 5.6 + ci * 5.95;
      car(cx);
      add(G.joint, M.ironDark, cx);
    }

    return { train, headMat, headHalos };
  }

  function create(el: HTMLElement): ElementInstance {
    const ibag = new Bag();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(16, 3.3, 0.5, 300);
    const rig = addElementRig(scene);
    const paint = ibag.add(
      new THREE.MeshPhysicalMaterial({ color: 0x6b1f2a, roughness: 0.42, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.25 }),
    );
    const paintDark = ibag.add(paint.clone());
    let colorKey = "";
    const applyColor = () => {
      const c = el.dataset.color ?? "#6b1f2a";
      if (c === colorKey) return;
      colorKey = c;
      try {
        paint.color.set(c);
      } catch {
        paint.color.set(0x6b1f2a);
      }
      paintDark.color.copy(paint.color).multiplyScalar(0.55);
    };
    applyColor();

    const { train } = buildModel(ibag, paint, paintDark, 1);
    scene.add(train);

    // 線路は別の場面に置き、ホームの枠に対して止めて描く（電車の場面より先に描く）
    const trackScene = new THREE.Scene();
    const trackCam = new THREE.PerspectiveCamera(camera.fov, 3.3, camera.near, camera.far);
    const trackRig = addElementRig(trackScene);
    const track = new THREE.Group();
    track.position.x = TARGET.x;
    trackScene.add(track);
    track.add(new THREE.Mesh(ballastGeo, ballastMat));
    const sleepers = new THREE.InstancedMesh(sleeperGeo, sleeperMat, nSleepers);
    const plates = new THREE.InstancedMesh(plateGeo, M.ironDark, nSleepers * 2);
    const _m = new THREE.Matrix4();
    for (let i = 0; i < nSleepers; i++) {
      const x = -TRACK_L / 2 + (i + 0.5) * SLEEPER_GAP;
      _m.makeTranslation(x, -0.13, 0);
      sleepers.setMatrixAt(i, _m);
      _m.makeTranslation(x, -0.085, GAUGE);
      plates.setMatrixAt(i * 2, _m);
      _m.makeTranslation(x, -0.085, -GAUGE);
      plates.setMatrixAt(i * 2 + 1, _m);
    }
    track.add(sleepers, plates);
    for (const z of [-GAUGE, GAUGE]) {
      const foot = new THREE.Mesh(railFootGeo, railMat);
      foot.position.set(0, -0.07, z);
      const web = new THREE.Mesh(railWebGeo, railMat);
      web.position.set(0, -0.045, z);
      const head = new THREE.Mesh(railHeadGeo, railHeadMat);
      head.position.set(0, -0.02, z);
      track.add(foot, web, head);
    }
    const trackShadow = makeContactShadow(kit, ibag, TRACK_L, 3.0, 0.5);
    trackShadow.position.y = -0.395;
    track.add(trackShadow);
    const underLayer = { scene: trackScene, camera: trackCam };

    const shadow = makeContactShadow(kit, ibag, shadowProto.w, shadowProto.d, 0.85);
    shadow.position.set(2.7, 0.0, 0);
    scene.add(shadow);

    const dir = new THREE.Vector3();

    const inst: ElementInstance = {
      scene,
      camera,
      viewport: "clip",
      under: null,
      update(f: FrameInfo) {
        applyColor();
        const aspect = f.w / f.h;
        // 横の回り込みはしない（線路が傾くと車輪がレールから浮く）
        orbitDir(BASE_DIR, 0, f.orbitPitch, dir);
        const ext = f.ext;
        fitCamera(camera, aspect, FRAME_W, FRAME_H, TARGET, dir, ext ? { ...ext, w: f.w } : null);
        camera.updateMatrixWorld();
        rig.align(camera, TARGET);
        // 線路：同じ位置のカメラで、窓だけホームの枠の真ん中に置いたまま描く。電車の窓だけが左右に動く
        if (ext) {
          const m = (ext.l + ext.r) / 2;
          fitCamera(trackCam, aspect, FRAME_W, FRAME_H, TARGET, dir, { l: m, r: m, t: ext.t, b: ext.b, w: f.w });
          trackCam.updateMatrixWorld();
          trackRig.align(trackCam, TARGET);
          inst.under = underLayer;
        } else {
          inst.under = null;
        }
      },
      dispose() {
        ibag.dispose();
      },
    };
    return inst;
  }

  return {
    create,
    buildModel,
    dispose() {
      bag.dispose();
    },
  };
}
