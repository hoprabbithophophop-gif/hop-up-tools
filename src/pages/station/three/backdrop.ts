// 背景：夜の大きな吹き抜けの駅。
// 表＝上の通路（改札のある橋上デッキ）の手すりから、下のホームとガラスの上屋を見下ろす。
// 裏＝同じデッキで振り返り、2階建てのガラス張りの店の並びを見る。頭上は鉄骨トラスのアーチ屋根と天窓
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Bag, FILL_GROUND, FILL_SKY, KEY_COLOR, KEY_DIR, PAL } from "./common";
import { rng, type TextureKit } from "./textures";

export interface Backdrop {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** 1階のホーム・線路・灯柱と光だまり（床と壁は除く）。?an=5 の、電車が横へ移る並べ方の時だけ隠す */
  platforms: THREE.Object3D[];
  /** 視点のすぐ前に立つ灯柱と灯を隠す・戻す（?an=5。1階に立つと画面をふさぐ） */
  hideNearPosts(on: boolean): void;
  /** ホームの灯柱を1本ずつ細くする（?an=5）。of(横, 奥行きの位置) は 0 = 消す 〜 1 = 元の太さ */
  thinPosts(of: (x: number, z: number) => number): void;
  /** 線路とホームと灯柱を、横の間隔だけ替えて並べ直す（?an=5 の縦に持ったスマホ。呼ばなければ元の並びのまま） */
  layGround(g: { tracks: number[]; plats: number[]; widths: number[] }): void;
  update(o: { dt: number; t: number; scrollY: number; yaw: number; aspect: number; reduced: boolean; lite: boolean }): void;
  // カメラは動かさず、塵・湯気・灯のちらつきだけ進める（玄関の場面が自分のカメラで使う）
  animate(o: { dt: number; reduced: boolean; lite: boolean; fov: number }): void;
  dispose(): void;
}

// ホームの上のガラスの上屋を描くか（2026-12-19 から外して試している）
const PLATFORM_CANOPY = false;

export interface BackdropOptions {
  // 玄関（最初の1画面）用の配置：線路6本・ホーム5本、遠くの列車なし、店の並びは奥へ下げる
  hero?: boolean;
}

// 玄関の配置（hero.ts と共有）
export const HERO = {
  DECK_Y: 9,
  TRACK_X: [-13.4, -10.2, -3.4, 3.4, 10.2, 13.4],
  PLAT_X: [-17, -6.8, 0, 6.8, 17],
  PLAT_W: [3, 3, 3.6, 3, 3],
  TRAIN_SCALE: 1.3, // 列車の模型の倍率（レールの幅もこれに合わせる）
  SHOP_Z: 28, // 店の並び（2階建て）の正面。手前の6軒は、振り向いた所から14〜17m先に並ぶ
  RAIL_TOP: 0.15,
};

// ---- 寸法（メートル） ----
const HALF_W = 40; // 駅舎の半幅
const DECK_Y = 9; // 上のデッキの床の高さ
const DECK_Z0 = 0; // デッキの手前の縁（ここに手すり）
const DECK_Z1 = 54; // デッキの奥
const ARC_R = 66; // 屋根アーチの半径
const ARC_CY = -34; // 屋根アーチの中心の高さ（頂上は 32m）
const TRUSS_GAP = 12;
const Z_FAR = -200; // 線路の奥
const SHOP_Z = 30; // 店の並びの正面
const SHOP_HALF = 33; // 店の並びの半幅
const EYE_Y = DECK_Y + 1.65;
const EYE_Z = 0.25; // 手すりに寄って身を乗り出す位置（手すりは画面の外）

// アーチ上の点（θ=0 が頂上）
const TH0 = Math.asin(HALF_W / ARC_R);
const arcPt = (th: number, r = ARC_R) => new THREE.Vector2(r * Math.sin(th), ARC_CY + r * Math.cos(th));
export const SPRING_Y = arcPt(TH0).y;

// 2点を結ぶ細い角材（合成用）
function beam(a: THREE.Vector3, b: THREE.Vector3, w: number, h: number): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = new THREE.BoxGeometry(w, h, len);
  const m = new THREE.Matrix4();
  const mid = a.clone().add(b).multiplyScalar(0.5);
  m.lookAt(a, b, new THREE.Vector3(0, 1, 0));
  m.setPosition(mid);
  g.applyMatrix4(m);
  return g;
}

// トラス1枚（上下の弦材と斜めの格子）
function trussGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const N = 44;
  const depth = 2.4;
  for (let i = 0; i < N; i++) {
    const a = -TH0 + (2 * TH0 * i) / N;
    const b = -TH0 + (2 * TH0 * (i + 1)) / N;
    const o1 = arcPt(a);
    const o2 = arcPt(b);
    const i1 = arcPt(a, ARC_R - depth);
    const i2 = arcPt(b, ARC_R - depth);
    const v = (p: THREE.Vector2) => new THREE.Vector3(p.x, p.y, 0);
    parts.push(beam(v(o1), v(o2), 0.35, 0.35));
    parts.push(beam(v(i1), v(i2), 0.3, 0.3));
    parts.push(beam(i % 2 ? v(o1) : v(i1), i % 2 ? v(i2) : v(o2), 0.14, 0.14));
    if (i % 4 === 0) parts.push(beam(v(o1), v(i1), 0.18, 0.18));
  }
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return g;
}

export function createBackdrop(kit: TextureKit, env: THREE.Texture, opts: BackdropOptions = {}): Backdrop {
  const hero = !!opts.hero;
  const shopZ = hero ? HERO.SHOP_Z : SHOP_Z;
  const bag = new Bag();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAL.night);
  scene.fog = new THREE.FogExp2(PAL.night, 0.0105);
  scene.environment = env;
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 400);
  const r = rng(77);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v3 = new THREE.Vector3();
  const s3 = new THREE.Vector3(1, 1, 1);
  const instanced: THREE.InstancedMesh[] = [];
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[]) => {
    const im = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach((mm, i) => im.setMatrixAt(i, mm));
    scene.add(im);
    instanced.push(im);
    return im;
  };
  const at = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rot?: THREE.Quaternion) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), rot ?? new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));

  // ---- 光：冷たい天窓の補助光＋暖かい灯 ----
  scene.add(new THREE.HemisphereLight(FILL_SKY, FILL_GROUND, 0.75));
  const key = new THREE.DirectionalLight(KEY_COLOR, 0.6);
  key.position.copy(KEY_DIR).multiplyScalar(40);
  scene.add(key);
  const flick: THREE.PointLight[] = [];
  const point = (x: number, y: number, z: number, i: number, dist: number) => {
    const p = new THREE.PointLight(KEY_COLOR, i, dist, 1.5);
    p.position.set(x, y, z);
    scene.add(p);
    flick.push(p);
  };

  // ---- 素材 ----
  const iron = bag.add(new THREE.MeshStandardMaterial({ color: 0x1b2131, metalness: 0.7, roughness: 0.45, envMapIntensity: 0.6 }));
  const ironLit = bag.add(new THREE.MeshStandardMaterial({ color: 0x2a3246, metalness: 0.6, roughness: 0.4, envMapIntensity: 0.8 }));
  const brass = bag.add(new THREE.MeshStandardMaterial({ color: PAL.brass, metalness: 1, roughness: 0.32, emissive: 0x2a1a06 }));
  const stone = bag.add(new THREE.MeshStandardMaterial({ map: kit.stone, roughnessMap: kit.stoneRough, roughness: 0.6, metalness: 0.05, envMapIntensity: 0.3 }));
  const deckStone = bag.add(
    new THREE.MeshStandardMaterial({ color: 0x9a9aa6, map: kit.stone, roughnessMap: kit.stoneRough, roughness: 0.35, metalness: 0.1, envMapIntensity: 0.6 }),
  );
  const gravel = bag.add(new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 1, map: kit.grime }));
  const railM = bag.add(new THREE.MeshStandardMaterial({ color: 0x8a8f99, metalness: 1, roughness: 0.25 }));
  const sleeperM = bag.add(new THREE.MeshStandardMaterial({ color: 0x15120f, roughness: 0.95 }));
  const edgePaint = bag.add(new THREE.MeshStandardMaterial({ color: 0x8c7f5e, roughness: 0.7 }));
  const wall = bag.add(new THREE.MeshStandardMaterial({ color: 0x1c1d24, roughness: 0.9, map: kit.grime }));
  const lampGlass = bag.add(new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffc27a, emissiveIntensity: 2.4 }));
  const lightStrip = bag.add(new THREE.MeshBasicMaterial({ color: 0xffc888 }));
  const canopyGlass = bag.add(
    new THREE.MeshStandardMaterial({
      color: 0x9fb4d4,
      emissive: 0x6a4a26,
      roughness: 0.12,
      metalness: 0.3,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const railGlass = bag.add(
    new THREE.MeshStandardMaterial({ color: 0x9fb2d0, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
  );
  const roofMap = kit.roof.clone();
  roofMap.repeat.set(1, 40);
  roofMap.needsUpdate = true;
  bag.add(roofMap);
  const roofMat = bag.add(
    new THREE.MeshStandardMaterial({ color: 0x07090e, emissive: 0xffffff, emissiveMap: roofMap, emissiveIntensity: 0.9, roughness: 0.6, side: THREE.BackSide }),
  );
  const gableMat = bag.add(new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: kit.skyGlass, emissiveIntensity: 0.8 }));
  // 店の窓は文字の後ろに来るので明るすぎないように
  const swMap = kit.shopWindow.clone();
  swMap.wrapS = THREE.RepeatWrapping;
  swMap.repeat.set(2, 1);
  swMap.needsUpdate = true;
  bag.add(swMap);
  const shopLower = bag.add(new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: swMap, emissiveIntensity: 0.7 }));
  const shopLowerDim = bag.add(shopLower.clone());
  shopLowerDim.emissiveIntensity = 0.42;
  const shopUpper = bag.add(new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: kit.window, emissiveIntensity: 0.3 }));
  const carBody = bag.add(new THREE.MeshStandardMaterial({ color: 0x161a24, metalness: 0.5, roughness: 0.45 }));
  const carWin = bag.add(new THREE.MeshBasicMaterial({ color: 0xffffff, map: kit.carWindows, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const poolMat = bag.add(
    new THREE.MeshBasicMaterial({ color: 0x8a5a2a, map: kit.pool, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  const haloMat = bag.add(
    new THREE.SpriteMaterial({ map: kit.glow, color: 0xffc27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85 }),
  );
  const haloSoft = bag.add(haloMat.clone());
  haloSoft.opacity = 0.5;
  const box = bag.add(new THREE.BoxGeometry(1, 1, 1));

  // 実寸で模様を貼る石の板
  const slab = (mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, tile = 2.4) => {
    const geo = bag.add(new THREE.BoxGeometry(sx, sy, sz));
    const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * sx) / tile, (uv.getY(i) * sz) / tile);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };
  const addBox = (mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const m = new THREE.Mesh(box, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    scene.add(m);
    return m;
  };

  // ================= 下の階：ホームと線路 =================
  const platforms: THREE.Object3D[] = [];
  /** 横の間隔を替える時に、1つずつ置き直す物 */
  const layers: ((g: { tracks: number[]; plats: number[]; widths: number[] }) => void)[] = [];
  /** 同じ形をまとめて描いている物を、横の位置だけ替えて置き直す */
  const shiftX = (im: THREE.InstancedMesh, mats: THREE.Matrix4[], x: (i: number) => number) => {
    mats.forEach((mm, i) => {
      mm.elements[12] = x(i);
      im.setMatrixAt(i, mm);
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  };
  let from = scene.children.length;
  const keep = () => {
    platforms.push(...scene.children.slice(from));
    from = scene.children.length;
  };
  const PLAT_X = hero ? HERO.PLAT_X : [-22.5, -7.5, 7.5, 22.5];
  const platW = (i: number) => (hero ? HERO.PLAT_W[i] : 6);
  const PLAT_H = 1.0;
  const platLen = -Z_FAR + 12;
  const platZ = Z_FAR / 2 + 6;
  PLAT_X.forEach((px, i) => {
    const pw = platW(i);
    const top = slab(stone, px, PLAT_H / 2, platZ, pw, PLAT_H, platLen);
    layers.push((g) => {
      top.position.x = g.plats[i];
      top.scale.x = g.widths[i] / pw;
    });
    for (const sx of [-1, 1]) {
      const line = addBox(edgePaint, px + sx * (pw / 2 - 0.25), PLAT_H + 0.01, platZ, 0.15, 0.02, platLen);
      layers.push((g) => void (line.position.x = g.plats[i] + sx * (g.widths[i] / 2 - 0.25)));
    }
  });
  // 線路（ホームの間に2本ずつ、外側にも1本ずつ）。玄関は6本
  const TRACK_X: number[] = [];
  if (hero) TRACK_X.push(...HERO.TRACK_X);
  else {
    for (let i = 0; i < PLAT_X.length - 1; i++) {
      const mid = (PLAT_X[i] + PLAT_X[i + 1]) / 2;
      TRACK_X.push(mid - 2.25, mid + 2.25);
    }
    TRACK_X.push(PLAT_X[0] - 5.2, PLAT_X[3] + 5.2);
  }
  keep();
  addBox(gravel, 0, -0.05, platZ, HALF_W * 2, 0.1, platLen);
  from = scene.children.length;
  {
    const rails: THREE.Matrix4[] = [];
    const sleepers: THREE.Matrix4[] = [];
    for (const tx of TRACK_X) {
      const half = hero ? 0.63 * HERO.TRAIN_SCALE : 0.72;
      for (const rx of [-half, half]) rails.push(at(tx + rx, 0.08, platZ, 0.08, 0.14, platLen));
      for (let z = 6; z > Z_FAR; z -= 1.2) sleepers.push(at(tx, 0.02, z, hero ? 2.6 : 2.3, 0.08, 0.26));
    }
    const railMesh = inst(box, railM, rails);
    const sleeperMesh = inst(box, sleeperM, sleepers);
    const per = sleepers.length / TRACK_X.length;
    const x0 = rails.map((mm, i) => mm.elements[12] - TRACK_X[i >> 1]);
    layers.push((g) => {
      shiftX(railMesh, rails, (i) => g.tracks[i >> 1] + x0[i]);
      shiftX(sleeperMesh, sleepers, (i) => g.tracks[Math.floor(i / per)]);
    });
  }
  keep();
  // 両側の壁
  for (const sx of [-1, 1]) addBox(wall, sx * (HALF_W + 0.5), SPRING_Y / 2, (Z_FAR + DECK_Z1) / 2, 1, SPRING_Y, DECK_Z1 - Z_FAR);

  from = scene.children.length;
  // ---- ホームの灯（灯柱・柱ごとの灯・ホームに落ちる光だまり） ----
  // ホームの上のガラスの上屋は、発車案内が見えにくくなるので外して試す（Hop の言葉 2026-12-19「無くていいかも」。確定ではない）。
  // 戻す時は PLATFORM_CANOPY を true にする。上屋が無い時は、平面の絵と同じく細い灯柱がホームに立つ
  const nearCols: THREE.Matrix4[] = [];
  const nearHalos: THREE.Object3D[] = [];
  /** 灯柱ごとの灯（nearCols と同じ並び）と、今の太さ */
  const postHalos: THREE.Object3D[] = [];
  const postK: number[] = [];
  let postMoved = false;
  let colMesh: THREE.InstancedMesh | null = null;
  const CAN_Y = hero ? 4.6 : 4.4;
  const CAN_Z0 = -3;
  const CAN_Z1 = -150;
  const canLen = CAN_Z0 - CAN_Z1;
  const canZ = (CAN_Z0 + CAN_Z1) / 2;
  {
    const cols: THREE.Matrix4[] = nearCols;
    const arms: THREE.Matrix4[] = [];
    const edges: THREE.Matrix4[] = [];
    const tilt = 0.09; // 外へ向かって少し上がる（バタフライ形）
    PLAT_X.forEach((px, pi) => {
      const CAN_W = platW(pi) + (hero ? 0.8 : 1.2);
      const PLAT_W = platW(pi);
      if (PLATFORM_CANOPY) {
        for (let z = CAN_Z0 - 2; z > CAN_Z1; z -= 10) cols.push(at(px, (PLAT_H + CAN_Y) / 2, z, 0.18, CAN_Y - PLAT_H, 0.18));
        for (let z = CAN_Z0; z >= CAN_Z1; z -= 5) {
          for (const sx of [-1, 1]) {
            q.setFromAxisAngle(v3.set(0, 0, 1), sx * tilt);
            arms.push(at(px + sx * (CAN_W / 4), CAN_Y + (CAN_W / 4) * Math.sin(tilt), z, CAN_W / 2, 0.08, 0.08, q.clone()));
          }
        }
        for (const sx of [-1, 1]) edges.push(at(px + sx * (CAN_W / 2), CAN_Y + (CAN_W / 2) * Math.sin(tilt), canZ, 0.1, 0.12, canLen));
        edges.push(at(px, CAN_Y - 0.05, canZ, 0.2, 0.2, canLen)); // 背骨
        // ガラス2面
        for (const sx of [-1, 1]) {
          const g = new THREE.Mesh(box, canopyGlass);
          g.position.set(px + sx * (CAN_W / 4), CAN_Y + 0.06 + (CAN_W / 4) * Math.sin(tilt), canZ);
          g.rotation.z = sx * tilt;
          g.scale.set(CAN_W / 2, 0.02, canLen);
          scene.add(g);
        }
        // 背骨の下の灯の帯（上から見るとガラス越しに暖かい線）
        addBox(lightStrip, px, CAN_Y - 0.18, canZ, 0.3, 0.05, canLen);
      } else {
        // 上屋の代わりの細い灯柱（灯の高さは上屋の下の灯と同じ）
        for (let z = CAN_Z0 - 2; z > CAN_Z1; z -= 10) cols.push(at(px, (PLAT_H + CAN_Y) / 2, z, 0.12, CAN_Y - PLAT_H, 0.12));
      }
      // ホームに落ちる光だまり
      const pool = new THREE.Mesh(bag.add(new THREE.PlaneGeometry(PLAT_W * 1.05, canLen)), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(px, PLAT_H + 0.02, canZ);
      scene.add(pool);
      layers.push((g) => {
        pool.position.x = g.plats[pi];
        pool.scale.x = g.widths[pi] / PLAT_W;
      });
      // 柱ごとの小さな灯
      for (let z = CAN_Z0 - 2; z > CAN_Z1; z -= 10) {
        const h = new THREE.Sprite(haloSoft);
        h.position.set(px, CAN_Y - 0.3, z);
        h.scale.setScalar(2.2);
        scene.add(h);
        layers.push((g) => void (h.position.x = g.plats[pi]));
        postHalos.push(h);
        if (z > -10) nearHalos.push(h);
      }
    });
    if (cols.length) colMesh = inst(box, iron, cols);
    if (arms.length) inst(box, iron, arms);
    if (edges.length) inst(box, iron, edges);
    // 光だまりの繰り返し（10m ごと）
    const pm = kit.pool.clone();
    pm.repeat.set(1, canLen / 10);
    pm.needsUpdate = true;
    bag.add(pm);
    poolMat.map = pm;
  }
  keep();
  point(-7.5, 3.6, -16, 18, 34);
  point(7.5, 3.6, -30, 18, 34);
  point(-22.5, 3.6, -42, 14, 30);

  // ---- 遠くの列車（ゆっくり出入りする、窓明かりだけの影） ----
  interface Car { g: THREE.Group; speed: number }
  const trains: Car[] = [];
  const carGeo = box;
  const winGeo = bag.add(new THREE.PlaneGeometry(1, 1));
  const makeTrain = (x: number, z: number, speed: number, n: number) => {
    const g = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const cz = -i * 20.5;
      const c = new THREE.Mesh(carGeo, carBody);
      c.position.set(0, 2.1, cz);
      c.scale.set(2.9, 3.2, 20);
      g.add(c);
      for (const sx of [-1, 1]) {
        const w = new THREE.Mesh(winGeo, carWin);
        w.position.set(sx * 1.46, 2.5, cz);
        w.rotation.y = (sx * Math.PI) / 2;
        w.scale.set(19, 1.1, 1);
        g.add(w);
      }
      // 屋根の上の淡い光（上から見下ろすため）
      const top = new THREE.Mesh(winGeo, carWin);
      top.rotation.x = -Math.PI / 2;
      top.position.set(0, 3.71, cz);
      top.scale.set(1.2, 19, 1);
      top.visible = false;
      g.add(top);
    }
    g.position.set(x, 0, z);
    scene.add(g);
    trains.push({ g, speed });
  };
  if (!hero) {
    makeTrain(TRACK_X[1], -60, 2.2, 6);
    makeTrain(TRACK_X[4], -150, -1.6, 5);
    makeTrain(TRACK_X[2], -24, 0, 6); // 停車中
  }

  // ================= 上のデッキ =================
  slab(deckStone, 0, DECK_Y - 0.4, (DECK_Z0 + DECK_Z1) / 2, HALF_W * 2, 0.8, DECK_Z1 - DECK_Z0, 2.0);
  // 縁の飾り帯（真鍮の線）と下面の灯
  addBox(ironLit, 0, DECK_Y - 0.55, DECK_Z0 - 0.1, HALF_W * 2, 1.1, 0.3);
  addBox(brass, 0, DECK_Y - 0.12, DECK_Z0 - 0.26, HALF_W * 2, 0.06, 0.04);
  // 手すり（鉄の柱・ガラス・真鍮の笠木）
  {
    const posts: THREE.Matrix4[] = [];
    for (let x = -HALF_W + 1; x <= HALF_W - 1; x += 2.4) posts.push(at(x, DECK_Y + 0.55, DECK_Z0 + 0.05, 0.05, 1.1, 0.05));
    inst(box, iron, posts);
    addBox(brass, 0, DECK_Y + 1.12, DECK_Z0 + 0.05, HALF_W * 2, 0.06, 0.09);
    addBox(iron, 0, DECK_Y + 0.08, DECK_Z0 + 0.05, HALF_W * 2, 0.08, 0.06);
    const gl = new THREE.Mesh(box, railGlass);
    gl.position.set(0, DECK_Y + 0.6, DECK_Z0 + 0.05);
    gl.scale.set(HALF_W * 2, 1.0, 0.02);
    scene.add(gl);
  }
  // 手すりの縁に並ぶ灯柱（画面の端に来る位置）
  const postPts = [[0, 0], [0.18, 0], [0.18, 0.14], [0.1, 0.24], [0.07, 0.6], [0.05, 0.7], [0.05, 3.9], [0.08, 4.0], [0, 4.0]].map(
    ([x, y]) => new THREE.Vector2(x, y),
  );
  const postGeo = bag.add(new THREE.LatheGeometry(postPts, 10));
  const lanternGeo = bag.add(new THREE.CylinderGeometry(0.22, 0.15, 0.48, 6));
  const capGeo = bag.add(new THREE.ConeGeometry(0.3, 0.22, 6));
  const lampAt: THREE.Vector3[] = [];
  for (const x of [-34, -26, -18, -10, 10, 18, 26, 34]) lampAt.push(new THREE.Vector3(x, DECK_Y, DECK_Z0 + 0.6));
  // 店の前
  for (let x = -SHOP_HALF + 3; x <= SHOP_HALF - 3; x += 12) lampAt.push(new THREE.Vector3(x, DECK_Y, shopZ - 3));
  inst(postGeo, iron, lampAt.map((p) => at(p.x, p.y, p.z)));
  inst(lanternGeo, lampGlass, lampAt.map((p) => at(p.x, p.y + 4.25, p.z)));
  inst(capGeo, brass, lampAt.map((p) => at(p.x, p.y + 4.6, p.z)));
  for (const p of lampAt) {
    const h = new THREE.Sprite(haloMat);
    h.position.set(p.x, p.y + 4.25, p.z);
    h.scale.setScalar(3);
    scene.add(h);
  }
  point(0, DECK_Y + 5, 6, 10, 22); // デッキの手前
  point(0, DECK_Y + 5, shopZ - 4, 14, 26); // 店の前

  // ================= 屋根：トラスのアーチ・天窓・吊り灯 =================
  const tGeo = bag.add(trussGeo());
  const trussZ: number[] = [];
  for (let z = DECK_Z1 - 4; z > Z_FAR; z -= TRUSS_GAP) trussZ.push(z);
  inst(tGeo, iron, trussZ.map((z) => at(0, 0, z)));
  // 柱（アーチの足元から床まで）
  inst(
    box,
    iron,
    trussZ.flatMap((z) => [at(-HALF_W + 0.4, SPRING_Y / 2, z, 0.9, SPRING_Y, 0.9), at(HALF_W - 0.4, SPRING_Y / 2, z, 0.9, SPRING_Y, 0.9)]),
  );
  // 母屋（奥行き方向の梁）
  {
    const purl: THREE.Matrix4[] = [];
    const len = DECK_Z1 - Z_FAR;
    for (let i = 0; i <= 16; i++) {
      const th = -TH0 + (2 * TH0 * i) / 16;
      const p = arcPt(th, ARC_R - 0.1);
      q.setFromAxisAngle(v3.set(0, 0, 1), -th);
      purl.push(at(p.x, p.y, (DECK_Z1 + Z_FAR) / 2, 0.2, 0.3, len, q.clone()));
    }
    inst(box, iron, purl);
  }
  // 屋根面（天窓の帯つき）
  {
    const len = DECK_Z1 - Z_FAR;
    const geo = bag.add(new THREE.CylinderGeometry(ARC_R + 0.3, ARC_R + 0.3, len, 72, 1, true, -TH0, 2 * TH0));
    const roof = new THREE.Mesh(geo, roofMat);
    roof.rotation.set(-Math.PI / 2, 0, 0);
    roof.position.set(0, ARC_CY, (DECK_Z1 + Z_FAR) / 2);
    scene.add(roof);
  }
  // 吊り灯（トラスから下がる。画面の上の両脇に並ぶ）
  {
    const pend: THREE.Vector3[] = [];
    for (const z of trussZ) for (const x of [-27, -15, 15, 27]) pend.push(new THREE.Vector3(x, DECK_Y + 8.5, z));
    const cordLen = (p: THREE.Vector3) => arcPt(Math.asin(p.x / ARC_R), ARC_R - 2.4).y - p.y;
    inst(box, iron, pend.map((p) => at(p.x, p.y + cordLen(p) / 2, p.z, 0.03, cordLen(p), 0.03)));
    inst(lanternGeo, lampGlass, pend.map((p) => at(p.x, p.y, p.z, 1.3, 1.3, 1.3)));
    inst(capGeo, brass, pend.map((p) => at(p.x, p.y + 0.42, p.z, 1.3, 1.3, 1.3)));
    for (const p of pend) {
      const h = new THREE.Sprite(haloMat);
      h.position.copy(p);
      h.scale.setScalar(4.2);
      scene.add(h);
    }
  }

  // ================= 裏：2階建てのガラス張りの店の並び =================
  {
    const bayW = 6;
    const nBay = Math.round((SHOP_HALF * 2) / bayW);
    const y0 = DECK_Y;
    const f1 = 4.6; // 1階の高さ
    const f2 = 4.2;
    const frontZ = shopZ;
    // 建物の塊
    addBox(wall, 0, y0 + (f1 + f2 + 1.2) / 2, frontZ + 6, SHOP_HALF * 2 + 1, f1 + f2 + 1.2, 12);
    const winGeo2 = bag.add(new THREE.PlaneGeometry(1, 1));
    const colMs: THREE.Matrix4[] = [];
    const mullMs: THREE.Matrix4[] = [];
    for (let i = 0; i < nBay; i++) {
      const x = -SHOP_HALF + bayW / 2 + i * bayW;
      const lower = new THREE.Mesh(winGeo2, r() < 0.3 ? shopLowerDim : shopLower);
      lower.position.set(x, y0 + 0.3 + (f1 - 0.6) / 2, frontZ - 0.01);
      lower.scale.set(bayW - 0.6, f1 - 0.6, 1);
      lower.rotation.y = Math.PI;
      scene.add(lower);
      const upper = new THREE.Mesh(winGeo2, shopUpper);
      upper.position.set(x, y0 + f1 + 0.4 + (f2 - 0.8) / 2, frontZ - 0.01);
      upper.scale.set(bayW - 0.8, f2 - 0.8, 1);
      upper.rotation.y = Math.PI;
      scene.add(upper);
      // 窓の桟
      for (const fx of [-1, 1]) mullMs.push(at(x + fx * (bayW / 6), y0 + f1 / 2, frontZ - 0.06, 0.06, f1 - 0.6, 0.06));
      mullMs.push(at(x, y0 + f1 - 1.2, frontZ - 0.06, bayW - 0.6, 0.06, 0.06));
      for (const fx of [-1, 0, 1]) mullMs.push(at(x + fx * (bayW / 4), y0 + f1 + f2 / 2, frontZ - 0.06, 0.05, f2 - 0.8, 0.05));
      colMs.push(at(-SHOP_HALF + i * bayW, y0 + (f1 + f2) / 2, frontZ - 0.15, 0.45, f1 + f2, 0.4));
      // 店先の光だまり
      const pool = new THREE.Mesh(winGeo2, poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x, y0 + 0.02, frontZ - 2.2);
      pool.scale.set(bayW * 0.9, 4.5, 1);
      scene.add(pool);
    }
    colMs.push(at(SHOP_HALF, y0 + (f1 + f2) / 2, frontZ - 0.15, 0.45, f1 + f2, 0.4));
    inst(box, ironLit, colMs);
    inst(box, iron, mullMs);
    // 階の間と屋上の真鍮の帯
    addBox(brass, 0, y0 + f1 + 0.1, frontZ - 0.25, SHOP_HALF * 2 + 0.6, 0.18, 0.2);
    addBox(ironLit, 0, y0 + f1 + 0.3, frontZ - 0.2, SHOP_HALF * 2 + 0.6, 0.3, 0.3);
    addBox(ironLit, 0, y0 + f1 + f2 + 0.4, frontZ - 0.3, SHOP_HALF * 2 + 1, 0.8, 0.6);
    addBox(brass, 0, y0 + f1 + f2 + 0.05, frontZ - 0.62, SHOP_HALF * 2 + 1, 0.08, 0.06);
    // 店の窓のにじみ
    for (let i = 0; i < nBay; i += 2) {
      const h = new THREE.Sprite(haloSoft);
      h.position.set(-SHOP_HALF + bayW / 2 + i * bayW, y0 + 2.4, frontZ - 0.6);
      h.scale.setScalar(6);
      scene.add(h);
    }
  }
  // 奥の妻面（夜空のガラス）
  {
    const shape = new THREE.Shape();
    shape.moveTo(-HALF_W, 0);
    shape.lineTo(-HALF_W, SPRING_Y);
    const N = 40;
    for (let i = 0; i <= N; i++) {
      const p = arcPt(-TH0 + (2 * TH0 * i) / N);
      shape.lineTo(p.x, p.y);
    }
    shape.lineTo(HALF_W, 0);
    shape.lineTo(-HALF_W, 0);
    const geo = bag.add(new THREE.ShapeGeometry(shape, 1));
    // 模様は面全体に1回
    const pos = geo.getAttribute("position") as THREE.BufferAttribute;
    const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
    const top = arcPt(0).y;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + HALF_W) / (HALF_W * 2), pos.getY(i) / top);
    const gable = new THREE.Mesh(geo, gableMat);
    gable.position.set(0, 0, DECK_Z1);
    gable.rotation.y = Math.PI;
    scene.add(gable);
  }

  // ---- 漂う塵（灯の中の粒） ----
  const nDust = 900;
  const dPos = new Float32Array(nDust * 3);
  const dSeed = new Float32Array(nDust);
  for (let i = 0; i < nDust; i++) {
    dPos[i * 3] = (r() - 0.5) * 40;
    dPos[i * 3 + 1] = r() * 28;
    dPos[i * 3 + 2] = 30 - r() * 90;
    dSeed[i] = r();
  }
  const dustGeo = bag.add(new THREE.BufferGeometry());
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dPos, 3));
  dustGeo.setAttribute("seed", new THREE.BufferAttribute(dSeed, 1));
  const dustMat = bag.add(
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uMap: { value: kit.glow }, uScale: { value: 300 } },
      vertexShader: /* glsl */ `
        attribute float seed;
        uniform float uTime;
        uniform float uScale;
        varying float vA;
        void main() {
          vec3 p = position;
          float t = uTime * (0.08 + seed * 0.1);
          p.x += sin(t * 2.0 + seed * 40.0) * 1.2;
          p.y = mod(p.y + t * 1.5, 28.0);
          p.z += cos(t * 1.6 + seed * 20.0) * 1.2;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = -mv.z;
          gl_PointSize = uScale * (0.03 + seed * 0.05) / d;
          float tw = 0.55 + 0.45 * sin(uTime * (0.6 + seed) + seed * 30.0);
          vA = tw * smoothstep(60.0, 6.0, d) * smoothstep(0.8, 3.0, d);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying float vA;
        void main() {
          vec4 c = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vec3(1.0, 0.82, 0.55) * c.a * vA, 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);

  // ---- 湯気（下の線路からゆっくり昇る） ----
  const steamMat = bag.add(new THREE.SpriteMaterial({ map: kit.smoke, color: 0x8a96b8, transparent: true, opacity: 0.3, depthWrite: false }));
  interface Puff { s: THREE.Sprite; base: THREE.Vector3; ph: number; sp: number }
  const puffs: Puff[] = [];
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Sprite(bag.add(steamMat.clone()));
    const base = new THREE.Vector3(TRACK_X[i % TRACK_X.length] + (r() - 0.5) * 2, 0.5, -14 - r() * 90);
    s.position.copy(base);
    scene.add(s);
    puffs.push({ s, base, ph: r(), sp: 0.015 + r() * 0.02 });
  }

  // ---- カメラ ----
  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  let time = 0;
  let lastAspect = 0;

  function update(o: { dt: number; t: number; scrollY: number; yaw: number; aspect: number; reduced: boolean; lite: boolean }) {
    if (o.aspect !== lastAspect) {
      lastAspect = o.aspect;
      camera.aspect = o.aspect;
      // 縦長の画面では視野を広げ、上に屋根、下にホームが入るようにする
      camera.fov = o.aspect < 0.8 ? 76 : o.aspect < 1.2 ? 66 : 56;
      camera.updateProjectionMatrix();
    }
    const k = Math.min(Math.max(o.scrollY / 1500, 0), 1);
    const e = k * k * (3 - 2 * k);
    // 表（見下ろし）と裏（水平）を向きに合わせて混ぜる
    const front = (1 + Math.cos(o.yaw)) / 2;
    const pitchFront = -0.27 - e * 0.16;
    const pitchBack = -0.05 - e * 0.05;
    camera.position.set(0, EYE_Y + e * 0.4, EYE_Z);
    euler.set(pitchFront * front + pitchBack * (1 - front), o.yaw, 0);
    camera.quaternion.setFromEuler(euler);
    animate({ dt: o.dt, reduced: o.reduced, lite: o.lite, fov: camera.fov });
  }

  function animate(o: { dt: number; reduced: boolean; lite: boolean; fov: number }) {
    // 軽い段では塵と湯気を描かない。動きを減らす設定では止める
    dust.visible = !o.lite;
    for (const p of puffs) p.s.visible = !o.lite && !o.reduced;
    if (!o.reduced) time += o.dt;
    dustMat.uniforms.uTime.value = time;
    dustMat.uniforms.uScale.value = 300 / Math.tan(THREE.MathUtils.degToRad(o.fov / 2));
    for (const p of puffs) {
      const ph = (p.ph + time * p.sp) % 1;
      p.s.position.set(p.base.x + Math.sin(ph * 6 + p.ph * 9) * 0.8, p.base.y + ph * 7, p.base.z);
      (p.s.material as THREE.SpriteMaterial).opacity = 0.26 * Math.sin(ph * Math.PI);
      const sc = 5 + ph * 7;
      p.s.scale.set(sc, sc, 1);
    }
    if (!o.reduced) {
      for (const t of trains) {
        if (!t.speed) continue;
        t.g.position.z += t.speed * o.dt;
        if (t.speed > 0 && t.g.position.z > 140) t.g.position.z = Z_FAR - 10;
        if (t.speed < 0 && t.g.position.z < Z_FAR - 10) t.g.position.z = 10;
      }
      flick.forEach((L, i) => {
        L.userData.base ??= L.intensity;
        L.intensity = (L.userData.base as number) * (0.95 + 0.05 * Math.sin(time * 6.5 + i * 2.1) * Math.sin(time * 2.9 + i));
      });
    }
  }

  return {
    scene,
    camera,
    platforms,
    hideNearPosts(on) {
      for (const h of nearHalos) h.visible = !on;
      if (!colMesh) return;
      nearCols.forEach((m, i) => {
        if (m.elements[14] > -10) colMesh!.setMatrixAt(i, on ? m4.makeScale(0, 0, 0) : m);
      });
      colMesh.instanceMatrix.needsUpdate = true;
    },
    layGround(g) {
      for (const f of layers) f(g);
      const per = nearCols.length / PLAT_X.length;
      nearCols.forEach((mm, i) => (mm.elements[12] = g.plats[Math.floor(i / per)]));
      // 灯柱そのものは、次の thinPosts が太さと一緒に置き直す
      postK.length = 0;
      postMoved = true;
    },
    thinPosts(of) {
      if (!colMesh) return;
      let any = false;
      nearCols.forEach((m, i) => {
        const z = m.elements[14];
        if (z > -10) return;
        const k = of(m.elements[12], z);
        if (!postMoved && Math.abs(k - (postK[i] ?? 1)) < 0.004) return;
        postK[i] = k;
        any = true;
        colMesh!.setMatrixAt(i, m4.copy(m).scale(v3.set(k, k > 0 ? 1 : 0, k)));
        postHalos[i].visible = k > 0;
        postHalos[i].scale.setScalar(2.2 * k);
      });
      postMoved = false;
      if (any) colMesh.instanceMatrix.needsUpdate = true;
    },
    update,
    animate,
    dispose() {
      bag.dispose();
      for (const im of instanced) im.dispose();
    },
  };
}
