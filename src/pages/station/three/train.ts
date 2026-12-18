// 列車：蒸気機関車＋客車1両（車体色は data-color）
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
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

export interface TrainType extends ElementType {
  buildModel(
    ibag: Bag,
    paint: THREE.Material,
    paintDark: THREE.Material,
    coaches?: number,
  ): {
    train: THREE.Group;
    wheels: { g: THREE.Group; r: number }[];
    rod: THREE.Mesh;
    headMat: THREE.MeshStandardMaterial;
    headHalo: THREE.Sprite;
    cabHalo: THREE.Sprite;
  };
}

export function createTrainType(shared: Shared): TrainType {
  const { kit } = shared;
  const bag = new Bag();
  const M = makeMaterials(bag, kit);
  const windowMat = bag.add(
    new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: kit.window, emissiveIntensity: 1.5 }),
  );
  const roofMat = bag.add(new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 0.55, metalness: 0.3 }));
  const steamMat = bag.add(
    new THREE.SpriteMaterial({ map: kit.smoke, color: 0xc9cfdc, transparent: true, opacity: 0, depthWrite: false }),
  );

  // ---- 共有ジオメトリ ----
  const G = {
    box: bag.add(new THREE.BoxGeometry(1, 1, 1)),
    boiler: bag.add(new THREE.CylinderGeometry(0.56, 0.56, 3.1, 32, 1).rotateZ(Math.PI / 2)),
    smokebox: bag.add(new THREE.CylinderGeometry(0.6, 0.6, 0.62, 32, 1).rotateZ(Math.PI / 2)),
    band: bag.add(new THREE.TorusGeometry(0.575, 0.03, 6, 40).rotateY(Math.PI / 2)),
    door: bag.add(new THREE.CylinderGeometry(0.5, 0.52, 0.06, 32).rotateZ(Math.PI / 2)),
    chimney: bag.add(
      new THREE.LatheGeometry(
        [[0, 0], [0.2, 0], [0.16, 0.1], [0.15, 0.45], [0.2, 0.62], [0.27, 0.72], [0.27, 0.8], [0.0, 0.8]].map(
          ([x, y]) => new THREE.Vector2(x, y),
        ),
        20,
      ),
    ),
    chimneyRim: bag.add(new THREE.TorusGeometry(0.26, 0.035, 6, 24).rotateX(Math.PI / 2)),
    dome: bag.add(
      new THREE.LatheGeometry(
        [[0, 0.42], [0.12, 0.41], [0.22, 0.34], [0.26, 0.22], [0.27, 0], [0.34, -0.1], [0, -0.1]].map(
          ([x, y]) => new THREE.Vector2(x, y),
        ),
        24,
      ),
    ),
    buffer: bag.add(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 12).rotateZ(Math.PI / 2)),
    bufferHead: bag.add(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 16).rotateZ(Math.PI / 2)),
    lamp: bag.add(new THREE.CylinderGeometry(0.11, 0.11, 0.2, 10).rotateZ(Math.PI / 2)),
    rod: bag.add(new THREE.BoxGeometry(2.45, 0.07, 0.05)),
  };
  // 車輪（円盤＋真鍮の縁＋スポーク＋カウンターウェイト）
  const makeWheelGeo = (r: number) => {
    const disc = new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.06, 28).rotateX(Math.PI / 2);
    const tire = new THREE.TorusGeometry(r * 0.92, r * 0.09, 8, 36);
    const hub = new THREE.CylinderGeometry(r * 0.18, r * 0.18, 0.16, 12).rotateX(Math.PI / 2);
    const spokes: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.BoxGeometry(r * 0.08, r * 0.82, 0.05);
      sp.translate(0, r * 0.42, 0.04);
      sp.rotateZ((i / 10) * Math.PI * 2);
      spokes.push(sp);
    }
    const cw = new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.05, 16, 1, false, -0.7, 1.4).rotateX(Math.PI / 2);
    cw.translate(0, 0, 0.06);
    const iron = mergeGeometries([disc, ...spokes, hub, cw]);
    const brass = tire;
    disc.dispose();
    hub.dispose();
    cw.dispose();
    spokes.forEach((s) => s.dispose());
    return { iron: bag.add(iron), brass: bag.add(brass) };
  };
  const bigWheel = makeWheelGeo(0.55);
  const smallWheel = makeWheelGeo(0.32);
  // 客車の丸屋根
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.95, 0);
  roofShape.quadraticCurveTo(-0.95, 0.32, 0, 0.38);
  roofShape.quadraticCurveTo(0.95, 0.32, 0.95, 0);
  roofShape.lineTo(-0.95, 0);
  const coachRoofGeo = bag.add(
    new THREE.ExtrudeGeometry(roofShape, { depth: 5.6, bevelEnabled: false, curveSegments: 10 }).rotateY(Math.PI / 2),
  );
  const cabRoofShape = new THREE.Shape();
  cabRoofShape.moveTo(-0.85, 0);
  cabRoofShape.quadraticCurveTo(0, 0.28, 0.85, 0);
  cabRoofShape.lineTo(-0.85, 0);
  const cabRoofGeo = bag.add(
    new THREE.ExtrudeGeometry(cabRoofShape, { depth: 1.6, bevelEnabled: false, curveSegments: 8 }).rotateY(Math.PI / 2),
  );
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

  // 機関車＋客車の形だけを作る（線路・影・湯気は含まない）。前は -x
  function buildModel(ibag: Bag, paint: THREE.Material, paintDark: THREE.Material, coaches = 1) {
    const train = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      train.add(m);
      return m;
    };

    // ---- 機関車（前は -x） ----
    add(G.box, M.ironDark, -0.1, 0.62, 0, 5.4, 0.3, 1.25); // 台枠
    add(G.box, paintDark, -2.85, 0.62, 0, 0.12, 0.5, 1.5); // 前の緩衝梁
    for (const z of [-0.5, 0.5]) {
      add(G.buffer, M.iron, -3.05, 0.66, z);
      add(G.bufferHead, M.brass, -3.2, 0.66, z);
    }
    add(G.boiler, paint, -0.95, 1.36, 0);
    for (const x of [-2.0, -0.95, 0.1]) add(G.band, M.brass, x, 1.36, 0);
    add(G.smokebox, M.iron, -2.75 + 0.31, 1.36, 0);
    add(G.door, M.ironDark, -2.76, 1.36, 0);
    add(G.band, M.brass, -2.74, 1.36, 0, 0.6, 0.92, 0.92);
    add(G.chimney, M.iron, -2.35, 1.82, 0);
    add(G.chimneyRim, M.brass, -2.35, 2.6, 0);
    add(G.dome, M.brass, -0.95, 1.92, 0, 1, 0.9, 1);
    add(G.dome, M.brass, 0.25, 1.88, 0, 0.55, 0.7, 0.55); // 安全弁
    add(G.lamp, M.iron, -2.95, 2.0, 0.0);
    const headMat = ibag.add(M.lampGlass.clone());
    add(G.door, headMat, -3.06, 2.0, 0, 1, 0.18, 0.18);
    const headHalo = makeHalo(kit, ibag, 0xffcf8a, 0.9, 0.7);
    headHalo.position.set(-3.15, 2.0, 0);
    train.add(headHalo);
    // 走り板（ランボード）と真鍮の縁
    add(G.box, M.ironDark, -0.95, 0.86, 0, 4.0, 0.05, 1.45);
    add(G.box, M.brass, -0.95, 0.86, 0.73, 4.0, 0.05, 0.02);
    add(G.box, M.brass, -0.95, 0.86, -0.73, 4.0, 0.05, 0.02);
    // 運転室
    add(G.box, paint, 1.45, 1.55, 0, 1.5, 1.5, 1.5);
    add(G.box, paintDark, 1.45, 0.92, 0, 1.52, 0.24, 1.52);
    add(G.box, M.brass, 1.45, 1.06, 0.765, 1.5, 0.03, 0.02);
    add(cabRoofGeo, roofMat, 0.6, 2.3, 0, 1, 1, 1.15).position.set(0.6, 2.3, 0);
    add(G.box, windowMat, 1.45, 1.85, 0.762, 0.62, 0.5, 0.004); // 側窓
    add(G.box, M.brass, 1.45, 1.85, 0.756, 0.7, 0.58, 0.006);
    add(G.box, windowMat, 0.69, 1.9, 0.35, 0.02, 0.36, 0.34); // 前窓
    add(G.box, windowMat, 0.69, 1.9, -0.35, 0.02, 0.36, 0.34);
    const cabHalo = makeHalo(kit, ibag, 0xffb870, 1.3, 0.35);
    cabHalo.position.set(1.45, 1.85, 0.9);
    train.add(cabHalo);

    // 車輪
    interface Wheel { g: THREE.Group; r: number }
    const wheels: Wheel[] = [];
    const addWheel = (wg: { iron: THREE.BufferGeometry; brass: THREE.BufferGeometry }, r: number, x: number, z: number) => {
      const g = new THREE.Group();
      g.position.set(x, r, z);
      g.add(new THREE.Mesh(wg.iron, M.iron), new THREE.Mesh(wg.brass, M.brass));
      if (z < 0) g.rotation.y = Math.PI;
      train.add(g);
      wheels.push({ g, r });
    };
    for (const z of [0.66, -0.66]) {
      addWheel(smallWheel, 0.32, -2.45, z);
      for (const x of [-1.45, -0.25, 0.95]) addWheel(bigWheel, 0.55, x, z);
    }
    // 連結棒（車輪の回転に合わせて動く）
    const rod = add(G.rod, M.brassLight, -0.25, 0.55, 0.78);

    // ---- 客車（coaches 両） ----
    for (let ci = 0; ci < coaches; ci++) {
      const cx = 5.6 + ci * 5.95;
      add(G.box, M.ironDark, cx, 0.58, 0, 5.6, 0.26, 1.3);
      add(G.box, paint, cx, 1.55, 0, 5.6, 1.6, 1.9);
      add(G.box, paintDark, cx, 0.92, 0, 5.62, 0.34, 1.92);
      add(G.box, M.brass, cx, 1.12, 0.962, 5.6, 0.035, 0.02); // 腰の真鍮線
      add(G.box, M.brass, cx, 2.3, 0.962, 5.6, 0.03, 0.02);
      add(coachRoofGeo, roofMat, cx - 2.9, 2.35, 0, 1, 1, 1.06).position.set(cx - 2.9, 2.35, 0);
      const winXs = [-2.1, -1.26, -0.42, 0.42, 1.26, 2.1];
      for (const wx of winXs) {
        add(G.box, windowMat, cx + wx, 1.72, 0.962, 0.56, 0.62, 0.004);
        add(G.box, M.brass, cx + wx, 1.72, 0.956, 0.64, 0.7, 0.006);
      }
      for (const wx of [-1.7, 0, 1.7]) {
        const h = makeHalo(kit, ibag, 0xffb870, 1.5, 0.28);
        h.position.set(cx + wx, 1.72, 1.1);
        train.add(h);
      }
      for (const z of [-0.5, 0.5]) {
        add(G.buffer, M.iron, cx - 2.95, 0.66, z);
        add(G.bufferHead, M.brass, cx - 3.1, 0.66, z);
      }
      for (const z of [0.6, -0.6]) for (const x of [cx - 2.0, cx - 1.2, cx + 1.2, cx + 2.0]) addWheel(smallWheel, 0.32, x, z);
      // 台車の側枠
      for (const bx of [cx - 1.6, cx + 1.6]) add(G.box, M.ironDark, bx, 0.38, 0.72, 1.4, 0.16, 0.06);
    }

    return { train, wheels, rod, headMat, headHalo, cabHalo };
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

    const { train, wheels, rod } = buildModel(ibag, paint, paintDark, 1);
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

    // ---- 煙突からの湯気 ----
    interface Puff { s: THREE.Sprite; age: number; life: number; vx: number; vy: number; size: number; alive: boolean }
    const puffs: Puff[] = [];
    for (let i = 0; i < 18; i++) {
      const s = new THREE.Sprite(ibag.add(steamMat.clone()));
      s.visible = false;
      train.add(s);
      puffs.push({ s, age: 0, life: 1, vx: 0, vy: 0, size: 1, alive: false });
    }
    let spawnAcc = 0;
    const spawn = (moving: boolean, dirX: number) => {
      const p = puffs.find((q) => !q.alive);
      if (!p) return;
      p.alive = true;
      p.age = 0;
      p.life = moving ? 1.6 : 2.6;
      p.vx = moving ? -dirX * 1.4 : 0.15;
      p.vy = moving ? 1.3 : 0.45;
      p.size = moving ? 0.7 : 0.45;
      p.s.position.set(-2.35, 2.7, 0);
      p.s.visible = true;
    };

    let lastX: number | null = null;
    let speed = 0; // px/s（滑らかにした値）
    let angle = 0;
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

        // 動きの検出（前フレームとの位置の差）
        const raw = lastX === null || f.dt <= 0 ? 0 : (f.x - lastX) / f.dt;
        lastX = f.x;
        speed += (raw - speed) * Math.min(1, f.dt * 10);
        const moving = Math.abs(speed) > 8;
        if (!f.reduced) {
          const v = (speed * FRAME_W) / Math.max(1, f.w); // world/s
          const steamOn = !f.lite;
          angle -= (v / 0.55) * f.dt;
          for (const w of wheels) w.g.rotation.z = (w.g.rotation.y ? -1 : 1) * angle * (0.55 / w.r);
          // 湯気
          spawnAcc += steamOn ? f.dt * (moving ? 9 : 1.4) : 0;
          while (spawnAcc > 1) {
            spawnAcc -= 1;
            spawn(moving, Math.sign(speed) || 1);
          }
          for (const p of puffs) {
            if (!p.alive) continue;
            p.age += f.dt;
            const k = p.age / p.life;
            if (k >= 1) {
              p.alive = false;
              p.s.visible = false;
              continue;
            }
            p.s.position.x += p.vx * f.dt;
            p.s.position.y += p.vy * f.dt * (1 - k * 0.6);
            const sc = p.size * (1 + k * 2.4);
            p.s.scale.set(sc, sc, 1);
            (p.s.material as THREE.SpriteMaterial).opacity = 0.75 * Math.sin(Math.PI * Math.min(1, k * 1.4)) * (1 - k);
          }
        } else {
          for (const p of puffs) {
            p.alive = false;
            p.s.visible = false;
          }
        }
        // 連結棒は先頭の動輪のクランクに追従
        const cr = 0.22;
        rod.position.set(-0.25 + Math.cos(angle) * cr, 0.55 + Math.sin(angle) * cr, 0.78);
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
