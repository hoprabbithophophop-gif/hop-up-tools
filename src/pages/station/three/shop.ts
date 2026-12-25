// 店の屋台：塗装した木枠、縞の日よけ、光る窓、真鍮の金具。
// 中央（上29%・左右11%・下30% の内側）は HTML の店名が載るので、暗く平らな看板にしておく
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  Bag,
  addElementRig,
  fitCamera,
  makeContactShadow,
  makeFloorPatch,
  makeHalo,
  makeMaterials,
  orbitDir,
  setColorSafe,
  type ElementInstance,
  type ElementType,
  type FrameInfo,
  type Shared,
} from "./common";
import { SHOP_SHOT_BY_PAINT } from "../shopShots";

const W = 1.6;
const H = 1.5; // 160:150
const FLOOR = 0.05; // 下5%は床（影を落とす）
const BASE_DIR = new THREE.Vector3(0, 0.12, 1).normalize();
// 上からの割合 t を高さ y に
const Y = (t: number) => H - t * H;

// ショーウィンドウの写真：画像は店ごとに1回だけ取る。取れなければ null（今の看板のまま）
const shotImages = new Map<string, Promise<HTMLImageElement | null>>();
export function loadShot(url: string): Promise<HTMLImageElement | null> {
  let p = shotImages.get(url);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    shotImages.set(url, p);
  }
  return p;
}

export const SHOP_W = W;
export const SHOP_H = H;
export interface ShopType extends ElementType {
  buildModel(
    ibag: Bag,
    withFloor?: boolean,
  ): { group: THREE.Group; lift: THREE.Group; shadow: THREE.Mesh; applyColor(c: string): void; animate(t: number): void };
}

export function createShopType(shared: Shared): ShopType {
  const { kit } = shared;
  const bag = new Bag();
  const M = makeMaterials(bag, kit);
  const G = {
    box: bag.add(new THREE.BoxGeometry(1, 1, 1)),
    rbox: bag.add(new RoundedBoxGeometry(1, 1, 1, 2, 0.04)),
    knob: bag.add(new THREE.SphereGeometry(0.012, 8, 6)),
    lampBody: bag.add(new THREE.CylinderGeometry(0.03, 0.026, 0.06, 6)),
    lampTop: bag.add(new THREE.ConeGeometry(0.04, 0.03, 6)),
  };

  // 店の形だけ。幅 W・高さ H、床は y=0、正面は +z。g の y 拡大で縦横比を合わせる
  function buildModel(ibag: Bag, withFloor = true) {
    const glassMat = ibag.add(
      new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: kit.shopWindow, emissiveIntensity: 1.1, roughness: 0.2 }),
    );
    const paint = ibag.add(new THREE.MeshPhysicalMaterial({ color: 0x6b1f2a, roughness: 0.45, clearcoat: 0.7, clearcoatRoughness: 0.3, map: kit.wood }));
    const paintDeep = ibag.add(new THREE.MeshStandardMaterial({ color: 0x3a1016, roughness: 0.7 }));
    // 看板：暗く、つやを抑えた平らな面（文字を読みやすく）
    const sign = ibag.add(new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.95, metalness: 0 }));
    // ひさしは付けない（店にも駅にも要らない。docs/station-top/concept.md）

    let colorKey = "-";
    const applyColor = (c: string) => {
      if (c === colorKey) return;
      colorKey = c;
      setColorSafe(paint.color, c, 0x6b1f2a);
      paintDeep.color.copy(paint.color).multiplyScalar(0.5);
      sign.color.copy(paint.color).multiplyScalar(0.3);
      // ひさしを外した代わりに、看板の面を店の色でほんのり灯して6軒を見分けられるようにする（名前は普通の文字の名札で出す）
      sign.emissive.copy(paint.color).multiplyScalar(0.4);
    };
    applyColor("");

    const g = new THREE.Group(); // 縦横比合わせ
    g.name = "shop";
    const lift = new THREE.Group(); // 持ち上げ
    g.add(lift);
    const box = (mat: THREE.Material, cx: number, cy: number, z: number, sx: number, sy: number, sz: number, geo: THREE.BufferGeometry = G.box) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(cx, cy, z);
      m.scale.set(sx, sy, sz);
      lift.add(m);
      return m;
    };
    const y0 = FLOOR;
    // 背板（全体）
    box(paintDeep, 0, (y0 + H) / 2, -0.06, W, H - y0, 0.08);
    // 左右の柱（真鍮の柱頭と柱脚）
    for (const sx of [-1, 1]) {
      const px = sx * (W / 2 - 0.05);
      box(paint, px, (y0 + H) / 2, 0.0, 0.1, H - y0, 0.11, G.rbox);
      box(paintDeep, px, (y0 + H) / 2, 0.056, 0.04, H - y0 - 0.2, 0.01); // 縦の溝
      box(M.brass, px, Y(0.235), 0.058, 0.115, 0.03, 0.03);
      box(M.brass, px, Y(0.775), 0.058, 0.115, 0.025, 0.03);
      box(M.brass, px, y0 + 0.06, 0.058, 0.12, 0.03, 0.03);
    }
    // 頂部の軒（コーニス）と真鍮の線
    box(paint, 0, Y(0.03), 0.03, W + 0.02, 0.085, 0.16, G.rbox);
    box(M.brass, 0, Y(0.062), 0.112, W - 0.02, 0.014, 0.01);
    // 両端の小さな吊りランプ（看板から離した上の角）
    const lamps: THREE.Sprite[] = [];
    for (const sx of [-1, 1]) {
      const lx = sx * (W / 2 - 0.05);
      box(M.brass, lx, Y(0.1), 0.12, 1, 1, 1, G.lampTop);
      box(M.lampGlass, lx, Y(0.135), 0.12, 1, 1, 1, G.lampBody);
      const h = makeHalo(kit, ibag, 0xffc27a, 0.32, 0.75);
      h.position.set(lx, Y(0.135), 0.16);
      lift.add(h);
      lamps.push(h);
    }
    // 看板（文字の載る所）：暗く平ら、縁は細い真鍮と角の小さな飾り鋲
    const sT = 0.245;
    const sB = 0.765;
    const sL = 0.075 * W;
    const sw = W - sL * 2;
    const sh2 = Y(sT) - Y(sB);
    const sy = (Y(sT) + Y(sB)) / 2;
    box(paint, 0, sy, -0.005, sw + 0.05, sh2 + 0.05, 0.04); // 額縁
    const signMesh = box(sign, 0, sy, 0.012, sw, sh2, 0.02);
    const bw = 0.01;
    box(M.brass, 0, Y(sT), 0.024, sw, bw, 0.006);
    box(M.brass, 0, Y(sB), 0.024, sw, bw, 0.006);
    for (const sx of [-1, 1]) box(M.brass, sx * (sw / 2), sy, 0.024, bw, sh2, 0.006);
    for (const sx of [-1, 1]) for (const t of [sT, sB]) box(M.brassLight, sx * (sw / 2), Y(t), 0.03, 1.4, 1.4, 1.4, G.knob);
    // 看板の面の奥に、その道具を遊んでいる時の画面の写真を映す（読み込めた後だけ見える。夜なので暗めに、ガラス越しにほのかに光る）
    const shotMat = ibag.add(new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.3 }));
    const shotPane = new THREE.Mesh(ibag.add(new THREE.PlaneGeometry(sw - 0.03, sh2 - 0.03)), shotMat);
    shotPane.position.set(0, sy, 0.0245);
    shotPane.visible = false;
    lift.add(shotPane);
    const glassSheen = new THREE.Mesh(
      ibag.add(new THREE.PlaneGeometry(sw - 0.03, sh2 - 0.03)),
      ibag.add(new THREE.MeshBasicMaterial({ color: 0x0a1424, transparent: true, opacity: 0.26, depthWrite: false })),
    );
    glassSheen.position.set(0, sy, 0.0255);
    glassSheen.visible = false;
    lift.add(glassSheen);
    const shotGlow = makeHalo(kit, ibag, 0xcfdcff, 1.0, 0.16);
    shotGlow.position.set(0, sy, 0.08);
    shotGlow.scale.set(sw * 1.25, sh2 * 1.2, 1);
    shotGlow.visible = false;
    lift.add(shotGlow);
    // 写真は引き伸ばさず、窓の縦横比に収まる大きさで中央に映す（店の縦横比は画面の幅で変わる。余りは暗い看板の面のまま）
    const SHOT_ASPECT = 280 / 400;
    const fitShot = () => {
      const m = lift.matrixWorld.elements;
      const aspect = ((sw - 0.03) * Math.hypot(m[0], m[1], m[2])) / ((sh2 - 0.03) * Math.hypot(m[4], m[5], m[6]));
      const kx = Math.min(1, SHOT_ASPECT / aspect);
      const ky = Math.min(1, aspect / SHOT_ASPECT);
      shotPane.scale.set(kx, ky, 1);
      glassSheen.scale.set(kx, ky, 1);
      shotPane.updateMatrixWorld();
      glassSheen.updateMatrixWorld();
    };
    shotPane.onBeforeRender = fitShot;
    // 看板の面が初めて画面に描かれる時（＝振り向いて店が見えた時）に、写真を取りに行く。最初の1画面の読み込みには載せない
    let shotStarted = false;
    signMesh.onBeforeRender = () => {
      if (shotStarted) return;
      const url = SHOP_SHOT_BY_PAINT[colorKey.toLowerCase()];
      if (!url) return; // 色がまだ決まっていない（次のコマで見る）
      shotStarted = true;
      void loadShot(url).then((img) => {
        if (!img) return;
        const t = ibag.add(new THREE.Texture(img));
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        t.needsUpdate = true;
        shotMat.emissiveMap = t;
        shotMat.needsUpdate = true;
        shotPane.visible = glassSheen.visible = shotGlow.visible = true;
      });
    };
    // 下の窓（暖かい光と棚の品物、桟で3枚）
    const wT = 0.795;
    const wB = 0.925;
    const wy = (Y(wT) + Y(wB)) / 2;
    const wh = Y(wT) - Y(wB);
    const ww = W - 0.28;
    box(glassMat, 0, wy, 0.0, ww, wh, 0.02);
    for (const fx of [-1 / 6, 1 / 6]) box(paint, fx * ww, wy, 0.015, 0.022, wh, 0.02);
    box(paint, 0, Y(wT), 0.02, ww + 0.04, 0.022, 0.04);
    box(paint, 0, Y(wB), 0.035, W - 0.16, 0.03, 0.1, G.rbox); // 窓台
    box(M.brass, 0, Y(wB) - 0.004, 0.088, W - 0.2, 0.008, 0.008);
    const glow = makeHalo(kit, ibag, 0xffa860, 1.0, 0.3);
    glow.position.set(0, wy, 0.15);
    glow.scale.set(1.4, 0.4, 1);
    lift.add(glow);
    // 台座
    box(M.ironDark, 0, y0 + 0.02, 0.0, W + 0.02, 0.04, 0.16);
    // 足元の影
    if (withFloor) {
      const floor = makeFloorPatch(kit, ibag, W * 0.96, 0.9, 0.4);
      floor.position.set(0, y0, 0.2);
      g.add(floor);
    }
    const sh = makeContactShadow(kit, ibag, W * 1.15, 0.6, 0.85);
    sh.position.set(0, y0 + 0.001, 0.1);
    g.add(sh);

    const seed = Math.random() * 10;
    // 窓と灯の小さなちらつき
    const animate = (t: number) => {
      const fl = 1 + Math.sin(t * 6.3 + seed) * Math.sin(t * 2.9 + seed * 2) * 0.06;
      glassMat.emissiveIntensity = 1.1 * fl;
      lamps.forEach((l, i) => ((l.material as THREE.SpriteMaterial).opacity = 0.75 * (1 + Math.sin(t * 7.1 + seed + i * 2) * 0.08)));
    };
    return { group: g, lift, shadow: sh, applyColor, animate };
  }

  function create(el: HTMLElement): ElementInstance {
    const ibag = new Bag();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(10, W / H, 0.1, 80);
    const rig = addElementRig(scene, { key: 2.6 });
    const { group: g, lift, shadow: sh, applyColor, animate } = buildModel(ibag);
    scene.add(g);

    const target = new THREE.Vector3();
    const dir = new THREE.Vector3();
    let up = 0;
    return {
      scene,
      camera,
      update(f: FrameInfo) {
        applyColor(el.dataset.color ?? "");
        // 要素の縦横比に合わせて縦だけ伸ばす（看板の位置を HTML の文字位置と一致させる）
        const aspect = f.w / f.h;
        const sy = W / aspect / H;
        g.scale.set(1, sy, 1);
        target.set(0, (H * sy) / 2, 0);
        orbitDir(BASE_DIR, f.orbitYaw * 0.5, f.orbitPitch * 0.5, dir);
        fitCamera(camera, aspect, W, H * sy, target, dir);
        camera.updateMatrixWorld();
        rig.align(camera, target);
        const hover = el.dataset.hover === "true";
        if (f.reduced) up = hover ? 1 : 0;
        else up += ((hover ? 1 : 0) - up) * Math.min(1, f.dt * 10);
        lift.position.y = up * 0.03;
        (sh.material as THREE.MeshBasicMaterial).opacity = 0.8 - up * 0.25;
        if (!f.reduced) animate(f.t);
      },
      dispose() {
        ibag.dispose();
      },
    };
  }
  return { create, buildModel, dispose: () => bag.dispose() };
}
